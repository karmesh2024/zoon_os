"use client";

import type { Session } from "@supabase/supabase-js";
import { getZoonBrowserClient } from "@/lib/supabase/zoon-browser";

const EXPIRY_SKEW_SECONDS = 30;

let activeRefreshPromise: Promise<Session | null> | null = null;

function createLocalAuthRequiredResponse(): Response {
  return new Response(
    JSON.stringify({ error: "AUTH_REQUIRED", code: "AUTH_REQUIRED" }),
    {
      status: 401,
      headers: { "content-type": "application/json" },
    }
  );
}

function isSessionExpiringSoon(session: Session): boolean {
  if (typeof session.expires_at !== "number") return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return session.expires_at <= nowSeconds + EXPIRY_SKEW_SECONDS;
}

async function refreshZoonSessionOnce(): Promise<Session | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const supabase = getZoonBrowserClient();
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session?.access_token) {
        return null;
      }
      return data.session;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

/**
 * Performs a same-origin API request backed by the isolated Zoon browser
 * session cookie. Never fires an unauthenticated request when no Zoon session
 * exists locally, deduplicates concurrent token refreshes, and retries at most
 * once when refresh produces a genuinely new access token.
 */
export async function fetchWithZoonSession(
  url: string,
  init: RequestInit
): Promise<Response> {
  let supabase: ReturnType<typeof getZoonBrowserClient>;
  try {
    supabase = getZoonBrowserClient();
  } catch {
    return createLocalAuthRequiredResponse();
  }

  let session: Session | null = null;
  try {
    const { data } = await supabase.auth.getSession();
    session = data.session ?? null;
  } catch {
    session = null;
  }

  if (!session?.access_token) {
    return createLocalAuthRequiredResponse();
  }

  if (isSessionExpiringSoon(session)) {
    const refreshed = await refreshZoonSessionOnce();
    if (!refreshed?.access_token) {
      return createLocalAuthRequiredResponse();
    }
    session = refreshed;
  }

  const usedAccessToken = session.access_token;
  const response = await fetch(url, init);
  if (response.status !== 401) {
    return response;
  }

  const refreshed = await refreshZoonSessionOnce();
  if (!refreshed?.access_token || refreshed.access_token === usedAccessToken) {
    return response;
  }

  return fetch(url, init);
}

/** Test-only reset hook for deterministic refresh deduplication tests. */
export function resetZoonSessionRefreshForTests(): void {
  activeRefreshPromise = null;
}
