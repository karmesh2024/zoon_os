# I56 — Queue, Worker, Lease, and Runtime Execution Reality Audit

**Track:** A15 / independent Zoon identity and persistence  
**Status:** Targeted source audit; documentation only  
**Branch:** security/track-a-zoon-independent-identity-2026-12-04  
**Inspected base HEAD:** f3256f8b709111725c5323291087421e2cac1477

## 1. Executive decision

The repository does not currently contain a verified, production-ready durable execution queue and worker platform. It contains a disabled legacy general queue consumer, a separate evaluation consumer with unsafe claim/update behavior, a Redis cache/analytics client (not a demonstrated job queue), in-process DAG orchestration, and runtime classes whose inspected execution behavior is simulated.

**Recommendation:** For the first independent Zoon release, use a PostgreSQL-backed durable task queue on the independent Zoon PostgreSQL database. Implement transactional claims with FOR UPDATE SKIP LOCKED, leases, heartbeat, monotonically increasing fencing generations, idempotency, and a transactional outbox. Run workers as separately deployed server-side services with their own workload identity. Do not run production workers inside Desktop apps or rely on an HTTP request lifecycle. Reassess Redis/BullMQ or Temporal only after measured workload requirements justify the added operational complexity.

This is a target design, not a claim that it exists today. No database schema or migration is created here.

## 2. Repository evidence

### 2.1 Legacy general queue processor

File: src/core/safety/queue-processor.ts
- Imports the generic Supabase client and retains legacy queue/learning logic.
- Exported processQueue() immediately throws ZOON_QUEUE_AUTHORITY_REQUIRED before queue reads or side effects.
- The containment comment identifies missing canonical workload identity, immutable task authority, tenant-scoped repositories, and atomic lease/fencing.
- The legacy body describes judging, experience writes, semantic cache, skill extraction, and feedback operations, but is unreachable through this entrypoint while the guard remains.

**Assessment:** Correctly disabled. Do not remove the guard until canonical worker authority and the complete queue lifecycle are implemented and tested.

### 2.2 Evaluation worker is a separate unsafe consumer

File: src/core/evals/eval-worker.ts
- processEvalJobs() selects one pending run_full_evals row from zoon_background_queue.
- It changes status to running by row ID only, executes runAllEvals(payload.categories), then marks the row completed or failed by ID only.
- No atomic claim, conditional pending-state compare-and-set, lease owner/expiry, heartbeat, fencing token, durable attempt record, idempotency key, verified workload identity, or canonical tenant/project ExecutionContext is visible.
- The payload supplies categories; initial selection/update failures are not handled as a robust worker protocol.

**Assessment:** Not a safe distributed worker. Disable/contain this entrypoint before production use, then migrate it to the same canonical queue service; do not create a separate evaluation queue.

### 2.3 Redis is cache/analytics, not a demonstrated job queue

File: src/lib/redis.ts
- Exposes a singleton ioredis client using REDIS_URL or a localhost default.
- Visible operations are cache get/set and analytics counters/latency lists.
- No producer/consumer protocol, acknowledgement, delayed job, retry/dead-letter, or worker lease implementation is exposed.
- The inspected root package.json does not list ioredis as a dependency despite this import. Local dependency/build verification must reconcile this; do not assume Redis integration currently builds or operates.

**Assessment:** Do not describe Redis as the existing Zoon job queue.

### 2.4 In-process DAG execution and cache

File: src/core/swarm/execution/adaptive-executor.ts
- Builds DAG levels and runs independent agents in parallel.
- Uses process-local LRU cache and in-memory Maps for completed results.
- Cache scope falls back to default_tenant and default_user when state fields are absent; these are not verified authority.
- Timeout uses AbortController, but cancellation depends on downstream code honoring the signal.
- DAG results and shard state are not durable task records and cannot recover an interrupted process.

**Assessment:** Useful in-process orchestration, not a durable queue, lease manager, checkpoint store, or cross-process scheduler.

### 2.5 Runtime engine names exceed verified behavior

Files: src/core/c4/production-runtime-engine.ts, src/core/c4/__tests__/production-runtime-engine.test.ts, src/core/mother-core/client-runtime-host-engine.ts
- C4 creates token-like values in a static Map, uses the existing connection validation service, chooses a random simulated duration, and returns fabricated sample output.
- The inspected C4 path does not launch a microVM/container or execute the requested connector payload in an isolated runtime.
- Its test asserts the simulated SUCCESS/output shape; it does not prove sandbox isolation, vault-backed credentials, resource enforcement, or real external connector execution.
- ClientRuntimeHostEngine parses a package and returns counts of agents/workflows/swarms as a completed execution result; this is not a durable task scheduler or production workflow engine.

**Assessment:** Treat these as prototype/simulation contracts until isolation, connector execution, durable run/task state, and security evidence are real.

