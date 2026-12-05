# ZOON Track A15-I33 — Queue Producer, Scheduler, and Worker Containment

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **LEGACY QUEUE WORKER FAIL-CLOSED / PRODUCER AND SCHEDULER NOT FOUND IN TRACKED REPOSITORY**
Execution class: **Source inventory plus fail-closed runtime containment; no database operations**

## 1. Executive result

The tracked repository contains a legacy queue consumer in `src/core/safety/queue-processor.ts`, but the targeted repository inventory did not locate:
- a producer inserting `judge_and_record` into `zoon_background_queue`;
- a tracked schema or migration defining `zoon_background_queue`;
- a tracked cron API route or scheduled job invoking `processQueue()`;
- a tracked Vercel, Supabase Edge Function, GitHub Actions, Netlify, Render, or Railway scheduler configuration.

This does not prove that no external scheduler or database-side trigger exists. It means the repository does not currently provide enough evidence to operate the worker safely or establish its lifecycle.

**Runtime containment applied:** `processQueue()` now throws `ZOON_QUEUE_AUTHORITY_REQUIRED` immediately, before creating a database client operation, reading tasks, changing status, or triggering memory/learning side effects.

## 2. Evidence reviewed

- Full tracked Git tree at the inspected branch HEAD.
- All tracked `.sql` and `.prisma` files returned by the repository tree; no occurrence of `zoon_background_queue`, `judge_and_record`, `pg_cron`, or queue enqueue operations was found in those files.
- `package.json`: scripts include dev/build/start/lint and the Zoon database-boundary check; no queue/cron worker command is defined.
- Tracked scheduler configuration paths: no `vercel.json`, `.github/workflows/*`, `supabase/functions/*`, `netlify.toml`, `render.yaml`, or equivalent scheduler file was found in the inspected tree.
- `src/core/safety/queue-processor.ts`, `judge-service.ts`, `feedback-loop.ts`, and `webhooks/trigger-agent.ts`.
- Targeted GitHub code-search queries for queue table/task identifiers and enqueue patterns returned no indexed results. GitHub code-search indexing is not a substitute for a complete local content scan.

## 3. Worker behavior before containment

The old worker:
1. Queried pending tasks created in the last 20 seconds.
2. Marked older pending tasks failed globally.
3. Selected up to ten tasks without tenant/project scope.
4. Updated each selected task to processing by ID only; no atomic claim, lease owner, fencing token, or conditional status transition.
5. Read `userId`, `sessionId`, `agentName`, `domain`, and content from `task.payload`.
6. Wrote experiences using payload-supplied user/session IDs.
7. Read session trace by session_id only.
8. Inserted semantic response cache and auto-extracted skills without visible tenant/project scope.
9. Called FeedbackLoop on low scores, which could update agent routing rules.
10. Marked task done/failed by ID only, with no lease-token compare-and-set.

These operations could not establish the tenant or actor authority of a task and could race across multiple worker instances.

## 4. Feedback and auto-learning boundary

The inspected `FeedbackLoopService` constructs a direct Supabase service-role client and:
- reads experiences by agent_name only;
- reads agent configuration by agent_key only;
- records a fabricated all-zero user ID as actor;
- updates `zoon_agents` by agent_key only;
- applies LLM-generated routing changes directly instead of creating an approval-bound proposal.

The queue's automatic skill extraction also queries and inserts skills without a visible tenant/project ownership predicate.

The worker containment prevents these side effects from being reached through `processQueue()`. It does not prove that no other caller invokes `FeedbackLoopService` or the helper paths directly; their public callsites still require a separate repository-wide call graph review. Do not treat an LLM quality verdict as authorization.

## 5. Trigger contract

`triggerZoonAgent(userId, prompt)` sends caller-supplied `userId` in the JSON body to `POST /api/zoon`, and conditionally adds a static `x-internal-key`. The route is already fail-closed with 503, but the trigger's future contract remains invalid:
- no workload identity;
- no signed/delegated task authorization;
- no immutable tenant/project ownership;
- no idempotency key;
- no durable task state or grant version.

Do not re-enable this trigger by simply restoring the HTTP route. It must be redesigned around a registered workload principal and a server-authorized task submission.

## 6. Current containment change

File changed:
- `src/core/safety/queue-processor.ts`

New behavior:
- `processQueue()` immediately throws `ZOON_QUEUE_AUTHORITY_REQUIRED`.
- No Supabase query, queue status update, Judge call, experience write, semantic cache write, skill insert, or feedback-loop call can occur through this entrypoint.
- The legacy implementation remains in Git history for future replacement, not as an approved runtime path.

This is an intentional availability reduction for an unproven background worker. It is safer to surface a clear disabled error than to report a false successful empty result or mutate cross-tenant data.

## 7. Requirements before re-enablement

1. Identify and document every producer, cron invocation, database function/trigger and external scheduler.
2. Define the durable queue schema with immutable organization/project/tenant ownership, initiating principal, workload identity, payload reference, pinned artifact/version, idempotency key and status.
3. Implement atomic claim/lease, heartbeat, expiry, fencing token, retry and idempotency.
4. Verify worker workload identity and reconstruct a task-scoped immutable ExecutionContext from canonical records; never trust payload userId/tenantId.
5. Scope all experience, cache, skill, trace and memory writes to the task context with RLS.
6. Change FeedbackLoop to produce a versioned proposal; apply it only through a separate permissioned approval and audit workflow.
7. Add tests for cross-tenant queue isolation, forged payload IDs, duplicate workers, lease expiry, stale fencing tokens, retry idempotency, revocation during execution, and no side effects when authority is absent.
8. Run tests, typecheck, lint, build and the repository boundary guard in a real local/CI environment.

## 8. Verification and limits

- The code update was committed to the independent Track A branch.
- The source-level diff was not executed locally in this pass.
- No tests, typecheck, lint, build, workflow, or runtime worker invocation was executed.
- No live Supabase database, cron service, hosting configuration, or external scheduler was queried.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 9. B0 impact

B0 remains **OPEN**. The legacy worker is now explicitly disabled, but queue producer/scheduler discovery, canonical identity, RLS, tenant-scoped repositories, workload identity, lease protocol, credential rotation/provider audit, and automated verification remain outstanding.

Do not create or apply migrations until the independent Zoon Supabase project (B1) is explicitly approved and available.
