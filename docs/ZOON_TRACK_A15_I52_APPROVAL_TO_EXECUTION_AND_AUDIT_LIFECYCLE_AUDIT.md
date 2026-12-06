# Zoon Track A15 — I52 Approval-to-Execution and Audit Lifecycle Boundary Audit

**Status:** Targeted source inspection; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inspected baseline:** `aaaddab5a19ed44da2173b31ea54703cc5a6ef19`  
**Scope:** Mother Core approval service/event service, legacy Approval Center, HITL evaluator, execution-context contract, revocation checker, and approval/resume API boundary.

## 1. Executive decision

The codebase contains useful governance concepts—especially the rule that graph-level HITL can only make execution stricter than the Core policy floor, and a branded ExecutionContext contract that explicitly warns it is not itself runtime authority. However, the inspected approval and execution path is **not yet a complete, durable, authoritative approval-to-execution lifecycle**.

The current state is mixed:
- Some legacy approval UI writes directly from the browser to a generic Supabase client.
- Mother Core approval service has server-boundary guards, but those guards currently throw and disable reads/mutations until canonical server authorization exists.
- The legacy HITL approval route returns HTTP 503 fail-closed.
- Mother Core approval updates and event logging are separate writes rather than one atomic transaction.
- The actor identifier passed into approval update methods is a caller-supplied string parameter, not demonstrably derived from a verified ExecutionContext in the inspected service.
- The event service describes an append-only timeline, but logging failures are swallowed and do not stop the approval mutation.
- Revocation checking consumes a caller-supplied in-memory Map; the inspected contract does not establish a durable, current revocation source at execution/resume time.

Therefore no approval in the inspected legacy flow should be treated as proof that a particular immutable workflow version was authorized and then executed exactly once.

## 2. Positive architectural controls to preserve

### 2.1 Core policy safety floor

`src/core/orchestration/hitl-evaluator.ts` correctly expresses an important invariant: a workflow graph cannot remove an approval requirement imposed by Core policy. If Core policy or the graph requires HITL, the evaluator returns `BLOCK_WAIT_FOR_APPROVAL`; direct execution is allowed only when neither requires approval.

Preserve this as a pure policy evaluator, but do not mistake its boolean input (`hasGraphApprovalNode`) for a persisted approval record or runtime authorization.

### 2.2 ExecutionContext contract

`src/core/security/execution-context-contract.ts` defines a useful server-issued context shape containing:
- authenticated human principal and auth project reference;
- organization/project/tenant scope;
- membership IDs and membership versions;
- role and permission keys;
- entitlement assignment evidence and versions;
- capability, policy version, audience, correlation ID, issue/expiry times.

Its comments correctly state that the brand is compile-time only and that the file does not authenticate, resolve membership, grant permissions, or mint a runtime context. A future server-only authority factory is still required. Preserve this distinction: no API body, header, cookie, worker payload, or caller-created TenantContext can be accepted as an ExecutionContext.

### 2.3 Fail-closed legacy route containment

