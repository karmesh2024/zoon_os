# ZOON Track A15-I19 — Canonical Identity & ExecutionContext Implementation Gate

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Baseline HEAD: `1e453d38108dee7bd7d15540f72dbe851bc75c4a`
Status: **CONTRACT RECONCILIATION COMPLETE / RUNTIME AUTHORITY BLOCKED ON CANONICAL DATABASE**

## 1. Decision

Do not create a production-capable ExecutionContext factory against the current transitional schema. The repository does not yet prove canonical organization and project memberships, and the current resolver still contains legacy/default scope behavior. A factory backed by those sources would give an immutable wrapper to untrusted authority rather than solve the authority problem.

This slice therefore reconciles the contracts and defines the minimum B0 exit conditions. It does not introduce a fake in-memory membership repository or a factory that can authorize production actions without canonical records.

## 2. Current source findings

### 2.1 Authentication is isolated, but identity is only the first link

`getCurrentUserId(request)` verifies the supplied access token using the Zoon-specific Auth project and returns the verified Auth subject. It does not resolve organization membership, project membership, tenant ownership, roles, entitlements, or capabilities.

This is a valid authentication primitive, not an authorization context.

### 2.2 Trusted actor resolution remains transitional

`resolveTrustedActorScope`:
- accepts requested organization/project identifiers as selectors;
- retains a `DEFAULT_ORG` fallback;
- queries legacy `dev_projects` / `developer_id` membership;
- treats some membership lookup failures as non-membership rather than a canonical authority-source failure;
- does not prove the full organization → project → tenant relationship from canonical Zoon-owned records.

It must not be used as the production authority source for execution, publication, registry writes, or cross-tenant operations.

### 2.3 Existing tenant/authority contracts are descriptive

`TenantContext` and `UserAuthorizationContext` are plain TypeScript objects. A caller can construct them. `checkAuthority(actor_role, action, ctx)` accepts the role as a separate argument and does not establish where the role came from.

These contracts may remain useful for domain/business logic, but they cannot serve as security credentials. Any migration must resolve the role and action grant from server-owned membership/policy records before invoking business rules.

### 2.4 Zoon admin client is isolated but privileged

`getSupabaseAdmin()` uses the Zoon-only service-role environment variable and is server-only. It is an infrastructure credential boundary, not proof that an end user is allowed to access a row. Every privileged repository operation still needs a verified ExecutionContext and explicit scope predicates.

## 3. Canonical identity model to implement in B1/B2

The following logical entities are mandatory. Exact physical names and SQL types will be frozen in the B2 migration review before application:

1. **zoon_organizations** — organization identity, slug, lifecycle status, creator, timestamps.
2. **zoon_organization_memberships** — user ↔ organization, role, status, membership version, invitation/activation/revocation audit.
3. **zoon_projects** — project owned by exactly one organization, lifecycle status, creator.
4. **zoon_project_memberships** — user ↔ project, role, status, membership version and audit.
5. **zoon_tenants** — customer/security boundary, explicitly linked to an owning organization; not interchangeable with developer project.
6. **zoon_tenant_memberships** — user/service principal ↔ tenant, role/status/version, where product access requires direct customer membership.
7. **zoon_roles / zoon_permissions / zoon_role_permissions** — server-owned role and permission definitions; no authorization from user-editable metadata.
8. **zoon_membership_role_assignments** — scoped role assignment with source, status, effective interval and version.
9. **zoon_entitlements / zoon_entitlement_assignments** — product/license/capability grants, independently evaluated from login.
10. **zoon_authorization_decisions** — durable decision evidence, correlation ID, actor, exact scope, action/capability, policy and membership versions, decision and safe reason code.

Required constraints:
- every project references exactly one organization;
- membership uniqueness and status transitions are database-enforced;
- project membership is valid only in the organization that owns the project;
- tenant ownership is explicit and cannot be inferred from a client-provided ID;
- no `DEFAULT_ORG`, `default_tenant`, wildcard membership or user_metadata authorization;
- revoked/suspended memberships deny access;
- audit rows cannot be rewritten by ordinary application actors;
- no cross-database foreign keys or shared identity with Remony.

