import "server-only";

import { Pool, type QueryResultRow } from "pg";

export interface CanonicalPlatformPermission {
  key: string;
  scope: "PLATFORM";
}

export interface CanonicalPlatformPrincipal {
  userId: string;
  platformRoles: string[];
  permissions: CanonicalPlatformPermission[];
}

interface IdentityQueryRow extends QueryResultRow {
  canonical_user_id: string;
  role_key: string | null;
  permission_key: string | null;
  permission_scope: string | null;
}

export interface IdentityQueryExecutor {
  query(
    sql: string,
    values: readonly unknown[],
    verifiedAuthUserId: string
  ): Promise<{ rows: IdentityQueryRow[] }>;
}

export interface ZoonIdentityRepository {
  resolvePlatformPrincipal(
    verifiedAuthUserId: string
  ): Promise<CanonicalPlatformPrincipal | null>;
}

const AUTH_USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const RESOLVE_PLATFORM_PRINCIPAL_SQL = `
  select
    u.id as canonical_user_id,
    pr.role_key,
    pc.permission_key,
    pc.scope as permission_scope
  from identity.auth_identities as ai
  inner join identity.users as u
    on u.id = ai.user_id
   and u.status = 'ACTIVE'
  left join identity.platform_role_assignments as pra
    on pra.user_id = u.id
   and pra.revoked_at is null
   and (pra.expires_at is null or pra.expires_at > now())
  left join identity.platform_roles as pr
    on pr.id = pra.role_id
  left join identity.platform_role_permissions as prp
    on prp.role_id = pr.id
   and prp.permission_scope = 'PLATFORM'
  left join identity.permission_catalog as pc
    on pc.id = prp.permission_id
   and pc.scope = prp.permission_scope
   and pc.scope = 'PLATFORM'
  where ai.auth_user_id = $1::uuid
  order by pr.role_key, pc.permission_key
`;

export function createZoonIdentityRepository(
  executor: IdentityQueryExecutor
): ZoonIdentityRepository {
  return {
    async resolvePlatformPrincipal(verifiedAuthUserId) {
      if (!AUTH_USER_ID_PATTERN.test(verifiedAuthUserId)) {
        throw new Error("ZOON_IDENTITY_INVALID_AUTH_SUBJECT");
      }

      const { rows } = await executor.query(
        RESOLVE_PLATFORM_PRINCIPAL_SQL,
        [verifiedAuthUserId],
        verifiedAuthUserId
      );

      if (rows.length === 0) return null;

      const canonicalUserIds = new Set(
        rows.map((row) => row.canonical_user_id)
      );
      if (canonicalUserIds.size !== 1) {
        throw new Error("ZOON_IDENTITY_AMBIGUOUS_CANONICAL_MAPPING");
      }

      const userId = rows[0]?.canonical_user_id;
      if (!userId) {
        throw new Error("ZOON_IDENTITY_INVALID_REPOSITORY_RESULT");
      }

      const platformRoles = new Set<string>();
      const permissionMap = new Map<string, CanonicalPlatformPermission>();

      for (const row of rows) {
        if (row.role_key) platformRoles.add(row.role_key);

        if (
          row.permission_key &&
          row.permission_scope === "PLATFORM"
        ) {
          permissionMap.set(row.permission_key, {
            key: row.permission_key,
            scope: "PLATFORM",
          });
        }
      }

      return {
        userId,
        platformRoles: [...platformRoles].sort(),
        permissions: [...permissionMap.values()].sort((a, b) =>
          a.key.localeCompare(b.key)
        ),
      };
    },
  };
}

export async function runIdentityQueryInSubjectTransaction(
  pool: Pick<Pool, "connect">,
  sql: string,
  values: readonly unknown[],
  verifiedAuthUserId: string
): Promise<{ rows: IdentityQueryRow[] }> {
  if (!AUTH_USER_ID_PATTERN.test(verifiedAuthUserId)) {
    throw new Error("ZOON_IDENTITY_INVALID_AUTH_SUBJECT");
  }

  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    // RLS reads auth.uid() from this transaction-local claim. The subject is
    // supplied only by resolveCurrentPlatformPrincipal after Supabase Auth
    // verifies the request; it is never accepted from request payload data.
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true)",
      [verifiedAuthUserId]
    );

    const result = await client.query<IdentityQueryRow>(
      sql,
      [...values]
    );

    await client.query("COMMIT");
    transactionOpen = false;

    return { rows: result.rows };
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original query/transaction error.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

let identityPool: Pool | null = null;

