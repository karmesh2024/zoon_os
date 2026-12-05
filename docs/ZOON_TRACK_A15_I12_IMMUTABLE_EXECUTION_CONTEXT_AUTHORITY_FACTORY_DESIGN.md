# Zoon Track A15-I12 — Immutable ExecutionContext and Authority Factory Design

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Design baseline HEAD: `526d3b9b0923b858a5c82d2ab4a751f62425c64d`

## Decision

Introduce one server-created immutable `ExecutionContext` as the only authority object accepted by Zoon execution, registry, binding, state, tool, connector, and HITL services.

A plain `TenantContext`, `UserAuthorizationContext`, `userId`, `tenantId`, request header, serialized state field, or client-supplied role is descriptive input only. None is proof of identity or authorization.

This is a design contract. No runtime code or SQL is changed in this commit because canonical membership tables and their RLS are not yet implemented and verified.

## 1. Trust chain

```text
HTTP Request
  -> Zoon Supabase Auth getUser(access token)
  -> VerifiedPrincipal (subject from verified Auth response)
  -> Canonical Membership Resolver (server-side DB lookup)
  -> Organization / Project / Tenant / Domain Scope
  -> Entitlement + Policy Evaluation
  -> Immutable ExecutionContext
  -> Execution / Agent Registry / Binding / Tools / HITL / State
```

Only the first-party server authority factory may construct an execution context. It must not be constructible from JSON, headers, cookies, query parameters, or a caller-provided object.

## 2. Proposed contract

The conceptual type contains:
- `contextId`: server-generated opaque identifier;
- `principal.userId`: verified Zoon Auth subject;
- `principal.authProjectRef`: configured Zoon Auth project identity;
- `scope.organizationId`, `scope.projectId`, `scope.tenantId`, optional `scope.companyId`, optional `scope.domainId`;
- `membership.membershipId`, `membership.status`, `membership.roleIds`, `membership.version`;
- `authorization.permissions` and evaluated capability/action grants;
- `entitlements`: server-evaluated product/license/runtime grants;
- `policy.policyVersion` and `policy.evaluatedAt`;
- `request.requestId`, `request.issuedAt`, `request.expiresAt`.

The public TypeScript interface is readonly and uses opaque branding backed by a module-private symbol or equivalent unforgeable server-only factory boundary. The brand is not serialized or accepted from clients. Any worker/job handoff uses a short-lived signed or server-stored context reference with audience, expiry, scope, and replay controls; it does not trust a client-reconstructed context.

## 3. Authority factory

Proposed server-only API:
`createExecutionContext(request, requestedScope, requestedCapability): Promise<ExecutionContext>`

The factory must:
1. Validate the Zoon Auth access token using the Zoon Auth project and obtain the subject through `auth.getUser(token)`.
2. Reject malformed/invalid Authorization headers without cookie fallback.
3. Resolve active organization membership from canonical Zoon tables.
4. Resolve project membership and its relationship to the selected organization.
5. Resolve tenant/company/domain scope from server-side records; request values are selectors only and must be verified against membership.
6. Resolve current roles and permissions from server-owned membership/role tables, not user-editable metadata or client claims.
7. Resolve product entitlement and capability authorization independently of login.
8. Reject suspended/revoked memberships, archived projects, mismatched organization/project/tenant relationships, and missing scope.
9. Return an immutable context with bounded lifetime and a policy version.
10. Emit a durable authorization decision record with actor, scope, requested action/capability, decision, policy version, and correlation ID. Never log bearer tokens or secrets.

## 4. Canonical data dependencies

The independent Zoon database must own canonical tables and constraints for at least:
- organizations;
- organization memberships;
- projects;
- project memberships;
- tenants / tenant-to-organization relationship;
- company/domain ownership if those concepts remain in the product model;
- role definitions and membership-role assignments;
- permission grants / policy assignments;
- entitlement and license assignments;
- authorization decision audit.

Required constraints include immutable membership ownership references, unique membership identities, valid organization/project/tenant relationships, explicit status lifecycle, and indexes for principal + scope lookup.

