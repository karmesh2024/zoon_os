import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { apiLogger } from "../logger-safe";
import { getZoonPublicSupabaseConfig } from "@/lib/supabase/zoon-config";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";

interface VerifiedAuthUser {
  id: string;
}

const verifiedUserByRequest = new WeakMap<
  NextRequest,
  Promise<VerifiedAuthUser | null>
>();

function decodeCookieValue(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function decodeBase64Url(value: string): string | null {
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0)
    );
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function extractAccessToken(rawValue: string): string | null {
  let value = decodeCookieValue(rawValue.trim());

  if (value.startsWith("base64-")) {
    const decoded = decodeBase64Url(value.slice("base64-".length));
    if (!decoded) return null;
    value = decoded;
  }

  try {
    const session = JSON.parse(value) as
      | { access_token?: unknown }
      | unknown[];

    if (Array.isArray(session)) {
      return typeof session[0] === "string" ? session[0] : null;
    }

    if (
      session &&
      typeof session === "object" &&
      "access_token" in session &&
      typeof session.access_token === "string"
    ) {
      return session.access_token;
    }
  } catch {
    // Older cookie formats may contain the access token directly.
  }

  return value && value !== "null" && value !== "undefined" ? value : null;
}

function getCookieValues(cookieHeader: string): Map<string, string> {
  const values = new Map<string, string>();

  for (const part of cookieHeader.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) continue;

    const name = part.slice(0, separatorIndex).trim();
    const value = part.slice(separatorIndex + 1).trim();
    if (name && value) values.set(name, value);
  }

  return values;
}

/**
 * Reads only the cookie namespace belonging to the configured Zoon project.
 * Generic legacy cookie names are intentionally not accepted: they could
 * carry a session from Remony or another Supabase project.
 */
type CookieTokenResult =
  | { token: string }
  | {
      token: null;
      reason:
        | "MISSING_ZOON_PUBLIC_CONFIG"
        | "MISSING_ZOON_AUTH_COOKIE"
        | "INCOMPLETE_ZOON_AUTH_COOKIE_CHUNKS"
        | "INVALID_ZOON_AUTH_COOKIE_PAYLOAD";
    };

function getAccessTokenFromCookies(request: NextRequest): CookieTokenResult {
  let projectRef: string;
  try {
    const { url } = getZoonPublicSupabaseConfig();
    projectRef = new URL(url).hostname.split(".")[0];
  } catch {
    return { token: null, reason: "MISSING_ZOON_PUBLIC_CONFIG" };
  }

  const cookies = getCookieValues(request.headers.get("cookie") || "");
  const cookieName = `sb-${projectRef}-auth-token`;
  const directValue = cookies.get(cookieName);

  if (directValue) {
    const token = extractAccessToken(directValue);
    if (token) return { token };
    return { token: null, reason: "INVALID_ZOON_AUTH_COOKIE_PAYLOAD" };
  }

  // Supabase SSR may split large session cookies into numbered chunks.
  const chunks = [...cookies.entries()]
    .filter(([name]) => name.startsWith(`${cookieName}.`))
    .map(([name, value]) => ({
      index: Number(name.slice(cookieName.length + 1)),
      value,
    }))
    .filter((chunk) => Number.isInteger(chunk.index) && chunk.index >= 0)
    .sort((a, b) => a.index - b.index);

  if (chunks.length > 0) {
    if (!chunks.every((chunk, index) => chunk.index === index)) {
      return { token: null, reason: "INCOMPLETE_ZOON_AUTH_COOKIE_CHUNKS" };
    }
    const joined = chunks.map((chunk) => decodeCookieValue(chunk.value)).join("");
    const token = extractAccessToken(joined);
    if (token) return { token };
    return { token: null, reason: "INVALID_ZOON_AUTH_COOKIE_PAYLOAD" };
  }

  return { token: null, reason: "MISSING_ZOON_AUTH_COOKIE" };
}

async function verifyRequestUser(
  request: NextRequest
): Promise<VerifiedAuthUser | null> {
  const authorization = request.headers.get("authorization");
  let token: string | null = null;

  if (authorization !== null) {
    // A malformed or invalid explicit Authorization header must not fall back
    // to a different identity from browser cookies.
    const match = authorization.match(/^\s*Bearer\s+(.+?)\s*$/i);
    if (!match) {
      apiLogger.warn("[auth] Rejected malformed Authorization header", {
        reason: "MALFORMED_AUTHORIZATION_HEADER",
      });
      return null;
    }
    token = match[1].trim();
  } else {
    const cookieResult = getAccessTokenFromCookies(request);
    if (cookieResult.token === null) {
      apiLogger.warn("[auth] Zoon session cookie missing or unusable", {
        reason: cookieResult.reason,
      });
      return null;
    }
    token = cookieResult.token;
  }

  if (!token || token === "null" || token === "undefined") {
    apiLogger.warn("[auth] Empty Zoon access token", {
      reason: "EMPTY_ACCESS_TOKEN",
    });
    return null;
  }

  let config;
  try {
    config = getZoonPublicSupabaseConfig();
  } catch (error) {
    apiLogger.error("[auth] Zoon Supabase authentication configuration is missing", {
      error,
    });
    return null;
  }

  const zoonAuthClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await zoonAuthClient.auth.getUser(token);
  if (error || !data.user?.id) {
    if (error) {
      apiLogger.warn("[auth] Zoon Supabase rejected the supplied access token", {
        error: error.message,
      });
    }
    return null;
  }

  return { id: data.user.id };
}

function getVerifiedUser(
  request: NextRequest
): Promise<VerifiedAuthUser | null> {
  const cached = verifiedUserByRequest.get(request);
  if (cached) return cached;

  const verification = verifyRequestUser(request).catch((error) => {
    apiLogger.error("[auth] Failed to verify Zoon request identity", { error });
    return null;
  });

  verifiedUserByRequest.set(request, verification);
  return verification;
}

/**
 * Returns the authenticated user ID from Zoon Supabase Auth only.
 * Generic Supabase/Remony environment variables and legacy cookie names
 * are deliberately ignored.
 */
export async function getCurrentUserId(
  request: NextRequest
): Promise<string | null> {
  try {
    const user = await getVerifiedUser(request);
    return user?.id ?? null;
  } catch (error) {
    apiLogger.error("[getCurrentUserId] Failed to resolve Zoon user", { error });
    return null;
  }
}

/**
 * Resolves an active Zoon admin record for the already verified Zoon user.
 * The lookup uses the server-only Zoon admin client, never generic credentials.
 */
export async function getCurrentAdminId(
  request: NextRequest
): Promise<string | null> {
  try {
    const user = await getVerifiedUser(request);
    if (!user) return null;

    const adminClient = getSupabaseAdmin();
    const { data, error } = await adminClient
      .from("admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      apiLogger.warn("[getCurrentAdminId] Unable to verify active Zoon admin record", {
        error: error.message,
      });
      return null;
    }

    return data?.id ?? null;
  } catch (error) {
    apiLogger.error("[getCurrentAdminId] Failed to resolve Zoon admin record", {
      error,
    });
    return null;
  }
}
