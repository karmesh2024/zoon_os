"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Browser client for the independent Zoon Supabase project only.
 * Deliberately does not read generic Supabase/legacy Remony variables.
 */
export function getZoonBrowserClient(): SupabaseClient {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "إعداد اتصال Zoon Auth غير مكتمل. تحقق من NEXT_PUBLIC_ZOON_SUPABASE_URL و NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY."
    );
  }

  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error("عنوان Zoon Supabase يجب أن يستخدم HTTPS.");
  }

  const projectRef = parsed.hostname.split(".")[0];
  const browserClient = createBrowserClient(parsed.origin, anonKey, {
    // Prevent @supabase/ssr's global browser singleton from returning or
    // overwriting the legacy project client in src/lib/supabase/client.ts.
    isSingleton: false,
    cookieOptions: {
      name: `sb-${projectRef}-auth-token`,
      path: "/",
      sameSite: "lax",
    },
  });
  client = browserClient;
  return browserClient;
}

/** Test-only reset hook; does not expose credentials. */
export function resetZoonBrowserClientForTests(): void {
  client = null;
}
