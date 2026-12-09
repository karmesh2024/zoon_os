# B3-01A — Memory, Tool and Database-Catalog Consumer Trace

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** TARGETED SOURCE TRACE / IMPLEMENTATION GATES OPEN

## 1. Scope and safety

This addendum follows direct privileged-client consumers and memory context paths on the current branch. It is a targeted source trace, not an exhaustive call graph. No runtime code, database, migration, grants, secrets, provider settings, Remony, Neon, deployment, or workflow was changed. No test, typecheck, lint, build, or local scanner was run.

## 2. Critical memory-context boundary findings

### 2.1 `context-injector.ts` bypasses its own scoped-client wrapper

Current source evidence:

- `src/core/memory/context-injector.ts` creates a module-level Supabase client directly from `ZOON_SUPABASE_URL` and `ZOON_SUPABASE_SERVICE_ROLE_KEY`.
- It also imports `getScopedClient(userId)` from `service-client-guard.ts`.
- Some KG reads use `getScopedClient(userId)`, but several other reads use the raw `serviceClient` directly:
  - `kg_unified_view` for self and related-entity fallbacks;
  - `memory_entities` and `memory_graph_edges` in the feature-flag-off fallback;
  - `search_similar_memories` RPC with `user_id_param`;
  - `agent_memory` preferences by `user_id` and `room_id`.
- Thus the wrapper is not the enforcement boundary for the complete function. Raw Service Role calls bypass it.
- `buildMemoryContext(userId, userInput, teamId, agentKey, userJwt?)` accepts a plain `userId`; the inspected function does not itself resolve that ID from a verified Auth subject or canonical ExecutionContext.
- The RPC argument `user_id_param` and query filters are caller-derived identifiers, not proof of authorization. The actual SECURITY DEFINER function definitions, ownership, fixed `search_path`, EXECUTE grants, and subject/tenant binding have not yet been inspected.

**Decision:** Do not extend or re-enable this memory retrieval path as a canonical Zoon service until all reads flow through a server-only repository that receives an opaque, factory-created ExecutionContext. Each memory domain (user-private, agent, project, business knowledge, customer records, platform) must be authorized independently before retrieval.

### 2.2 Memory cache key omits authorization-relevant dimensions

The module-level `memoryContextCache` key is currently based on `userId` and the first 80 characters of `userInput`. It does not include `teamId`, `agentKey`, organization/project/tenant scope, purpose, or policy/version context. The cached result includes `userPreferences`, which are queried by `agentKey`/room.

This can cause a cached context generated for one agent/room or team to be reused for another call by the same user with the same query prefix. It is a cross-context correctness and potential information-isolation defect even if the user ID is identical. The cache must be keyed by canonical scope + memory domain + agent/room + normalized query + policy/version (or removed until that context exists). Never use a cache key as an authorization substitute.

### 2.3 `getScopedClient(userId)` is not a trusted-identity factory

`src/core/memory/service-client-guard.ts` validates that `userId` is a non-empty string and then injects or filters `user_id` for table operations. This provides query shaping only. It does not verify the value against the authenticated subject, canonical user mapping, tenant membership, project membership, or an authorized memory domain. Its RPC allowlist restricts function names but does not prove the called function's database-level security contract.

**Decision:** Preserve the wrapper only as a temporary legacy query helper. Do not label it a canonical security boundary or use it for new Zoon features. Replace its input with a server-derived, non-forgeable principal/context and bind the DB transaction to the verified subject.

## 3. Additional memory and execution findings

