# ZOON Track A15-I29 — Memory and Queue Tenant Isolation Audit

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **CRITICAL LEGACY WORKER AND MEMORY AUTHORITY GAPS CONFIRMED**
Execution class: **Targeted source audit; no runtime changes or database operations**

## 1. Scope

Inspected:
- `src/core/safety/queue-processor.ts`
- `src/core/smith/SupabaseMemory.ts`
- `src/core/memory/memory-manager.ts`
- `src/core/phase2/semantic-memory-repository.ts`
- `src/core/memory/service-client-guard.ts`
- prior worker boundary findings in I25.

This is a targeted source review of these files, not a complete repository-wide memory/queue audit.

## 2. Queue processor — critical findings

File: `src/core/safety/queue-processor.ts`

1. Imports generic `supabase` from `@/lib/supabase`, not the isolated Zoon server-only client factory.
2. The worker queries `zoon_background_queue` globally by status/attempts/time. No organization, project, tenant, or verified actor scope is present.
3. It selects rows and then updates each row to `processing` using only `id`; the update is not conditional on `status = pending` and does not prove a single worker won the claim.
4. The code comment claims this update prevents duplicate processing, but the implementation is not an atomic claim/lease protocol.
5. Old pending rows are globally marked failed based only on age, without a tenant or queue ownership predicate.
6. Payload fields such as `userId`, `sessionId`, `agentName` and `domain` are trusted for experience attribution and downstream operations.
7. Semantic response cache lookup reads `zoon_states` by `session_id` only, with no owner or tenant predicate.
8. Auto-skill extraction writes to `zoon_skills` without a proven project/tenant ownership context.
9. Queue completion/failure updates are by task ID alone; no lease token, lease owner, or compare-and-set guard is used.
10. The worker has no immutable ExecutionContext, capability check, entitlement check, or durable audit actor.

**Conclusion:** This worker must not process customer-bearing queue items in production until queue ownership, atomic claim/lease, immutable execution authority and tenant-scoped writes are implemented. Switching only the imported Supabase client would not fix these authority defects.

## 3. SMITH persistent memory — critical findings

File: `src/core/smith/SupabaseMemory.ts`

1. Imports generic `supabaseServiceRole` and `supabase` from the shared library.
2. Selects `supabaseServiceRole || supabase`, which can fall back from privileged to a generic client without an explicit safe contract.
3. Tool and episode operations do not receive a canonical tenant/project execution context.
4. Tool deduplication, get, update, delete, vector search, usage signals, and episode search/write are global table/RPC operations in the inspected implementation.
5. RPC calls such as `match_smith_tools_dense`, `match_smith_tools_sparse`, and `match_smith_episodes_dense` have no tenant scope in their visible arguments.
6. `deleteTool(toolId)` deletes by tool ID alone.
7. Several catch blocks return empty/null or log-and-continue, which can conceal persistence failures from callers.
8. `@ts-nocheck` suppresses type-level evidence that could otherwise expose unsafe contracts.

**Conclusion:** SMITH memory currently behaves as a shared/global memory service, not a proven tenant-isolated store. It must remain unavailable for customer data until the schema/RPC contracts and repository are tenant-scoped and authority-bound.

## 4. Legacy MemoryManager — ownership gaps

File: `src/core/memory/memory-manager.ts`

1. Imports PrismaClient but the repository's canonical Prisma schema is not established.
2. Imports `prisma` from `@/lib/supabase`, a legacy compatibility alias rather than a clear typed database repository.
3. `saveMemory(userId, ...)` and `retrieveMemories(userId, ...)` accept user IDs from callers rather than deriving the owner from immutable server authority.
4. `forgetMemory(memoryId)` deactivates a row using only the memory ID; it does not include user/tenant ownership in the update predicate.
5. Retrieval failures return an empty array, which can be mistaken for a legitimate empty memory result.

**Conclusion:** User ID filtering alone is not proof of caller identity. Every operation must derive the principal and tenant from verified execution authority and include ownership in the database predicate.

## 5. Semantic memory repository — in-memory and forgeable context

File: `src/core/phase2/semantic-memory-repository.ts`

