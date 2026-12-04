import "server-only";

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getZoonPublicSupabaseConfig } from "./zoon-config";

let adminClient: SupabaseClient | null = null;

/**
 * Creates a privileged Zoon client.
 *
 * This module is server-only and intentionally rejects generic Supabase
 * service-role variables to prevent accidental cross-project credential
 * pairing with Remony or another application.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("Zoon Supabase Admin client is server-only.");
  }

  if (adminClient) return adminClient;

  const { url } = getZoonPublicSupabaseConfig();
  const serviceRoleKey = process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey?.trim()) {
    throw new Error(
      "Zoon service-role credential is missing. Set ZOON_SUPABASE_SERVICE_ROLE_KEY on the server."
    );
  }

  adminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return adminClient;
}

/** Test-only reset hook; does not expose credentials. */
export function resetSupabaseAdminForTests(): void {
  adminClient = null;
}