`src/app/api/zoon/hitl-approve/route.ts` returns HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`. This is safer than allowing the legacy browser path to resume privileged work before canonical identity and authorization exist. Do not remove the guard until the replacement path is implemented and tested.

## 3. Findings and risks

### I52-01 — Legacy ApprovalCenter directly mutates the database from the browser

`src/components/zoon-os/ApprovalCenter.tsx` imports the generic `supabase` client, subscribes to `zoon_pending_approvals`, reads pending rows directly, and updates the approval status directly from the browser. On approval it then calls a resume API.

Problems:
- the generic client is not a canonical Zoon authorization service;
- the UI does not prove that the logged-in human is the assigned approver for the organization/project/resource;
- status update and resume are separate operations;
- the UI shows a success toast after the resume request without validating the response body/status;
- local UI filtering is not an authorization boundary.

The route currently fails closed, which limits this old flow, but the component remains an unsafe legacy path if the endpoint is later reopened without replacing the direct writes.

**Required target:** ApprovalCenter calls one authenticated server command endpoint. Server derives principal and scope, verifies assignment/delegation, validates request state/version and approval policy, commits the decision and event atomically, then emits an outbox event for the execution coordinator. The browser never updates approval rows directly and never directly resumes a run.

### I52-02 — Mother Core approval service accepts actor ID as a parameter

`approvalService.updateBusinessNeedStatus(approvalId, status, actorId)` and `updateConnectionStatus(..., actorId)` accept actor ID as ordinary method input. The inspected methods do not resolve the actor from a verified server session or ExecutionContext.

A string parameter is attribution data, not proof of identity or authority.

**Required target:** server command handler obtains an unforgeable server-issued ExecutionContext, verifies its audience, expiry, membership/role/permission/entitlement versions, and binds the actor ID from its principal. Do not accept actor ID from the request body as authoritative.

### I52-03 — Approval update and audit event are not atomic

Mother Core approval methods:
1. update the approval row;
2. then call `logMCEvent` separately.

The event service catches a database error, logs it to console, and returns without throwing. The approval can therefore succeed while the required audit event is absent. This violates the intended invariant that a privileged decision and its audit evidence commit together.

**Required target:** one database transaction/RPC or server repository unit of work writes:
- approval state transition;
- immutable decision event;
- audit/outbox event;
- resulting run-gate state transition where appropriate.

If the transaction cannot write its mandatory audit record, the decision must not commit. External notifications and execution dispatch happen after commit through a transactional outbox; they are retryable and idempotent.

### I52-04 — Approval state transitions are not compare-and-swap guarded

The inspected service updates by approval ID but does not include an expected current status/version predicate. Concurrent approvers or retries could race, overwrite decisions, or produce duplicated side effects. The methods do not visibly enforce one-way state transition rules or idempotency.

**Required target:** approval row has a monotonic version and explicit state machine. A decision command supplies an idempotency key and expected version; transaction checks current state is PENDING and version matches, inserts one immutable decision event, increments version, and rejects stale/duplicate conflicting decisions. Define revocation/expiry behavior explicitly.

### I52-05 — Approval is not cryptographically/structurally bound to the exact action

The inspected approval service records capability/system name and broad connection type, while the legacy ApprovalCenter displays function name and arbitrary parameters. The inspected approval path does not demonstrate a binding to:
- exact organization/project and resource;
- exact workflow definition ID and immutable version;
- exact WorkflowRun or node/action;
- normalized action parameters or payload hash;
- policy version and effective governance hash;
- connector instance/version and permitted entity/operation;
- approval expiry and single-use execution nonce.

This creates a risk that an approval for one action could be reused for a modified payload, different workflow version, or different connector scope.

**Required target:** approval request contains a canonical immutable action envelope. Hash a deterministic canonical representation containing scope, run/node/action, workflow version, policy version, effective governance hash, connector/version, operation/entity scope, and normalized parameters. Approval decision references that exact envelope hash. Any material change invalidates the approval and requires a new request.

### I52-06 — Revocation check is only as authoritative as the supplied Map

`RevocationChecker.evaluate` is a pure helper over a caller-supplied `Map`. It is useful for deterministic unit tests, but it does not itself query an authoritative revocation repository or prove freshness. An empty or stale map allows the references through.

**Required target:** immediately before dispatch and again before resuming a paused run, load pinned component/workflow/policy/connector references from a trusted server-side repository. Fail closed if the registry is unavailable or its version/freshness cannot be established. Persist the revocation snapshot/version used in the run decision.

### I52-07 — Approval-to-resume API is unavailable by design

`src/app/api/zoon/hitl-approve/route.ts` currently returns 503. No approval/resume action can be claimed as operational through this route. The legacy ApprovalCenter's success toast is not evidence of a successful resume.

**Required target:** implement a single server-owned decision command followed by a durable outbox event. A worker consumes the outbox event idempotently, reloads the run checkpoint, verifies the same immutable approval envelope and pinned versions, checks revocation and current entitlements, and resumes from the checkpoint. It must not create a fresh run or silently substitute a newer workflow version.

## 4. Canonical approval and execution lifecycle

Recommended state model:

```text
WorkflowDefinition@version published
        |
        v
WorkflowRun created with pinned workflow/policy/component/connector versions
        |
        v
Node/action reaches approval gate
        |
        v
Server creates immutable ApprovalRequest + action-envelope hash
        |
        v
Human approver authenticated and assignment/authority verified
        |
        v
Atomic decision transaction:
  approval decision + append-only event + outbox event
        |
        +---- REJECTED / EXPIRED / REVOKED -> run remains blocked or terminates by policy
        |
        v APPROVED
Worker consumes outbox idempotently
        |
        v
Re-check scope, expiry, entitlement, policy and revocations
        |
        v
Resume exact checkpoint and exact pinned action
        |
        v