### 2.6 Prior queue discovery

The I33 audit records that its tracked-tree inspection did not find a producer for judge_and_record, a tracked schema/migration for zoon_background_queue, a tracked cron route invoking processQueue(), or scheduler configuration in the inspected tree. It also records the fail-closed change to the general queue processor.

This is repository evidence only. External Supabase cron jobs, database triggers, hosting schedules, or resources outside Git were not queried and cannot be ruled out.

## 3. Current capability matrix

| Capability | Evidence | Status |
|---|---|---|
| Durable canonical queue schema | No verified independent Zoon schema/migration | Missing |
| General queue consumer | processQueue() throws authority-required error | Disabled |
| Evaluation consumer | Select/update by row ID; no lease/fencing | Unsafe legacy path |
| Producer and scheduler chain | Not established by tracked evidence reviewed | Unverified |
| Redis job queue | Client shows cache/analytics only | Not implemented here |
| DAG parallel execution | In-process orchestration exists | Runtime-local |
| Durable WorkflowRun/Task ledger | Not established; see I55 | Missing |
| Worker workload identity | No verified canonical implementation | Missing |
| Atomic claim/heartbeat/fencing | No verified implementation | Missing |
| Retry/idempotency/reconciliation | Generic retry lacks durable side-effect protocol | Missing |
| Production sandbox | Inspected engine simulates execution | Not proven |
| Dead-letter/poison handling | No verified implementation | Missing |

## 4. Required target architecture

### 4.1 One durable queue on independent Zoon PostgreSQL

Use the independent Zoon PostgreSQL database approved in B1/B2. Never create queue tables in Remony or use the currently connected Remony project.

Canonical task records should include: task type and ID; immutable organization/project/tenant ownership; server-derived initiating principal; worker audience and capability set; optional parent WorkflowRun/node; immutable workflow/artifact/dependency/policy/runtime pins; payload schema/version and protected payload reference plus digest; deterministic task key and idempotency key; priority/availability; attempt budget; lifecycle status and state version; lease owner/expiry/heartbeat/fencing generation; result/error reference; reconciliation state; timestamps and audit/trace linkage.

Keep large payloads and checkpoints in access-controlled object storage with integrity digests. Keep authoritative lifecycle state and transactional metadata in PostgreSQL. Do not put connector secrets or unrestricted customer data in queue payloads.

### 4.2 State machine and atomic ownership

Define a constrained lifecycle such as queued → leased → running → succeeded, with explicit retry_wait, unknown_outcome, reconciling, failed, cancelled, and dead_letter paths.

Claim work in a short transaction using SELECT ... FOR UPDATE SKIP LOCKED (or an equivalent proven primitive), then atomically assign worker, lease expiry, and a newly incremented fencing generation. Enforce eligibility, tenant/project scope, schedule time, attempt budget, and revocation/entitlement policy.

Heartbeat, checkpoint, completion, failure, and acknowledgement must require the current worker and fencing generation. A stale worker must not commit after lease expiry/reassignment. Lease expiry removes the worker's authority to mutate task state; it does not prove an external operation stopped.

### 4.3 Separate identities and task authority

Keep User Identity (human initiator/approver), Device Identity (registered Desktop), Worker Identity (registered service principal), and Task Capability (short-lived, audience-bound grant) distinct.

The worker authenticates as itself. The server reconstructs immutable ExecutionContext from canonical records; payload userId/tenantId/projectId/permissions are never trusted. A task grant binds task, tenant/project, worker audience, allowed capabilities, artifact/action digest, expiry, and revocation/version. Recheck authorization, connector status, entitlement, and revocation before each consequential side effect.

### 4.4 Transactional outbox and idempotent effects

Create workflow/task state and its outbox event in one PostgreSQL transaction. Dispatch outbox records with retry-safe acknowledgement; consumers deduplicate by stable idempotency key.

For external effects, use target-system idempotency where supported; persist exact request/action digest and attempt; classify operations as read-only, idempotent write, or non-idempotent/irreversible. A timeout/disconnect with uncertain remote completion becomes UNKNOWN_OUTCOME and must be reconciled before retry. Promise timeout or worker death does not cancel a remote action.

### 4.5 Worker deployment boundary

Run workers as independent server-side services/processes with controlled scaling and shutdown. Do not embed durable workers in Developer Desktop, Business Desktop, browser tabs, Next.js request handlers, or a user's local machine. Desktop submits commands and observes progress; it is not queue authority or an always-on worker.

For customer on-premises deployments, use a separately registered customer-side connector/worker gateway that initiates outbound connections and receives only scoped tasks.

### 4.6 Retry, poison messages, backpressure, and recovery

