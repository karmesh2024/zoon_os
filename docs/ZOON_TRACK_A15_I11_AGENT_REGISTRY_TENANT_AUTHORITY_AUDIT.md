# Zoon Track A15-I11 — Agent Registry Tenant Authority Audit

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Audited HEAD before report: `e09b583e83694cb603276c9cf67e8f1a79b072d8`

## Scope

Read-only review of:
- `src/core/phase2/supabase-agent-registry.ts`
- `src/core/phase2/agent-registry-contracts.ts`
- `src/core/phase2/tenant-contracts.ts`
- `src/core/phase2/tenant-guard.ts`
- `src/core/phase2/agent-runtime-revalidation.ts`
- `src/core/phase2/agent-handle-resolver.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/supabase-binding-store.ts`
- `src/tests/phase3/c21-db-agent-registry.test.ts`

No runtime code, SQL, database, secrets, or environment files were modified.

## Confirmed findings

### I11-01 — Registry uses generic Supabase client fallback

`SupabaseAgentRegistry` imports `supabase` and `supabaseAdmin` from the generic `src/lib/supabase` module and selects `customClient || supabaseAdmin || supabase`.

This bypasses the Zoon-only database client boundary and can fall back to a non-admin client whose identity/RLS behavior is not established here. The injected client is useful for tests, but production construction currently has no explicit Zoon-only requirement.

### I11-02 — Global active-agent scan

The registry selects all columns from `zoon_agents` and filters only by `is_active = true`. Tenant filtering occurs later in application memory.

No tenant/project predicate is applied to the database query. This is an unnecessarily broad privileged read and means correctness depends entirely on the in-memory scope filter.

### I11-03 — Tenant wildcard/default bypass

The registry assigns `['default_tenant']` when a row has no allowed tenant scopes. It then accepts a candidate if scopes include the requested tenant, `*`, or `default_tenant`.

Consequently, an unscoped agent is treated as eligible for every tenant, and explicit wildcard scope also crosses tenant boundaries. This is not acceptable for a strict tenant isolation boundary.

The existing DB-backed test fixture explicitly includes `default_tenant` in the accounting agent scopes, thereby normalizing the unsafe behavior rather than testing its rejection.

### I11-04 — TenantContext is a data shape, not proof of authority

`TenantContext` contains plain strings for tenant, company, actor, and role. `withTenantGuard` checks only that tenant_id and company_id are non-empty. It does not prove that the actor is authenticated, belongs to the tenant, or is authorized for the requested project/domain.

Likewise, `EligibleAgentQuery` accepts this structure directly. A tenant string in the query is not itself a verified execution principal.

### I11-05 — Revalidation fabricates company and role

`revalidateBindingBeforeExecution` creates a TenantContext using:
- `tenant_id` from `currentLiveSecurityContext.tenantId`
- `company_id: 'current_company'`
- `actor_role: 'EMPLOYEE'`

Those latter values are placeholders, not verified company membership or current role data. Revalidation also accepts `UserAuthorizationContext` as an ordinary object and does not independently establish its provenance.

### I11-06 — Related runtime components retain generic client fallback

Both `agent-handle-resolver.ts` and `agent-runtime-adapter.ts` import generic `supabase` / `supabaseAdmin` and use fallback construction. The runtime adapter also accepts an arbitrary injected client and keeps execution records in a process-local Map. These are adjacent trust-boundary gaps; they should be handled under the immutable ExecutionContext and durable audit workstream rather than patched in isolation.

### I11-07 — Registry schema evidence is incomplete

The reviewed repository SQL files do not establish the canonical live schema, tenant ownership columns, RLS policies, or trusted assignment relations for `zoon_agents`. No remote database schema was queried. Do not assume a `tenant_id` column exists or add a filter against an unverified schema.

## Security decision

Do not restore or enable agent execution based on this registry yet.

A safe implementation requires a server-created immutable execution context with verified:
1. Zoon Auth principal;
2. active organization/tenant membership;
3. company/project membership and requested scope;
4. current roles and permissions;
5. capability entitlement and policy decision.

The registry must accept only that trusted context, query a verified Zoon-only persistence boundary, and enforce exact tenant/project assignment. Missing scope, missing membership, wildcard scope, and default tenant scope must fail closed. Agent catalog entries that are intentionally platform-wide should use an explicit platform/system classification with separate authorization, not a tenant wildcard.

Before changing the query shape, inspect the actual independent Zoon schema design and create a migration contract for `zoon_agents`, tenant/project assignments, and RLS. Do not apply any schema change to Remony.

## Required tests

- No tenant scope on an agent => excluded.
- `*` and `default_tenant` => rejected as invalid policy data, not treated as cross-tenant grants.
- Exact tenant scope => eligible only for that tenant.
- Cross-company/project mismatch => denied.
- Missing or forged actor provenance => denied before registry access.
- Generic Supabase client fallback => impossible in production construction.
- Database query error => fail closed with a typed error, not an empty candidate list that masks infrastructure failure.
- Revalidation must use verified current company, project, role, and membership; no synthetic placeholders.
- Cross-tenant and cross-project tests must run against actual RLS in the independent Zoon project after B1 approval.

## Next step

Design the canonical immutable ExecutionContext and authority factory before changing the registry or runtime adapter. Then implement the Zoon-only repository boundary and exact scope filtering, with tests. Keep API execution routes fail-closed until the complete path is verified.

## Verification status

- Source review: completed for listed files.
- Runtime edits: none.
- Tests/typecheck/build: not run.
- SQL or live DB: not touched.
- Production or credentials: not touched.
