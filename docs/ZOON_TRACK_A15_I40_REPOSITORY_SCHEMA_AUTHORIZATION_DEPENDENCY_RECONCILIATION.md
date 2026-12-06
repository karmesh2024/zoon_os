# ZOON Track A15-I40 — Repository Schema and Authorization Dependency Reconciliation

**Status:** Repository reconciliation and B0 evidence-gap report  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline HEAD:** `64c4c75871f752bec489a00d62720de6a95cdfcd`  
**Scope:** Reconcile physical identity design I39 against tracked database consumers, repositories, persistence adapters, and authorization contracts. This is a source-tree audit, not proof of live database state.

## 1. Executive decision

The I39 identity schema is a necessary foundation, but it is not a complete application database schema. The repository contains additional domain tables and persistence contracts that must be reconciled before the first end-to-end vertical slice can be enabled.

**Decision:** implement identity and authorization first, then enable one narrowly scoped vertical slice (organization/project membership and a minimal Developer Platform read/write flow) against the independent Zoon database. Do not attempt a bulk migration of every legacy `zoon_*` table. Do not treat existing SQL files, TypeScript interfaces, Maps, or repository class names as proof that matching production tables exist.

I40 makes no runtime code changes. The high-risk legacy write paths remain fail-closed as documented in earlier containment reports.

## 2. Evidence method and limitations

- Inspected the tracked Git tree at the I40 baseline (1,221 paths; recursive tree response was not truncated).
- Inspected selected high-impact source files: StateManager, binding store, agent registry, semantic memory repository, Mother Core repository service, memory manager, SMITH memory, Zoon Supabase admin/config, saved database DSN resolver, Business Domain repository, and ExecutionContext contract.
- Reviewed the prior I22 identity/RLS package and I39 physical identity decision package.
- This is a targeted dependency reconciliation, not a complete AST-based census of every query, RPC, server action, worker, desktop IPC call, or SQL object.
- No live database connection was made. The repository's current linked Supabase project was not queried. No conclusion is made about whether a named table exists remotely.
- File-level source inspection does not establish runtime reachability or test status.

## 3. Identity foundation dependencies

| Capability | Existing source evidence | Required canonical dependency | Status |
|---|---|---|---|
| Zoon Auth subject | `get-current-user.ts` and Zoon-specific Supabase configuration | Independent Zoon Auth issuer and verified JWT subject | Partial; membership not established by login alone |
| Organization membership | `resolveTrustedActorScope` still uses legacy `DEFAULT_ORG` / `dev_projects` paths | `zoon_organizations`, `zoon_organization_memberships` | Not canonical |
| Project membership | legacy developer project lookup and request selectors | `zoon_projects`, `zoon_project_memberships` | Not canonical |
| Tenant membership | plain TenantContext and legacy tenant identifiers | `zoon_tenants`, `zoon_tenant_memberships` | Not canonical |
| Roles and permissions | plain role/permission objects in runtime context | roles, permissions, role-permission links, scoped assignment tables | Design only |
| Entitlements | token/runtime structures and caller-supplied snapshots in legacy paths | entitlement catalogue and scoped assignments | Design only |
| Platform operators | Mother Core role templates; no canonical operator authority proven | operator assignments, grants, elevation, approval, append-only audit | Design only |
| Execution context | branded type contract I38 only | server-only authority factory + repository-backed revalidation | Contract only; no issuer |

A verified Auth subject is not proof of organization, project, tenant membership, permission, entitlement, or resource ownership.

## 4. Persistence consumer reconciliation

### 4.1 Session state

**Source:** `src/core/execution/state-manager.ts`

- Writes target `zoon_states` and `zoon_sessions`.
- State payload includes caller-owned `userId`, `teamId`, and `sessionId`.
- `saveState`, `finalizeSession`, and `updateAndSave` are guarded by explicit authority errors in the current branch.
- `loadState(sessionId)` and `getLatestSession(userId)` remain legacy reads keyed by raw identifiers and do not prove owner/scope.
- The source constructs a generic Supabase client directly from Zoon environment variables and service-role key, rather than using the approved Zoon admin factory.

**Required:** canonical session table design, opaque session ownership, tenant/project scope, owner predicates, server-only repository, and task/context revalidation. Keep writes disabled. Do not enable raw-ID reads for untrusted callers.

### 4.2 Agent registry and bindings

**Sources:** `src/core/phase2/supabase-agent-registry.ts`, `src/core/phase2/supabase-binding-store.ts`

