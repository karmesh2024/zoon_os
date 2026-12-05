# ZOON Track A15-I23 — Repository-Wide Database Dependency Boundary Audit

Date: 2026-12-05
Repository: `karmesh2024/zoon_os`
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Audit baseline: `3b725262536d219d4c79a81b7f24fe610b46e35c`
Status: **TARGETED REPOSITORY CENSUS COMPLETE / REMEDIATION PRIORITIES DEFINED / B0 OPEN**
Execution class: **Read-only source audit and documentation — no application source changed**

## 1. Executive result

The Git tree at the audit baseline contains 732 tracked files with TypeScript, TSX, JavaScript, MJS, CJS, SQL, or Prisma extensions. A path-based relevance filter identified 186 candidate files whose names or directories relate to Supabase, database access, auth, tenant, execution, memory, routing, connections, Prisma, or desktop. A targeted source review was performed on the high-risk client factories, identity, execution, registry, memory, routing, database API, desktop, and Business Domain persistence paths.

This is a targeted content review, not a claim that every line of all 732 files was exhaustively scanned. The audit records confirmed callsites and high-priority dependency edges, and identifies the remaining automated census needed before B0 closure.

### Main decision

**Do not solve this by globally renaming or deleting the generic Supabase clients.** Some are still legacy compatibility paths. Instead:
1. create explicit Zoon-only repository/service boundaries;
2. migrate Zoon callsites one subsystem at a time;
3. mark generic clients as legacy-only and enforce import boundaries;
4. keep Remony compatibility untouched until its own dependency map is proven;
5. do not enable routes currently contained with 503 until the replacement authority path and tests exist.

## 2. Confirmed database client factories and aliases

| File | Confirmed behavior | Classification | Required action |
|---|---|---|---|
| `src/lib/supabase/base.ts` | Generic URL/anon client; service key resolves from `SUPABASE_SERVICE_ROLE_KEY || ZOON_SUPABASE_SERVICE_ROLE_KEY`. | Legacy shared factory; unsafe for Zoon callsites. | Remove Zoon fallback from generic factory only after callsites are migrated; keep legacy behavior isolated. |
| `src/lib/supabase/admin.ts` | Generic admin helper falls back from Zoon URL/key to generic Supabase URL/key. | Legacy compatibility helper with cross-environment fallback. | No Zoon imports. Replace with explicit Zoon admin helper at each Zoon server callsite. |
| `src/lib/supabase.ts` | Re-exports legacy data modules; exports `supabaseAdmin = supabaseServiceRole || supabase`, `prisma` alias, and `getTenantClient(jwt)` that returns the same generic client without applying JWT. | Critical compatibility barrel and false tenant-client abstraction. | Stop using as a Zoon service locator. Split legacy exports and remove misleading tenant-client semantics in a separately reviewed change. |
| `src/lib/supabaseAdmin.ts` | Direct generic URL and service-role key client. | Legacy privileged client. | Isolate to verified legacy consumers; no Zoon imports. |
| `src/lib/supabase/client.ts` | Browser client uses generic public Supabase URL and anon key. | Legacy/browser client. | Zoon browser auth/client must use Zoon-specific public config and project-specific cookie namespace. |
| `src/lib/supabase/server.ts` | Server SSR client uses generic public Supabase URL and anon key. | Legacy/SSR client. | Do not use for Zoon session resolution. |
| `src/lib/supabase/zoon-config.ts`, `zoon-admin.ts` | Explicit Zoon config/admin path already introduced; admin client is server-only and requires Zoon-specific variables. | Approved Zoon boundary. | Make this the only privileged Supabase client entrypoint for Zoon server repositories. |
| `src/lib/prisma.ts` | Creates a PrismaClient singleton. | Legacy persistence entrypoint; schema/config authority not proven. | Complete callsite census; no new Zoon persistence dependency until schema and ownership are canonical. |

## 3. Confirmed runtime callsites requiring migration

### 3.1 Identity and tenant authority

| File | Evidence / risk | Priority |
|---|---|---|
| `src/domains/developer-platform/trusted-actor-context.ts` | Now imports Zoon admin, but earlier I19 evidence remains: DEFAULT_ORG, caller-selected organization/project, and legacy dev_projects/developer_id membership. | P0 |
| `src/core/phase2/supabase-agent-registry.ts` | Imports generic `supabase` and `supabaseAdmin`; queries active agents broadly; tenant filtering in application memory; supports default_tenant and wildcard. | P0 |
| `src/core/phase2/tenant-guard.ts` | Checks caller-provided descriptive TenantContext fields; does not establish cryptographic/server provenance. | P0 |
| `src/core/phase2/agent-runtime-binding.ts` | Runtime binding contracts carry plain user authorization context and tenant fields; not an opaque factory-issued authority. | P0 |
| `src/core/phase2/supabase-binding-store.ts` | Uses Zoon admin and DB-authoritative reads/writes after I9, but methods still accept plain tenantId; local Map remains cache/in-flight coordination. | P1 |
| `src/core/phase2/semantic-memory-repository.ts` | Uses a process-global Map store and plain TenantContext; not durable or authoritative. | P1 |
| `src/services/supabase-business-domain-repository.ts` | Despite its name, uses static/in-process storage, default tenant ID, and application-side tenant filtering. | P1 |
| `src/domains/bd-connect/customer-connection-service.ts` | Stores customer connections/approvals in browser localStorage and seeds a demo tenant. | P1 |
| `src/core/observability/trace-context.ts` | Tenant ID is descriptive trace context; must never be accepted as authorization. | P2 |

