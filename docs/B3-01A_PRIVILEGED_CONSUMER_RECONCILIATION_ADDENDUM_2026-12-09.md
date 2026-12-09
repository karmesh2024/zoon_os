# B3-01A — Privileged Client Consumer Reconciliation Addendum

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** TARGETED CURRENT-BRANCH SOURCE REVIEW / B3-01A OPEN  
**Scope:** Current-branch source review of high-risk Supabase client consumers and legacy Prisma aliases. This is not a complete AST/import-graph census.

## 1. Why this addendum exists

The earlier administrative-client inventory identified the client factories and two direct consumers of the preferred Zoon admin adapter. The current-branch review expands the picture to execution, tools, memory, and legacy context services. It also checks whether previously documented unsafe callsites were already contained in the current branch.

No environment values or secrets were read or printed. No database, SQL, migration, Supabase project, Remony project, Neon project, provider setting, deployment, or workflow was changed. Tests, typecheck, lint, and build were not run.

## 2. Current-branch evidence

### 2.1 Shared/legacy client entry points remain

| Path | Current source evidence | Classification / decision |
|---|---|---|
| `src/lib/supabase/base.ts` | Builds generic Supabase client; exports a service-role client when the generic service-role environment variable is present. | Legacy shared compatibility surface. Do not import into Zoon Control Plane. |
| `src/lib/supabase.ts` | Re-exports legacy modules and exports both `supabaseAdmin = supabaseServiceRole || supabase` and `prisma = supabaseServiceRole || supabase`; exports legacy tenant-client alias. | Critical ambiguous barrel. The `prisma` export is not PrismaClient. Do not delete until import census and compatibility migration are complete. |
| `src/lib/supabase/admin.ts` | Falls back from Zoon URL/key to generic Supabase URL/key; no visible `server-only` boundary. | Unsafe duplicate admin factory. No new Zoon callers. |
| `src/lib/supabaseAdmin.ts` | Creates a module-level privileged client from generic Supabase URL/service-role environment variables. | Legacy privileged factory. No new Zoon callers. |
| `src/lib/supabase/zoon-admin.ts` | Existing preferred Zoon-only, server-only admin adapter. | Preferred boundary for approved Zoon administrative repository access; not a substitute for authorization or row-scope checks. |

### 2.2 Current-branch privileged consumers and execution state

| Path | Current source evidence | Classification / required action |
|---|---|---|
| `src/core/tools/tool-registry.ts` | Constructs a module-level Supabase client directly from explicit Zoon URL + Zoon service-role key. Reads active `native_tools`, `agent_tools`, skills/functions, plugins and related records. Public methods accept optional caller filters such as `teamId`/agent key; the initial tool/agent queries shown are not visibly bound to a verified organization/project principal. | Active privileged execution/configuration consumer. Migrate behind server-only repository methods receiving canonical, factory-derived authority; define global-system catalogue vs organization/project records explicitly. Never pass this service-role client to desktop/browser code. |
| `src/core/memory/context-injector.ts` | Creates a direct Zoon service-role client; also imports `getScopedClient`; comments rely on SECURITY DEFINER RPCs for data isolation. | Privileged memory read path. RPC name allowlisting alone is not proof of function ownership, EXECUTE grants, subject binding, tenant binding, or safe fallback reads. Audit every RPC and query before enabling or extending this path. |
| `src/core/memory/service-client-guard.ts` | Creates a raw Zoon service-role client and exports `getScopedClient(userId)`; applies `user_id = userId` filters/injected values and allows `traverse_kg_multihop` with `p_user_id: userId`. | **Not a canonical identity boundary.** The function accepts a plain string and does not itself verify that it equals the authenticated subject or a trusted execution principal. Row filters based on caller-selected userId are not authorization. Replace the input with a server-derived opaque principal/context before relying on it. |
| `src/core/memory/graph-service.ts` | Creates a direct module-level Zoon service-role client. | Privileged memory repository candidate; migrate to explicit server-only scoped repository and test ownership on every operation. |
| `src/core/memory/auto-save.ts` | Creates a direct module-level Zoon service-role client. | Privileged memory write path; require canonical user + memory-domain scope, consent/purpose policy, idempotency and audit before re-enabling or extending writes. |
| `src/core/context/prompt-manager.ts` | Creates a direct module-level Zoon service-role client. | Context/configuration read path; separate platform prompts from project/tenant knowledge and enforce scope server-side. |
| `src/core/execution/state-manager.ts` | The direct client has been replaced with `const supabase: null = null`; write throws `ZOON_STATE_WRITE_AUTHORITY_REQUIRED`; reads return unavailable. | Positive containment. Keep disabled until an ExecutionContext-bound durable repository and regression tests exist. |
| `src/core/execution/capability-handlers.ts` | Legacy implementation is removed; dispatcher deliberately fails closed pending TaskExecutionContext and connector authority. | Positive containment. Do not restore mock or generic-client fallback. |
| `src/core/tools/handler-registry.ts` | Legacy handlers deliberately throw `ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED`. | Positive containment. Re-enable only with TaskExecutionContext-bound handlers. |
| `src/core/phase2/supabase-agent-registry.ts` | No default Supabase client is constructed; default singleton has no DB authority and returns no candidates; constructor permits injected client. Projection logic still contains `default_tenant` and wildcard scope matching. | Client-construction risk is contained by default, but injected client provenance and tenant-scope semantics remain to be proven. Remove wildcard/default tenant authority before production use. |
| `src/core/memory/experience-service.ts` | Imports generic `supabase` from `@/lib/supabase`. | Legacy shared-client consumer; classify its actual callers and migrate or explicitly quarantine. |
| `src/core/context/system-context.ts` | Imports `PrismaClient` and default `prisma` from `@/lib/supabase`, then performs Prisma-shaped reads through the false alias. | Legacy persistence defect. Do not fix by adding Prisma packages; migrate to a correctly named repository and remove alias only after caller census. |
| `src/core/memory/memory-manager.ts` | Imports `PrismaClient` and default `prisma` from `@/lib/supabase`. | Same false-alias risk; inspect full read/write callsites and maintain fail-closed write behavior. |
| `src/lib/prisma.ts`, `src/lib/db.ts` | Separate PrismaClient singleton factories remain. | Legacy/unproven DB boundary. No Zoon Prisma adoption until schema, datasource, ownership and lifecycle are explicitly approved. |

