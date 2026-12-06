# ZOON Track A15-I42 — Prisma and Supabase Persistence Callsite Census

**Status:** Targeted callsite census and migration map; not a complete AST proof  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline HEAD:** `6edf715e906d51b34d1f58b908917138966a8e29`

## 1. Executive decision

Do not install Prisma or change runtime persistence yet. I42 confirms that current Prisma usage is legacy/inconsistent and that the `prisma` export from `src/lib/supabase.ts` is actually a Supabase client. The immediate priority is to eliminate ambiguity through a controlled migration map, not to make existing code compile by adding an ORM package before its schema and database are ready.

**Adopt Prisma selectively** for relational server-side repositories after B1/B2. Keep Supabase Auth, Storage, Realtime, and selected PostgREST/RPC integrations on Supabase SDK. Keep schema history in Supabase SQL migrations.

## 2. Census method and limitations

- Inspected the complete Git tree at baseline: 1,223 paths; GitHub recursive tree response was not truncated.
- Inspected the full contents of the root `package.json`, `src/lib/prisma.ts`, `src/lib/db.ts`, `src/lib/supabase.ts`, `src/core/memory/memory-manager.ts`, and `src/core/context/system-context.ts`.
- Reviewed prior I23/I24 repository boundary findings and I41 Prisma decision.
- The available GitHub search action did not return usable result payloads in this pass. Therefore this report does not claim a complete repository-wide AST/search census of all Prisma imports or model calls.
- No package manager, Node process, tests, TypeScript, lint, or build was run.
- No live database was queried; no claim is made about remote table existence.

## 3. Verified findings

### 3.1 Dependency manifest

Root `package.json` contains neither `prisma` nor `@prisma/client` in dependencies or devDependencies. The tracked tree at baseline contains no `schema.prisma` and no root npm/pnpm/yarn lockfile. Yet several source files import `PrismaClient` from `@prisma/client`.

**Impact:** this is not a reproducible, configured Prisma deployment. Adding packages alone would not repair schema drift, wrong client aliases, missing models, or authority boundaries.

### 3.2 Duplicate Prisma client factories

- `src/lib/prisma.ts`: creates a global PrismaClient singleton, uses `@ts-nocheck`, and has no explicit datasource/pool policy.
- `src/lib/db.ts`: creates a second singleton independently, also uses `@ts-nocheck`, attempts a development connection during module initialization, and attaches an error listener.
- Neither factory is proven to be wired to a canonical independent Zoon database. Both must be treated as legacy scaffolding until the target database and configuration are established.

**Migration:** consolidate to one server-only Prisma factory only after P1. Avoid eager module-load connection. Define connection pool, timeout, shutdown, serverless lifecycle, and secret configuration explicitly.

### 3.3 Critical false alias

`src/lib/supabase.ts` exports:

- `supabaseAdmin = supabaseServiceRole || supabase`
- `prisma = supabaseServiceRole || supabase`

The second export is not a PrismaClient. It is a Supabase SDK client. It also exports `getTenantClient(jwt)` that returns the same `supabase` client and ignores the JWT argument.

**Impact:** callsites can look like ORM queries while actually invoking a Supabase client object. This is both a correctness/type-safety defect and a dangerous source of future authorization assumptions.

**Migration:** mark the alias deprecated in the migration plan; enumerate every import of `prisma` from this barrel; migrate each callsite to a correctly named Supabase repository or real Prisma repository; only then remove the alias. Do not remove it globally in this step because unknown imports may depend on it.

### 3.4 MemoryManager

`src/core/memory/memory-manager.ts`:

- imports `PrismaClient` but does not instantiate or use it;
- imports default `prisma` from `@/lib/supabase`, which is the false Supabase alias;
- uses Prisma-shaped `agent_memory.create/findMany/update` calls through `as any`;
- write methods already throw `ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED` before the legacy write block;
- read method accepts raw `userId`, catches errors, and returns an empty list.

**Decision:** do not migrate MemoryManager to Prisma in the first vertical slice. It requires canonical memory ownership and tenant/session scope. Later implement a dedicated MemoryRepository with server-issued context, exact user/tenant predicates, explicit error semantics, and tests.

### 3.5 System context

`src/core/context/system-context.ts`:

- imports `PrismaClient` but does not instantiate it;
- imports the false alias from `@/lib/supabase`;
- calls Prisma-style `delivery_orders.count/aggregate` via the Supabase client alias;
- queries a legacy Remony-like delivery/order domain and reports revenue in Egyptian pounds.

**Decision:** this code is not suitable as a canonical Zoon system context provider. It must not be connected to the independent Zoon database merely to make the ORM calls work. If the future Zoon product needs operational telemetry, create a scoped telemetry repository with explicit source/domain and authorization. Customer business data must be read only through the customer's separately authorized connector, not through Zoon's platform database.

## 4. Callsite migration map

