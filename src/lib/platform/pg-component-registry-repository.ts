import "server-only";

import { randomUUID } from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import type {
  ComponentLifecycleState,
  ComponentReference,
  ComponentType,
  RevocationScope,
  RightsScope,
  StateTransitionRecord,
  TransitionActorRole,
} from "@/core/component-registry";
import {
  computeCanonicalSha256,
  type ComponentLegalPayload,
  type ComponentSignatureRecord,
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  COMPONENT_SIGNATURE_RECORD_FORMAT,
  type SigningTrustLevel,
} from "@/core/component-registry/p2-index";
import {
  type ComponentRegistryRepository,
  isVerifiedResolverContext,
  type RepositoryContentLoadResult,
  type RepositoryReleaseLookupResult,
  type RepositoryWriteError,
  type RepositoryWriteResult,
  type StoredComponentReleaseRecord,
  type VerifiedResolverContext,
} from "@/core/component-registry/p3-index";
import type { ArtifactCertificationEnvelopeV1 } from "@/core/mother-core/artifact-certification-v1-contract";
import type { CryptoEnvironment } from "@/core/security/crypto-provider-contract";
import {
  isValidUuid,
  withComponentReaderClient,
  withComponentWriterClient,
} from "./pg-component-registry-client";

/**
 * PostgreSQL adapter for `ComponentRegistryRepository` (P3-3).
 *
 * Strictly scoped to what the existing P3-2 SQL draft (`p3_2_component_registry.draft.sql`)
 * already provides — zero new SQL functions, zero direct table writes, zero `service_role`.
 *
 * Documented SQL/Contract Gaps handled fail-closed:
 * - `updateDraft`: NO `internal.update_component_release_draft` function exists yet in P3-2
 *   SQL draft -> fails closed with `REPOSITORY_UNAVAILABLE`.
 * - `authUserId` binding: P3-1 `VerifiedResolverContext.principal` carries `actorUserId`
 *   (`identity.users.id`), whereas RLS / `auth.uid()` requires `auth.users.id`
 *   (`request.jwt.claim.sub`). This adapter requires an explicit trusted server callback
 *   `resolveVerifiedAuthUserId(context)` and NEVER substitutes `actorUserId` as `auth.uid()`.
 * - `attachSignatureRecord`: resolves `trust_anchor_id` via `zoon_component_reader` before
 *   invoking `internal.sign_component_release`.
 */

export type TrustedAuthSubjectResolver = (
  context: VerifiedResolverContext
) => Promise<string | null>;

export interface PgComponentRegistryRepositoryOptions {
  readonly resolveVerifiedAuthUserId: TrustedAuthSubjectResolver;
  readonly readerPool?: Pool;
  readonly writerPool?: Pool;
  readonly correlationIdFactory?: () => string;
}

