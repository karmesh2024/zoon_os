/**
 * Zoon canonical execution authority — type contract.
 *
 * SECURITY BOUNDARY:
 * This file defines the shape expected by downstream services. It does not
 * authenticate a request, resolve membership, grant permissions, or mint a
 * runtime context. The private unique-symbol brand prevents ordinary
 * structural construction in TypeScript; it is NOT a runtime security check.
 *
 * Only the future server-only authority factory may issue this type after
 * canonical Zoon identity, membership, role, entitlement and policy checks.
 * Do not cast request JSON, headers, cookies, worker payloads, TenantContext,
 * or TrustedActorScope to ExecutionContext.
 */

declare const executionContextBrand: unique symbol;

export type ExecutionAudience =
  | "developer-api"
  | "business-domain-api"
  | "desktop"
  | "worker"
  | "connector";

export type ExecutionScopeKind = "organization" | "project" | "tenant";

export interface ExecutionContextScope {
  readonly kind: ExecutionScopeKind;
  readonly organizationId: string;
  readonly projectId?: string;
  readonly tenantId?: string;
  readonly resourceOwnerId: string;
}

export interface ExecutionContextMembershipEvidence {
  readonly organizationMembershipId: string;
  readonly organizationMembershipVersion: number;
  readonly projectMembershipId?: string;
  readonly projectMembershipVersion?: number;
  readonly tenantMembershipId?: string;
  readonly tenantMembershipVersion?: number;
}

export interface ExecutionContextEntitlementEvidence {
  readonly assignmentId: string;
  readonly entitlementKey: string;
  readonly assignmentVersion: number;
}

export interface ExecutionContext {
  /** Module-private compile-time brand; never serialize or accept from clients. */
  readonly [executionContextBrand]: "ZOON_EXECUTION_CONTEXT_V1";
  readonly version: 1;
  readonly contextId: string;
  readonly principal: {
    readonly kind: "human";
    readonly subject: string;
    readonly authProjectRef: string;
  };
  readonly scope: ExecutionContextScope;
  readonly membership: ExecutionContextMembershipEvidence;
  readonly roleKeys: readonly string[];
  readonly permissionKeys: readonly string[];
  readonly entitlements: readonly ExecutionContextEntitlementEvidence[];
  readonly capability: string;
  readonly policyVersion: string;
  readonly audience: ExecutionAudience;
  readonly correlationId: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
}

/**
 * All selector fields are untrusted hints. The authority factory must prove
 * every selected scope against canonical database records before issuing a
 * context. A selector is never itself an authorization grant.
 */
export interface ExecutionContextRequest {
  readonly organizationId: string;
  readonly projectId?: string;
  readonly tenantId?: string;
  readonly capability: string;
  readonly resourceType: string;
  readonly resourceId?: string;
  readonly audience: ExecutionAudience;
  readonly correlationId?: string;
}

export type ExecutionAuthorityFailureCode =
  | "AUTH_REQUIRED"
  | "CANONICAL_IDENTITY_UNAVAILABLE"
  | "ORGANIZATION_MEMBERSHIP_REQUIRED"
  | "PROJECT_MEMBERSHIP_REQUIRED"
  | "TENANT_MEMBERSHIP_REQUIRED"
  | "ROLE_PERMISSION_REQUIRED"
  | "ENTITLEMENT_REQUIRED"
  | "CAPABILITY_DENIED"
  | "RESOURCE_SCOPE_MISMATCH"
  | "AUTHORITY_VERSION_STALE"
  | "AUTHORITY_CONTEXT_EXPIRED"
  | "AUTHORITY_AUDIENCE_MISMATCH"
  | "AUTHORITY_REPOSITORY_UNAVAILABLE";

export class ExecutionAuthorityError extends Error {
  readonly code: ExecutionAuthorityFailureCode;

  constructor(code: ExecutionAuthorityFailureCode) {
    super(code);
    this.name = "ExecutionAuthorityError";
    this.code = code;
  }
}
