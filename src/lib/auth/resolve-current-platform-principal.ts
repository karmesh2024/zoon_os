import "server-only";

import type { NextRequest } from "next/server";
import { getCurrentUserId } from "@/lib/auth/get-current-user";
import {
  getZoonIdentityRepository,
  type CanonicalPlatformPrincipal,
} from "@/lib/auth/zoon-identity-repository";

export interface ResolvedCurrentPlatformPrincipal {
  principal: CanonicalPlatformPrincipal;
  /**
   * Verified Zoon Auth subject. Server-only transaction context; never include
   * this value in an HTTP response, logs, or client-visible data.
   */
  verifiedAuthUserId: string;
}

/**
 * Resolves platform authority for the user authenticated by ZOON Auth.
 *
 * The request cannot nominate its own Auth subject. Authentication is verified
 * first by getCurrentUserId; only that verified subject reaches the repository.
 * The verified subject is returned separately from the canonical user ID only
 * for server-side transaction-local RLS context. It must never be serialized.
 * Database/configuration failures intentionally propagate so API routes can
 * return a controlled unavailable response rather than grant access.
 */
export async function resolveCurrentPlatformPrincipal(
  request: NextRequest
): Promise<ResolvedCurrentPlatformPrincipal | null> {
  const verifiedAuthUserId = await getCurrentUserId(request);
  if (!verifiedAuthUserId) return null;

  const principal = await getZoonIdentityRepository().resolvePlatformPrincipal(
    verifiedAuthUserId
  );

  if (!principal) {
    throw new Error("ZOON_CANONICAL_IDENTITY_NOT_FOUND");
  }

  return { principal, verifiedAuthUserId };
}