## 4. ExecutionContext V1 required properties

The eventual context must be server-created, short-lived, immutable and non-serializable as a client authority object. Minimum claims:
- opaque context ID and format version;
- verified Zoon Auth subject and configured Auth project reference;
- organization/project/tenant scope resolved from canonical rows;
- exact membership IDs, status and monotonic versions;
- server-resolved roles, permissions and requested capability;
- entitlement assignment and policy version;
- issued-at, expiry, request/correlation ID and audience;
- provenance for each membership/entitlement lookup.

The public object must not be accepted from JSON, headers, cookies, local storage, browser state, or a worker payload. Worker handoff requires a separate audience-bound, expiring, replay-controlled delegation grant.

## 5. Factory trust chain

The production factory must own the following sequence internally:

1. Verify request token with Zoon Auth `auth.getUser`.
2. Resolve organization membership from canonical repository.
3. Resolve project and prove its organization relationship.
4. Resolve tenant/customer membership where requested operation requires it.
5. Resolve role/permission assignments from server-owned records.
6. Resolve entitlement and capability independently of authentication.
7. Evaluate policy for the exact action, resource and audience.
8. Create opaque context with bounded expiry and membership/policy versions.
9. Persist authorization decision evidence.
10. Revalidate membership/entitlement at the sensitive transaction boundary.

A dependency-injected factory is acceptable for unit tests only when test dependencies are explicit and production wiring cannot select an in-memory or permissive adapter. No test adapter may be imported into production composition.

## 6. B0 exit checklist and B1 trigger

B0 is considered ready for B1 only when these source-level gates are closed:

- [ ] Identity/membership/tenant schema and RLS design reviewed, with no user_metadata authority.
- [ ] Canonical repository contracts defined, including fail-closed behavior for missing tables, query errors and ambiguous memberships.
- [ ] ExecutionContext trust boundary and API signatures agreed; no plain TenantContext accepted as authority.
- [ ] Privileged API and service-role inventory has no uncontained write path that can mutate tenant/customer data.
- [ ] Crypto/artifact certification and publication paths remain fail-closed; key purposes and pinned trust source are defined.
- [ ] Exposed Supabase/Neon credentials have been rotated/revoked by their owner and provider audit review has been completed (never paste secrets into chat).
- [ ] Automated tests/build and two-organization/two-project isolation tests have been executed and results reviewed.

Once these gates close, ask for explicit B1 approval with the exact proposed Supabase project name, region, plan/cost, and isolation settings. Do not create the project or apply SQL before that approval.

## 7. Database creation schedule — operational commitment

Database creation is **not deferred until all product features are complete**.

The planned sequence is:
- **B0 completion:** finish the remaining source/security gates and validate tests. This is the immediate next milestone.
- **B1, immediately after B0 approval:** create the independent Zoon Supabase project. No Remony schema is touched.
- **B2, immediately after B1:** apply reviewed migrations to the new Zoon project only, then verify RLS and cross-organization/project tests.
- **B3:** move the first identity/auth-dependent services to the new database and progressively migrate the remaining platform services.

No calendar date is promised before the outstanding gates are measured and tests are run; giving a date now would be invented. The target is the next milestone after B0, not after desktop completion or all runtime features.

## 8. Explicit non-actions in I19

- No live Supabase project created.
- No SQL/migration applied to Remony or Neon.
- No secrets, environment variables or credentials changed.
- No production API restored.
- No branch merge/deployment.
- No tests/build run in this GitHub-only pass.

## 9. Next implementation slice

A15-I20: complete a route/service write-path inventory against the B0 checklist, identify any remaining privileged mutation path not already fail-closed, and prepare the canonical identity migration package for review. Only after the B0 checklist is genuinely closed should the user be asked to approve B1 project creation.
