# ZOON Track A15-I44 — First Vertical Slice Repository and API Contracts

**Status:** Architecture contract; no runtime implementation or database migration  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline HEAD:** `f8d5b4275da22feb5addb893dca3c91692f0efc3`

## 1. Purpose and decision

Define the first independently testable Zoon control-plane slice:

1. Verify a human identity using the independent Zoon Auth project.
2. Resolve canonical organization membership.
3. Resolve project membership when a project is selected.
4. Evaluate an exact permission for the requested operation.
5. Create a short-lived server-issued ExecutionContext.
6. Read organization/project lists and update narrowly scoped project metadata through server-only repositories.
7. Audit successful and denied mutations.

This document defines interfaces and behavior only. It does not create an ExecutionContext factory, database tables, SQL, API routes, or Prisma dependencies.

## 2. Current code boundary confirmed

The existing `getCurrentUserId(request)` verifies a Zoon Auth token and returns the authenticated subject. It does **not** establish organization membership, project membership, role, entitlement, resource ownership, or capability.

The current `ExecutionContext` file is a compile-time contract and explicitly does not mint trusted contexts. The existing legacy trusted actor resolver remains unsuitable as canonical authority because it relies on legacy organization/project selectors and legacy membership data.

The inspected API route tree contains existing agent/function/pipeline/plugin/prompt/skill endpoints, but no dedicated `/api/zoon/organizations` or `/api/zoon/projects` route. Existing agent endpoints are not a substitute for canonical organization/project APIs.

## 3. First-slice service topology

```text
HTTP request
  -> Zoon Auth verifier (verified subject only)
  -> ExecutionContextFactory (server-only; not implemented yet)
       -> IdentityRepository
       -> MembershipRepository
       -> RolePermissionRepository
       -> EntitlementRepository (only where capability requires it)
       -> AuthorizationPolicy
       -> AuthorizationDecisionAuditRepository
  -> Organization/Project API service
       -> OrganizationRepository
       -> ProjectRepository
  -> response DTO (never return context, secrets, or raw database rows)
```

Repository interfaces must not accept raw request objects, bearer tokens, arbitrary user IDs as proof, or client-provided role/permission claims. Scope selectors are untrusted hints that the authority factory must resolve against canonical records.

## 4. Repository contracts

All contracts are server-only application interfaces. They may be implemented with Prisma after the independent Zoon schema is created, or with a narrowly scoped SQL adapter where locking or PostgreSQL-specific behavior requires it.

### 4.1 IdentityRepository

Responsibilities:
- Resolve a canonical Zoon user profile by verified Auth subject.
- Confirm the Auth subject belongs to the configured independent Zoon Auth project.
- Never derive role, organization, project, tenant, entitlement, or operator status from user metadata or profile fields.

Contract shape:

```ts
interface IdentityRepository {
  findActiveIdentityByAuthSubject(
    subject: string
  ): Promise<CanonicalIdentity | null>;
}
```

The subject is accepted only from the verified Auth result produced inside the server authority flow, never directly from request JSON.

### 4.2 MembershipRepository

Responsibilities:
- Resolve active organization membership for exact (organizationId, userId).
- Resolve active project membership for exact (projectId, organizationId, userId).
- Resolve active tenant membership for exact (tenantId, userId) only for Business Domain operations.
- Return membership IDs and monotonic versions for revalidation.
- Reject suspended, revoked, expired, mismatched, or cross-organization membership.

Contract shape:

```ts
interface MembershipRepository {
  findActiveOrganizationMembership(input: {
    organizationId: string;
    userId: string;
  }): Promise<OrganizationMembershipEvidence | null>;

  findActiveProjectMembership(input: {
    projectId: string;
    organizationId: string;
    userId: string;
    organizationMembershipId: string;
  }): Promise<ProjectMembershipEvidence | null>;

  findActiveTenantMembership(input: {
    tenantId: string;
    userId: string;
  }): Promise<TenantMembershipEvidence | null>;
}
```

These methods return evidence, not an authorization decision. The repository must enforce exact predicates and must not use default organizations, wildcard tenants, or in-memory filtering of global result sets.

### 4.3 RolePermissionRepository

