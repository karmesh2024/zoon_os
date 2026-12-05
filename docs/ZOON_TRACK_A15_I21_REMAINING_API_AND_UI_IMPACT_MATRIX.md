# ZOON Track A15-I21 — Remaining API Entry Points & UI Impact Matrix

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Baseline: `603820ac14067abae7f7487f17c276c56c45ed56`
Status: **3 ADDITIONAL ROUTES CONTAINED / UI IMPACT DOCUMENTED / B0 OPEN**

## 1. Scope

Inspected three remaining high-risk API routes and their known UI/repository consumers:
- `/api/business-domains`
- `/api/admin/agent-builder/suggest`
- `/api/admin/routing/test`

Also inspected:
- `src/services/business-domain-repository.ts`
- `src/services/supabase-business-domain-repository.ts`
- `src/components/business/BusinessDomainStudio.tsx`
- `src/components/zoon-os/admin/AgentBuilderChat.tsx`
- `src/app/admin/routing/page.tsx`
- `src/core/config/routing-cache.ts`
- `src/core/routing/db-loader.ts`

## 2. Containment completed

The following three routes now return HTTP 503 `ZOON_CANONICAL_AUTHORITY_REQUIRED` for all exposed methods:

| API route | Methods | Containment rationale |
|---|---|---|
| `/api/business-domains` | GET/POST | Shared filesystem JSON store had no verified actor, tenant ownership, schema validation, or concurrency control. |
| `/api/admin/agent-builder/suggest` | POST | Model generation could be triggered without verified Zoon identity, server-derived role policy, or request abuse controls. |
| `/api/admin/routing/test` | POST | Read routing rules, agent catalog, and swarm templates without verified admin identity or project scope. |

## 3. Route-to-screen impact matrix

| Screen / component | API or repository path | Current impact |
|---|---|---|
| Business Domain Studio and services using `JsonBusinessDomainRepository` | Repository sends POST to `/api/business-domains` | Browser localStorage write still occurs, but server sync now receives 503. The repository catches/ignores the fetch failure, so a UI success may still represent only local persistence. It is NOT canonical server persistence. |
| Agent Builder page / `AgentBuilderChat` | Current component calls `POST /api/admin/agent-builder` | No direct call to `/api/admin/agent-builder/suggest` was found in the inspected component. The suggest route may be legacy/orphaned; route-wide references were not exhaustively proven. Main builder API has a separate authorization review history and must not be inferred safe from this finding. |
| Routing Playground `/admin/routing` | Calls `POST /api/admin/routing/test` | Test operation now displays an API error/503. The page's static header still advertises “DB Cache: Active”, which can be misleading while the endpoint is unavailable. UI needs a clear unavailable/disabled state. |

## 4. Business Domain persistence is not production-ready

The reviewed `JsonBusinessDomainRepository`:
- Uses browser `localStorage` when running client-side.
- Attempts a best-effort POST to `/api/business-domains`.
- Swallows network failures, so callers cannot distinguish local-only save from server persistence.
- Uses a filesystem JSON file on the server-side adapter path.

The reviewed `SupabaseBusinessDomainRepository` is not a live Supabase repository: it uses a static in-process `globalStorage` Map-like object and a default tenant identifier. Its comments describe RLS simulation, not actual database-enforced RLS. It must not be treated as a production multi-tenant persistence adapter.

**Decision:** do not migrate this mock adapter into the new database as-is. Design a real Business Domain repository over canonical Zoon tables with verified ExecutionContext, tenant-scoped database predicates/RLS, transactions, and explicit persistence result semantics.

## 5. Routing configuration data boundary

The inspected routing cache imports the generic `supabase` client and falls back to hardcoded routing rules/catalog when database reads fail. The routing DB loader imports `supabaseAdmin` and falls back to hardcoded defaults for several reads. This means:
- Routing data is currently not consistently isolated to Zoon-specific database configuration.
- Empty/error conditions can silently switch to defaults or stale cache.
- A successful route response would not prove that canonical database-backed configuration was loaded.

Keep the routing test route disabled until the data source is Zoon-only, scoped, observable, and admin-authorized. Separately migrate the routing loaders; do not assume route containment fixes the underlying service clients.

## 6. Restoration plan

1. Business Domain: implement database-backed repository only after B1/B2 schema is approved; add explicit save result and no swallowed persistence errors; remove default tenant and in-memory mock repository from production path.
2. Routing Playground: add verified admin gate, Zoon-only repository, bounded input, and UI state that clearly reports disabled/unavailable; remove false “DB Cache: Active” assertion when not proven.
3. Agent Builder suggestion: determine whether route is still used; if needed, require verified Zoon actor, derive role/tool allowlists server-side, rate-limit/cost-limit, and validate model output. If unused, remove it in a separately reviewed cleanup after reference search.
4. Add route-level tests for unauthenticated, cross-tenant, revoked membership, malformed payload, dependency failure, and explicit 503 behavior.

## 7. B0/B1 database schedule

This work confirms that Business Domain persistence and routing config currently depend on legacy/demo storage assumptions. It does not justify delaying the independent database until all features are finished.

B1 begins as soon as B0 minimum exit evidence is satisfied and the user explicitly approves the named project, region, and cost plan. B2 applies reviewed identity/membership/tenant schema and RLS only to that new project. B3 migrates identity-dependent services, then Business Domain and routing repositories.

No new Supabase project was created and no SQL was applied.

## 8. Safety and verification status

- Three additional routes changed to fail closed on the Track A branch.
- No changes to main, the protected Phase 1 branch, Remony, Neon, credentials, environment files, or production.
- No tests, typecheck, lint, or build run; no passing status is claimed.
- No UI runtime verification performed.
- No merge or deployment.
- The API route review is not a complete audit of all server actions, jobs, desktop IPC, or indirect service entrypoints.

## 9. Next slice

A15-I22: build the canonical identity schema/repository migration package (logical model, keys, constraints, RLS policy matrix, seed/bootstrap administrator flow, rollback plan) and enumerate all remaining generic Supabase/service-role imports by callsite. This is preparation only: do not apply SQL or create B1 without explicit user approval.
