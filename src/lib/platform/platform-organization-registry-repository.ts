import "server-only";

import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { buildZoonPgTlsConfig } from "@/lib/database/zoon-pg-tls";

export type PlatformOrganizationType =
  | "FREELANCER"
  | "DEVELOPER_COMPANY"
  | "CUSTOMER"
  | "PLATFORM";

export type PlatformOrganizationStatus = "ACTIVE" | "SUSPENDED" | "CLOSED";

export interface PlatformOrganizationSummary {
  organizationId: string;
  slug: string;
  name: string;
  organizationType: PlatformOrganizationType;
  status: PlatformOrganizationStatus;
  primaryOwnerUserId: string | null;
  primaryOwnerDisplayName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformOrganizationPage {
  organizations: PlatformOrganizationSummary[];
  nextCursor: string | null;
}

export interface PlatformOrganizationRoleDetail {
  roleKey: string;
  name: string;
  isSystem: boolean;
  permissions: string[];
}

export interface PlatformOrganizationDetail extends PlatformOrganizationSummary {
  activeMembershipCount: number;
  roles: PlatformOrganizationRoleDetail[];
}

interface OrganizationSummaryRow extends QueryResultRow {
  organization_id: string;
  slug: string;
  name: string;
  organization_type: PlatformOrganizationType;
  status: PlatformOrganizationStatus;
  primary_owner_user_id: string | null;
  primary_owner_display_name: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface OrganizationDetailRow extends OrganizationSummaryRow {
  active_membership_count: number | string;
}

interface OrganizationRoleRow extends QueryResultRow {
  role_key: string;
  name: string;
  is_system: boolean;
  permission_key: string | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 50;

const LIST_ORGANIZATIONS_SQL = `
  select
    o.id::text as organization_id,
    o.slug,
    o.name,
    o.organization_type,
    o.status,
    ow.user_id::text as primary_owner_user_id,
    p.display_name as primary_owner_display_name,
    o.created_at,
    o.updated_at
  from identity.organizations as o
  left join identity.organization_ownerships as ow
    on ow.organization_id = o.id
   and ow.is_primary = true
   and ow.ended_at is null
  left join identity.user_profiles as p
    on p.user_id = ow.user_id
  where ($1::uuid is null or o.id > $1::uuid)
  order by o.id asc
  limit $2
`;

const GET_ORGANIZATION_DETAIL_SQL = `
  select
    o.id::text as organization_id,
    o.slug,
    o.name,
    o.organization_type,
    o.status,
    ow.user_id::text as primary_owner_user_id,
    p.display_name as primary_owner_display_name,
    o.created_at,
    o.updated_at,
    (
      select count(*)::integer
      from identity.organization_memberships as m
      where m.organization_id = o.id
        and m.status = 'ACTIVE'
        and m.ended_at is null
    ) as active_membership_count
  from identity.organizations as o
  left join identity.organization_ownerships as ow
    on ow.organization_id = o.id
   and ow.is_primary = true
   and ow.ended_at is null
  left join identity.user_profiles as p
    on p.user_id = ow.user_id
  where o.id = $1::uuid
`;

const GET_ORGANIZATION_ROLES_SQL = `
  select
    r.role_key,
    r.name,
    r.is_system,
    pc.permission_key
  from identity.organization_roles as r
  left join identity.role_permissions as rp
    on rp.role_id = r.id
   and rp.organization_id = r.organization_id
   and rp.permission_scope = 'ORGANIZATION'
  left join identity.permission_catalog as pc
    on pc.id = rp.permission_id
   and pc.scope = rp.permission_scope
   and pc.scope = 'ORGANIZATION'
  where r.organization_id = $1::uuid
  order by r.role_key asc, pc.permission_key asc
`;

let orgReaderPool: Pool | null = null;

function getOrganizationReaderPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_ORG_READER_DATABASE_URL,
    (reason) => {
      if (reason === "NOT_CONFIGURED") {
        return new Error("ZOON_ORG_READER_DATABASE_NOT_CONFIGURED");
      }
      if (reason === "INVALID_URL") {
        return new Error("ZOON_ORG_READER_DATABASE_URL_INVALID");
      }
      return new Error("ZOON_ORG_READER_DATABASE_SSL_REQUIRED");
    }
  );