### 2.3 Previously documented identity and administration consumers

- `src/lib/auth/get-current-user.ts` verifies the Zoon Auth subject, while `getCurrentAdminId()` still queries the legacy `admins` table through the preferred Zoon admin adapter.
- `src/lib/database/require-database-admin.ts` still combines verified Zoon authentication with legacy-admin-row authorization.
- `src/app/api/admin/database/connections/route.ts` uses the correct Zoon-only admin adapter, but GET/POST/DELETE remain guarded by the transitional legacy-admin check. POST accepts `projectId` and `organizationId` from request data and uses them to construct persisted scope; the server has not yet derived organization/project membership from canonical identity. The route must remain transitional and must not be treated as a completed multi-tenant authorization boundary.
- The recommended dedicated platform permission remains `platform.database_connections.manage`; it is not implemented or seeded. Before switching the route, define the approved platform-role matrix, legacy-admin reconciliation/backfill, break-glass recovery, and denial/revocation tests. If organization-scoped connections are ever required, create a separate organization permission and policy path.

## 3. What has improved on this branch

1. Several formerly direct or ambiguous paths are deliberately disabled: state persistence, capability dispatch, and legacy tool handlers fail closed.
2. The default agent registry no longer constructs a privileged Supabase client; its default instance returns no candidates.
3. A dedicated Zoon admin adapter exists and is used by the database-connections route and the legacy-admin lookup.
4. The platform permission guard resolves canonical platform authority and does not infer it from legacy admin rows or organization/project roles.

These controls reduce immediate exposure but do not close the dependency inventory or establish the production execution authority model.

## 4. Required next actions

1. Complete an automated local census on the user's actual worktree using the repository's audit scripts, then reconcile each finding against this current branch. GitHub path review is not a substitute for AST/import-graph evidence.
2. Enumerate every import/re-export/callsite of `getScopedClient`, `createClient` paired with `ZOON_SUPABASE_SERVICE_ROLE_KEY`, `@/lib/supabase`, `supabaseAdmin`, `supabaseServiceRole`, and the false `prisma` alias.
3. For every active privileged consumer, record caller, entry route/worker, authenticated subject source, canonical org/project/tenant derivation, table/RPC/function privileges, and test evidence.
4. Review all SECURITY DEFINER functions called by memory/context code: owner, fixed `search_path`, EXECUTE grants, auth subject provenance, tenant/user predicates, and behavior when identity context is absent.
5. Implement no broad client deletion yet. Migrate one bounded caller group at a time and add import-boundary tests that reject generic privileged clients from canonical Zoon modules.
6. Keep B3-01A blocked until actual deployed application runtime DB principal, role membership, source/ledger parity, and RLS behavior have been verified with the real application principal.

## 5. Status and explicit non-actions

- B3-01A remains **OPEN**.
- B0-03, B0-06, B0-07 and B0-08 remain **OPEN** in the task register.
- No runtime source code, SQL, migration, schema, grant, role membership, database, Auth, Storage, secret, environment, Remony, Neon, deployment, or workflow was changed.
- No tests, scanner, typecheck, lint, or build were run.
- No claim is made that all 1,057 tracked files or all database callsites were exhaustively content-scanned.
