import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import {
  getConnectionSecretProvider,
} from "@/lib/database/connection-secret-provider";

export interface SafeConnectionMetadata {
  connection_id: string;
  connection_name: string;
  db_engine: string;
  host: string;
  port: string;
  db_name: string;
  username: string;
  ssl_mode: string;
  is_system?: boolean;
  scope?: string;
  has_credentials: boolean;
  needs_secret_migration?: boolean;
  project_id?: string;
  organization_id?: string;
  allowed_tenant_scopes?: string[];
  created_at?: string;
  updated_at?: string;
}

export function sanitizeConnectionRecord(
  conn: Record<string, any>
): SafeConnectionMetadata {
  const {
    custom_dsn,
    secret_ref,
    password,
    dsn,
    connection_string,
    ...rest
  } = conn || {};

  const safeHost =
    typeof rest.host === "string" && !rest.host.includes("://")
      ? rest.host
      : "";
  const safeUser =
    typeof rest.username === "string" &&
    !rest.username.includes(":") &&
    !rest.username.includes("@")
      ? rest.username
      : "";

  return {
    ...rest,
    connection_id: String(rest.connection_id || ""),
    connection_name: String(rest.connection_name || ""),
    db_engine: String(rest.db_engine || "postgresql"),
    host: safeHost,
    port: String(rest.port || ""),
    db_name: String(rest.db_name || ""),
    username: safeUser,
    ssl_mode: String(rest.ssl_mode || "require"),
    has_credentials: Boolean(secret_ref || custom_dsn || dsn || connection_string || password),
    needs_secret_migration: Boolean(custom_dsn && !secret_ref),
  };
}

function isNonEmptyDsn(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 5 &&
    !value.includes("••••") &&
    !value.includes("****")
  );
}

async function resolveSavedConnectionSecret(
  connectionId: string
): Promise<string | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("zoon_database_connections")
    .select("secret_ref, custom_dsn")
    .eq("connection_id", connectionId)
    .maybeSingle();

  if (error) {
    // Missing/unmigrated table: system profiles may still use explicit env config.
    return null;
  }
  if (!data) return null;

  const provider = getConnectionSecretProvider();
  if (data.secret_ref) {
    return provider.retrieveSecret(data.secret_ref);
  }

  // The two system-profile credentials were found committed to Git history.
  // Never re-encrypt and reuse those compromised values; clear them and require
  // rotated credentials through the dedicated server environment variables.
  if (
    isNonEmptyDsn(data.custom_dsn) &&
    (connectionId === "supabase_primary" || connectionId === "neon_test_db")
  ) {
    const { error: clearError } = await admin
      .from("zoon_database_connections")
      .update({ custom_dsn: null })
      .eq("connection_id", connectionId)
      .is("secret_ref", null);
    if (clearError) throw new Error("EXPOSED_SYSTEM_CONNECTION_CREDENTIAL_CLEAR_FAILED");
    return null;
  }

  // One-time server-side migration of other legacy custom DSNs.
  // The value is never returned to a client or written to logs.
  if (isNonEmptyDsn(data.custom_dsn)) {
    const secretRef = await provider.storeSecret(data.custom_dsn);
    const { data: migrated, error: updateError } = await admin
      .from("zoon_database_connections")
      .update({ secret_ref: secretRef, custom_dsn: null })
      .eq("connection_id", connectionId)
      .is("secret_ref", null)
      .select("secret_ref")
      .maybeSingle();

    if (updateError) {
      await provider.deleteSecret(secretRef).catch(() => undefined);
      throw new Error("LEGACY_CONNECTION_SECRET_MIGRATION_FAILED");
    }
    if (!migrated?.secret_ref) {
      // Another request may have completed the one-time migration first.
      await provider.deleteSecret(secretRef).catch(() => undefined);
      const { data: winner, error: winnerError } = await admin
        .from("zoon_database_connections")
        .select("secret_ref")
        .eq("connection_id", connectionId)
        .maybeSingle();
      if (winnerError || !winner?.secret_ref) {
        throw new Error("LEGACY_CONNECTION_SECRET_MIGRATION_CONFLICT");
      }
      return provider.retrieveSecret(winner.secret_ref);
    }
    return data.custom_dsn;
  }

  return null;
}

/**
 * Resolve a saved connection by opaque connection ID only.
 * No caller-supplied DSN is accepted by this resolver.
 */
export async function resolveServerDsn(params: {
  connectionId?: string | null;
}): Promise<string | null> {
  const connectionId = params.connectionId || "supabase_primary";

  const savedSecret = await resolveSavedConnectionSecret(connectionId);
  if (savedSecret) return savedSecret;

  // System profiles may use explicitly named server environment variables.
  // Do not fall back to generic DATABASE_URL: it can silently cross environments.
  if (connectionId === "neon_test_db") {
    return process.env.NEON_TEST_DATABASE_URL || process.env.NEON_DATABASE_URL || null;
  }
  if (connectionId === "supabase_primary") {
    return process.env.ZOON_SUPABASE_DATABASE_URL || null;
  }

  return null;
}
