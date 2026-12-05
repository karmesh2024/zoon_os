import "server-only";

import { NextRequest } from "next/server";
import { getCurrentAdminId, getCurrentUserId } from "@/lib/auth/get-current-user";

export type DatabaseAdminAuthorization =
  | { ok: true; userId: string; adminId: string }
  | { ok: false; status: 401 | 403; code: "AUTH_REQUIRED" | "DATABASE_ADMIN_REQUIRED" };

/**
 * Transitional privileged boundary for database connection administration.
 * Uses Zoon-verified Supabase Auth identity and an active server-side admins row.
 * This is intentionally stricter than client-supplied project/org headers.
 * It will be replaced by granular Mother Core operator permissions.
 */
export async function authorizeDatabaseAdmin(
  request: NextRequest
): Promise<DatabaseAdminAuthorization> {
  const userId = await getCurrentUserId(request);
  if (!userId) {
    return { ok: false, status: 401, code: "AUTH_REQUIRED" };
  }

  const adminId = await getCurrentAdminId(request);
  if (!adminId) {
    return { ok: false, status: 403, code: "DATABASE_ADMIN_REQUIRED" };
  }

  return { ok: true, userId, adminId };
}