| Source / pattern | Current state | Correct target | Timing |
|---|---|---|---|
| `src/lib/prisma.ts` | Legacy Prisma singleton; no schema/package proven | One server-only Prisma factory | After B1/B2 schema baseline |
| `src/lib/db.ts` | Duplicate singleton, eager development connect | Remove after import census and controlled migration | P1 |
| `src/lib/supabase.ts: prisma` | False ORM alias | Deprecate, migrate each caller, remove last | P0/P1 |
| `memory-manager.ts` | Prisma-shaped calls on Supabase alias; writes fail closed | Dedicated MemoryRepository (Prisma or SQL adapter) | Later domain phase |
| `system-context.ts` | Legacy order/revenue query on false alias | Remove from canonical Zoon path; replace only with scoped telemetry/customer connector | Later, if required |
| Supabase Auth | Not Prisma's responsibility | Supabase Auth/SSR SDK + JWT verification | Always |
| Storage / Realtime | Not Prisma's responsibility | Supabase SDK | Always |
| RLS, grants, triggers, extensions | PostgreSQL-specific | Supabase SQL migrations | B2 onward |
| Identity/membership repositories | Not yet implemented | Prisma-backed server repositories after authorization factory contract | B2.3 |
| Atomic leases / SKIP LOCKED | Not safe as generic ORM CRUD | Reviewed SQL or Prisma transaction with exact locking/predicates | Execution phase |
| pgvector/RPC | Specialized DB capability | SQL/RPC adapter | Memory/knowledge phase |

## 5. Required import census before deleting aliases

A complete AST-backed pass must cover:

- `@prisma/client` imports and `new PrismaClient`;
- `prisma` imports from `@/lib/supabase`, `@/lib/prisma`, and `@/lib/db`;
- all `.prisma` property/model calls and `as any` ORM-shaped calls;
- server actions, route handlers, worker entrypoints, scripts, tests, desktop IPC and package subprojects;
- raw SQL/pg clients and Supabase service-role imports;
- each callsite's actual table, operation, tenant/owner predicate, and authority context.

The census output must include file path, symbol, read/write classification, model/table, current client type, target adapter, security gate, and migration owner. The I42 report intentionally does not claim that the listed files are the only consumers.

## 6. Recommended implementation sequence

1. **P0 (now):** keep runtime unchanged; produce the complete import/callsite census in a Node environment with parser-based scanning. Do not rely on text grep alone for dynamic imports and aliases.
2. **B1:** after explicit approval, create the independent Zoon Supabase project; do not point legacy Prisma clients at Remony.
3. **B2:** apply identity SQL migrations to Zoon only, validate constraints, grants, RLS, and two-tenant tests.
4. **P1:** add pinned `prisma` and `@prisma/client` versions and a lockfile using the selected package manager; add `schema.prisma` that matches SQL-managed schema; create one server-only client factory.
5. **P2:** implement organization/project/membership repositories with immutable server-issued ExecutionContext and exact scope predicates.
6. **P3:** migrate agent catalogue and bindings; only later session state, memory, customer connectors, and workers.
7. Remove duplicate factories and false alias only after every consumer has moved and tests prove no unresolved import remains.

## 7. Security and operations requirements for Prisma

- Prisma Client is server-only. No browser/desktop bundle may import it.
- Database URLs and passwords remain server-only; no `NEXT_PUBLIC_*` database secrets.
- A Prisma client handle is not authorization. Repository methods must receive server-issued authority and perform exact tenant/project/owner predicates.
- Use least-privilege database roles. Do not assume direct Prisma connections automatically apply end-user Supabase JWT RLS context.
- RLS remains defense in depth; SQL grants remain restrictive.
- Use short transactions for multi-row lifecycle operations; never hold DB transactions open across LLM calls or external connector calls.
- For queue leases use atomic SQL/CAS and fencing tokens; do not implement claim as read-then-update.
- Set connection pooling and timeouts appropriate to deployment topology; avoid one unbounded connection per serverless invocation.
- Use parameterized raw SQL only; review every raw query and ensure it contains scope predicates.
- Supabase SQL migrations remain the only authoritative schema history; no `prisma db push` or competing Prisma migration history in production.

## 8. B0 and B1 gate

I42 does not close B0.

Outstanding evidence includes: complete repository census, actual execution of boundary guard and tests, TypeScript/build evidence, route/worker/server-action/desktop privileged write census, credential owner confirmation of exposed credential rotation/revocation and provider audit review, and review of I39 physical schema. No B1 project has been created and no B1 approval has been requested in this report.

When B0 is actually closed, request explicit B1 approval with project name, Supabase organization, available region, plan/cost, backups, access controls, and the exact target project reference. Do not apply SQL to Remony.

## 9. Explicit non-actions

- No package/dependency was installed or changed.
- No lockfile or `schema.prisma` was created.
- No source runtime code or alias was modified.
- No SQL migration or live database change was made.
- No environment, key, credential, or connection was changed.
- No tests, typecheck, lint, build, or workflow was run.
- No merge or deployment occurred.

## 10. Next step

A15-I43 should execute the parser-backed full persistence import census and produce a machine-readable migration inventory. After that, perform a narrowly scoped P0 cleanup of misleading naming only where all importers and tests are accounted for. Do not install Prisma until the independent Zoon schema and package-manager verification path are ready.
