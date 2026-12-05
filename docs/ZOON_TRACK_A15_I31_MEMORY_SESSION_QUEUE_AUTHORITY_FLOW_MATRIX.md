# ZOON Track A15-I31 — Memory, Session, and Queue Authority Flow Matrix

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Base inspected: `032c9700d896a53ded7aea3083452c0b672c7fb4`
Status: **TARGETED FLOW MAP COMPLETE / PRODUCER DISCOVERY PARTIALLY UNRESOLVED**
Execution class: **Source tracing and architecture decision; no runtime code or database changes**

## 1. Executive decision

Do not repair these paths by changing their Supabase import alone. The root defect is that identity, ownership, tenant scope and execution authority are passed as ordinary strings/objects or omitted entirely. The safe implementation must establish one canonical server-created ExecutionContext, then make each repository operation require it.

This I31 map consolidates I29/I30 and follows the visible code paths into orchestration, state, graph memory and the legacy pipeline engine. It is a targeted audit, not proof that every repository callsite or queue producer has been found.

## 2. End-to-end flow matrix

| Flow | Current entry / caller | Current identity or scope source | Persistence / side effect | Finding |
|---|---|---|---|---|
| Chat execution | `POST /api/zoon` | Previously accepted spoofable identifiers; route now returns 503 | State, orchestration and memory | Ingress remains correctly fail-closed pending canonical authority. |
| Pipeline execution | `POST /api/zoon/pipelines/run` | Previously caller-supplied graph/steps and context; route now returns 503 | Pipeline engine and function handlers | Route containment is in place; internal legacy engine remains callable from other code and is not authority-safe. |
| Session state save | `StateManager.saveState(state)` | `state.userId/teamId/sessionId` supplied by caller | `zoon_states` upsert on session_id | Caller can influence owner; conflict key is session-only. |
| Session state load | `StateManager.loadState(sessionId)` | Raw session ID only | `zoon_states` select by session_id | No verified principal/tenant ownership predicate. |
| Latest session | `StateManager.getLatestSession(userId)` | Raw user ID only | `zoon_states` select by user_id | User ID is a selector, not proof of identity. |
| Session finalization | `StateManager.finalizeSession(state)` | User/session/team fields from state | `zoon_sessions` upsert by session_id | Same ownership and uniqueness concern as state save. |
| Background queue processing | `processQueue()` | Global cron/worker; payload carries userId/sessionId/domain/agentName | `zoon_background_queue`, experience, cache, skills, state | No per-task immutable authority or tenant predicate; claim/lease is not atomic. |
| Experience retrieval | `ExperienceService.consult(agentName, query)` | Agent name only | `find_similar_experiences` RPC | No visible tenant/project scope. |
| Experience write | `ExperienceService.recordExperience(params)` | Caller-supplied userId/sessionId | `zoon_agent_experiences` | Attribution is caller-controlled; persistence errors are swallowed. |
| Personal memory tool | `memoryTool.execute` | `context.userId || input.userId` | `MemoryManager.saveMemory` | Untrusted tool input fallback can select another user ID. |
| Personal memory CRUD | `MemoryManager` | Plain userId / memoryId | Legacy Prisma alias `agent_memory` | Delete is by memory ID only; retrieval failure becomes empty list. |
| Knowledge graph write | `GraphService.addRelation/upsertRelation` | Plain userId and optional teamId/scope | Directly created Supabase service client; `zoon_knowledge_graph` | Caller-supplied ownership; update by row ID after a prior scoped lookup; direct service client. |
| Entity extraction | `extractAndSaveKGEdges` | Params userId/teamId | Direct service client; `memory_entities` and graph tables | User/team scope is passed as ordinary values; not proof of authority. |
| Memory context retrieval | `fetchFilteredMemory` and helpers | Plain userId/teamId/agentKey; optional JWT | `getScopedClient(userId)` and direct service client/RPCs | JWT presence is logged but not used to derive the owner; string-based scoping is insufficient. |
| Search memory | `saveSearchToMemory/searchLongTermMemory` | Category only | Direct generic Supabase client and vector RPC | No visible user/tenant boundary. |
| SMITH tool/episode memory | `SupabaseMemory` | Tool/episode IDs and query only | Global vector RPCs and table operations | Shared/global memory semantics; no customer tenant scope. |
| Semantic memory prototype | `SemanticMemoryRepository` | Plain `TenantContext` | Process-global Map | Not durable; context is forgeable and not a canonical authority. |
| Session scratch memory | `session-memory.ts` | Raw sessionId | Process-global Map | No owner binding, expiry or authorization in module. |
| Auto-save personal facts | `auto-save.ts` | Message text; no required authority at visible entrypoint | Direct privileged Zoon client plus graph/conflict helpers | Personal-data processing and writes are not tied to a required immutable principal in inspected entrypoint. |
| Knowledge Graph API read | `GET /api/memory/kg-graph` | Zoon database-admin gate | Zoon admin client, `kg_unified_view` | Better than unauthenticated legacy path, but admin gate is not a substitute for customer/tenant scope; current read is broad for platform admins. |
| Semantic memory API | `/api/admin/phase2/semantic-memory` | Legacy caller-supplied tenant/company/role | None currently; route returns 503 | Correct temporary containment. |

