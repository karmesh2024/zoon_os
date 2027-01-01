import "server-only";

import type { NextRequest } from "next/server";
import { getCurrentUserId } from "@/lib/auth/get-current-user";
import {
  getZoonIdentityRepository,
  type CanonicalPlatformPrincipal,
} from "@/lib/auth/zoon-identity-repository";
import {
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  type VerifiedResolverContext,
} from "@/core/component-registry/p3-index";

/**
 * Trusted server-only authentication helper for Developer Domain Employee Release APIs.
 *
 * Security invariants:
 * - Never accepts `actorUserId` or `authUserId` from request headers/body/query.
 * - Resolves Zoon Auth subject via `getCurrentUserId(request)`.
 * - Resolves canonical `identity.users.id` via `getZoonIdentityRepository()`.
 * - Organization-level permissions (`developer.employees.*`, `developer.components.resolve`)
 *   are independently re-verified inside PostgreSQL RLS and SECURITY DEFINER functions.
 */

const verifiedAuthSubjectsByContext = new WeakMap<VerifiedResolverContext, string>();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DeveloperSessionResult =
  | {
      readonly ok: true;
      readonly principal: CanonicalPlatformPrincipal;
      readonly verifiedAuthUserId: string;
      readonly organizationId: string;
      readonly resolverContext: VerifiedResolverContext;
    }
  | {
      readonly ok: false;
      readonly status: 400 | 401 | 403 | 503;
      readonly code:
        | "AUTH_REQUIRED"
        | "CANONICAL_IDENTITY_REQUIRED"
        | "ORGANIZATION_ID_REQUIRED"
        | "INVALID_ORGANIZATION_ID"
        | "DEVELOPER_AUTHORITY_UNAVAILABLE";
    };

export function getBoundAuthUserIdForDeveloperContext(
  context: VerifiedResolverContext
): string | null {
  return verifiedAuthSubjectsByContext.get(context) ?? null;
}

export async function resolveDeveloperEmployeeSession(
  request: NextRequest,
  organizationIdInput: string | null | undefined
): Promise<DeveloperSessionResult> {
  let verifiedAuthUserId: string | null;
  try {
    verifiedAuthUserId = await getCurrentUserId(request);
  } catch {
    return { ok: false, status: 503, code: "DEVELOPER_AUTHORITY_UNAVAILABLE" };
  }

  if (!verifiedAuthUserId) {
    return { ok: false, status: 401, code: "AUTH_REQUIRED" };
  }

  if (!organizationIdInput || organizationIdInput.trim().length === 0) {
    return { ok: false, status: 400, code: "ORGANIZATION_ID_REQUIRED" };
  }

  const organizationId = organizationIdInput.trim();
  if (!UUID_PATTERN.test(organizationId)) {
    return { ok: false, status: 400, code: "INVALID_ORGANIZATION_ID" };
  }

  let principal: CanonicalPlatformPrincipal | null;
  try {
    principal = await getZoonIdentityRepository().resolvePlatformPrincipal(
      verifiedAuthUserId
    );
  } catch {
    return { ok: false, status: 503, code: "DEVELOPER_AUTHORITY_UNAVAILABLE" };
  }

  if (!principal) {
    return { ok: false, status: 403, code: "CANONICAL_IDENTITY_REQUIRED" };
  }

  const resolverContext = issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: principal.userId,
    organizationId,
    isPlatformOperator: principal.platformRoles.length > 0,
    permissions: principal.permissions.map((p) => p.key),
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: new Date().toISOString(),
  });

  verifiedAuthSubjectsByContext.set(resolverContext, verifiedAuthUserId);

  return {
    ok: true,
    principal,
    verifiedAuthUserId,
    organizationId,
    resolverContext,
  };
}
