# ZOON TRACK A15-I37 — Remaining Direct Side-Effect Producer Audit and Containment

**Status:** Targeted audit and temporary fail-closed containment committed  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit baseline:** `12878d59c7574ab6afdad90c6036ae37bd906408`  
**Scope:** Direct state, memory, webhook, and background side-effect methods outside the route/dispatcher guards introduced in I33–I36.

## 1. Executive result

I37 identified callable internal mutation paths that were not adequately protected by the earlier API-ingress and execution-dispatch containment. A route returning 503 does not protect a service method that another internal caller can invoke directly.

The following methods now fail closed before their database or outbound side effect:

- `StateManager.saveState`, `finalizeSession`, and `updateAndSave`.
- Personal-fact and insight persistence in `auto-save.ts`; graph-relation persistence; and agent-action audit insertion.
- `MemoryManager.saveMemory` and `forgetMemory`.
- SMITH mutation methods: tool save/delete, learning-signal update, episode save, tool rollback, snapshot save/pop, and swarm-trace-to-episode synchronization.
- Knowledge Graph direct writers: relation add/upsert and KG edge extraction.
- Conflict resolution methods that deactivate old memories, mutate graph edges, or write conflict audit records.
- `ExperienceService.recordExperience`.
- `triggerZoonAgent` and `processWebhookEvent`.

Each guard throws a specific `*_AUTHORITY_REQUIRED` error before the legacy mutation body executes. The legacy bodies are retained for later migration, not treated as authorized fallback implementations.

## 2. Findings and containment matrix

| Area | Observed risk | I37 disposition |
|---|---|---|
| StateManager | Session upsert trusted `state.userId`, `teamId`, and `sessionId`; conflict key was session ID only. Finalization also upserted by session ID. | All three state write entrypoints blocked. |
| Auto-save facts | Raw user/team/scope arguments drove RPC, direct inserts, graph writes, and DLQ writes. | Fact persistence entrypoint blocked before extraction or DB calls. |
| Knowledge Graph | Direct add/upsert and edge-extraction methods accepted raw user/team/memory IDs and wrote graph tables. | Direct relation writers and edge extractor blocked. |
| Memory conflict resolution | Conflict detector could deactivate a memory or graph row and insert an audit record using raw IDs. | Mutating conflict-resolution entrypoints blocked. |
| Auto-save insights | Raw user/team/scope arguments drove direct memory insert and DLQ insert. | Insight persistence blocked. |
| Agent action log | Caller-supplied user/team and arbitrary action payload were inserted into privileged audit table; errors swallowed. | Audit insertion blocked pending trusted actor and server-owned audit schema. |
| Graph relation persistence | Caller-supplied user/team/scope flowed into graph extraction and persistence. | Persistence entrypoint blocked. |
| MemoryManager | `saveMemory(userId,...)` writes using raw user ID; `forgetMemory(memoryId)` updates by memory ID only. | Both mutation methods blocked. |
| SMITH memory | Service-role-backed global methods mutate tools, episodes, learning counters, rollback history, snapshots, and trace-derived episodes without immutable tenant/task authority. | Mutation methods blocked. |
| ExperienceService | Insert accepts user/session IDs and agent name as ordinary parameters; retrieval is agent-name scoped rather than tenant-authorized. | Record method blocked; retrieval remains an explicit read-isolation debt. |
| Webhook dispatch | Internal processor accepted a raw user ID and arbitrary event payload; trigger forwarded caller ID to the Zoon API and relied on an optional static internal key. | Processor and trigger blocked before dispatch/network call. |
| Odoo connector | Browser-side credentials and connector path had previously simulated success. | Existing I27 fail-closed behavior retained; no new browser connector path enabled. |
| Queue worker | I33 already made `processQueue()` fail closed before queue reads, updates, or side effects. | Retained; no producer/scheduler configuration is assumed absent solely from repository search. |

## 3. Read paths deliberately not represented as safe

I37 did not blanket-disable every read method. The following remain known isolation or authority gaps and must not be interpreted as production-safe:

- `StateManager.loadState(sessionId)` and `getLatestSession(userId)` do not prove ownership through canonical membership or immutable execution context.
- `MemoryManager.retrieveMemories(userId)` still accepts a plain user ID and uses a legacy Prisma/Supabase alias.
- SMITH retrieval methods use global tool/episode queries and a service-role-backed client; they need tenant-scoped repository contracts and RLS evidence.
- `ExperienceService.consult(agentName, query)` filters by agent name, not canonical tenant/project ownership.
- `getActiveSkillsFromDB(userId)` in the webhook processor is a global active-skills read; dispatch is blocked, but this read method itself is not an authorization boundary.
- Queue worker identity, durable task ownership, and lease protocol remain unimplemented; I34 is a contract, not a runtime implementation.
- The repository tree contains worker-related code, but a repository scan cannot establish whether an external cron, hosted scheduler, database trigger, or deployment-level job exists. External scheduler state remains unknown.

## 4. Architecture required to restore these capabilities

Restoration must follow the approved independent-Zoon model:

1. Verify Zoon JWT and canonical organization/project/tenant membership.
2. Create an opaque server-only immutable `ExecutionContext`; never accept tenant, user, role, scope, or permission as authority from function arguments.
3. For background work, create a durable task and bind it to a registered workload principal and narrowly scoped one-task delegation grant.
4. Resolve memory/session ownership from canonical records; use tenant predicates and RLS, not caller-provided IDs alone.
5. Revalidate grants and authorization immediately before side effects; use idempotency, lease fencing, and durable audit events.
6. Keep customer connector credentials in tenant-owned encrypted secret storage, with SSRF controls and server-side connector execution.

## 5. Files changed

- `src/core/execution/state-manager.ts`
- `src/core/memory/auto-save.ts`
- `src/core/memory/memory-manager.ts`
- `src/core/memory/experience-service.ts`
- `src/core/memory/graph-service.ts`
- `src/core/memory/entity-extractor.ts`
- `src/core/memory/conflict-detector.ts`
- `src/core/smith/SupabaseMemory.ts`
- `src/core/webhooks/trigger-agent.ts`
- `src/core/webhooks/webhook-processor.ts`
- `src/lib/memory-service.ts`

## 6. Verification and limitations

- Source edits and report are committed to the Track A branch only.
- No tests, typecheck, lint, build, or GitHub Actions workflow were executed in this stage. The new guards are therefore source-reviewed, not runtime-verified.
- The fail-closed guards intentionally make affected persistence and background operations unavailable until canonical authority is implemented.
- No SQL, migration, database, Supabase project, Remony data, Neon setting, environment variable, key, or credential was changed.
- No merge or deployment was performed.
- This is a targeted side-effect audit, not a claim that every possible write in the entire repository has been exhaustively discovered.

## 7. Next gate

Proceed to I38 with a canonical repository/runtime authority implementation plan and a narrow testable slice. Do not apply schema or migrations to Remony. The independent Zoon database remains B1 and requires the user's explicit approval before project creation or any live database operation.
