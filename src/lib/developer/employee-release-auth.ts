import "server-only";

import type { NextRequest } from "next/server";
import { getCurrentUserId } from "@/lib/auth/get-current-user";
import {
  EmployeeReleaseRepositoryError,
  resolveDeveloperOrgPrincipal,
  type DeveloperOrgPrincipal,
} from "@/lib/developer/employee-release-repository";
import {
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  type VerifiedResolverContext,
} from "@/core/component-registry/p3-index";

/**
 * Trusted server-only authentication and organization-scoped authorization helper
 * for Developer Domain Employee Release APIs (P5-R3-A / F1).
 *
 * Security invariants:
 * - Never accepts `actorUserId`, `authUserId`, roles, or permissions from client input.
 * - Resolves Zoon Auth subject via `getCurrentUserId(request)`.
 * - Resolves active organization membership, canonical `identity.users.id`, and ONLY
 *   ORGANIZATION-scoped permissions via `internal.resolve_developer_org_principal`.
 * - Sets `isPlatformOperator: false`: Platform roles NEVER automatically grant
 *   Developer Organization authority or PRIVATE_ORG cross-organization access.
 * - Database RLS and SECURITY DEFINER functions independently re-verify every permission.
 */

export const DEVELOPER_ORG_PERMISSIONS = [
  "developer.components.resolve",
  "developer.components.manage",
  "developer.components.validate",
  "developer.components.deprecate",
  "developer.employees.read",
  "developer.employees.manage",
  "developer.employees.verify",
  "developer.employees.issue",
] as const;

export type DeveloperOrgPermission = (typeof DEVELOPER_ORG_PERMISSIONS)[number];

const verifiedAuthSubjectsByContext = new WeakMap<VerifiedResolverContext, string>();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DeveloperSessionResult =
  | {
      readonly ok: true;
      readonly principal: DeveloperOrgPrincipal;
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
        | "ORGANIZATION_MEMBERSHIP_REQUIRED"
        | "PERMISSION_DENIED"
        | "DEVELOPER_AUTHORITY_UNAVAILABLE";
    };

export function getBoundAuthUserIdForDeveloperContext(
  context: VerifiedResolverContext
): string | null {
  return verifiedAuthSubjectsByContext.get(context) ?? null;
}

export async function resolveDeveloperEmployeeSession(
  request: NextRequest,
  organizationIdInput: string | null | undefined,
  requiredPermission?: DeveloperOrgPermission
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

  let orgPrincipal: Awaited<ReturnType<typeof resolveDeveloperOrgPrincipal>>;
  try {
    orgPrincipal = await resolveDeveloperOrgPrincipal(
      verifiedAuthUserId,
      organizationId
    );
  } catch (err) {
    if (
      err instanceof EmployeeReleaseRepositoryError &&
      err.code === "AUTHORIZATION_DENIED"
    ) {
      return { ok: false, status: 403, code: "CANONICAL_IDENTITY_REQUIRED" };
    }
    return { ok: false, status: 503, code: "DEVELOPER_AUTHORITY_UNAVAILABLE" };
  }

  if (!orgPrincipal.authorized) {
    return { ok: false, status: 403, code: "ORGANIZATION_MEMBERSHIP_REQUIRED" };
  }

  if (
    requiredPermission &&
    !orgPrincipal.permissions.includes(requiredPermission)
  ) {
    return { ok: false, status: 403, code: "PERMISSION_DENIED" };
  }

  const resolverContext = issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: orgPrincipal.userId,
    organizationId: orgPrincipal.organizationId,
    isPlatformOperator: false,
    permissions: [...orgPrincipal.permissions],
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: new Date().toISOString(),
  });

  verifiedAuthSubjectsByContext.set(resolverContext, verifiedAuthUserId);

  return {
    ok: true,
    principal: orgPrincipal,
    verifiedAuthUserId,
    organizationId: orgPrincipal.organizationId,
    resolverContext,
  };
}
