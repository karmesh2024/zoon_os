import "server-only";

import type { NextRequest } from "next/server";
import { apiLogger } from "@/lib/logger-safe";
import { resolveCurrentPlatformPrincipal } from "@/lib/auth/resolve-current-platform-principal";
import type { CanonicalPlatformPrincipal } from "@/lib/auth/zoon-identity-repository";

export type PlatformPermissionAuthorization =
  | { ok: true; principal: CanonicalPlatformPrincipal }
  | {
      ok: false;
      status: 401 | 403 | 503;
      code:
        | "AUTH_REQUIRED"
        | "CANONICAL_IDENTITY_REQUIRED"
        | "PLATFORM_PERMISSION_REQUIRED"
        | "PLATFORM_AUTHORITY_UNAVAILABLE";
    };

/**
 * Enforces one exact platform-scoped permission.
 *
 * This guard deliberately does not infer platform authority from legacy admin
 * records, organization roles, project membership, request headers, or role names.
 * Database/configuration failures return 503 and never degrade to an allow.
 */
export async function requirePlatformPermission(
  request: NextRequest,
  permissionKey: string
): Promise<PlatformPermissionAuthorization> {
  if (
    typeof permissionKey !== "string" ||
    !/^platform\.[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(permissionKey)
  ) {
    throw new Error("ZOON_PLATFORM_PERMISSION_KEY_INVALID");
  }

  try {
    const principal = await resolveCurrentPlatformPrincipal(request);

    if (!principal) {
      return { ok: false, status: 401, code: "AUTH_REQUIRED" };
    }

    const allowed = principal.permissions.some(
      (permission) =>
        permission.scope === "PLATFORM" &&
        permission.key === permissionKey
    );

    if (!allowed) {
      return {
        ok: false,
        status: 403,
        code: "PLATFORM_PERMISSION_REQUIRED",
      };
    }

    return { ok: true, principal };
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

    apiLogger.error("[requirePlatformPermission] Canonical platform authority unavailable", {
      errorName: error instanceof Error ? error.name : "UNKNOWN",
      permissionKey,
    });

    return {
      ok: false,
      status: 503,
      code: "PLATFORM_AUTHORITY_UNAVAILABLE",
    };
  }
}
