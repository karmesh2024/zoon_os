import "server-only";

import { Pool, type PoolClient } from "pg";
import { buildZoonPgTlsConfig } from "@/lib/database/zoon-pg-tls";

/**
 * Dedicated PostgreSQL connection helpers for ZOON Component Registry (P3-3).
 *
 * Security boundaries:
 * - Reader uses ONLY `ZOON_COMPONENT_READER_DATABASE_URL` (`zoon_component_reader`).
 * - Writer uses ONLY `ZOON_COMPONENT_WRITER_DATABASE_URL` (`zoon_component_writer`).
 * - Never falls back to `service_role`, `ZOON_ORG_READER_DATABASE_URL`, or
 *   `ZOON_ORG_WRITER_DATABASE_URL`.
 * - Every query executes inside an explicit transaction with transaction-local
 *   `request.jwt.claim.sub` set from a server-verified Zoon Auth UUID.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ComponentRegistryClientError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "ComponentRegistryClientError";
  }
}

let componentReaderPool: Pool | null = null;
let componentWriterPool: Pool | null = null;

function getComponentReaderPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_COMPONENT_READER_DATABASE_URL,
    (reason) => {
      if (reason === "NOT_CONFIGURED") {
        return new ComponentRegistryClientError(
          "ZOON_COMPONENT_READER_DATABASE_NOT_CONFIGURED"
        );
      }
      if (reason === "INVALID_URL") {
        return new ComponentRegistryClientError(
          "ZOON_COMPONENT_READER_DATABASE_URL_INVALID"
        );
      }
      return new ComponentRegistryClientError(
        "ZOON_COMPONENT_READER_DATABASE_SSL_REQUIRED"
      );
    }
  );

  if (!componentReaderPool) {
    componentReaderPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-component-registry-reader",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      statement_timeout: 5_000,
      keepAlive: true,
    });
  }

  return componentReaderPool;
}

function getComponentWriterPool(): Pool {
  const tlsConfig = buildZoonPgTlsConfig(
    process.env.ZOON_COMPONENT_WRITER_DATABASE_URL,
    (reason) => {
      if (reason === "NOT_CONFIGURED") {
        return new ComponentRegistryClientError(
          "ZOON_COMPONENT_WRITER_DATABASE_NOT_CONFIGURED"
        );
      }
      if (reason === "INVALID_URL") {
        return new ComponentRegistryClientError(
          "ZOON_COMPONENT_WRITER_DATABASE_URL_INVALID"
        );
      }
      return new ComponentRegistryClientError(
        "ZOON_COMPONENT_WRITER_DATABASE_SSL_REQUIRED"
      );
    }
  );

  if (!componentWriterPool) {
    componentWriterPool = new Pool({
      ...tlsConfig,
      application_name: "zoon-component-registry-writer",
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 10_000,
      statement_timeout: 8_000,
      keepAlive: true,
    });
  }

  return componentWriterPool;
}

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * Executes a read-only transaction scoped to a verified Zoon Auth subject UUID.
 */
export async function withComponentReaderClient<T>(
  verifiedAuthUserId: string,
  operation: (client: PoolClient) => Promise<T>,
  poolOverride?: Pool
): Promise<T> {
  if (!isValidUuid(verifiedAuthUserId)) {
    throw new ComponentRegistryClientError(
      "ZOON_COMPONENT_READER_INVALID_AUTH_SUBJECT"
    );
  }

  const pool = poolOverride ?? getComponentReaderPool();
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
 * Executes a write transaction scoped to a verified Zoon Auth subject UUID
 * using the dedicated least-privilege writer principal (`zoon_component_writer`).
 */
export async function withComponentWriterClient<T>(
  verifiedAuthUserId: string,
  operation: (client: PoolClient) => Promise<T>,
  poolOverride?: Pool
): Promise<T> {
  if (!isValidUuid(verifiedAuthUserId)) {
    throw new ComponentRegistryClientError(
      "ZOON_COMPONENT_WRITER_INVALID_AUTH_SUBJECT"
    );
  }

  const pool = poolOverride ?? getComponentWriterPool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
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

/** Test-only hook to clear cached pools between unit tests. */
export function resetComponentRegistryPoolsForTests(): void {
  componentReaderPool = null;
  componentWriterPool = null;
}