interface ReleaseRow extends QueryResultRow {
  release_id: string;
  component_id: string;
  organization_id: string;
  publisher_key: string;
  component_type: ComponentType;
  component_key: string;
  version: string;
  lifecycle_state: ComponentLifecycleState;
  payload_format: string;
  canonical_payload_text: string | null;
  content_storage_ref: string | null;
  legal_payload_digest: string | null;
  dependency_closure_status: "EMPTY" | "SEALED";
  dependency_closure_digest: string | null;
  executable_mode: "NOT_APPLICABLE" | "EXECUTABLE";
  source_digest: string | null;
  artifact_digest: string | null;
  rights_scope_json: RightsScope;
  validated_at: Date | string | null;
  created_by_user_id: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ContentRow extends QueryResultRow {
  canonical_payload_text: string | null;
  content_storage_ref: string | null;
}

interface SignatureRow extends QueryResultRow {
  release_id: string;
  organization_id: string;
  component_type: ComponentType;
  component_key: string;
  version: string;
  publisher_organization_id: string;
  publisher_key: string;
  canonical_payload_text: string | null;
  certification_id: string;
  digest_algorithm: "SHA-256";
  signed_legal_payload_digest: string;
  signature_algorithm: "ED25519_BASE64";
  key_ref_id: string;
  key_version: number;
  provider_id: string;
  provider_environment: CryptoEnvironment;
  trust_level: SigningTrustLevel;
  certification_envelope_text: string;
}

interface TransitionRow extends QueryResultRow {
  transition_id: string;
  previous_state: ComponentLifecycleState | null;
  next_state: ComponentLifecycleState;
  actor_user_id: string;
  actor_role: TransitionActorRole;
  occurred_at: Date | string;
  reason: string | null;
  revocation_scope: RevocationScope | null;
  revocation_without_full_notification: boolean;
}

interface TrustAnchorIdRow extends QueryResultRow {
  id: string;
}

interface FunctionResultRow extends QueryResultRow {
  result: {
    releaseId?: string;
  } | null;
}

const RELEASE_COLUMNS = `
  id::text as release_id,
  component_id::text as component_id,
  organization_id::text as organization_id,
  publisher_key,
  component_type,
  component_key,
  version,
  lifecycle_state,
  payload_format,
  canonical_payload_text,
  content_storage_ref,
  legal_payload_digest,
  dependency_closure_status,
  dependency_closure_digest,
  executable_mode,
  source_digest,
  artifact_digest,
  rights_scope_json,
  validated_at,
  created_by_user_id::text as created_by_user_id,
  created_at,
  updated_at
`;

const GET_RELEASE_BY_ID_SQL = `
  select ${RELEASE_COLUMNS}
  from developer.component_releases
  where id = $1::uuid
  limit 1
`;

const GET_RELEASE_FOR_RESOLVE_SQL = `
  select ${RELEASE_COLUMNS}
  from developer.component_releases
  where organization_id = $1::uuid
    and component_type = $2
    and component_key = $3
    and version = $4
  limit 1
`;

const LOAD_RELEASE_CONTENT_SQL = `
  select
    canonical_payload_text,
    content_storage_ref
  from developer.component_releases
  where id = $1::uuid
  limit 1
`;

const GET_LATEST_SIGNATURE_SQL = `
  select
    s.release_id::text as release_id,
    r.organization_id::text as organization_id,
    r.component_type,
    r.component_key,
    r.version,
    s.publisher_organization_id::text as publisher_organization_id,
    s.publisher_key,
    r.canonical_payload_text,
    s.certification_id::text as certification_id,
    s.digest_algorithm,
    s.signed_legal_payload_digest,
    s.signature_algorithm,
    s.key_ref_id,
    s.key_version,
    s.provider_id,
    s.provider_environment,
    s.trust_level,
    s.certification_envelope_text
  from platform.component_release_signatures s
  join developer.component_releases r on r.id = s.release_id
  join platform.signing_trust_anchors a on a.id = s.trust_anchor_id
  where s.release_id = $1::uuid
  order by (case when a.status = 'ACTIVE' then 0 else 1 end) asc,
           s.signed_at desc,
           s.created_at desc,
           s.id desc
  limit 1
`;

const LIST_TRANSITIONS_SQL = `
  select
    transition_id::text as transition_id,
    previous_state,
    next_state,
    actor_user_id::text as actor_user_id,
    actor_role,
    occurred_at,
    reason,
    revocation_scope,
    revocation_without_full_notification
  from developer.component_release_transitions
  where release_id = $1::uuid
  order by occurred_at asc, transition_id asc
`;

const LOOKUP_TRUST_ANCHOR_ID_SQL = `
  select id::text as id
  from platform.signing_trust_anchors
  where key_ref_id = $1
    and key_version = $2::integer
    and environment = $3
    and status = 'ACTIVE'
  limit 1
`;

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function extractOptionalPublisherDisplayName(
  canonicalPayloadText: string | null,
  expectedOrgId: string,
  expectedPublisherKey: string
): string | undefined {
  if (!canonicalPayloadText) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(canonicalPayloadText) as {
      publisherIdentity?: {
        organizationId?: unknown;
        publisherKey?: unknown;
        displayName?: unknown;
      };
    };
    const pi = parsed.publisherIdentity;
    if (
      pi &&
      pi.organizationId === expectedOrgId &&
      pi.publisherKey === expectedPublisherKey &&
      typeof pi.displayName === "string"
    ) {
      return pi.displayName;
    }
  } catch {
    // Keep undefined; content integrity checks happen explicitly in Resolver.
  }
  return undefined;
}

