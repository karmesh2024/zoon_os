import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Legacy generic-project tenant client.
 *
 * This adapter is only for legacy application modules that intentionally use
 * NEXT_PUBLIC_SUPABASE_URL. It is not a ZOON identity client and must not be
 * used for CustomerSystemConnection or ZOON Data Plane access.
 *
 * The caller must pass a server-verified user's access token. Without that
 * token, the shared anon client would not carry the user's authenticated
 * Postgres role and RLS context.
 */
export function getLegacyTenantClient(verifiedUserJwt: string): SupabaseClient {
  if (!verifiedUserJwt?.trim()) {
    throw new Error("LEGACY_TENANT_VERIFIED_JWT_REQUIRED");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("LEGACY_TENANT_SUPABASE_CONFIG_MISSING");
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${verifiedUserJwt.trim()}`,
      },
    },
  });
}