## 3. Queue producer discovery status

The worker source confirms that it consumes `judge_and_record` tasks from `zoon_background_queue` and reads identity-like fields from `task.payload`. The inspected repository tree exposes the worker and judge/feedback services, but does not expose a clearly named queue producer module or cron API route. Targeted GitHub code-search requests returned no indexed matches for `judge_and_record`, `zoon_background_queue`, or `recordExperience(`.

Therefore:
- The producer path is **not yet identified**.
- It is not safe to assume there is no producer.
- The next repository pass must inspect all insert/upsert calls to `zoon_background_queue`, RPC invocations that enqueue tasks, scheduled jobs, database functions/triggers, and external cron configuration.
- No queue item should be trusted merely because it exists in the table; its actor and tenant must be re-resolved from canonical records.

## 4. Confirmed dangerous transitions

### 4.1 Untrusted identifiers become persistence ownership
`memoryTool` accepts `input.userId` as fallback. `MemoryManager`, `GraphService`, `EntityExtractor`, `ExperienceService`, and `StateManager` accept owner identifiers as ordinary arguments or state fields. These APIs must be replaced by authority-bound repository methods.

### 4.2 Session ID is treated as an ownership key
StateManager reads, upserts and finalizes by session_id without a verified owner predicate. The session ID must be a selector under an ExecutionContext, not the sole authorization boundary.

### 4.3 Queue payload is treated as actor context
Queue processor forwards `p.userId` and `p.sessionId` into experience storage, and uses `p.sessionId` to retrieve state. Queue payload must be treated as untrusted task data. The worker must resolve the task's immutable ownership from the queue record and canonical database records, then create a task-scoped ExecutionContext.

### 4.4 Global semantic stores blur customer and system scopes
Experience RPCs, SMITH memory, search memory, and semantic cache/skill paths do not show tenant/project scope at their visible callsites. System catalog data must be explicitly marked system-owned; customer experiences, prompts, traces, embeddings and memory must be tenant/project scoped.

### 4.5 Privileged clients bypass repository boundaries
Direct `createClient` calls exist in auto-save, graph service, entity extractor, context injector, and legacy memory service. Shared generic Supabase/Prisma compatibility aliases are also present. All privileged client creation must be centralized behind server-only Zoon infrastructure and narrow repositories.

## 5. Required canonical authority object

The eventual API should not accept a public structural object such as `{ userId, tenantId, role }` as authority. The trusted factory must issue an opaque, server-created context containing at minimum:
- verified subject and workload identity;
- organization, project and tenant IDs resolved from canonical active memberships;
- session ID and session owner relationship;
- operation/capability and explicit resource scope;
- entitlement and policy decision/version;
- grant/revocation versions;
- correlation and audit identifiers;
- issuance and expiry metadata.

Only the trusted factory may construct it. Repositories should accept this opaque context and include its ownership predicates in each database query. RLS must independently enforce the same tenant boundary.

