import "server-only";

import type { NextRequest } from "next/server";
import { apiLogger } from "@/lib/logger-safe";
import { resolveCurrentPlatformPrincipal } from "@/lib/auth/resolve-current-platform-principal";
import type { CanonicalPlatformPrincipal } from "@/lib/auth/zoon-identity-repository";

export type PlatformPermissionAuthorization =
  | {
      ok: true;
      principal: CanonicalPlatformPrincipal;
      /** Server-only verified Auth subject for transaction-local RLS context. */
      verifiedAuthUserId: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 503;
      code:
        | "AUTH_REQUIRED"
        | "CANONICAL_IDENTITY_REQUIRED"
        | "PLATFORM_PERMISSION_REQUIRED"
        | "PLATFORM_AUTHORITY_UNAVAILABLE";
    };

const PLATFORM_PERMISSION_KEY_PATTERN =
  /^platform\.[a-z0-9]+(?:[._-][a-z0-9]+)*$/;

/**
 * Enforces every exact platform-scoped permission in one canonical-principal
 * resolution. This is useful for endpoints whose access requires a combination
 * of permissions; possession of only one permission never grants access.
 */
export async function requirePlatformPermissions(
  request: NextRequest,
  permissionKeys: readonly string[]
): Promise<PlatformPermissionAuthorization> {
  if (
    !Array.isArray(permissionKeys) ||
    permissionKeys.length === 0 ||
    permissionKeys.some(
      (key) =>
        typeof key !== "string" ||
        !PLATFORM_PERMISSION_KEY_PATTERN.test(key)
    )
  ) {
    throw new Error("ZOON_PLATFORM_PERMISSION_KEY_INVALID");
  }

  try {
    const resolved = await resolveCurrentPlatformPrincipal(request);

    if (!resolved) {
      return { ok: false, status: 401, code: "AUTH_REQUIRED" };
    }

    const { principal } = resolved;
    const grantedPermissions = new Set(
      principal.permissions
        .filter((permission) => permission.scope === "PLATFORM")
        .map((permission) => permission.key)
    );

    const allowed = permissionKeys.every((key) =>
      grantedPermissions.has(key)
    );

    if (!allowed) {
      return {
        ok: false,
        status: 403,
        code: "PLATFORM_PERMISSION_REQUIRED",
      };
    }

    return {
      ok: true,
      principal,
      verifiedAuthUserId: resolved.verifiedAuthUserId,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ZOON_CANONICAL_IDENTITY_NOT_FOUND"
    ) {
      return {
        ok: false,
        status: 403,
        code: "CANONICAL_IDENTITY_REQUIRED",
      };
    }

    apiLogger.error("[requirePlatformPermissions] Canonical platform authority unavailable", {
      errorName: error instanceof Error ? error.name : "UNKNOWN",
      permissionKeys,
    });

    return {
      ok: false,
      status: 503,
      code: "PLATFORM_AUTHORITY_UNAVAILABLE",
    };
  }
}

/** Enforces one exact platform-scoped permission. */
export function requirePlatformPermission(
  request: NextRequest,
  permissionKey: string
): Promise<PlatformPermissionAuthorization> {
  return requirePlatformPermissions(request, [permissionKey]);
}