function getIdentityPool(): Pool {
  const connectionString = process.env.ZOON_IDENTITY_DATABASE_URL;
  if (!connectionString) {
    throw new Error("ZOON_IDENTITY_DATABASE_NOT_CONFIGURED");
  }

  let parsedConnection: URL;
  try {
    parsedConnection = new URL(connectionString);
  } catch {
    throw new Error("ZOON_IDENTITY_DATABASE_URL_INVALID");
  }

  if (
    !["postgres:", "postgresql:"].includes(parsedConnection.protocol) ||
    !["require", "verify-ca", "verify-full"].includes(
      parsedConnection.searchParams.get("sslmode") || ""
    )
  ) {
    throw new Error("ZOON_IDENTITY_DATABASE_SSL_REQUIRED");
  }

  if (!identityPool) {
    identityPool = new Pool({
      connectionString,
      application_name: "zoon-identity-reader",
      max: 3,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      statement_timeout: 5_000,
      keepAlive: true,
    });
  }

  return identityPool;
}

/**
 * Returns a server-only repository backed only by the dedicated,
 * least-privilege ZOON identity database credential.
 *
 * Callers must pass the Auth subject returned by getCurrentUserId(request).
 * Never pass a client-supplied user ID or expose this repository to clients.
 */
export function getZoonIdentityRepository(): ZoonIdentityRepository {
  const pool = getIdentityPool();

  return createZoonIdentityRepository({
    query(sql, values, verifiedAuthUserId) {
      return runIdentityQueryInSubjectTransaction(
        pool,
        sql,
        values,
        verifiedAuthUserId
      );
    },
  });
}


export interface ZoonIdentityDatabaseRuntimeDiagnostics {
  currentUser: string;
  sessionUser: string;
  applicationName: string;
  currentRoleCanLogin: boolean;
  currentRoleBypassRls: boolean;
  hasReaderMembership: boolean;
  readerMembershipAdminOption: boolean;
  hasAnyColumnSelectAccess: Record<string, boolean>;
}

/**
 * Returns non-secret connection/privilege metadata from the exact pool used
 * by the canonical identity repository. Never returns the connection string,
 * host, database name, credentials, or Auth subject.
 *
 * Call only after an authenticated platform operator passes the
 * platform.security.manage permission check.
 */
export async function getZoonIdentityDatabaseRuntimeDiagnostics(): Promise<ZoonIdentityDatabaseRuntimeDiagnostics> {
  const pool = getIdentityPool();
  const result = await pool.query<{
    current_user_name: string;
    session_user_name: string;
    application_name: string;
    current_role_can_login: boolean;
    current_role_bypass_rls: boolean;
    has_reader_membership: boolean;
    reader_membership_admin_option: boolean;
    column_select_access: Record<string, boolean>;
  }>(`
    select
      current_user::text as current_user_name,
      session_user::text as session_user_name,
      current_setting('application_name', true) as application_name,
      coalesce((
        select r.rolcanlogin from pg_roles r where r.rolname = current_user
      ), false) as current_role_can_login,
      coalesce((
        select r.rolbypassrls from pg_roles r where r.rolname = current_user
      ), false) as current_role_bypass_rls,
      pg_has_role(current_user, 'zoon_identity_reader', 'MEMBER')
        as has_reader_membership,
      coalesce((
        select bool_or(m.admin_option)
        from pg_auth_members m
        where m.member = current_user::regrole
          and m.roleid = 'zoon_identity_reader'::regrole
      ), false) as reader_membership_admin_option,
      jsonb_build_object(
        'identity.auth_identities', has_any_column_privilege(current_user, 'identity.auth_identities', 'SELECT'),
        'identity.users', has_any_column_privilege(current_user, 'identity.users', 'SELECT'),
        'identity.platform_role_assignments', has_any_column_privilege(current_user, 'identity.platform_role_assignments', 'SELECT'),
        'identity.platform_roles', has_any_column_privilege(current_user, 'identity.platform_roles', 'SELECT'),
        'identity.platform_role_permissions', has_any_column_privilege(current_user, 'identity.platform_role_permissions', 'SELECT'),
        'identity.permission_catalog', has_any_column_privilege(current_user, 'identity.permission_catalog', 'SELECT')
      ) as column_select_access
  `);

  const row = result.rows[0];
  if (!row) throw new Error("ZOON_IDENTITY_RUNTIME_DIAGNOSTICS_EMPTY");

  return {
    currentUser: row.current_user_name,
    sessionUser: row.session_user_name,
    applicationName: row.application_name || "",
    currentRoleCanLogin: row.current_role_can_login,
    currentRoleBypassRls: row.current_role_bypass_rls,
    hasReaderMembership: row.has_reader_membership,
    readerMembershipAdminOption: row.reader_membership_admin_option,
    hasAnyColumnSelectAccess: row.column_select_access,
  };
}
