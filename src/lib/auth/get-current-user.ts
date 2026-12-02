import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { apiLogger, logger } from "../logger-safe";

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

function getAccessTokenFromCookies(request: NextRequest): string | null {
  const cookies = getCookieValues(request.headers.get("cookie") || "");
  const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL
    ?.split("//")[1]
    ?.split(".")[0];

  const candidateNames = [
    ...(projectRef ? [`sb-${projectRef}-auth-token`] : []),
    "sb-access-token",
    "sb-auth-token",
    "supabase.auth.token",
  ];

  for (const name of candidateNames) {
    const directValue = cookies.get(name);
    if (directValue) {
      const token = extractAccessToken(directValue);
      if (token) return token;
    }

    // Supabase SSR may split large session cookies into numbered chunks.
    const chunks = [...cookies.entries()]
      .filter(([cookieName]) => cookieName.startsWith(`${name}.`))
      .map(([cookieName, value]) => ({
        index: Number(cookieName.slice(name.length + 1)),
        value,
      }))
      .filter((chunk) => Number.isInteger(chunk.index) && chunk.index >= 0)
      .sort((a, b) => a.index - b.index);

    if (chunks.length > 0 && chunks.every((chunk, index) => chunk.index === index)) {
      const token = extractAccessToken(chunks.map((chunk) => chunk.value).join(""));
      if (token) return token;
    }
  }

  return null;
}

async function verifyRequestUser(
  request: NextRequest
): Promise<VerifiedAuthUser | null> {
  const authorization = request.headers.get("authorization");
  let token: string | null = null;

  if (authorization !== null) {
    // An explicitly supplied but malformed/invalid Authorization header must
    // not silently fall back to a different identity from browser cookies.
    const match = authorization.match(/^\s*Bearer\s+(.+?)\s*$/i);
    if (!match) return null;
    token = match[1].trim();
  } else {
    token = getAccessTokenFromCookies(request);
  }

  if (!token || token === "null" || token === "undefined") return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    apiLogger.error("[auth] Supabase public authentication configuration is missing");
    return null;
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user?.id) {
    if (error) {
      apiLogger.warn("[auth] Supabase rejected the supplied access token", {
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
    apiLogger.error("[auth] Failed to verify request identity", { error });
    return null;
  });

  verifiedUserByRequest.set(request, verification);
  return verification;
}

/**
 * Returns the authenticated Supabase user ID.
 * Identity is always verified by Supabase Auth; request headers are not identity claims.
 */
export async function getCurrentUserId(
  request: NextRequest
): Promise<string | null> {
  try {
    const user = await getVerifiedUser(request);
    return user?.id ?? null;
  } catch (error) {
    apiLogger.error("[getCurrentUserId] Failed to resolve authenticated user", {
      error,
    });
    return null;
  }
}

/**
 * Returns the active admin record ID for the already authenticated Supabase user.
 * The same verified identity is reused when this function follows getCurrentUserId
 * in the same request, avoiding a second Auth token verification.
 */
export async function getCurrentAdminId(
  request: NextRequest
): Promise<string | null> {
  try {
    const user = await getVerifiedUser(request);
    if (!user) return null;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl) {
      apiLogger.error("[getCurrentAdminId] Supabase URL is not configured");
      return null;
    }

    const adminClient = serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        })
      : createClient(
          supabaseUrl,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
            global: {
              headers: {
                Authorization: `Bearer ${extractRequestToken(request)}`,
              },
            },
          }
        );

    const { data: adminData, error } = await adminClient
      .from("admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      apiLogger.warn("[getCurrentAdminId] Unable to verify active admin record", {
        error: error.message,
      });
      return null;
    }

    return adminData?.id ?? null;
  } catch (error) {
    apiLogger.error("[getCurrentAdminId] Failed to resolve active admin record", {
      error,
    });
    return null;
  }
}

function extractRequestToken(request: NextRequest): string {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = authorization.match(/^\s*Bearer\s+(.+?)\s*$/i);
    return match?.[1]?.trim() || "";
  }
  return getAccessTokenFromCookies(request) || "";
}