For queue tasks, a separate workload identity is required. The worker may not impersonate the end user from payload fields. It must validate a durable task authorization record and re-check user membership/grants before side effects.

## 6. Target execution architecture

```text
Zoon Auth JWT
    -> canonical membership + role + entitlement
    -> immutable ExecutionContext
    -> API / trusted dispatcher
    -> durable task record (immutable owner + payload ref)
    -> worker workload identity
    -> task authorization revalidation
    -> task-scoped ExecutionContext
    -> tenant-scoped repository
    -> RLS + audit
    -> external connector / memory / state side effect
```

Queue lifecycle:
- Atomic claim with `SKIP LOCKED` or an equivalent compare-and-set transaction.
- Lease owner, lease expiry, heartbeat and monotonically increasing fencing token.
- Completion/failure/retry updates require the current lease token.
- Idempotency key prevents duplicate side effects.
- Membership, entitlement, connection grant and task state are revalidated immediately before side effects.
- Distinguish worker disconnect from an external process that is still running.
- Pin workflow/agent/connector version used by the task.

Memory taxonomy:
- user-private memory;
- tenant-business memory;
- project memory;
- agent/tool execution memory;
- system-public catalog knowledge;
- ephemeral session scratch state.

No cross-scope vector search followed by in-memory filtering. Scope must be part of the database query/RPC contract and enforced by RLS.

## 7. Ordered remediation plan

1. Complete repository-wide producer inventory: queue inserts, RPC enqueue functions, cron/scheduler, database triggers and external jobs.
2. Complete callsite inventory for StateManager, ExperienceService, MemoryManager, GraphService, EntityExtractor, ContextInjector, AutoSave, SMITH and search memory.
3. Implement canonical identity tables/RLS and the opaque ExecutionContext factory (I19/I22 prerequisite).
4. Implement session repository with owner + tenant predicates and immutable session ownership.
5. Implement durable queue repository with atomic leases, fencing and idempotency.
6. Implement worker workload identity and per-task authority reconstruction.
7. Implement memory repositories by explicit scope; remove direct service-role construction and generic Prisma/Supabase aliases.
8. Add two-tenant negative tests, forged identifier tests, session ownership tests, queue race/retry tests, worker revocation tests, and vector-RPC isolation tests.
9. Run boundary guard, unit/integration tests, typecheck, lint and build in a real local/CI environment.
10. Only after B1 exists, prepare and apply schema/RLS migrations to the independent Zoon project with explicit approval.

## 8. Current containment and user-visible impact

- `POST /api/zoon` and `POST /api/zoon/pipelines/run` remain 503 fail-closed.
- `/api/admin/phase2/semantic-memory` remains 503 fail-closed.
- Customer PostgreSQL connection operations and browser Odoo tests remain disabled per I27.
- Internal legacy functions may still be imported by non-HTTP code; route containment does not prove every worker, server action or internal caller is disabled. They must not be used with customer data.
- No customer should be onboarded to these incomplete persistence/execution paths.

## 9. Verification and limits

- Files reviewed include the queue processor, StateManager, MemoryManager, SMITH memory, ExperienceService, memory tool, search-memory service, auto-save, graph service, entity extractor, context injector, session-memory module, orchestrator, legacy pipeline engine and relevant API route guards.
- This pass does not establish a complete zero-match producer/callsite census. GitHub code-search indexing returned no results for several exact identifiers, so the queue producer remains unresolved.
- No runtime code changed in I31.
- No tests, typecheck, lint, build, workflow or runtime integration tests were executed.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project or Neon credential was changed.
- No merge or deployment occurred.

## 10. B0 gate impact

B0 remains **OPEN**. This I31 map clarifies the required implementation sequence but does not satisfy canonical identity, RLS, queue leasing, tenant-scoped repositories, credential rotation/provider audit, or automated verification.

The next implementation unit should be the **queue producer and scheduled-trigger inventory**, followed by a canonical identity/ExecutionContext implementation plan with explicit file-level changes. Do not create or apply migrations until the independent Zoon Supabase project (B1) is explicitly approved and available.
