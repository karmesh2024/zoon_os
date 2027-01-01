jest.mock("server-only", () => ({}));

import type { Pool, PoolClient } from "pg";
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  COMPONENT_SIGNATURE_RECORD_FORMAT,
  type ComponentLegalPayload,
  type ComponentSignatureRecord,
  canonicalizeComponentLegalPayload,
  computeComponentLegalDigest,
} from "@/core/component-registry/p2-index";
import {
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  type VerifiedResolverContext,
} from "@/core/component-registry/p3-index";
import { PgComponentRegistryRepository } from "./pg-component-registry-repository";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const COMPONENT_ID = "aa111111-1111-4111-8111-111111111111";
const RELEASE_ID = "cb394a07-4967-4110-ac41-9882fb33af82";
const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0"; // identity.users.id
const AUTH_UID = "4c47968d-8a55-4a75-81db-6e460da724d4"; // auth.users.id (intentionally distinct from USER_ID)
const TX_ID = "90000000-0000-4000-8000-000000000001";
const CERT_ID = "550e8400-e29b-41d4-a716-446655440000";
const ANCHOR_ID = "70000000-0000-4000-8000-000000000001";
const TS = "2027-01-01T12:00:00.000Z";

function makeContext(): VerifiedResolverContext {
  return issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: USER_ID,
    organizationId: ORG_ID,
    isPlatformOperator: false,
    permissions: ["developer.components.manage", "developer.components.resolve"],
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: TS,
  });
}