| Path | Current source evidence | Disposition |
|---|---|---|
| `src/core/memory/graph-service.ts` | Direct Zoon Service Role client. `addRelation` and `upsertRelation` throw `ZOON_KNOWLEDGE_GRAPH_WRITE_AUTHORITY_REQUIRED` before writes. `getEntityConnections(userId, entity, teamId)` still performs raw Service Role reads using caller-supplied user/team filters. | Writes are contained; reads remain privileged and not bound to canonical identity/scope. |
| `src/core/memory/auto-save.ts` | Direct Zoon Service Role client. Public memory/graph/audit write entrypoints inspected throw authority-required errors before their legacy writes. | Positive write containment. Do not remove guards until durable scoped repositories, consent/purpose, audit, idempotency and regression tests exist. |
| `src/core/memory/entity-extractor.ts` | Direct Zoon Service Role client. `extractAndSaveKGEdges` throws before legacy extraction/write path. | Positive write containment. Keep fail-closed. |
| `src/core/memory/memory-manager.ts` | Imports PrismaClient but imports the default `prisma` value from `@/lib/supabase`, which is a legacy Supabase alias rather than a Prisma client. `saveMemory` and `forgetMemory` throw authority-required errors; `retrieveMemories(userId)` remains active through the false alias and caller-supplied user ID. | Read path is unresolved and potentially broken/mis-scoped; replace with an explicit memory repository, not a Prisma package workaround. |
| `src/core/skills/memoryTool.ts` | Uses `context?.userId || input.userId`; falls back to tool input if trusted context is absent. Save currently fails closed in MemoryManager. | Before re-enabling, remove caller-input identity fallback and require trusted TaskExecutionContext. |
| `src/lib/memory-service.ts` | Constructs a client from generic `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; `saveSearchToMemory` throws, but `searchLongTermMemory` still queries `match_search_memories` using that generic client. | P0 legacy/generic privileged read path. Must not be used by independent Zoon runtime. Establish callers and data owner; then disable or migrate to explicit Zoon/customer-scoped adapter. |
| `src/core/memory/experience-service.ts` | Imports generic `supabase` from `@/lib/supabase`; records/queries agent experiences. | Legacy shared client; identify callers and data ownership before migration. |
| `src/services/swarm-config.service.ts` | Imports generic `supabase` from `@/lib/supabase`. | Legacy shared client; classify configuration as platform/system vs project-owned and migrate behind repositories. |
| `src/core/swarm/universal-agent.ts` | Imports generic `supabase`, generic `supabaseAdmin`, tool registry and memory injector, but throws `ZOON_EXECUTION_AUTHORITY_REQUIRED` at function entry. | Positive top-level containment for this entrypoint. Its imports do not prove their exports are unused elsewhere. |
| `src/core/tools/tool-registry.ts` | Direct Zoon Service Role client reads native tools, agent tools, skill functions, plugins and system records. Parameters such as `teamId`/agent key are optional and initial reads are not visibly bound to canonical org/project context. | Active privileged catalogue consumer; separate platform-global templates from organization/project-owned definitions. Move to server-only repositories with explicit scope. |

## 4. Database catalog API defect found during trace

`src/app/api/admin/database/catalog/route.ts` imports `getSupabaseAdmin` and uses it in GET. Its POST handler references `supabaseServiceRole` for `zoon_database_catalog_metadata.upsert(...)`, but the inspected module does not import or define `supabaseServiceRole`.

This is a source-level unresolved identifier in the inspected file and likely a TypeScript/build failure unless a project-specific ambient global exists (none was established in this review). The route also relies on `authorizeDatabaseAdmin`, which is still backed by the transitional legacy `admins` record, and accepts a caller-provided `connectionId`. Do not fix only the unresolved identifier by importing a generic service-role export. First reconcile the route with the canonical platform permission and server-derived connection ownership, then use the explicit Zoon adapter for its metadata store. Test GET and POST authorization and persistence together.

## 5. Containment vs active exposure

### Positive containment already present
- `universalAgent` throws before its legacy execution body.
- Memory write entrypoints in `MemoryManager`, `GraphService`, `auto-save`, and `entity-extractor` fail closed.
- The execution state/capability/tool-handler paths were already documented as fail-closed.
- These guards must remain until the target ExecutionContext and durable repositories exist.

### Still requiring action
- Raw Service Role memory reads in `context-injector` and `GraphService`.
- Generic Service Role search in `src/lib/memory-service.ts`.
- False Prisma/Supabase alias read in `MemoryManager` and `system-context`.
- Tool registry direct privileged catalogue reads.
- Context cache key lacking agent/team/tenant/policy dimensions.
- Database catalog POST's unresolved `supabaseServiceRole` reference and transitional authorization.
- Actual database function security and runtime principal remain unverified.

## 6. Required bounded next sequence

1. Keep current fail-closed execution and memory write guards.
2. Trace callers of `buildMemoryContext`, `GraphService.getEntityConnections`, `searchLongTermMemory`, `MemoryManager.retrieveMemories`, and each tool-registry export on the current branch. The GitHub source review does not yet provide an exhaustive call graph.
3. Review every called SQL function/view, especially `search_similar_memories`, `traverse_kg_multihop`, and `kg_unified_view`: function/view definition, owner, `SECURITY DEFINER`, fixed `search_path`, grants, RLS behavior, verified subject source, tenant/org/project predicate and negative tests.
4. Define the typed memory-domain contract and canonical ExecutionContext before changing the storage implementation.
5. Correct the context-cache scope only alongside tests proving no cross-agent/team/project context reuse.
6. Reconcile database-catalog API authorization and persistence as one route-level change; do not add a generic privileged-client import.
7. Run the local repository scanner, strict DB-boundary guard, tests, typecheck and build from the user's actual worktree; this remote source review cannot substitute for local execution.

## 7. Status

B3-01A remains **OPEN**. B0-03, B0-06, B0-07 and B0-08 remain **OPEN**. This addendum records targeted current-branch findings; it does not claim a complete repository-wide call graph, SQL/RLS acceptance, or deployed runtime-principal proof.