### 3.2 Execution, memory, tools, and orchestration

| File | Evidence / risk | Priority |
|---|---|---|
| `src/core/execution/state-manager.ts` | Constructs a Supabase client directly from Zoon service-role environment; session persistence keyed by session_id and caller-carried user/team data, with no owner predicate in audited methods. | P0 |
| `src/core/execution/capability-handlers.ts` | Imports generic shared client and generic environment configuration; accepts tenantId/bindingId/userJwt in context; falls back to in-memory mock customer datasets on DB errors. | P0 |
| `src/core/tools/handler-registry.ts` | Imports generic Supabase plus direct Zoon service-role client; handlers do not yet receive an opaque immutable principal/context. | P0 |
| `src/core/tools/tool-registry.ts` | Constructs a direct Zoon service-role client; query paths need verified principal and exact project/tenant scope before returning tools/plugins/agents. | P0 |
| `src/core/memory/auto-save.ts` | Direct service-role client; memory persistence and RPC paths need an explicit verified user/scope contract. | P1 |
| `src/core/memory/context-injector.ts` | Direct service-role client with SECURITY DEFINER RPC assumption; verify each function's ownership, grants, caller binding, and JWT/subject provenance. | P0 |
| `src/core/memory/graph-service.ts` | Direct service-role client; reads/writes must bind user and tenant from verified context, not caller parameters. | P1 |
| `src/core/memory/experience-service.ts` | Imports generic `supabase` from shared barrel for memory RPC and insert. | P1 |
| `src/core/smith/SupabaseMemory.ts` | Imports generic `supabaseServiceRole` / `supabase` and chooses service role or anon fallback. | P1 |
| `src/core/context/prompt-manager.ts` | Direct Zoon service-role client; needs exact owner/scope and server-only boundary. | P1 |
| `src/core/context/system-context.ts`, `src/core/memory/memory-manager.ts` | Import PrismaClient and the `@/lib/supabase` barrel as prisma, conflating unrelated persistence APIs. | P1 |
| `src/core/swarm/execution/dag-analyzer.ts` | Imports generic `supabaseAdmin` from shared barrel. | P1 |
| `src/core/swarm/pipeline/pipeline-loader.ts` | Zoon admin client now used, but active pipeline query/cache still lacks verified project/system scope. | P1 |

### 3.3 Routing and configuration

| File | Evidence / risk | Priority |
|---|---|---|
| `src/core/routing/db-loader.ts` | Imports generic `supabase` and `supabaseAdmin`; default keyword fallback may mask DB unavailability. | P1 |
| `src/core/config/routing-cache.ts` | Imports generic Supabase client; Map cache and database data need explicit freshness/error semantics. | P1 |
| `src/components/zoon-os/config/routing-config.ts` | No direct database call confirmed in the inspected source; verify callers and source of truth separately. | P2 |

### 3.4 Database connection administration

The following routes were reviewed after the I2 containment work:
- `/api/admin/database/connections`
- `/api/admin/database/connectors/test`
- `/api/admin/database/catalog`
- `/api/admin/database/query`

They now use the Zoon-specific admin client and resolve DSNs server-side from saved connection IDs. The test/catalog/query routes no longer accept an arbitrary DSN as a client-supplied execution target. This is a meaningful boundary improvement, but these APIs still require:
- canonical platform-operator or database-admin authorization from the future ExecutionContext;
- explicit restriction of which saved connections each operator may use;
- audit logging of connection access and query execution;
- schema-level proof that connection metadata and secret tables are not client-readable;
- SSRF and network egress review for custom connection targets;
- no ability to query the Zoon control database through a customer-provided DSN path without explicit policy.

The local crypto provider and encrypted saved-connection design remain unconfigured; no encryption key was generated and no SQL was applied.

## 4. Desktop and Business Domain persistence findings

The inspected desktop core files (auth bridge, entitlement cache, file persistence, device identity) did not show direct Supabase client construction in the inspected lines. This is not evidence that the whole desktop dependency graph is database-free; desktop IPC, shell commands, webview bridges, and imported services still need a separate graph audit.