Record node/task result, external side-effect reference, evidence and audit
```

A changed action payload, changed connector scope, changed policy, revoked component, expired approval, or changed workflow version must block resume and require a new approval where applicable.

## 5. Proposed logical persistence records

These are logical target records, not approved SQL and not a request to create them before B1/B2.

| Record | Purpose | Critical invariants |
|---|---|---|
| `workflow_definitions` / `workflow_versions` | Published workflow identity and immutable versions | Unique version; immutable published content/hash |
| `workflow_runs` | Execution instance | Organization/project scope; pinned workflow and policy versions |
| `workflow_run_checkpoints` | Durable resume state | Run/node/version binding; monotonic checkpoint sequence |
| `approval_requests` | Request for human decision | Immutable action envelope and hash; expiry; assigned approver policy |
| `approval_assignments` | Who may decide | Scope, role/delegation, validity interval, version |
| `approval_decisions` | Approved/rejected decision | Verified actor, decision time, reason, expected version, idempotency |
| `approval_events` | Append-only lifecycle | No update/delete by application roles; transactionally written |
| `execution_outbox` | Reliable dispatch/resume | Unique event key; retry count; delivery status; idempotent consumer |
| `execution_attempts` | Each dispatch/resume attempt | Run/node/checkpoint, lease, worker identity, outcome |
| `execution_evidence` | Verifiable result evidence | Provenance, hashes, artifact references, retention and access policy |
| `revocation_records` | Revocation of pinned versions | Immutable revocation event and registry version |
| `authorization_decision_audit` | Why a command was allowed/denied | Principal, scope, permission, entitlement/policy versions, correlation ID |

All tenant-owned rows require server-derived organization/project scope and tenant-scoped repository predicates plus database constraints/policies. Do not trust scope values supplied by the browser.

## 6. Separation of Business Domain and Execution Data Plane

Business Domain owns:
- policy and process definitions and versions;
- approval policy and approval requests/decisions;
- business-object/concept/mapping definitions;
- owner acceptance and evidence requirements;
- references to the approved workflow version.

Execution Data Plane owns:
- WorkflowRun, WorkflowNode/Task state;
- leases, worker attempts, queue state and checkpoints;
- node execution outputs and runtime events;
- connector invocation attempts and idempotency results.

Link them with immutable IDs and version references, not duplicated state. A Business Domain process version should reference a pinned workflow definition/version. The WorkflowRun should carry the source business process version and approval envelope reference. The approval decision must not directly mutate task rows from the browser.

Customer ERP systems such as Oracle remain the system of record for their business records. Zoon stores the connector control metadata, approved operation scope, execution references, and only the minimum authorized evidence needed for audit.

## 7. Implementation order

1. Keep legacy browser approval mutations and HITL resume route fail-closed.
2. Finish canonical identity/ExecutionContext authority factory and membership/permission/entitlement repositories.
3. Define immutable approval envelope, approval state machine, action hash, expiry, assignment and idempotency contracts.
4. Define transaction + outbox repository contracts and server-only decision/resume API.
5. Close B0 with actual local scanner/strict guard/tests/typecheck/build and owner credential rotation/review evidence.
6. After explicit owner approval, create independent Zoon database (B1).
7. In B2, create SQL schema, constraints, grants, RLS, transaction functions/outbox and integration tests on the independent Zoon DB only.
8. In B3, migrate Business Domain and approval services to server-owned repositories; no browser direct DB mutations.
9. Add execution coordinator/outbox consumer and durable checkpoint resume; prove exactly-once effect semantics where supported, otherwise idempotent at-least-once delivery with external reconciliation.
10. Add Oracle connector execution only after the connector gateway, customer-side security and approval binding are implemented.

## 8. Acceptance tests

- An unassigned user cannot approve, even if they know the approval ID.
- A user in Organization A cannot view or decide Organization B approvals.
- Caller-supplied actor, tenant, organization, project, or approver role is ignored as authority.
- Approval for action hash A cannot authorize modified action hash B.
- Approval for workflow version 4 cannot resume version 5.
- Concurrent approve/reject requests produce one committed decision; stale retries return a conflict.
- Failure to write the immutable approval event aborts the decision transaction.
- Outbox delivery can be retried without duplicate external side effects.
- Revocation after approval but before resume blocks execution.
- Expired approval, stale entitlement, unavailable authority repository, or stale revocation snapshot blocks resume.
- Resume uses the exact persisted checkpoint and pinned workflow/component/connector versions.
- UI never reports execution success unless the server confirms the run/node reached a verified terminal state.
- Two organizations and multiple projects remain isolated under concurrent approval and execution.

## 9. Verification limits

This report is based on GitHub source inspection at the stated branch/commit. It is documentation only. No source code, dependency, SQL, database, environment, credential, saved connection, or deployment was changed. No local tests, scanner, typecheck, lint, build, database integration test, or CI workflow was run. No actual workflow was approved or resumed. B0 remains OPEN; this report does not authorize B1, SQL execution, merge, or deployment.