function makePayload(): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.pg-repo",
    },
    releaseIdentity: {
      releaseId: RELEASE_ID,
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.pg-repo",
      version: "1.0.0",
    },
    publisherIdentity: {
      organizationId: ORG_ID,
      publisherKey: "zoon.publisher.core",
      displayName: "Zoon Core Publisher",
    },
    manifest: {
      componentType: "Tool",
      displayName: "PG Repo Tool",
      description: "Tests PgComponentRegistryRepository mapping.",
      spec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    },
    content: { mode: "read" },
    capabilityContract: {
      declaredCapabilities: ["tool.read"],
      requiredCapabilities: [],
      restrictedSystemClaimsForbidden: true,
      ioSchemaDeclared: true,
      declaredDependencyRefs: [],
    },
    dependencyClosure: {
      status: "EMPTY",
      pinnedReferences: [],
    },
    executableMaterial: {
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Declarative tool definition without compiled executable bytes.",
    },
    rightsScope: {
      visibility: "PRIVATE_ORG",
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

function makeReleaseRow(
  payload: ComponentLegalPayload,
  canonicalPayloadJson: string,
  overrides?: Record<string, unknown>
) {
  return {
    release_id: RELEASE_ID,
    component_id: COMPONENT_ID,
    organization_id: ORG_ID,
    publisher_key: payload.publisherIdentity.publisherKey,
    component_type: "Tool",
    component_key: payload.componentIdentity.componentKey,
    version: "1.0.0",
    lifecycle_state: "DRAFT",
    payload_format: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    canonical_payload_text: canonicalPayloadJson,
    content_storage_ref: null,
    legal_payload_digest: null,
    dependency_closure_status: "EMPTY",
    dependency_closure_digest: null,
    executable_mode: "NOT_APPLICABLE",
    source_digest: null,
    artifact_digest: null,
    rights_scope_json: payload.rightsScope,
    validated_at: null,
    created_by_user_id: USER_ID,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

function makeMockPool(handler: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>) {
  const calls: Array<{ text: string; params?: unknown[] }> = [];
  const release = jest.fn();
  const client = {
    query: jest.fn(async (text: string, params?: unknown[]) => {
      calls.push({ text, params });
      return handler(text, params);
    }),
    release,
  } as unknown as PoolClient;
  const pool = {
    connect: jest.fn(async () => client),
  } as unknown as Pool;
  return { pool, calls, release };
}

describe("PgComponentRegistryRepository (P3-3)", () => {
  it("creates draft using resolved authUserId (distinct from actorUserId) and reloads under reader RLS", async () => {
    const payload = makePayload();
    const canonical = canonicalizeComponentLegalPayload(payload);

    const writer = makeMockPool(async (text) => {
      if (text.includes("internal.create_component_release_draft")) {
        return { rows: [{ result: { releaseId: RELEASE_ID } }] };
      }
      return { rows: [] };
    });
    const reader = makeMockPool(async (text) => {
      if (text.includes("from developer.component_releases")) {
        return { rows: [makeReleaseRow(payload, canonical)] };
      }
      return { rows: [] };
    });

    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: reader.pool,
      writerPool: writer.pool,
      correlationIdFactory: () => "corr-fixed-1",
    });

    const res = await repo.createDraft({
      context: makeContext(),
      idempotencyKey: "idem-1",
      initialTransition: {
        transitionId: TX_ID,
        previousState: null,
        nextState: "DRAFT",
        actor: { actorId: USER_ID, actorRole: "DEVELOPER_AUTHOR" },
        timestamp: TS,
        reason: "Initial draft",
        scope: null,
        revocationWithoutFullNotification: false,
      },
      payload,
      canonicalPayloadJson: canonical,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.releaseId).toBe(RELEASE_ID);
      expect(res.data.publisherIdentity.displayName).toBe("Zoon Core Publisher");
    }
    // Must bind request.jwt.claim.sub to AUTH_UID, NEVER USER_ID
    expect(writer.calls[1].params).toEqual([AUTH_UID]);
    expect(reader.calls[1].params).toEqual([AUTH_UID]);
    expect(writer.calls[2].params?.[7]).toBe(canonical);
    expect(writer.calls[2].params?.[23]).toBe("corr-fixed-1");
  });

  it("fails closed when authUserId cannot be resolved without opening any DB connection", async () => {
    const reader = makeMockPool(async () => ({ rows: [] }));
    const writer = makeMockPool(async () => ({ rows: [] }));
    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => null,
      readerPool: reader.pool,
      writerPool: writer.pool,
    });

    const res = await repo.createDraft({
      context: makeContext(),
      idempotencyKey: "idem-unauth",
      initialTransition: {
        transitionId: TX_ID,
        previousState: null,
        nextState: "DRAFT",
        actor: { actorId: USER_ID, actorRole: "DEVELOPER_AUTHOR" },
        timestamp: TS,
        reason: "Initial draft",
        scope: null,
        revocationWithoutFullNotification: false,
      },
      payload: makePayload(),
      canonicalPayloadJson: canonicalizeComponentLegalPayload(makePayload()),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("AUTHORIZATION_DENIED");
    expect(writer.pool.connect).not.toHaveBeenCalled();
    expect(reader.pool.connect).not.toHaveBeenCalled();
  });

  it("fails closed on updateDraft because P3-2 SQL draft provides no update_component_release_draft function", async () => {
    const reader = makeMockPool(async () => ({ rows: [] }));
    const writer = makeMockPool(async () => ({ rows: [] }));
    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: reader.pool,
      writerPool: writer.pool,
    });

    const res = await repo.updateDraft();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("REPOSITORY_UNAVAILABLE");
      expect(res.error.message).toContain("UPDATE_DRAFT_SQL_FUNCTION_NOT_AVAILABLE");
    }
    expect(writer.pool.connect).not.toHaveBeenCalled();
  });

  it("maps SQL transition errors cleanly and preserves fail-closed retirement denial", async () => {
    const writer = makeMockPool(async (text) => {
      if (text.includes("internal.transition_component_release_state")) {
        throw new Error("RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE");
      }
      return { rows: [] };
    });
    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: makeMockPool(async () => ({ rows: [] })).pool,
      writerPool: writer.pool,
    });

    const res = await repo.transitionReleaseState({
      context: makeContext(),
      releaseId: RELEASE_ID,
      idempotencyKey: "idem-retire",
      transition: {
        transitionId: TX_ID,
        previousState: "DEPRECATED",
        nextState: "RETIRED",
        actor: { actorId: USER_ID, actorRole: "PLATFORM_SECURITY" },
        timestamp: TS,
        reason: "Attempt retire",
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID_STATE_TRANSITION");
    expect(writer.calls[writer.calls.length - 1].text).toBe("ROLLBACK");
  });

  it("resolves trust_anchor_id before signing and fails closed if no active anchor exists", async () => {
    const payload = makePayload();
    const canonical = canonicalizeComponentLegalPayload(payload);
    const digest = computeComponentLegalDigest(payload).sha256;
    const signatureRecord: ComponentSignatureRecord = {
      format: COMPONENT_SIGNATURE_RECORD_FORMAT,
      payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
      componentIdentity: payload.componentIdentity,
      releaseIdentity: payload.releaseIdentity,
      publisherIdentity: payload.publisherIdentity,
      digestAlgorithm: "SHA-256",
      legalPayloadDigest: digest,
      signatureAlgorithm: "ED25519_BASE64",
      keyRefId: "zoon-key-1",
      keyVersion: 1,
      providerId: "local-development",
      providerEnvironment: "test",
      trustLevel: "NON_PRODUCTION_LOCAL",
      certificationId: CERT_ID,
      certificationEnvelope: {
        format: "ZOON_ARTIFACT_CERTIFICATION_V1",
        statement: {
          statementType: "ZOON_ARTIFACT_CERTIFICATION",
          statementVersion: 1,
          manifestVersion: COMPONENT_LEGAL_PAYLOAD_FORMAT,
          artifactId: `urn:zoon:component:${ORG_ID}:Tool:zoon.tools.pg-repo`,
          artifactVersion: "1.0.0",
          contentSha256: digest,
          certificationId: CERT_ID,
          issuer: "ZOON_CERTIFICATION_AUTHORITY",
          keyRefId: "zoon-key-1",
          keyVersion: 1,
          purpose: "artifact-signing",
        },
        signature: {
          algorithm: "ED25519_BASE64",
          keyRefId: "zoon-key-1",
          signatureBase64: "dGVzdA==",
          signedAt: TS,
        },
      },
      authorizationBoundary: "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION",
    };

    const missingAnchorRepo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: makeMockPool(async () => ({ rows: [] })).pool,
      writerPool: makeMockPool(async () => ({ rows: [] })).pool,
    });
    const denied = await missingAnchorRepo.attachSignatureRecord({
      context: makeContext(),
      releaseId: RELEASE_ID,
      idempotencyKey: "idem-sign-missing",
      signatureRecord,
      transition: {
        transitionId: TX_ID,
        previousState: "VALIDATED",
        nextState: "SIGNED",
        actor: { actorId: USER_ID, actorRole: "PLATFORM_SECURITY" },
        timestamp: TS,
        reason: null,
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error.code).toBe("TRUST_ANCHOR_UNAVAILABLE");

    const reader = makeMockPool(async (text) => {
      if (text.includes("from platform.signing_trust_anchors")) {
        return { rows: [{ id: ANCHOR_ID }] };
      }
      if (text.includes("from developer.component_releases")) {
        return {
          rows: [
            makeReleaseRow(payload, canonical, {
              lifecycle_state: "SIGNED",
              legal_payload_digest: digest,
              validated_at: TS,
            }),
          ],
        };
      }
      return { rows: [] };
    });
    const writer = makeMockPool(async () => ({
      rows: [{ result: { releaseId: RELEASE_ID, lifecycleState: "SIGNED" } }],
    }));

    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: reader.pool,
      writerPool: writer.pool,
    });
    const attached = await repo.attachSignatureRecord({
      context: makeContext(),
      releaseId: RELEASE_ID,
      idempotencyKey: "idem-sign-ok",
      signatureRecord,
      transition: {
        transitionId: TX_ID,
        previousState: "VALIDATED",
        nextState: "SIGNED",
        actor: { actorId: USER_ID, actorRole: "PLATFORM_SECURITY" },
        timestamp: TS,
        reason: null,
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    expect(attached.ok).toBe(true);
    expect(writer.calls[2].params?.[2]).toBe(ANCHOR_ID);
  });

  it("loads inline content, reports external storage unavailable, reconstructs signatures, and lists transitions", async () => {
    const payload = makePayload();
    const canonical = canonicalizeComponentLegalPayload(payload);
    const digest = computeComponentLegalDigest(payload).sha256;
    const envelope = {
      format: "ZOON_ARTIFACT_CERTIFICATION_V1",
      statement: {
        statementType: "ZOON_ARTIFACT_CERTIFICATION",
        statementVersion: 1,
        manifestVersion: COMPONENT_LEGAL_PAYLOAD_FORMAT,
        artifactId: `urn:zoon:component:${ORG_ID}:Tool:zoon.tools.pg-repo`,
        artifactVersion: "1.0.0",
        contentSha256: digest,
        certificationId: CERT_ID,
        issuer: "ZOON_CERTIFICATION_AUTHORITY",
        keyRefId: "zoon-key-1",
        keyVersion: 1,
        purpose: "artifact-signing",
      },
      signature: {
        algorithm: "ED25519_BASE64",
        keyRefId: "zoon-key-1",
        signatureBase64: "dGVzdA==",
        signedAt: TS,
      },
    };

    const reader = makeMockPool(async (text) => {
      if (text.includes("select\n    canonical_payload_text")) {
        return {
          rows: [{ canonical_payload_text: null, content_storage_ref: "s3://private/obj" }],
        };
      }
      if (text.includes("from platform.component_release_signatures")) {
        return {
          rows: [
            {
              release_id: RELEASE_ID,
              organization_id: ORG_ID,
              component_type: "Tool",
              component_key: payload.componentIdentity.componentKey,
              version: "1.0.0",
              publisher_organization_id: ORG_ID,
              publisher_key: payload.publisherIdentity.publisherKey,
              canonical_payload_text: canonical,
              certification_id: CERT_ID,
              digest_algorithm: "SHA-256",
              signed_legal_payload_digest: digest,
              signature_algorithm: "ED25519_BASE64",
              key_ref_id: "zoon-key-1",
              key_version: 1,
              provider_id: "local-development",
              provider_environment: "test",
              trust_level: "NON_PRODUCTION_LOCAL",
              certification_envelope_text: JSON.stringify(envelope),
            },
          ],
        };
      }
      if (text.includes("from developer.component_release_transitions")) {
        return {
          rows: [
            {
              transition_id: TX_ID,
              previous_state: null,
              next_state: "DRAFT",
              actor_user_id: USER_ID,
              actor_role: "DEVELOPER_AUTHOR",
              occurred_at: new Date(TS),
              reason: "Initial draft created",
              revocation_scope: null,
              revocation_without_full_notification: false,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const repo = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: reader.pool,
    });

    const extContent = await repo.loadReleaseContent({
      context: makeContext(),
      releaseId: RELEASE_ID,
      contentStorageRef: "s3://private/obj",
    });
    expect(extContent).toEqual({
      status: "UNAVAILABLE",
      reason: "EXTERNAL_CONTENT_STORAGE_NOT_IMPLEMENTED",
    });

    const sig = await repo.getSignatureRecord({
      context: makeContext(),
      releaseId: RELEASE_ID,
    });
    expect(sig?.releaseIdentity.releaseId).toBe(RELEASE_ID);
    expect(sig?.publisherIdentity.displayName).toBe("Zoon Core Publisher");
    expect(sig?.authorizationBoundary).toBe(
      "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION"
    );

    // When the signed payload omitted releaseId (DB-generated UUID), getSignatureRecord
    // must NOT fabricate releaseIdentity.releaseId from row.release_id.
    const payloadWithoutReleaseId = makePayload();
    delete payloadWithoutReleaseId.releaseIdentity.releaseId;
    const canonicalNoReleaseId = canonicalizeComponentLegalPayload(payloadWithoutReleaseId);
    const noReleaseIdReader = makeMockPool(async (text) => {
      if (text.includes("from platform.component_release_signatures")) {
        return {
          rows: [
            {
              release_id: RELEASE_ID,
              organization_id: ORG_ID,
              component_type: "Tool",
              component_key: payload.componentIdentity.componentKey,
              version: "1.0.0",
              publisher_organization_id: ORG_ID,
              publisher_key: payload.publisherIdentity.publisherKey,
              canonical_payload_text: canonicalNoReleaseId,
              certification_id: CERT_ID,
              digest_algorithm: "SHA-256",
              signed_legal_payload_digest: digest,
              signature_algorithm: "ED25519_BASE64",
              key_ref_id: "zoon-key-1",
              key_version: 1,
              provider_id: "local-development",
              provider_environment: "test",
              trust_level: "NON_PRODUCTION_LOCAL",
              certification_envelope_text: JSON.stringify(envelope),
            },
          ],
        };
      }
      return { rows: [] };
    });
    const sigNoReleaseId = await new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async () => AUTH_UID,
      readerPool: noReleaseIdReader.pool,
    }).getSignatureRecord({
      context: makeContext(),
      releaseId: RELEASE_ID,
    });
    expect(sigNoReleaseId?.releaseIdentity.releaseId).toBeUndefined();

    const history = await repo.listTransitionHistory({
      context: makeContext(),
      releaseId: RELEASE_ID,
    });
    expect(history).toHaveLength(1);
    expect(history[0].timestamp).toBe(TS);
  });
});
