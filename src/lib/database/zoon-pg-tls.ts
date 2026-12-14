import "server-only";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ALLOWED_PROTOCOLS = new Set(["postgres:", "postgresql:"]);
const ALLOWED_SSL_MODES = new Set(["require", "verify-ca", "verify-full"]);
const STRIPPED_TLS_PARAMS = [
  "sslmode",
  "sslrootcert",
  "sslcert",
  "sslkey",
] as const;

let cachedSupabaseCa: string | null = null;

function getSupabaseCaCertificate(): string {
  if (!cachedSupabaseCa) {
    cachedSupabaseCa = readFileSync(
      resolve(process.cwd(), "certs", "prod-ca-2021.crt"),
      "utf8"
    );
  }
  return cachedSupabaseCa;
}

export type ZoonPgTlsFailureReason =
  | "NOT_CONFIGURED"
  | "INVALID_URL"
  | "SSL_REQUIRED";

export interface ZoonPgTlsPoolConfig {
  connectionString: string;
  ssl: {
    ca: string;
    rejectUnauthorized: true;
  };
}

/**
 * Validates a dedicated Zoon PostgreSQL connection string and strips libpq
 * TLS query parameters so `pg` configures TLS explicitly with the Supabase CA.
 */
export function buildZoonPgTlsConfig(
  rawConnectionString: string | undefined,
  createError: (reason: ZoonPgTlsFailureReason) => Error
): ZoonPgTlsPoolConfig {
  if (!rawConnectionString) {
    throw createError("NOT_CONFIGURED");
  }

  let parsedConnection: URL;
  try {
    parsedConnection = new URL(rawConnectionString);
  } catch {
    throw createError("INVALID_URL");
  }

  if (
    !ALLOWED_PROTOCOLS.has(parsedConnection.protocol) ||
    !ALLOWED_SSL_MODES.has(parsedConnection.searchParams.get("sslmode") || "")
  ) {
    throw createError("SSL_REQUIRED");
  }

  // Validate sslmode above, then configure TLS explicitly with the CA.
  for (const parameter of STRIPPED_TLS_PARAMS) {
    parsedConnection.searchParams.delete(parameter);
  }

  return {
    connectionString: parsedConnection.toString(),
    ssl: {
      ca: getSupabaseCaCertificate(),
      rejectUnauthorized: true,
    },
  };
}