Responsibilities:
- Resolve currently effective role assignments for the exact membership and scope.
- Resolve exact permission keys granted by active role-permission mappings.
- Include assignment versions and validity intervals.
- Never accept client-supplied role or permission lists.

```ts
interface RolePermissionRepository {
  findEffectiveOrganizationPermissions(input: {
    organizationMembershipId: string;
    at: Date;
  }): Promise<VersionedPermissionEvidence>;

  findEffectiveProjectPermissions(input: {
    projectMembershipId: string;
    at: Date;
  }): Promise<VersionedPermissionEvidence>;

  findEffectiveTenantPermissions(input: {
    tenantMembershipId: string;
    at: Date;
  }): Promise<VersionedPermissionEvidence>;
}
```

### 4.4 EntitlementRepository

Entitlements are independent from membership and permissions. Only operations that require a licensed product/domain capability query this repository.

```ts
interface EntitlementRepository {
  findEffectiveEntitlement(input: {
    scopeKind: "organization" | "tenant";
    scopeId: string;
    entitlementKey: string;
    at: Date;
  }): Promise<EntitlementEvidence | null>;
}
```

### 4.5 AuthorizationDecisionAuditRepository

Responsibilities:
- Append allow/deny decisions with subject, exact scope, resource, capability, membership/assignment versions, policy version, correlation ID, and bounded reason code.
- Never record tokens, passwords, database URLs, DSNs, private keys, or secret material.
- Denial auditing must not convert an authorization failure into an allow if audit storage is unavailable; policy for audit unavailability is fail closed for privileged mutations.

```ts
interface AuthorizationDecisionAuditRepository {
  appendDecision(
    decision: AuthorizationDecisionRecord
  ): Promise<void>;
}
```

### 4.6 OrganizationRepository and ProjectRepository

These are domain data repositories. They must not independently infer identity or grant permissions.

```ts
interface OrganizationRepository {
  listForAuthorizedUser(input: {
    userId: string;
    limit: number;
    cursor?: string;
  }): Promise<OrganizationSummaryPage>;
}

interface ProjectRepository {
  listForAuthorizedOrganization(input: {
    organizationId: string;
    userId: string;
    limit: number;
    cursor?: string;
  }): Promise<ProjectSummaryPage>;

  updateMetadata(input: {
    organizationId: string;
    projectId: string;
    name?: string;
    description?: string | null;
    expectedVersion: number;
    actorUserId: string;
  }): Promise<ProjectMetadata>;
}
```

The service layer must require a valid ExecutionContext with exact capability before calling the mutation method. The repository still includes organization/project predicates and optimistic version matching. Never expose a generic update-by-ID method for tenant-owned records.

## 5. ExecutionContextFactory contract

The future factory is the only component allowed to issue the branded ExecutionContext.

Required sequence:

1. Call the Zoon Auth verifier and obtain a verified Auth subject.
2. Resolve the canonical identity in the independent Zoon database.
3. Resolve active organization membership.
4. Resolve project membership if project scope is required.
5. Resolve exact role/permission assignments and their versions.
6. Resolve entitlement only if the requested capability requires it.
7. Check resource ownership and audience.
8. Evaluate policy using exact capability and resource type.
9. Append the authorization decision.
10. Issue a short-lived, audience-bound context.
11. Revalidate membership/assignment versions before sensitive side effects.

Failure of any required repository or policy check must deny. The factory must not fall back to `DEFAULT_ORG`, `default_tenant`, `user_metadata`, legacy `dev_projects`, caller-supplied roles, or a service-role assumption.

The factory remains **unimplemented** until B1/B2 create the independent Zoon Auth and canonical identity schema.

## 6. API contracts for the first slice

All endpoints are server routes. They require a verified Zoon Auth session and a server-issued ExecutionContext. Request selectors are untrusted hints.

### GET /api/zoon/organizations

Purpose: list only organizations for which the verified user has active membership.

Response DTO:
- organization id
- slug
- display name
- membership display status (active only)
- effective high-level role label if approved for display
- cursor/page metadata

Do not return raw membership rows, internal permission catalogue, operator records, or service metadata.