RLS must be based on server-trusted authorization state. Do not authorize from `user_metadata`. Service-role use is server-only and must still follow the authority factory; service role is not itself proof that a user may act.

## 5. Required API/service signatures

Replace caller-shaped authority parameters with context-first signatures:
- `resolveEligibleAgents(ctx, query)`
- `bindAgentToCapability(ctx, query, idempotencyKey)`
- `executeBinding(ctx, binding, request)`
- `loadState(ctx, sessionId)`
- `saveState(ctx, state)`
- `finalizeSession(ctx, state, summary)`
- tool/connector invocation and HITL approval must receive the same context or a narrowly scoped delegated context.

Services must assert that every target record's owner scope equals the context scope. They must not trust `state.userId`, `state.teamId`, `binding.tenant_id`, `tenantContext.tenant_id`, or snapshot role fields as authority. Those fields may be checked for consistency, never used to establish authority.

## 6. Agent Registry requirements

- Remove generic Supabase client fallback; use the Zoon-only repository.
- Do not query all active agents and filter in application memory.
- Query only agents assigned to the verified tenant/project or explicitly classified as platform/system agents under a separate platform authorization rule.
- Remove `default_tenant` and `*` as tenant grants.
- Missing or invalid assignment data must fail closed.
- A database error must be distinguishable from a valid empty candidate list.
- Revalidation must use current verified membership and actual company/project/role; no synthetic placeholders such as `current_company` or hardcoded `EMPLOYEE`.

## 7. Lifecycle and revocation

ExecutionContext is short-lived. Before sensitive execution and at configured checkpoints:
- re-check membership status and authorization version;
- re-check entitlement and capability grant;
- re-check binding tenant/project ownership and agent assignment;
- fail closed on unavailable authority source (no stale success fallback).

Long-running workers must use an explicit delegated execution grant with a bounded audience, action set, resource scope, expiry, and revocation mechanism. They must not reuse a browser access token as a general-purpose worker credential.

## 8. Migration and rollout order

1. B1 approval: create the independent Zoon Supabase project.
2. Create canonical identity, membership, role, entitlement, and audit schema there only.
3. Implement and test the authority factory against real Zoon Auth JWTs and two separate test tenants.
4. Implement immutable ExecutionContext and negative construction tests.
5. Migrate registry, binding, StateManager, tool, connector, HITL, and execution ingress signatures.
6. Add RLS and cross-tenant/project integration tests.
7. Restore API routes one at a time only after all downstream boundaries enforce the context.
8. Keep old Remony schema and credentials isolated; no cross-database foreign keys or shared auth.

## 9. Mandatory acceptance tests

- A client cannot construct or deserialize a valid ExecutionContext.
- Invalid/expired Zoon JWT is rejected.
- Remony JWT/cookie is rejected by Zoon Auth.
- Authenticated user without membership is denied.
- User from Organization A cannot select Project B or Tenant B.
- User with revoked/suspended membership is denied immediately or within the documented bounded revocation window.
- Client-provided role, tenant, company, project, user ID, and permission arrays cannot elevate authority.
- Entitlement absence denies capability execution even when login succeeds.
- Agent assignment and binding scope must exactly match context scope.
- State load/save/finalize cannot read, overwrite, or finalize another user's session.
- Authority database outage fails closed and is not treated as empty permission or successful authorization.
- Every decision is durably audited without recording secrets.

## 10. Current blockers

- Canonical organization/project/tenant membership schema is not implemented.
- Live RLS behavior is unverified.
- Current `resolveTrustedActorScope` still uses legacy `dev_projects`, `DEFAULT_ORG`, and caller-selected scope values.
- `TenantContext` is currently forgeable plain data.
- Current runtime APIs remain fail-closed; keep them that way.
- Tests/build and real two-tenant integration tests have not been run.

## Explicit non-actions

This design does not authorize creating the B1 project, applying migrations, rotating credentials, modifying production, or enabling runtime endpoints. Those remain separate steps requiring the user's explicit approval where applicable.
