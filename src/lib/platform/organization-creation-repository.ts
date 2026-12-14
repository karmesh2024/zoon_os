import "server-only";

import { randomUUID } from "node:crypto";
import { Pool, type QueryResultRow } from "pg";
import { buildZoonPgTlsConfig } from "@/lib/database/zoon-pg-tls";
import type { NormalizedOrganizationCreationInput } from "@/lib/platform/organization-creation-input";

export interface CreatedDeveloperOrganization {
  organizationId: string;
  slug: string;
  name: string;
  organizationType: "FREELANCER" | "DEVELOPER_COMPANY";
  initialOwnerUserId: string;
}

export type OrganizationCreationFailureCode =
  | "IDEMPOTENCY_CONFLICT"
  | "SLUG_CONFLICT"
  | "INITIAL_OWNER_NOT_ACTIVE"
  | "INITIAL_OWNER_AUTH_LINK_REQUIRED"
  | "PLATFORM_AUTHORITY_REQUIRED"
  | "ORGANIZATION_CREATION_UNAVAILABLE";

export class OrganizationCreationRepositoryError extends Error {
  constructor(public readonly code: OrganizationCreationFailureCode) {
    super(code);
    this.name = "OrganizationCreationRepositoryError";
  }
}

interface CreationRow extends QueryResultRow {
  result: unknown;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let writerPool: Pool | null = null;

function getWriterPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_ORG_WRITER_DATABASE_URL,
    () =>
      new OrganizationCreationRepositoryError("ORGANIZATION_CREATION_UNAVAILABLE")
  );

  if (!writerPool) {
    writerPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-platform-organization-writer",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 10_000,
      statement_timeout: 8_000,
      keepAlive: true,
    });
  }

  return writerPool;
}

function parseCreatedOrganization(value: unknown): CreatedDeveloperOrganization {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new OrganizationCreationRepositoryError(
      "ORGANIZATION_CREATION_UNAVAILABLE"
    );
  }

  const result = value as Record<string, unknown>;
  if (
    typeof result.organizationId !== "string" ||
    !UUID_PATTERN.test(result.organizationId) ||
    typeof result.slug !== "string" ||
    typeof result.name !== "string" ||
    (result.organizationType !== "FREELANCER" &&
      result.organizationType !== "DEVELOPER_COMPANY") ||
    typeof result.initialOwnerUserId !== "string" ||
    !UUID_PATTERN.test(result.initialOwnerUserId)
  ) {
    throw new OrganizationCreationRepositoryError(
      "ORGANIZATION_CREATION_UNAVAILABLE"
    );
  }

  return {
    organizationId: result.organizationId,
    slug: result.slug,
    name: result.name,
    organizationType: result.organizationType,
    initialOwnerUserId: result.initialOwnerUserId,
  };
}

function mapDatabaseFailure(error: unknown): OrganizationCreationRepositoryError {
  const databaseError =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : {};
  const code = typeof databaseError.code === "string" ? databaseError.code : "";
  const message =
    typeof databaseError.message === "string" ? databaseError.message : "";

  if (message === "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST") {
    return new OrganizationCreationRepositoryError("IDEMPOTENCY_CONFLICT");
  }
  if (
    message === "ORGANIZATION_SLUG_CONFLICT" ||
    message === "ORGANIZATION_SLUG_ALLOCATION_FAILED"
  ) {
    return new OrganizationCreationRepositoryError("SLUG_CONFLICT");
  }
  if (message === "ACTIVE_INITIAL_OWNER_REQUIRED") {
    return new OrganizationCreationRepositoryError("INITIAL_OWNER_NOT_ACTIVE");
  }
  if (message === "INITIAL_OWNER_AUTH_IDENTITY_REQUIRED") {
    return new OrganizationCreationRepositoryError(
      "INITIAL_OWNER_AUTH_LINK_REQUIRED"
    );
  }
  if (
    code === "42501" ||
    message === "PLATFORM_ORGANIZATION_MANAGEMENT_REQUIRED" ||
    message === "VERIFIED_AUTH_SUBJECT_REQUIRED" ||
    message === "ACTIVE_CANONICAL_ACTOR_REQUIRED"
  ) {
    return new OrganizationCreationRepositoryError(
      "PLATFORM_AUTHORITY_REQUIRED"
    );
  }

  return new OrganizationCreationRepositoryError(
    "ORGANIZATION_CREATION_UNAVAILABLE"
  );
}

/**
 * Calls the single SECURITY DEFINER transaction boundary. The only database
 * credential accepted here is the dedicated writer principal; this module
 * never falls back to service_role or the general identity connection.
 */
export async function createDeveloperOrganization(
  verifiedAuthUserId: string,
  input: NormalizedOrganizationCreationInput,
  requestHash: string
): Promise<CreatedDeveloperOrganization> {
  if (!UUID_PATTERN.test(verifiedAuthUserId)) {
    throw new OrganizationCreationRepositoryError(
      "PLATFORM_AUTHORITY_REQUIRED"
    );
  }

  const pool = getWriterPool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true)",
      [verifiedAuthUserId]
    );

    const result = await client.query<CreationRow>(
      `select internal.create_developer_organization(
        $1, $2, $3::uuid, $4, $5, $6, $7, $8
      ) as result`,
      [
        input.name,
        input.organizationType,
        input.initialOwnerUserId,
        input.slugBase,
        input.idempotencyKey,
        requestHash,
        randomUUID(),
        input.slugMode,
      ]
    );

    const created = parseCreatedOrganization(result.rows[0]?.result);
    await client.query("COMMIT");
    transactionOpen = false;
    return created;
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original failure and keep database details server-side.
      }
    }
    throw mapDatabaseFailure(error);
  } finally {
    client.release();
  }
}