function extractSignedReleaseIdIfMatching(
  canonicalPayloadText: string | null,
  expectedReleaseId: string
): string | undefined {
  if (!canonicalPayloadText) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(canonicalPayloadText) as {
      releaseIdentity?: {
        releaseId?: unknown;
      };
    };
    const signedReleaseId = parsed.releaseIdentity?.releaseId;
    if (typeof signedReleaseId === "string" && signedReleaseId === expectedReleaseId) {
      return signedReleaseId;
    }
  } catch {
    // Keep undefined; content integrity checks happen explicitly in Resolver.
  }
  return undefined;
}

function mapReleaseRow(row: ReleaseRow): StoredComponentReleaseRecord {
  return {
    releaseId: row.release_id,
    componentId: row.component_id,
    componentIdentity: {
      organizationId: row.organization_id,
      componentType: row.component_type,
      componentKey: row.component_key,
    },
    releaseIdentity: {
      releaseId: row.release_id,
      organizationId: row.organization_id,
      componentType: row.component_type,
      componentKey: row.component_key,
      version: row.version,
    },
    publisherIdentity: {
      organizationId: row.organization_id,
      publisherKey: row.publisher_key,
      ...(extractOptionalPublisherDisplayName(
        row.canonical_payload_text,
        row.organization_id,
        row.publisher_key
      ) !== undefined
        ? {
            displayName: extractOptionalPublisherDisplayName(
              row.canonical_payload_text,
              row.organization_id,
              row.publisher_key
            ),
          }
        : {}),
    },
    lifecycleState: row.lifecycle_state,
    payloadFormat: row.payload_format,
    legalPayloadDigest: row.legal_payload_digest,
    contentStorageRef: row.content_storage_ref,
    dependencyClosureStatus: row.dependency_closure_status,
    dependencyClosureDigest: row.dependency_closure_digest,
    executableMode: row.executable_mode,
    sourceDigest: row.source_digest,
    artifactDigest: row.artifact_digest,
    rightsScope: row.rights_scope_json,
    validatedAt: row.validated_at ? toIsoString(row.validated_at) : null,
    createdByUserId: row.created_by_user_id,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapWriteDatabaseError(error: unknown): RepositoryWriteError {
  const dbError =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : {};
  const code = typeof dbError.code === "string" ? dbError.code : "";
  const message = typeof dbError.message === "string" ? dbError.message : "";

  if (message.includes("IDEMPOTENCY_CONFLICT")) {
    return { code: "IDEMPOTENCY_CONFLICT", message: "Idempotency key reused with different request" };
  }
  if (code === "23505" && (message.includes("uq_release_") || message.includes("component_releases"))) {
    return { code: "RELEASE_ALREADY_EXISTS", message: "Component release already exists" };
  }
  if (
    message.includes("INVALID_STATE_TRANSITION") ||
    message.includes("TERMINAL_STATE_LOCKED") ||
    message.includes("NON_MONOTONIC_TIMESTAMP") ||
    message.includes("USE_SIGN_COMPONENT_RELEASE_FUNCTION") ||
    message.includes("RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE") ||
    message.includes("INVALID_STATE_FOR_SIGNING") ||
    message.includes("VALID_ACTIVE_SIGNATURE_REQUIRED_FOR_PUBLISH")
  ) {
    return { code: "INVALID_STATE_TRANSITION", message };
  }
  if (message.includes("IMMUTABLE_POST_VALIDATION_MUTATION")) {
    return { code: "IMMUTABLE_POST_VALIDATION_MUTATION", message };
  }
  if (
    code === "42501" ||
    message.includes("COMPONENT_AUTHORIZATION_DENIED") ||
    message.includes("COMPONENT_ACTOR_AUTH_REQUIRED") ||
    message.includes("COMPONENT_ACTOR_NOT_ACTIVE_OR_UNVERIFIED")
  ) {
    return { code: "AUTHORIZATION_DENIED", message: "Caller is not authorized for this component registry operation" };
  }
  if (
    message.includes("TRUST_ANCHOR_NOT_ACTIVE") ||
    message.includes("PROVIDER_METADATA_MISMATCH")
  ) {
    return { code: "TRUST_ANCHOR_UNAVAILABLE", message };
  }
  return { code: "REPOSITORY_UNAVAILABLE", message: "Component registry persistence operation failed" };
}

function executableDigestsFromPayload(payload: ComponentLegalPayload): {
  mode: "NOT_APPLICABLE" | "EXECUTABLE";
  sourceDigest: string | null;
  artifactDigest: string | null;
} {
  if (payload.executableMaterial.mode === "EXECUTABLE") {
    return {
      mode: "EXECUTABLE",
      sourceDigest: payload.executableMaterial.sourceDigest,
      artifactDigest: payload.executableMaterial.artifactDigest,
    };
  }
  return {
    mode: "NOT_APPLICABLE",
    sourceDigest: null,
    artifactDigest: null,
  };
}

export class PgComponentRegistryRepository implements ComponentRegistryRepository {
  private readonly correlationIdFactory: () => string;

  constructor(private readonly options: PgComponentRegistryRepositoryOptions) {
    this.correlationIdFactory = options.correlationIdFactory ?? randomUUID;
  }

  private async requireAuthUserId(
    context: VerifiedResolverContext
  ): Promise<string | null> {
    if (!isVerifiedResolverContext(context)) {
      return null;
    }
    const authUserId = await this.options.resolveVerifiedAuthUserId(context);
    if (!authUserId || !isValidUuid(authUserId)) {
      return null;
    }
    return authUserId;
  }

  public async createDraft(input: {
    readonly context: VerifiedResolverContext;
    readonly idempotencyKey: string;
    readonly initialTransition: StateTransitionRecord;
    readonly payload: ComponentLegalPayload;
    readonly canonicalPayloadJson: string;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId) {
      return {
        ok: false,
        error: {
          code: "AUTHORIZATION_DENIED",
          message: "Verified Zoon Auth subject UUID is required for createDraft",
        },
      };
    }

    const requestHash = computeCanonicalSha256({
      op: "component.draft.create",
      idempotencyKey: input.idempotencyKey,
      canonicalPayloadJson: input.canonicalPayloadJson,
      transitionId: input.initialTransition.transitionId,
      timestamp: input.initialTransition.timestamp,
    }).sha256;

    const exec = executableDigestsFromPayload(input.payload);
    const closureDigest =
      input.payload.dependencyClosure.status === "SEALED"
        ? input.payload.dependencyClosure.closureDigest
        : null;

    try {
      const releaseId = await withComponentWriterClient(
        authUserId,
        async (client) => {
          const res = await client.query<FunctionResultRow>(
            `select internal.create_component_release_draft(
              $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
              $13, $14, $15::jsonb, $16::jsonb, $17::jsonb, $18, $19::uuid[],
              $20::uuid, $21::timestamptz, $22, $23, $24
            ) as result`,
            [
              input.payload.componentIdentity.organizationId,
              input.payload.publisherIdentity.publisherKey,
              input.payload.componentIdentity.componentType,
              input.payload.componentIdentity.componentKey,
              input.payload.releaseIdentity.version,
              input.payload.manifest.displayName,
              input.payload.manifest.description,
              input.canonicalPayloadJson,
              null,
              input.payload.dependencyClosure.status,
              closureDigest,
              exec.mode,
              exec.sourceDigest,
              exec.artifactDigest,
              JSON.stringify(input.payload.executableMaterial),
              JSON.stringify(input.payload.capabilityContract),
              JSON.stringify(input.payload.rightsScope),
              input.payload.rightsScope.visibility,
              input.payload.rightsScope.allowedOrganizationIds,
              input.initialTransition.transitionId,
              input.initialTransition.timestamp,
              input.idempotencyKey,
              requestHash,
              this.correlationIdFactory(),
            ]
          );
          const id = res.rows[0]?.result?.releaseId;
          if (!id || !isValidUuid(id)) {
            throw new Error("CREATE_DRAFT_INVALID_RESPONSE");
          }
          return id;
        },
        this.options.writerPool
      );

      const loaded = await this.getReleaseById({
        context: input.context,
        releaseId,
      });
      if (loaded.status !== "FOUND") {
        return {
          ok: false,
          error: {
            code: "REPOSITORY_UNAVAILABLE",
            message: "Draft created but could not be read back under caller RLS scope",
          },
        };
      }
      return { ok: true, data: loaded.record };
    } catch (error) {
      return { ok: false, error: mapWriteDatabaseError(error) };
    }
  }

  /**
   * Fails closed until an approved `internal.update_component_release_draft`
   * SECURITY DEFINER function is added to the database schema (P3-2 SQL Gap #1).
   */
  public async updateDraft(): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>> {
    return {
      ok: false,
      error: {
        code: "REPOSITORY_UNAVAILABLE",
        message:
          "UPDATE_DRAFT_SQL_FUNCTION_NOT_AVAILABLE: P3-2 SQL draft provides no update_component_release_draft SECURITY DEFINER function; direct UPDATE is forbidden",
      },
    };
  }

  public async transitionReleaseState(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly idempotencyKey: string;
    readonly transition: StateTransitionRecord;
    readonly legalPayloadDigest?: string;
    readonly validatedAt?: string;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId) {
      return {
        ok: false,
        error: {
          code: "AUTHORIZATION_DENIED",
          message: "Verified Zoon Auth subject UUID is required for transitionReleaseState",
        },
      };
    }

    const requestHash = computeCanonicalSha256({
      op: "component.release.transition",
      releaseId: input.releaseId,
      idempotencyKey: input.idempotencyKey,
      targetState: input.transition.nextState,
      transitionId: input.transition.transitionId,
      timestamp: input.transition.timestamp,
      legalPayloadDigest: input.legalPayloadDigest ?? null,
    }).sha256;

    try {
      await withComponentWriterClient(
        authUserId,
        async (client) => {
          await client.query<FunctionResultRow>(
            `select internal.transition_component_release_state(
              $1::uuid, $2, $3, $4::uuid, $5::timestamptz, $6, $7, $8::boolean, $9, $10, $11
            ) as result`,
            [
              input.releaseId,
              input.transition.nextState,
              input.legalPayloadDigest ?? null,
              input.transition.transitionId,
              input.transition.timestamp,
              input.transition.reason,
              input.transition.scope,
              input.transition.revocationWithoutFullNotification,
              input.idempotencyKey,
              requestHash,
              this.correlationIdFactory(),
            ]
          );
        },
        this.options.writerPool
      );

      const loaded = await this.getReleaseById({
        context: input.context,
        releaseId: input.releaseId,
      });
      if (loaded.status !== "FOUND") {
        return {
          ok: false,
          error: {
            code: "REPOSITORY_UNAVAILABLE",
            message: "Transition committed but release could not be read back under caller RLS scope",
          },
        };
      }
      return { ok: true, data: loaded.record };
    } catch (error) {
      return { ok: false, error: mapWriteDatabaseError(error) };
    }
  }

  public async attachSignatureRecord(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly idempotencyKey: string;
    readonly signatureRecord: ComponentSignatureRecord;
    readonly transition: StateTransitionRecord;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId) {
      return {
        ok: false,
        error: {
          code: "AUTHORIZATION_DENIED",
          message: "Verified Zoon Auth subject UUID is required for attachSignatureRecord",
        },
      };
    }

    const sig = input.signatureRecord;
    let trustAnchorId: string | null = null;
    try {
      trustAnchorId = await withComponentReaderClient(
        authUserId,
        async (client) => {
          const res = await client.query<TrustAnchorIdRow>(
            LOOKUP_TRUST_ANCHOR_ID_SQL,
            [sig.keyRefId, sig.keyVersion, sig.providerEnvironment]
          );
          return res.rows[0]?.id ?? null;
        },
        this.options.readerPool
      );
    } catch {
      return {
        ok: false,
        error: {
          code: "TRUST_ANCHOR_UNAVAILABLE",
          message: "Failed to resolve active signing trust anchor",
        },
      };
    }

    if (!trustAnchorId) {
      return {
        ok: false,
        error: {
          code: "TRUST_ANCHOR_UNAVAILABLE",
          message: "No active trust anchor matches signature keyRefId, keyVersion, and environment",
        },
      };
    }

    const envelopeText = JSON.stringify(sig.certificationEnvelope);
    const requestHash = computeCanonicalSha256({
      op: "component.release.sign",
      releaseId: input.releaseId,
      idempotencyKey: input.idempotencyKey,
      certificationId: sig.certificationId,
      trustAnchorId,
      signedLegalPayloadDigest: sig.legalPayloadDigest,
    }).sha256;

    try {
      await withComponentWriterClient(
        authUserId,
        async (client) => {
          await client.query<FunctionResultRow>(
            `select internal.sign_component_release(
              $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8,
              $9::timestamptz, $10::uuid, $11, $12, $13
            ) as result`,
            [
              input.releaseId,
              sig.certificationId,
              trustAnchorId,
              sig.legalPayloadDigest,
              sig.providerId,
              sig.providerEnvironment,
              sig.trustLevel,
              envelopeText,
              sig.certificationEnvelope.signature.signedAt,
              input.transition.transitionId,
              input.idempotencyKey,
              requestHash,
              this.correlationIdFactory(),
            ]
          );
        },
        this.options.writerPool
      );

      const loaded = await this.getReleaseById({
        context: input.context,
        releaseId: input.releaseId,
      });
      if (loaded.status !== "FOUND") {
        return {
          ok: false,
          error: {
            code: "REPOSITORY_UNAVAILABLE",
            message: "Signature attached but release could not be read back under caller RLS scope",
          },
        };
      }
      return { ok: true, data: loaded.record };
    } catch (error) {
      return { ok: false, error: mapWriteDatabaseError(error) };
    }
  }

  public async getReleaseById(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<RepositoryReleaseLookupResult> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId) {
      return { status: "ACCESS_DENIED" };
    }
    if (!isValidUuid(input.releaseId)) {
      return { status: "NOT_FOUND" };
    }

    return withComponentReaderClient(
      authUserId,
      async (client) => {
        const res = await client.query<ReleaseRow>(GET_RELEASE_BY_ID_SQL, [
          input.releaseId,
        ]);
        const row = res.rows[0];
        if (!row) {
          return { status: "NOT_FOUND" };
        }
        return { status: "FOUND", record: mapReleaseRow(row) };
      },
      this.options.readerPool
    );
  }

  public async getReleaseForResolve(input: {
    readonly context: VerifiedResolverContext;
    readonly reference: ComponentReference;
  }): Promise<RepositoryReleaseLookupResult> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId) {
      return { status: "ACCESS_DENIED" };
    }

    return withComponentReaderClient(
      authUserId,
      async (client) => {
        const res = await client.query<ReleaseRow>(GET_RELEASE_FOR_RESOLVE_SQL, [
          input.reference.organizationId,
          input.reference.componentType,
          input.reference.componentKey,
          input.reference.version,
        ]);
        const row = res.rows[0];
        if (!row) {
          return { status: "NOT_FOUND" };
        }
        return { status: "FOUND", record: mapReleaseRow(row) };
      },
      this.options.readerPool
    );
  }

  public async loadReleaseContent(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly contentStorageRef: string | null;
  }): Promise<RepositoryContentLoadResult> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId || !isValidUuid(input.releaseId)) {
      return { status: "UNAVAILABLE", reason: "Caller not authorized to load content" };
    }

    return withComponentReaderClient(
      authUserId,
      async (client) => {
        const res = await client.query<ContentRow>(LOAD_RELEASE_CONTENT_SQL, [
          input.releaseId,
        ]);
        const row = res.rows[0];
        if (!row) {
          return { status: "UNAVAILABLE", reason: "Release content record unavailable" };
        }
        if (row.canonical_payload_text !== null) {
          return {
            status: "AVAILABLE",
            canonicalPayloadJson: row.canonical_payload_text,
            contentStorageRef: row.content_storage_ref,
          };
        }
        return {
          status: "UNAVAILABLE",
          reason: "EXTERNAL_CONTENT_STORAGE_NOT_IMPLEMENTED",
        };
      },
      this.options.readerPool
    );
  }

  public async getSignatureRecord(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<ComponentSignatureRecord | null> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId || !isValidUuid(input.releaseId)) {
      return null;
    }

    return withComponentReaderClient(
      authUserId,
      async (client) => {
        const res = await client.query<SignatureRow>(GET_LATEST_SIGNATURE_SQL, [
          input.releaseId,
        ]);
        const row = res.rows[0];
        if (!row) {
          return null;
        }
        let envelope: ArtifactCertificationEnvelopeV1;
        try {
          envelope = JSON.parse(row.certification_envelope_text) as ArtifactCertificationEnvelopeV1;
        } catch {
          throw new Error("STORED_CERTIFICATION_ENVELOPE_CORRUPT");
        }
        const displayName = extractOptionalPublisherDisplayName(
          row.canonical_payload_text,
          row.publisher_organization_id,
          row.publisher_key
        );
        const signedReleaseId = extractSignedReleaseIdIfMatching(
          row.canonical_payload_text,
          row.release_id
        );

        return {
          format: COMPONENT_SIGNATURE_RECORD_FORMAT,
          payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
          componentIdentity: {
            organizationId: row.organization_id,
            componentType: row.component_type,
            componentKey: row.component_key,
          },
          releaseIdentity: {
            ...(signedReleaseId !== undefined ? { releaseId: signedReleaseId } : {}),
            organizationId: row.organization_id,
            componentType: row.component_type,
            componentKey: row.component_key,
            version: row.version,
          },
          publisherIdentity: {
            organizationId: row.publisher_organization_id,
            publisherKey: row.publisher_key,
            ...(displayName !== undefined ? { displayName } : {}),
          },
          digestAlgorithm: row.digest_algorithm,
          legalPayloadDigest: row.signed_legal_payload_digest,
          signatureAlgorithm: row.signature_algorithm,
          keyRefId: row.key_ref_id,
          keyVersion: Number(row.key_version),
          providerId: row.provider_id,
          providerEnvironment: row.provider_environment,
          trustLevel: row.trust_level,
          certificationId: row.certification_id,
          certificationEnvelope: envelope,
          authorizationBoundary: "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION",
        };
      },
      this.options.readerPool
    );
  }

  public async listTransitionHistory(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<readonly StateTransitionRecord[]> {
    const authUserId = await this.requireAuthUserId(input.context);
    if (!authUserId || !isValidUuid(input.releaseId)) {
      return [];
    }

    return withComponentReaderClient(
      authUserId,
      async (client) => {
        const res = await client.query<TransitionRow>(LIST_TRANSITIONS_SQL, [
          input.releaseId,
        ]);
        return res.rows.map((row) => ({
          transitionId: row.transition_id,
          previousState: row.previous_state,
          nextState: row.next_state,
          actor: {
            actorId: row.actor_user_id,
            actorRole: row.actor_role,
          },
          timestamp: toIsoString(row.occurred_at),
          reason: row.reason,
          scope: row.revocation_scope,
          revocationWithoutFullNotification: row.revocation_without_full_notification,
        }));
      },
      this.options.readerPool
    );
  }
}