- Registry reads `zoon_agents` using the legacy generic Supabase barrel, loads active rows globally, and performs tenant/capability filtering in application memory.
- Binding store uses Zoon admin client and persists `zoon_agent_bindings`; its public methods accept plain tenant IDs and plain query/context objects.
- Binding store's database writes are durable and no longer fall back to Map as persistence authority, but a caller-supplied tenant ID is not proof of tenant authority.
- Binding lifecycle updates use compare-and-set predicates, but the broader method contract still lacks an unforgeable ExecutionContext and policy revalidation.
- Binding IDs are generated with timestamp plus Math.random; this is an identifier-quality concern, not a substitute for authorization.

**Required:** canonical tenant-scoped agent repository, explicit project/tenant ownership columns and FKs, immutable context parameter, server-side capability check, and revalidation before binding mutations. Registry reads must filter in SQL by authorized scope, not load all tenants.

### 4.3 Semantic memory, personal memory, and SMITH

**Sources:** `semantic-memory-repository.ts`, `memory-manager.ts`, `SupabaseMemory.ts`, `memory-service.ts`, and prior I29–I33 reports.

- Semantic memory repository has process-local Map behavior and forgeable tenant context.
- MemoryManager retains legacy Prisma/database aliases and raw user/memory identifiers in some call contracts.
- SMITH memory uses privileged database access and legacy global table/RPC operations; previous I37 containment blocks mutation entry points.
- Several read methods return empty results on errors, which can conceal missing schema or denied access as ordinary empty state.
- Existing memory contracts do not consistently carry organization, tenant, project, resource owner, and immutable authorization evidence.

**Required:** separate short-lived session state, user memory, tenant knowledge, and shared agent knowledge into distinct ownership models. Each repository method must accept server-issued authority context, include exact scope predicates, and fail distinctly on authorization/database errors. Never infer authorization from vector metadata or caller-supplied user IDs.

### 4.4 Business Domain

**Source:** `src/services/supabase-business-domain-repository.ts`

- Despite its name and comments, the inspected class uses process-global static memory storage; it is not a durable Supabase repository.
- Tenant selection defaults to a hardcoded sample company identifier and can be changed by ordinary method call.
- Its filtering/validation simulates tenant isolation in memory and is not database RLS.
- The Customer Connection Studio flow was already contained in I27 and remains unavailable pending tenant-authorized APIs and isolated secret storage.

**Required:** define canonical tenant-owned domain records and relationships (domain, business objects, concepts, policies, processes, automations, approvals, results, acceptances) only after the identity vertical slice is operating. Remove hardcoded sample tenant defaults. Use DB constraints and tenant-scoped repository operations; do not call the current class production persistence.

### 4.5 Mother Core and platform state

**Source:** `src/core/mother-core/sovereign-repository-service.ts` and related Mother Core services.

- Mother Core persistence must be separated from organization-owner permissions.
- Operator role templates and client-side/demo storage found in prior A10–A14 reviews are not a production authority source.
- Platform operator actions require separate assignments, explicit elevation, dual control for critical operations, and append-only audit.

**Required:** first enable read-only platform operator bootstrap/status after an independently controlled bootstrap process; defer sensitive operator mutations until elevation, approval, and audit are implemented.

### 4.6 Database connections and secrets

**Sources:** `src/lib/database/resolve-server-dsn.ts`, connection APIs, and I2/I27 reports.

- Saved connection metadata and encrypted secret references are distinct from customer-owned connection authority.
- Platform database administration APIs must not be reused as tenant-owned Customer Connection APIs.
- System profiles must resolve only from explicitly named server environment variables or encrypted secret references.
- The resolver may return null when legacy metadata is absent; callers must not interpret that as a successful connection.
- Previously exposed Supabase/Neon credentials still require owner-side rotation/revocation and provider audit confirmation; source cleanup alone does not purge Git history.

**Required:** keep system administration connections and customer connector secrets in distinct tables, ownership domains, encryption keys, and APIs. No plaintext DSN in browser state, logs, SQL seed, or API responses.

## 5. Existing table/schema names requiring explicit reconciliation

The following names are referenced by source or existing SQL and are not proven to exist in the future independent Zoon project:

