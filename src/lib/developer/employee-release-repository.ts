import "server-only";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { buildZoonPgTlsConfig } from "@/lib/database/zoon-pg-tls";
import { withComponentReaderClient } from "@/lib/platform/pg-component-registry-client";
import type { ComponentType } from "@/core/component-registry";
import { computeCanonicalSha256 } from "@/core/component-registry/p2-index";
import {
  EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
  type EmployeeCompatibility,
  type EmployeeComponentBinding,
  type EmployeeReleaseDraftInput,
  type EmployeeReleaseLegalPayload,
  type EmployeeReleaseState,
  type EmployeeReleaseVerificationEvidence,
  verifyStoredEmployeePackageIntegrity,
  type StoredPackageIntegrityStatus,
} from "@/core/employee-release";

/**
 * Dedicated PostgreSQL repository for Developer Domain EmployeeReleasePackage.
 *
 * Security boundaries:
 * - Reader uses ONLY `ZOON_EMPLOYEE_READER_DATABASE_URL` (`zoon_employee_reader`).
 * - Writer uses ONLY `ZOON_EMPLOYEE_WRITER_DATABASE_URL` (`zoon_employee_writer`).
 * - Published component lookup reuses `withComponentReaderClient` (`zoon_component_reader`).
 * - Zero `service_role`, zero `localStorage`, zero in-memory mock fallback.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class EmployeeReleaseRepositoryError extends Error {
  constructor(
    public readonly code:
      | "DATABASE_NOT_CONFIGURED"
      | "AUTHORIZATION_DENIED"
      | "NOT_FOUND"
      | "VERSION_CONFLICT"
      | "LINEAGE_MISMATCH"
      | "IMMUTABLE_PACKAGE"
      | "DRAFT_REVISION_CONFLICT"
      | "INVALID_STATE_TRANSITION"
      | "IDEMPOTENCY_CONFLICT"
      | "DIGEST_MISMATCH"
      | "EMPLOYEE_PACKAGE_COMPONENTS_EMPTY"
      | "COMPONENT_NOT_PUBLISHED"
      | "COMPONENT_DIGEST_MISMATCH"
      | "COMPONENT_SIGNATURE_OR_ANCHOR_INVALID"
      | "COMPONENT_PRIVATE_ORG_ACCESS_DENIED"
      | "UNAVAILABLE",
    message?: string
  ) {
    super(message ?? code);
    this.name = "EmployeeReleaseRepositoryError";
  }
}

export interface PublishedComponentOption {
  readonly releaseId: string;
  readonly organizationId: string;
  readonly componentType: ComponentType;
  readonly componentKey: string;
  readonly version: string;
  readonly legalPayloadDigest: string;
  readonly visibility: string;
  readonly publisherKey: string;
  readonly displayName: string;
  readonly description: string;
  readonly declaredCapabilities: readonly string[];
  readonly requiredCapabilities: readonly string[];
}

export interface EmployeePackageSummary {
  readonly packageId: string;
  readonly organizationId: string;
  readonly employeeKey: string;
  readonly version: string;
  readonly previousPackageId: string | null;
  readonly previousPackageVersion: string | null;
  readonly publisherKey: string;
  readonly publisherDisplayName: string | null;
  readonly employeeDisplayName: string;
  readonly employeeRoleTitle: string;
  readonly employeeResponsibilitySummary: string;
  readonly operatingScope: string;
  readonly lifecycleState: EmployeeReleaseState;
  readonly draftRevision: number;
  readonly packageDigest: string | null;
  readonly dependencyClosureDigest: string | null;
  readonly bindingCount: number;
  readonly verifiedAt: string | null;
  readonly issuedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EmployeePackageTransitionItem {
  readonly transitionId: string;
  readonly previousState: EmployeeReleaseState | null;
  readonly nextState: EmployeeReleaseState;
  readonly actorUserId: string;
  readonly occurredAt: string;
  readonly reason: string | null;
}

export interface EmployeePackageDetail extends EmployeePackageSummary {
  readonly payloadFormat: string;
  readonly canonicalPayloadText: string | null;
  readonly componentBindings: readonly EmployeeComponentBinding[];
  readonly compatibility: EmployeeCompatibility;
  readonly verificationEvidence: EmployeeReleaseVerificationEvidence | null;
  readonly integrityCheck: StoredPackageIntegrityStatus | null;
  readonly transitions: readonly EmployeePackageTransitionItem[];
}

interface PackageRow extends QueryResultRow {
  id: string;
  organization_id: string;
  employee_key: string;
  version: string;
  previous_package_id: string | null;
  previous_package_version: string | null;
  publisher_key: string;
  publisher_display_name: string | null;
  employee_display_name: string;
  employee_role_title: string;
  employee_responsibility_summary: string;
  operating_scope: string;
  lifecycle_state: EmployeeReleaseState;
  draft_revision: number;
  payload_format: string;
  canonical_payload_text: string | null;
  package_digest: string | null;
  dependency_closure_digest: string | null;
  component_bindings_json: EmployeeComponentBinding[];
  compatibility_json: EmployeeCompatibility;
  verification_evidence_json: EmployeeReleaseVerificationEvidence | null;
  verified_at: Date | string | null;
  issued_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface TransitionRow extends QueryResultRow {
  transition_id: string;
  previous_state: EmployeeReleaseState | null;
  next_state: EmployeeReleaseState;
  actor_user_id: string;
  occurred_at: Date | string;
  reason: string | null;
}

interface PublishedComponentRow extends QueryResultRow {
  release_id: string;
  organization_id: string;
  component_type: ComponentType;
  component_key: string;
  version: string;
  legal_payload_digest: string;
  visibility: string;
  publisher_key: string;
  display_name: string;
  description: string;
  capability_contract_json: {
    declaredCapabilities?: string[];
    requiredCapabilities?: string[];
  };
}

interface FnResultRow extends QueryResultRow {
  result: { packageId?: string } | null;
}

let employeeReaderPool: Pool | null = null;
let employeeWriterPool: Pool | null = null;

function getEmployeeReaderPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_EMPLOYEE_READER_DATABASE_URL,
    () => new EmployeeReleaseRepositoryError("DATABASE_NOT_CONFIGURED")
  );
  if (!employeeReaderPool) {
    employeeReaderPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-employee-release-reader",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      statement_timeout: 5_000,
      keepAlive: true,
    });
  }
  return employeeReaderPool;
}

function getEmployeeWriterPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_EMPLOYEE_WRITER_DATABASE_URL,
    () => new EmployeeReleaseRepositoryError("DATABASE_NOT_CONFIGURED")
  );
  if (!employeeWriterPool) {
    employeeWriterPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-employee-release-writer",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 10_000,
      statement_timeout: 8_000,
      keepAlive: true,
    });
  }
  return employeeWriterPool;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

async function withEmployeeClient<T>(
  pool: Pool,
  readOnly: boolean,
  verifiedAuthUserId: string,
  operation: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!UUID_PATTERN.test(verifiedAuthUserId)) {
    throw new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED");
  }
  const client = await pool.connect();
  let open = false;
  try {
    await client.query(readOnly ? "BEGIN READ ONLY" : "BEGIN");
    open = true;
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      verifiedAuthUserId,
    ]);
    const res = await operation(client);
    await client.query("COMMIT");
    open = false;
    return res;
  } catch (err) {
    if (open) {
      await client.query("ROLLBACK").catch(() => {});
    }
    throw err;
  } finally {
    client.release();
  }
}

function mapDbError(err: unknown): EmployeeReleaseRepositoryError {
  if (err instanceof EmployeeReleaseRepositoryError) return err;
  const dbErr =
    typeof err === "object" && err !== null
      ? (err as { code?: unknown; message?: unknown })
      : {};
  const code = typeof dbErr.code === "string" ? dbErr.code : "";
  const msg = typeof dbErr.message === "string" ? dbErr.message : "";

  if (
    code === "42501" ||
    msg.includes("EMPLOYEE_AUTHORIZATION_DENIED") ||
    msg.includes("COMPONENT_ACTOR_AUTH_REQUIRED") ||
    msg.includes("COMPONENT_ACTOR_NOT_ACTIVE_OR_UNVERIFIED")
  ) {
    return new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED", msg);
  }
  if (msg.includes("EMPLOYEE_PACKAGE_NOT_FOUND") || msg.includes("PREVIOUS_EMPLOYEE_PACKAGE_NOT_FOUND")) {
    return new EmployeeReleaseRepositoryError("NOT_FOUND", msg);
  }
  if (
    msg.includes("PREVIOUS_EMPLOYEE_PACKAGE_EMPLOYEE_MISMATCH") ||
    msg.includes("PREVIOUS_EMPLOYEE_PACKAGE_VERSION_MISMATCH") ||
    msg.includes("fk_emp_pkg_previous") ||
    msg.includes("ck_emp_pkg_lineage_diff_version") ||
    msg.includes("ck_emp_pkg_lineage_not_self")
  ) {
    return new EmployeeReleaseRepositoryError("LINEAGE_MISMATCH", msg);
  }
  if (code === "23505" && msg.includes("uq_emp_pkg_org_key_version")) {
    return new EmployeeReleaseRepositoryError("VERSION_CONFLICT", msg);
  }
  if (
    msg.includes("DRAFT_REVISION_CONFLICT") ||
    msg.includes("DRAFT_REVISION_REQUIRED") ||
    msg.includes("DRAFT_REVISION_NOT_INCREMENTED") ||
    msg.includes("EMPLOYEE_PACKAGE_DRAFT_MUTATED_DURING_VERIFY")
  ) {
    return new EmployeeReleaseRepositoryError("DRAFT_REVISION_CONFLICT", msg);
  }
  if (msg.includes("IMMUTABLE")) {
    return new EmployeeReleaseRepositoryError("IMMUTABLE_PACKAGE", msg);
  }
  if (msg.includes("INVALID_STATE_TRANSITION")) {
    return new EmployeeReleaseRepositoryError("INVALID_STATE_TRANSITION", msg);
  }
  if (msg.includes("IDEMPOTENCY_CONFLICT")) {
    return new EmployeeReleaseRepositoryError("IDEMPOTENCY_CONFLICT", msg);
  }
  if (msg.includes("EMPLOYEE_PACKAGE_COMPONENTS_EMPTY")) {
    return new EmployeeReleaseRepositoryError("EMPLOYEE_PACKAGE_COMPONENTS_EMPTY", msg);
  }
  if (msg.includes("COMPONENT_PRIVATE_ORG_ACCESS_DENIED")) {
    return new EmployeeReleaseRepositoryError("COMPONENT_PRIVATE_ORG_ACCESS_DENIED", msg);
  }
  if (msg.includes("COMPONENT_NOT_PUBLISHED")) {
    return new EmployeeReleaseRepositoryError("COMPONENT_NOT_PUBLISHED", msg);
  }
  if (msg.includes("COMPONENT_DIGEST_MISMATCH")) {
    return new EmployeeReleaseRepositoryError("COMPONENT_DIGEST_MISMATCH", msg);
  }
  if (msg.includes("COMPONENT_SIGNATURE_OR_ANCHOR_INVALID")) {
    return new EmployeeReleaseRepositoryError("COMPONENT_SIGNATURE_OR_ANCHOR_INVALID", msg);
  }
  if (msg.includes("DIGEST_MISMATCH")) {
    return new EmployeeReleaseRepositoryError("DIGEST_MISMATCH", msg);
  }
  return new EmployeeReleaseRepositoryError("UNAVAILABLE", msg || "Employee release repository unavailable");
}

function mapSummary(row: PackageRow): EmployeePackageSummary {
  const bindings = Array.isArray(row.component_bindings_json)
    ? row.component_bindings_json
    : [];
  return {
    packageId: row.id,
    organizationId: row.organization_id,
    employeeKey: row.employee_key,
    version: row.version,
    previousPackageId: row.previous_package_id,
    previousPackageVersion: row.previous_package_version,
    publisherKey: row.publisher_key,
    publisherDisplayName: row.publisher_display_name,
    employeeDisplayName: row.employee_display_name,
    employeeRoleTitle: row.employee_role_title,
    employeeResponsibilitySummary: row.employee_responsibility_summary,
    operatingScope: row.operating_scope,
    lifecycleState: row.lifecycle_state,
    draftRevision: Number(row.draft_revision),
    packageDigest: row.package_digest,
    dependencyClosureDigest: row.dependency_closure_digest,
    bindingCount: bindings.length,
    verifiedAt: row.verified_at ? toIso(row.verified_at) : null,
    issuedAt: row.issued_at ? toIso(row.issued_at) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapDetail(
  row: PackageRow,
  transitions: TransitionRow[]
): EmployeePackageDetail {
  const integrityCheck =
    row.canonical_payload_text && row.package_digest
      ? verifyStoredEmployeePackageIntegrity({
          canonicalPayloadText: row.canonical_payload_text,
          expectedDigest: row.package_digest,
        })
      : null;

  return {
    ...mapSummary(row),
    payloadFormat: row.payload_format,
    canonicalPayloadText: row.canonical_payload_text,
    componentBindings: row.component_bindings_json,
    compatibility: row.compatibility_json,
    verificationEvidence: row.verification_evidence_json,
    integrityCheck,
    transitions: transitions.map((t) => ({
      transitionId: t.transition_id,
      previousState: t.previous_state,
      nextState: t.next_state,
      actorUserId: t.actor_user_id,
      occurredAt: toIso(t.occurred_at),
      reason: t.reason,
    })),
  };
}

export interface DeveloperOrgPrincipal {
  readonly authorized: true;
  readonly userId: string;
  readonly organizationId: string;
  readonly membershipId: string;
  readonly roleKeys: readonly string[];
  readonly permissions: readonly string[];
}

export interface DeniedDeveloperOrgPrincipal {
  readonly authorized: false;
  readonly userId: string;
  readonly reason: string;
}

export async function resolveDeveloperOrgPrincipal(
  verifiedAuthUserId: string,
  organizationId: string
): Promise<DeveloperOrgPrincipal | DeniedDeveloperOrgPrincipal> {
  if (!UUID_PATTERN.test(organizationId)) {
    throw new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED");
  }
  try {
    return await withEmployeeClient(
      getEmployeeReaderPool(),
      true,
      verifiedAuthUserId,
      async (client) => {
        const res = await client.query<{
          principal: {
            authorized: boolean;
            userId: string;
            organizationId?: string;
            membershipId?: string;
            roleKeys?: string[];
            permissions?: string[];
            reason?: string;
          } | null;
        }>(
          `select internal.resolve_developer_org_principal($1::uuid) as principal`,
          [organizationId]
        );
        const raw = res.rows[0]?.principal;
        if (!raw || typeof raw.userId !== "string") {
          throw new EmployeeReleaseRepositoryError("UNAVAILABLE");
        }
        if (!raw.authorized) {
          return {
            authorized: false,
            userId: raw.userId,
            reason: raw.reason ?? "ORGANIZATION_MEMBERSHIP_REQUIRED",
          };
        }
        return {
          authorized: true,
          userId: raw.userId,
          organizationId: raw.organizationId ?? organizationId,
          membershipId: raw.membershipId ?? "",
          roleKeys: Array.isArray(raw.roleKeys) ? raw.roleKeys : [],
          permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
        };
      }
    );
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function listPublishedComponentsForEmployeeBuilder(
  verifiedAuthUserId: string,
  organizationId: string
): Promise<PublishedComponentOption[]> {
  if (!UUID_PATTERN.test(organizationId)) {
    throw new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED");
  }
  try {
    return await withComponentReaderClient(verifiedAuthUserId, async (client) => {
      const res = await client.query<PublishedComponentRow>(
        `
        select
          r.id::text as release_id,
          r.organization_id::text as organization_id,
          r.component_type,
          r.component_key,
          r.version,
          r.legal_payload_digest,
          r.visibility,
          r.publisher_key,
          c.display_name,
          c.description,
          r.capability_contract_json
        from developer.component_releases r
        join developer.components c on c.id = r.component_id
        where r.lifecycle_state = 'PUBLISHED'
          and r.legal_payload_digest is not null
          and (
            r.organization_id = $1::uuid
            or r.visibility = 'MARKETPLACE_LISTED'
            or $1::uuid = any(r.allowed_organization_ids)
          )
        order by r.component_type asc, r.component_key asc, r.version desc
        limit 200
      `,
        [organizationId]
      );
      return res.rows.map((row) => ({
        releaseId: row.release_id,
        organizationId: row.organization_id,
        componentType: row.component_type,
        componentKey: row.component_key,
        version: row.version,
        legalPayloadDigest: row.legal_payload_digest,
        visibility: row.visibility,
        publisherKey: row.publisher_key,
        displayName: row.display_name,
        description: row.description,
        declaredCapabilities: row.capability_contract_json?.declaredCapabilities ?? [],
        requiredCapabilities: row.capability_contract_json?.requiredCapabilities ?? [],
      }));
    });
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function listEmployeeReleasePackages(
  verifiedAuthUserId: string,
  organizationId: string
): Promise<EmployeePackageSummary[]> {
  try {
    return await withEmployeeClient(
      getEmployeeReaderPool(),
      true,
      verifiedAuthUserId,
      async (client) => {
        const res = await client.query<PackageRow>(
          `select * from developer.employee_release_packages
           where organization_id = $1::uuid
           order by employee_key asc, created_at desc`,
          [organizationId]
        );
        return res.rows.map(mapSummary);
      }
    );
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function getEmployeeReleasePackageDetail(
  verifiedAuthUserId: string,
  packageId: string
): Promise<EmployeePackageDetail | null> {
  if (!UUID_PATTERN.test(packageId)) return null;
  try {
    return await withEmployeeClient(
      getEmployeeReaderPool(),
      true,
      verifiedAuthUserId,
      async (client) => {
        const pkgRes = await client.query<PackageRow>(
          `select * from developer.employee_release_packages where id = $1::uuid limit 1`,
          [packageId]
        );
        const row = pkgRes.rows[0];
        if (!row) return null;
        const txRes = await client.query<TransitionRow>(
          `select transition_id::text as transition_id, previous_state, next_state,
                  actor_user_id::text as actor_user_id, occurred_at, reason
           from developer.employee_release_package_transitions
           where package_id = $1::uuid
           order by occurred_at asc, transition_id asc`,
          [packageId]
        );
        return mapDetail(row, txRes.rows);
      }
    );
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function createEmployeeReleaseDraftRecord(input: {
  readonly verifiedAuthUserId: string;
  readonly organizationId: string;
  readonly draft: EmployeeReleaseDraftInput;
  readonly idempotencyKey: string;
}): Promise<EmployeePackageDetail> {
  const transitionId = randomUUID();
  const occurredAt = new Date().toISOString();
  const requestHash = computeCanonicalSha256({
    op: "employee.pkg.draft.create",
    organizationId: input.organizationId,
    draft: input.draft,
    idempotencyKey: input.idempotencyKey,
  }).sha256;

  try {
    const pkgId = await withEmployeeClient(
      getEmployeeWriterPool(),
      false,
      input.verifiedAuthUserId,
      async (client) => {
        const res = await client.query<FnResultRow>(
          `select internal.create_employee_release_draft(
            $1::uuid, $2, $3, $4::uuid, $5, $6, $7, $8, $9, $10, $11,
            $12::jsonb, $13::jsonb, $14::uuid, $15::timestamptz, $16, $17, $18
          ) as result`,
          [
            input.organizationId,
            input.draft.employeeKey,
            input.draft.version,
            input.draft.previousPackageId ?? null,
            input.draft.previousPackageVersion ?? null,
            input.draft.publisherKey,
            input.draft.publisherDisplayName ?? null,
            input.draft.employeeProfile.displayName,
            input.draft.employeeProfile.roleTitle,
            input.draft.employeeProfile.responsibilitySummary,
            input.draft.employeeProfile.operatingScope,
            JSON.stringify(input.draft.componentBindings),
            JSON.stringify(input.draft.compatibility),
            transitionId,
            occurredAt,
            input.idempotencyKey,
            requestHash,
            randomUUID(),
          ]
        );
        const id = res.rows[0]?.result?.packageId;
        if (!id || !UUID_PATTERN.test(id)) {
          throw new EmployeeReleaseRepositoryError("UNAVAILABLE");
        }
        return id;
      }
    );

    const detail = await getEmployeeReleasePackageDetail(
      input.verifiedAuthUserId,
      pkgId
    );
    if (!detail) {
      throw new EmployeeReleaseRepositoryError("UNAVAILABLE");
    }
    return detail;
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function updateEmployeeReleaseDraftRecord(input: {
  readonly verifiedAuthUserId: string;
  readonly packageId: string;
  readonly draft: Pick<
    EmployeeReleaseDraftInput,
    "employeeProfile" | "componentBindings" | "compatibility"
  >;
  readonly idempotencyKey: string;
}): Promise<EmployeePackageDetail> {
  const requestHash = computeCanonicalSha256({
    op: "employee.pkg.draft.update",
    packageId: input.packageId,
    draft: input.draft,
    idempotencyKey: input.idempotencyKey,
  }).sha256;

  try {
    await withEmployeeClient(
      getEmployeeWriterPool(),
      false,
      input.verifiedAuthUserId,
      async (client) => {
        await client.query(
          `select internal.update_employee_release_draft(
            $1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10
          )`,
          [
            input.packageId,
            input.draft.employeeProfile.displayName,
            input.draft.employeeProfile.roleTitle,
            input.draft.employeeProfile.responsibilitySummary,
            input.draft.employeeProfile.operatingScope,
            JSON.stringify(input.draft.componentBindings),
            JSON.stringify(input.draft.compatibility),
            input.idempotencyKey,
            requestHash,
            randomUUID(),
          ]
        );
      }
    );

    const detail = await getEmployeeReleasePackageDetail(
      input.verifiedAuthUserId,
      input.packageId
    );
    if (!detail) {
      throw new EmployeeReleaseRepositoryError("NOT_FOUND");
    }
    return detail;
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function persistVerifiedEmployeeReleasePackage(input: {
  readonly verifiedAuthUserId: string;
  readonly packageId: string;
  readonly expectedDraftRevision: number;
  readonly canonicalPayloadText: string;
  readonly packageDigest: string;
  readonly dependencyClosureDigest: string | null;
  readonly verificationEvidence: EmployeeReleaseVerificationEvidence;
  readonly pinnedComponents: ReadonlyArray<{
    readonly slotKey: string | null;
    readonly roleInEmployee: string | null;
    readonly isTransitive: boolean;
    readonly organizationId: string;
    readonly componentType: ComponentType;
    readonly componentKey: string;
    readonly version: string;
    readonly digest: string;
  }>;
  readonly verifiedAt: string;
  readonly idempotencyKey: string;
}): Promise<EmployeePackageDetail> {
  if (
    !Number.isInteger(input.expectedDraftRevision) ||
    input.expectedDraftRevision < 1
  ) {
    throw new EmployeeReleaseRepositoryError(
      "DRAFT_REVISION_CONFLICT",
      "Valid expectedDraftRevision (>= 1) is required to persist verification"
    );
  }

  const requestHash = computeCanonicalSha256({
    op: "employee.pkg.verify",
    packageId: input.packageId,
    expectedDraftRevision: input.expectedDraftRevision,
    packageDigest: input.packageDigest,
    idempotencyKey: input.idempotencyKey,
  }).sha256;

  try {
    await withEmployeeClient(
      getEmployeeWriterPool(),
      false,
      input.verifiedAuthUserId,
      async (client) => {
        await client.query(
          `select internal.verify_employee_release_package(
            $1::uuid, $2::integer, $3, $4, $5, $6::jsonb, $7::jsonb,
            $8::uuid, $9::timestamptz, $10, $11, $12
          )`,
          [
            input.packageId,
            input.expectedDraftRevision,
            input.canonicalPayloadText,
            input.packageDigest,
            input.dependencyClosureDigest,
            JSON.stringify(input.verificationEvidence),
            JSON.stringify(input.pinnedComponents),
            randomUUID(),
            input.verifiedAt,
            input.idempotencyKey,
            requestHash,
            randomUUID(),
          ]
        );
      }
    );

    const detail = await getEmployeeReleasePackageDetail(
      input.verifiedAuthUserId,
      input.packageId
    );
    if (!detail) {
      throw new EmployeeReleaseRepositoryError("NOT_FOUND");
    }
    return detail;
  } catch (err) {
    throw mapDbError(err);
  }
}

export async function issueEmployeeReleasePackageRecord(input: {
  readonly verifiedAuthUserId: string;
  readonly packageId: string;
  readonly expectedPackageDigest: string;
  readonly reason?: string;
  readonly idempotencyKey: string;
}): Promise<EmployeePackageDetail> {
  const occurredAt = new Date().toISOString();
  const requestHash = computeCanonicalSha256({
    op: "employee.pkg.issue",
    packageId: input.packageId,
    expectedPackageDigest: input.expectedPackageDigest,
    idempotencyKey: input.idempotencyKey,
  }).sha256;

  try {
    await withEmployeeClient(
      getEmployeeWriterPool(),
      false,
      input.verifiedAuthUserId,
      async (client) => {
        await client.query(
          `select internal.issue_employee_release_package(
            $1::uuid, $2, $3::uuid, $4::timestamptz, $5, $6, $7, $8
          )`,
          [
            input.packageId,
            input.expectedPackageDigest,
            randomUUID(),
            occurredAt,
            input.reason ?? "Employee release package issued",
            input.idempotencyKey,
            requestHash,
            randomUUID(),
          ]
        );
      }
    );

    const detail = await getEmployeeReleasePackageDetail(
      input.verifiedAuthUserId,
      input.packageId
    );
    if (!detail) {
      throw new EmployeeReleaseRepositoryError("NOT_FOUND");
    }
    return detail;
  } catch (err) {
    throw mapDbError(err);
  }
}

export function buildLegalPayloadFromPackageDetail(
  detail: EmployeePackageDetail
): EmployeeReleaseLegalPayload {
  return {
    payloadFormat: EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
    packageIdentity: {
      organizationId: detail.organizationId,
      employeeKey: detail.employeeKey,
      version: detail.version,
      ...(detail.previousPackageId && detail.previousPackageVersion
        ? {
            previousPackageId: detail.previousPackageId,
            previousPackageVersion: detail.previousPackageVersion,
          }
        : {}),
    },
    publisherIdentity: {
      organizationId: detail.organizationId,
      publisherKey: detail.publisherKey,
      ...(detail.publisherDisplayName
        ? { displayName: detail.publisherDisplayName }
        : {}),
    },
    employeeProfile: {
      displayName: detail.employeeDisplayName,
      roleTitle: detail.employeeRoleTitle,
      responsibilitySummary: detail.employeeResponsibilitySummary,
      operatingScope: detail.operatingScope,
    },
    componentBindings: [...detail.componentBindings],
    dependencyClosure: { status: "EMPTY", pinnedReferences: [] },
    compatibility: detail.compatibility,
  };
}
