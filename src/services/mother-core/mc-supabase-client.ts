/**
 * Mother Core — browser-safe Supabase client.
 *
 * This client intentionally uses only Zoon's public anon credentials.
 * Privileged operations must be moved behind authenticated server APIs;
 * a service-role key must never be bundled into a client-consumable module.
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getZoonPublicSupabaseConfig } from "@/lib/supabase/zoon-config";

let client: SupabaseClient | null = null;

export function getMCClient(): SupabaseClient {
  if (typeof window === "undefined") {
    // This service is currently imported by client components. Keep it
    // restricted to public credentials even when invoked during SSR.
  }

  if (client) return client;

  const { url, anonKey } = getZoonPublicSupabaseConfig();
  client = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return client;
}

/** Test-only reset hook; does not expose credentials. */
export function resetMCClientForTests(): void {
  client = null;
}