  if (!orgReaderPool) {
    orgReaderPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-platform-organization-reader",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      statement_timeout: 5_000,
      keepAlive: true,
    });
  }

  return orgReaderPool;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function mapOrganizationSummary(
  row: OrganizationSummaryRow
): PlatformOrganizationSummary {
  return {
    organizationId: row.organization_id,
    slug: row.slug,
    name: row.name,
    organizationType: row.organization_type,
    status: row.status,
    primaryOwnerUserId: row.primary_owner_user_id,
    primaryOwnerDisplayName: row.primary_owner_display_name,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

export async function withOrganizationReaderClient<T>(
  verifiedAuthUserId: string,
  operation: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!UUID_PATTERN.test(verifiedAuthUserId)) {
    throw new Error("ZOON_ORG_READER_INVALID_AUTH_SUBJECT");
  }

  const pool = getOrganizationReaderPool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN READ ONLY");
    transactionOpen = true;
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true)",
      [verifiedAuthUserId]
    );

    const result = await operation(client);

    await client.query("COMMIT");
    transactionOpen = false;
    return result;
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original failure.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Uses a dedicated read-only organization-registry principal. The verified
 * Zoon Auth subject is transaction-local RLS context; this module never falls
 * back to service_role, zoon_identity_reader, zoon_org_directory_reader, or
 * zoon_org_writer.
 *
 * Trust boundary: `ZOON_ORG_READER_DATABASE_URL` must stay exclusively inside
 * the trusted Zoon server runtime (never exposed to browsers, desktop apps, or
 * untrusted workers). RLS policies that evaluate `request.jwt.claim.sub`
 * depend on server-side session verification and do NOT defend against a
 * holder of the reader database credential spoofing that GUC directly.
 */
export async function listPlatformOrganizations(
  verifiedAuthUserId: string,
  cursor: string | null
): Promise<PlatformOrganizationPage> {
  if (cursor !== null && !UUID_PATTERN.test(cursor)) {
    throw new Error("ZOON_ORG_READER_INVALID_CURSOR");
  }

  return withOrganizationReaderClient(verifiedAuthUserId, async (client) => {
    const result = await client.query<OrganizationSummaryRow>(
      LIST_ORGANIZATIONS_SQL,
      [cursor, PAGE_SIZE + 1]
    );

    const hasMore = result.rows.length > PAGE_SIZE;
    const pageRows = result.rows.slice(0, PAGE_SIZE);

    return {
      organizations: pageRows.map(mapOrganizationSummary),
      nextCursor: hasMore
        ? pageRows[pageRows.length - 1]?.organization_id ?? null
        : null,
    };
  });
}

/**
 * Reads a single organization and its organization-scoped role templates.
 * Returns null when the organization does not exist or is excluded by RLS.
 */
export async function getPlatformOrganizationDetails(
  verifiedAuthUserId: string,
  organizationId: string
): Promise<PlatformOrganizationDetail | null> {
  if (!UUID_PATTERN.test(organizationId)) {
    throw new Error("ZOON_ORG_READER_INVALID_ORGANIZATION_ID");
  }

  return withOrganizationReaderClient(verifiedAuthUserId, async (client) => {
    const orgResult = await client.query<OrganizationDetailRow>(
      GET_ORGANIZATION_DETAIL_SQL,
      [organizationId]
    );
    const orgRow = orgResult.rows[0];
    if (!orgRow) return null;

    const rolesResult = await client.query<OrganizationRoleRow>(
      GET_ORGANIZATION_ROLES_SQL,
      [organizationId]
    );

    const roleMap = new Map<
      string,
      { roleKey: string; name: string; isSystem: boolean; permissions: Set<string> }
    >();

    for (const row of rolesResult.rows) {
      let entry = roleMap.get(row.role_key);
      if (!entry) {
        entry = {
          roleKey: row.role_key,
          name: row.name,
          isSystem: row.is_system,
          permissions: new Set<string>(),
        };
        roleMap.set(row.role_key, entry);
      }
      if (row.permission_key) {
        entry.permissions.add(row.permission_key);
      }
    }

    const roles: PlatformOrganizationRoleDetail[] = [...roleMap.values()]
      .sort((a, b) => a.roleKey.localeCompare(b.roleKey))
      .map((role) => ({
        roleKey: role.roleKey,
        name: role.name,
        isSystem: role.isSystem,
        permissions: [...role.permissions].sort(),
      }));

    return {
      ...mapOrganizationSummary(orgRow),
      activeMembershipCount: Number(orgRow.active_membership_count) || 0,
      roles,
    };
  });
}

/** Test-only reset hook for deterministic pool configuration tests. */
export function resetPlatformOrganizationReaderPoolForTests(): void {
  orgReaderPool = null;
}
