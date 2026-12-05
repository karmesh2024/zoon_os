# Track A15-I4 — Core & Service Privileged Supabase Client Inventory

**Status:** Read-only source inventory. No source changes in the scanned core/service files.  
**Scope:** 32 files under `src/services/**` and 60 focused files under `src/core/**` (database, execution, memory, Phase 2, security, swarm, tools, and Supabase-related modules).

## 1. Services layer

No generic service-role imports or direct service-role client construction were found in the 32 scanned service files, with one expected exception:

- `src/services/mother-core/mc-supabase-client.ts` constructs a client using the Zoon public/anon configuration. This is not a service-role client in the inspected source.

This does not certify all service behavior or authorization; it only records the client-construction scan.

## 2. Core privileged-client findings

### Generic Remony-compatible client aliases remain

- `src/core/execution/capability-handlers.ts` imports `supabase` and `supabaseAdmin` from the generic library and can fall back to the shared admin client when a user JWT is not supplied. The tenant ID is still caller-provided context in the previously documented execution path.
- `src/core/functions/orchestrator.ts` uses `supabaseServiceRole || supabase`.
- `src/core/phase2/agent-runtime-adapter.ts` uses `supabaseAdmin || supabase`.
- `src/core/phase2/supabase-agent-registry.ts` and `supabase-binding-store.ts` use the same generic admin/client fallback.
- `src/core/smith/SupabaseMemory.ts` uses `supabaseServiceRole || supabase`.
- `src/core/swarm/execution/dag-analyzer.ts` accepts a custom client and otherwise falls back to generic `supabaseAdmin`.
- `src/core/swarm/universal-agent.ts` uses generic `supabaseAdmin` for routing/orchestration trace writes.

These modules require explicit server/browser reachability checks before replacing imports. A blind global replacement could break modules imported by client components.

### Direct Zoon service-role client construction remains

The following files construct Supabase clients directly from Zoon service-role environment variables rather than using the centralized server-only Zoon admin module:

- `src/core/execution/state-manager.ts`
- `src/core/memory/auto-save.ts`
- `src/core/memory/conflict-detector.ts`
- `src/core/memory/context-injector.ts`
- `src/core/memory/entity-extractor.ts`
- `src/core/memory/graph-service.ts`
- `src/core/memory/kg-entity-resolver.ts`
- `src/core/memory/palace-search.ts`
- `src/core/memory/reflect-engine.ts`
- `src/core/memory/service-client-guard.ts`
- `src/core/memory/wake-up-service.ts`
- `src/core/tools/handler-registry.ts`
- `src/core/tools/tool-registry.ts`

Although these use Zoon-prefixed environment variables, they still need central server-only enforcement, consistent client configuration, and actor/scope propagation. The prior audits already found authorization gaps in State Manager, Tool Registry, Handler Registry, and execution/capability paths.

### Direct generic credential fallback

- `src/core/swarm/pipeline/pipeline-loader.ts` constructs a client using `NEXT_PUBLIC_SUPABASE_URL || ZOON_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY || ZOON_SUPABASE_SERVICE_ROLE_KEY`. This is a cross-project credential fallback and must be removed.
- The previously audited `state-manager.ts` loads state by session ID without a verified owner predicate; centralizing the client alone will not fix that authorization defect.

## 3. Required remediation sequence

1. Build a server/client import reachability map for the listed modules. Any module reachable from a client component must not import a service-role client.
2. Move server-only persistence into dedicated server modules using `@/lib/supabase/zoon-admin`; expose narrow typed functions to client-safe modules.
3. Remove generic `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SUPABASE_URL` fallbacks from Zoon runtime code.
4. Replace caller-supplied tenant/session/user values with immutable verified ExecutionContext and server-verified ownership predicates.
5. Ensure no Map/localStorage fallback can report durable success when a database write fails.
6. Add tests that prove cross-user/session/tenant denial with real JWTs and two separate tenants, plus browser-bundle checks proving no service-role module is reachable.

## 4. B0 status

- The route-level inventory covered 56 API route files.
- The service-level inventory covered 32 files.
- The focused core inventory covered 60 files.
- This is a focused inventory, not a full scan of all 914 tracked files or all indirect imports.
- No core/service code was changed in this pass.
- B0 remains OPEN. The independent Zoon database project (B1) has not been created or authorized.
- No database, secret, environment, production state, or deployment was changed.