The Business Domain customer connection service uses localStorage and seeded demo tenant records. The current Supabase-named Business Domain repository is in-process storage, not a real Supabase-backed canonical repository. These are prototypes, not production persistence.

Required target:
- Desktop uses authenticated Zoon APIs and short-lived, audience-bound sessions/delegations.
- Desktop never receives a service-role key or direct database DSN.
- Business Domain customer data is isolated by explicit tenant/customer-owned credentials or customer-side connector authority.
- localStorage may hold non-sensitive UI preferences/cache only, never canonical memberships, approvals, credentials, or durable execution authority.

## 5. Confirmed high-priority remediation order

### P0 — before B0 closure

1. Implement canonical identity/membership repositories and opaque ExecutionContext factory.
2. Replace `trusted-actor-context.ts` legacy resolution with canonical memberships; remove DEFAULT_ORG and client-selected identity authority.
3. Replace `supabase-agent-registry.ts` with Zoon-only exact-scope queries; remove default_tenant, wildcard, and in-memory tenant filtering.
4. Migrate `state-manager.ts` to composite ownership/scope persistence and atomic ownership checks.
5. Migrate `capability-handlers.ts`, handler registry, and tool registry to context-first calls; remove generic client fallbacks and mock-success fallback for live execution.
6. Review every SECURITY DEFINER function used by memory/context paths and verify function owner, search_path, EXECUTE grants, subject binding, and tenant binding.
7. Add an import-boundary guard so canonical Zoon modules cannot import generic `@/lib/supabase`, generic admin clients, or generic env variables.

### P1 — before restoring product write APIs

1. Replace Map/localStorage-backed Business Domain and semantic-memory repositories with durable scoped repositories.
2. Migrate routing cache/loader, DAG analyzer, prompt manager, memory services, and Smith memory to explicit Zoon repositories or a separately approved customer-data connector.
3. Add durable audit and context revalidation for tools, connectors, HITL, pipelines, and background workers.
4. Add repository contracts and tests for exact tenant/project filters, error behavior, and no fallback to demo data.
5. Complete desktop IPC and customer connector authority audit.

### P2 — product readiness and maintainability

1. Resolve the Prisma legacy dependency graph and either remove it or give it an explicit, documented independent database boundary.
2. Separate user profile cache from canonical identity and entitlement state.
3. Make routing and feature-flag fallback behavior visible as degraded/unavailable, not falsely reported as live DB state.
4. Add operational health checks and migration/version reporting.

## 6. Generic import boundary policy

The following imports should be rejected in canonical Zoon server/runtime modules after migration:
- `@/lib/supabase`
- `@/lib/supabaseAdmin`
- `@/lib/supabase/admin` (generic fallback helper)
- direct `createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, ...)`
- direct use of `SUPABASE_SERVICE_ROLE_KEY` in Zoon modules
- `getTenantClient(jwt)` until replaced with a true user-scoped client or removed
- Prisma singleton imports unless a specific, reviewed Zoon Prisma boundary is established.

Approved Zoon access should flow through:
- `getZoonPublicSupabaseConfig()` for public Zoon auth config;
- `getSupabaseAdmin()` only inside server-only repositories and controlled administrative paths;
- canonical repository interfaces receiving trusted factory-stage inputs or opaque ExecutionContext;
- customer-owned connector clients only through a separate connector security boundary.

A future static guard should inspect TypeScript/JavaScript import graphs, including relative paths and re-exports, not just grep for one alias. It should have an explicit allowlist for legacy compatibility code and tests. It must fail CI when a new Zoon runtime module crosses into the generic legacy client.

## 7. Limits and evidence status

- 732 tracked source/config files enumerated from the Git tree.
- 186 paths selected for relevance by path/name filter.
- High-risk factories, identity, registry, state, memory, tools, routing, database routes, and selected desktop/business files inspected directly.
- Not all 186 candidate files have undergone line-by-line source review; remaining automated content/import graph census is still required.
- No tests, typecheck, lint, build, or runtime UI verification run in this documentation-only pass.
- No database schema, SQL, Auth, Storage, secrets, environment files, Remony, Neon, production, merge, or deployment changed.

## 8. B0 gate impact

I23 confirms that a significant part of the Zoon execution and memory path still depends on generic clients, direct service-role construction, caller-supplied tenant context, or non-durable mock/local storage. The security containment work prevents several dangerous APIs from operating, but it does not yet supply the canonical replacement architecture.

**B0 remains OPEN.** The next implementation slice should start with the canonical ExecutionContext factory and membership repositories, then migrate the P0 callsites. Do not create B1 or apply SQL until B0 evidence is complete and the user explicitly approves the independent project creation.