1. The implementation is a process-global Map, not durable persistence.
2. It accepts a plain `TenantContext` argument and uses `withTenantGuard`/ `assertTenantOwnership`; the inspected API does not prove that the context was created by a server authority factory.
3. IDs are generated locally from tenant ID, timestamp and Math.random.
4. Ownership and lifecycle are process-local; restart, multiple instances, and worker boundaries are not covered.
5. This repository cannot prove durable audit, database RLS, atomic transitions, or revocation consistency.

**Conclusion:** The guard can be useful as a prototype validation helper, but must not be represented as canonical tenant authorization or production persistence.

## 6. Service client guard — insufficient authority boundary

File: `src/core/memory/service-client-guard.ts`

1. Constructs a service-role client directly in a general memory module using environment variables.
2. `getScopedClient(userId)` accepts a plain string as its authority input.
3. Filtering `user_id` on CRUD does not prove that the caller owns that user ID.
4. The wrapper is not a complete Supabase query-builder abstraction; supported chaining is narrow and can produce false confidence.
5. RPC scoping is a fixed allowlist but does not establish tenant/project ownership or prove each RPC enforces its predicate.
6. It is not a substitute for the server-only Zoon admin factory plus canonical ExecutionContext and database RLS.

## 7. Required target architecture

### Queue and worker
- Queue rows carry immutable organization/project/tenant ownership and a payload reference, not trusted actor claims.
- A server-only worker authenticates its own workload identity.
- The worker resolves a signed/opaque execution grant or reconstructs authority from canonical records; never trusts userId/tenantId in payload.
- Claim is atomic (e.g. transactional `FOR UPDATE SKIP LOCKED` or equivalent compare-and-set) and creates a lease with owner, expiry, heartbeat and fencing token.
- Every completion/failure update requires the current lease/fencing token.
- Retries are idempotent; disconnect and external-process continuation are distinguished.
- Per-task ExecutionContext is reconstructed and revalidated before every side effect.
- Every result, skill extraction, experience, cache write and trace is scoped to the originating tenant/project and attributed to a verified actor/workload.

### Memory
- Separate user memory, tenant business memory, agent/tool memory and shared system knowledge as distinct scopes.
- User memory is keyed to verified user + tenant; business memory to tenant + project + domain; shared catalog memory is explicit system-owned content.
- Every repository method requires an immutable authority object, not caller-provided owner IDs.
- All SQL/RPC predicates include canonical ownership; RLS independently enforces the same boundary.
- No global vector search followed by in-memory tenant filtering.
- Delete/update operations include ownership predicates and expected versions.
- Persistence errors are surfaced; never silently convert unauthorized/error into an empty result.
- Secrets and personal data are excluded from embeddings and logs by policy.

## 8. Implementation order

1. Define queue schema/lease state machine and tenant ownership contract; no live DDL before B1.
2. Implement worker workload identity and immutable per-task ExecutionContext.
3. Implement atomic queue claim, lease renewal, fencing, retry and idempotency.
4. Replace global experience/cache/skill writes with tenant-scoped repositories.
5. Define memory scope taxonomy and canonical repository contracts.
6. Remove generic Supabase and Prisma compatibility imports from queue/SMITH/memory.
7. Implement tenant-aware vector RPCs with RLS and bounded query scope.
8. Add two-tenant negative tests, concurrent worker tests, lease-expiry tests and revocation-race tests.
9. Execute boundary guard, test suite, typecheck and build in a real local/CI environment.

## 9. Safety and verification

- This is a source audit only; no runtime code was changed in I29.
- No tests, typecheck, lint, build, workflow or live queue execution was performed.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.
- The repository boundary guard's prior allowlist for queue processor and SMITH memory remains technical debt, not an approval.

## 10. B0 impact

B0 remains **OPEN**. Queue processing and SMITH/customer memory cannot be considered tenant-safe or production-ready. Do not enable customer execution or persist customer memory through these paths until the authority, lease, repository, RLS and verification requirements above are satisfied.

Next: audit queue producers and all memory call sites to trace whether untrusted IDs enter these services, then implement a single canonical worker/memory authority path.
