# ZOON Track A15-I38 — Canonical ExecutionContext Contract Freeze and Runtime Factory Gate

**Status:** Type contract added; runtime authority factory deliberately not enabled  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline HEAD:** `b9ae329aa3e57dc193a13f437e4dc76c503ccbd9`  
**Scope:** Reconcile the current authentication, trusted actor, canonical identity schema, and immutable execution-context design before implementing production authorization.

## 1. Executive decision

I38 freezes a type-level contract for the future canonical `ExecutionContext`, plus a compile-time negative construction test. It does **not** issue runtime contexts or authorize execution.

The production factory remains blocked because the current repository does not contain an implemented canonical organization/project/tenant membership repository or a verified independent Zoon schema/RLS deployment. Creating an apparently immutable object from today's transitional `TrustedActorScope` would preserve the existing `DEFAULT_ORG`, legacy `dev_projects`, and caller-selected scope weaknesses behind a new wrapper.

This is an intentional fail-closed design decision, not an incomplete authorization success.

## 2. Verified current-state findings

### 2.1 Authentication

`getCurrentUserId(request)` verifies the access token against the configured Zoon Supabase Auth project and returns the verified Auth subject. It is an authentication primitive only. It does not establish:
- organization/project/tenant membership;
- membership status or version;
- role and permission grants;
- product entitlement or capability;
- resource ownership or execution audience.

### 2.2 Transitional actor resolver

`resolveTrustedActorScope` remains unsuitable as a canonical production authority source because it:
- accepts organization/project selectors from options, headers, and query parameters;
- retains `DEFAULT_ORG`;
- resolves developer membership through legacy `dev_projects` / `developer_id`;
- tolerates optional membership query failures;
- does not prove canonical organization → project → tenant relationships.

An active admin row is also not a substitute for a separately governed Mother Core platform-operator grant.

### 2.3 Infrastructure admin client

`getSupabaseAdmin()` correctly pairs the Zoon URL with the Zoon-specific service-role key and rejects generic service-role fallback. However, service-role possession is infrastructure privilege, not end-user authorization. Every privileged repository operation still needs exact scope predicates and a verified authority context.

### 2.4 Existing context types

Legacy `TenantContext`, `UserAuthorizationContext`, `TrustedActorScope`, and similar plain objects are caller-constructible and must not be accepted as security credentials. They may be used as descriptive domain inputs only.

## 3. I38 source changes

### Added: `src/core/security/execution-context-contract.ts`

Defines:
- a private unique-symbol TypeScript brand for `ExecutionContext`;
- verified human principal and configured Auth project reference;
- explicit organization/project/tenant scope;
- organization/project/tenant membership identifiers and monotonic versions;
- server-resolved role and permission keys;
- entitlement assignment identifiers and versions;
- exact capability, policy version, audience, correlation ID, and bounded issue/expiry timestamps;
- untrusted request selectors, clearly separated from the trusted context;
- stable fail-closed authority error codes.

The module explicitly documents that the brand is a **compile-time constraint only**, not a runtime authenticity check. It does not export a constructor, minting function, or runtime validator.

### Added: `src/core/security/execution-context-contract.test.ts`

Contains a TypeScript negative assertion using `@ts-expect-error`: a caller cannot structurally assign a client-shaped object to `ExecutionContext` without bypassing the type system. It also checks the stable authority error code at runtime.

**The test has been authored but not executed.** The compile-time assertion has not yet been confirmed by running the project's TypeScript/Jest toolchain.

## 4. Canonical factory — required future implementation

The production API remains a design target:

`createExecutionContext(request, selectors, capability, resource, audience)`

Its implementation must be a server-only composition that performs, in order:

1. Verify Zoon Auth token and obtain subject from `auth.getUser`.
2. Resolve exactly one active canonical organization membership.
3. Resolve the selected project and prove its organization relationship.
4. Resolve tenant ownership and tenant membership only when the operation requires customer scope.
5. Resolve active role assignments and permission grants from server-owned records.
6. Resolve product entitlement independently of login and role.
7. Evaluate exact capability, resource, and audience policy.
8. Record an append-only authorization decision.
9. Issue an opaque, bounded-lifetime context carrying membership and policy versions.
10. Revalidate current membership/entitlement immediately before sensitive side effects.