### GET /api/zoon/organizations/:organizationId/projects

Purpose: list projects within one organization only after active organization membership and `organization.projects.read` permission.

Response DTO:
- project id
- organization id
- slug
- name
- status suitable for member display
- metadata version
- cursor/page metadata

A guessed organization ID must return a non-enumerating not-found/forbidden response according to the API disclosure policy.

### PATCH /api/zoon/organizations/:organizationId/projects/:projectId

Purpose: update only safe metadata fields (initially `name` and `description`).

Required checks:
- verified Zoon Auth subject;
- active organization membership;
- active project membership;
- exact `project.metadata.update` permission;
- project belongs to the selected organization;
- expected metadata version matches current version;
- append audit event in the same transaction or through a durable outbox.

Request body must reject unknown fields and must not accept organization owner, project owner, status, role, membership, entitlement, plan, billing, secrets, or policy fields. Use strict schema validation.

Responses:
- 200 with a minimal metadata DTO;
- 400 invalid/unknown fields;
- 401 unauthenticated;
- 403 denied;
- 404 non-enumerating resource mismatch where policy requires;
- 409 stale metadata version;
- 503 canonical authority or repository unavailable.

No endpoint should return a successful mock response or silently persist to localStorage as if the server accepted the mutation.

## 7. Transaction and concurrency requirements

For project metadata mutation:
- verify context and version before entering the transaction;
- inside the transaction, update with exact `id + organization_id + expected_version` predicates;
- increment metadata version atomically;
- write audit/outbox record atomically;
- if affected row count is zero, return a stale/not-found result without retrying with weaker predicates;
- do not hold a database transaction open during external calls or model execution.

Prisma can implement ordinary repository transactions. Use reviewed parameterized SQL for database-specific locking or operations where the ORM cannot express the required atomic semantics.

## 8. Integration acceptance tests

Run only against a newly created independent Zoon test project or isolated local Supabase stack; never against Remony.

Minimum fixture:
- Organization A and Organization B.
- User A member of Organization A only.
- User B member of Organization B only.
- Project A1 and A2 inside Organization A.
- Project B1 inside Organization B.
- At least one revoked and one suspended membership.
- Roles with read-only and metadata-update permissions.

Required tests:
1. User A lists Organization A; cannot enumerate Organization B.
2. User A cannot list projects from Organization B.
3. User A cannot read or update Project B1 by guessing its UUID.
4. User A with read-only role cannot PATCH project metadata.
5. User A with update permission can update A1 metadata.
6. Stale expected version returns 409 and does not overwrite newer data.
7. Project/organization mismatch is rejected.
8. Revoked/suspended membership denies even if a previous context was issued.
9. Expired context and wrong audience deny.
10. Repository outage denies mutation; no local or mock fallback.
11. Audit event matches the actor, resource, capability, decision, and version used.
12. No browser/desktop bundle imports Prisma or privileged database clients.

## 9. Prisma placement

Prisma is a candidate implementation for:
- identity and membership repository reads;
- organization/project CRUD;
- role/permission and entitlement relational queries;
- atomic metadata update + audit/outbox transaction.

Prisma is not:
- the Auth verifier;
- the authorization engine;
- proof of tenant scope;
- a replacement for SQL grants/RLS;
- a replacement for Supabase Storage or Realtime;
- a reason to expose a database URL to Desktop.

Supabase SQL migrations remain the sole schema history. The Prisma schema must mirror the SQL-managed independent Zoon schema.

## 10. Gate status and non-actions

This report does not close B0 or authorize B1.

- No runtime factory or repository implementation added.
- No API routes created or re-enabled.
- No Prisma dependency, lockfile, or `schema.prisma` added.
- No SQL or migration executed.
- No Supabase project or database created or changed.
- No Remony/Neon connection or secret changed.
- No tests, typecheck, lint, build, or CI workflow run.
- No merge or deployment.

## 11. Next step

A15-I45 should convert this contract into a repository implementation plan with exact file ownership, dependency graph, API error contract, and a test harness strategy. It must also close the known legacy authority gap before any endpoint is enabled. The first implementation should wait until B1/B2 provide independent Auth and canonical tables.