| Name | Consumer / evidence | Reconciliation action |
|---|---|---|
| `zoon_states`, `zoon_sessions` | StateManager | Design session schema with owner/scope/version before restoring writes |
| `zoon_agents` | Agent Registry | Define organization/project ownership and tenant visibility |
| `zoon_agent_bindings` | Binding store | Define canonical FK/scope and immutable authority lifecycle |
| `zoon_database_connections`, `zoon_connection_secrets` | Admin DB connection resolver | Platform-admin-only tables; never reuse for customer connectors |
| `zoon_customer_connections`, `zoon_customer_connection_secrets`, grants/audit | I28 contract | Customer tenant-owned connector schema; not yet implemented |
| SMITH tables/RPCs (episodes, tool versions, dense matching) | SupabaseMemory | Inventory exact SQL contracts and tenant scope before any migration |
| Knowledge Vault / KG tables and RPCs | Knowledge Vault and KG services | Keep disabled until ownership, storage paths, and RLS contracts are proven |
| Business Domain entity tables | Business Domain services | No canonical durable Supabase adapter proven; design after identity |
| Queue/task/workload tables | I34 contract | Required before restoring workers or background execution |

The above is a dependency list, not a claim that these tables are absent or present in any remote database.

## 6. Recommended first vertical slice

Do not begin with Agent Runtime, memory, customer connectors, or queue workers. Recommended sequence:

1. Independent Zoon project created and verified (B1 approval).
2. Apply identity/authorization schema and grants/RLS package to that project only.
3. Bootstrap one platform operator through a separately reviewed out-of-band procedure.
4. Implement server-only repositories for user profile, organization, organization membership, project, and project membership.
5. Implement server-only ExecutionContext factory: Zoon JWT verification → active organization membership → optional project membership → exact permission → resource ownership → capability/policy → short-lived audience-bound context.
6. Add API route for organization/project listing and a single low-risk project metadata mutation.
7. Add two-organization/two-project integration tests against the actual independent Zoon Auth issuer and database.
8. Only after that, migrate agent catalogue reads and then bindings.

This slice demonstrates real identity, membership, authorization, persistence, and tenant isolation without prematurely enabling workflow execution or external side effects.

## 7. B0 closure evidence checklist

B0 is not closed by documentation alone. Required evidence:

- [ ] Current Track A branch HEAD and protected branch comparison verified.
- [ ] Repository-wide boundary guard executed in a real Node environment; output archived.
- [ ] Unit tests for Zoon config, Zoon admin, auth parsing, ExecutionContext contract, and boundary guard executed.
- [ ] TypeScript check and production build executed; baseline failures separated from introduced failures.
- [ ] Full route/worker/server-action/desktop IPC privileged-write census completed or explicitly bounded with evidence.
- [ ] Credential owner confirms rotation/revocation for exposed Supabase and Neon credentials; provider audit logs reviewed. No secrets pasted into chat.
- [ ] No Remony project/schema/table/credential dependency remains in the canonical Zoon runtime import graph.
- [ ] I39 physical schema and grants reviewed and approved.
- [ ] First vertical-slice acceptance tests defined.
- [ ] Explicit B1 approval requested with project name, Supabase organization, available region, plan/cost, backups, and access controls.

B0 may be closed once these critical security and readiness evidence items are satisfied; desktop feature completion and all product domains are not prerequisites.

## 8. Implementation order after B1

| Phase | Scope | Gate |
|---|---|---|
| B1 | Create independent Zoon Supabase project and verify project ref/region/settings | Explicit user approval |
| B2.1 | Identity roots, memberships, roles, permissions, entitlements, RLS/grants | Reviewed migration + tests |
| B2.2 | Operator bootstrap/elevation/audit | Out-of-band bootstrap + dual control |
| B2.3 | ExecutionContext factory and repositories | JWT + two-tenant integration tests |
| B2.4 | First Developer Platform vertical slice | API/UI acceptance |
| B3 | Agent catalogue/bindings, then sessions/memory, then customer connectors, then workers | Separate scope-specific gates |

## 9. Explicit non-actions

- No runtime source code changed in I40.
- No SQL migration or executable DDL created.
- No Supabase project created or modified.
- No connection to Remony or Neon was made.
- No environment variable, secret, key, Auth user, Storage bucket, or production resource was changed.
- No tests, typecheck, lint, build, or GitHub Actions workflow was run.
- No merge or deployment occurred.

## 10. Next step

A15-I41 should convert the first vertical-slice design into concrete repository interfaces and route contracts, with no DB dependency yet: identity repository, membership repository, authorization policy interface, server-only ExecutionContext factory contract, and two-tenant acceptance test plan. Do not implement a factory that can issue authority until B2 identity tables and verified Zoon Auth are available.