- Retry only transient failures and only when the operation is idempotent or reconciled; use bounded exponential backoff with jitter.
- Route invalid schema, permanent authorization failures, exhausted retries, and unreconcilable tasks to dead-letter with reason and audit evidence.
- Enforce per-tenant concurrency quotas, global worker limits, queue-age thresholds, and admission control.
- Graceful shutdown stops claiming, records safe checkpoints, and releases or allows leases to expire.
- Persist checkpoints with monotonic versions and immutable run pins.
- Define backup/restore, point-in-time recovery, and replay procedures before production.

## 5. PostgreSQL vs Redis/BullMQ vs Temporal

**Initial choice: PostgreSQL-backed queue.** It keeps canonical workflow/task state, tenant ownership, authorization metadata, leases, and transactional outbox in one consistency boundary and avoids a second mandatory state system before workload measurement.

Redis/BullMQ may later serve as a delivery/throughput layer if metrics show PostgreSQL queue contention or latency. PostgreSQL remains source of truth for task ownership, workflow state, audit, and business transactions; delivery must be recoverable from the database.

Evaluate Temporal only if durable long-running orchestration, timers, complex compensation, high-volume workflow histories, and operational requirements justify its server/programming model. Do not add it merely because the product has workflows. Never operate two competing authoritative queues.

## 6. Acceptance tests before enabling workers

1. Two workers race for one task; exactly one obtains the lease.
2. Two tenants enqueue tasks; neither worker/repository can read or mutate the other tenant's task.
3. Forged payload identity/scope fields do not change server-derived ExecutionContext.
4. After lease expiry and reassignment, the stale fencing token cannot heartbeat, checkpoint, complete, or fail the task.
5. Crashes before, during, and after an external side effect recover without duplicate irreversible action.
6. Repeated producer commands/outbox delivery create one logical task/effect.
7. Revocation/entitlement removal between claim and side effect blocks the action.
8. Retry policy excludes permanent errors, HITL actions, and unknown outcomes without reconciliation.
9. Poison messages reach dead-letter without infinite retry.
10. Backpressure enforces tenant and global concurrency limits.
11. Graceful shutdown/restart resumes from durable checkpoints.
12. Restore/replay preserves run/task pins, idempotency, audit order, and lease safety.
13. Worker credentials cannot access unrelated schemas, tenants, or administrative APIs.
14. Queue state, audit, and outbox records commit atomically.

## 7. Operational metrics and alerts

Track queue depth and oldest age globally/per tenant; enqueue-to-claim and claim-to-start latency; task duration by type/worker pool; active leases, missed heartbeats, expirations and stale-fence rejections; retries, dead-letter volume, unknown outcomes and reconciliation duration; outbox backlog/delivery lag/duplicates; tenant concurrency/throttling; worker saturation/failures/restarts; revocation propagation; graceful shutdown; and database pool saturation.

Alert on growing oldest-task age, repeated lease expiry, stale worker mutation attempts, outbox backlog growth, dead-letter spikes, and sustained tenant-specific failure.

## 8. Implementation sequence

1. Complete local source/callsite/configuration inventory, including execution of the AST persistence scanner and owner-supplied external scheduler inventory.
2. Keep processQueue() fail-closed and disable/contain the evaluation worker until canonical worker protocol replaces it.
3. Finalize queue/task contracts alongside I44/I45 identity/repository contracts and I55 WorkflowRun/Task contracts.
4. After B0 is genuinely closed and the owner explicitly approves B1, create the independent Zoon PostgreSQL project. No queue DDL before that approval.
5. In B2, create versioned migrations for task/run/outbox/lease/audit records, constraints, indexes, and RLS/security boundaries on the new Zoon project only.
6. Implement repositories, claim/heartbeat/complete APIs, workload identity, task grants, dispatcher, and one worker service.
7. Migrate one low-risk internal task type first; prove crash/retry/reconciliation and tenant isolation before customer-facing side effects.
8. Add production sandbox/connector execution only after real isolation and secret-boundary evidence exists.

## 9. Verification limits and change record

- Targeted GitHub source/configuration inspection at the stated base HEAD and prior I33/I55 audit evidence.
- No local scanner, test suite, typecheck, lint, build, CI workflow, or worker process was executed.
- No live database, Redis instance, scheduler, hosting configuration, or external Supabase cron/trigger was queried.
- No runtime source, package dependency, SQL, migration, database, Supabase project, environment file, saved connection, secret, credential, Remony resource, or Neon test setup was changed.
- No merge or deployment occurred.

## 10. B0 impact

B0 remains **OPEN**. The general legacy queue is fail-closed, but the evaluation worker remains an unsafe legacy consumer; producer/scheduler discovery is incomplete; canonical workload identity, PostgreSQL queue/lease protocol, task-scoped authority, durable retry/reconciliation, and real runtime isolation are not implemented or verified.

Do not create or apply queue migrations before the independent Zoon project is explicitly approved for B1 and available.