A missing table, query error, ambiguous membership, stale version, suspended/revoked status, mismatched scope, missing entitlement, or unavailable authority service must deny. No empty-result or cached-success fallback is allowed.

## 5. Why the runtime factory is not wired yet

The I22 schema package defines logical canonical entities, but does not prove that the physical schema exists. In particular:
- role assignment and entitlement physical table names/constraints still need final migration review;
- canonical membership tables and composite ownership constraints do not yet exist in a verified independent Zoon database;
- RLS/grants have not been applied or tested against actual database roles;
- no production canonical repository implementation is present;
- the current connected Supabase project is Remony and must not be used to bootstrap Zoon identity.

A repository adapter that guessed physical table/column names would create false confidence and be fragile. An in-memory or injected permissive test repository must never be selectable in production.

## 6. Required repository boundaries

The next runtime slice must implement separate server-only repositories:

| Repository | Required responsibility |
|---|---|
| Identity | Accept only verified Auth subject from the Zoon Auth verifier |
| OrganizationMembership | Resolve active membership + status + version |
| ProjectMembership | Prove project belongs to organization and membership belongs to same organization/user |
| TenantMembership | Resolve explicit customer tenant and active membership |
| RolePermission | Resolve scoped role assignments and permission grants |
| Entitlement | Resolve active product/license/capability assignment |
| ResourceOwnership | Prove target record belongs to exact context scope |
| AuthorizationDecision | Append durable allow/deny evidence |
| PlatformOperator | Resolve separate platform operator assignment/elevation, not ordinary admin status |

No repository may accept a plain caller-provided `userId`, `tenantId`, `role`, or permission array as authority. Reads must include exact scope predicates; no global fetch followed by in-memory filtering.

## 7. Acceptance test matrix for the runtime factory

Before any contained execution/write route is restored, tests must prove:

- invalid, expired, malformed, and Remony-issued tokens are denied;
- authenticated user with no active organization membership is denied;
- cross-organization project selection is denied;
- cross-tenant access is denied;
- suspended/revoked membership is denied;
- stale membership and entitlement versions are denied at side-effect time;
- client-provided user, org, project, tenant, role, capability, permission, audience, and expiry claims cannot elevate authority;
- entitlement absence denies execution even if authentication succeeds;
- resource ownership must exactly match context scope;
- authority database outage fails closed and is distinguishable from a valid empty result;
- authorization decisions are auditable without tokens or secret material;
- two organizations and at least two projects are exercised in integration tests.

## 8. B0/B1 status

I38 does not close B0. Remaining gates include:
- final physical schema/RLS/grants review;
- canonical repository and runtime factory implementation against the independent Zoon database;
- containment inventory completion and review;
- exposed Supabase/Neon credential rotation/revocation and provider audit review by the credential owner;
- execution of unit/typecheck/build and two-organization isolation tests.

B1 remains the next infrastructure milestone after the agreed B0 gates. Creating the independent Zoon Supabase project still requires the user's explicit approval with project name, region, plan/cost and isolation settings. No calendar date is invented.

## 9. Explicit non-actions

- No runtime context factory or permissive adapter was added.
- No route or legacy write guard was restored.
- No SQL or migration was created/applied.
- No Supabase project was created or modified.
- Remony and Neon were not accessed or changed.
- No environment variable, key, secret, or credential was changed.
- No tests, typecheck, lint, build, or GitHub Actions workflow was run.
- No merge or deployment was performed.

## 10. Next step

A15-I39 should freeze the physical schema/RLS/grants decision package for B1/B2 and produce the migration review checklist. Once the independent Zoon project is explicitly approved and created, implement the canonical repositories and real authority factory against that schema, then run the two-organization/two-project integration suite before restoring any execution or persistence feature.
