# I55 — Workflow Version Pinning, Run/Task Durability, Retry, and Resume Audit

**Track:** A15 / independent Zoon identity and persistence  
**Status:** Targeted source audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** WorkflowDefinition → WorkflowRun → WorkflowNode/Task lifecycle, immutable version pinning, retry/idempotency, worker interruption, resume, state persistence, and artifact update/revocation interaction.

## Executive decision

Preserve the approved execution model:

- `WorkflowDefinition` is the editable/publishable definition.
- `WorkflowRun` is one immutable execution snapshot with mutable lifecycle state.
- A run creates zero, one, or many independently tracked `WorkflowNode` / task records.
- Ad-hoc tasks may exist independently of a workflow run.
- A worker lease is temporary ownership of a task, not ownership of the task itself.
- Every run and task must pin the exact workflow release, artifact digest, dependency lock, runtime contract, and policy/action snapshot it uses.

A workflow update must never mutate an existing run. A worker disconnect must not imply that an external side effect stopped. Resume must continue from durable committed checkpoints and must not replay a completed non-idempotent side effect without an idempotency/reconciliation protocol.

This report does not change runtime behavior or claim that the persistence model is already implemented.

## Repository evidence

### 1. Execution ingress remains deliberately disabled

- `src/app/api/zoon/pipelines/run/route.ts` returns HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`.
- `src/app/api/zoon/functions/run/route.ts` returns the same fail-closed class of response.
- These routes are containment, not a functioning canonical execution ingress. Do not reconnect legacy execution before the canonical identity, scope, entitlement, and resource-ownership factory exists.

### 2. StateManager has an incomplete and unsafe persistence shape

In `src/core/execution/state-manager.ts`:

- The Supabase client is constructed directly from Zoon environment variables and the module has `@ts-nocheck`.
- `saveState`, `finalizeSession`, and `updateAndSave` throw `ZOON_STATE_WRITE_AUTHORITY_REQUIRED` before their legacy write code.
- `loadState(sessionId)` reads by session ID alone and returns the stored JSON without a verified ExecutionContext or scope predicate.
- `getLatestSession(userId)` uses a caller-supplied user ID as its filter and has no verified context or organization/project predicate.
- Errors are converted to `null`, which can conflate missing state with storage/authorization failure.
- The legacy row stores a serialized whole state object and mutable fields, without visible optimistic version/CAS, event sequence, immutable run snapshot, or task-level checkpoints.

The fail-closed write throws are a useful containment control. The read methods must remain unavailable to untrusted callers until context-scoped repositories replace them.

### 3. Workflow validator validates graph shape, not release identity

`src/core/orchestration/workflow-validator.ts` validates graph structure, cycles, depth, fan-out, and some handoff warnings. It does not establish that referenced Agents/Skills/Tools/Workflows resolve to immutable published releases or that the dependency graph is pinned to exact digests. A valid graph is not a certified executable release.

The validator should become one stage in a publication pipeline, followed by dependency resolution/locking, policy and capability checks, package digest generation, and certification.

### 4. Retry helper can duplicate side effects

`src/core/execution/retry-logic.ts` retries an arbitrary callback based on a generic retry preset. It has no operation idempotency key, side-effect classification, durable attempt record, or reconciliation hook.

`src/core/execution/tool-executor.ts` wraps execution in `Promise.race` for timeout, but does not abort or cancel the underlying callback. If the timeout wins, the external operation may continue while a retry starts. This can create duplicate writes, payments, emails, approvals, or connector actions.

Required behavior:
- Default to no retry for non-idempotent side effects.
- Retry only operations declared idempotent or protected by a stable idempotency key.
- Persist attempt number, operation key, request/action digest, worker lease, outcome, and reconciliation state.
- Treat timeout as `UNKNOWN_OUTCOME` when the remote side effect may still be running; query/reconcile before retry.
- Cancellation must be cooperative and propagated to the connector/worker; Promise.race alone is not cancellation.
- Human approvals and irreversible actions must never be blindly retried.

### 5. Swarm execution still carries unsafe fallback/cache semantics

`src/core/swarm/execution/adaptive-executor.ts` derives an LRU cache key from tenant/user fields on the state and falls back to `default_tenant` and `default_user`. These are not verified authority. The cache key also does not include immutable agent release digest, dependency lock, policy version, or runtime version. Cached results can therefore be stale across a release or authorization change even if the user/tenant portion appears to match.

The shard state is derived from a mutable parent state and completed result map. This is orchestration convenience, not a durable task ledger. The runtime must pass server-created context and immutable execution pins separately from serialized state.

### 6. Existing runtime/deployment contracts describe policy but not durable run semantics

`src/core/mother-core/runtime-deployment-contract.ts` describes product manifests, signed deployment packages, runtime nodes, and three revocation modes:
- developer suspension;
- product entitlement revocation;
- security emergency revocation.

This distinction is valuable and should be retained. However, the inspected revocation state uses static Maps and does not itself establish a durable event history, delivery acknowledgements, or a persisted per-run stop/resume decision. The policy modes must be connected to durable Mother Core and Execution Plane records.

`src/core/mother-core/client-runtime-host-engine.ts` evaluates client runtime policy and records telemetry through the sovereign store, but its execution output is a simulation rather than a durable WorkflowRun/Task lifecycle.

## Required canonical lifecycle

### A. Publish and pin

At publish time, create an immutable release containing:
- workflow ID and semantic version;
- canonical definition digest;
- exact Agent, Skill, Tool, sub-workflow, and connector contract release digests;
- dependency lock digest;
- required capability set and data classifications;
- runtime compatibility range and pinned runtime contract version;
- policy baseline and certification envelope reference.

Same workflow identity + version + different digest must be rejected. A correction requires a new version.

### B. Create a run

The server creates a WorkflowRun from a verified ExecutionContext and an explicit published release. It snapshots:
- run ID, organization/project/tenant scope;
- workflow release ID/version/digest;
- dependency lock digest and all resolved artifact digests;
- runtime contract and policy versions;
- actor/service principal and bounded execution audience;
- input reference/digest (not secrets in plaintext);
- approval/action envelope hashes;
- idempotency key and request correlation ID.

A client may request a workflow ID/version, but cannot assert its own scope, entitlement, resolved dependencies, or authorization.

### C. Materialize tasks and nodes

Each WorkflowNode/Task is created with:
- parent run ID (nullable for ad-hoc task);
- node/task identity and deterministic execution key;
- pinned artifact and dependency digest references;
- input/output schema versions and payload references;
- state version/sequence;
- attempt counter and idempotency key;
- capability/action grant and delegated worker audience;
- lease state and timestamps;
- checkpoint and external operation reconciliation state.

Use a unique constraint for the deterministic task key within a run. A repeated orchestration command must return the same task rather than spawn duplicates.

### D. Lease and execute

Workers claim ready tasks using an atomic database transaction and `FOR UPDATE SKIP LOCKED` (or an equivalent proven queue primitive). A lease contains owner, expiry, heartbeat, attempt, and fencing token.

Every state-changing worker write must compare the current lease/fencing token and task state version. A worker with an expired lease cannot commit after a newer worker has claimed the task.

A lease expiry means the worker may have disconnected; it does not prove that an external process or connector operation stopped.

### E. Checkpoint, retry, and resume

- Persist state transitions and checkpoints transactionally.
- Record external side-effect intent before dispatch, using an outbox or equivalent durable handoff.
- Record remote operation ID and outcome after dispatch.
- Resume from the last committed checkpoint, not by replaying the whole Workflow.
- For an uncertain remote outcome, reconcile with the provider using the idempotency key/operation ID before another dispatch.
- Use bounded retries by error class and operation safety classification.
- A completed node remains completed; a failed node may be retried only under its retry contract.
- A manual resume creates an auditable resume command and preserves the original run snapshot.

### F. Update and revocation

- New workflow release: affects new runs and explicitly selected rollout targets only.
- Existing runs: remain pinned to the original release and dependencies.
- Developer suspension: block new publication/build according to policy; do not automatically destroy existing customer runs.
- Commercial entitlement revocation: block new install/activation/run according to license contract; existing runs follow explicit continuation policy.
- Security emergency revocation: can stop affected active runs, but must identify exact artifact digest, scope, incident, reason, authority, and action taken.
- Revocation propagation and offline clients need bounded freshness and explicit fail-closed behavior when freshness expires.

## Proposed B2 persistence model

Within the single independent Zoon PostgreSQL topology from I53, use conceptual records:

- `developer.workflow_definition`
- `developer.workflow_release`
- `developer.workflow_dependency_lock`
- `execution.workflow_run`
- `execution.workflow_run_artifact_pin`
- `execution.workflow_node_run`
- `execution.task`
- `execution.task_attempt`
- `execution.task_lease`
- `execution.task_checkpoint`
- `execution.external_operation`
- `execution.execution_event`
- `execution.execution_outbox`
- `execution.run_resume_command`
- `execution.run_stop_decision`
- `audit.execution_authorization_decision`

Required controls:
- unique immutable release identity + version + digest;
- foreign keys to exact release records, not mutable draft rows;
- unique run-scoped deterministic node/task key;
- unique idempotency key scoped to actor/tenant/operation;
- append-only execution event and audit history;
- optimistic concurrency via state version/sequence;
- atomic lease claim/renew/release with fencing token;
- transactionally coupled state update + outbox insert;
- exact tenant/project predicates in every repository query;
- RLS as defense in depth, not as a replacement for server authorization;
- payload and checkpoint storage separated from metadata, with encryption/retention policy.

## Acceptance tests before enabling production execution

1. Publish Workflow v1, start Run A, publish v2, and prove Run A continues using v1 and its exact dependencies.
2. Start Run B after v2 publication and prove it resolves v2 only when the caller is authorized and rollout policy allows it.
3. Mutate the draft after publication and prove the published digest and Run A are unchanged.
4. Attempt to republish the same version with a different digest and prove rejection.
5. Two workers race to claim one task; exactly one lease/fencing token wins.
6. Worker A's lease expires and Worker B claims the task; A cannot commit using its stale fencing token.
7. Simulate worker disconnect while the external connector continues; the system records unknown outcome and does not blindly redispatch.
8. Simulate timeout after a remote side effect; retry reconciles using the same idempotency key and does not duplicate the action.
9. Resume from a checkpoint after process restart; completed tasks are not re-executed.
10. Repeated resume/publish/spawn commands are idempotent.
11. Cross-organization/project callers cannot read, resume, cancel, or inspect another organization's run/task.
12. Emergency revocation stops only the affected artifact digest and follows an auditable active-run policy.
13. Entitlement expiry/revocation blocks new runs even when a Desktop cache contains an older token.
14. Storage/database outage is surfaced as an authority/storage error, not converted into a false empty run or successful resume.

## Recommended implementation sequence

1. Freeze the immutable workflow release and dependency-lock contract; reuse the I54 certified artifact release envelope.
2. Define WorkflowRun/Node/Task/Attempt/Lease/Checkpoint state machines and transition invariants.
3. Implement context-scoped repositories against the new independent Zoon database after B1/B2 approval.
4. Implement transactional task materialization, outbox, SKIP LOCKED leasing, fencing tokens, and optimistic concurrency.
5. Replace generic retry with operation-aware idempotency and remote outcome reconciliation.
6. Integrate revocation modes with exact artifact/run pins and durable audit.
7. Enable execution ingress only after two-organization/two-project isolation, worker-race, crash-resume, and duplicate-side-effect tests pass.

## Evidence limitations and change boundary

This is a targeted inspection of the source files named above at the Track A branch. It is not a full repository-wide call graph or runtime trace. Existing tests were not executed. **No scanner, test suite, typecheck, lint, build, or CI workflow was run** during this review.

This report is documentation only. No runtime source, package dependency, SQL, migration, database, Supabase project, environment variable, saved connection, credential, customer data, or Neon test setup was changed. No merge or deployment was performed. B0 remains OPEN.
