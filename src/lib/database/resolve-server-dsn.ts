/**
 * Zoon OS — Server-Only Database Connection Resolver & Sanitizer
 *
 * Security mandate:
 * - DSN connection strings and credentials MUST remain server-side only.
 * - Client responses receive safe metadata (sanitizeConnectionRecord) with ZERO credentials/DSNs.
 * - Server endpoints (catalog, connectors/test) resolve stored DSNs by connectionId on the server.
 *
 * File Path: src/lib/database/resolve-server-dsn.ts
 */

import { supabaseServiceRole } from '@/lib/supabase';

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
  project_id?: string;
  organization_id?: string;
  allowed_tenant_scopes?: string[];
  created_at?: string;
  updated_at?: string;
}

/**
 * Strips DSN strings, passwords, and any embedded credentials from connection records
 * before sending JSON metadata to browser clients.
 */
export function sanitizeConnectionRecord(conn: Record<string, any>): SafeConnectionMetadata {
  const {
    custom_dsn,
    password,
    dsn,
    connection_string,
    ...rest
  } = conn || {};

  const safeHost = typeof rest.host === 'string' && !rest.host.includes('://')
    ? rest.host
    : '';

  const safeUser = typeof rest.username === 'string' && !rest.username.includes(':') && !rest.username.includes('@')
    ? rest.username
    : '';

  return {
    ...rest,
    connection_id: String(rest.connection_id || ''),
    connection_name: String(rest.connection_name || ''),
    db_engine: String(rest.db_engine || 'postgresql'),
    host: safeHost,
    port: String(rest.port || ''),
    db_name: String(rest.db_name || ''),
    username: safeUser,
    ssl_mode: String(rest.ssl_mode || 'require'),
    has_credentials: Boolean(custom_dsn || dsn || connection_string || password),
  };
}

function isNonEmptyExplicitUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length <= 5) return false;
  if (trimmed.includes('••••') || trimmed.includes('****')) return false;
  return true;
}

/**
 * Resolves the database DSN strictly on the server.
 * Precedence:
 *  1. Explicit customUrl passed for ad-hoc sandbox test (when non-empty & non-masked)
 *  2. Stored `custom_dsn` in `zoon_database_connections` for `connectionId`
 *  3. Server environment variables mapped by `connectionId`
 */
export async function resolveServerDsn(params: {
  connectionId?: string | null;
  customUrl?: string | null;
}): Promise<string | null> {
  const { connectionId = 'supabase_primary', customUrl } = params;

  if (isNonEmptyExplicitUrl(customUrl)) {
    return customUrl.trim();
  }

  // Attempt DB lookup for saved custom connections on the server
  if (connectionId && supabaseServiceRole) {
    try {
      const { data } = await (supabaseServiceRole as any)
        .from('zoon_database_connections')
        .select('custom_dsn')
        .eq('connection_id', connectionId)
        .maybeSingle();

      if (isNonEmptyExplicitUrl(data?.custom_dsn)) {
        return data.custom_dsn.trim();
      }
    } catch {
      // Fall through to env variables
    }
  }

  if (connectionId === 'neon_test_db') {
    return process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || null;
  }

  return process.env.DIRECT_URL || process.env.SUPABASE_DATABASE_URL || process.env.DATABASE_URL || null;
}
