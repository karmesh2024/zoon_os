import "server-only";

import { Pool, type QueryResultRow } from "pg";

export interface PlatformDirectoryUser {
  userId: string;
  status: "ACTIVE";
  displayName: string | null;
}

export interface PlatformDirectoryPage {
  users: PlatformDirectoryUser[];
  nextCursor: string | null;
}

interface DirectoryRow extends QueryResultRow {
  user_id: string;
  status: "ACTIVE";
  display_name: string | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 50;

const DIRECTORY_SQL = `
  select
    u.id::text as user_id,
    u.status,
    p.display_name
  from identity.users as u
  left join identity.user_profiles as p
    on p.user_id = u.id
  where u.status = 'ACTIVE'
    and ($1::uuid is null or u.id > $1::uuid)
  order by u.id asc
  limit $2
`;

let directoryPool: Pool | null = null;

function getDirectoryPool(): Pool {
  const connectionString = process.env.ZOON_ORG_DIRECTORY_DATABASE_URL;
  if (!connectionString) {
    throw new Error("ZOON_ORG_DIRECTORY_DATABASE_NOT_CONFIGURED");
  }

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error("ZOON_ORG_DIRECTORY_DATABASE_URL_INVALID");
  }

  if (
    !["postgres:", "postgresql:"].includes(parsed.protocol) ||
    !["require", "verify-ca", "verify-full"].includes(
      parsed.searchParams.get("sslmode") || ""
    )
  ) {
    throw new Error("ZOON_ORG_DIRECTORY_DATABASE_SSL_REQUIRED");
  }

  if (!directoryPool) {
    directoryPool = new Pool({
      connectionString,
      application_name: "zoon-platform-user-directory",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      statement_timeout: 5_000,
      keepAlive: true,
    });
  }

  return directoryPool;
}

/**
 * Uses a distinct read-only directory principal. The verified Zoon Auth
 * subject is transaction-local RLS context and is never accepted from input.
 * The database role must be provisioned out-of-band with column-level SELECT
 * grants and reviewed RLS policies; this module never falls back to service_role.
 */
export async function listPlatformDirectoryUsers(
  verifiedAuthUserId: string,
  cursor: string | null
): Promise<PlatformDirectoryPage> {
  if (!UUID_PATTERN.test(verifiedAuthUserId)) {
    throw new Error("ZOON_DIRECTORY_INVALID_AUTH_SUBJECT");
  }
  if (cursor !== null && !UUID_PATTERN.test(cursor)) {
    throw new Error("ZOON_DIRECTORY_INVALID_CURSOR");
  }

  const pool = getDirectoryPool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN READ ONLY");
    transactionOpen = true;
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true)",
      [verifiedAuthUserId]
    );

    const result = await client.query<DirectoryRow>(DIRECTORY_SQL, [
      cursor,
      PAGE_SIZE + 1,
    ]);
    await client.query("COMMIT");
    transactionOpen = false;

    const hasMore = result.rows.length > PAGE_SIZE;
    const pageRows = result.rows.slice(0, PAGE_SIZE);
    const users = pageRows.map((row) => ({
      userId: row.user_id,
      status: row.status,
      displayName: row.display_name,
    }));

    return {
      users,
      nextCursor: hasMore ? pageRows[pageRows.length - 1]?.user_id ?? null : null,
    };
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
