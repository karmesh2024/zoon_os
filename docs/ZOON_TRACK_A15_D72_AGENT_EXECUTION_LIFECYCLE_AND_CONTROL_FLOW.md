# Zoon Track A15 — D72 Agent Execution Lifecycle and Control Flow

**Status:** DOCUMENTED — target architecture and execution contract  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** End-to-end enterprise agent execution from ingress to verified outcome  
**Prerequisites:** I54–I68, D70, D71, ZTOE v1.1, B0/B1/B2 gates

> This document defines the target control flow. It does not claim that the current repository implements it. No runtime code, database, SQL, migration, RLS, grants, credentials, provider settings, tests, build, merge or deployment were changed by this documentation task.

## 1. Executive decision

Zoon execution is a **server-governed, durable, policy-checked transaction lifecycle**, not a model call followed by arbitrary tool invocation. A model may propose a plan; it cannot create its own identity, tenant scope, grants, approval, budget, credential access or completion evidence.

Every consequential execution must be traceable through:

1. a trusted request and actor context;
2. a pinned, trusted agent/workflow/tool release;
3. a server-created execution envelope and policy decision;
4. authorized, provenance-bearing memory context where needed;
5. model/provider routing and budget reservation;
6. validated plan and risk classification;
7. exact-action approval when required;
8. durable run/task/attempt records and leased worker execution;
9. scoped connector/tool dispatch;
10. reconciliation of external side effects;
11. append-only audit, action history, trace and metering evidence;
12. a truthful terminal or explicitly unresolved outcome.

The system should be modular initially, not decomposed into a microservice for every stage. The independent Zoon PostgreSQL is the canonical durable control-plane/execution store after B1/B2. Customer operational records remain in customer systems under D70.

## 2. Architectural boundaries

```text
User / API / Schedule / Event
          |
          v
Ingress + Authentication
          |
          v
Trusted Execution Context + Authorization
          |
          +------> Artifact / Release Resolver
          |
          +------> Policy + Entitlement + Budget
          |
          +------> Memory Access Layer (D71)
          |
          v
Plan / Risk / Approval Controller
          |
          v
Durable Run + Task + Queue + Lease
          |
          v
Worker Runtime (short-lived task capability)
          |
          +------> Model Gateway (I67) ---> Model provider
          |
          +------> Credential Broker ---> Customer Runtime Gateway
          |                                      |
          |                                      v
          |                               Customer source system
          |
          v
Reconciliation + Result validation
          |
          +------> Security audit (I62)
          +------> Business action history (I62)
          +------> Execution trace (I62)
          +------> Metering ledger (I66)
          |
          v
Truthful outcome to caller / Desktop
```

**Trust boundaries**
- Browser and Desktop are untrusted clients. They submit intent and display server outcomes; they do not assert authority.
- Mother Core is the authority for identity, membership, entitlements, policy, artifact publication and licensing.
- Execution services own durable run/task state, leases, capabilities and outcome reconciliation.
- Workers are isolated workloads with short-lived, task-scoped authority. A worker is not the user.
- Credential Broker and customer-side Gateway mediate access to customer systems; credentials are never placed in prompts or ordinary logs.
- Customer ERP/CRM/HR/database remains the source of truth for customer operational facts and side effects.
- Model providers are untrusted processors of scoped input/output; model output is data requiring validation, not executable authority.

## 3. Canonical identities and request envelope

Keep identities distinct:
- **User identity:** human principal authenticated through the identity provider.
- **Device identity:** registered Desktop/device key and revocation state.
- **Workload identity:** worker/gateway service identity, attested or otherwise verified by the configured trust mechanism.
- **Agent identity:** logical agent definition and immutable release identity; not a human principal.
- **Execution identity:** run, task and attempt identifiers created by the server.

Ingress accepts an intent from a user, API client, scheduled trigger or trusted event. It assigns/validates:
- request_id and idempotency_key;
- correlation_id and causation_id;
- received_at and source channel;
- authenticated subject/device/workload identity;
- requested operation and resource references;
- request schema version.

Caller-supplied tenant, organization, project, user, role, approval, capability, budget, credential or execution-owner fields are never accepted as authoritative. The server resolves membership and scope from trusted records. A tenant switch is a new authorization decision, not a mutable client-side selector.

An idempotency key is scoped to the authenticated principal and operation boundary. Reuse with a different canonical request digest is rejected as a conflict; exact retries return the existing request/run outcome rather than creating duplicate work.

## 4. Authorization and immutable artifact resolution

Before execution, the server checks separately:
1. authentication and session/device/workload validity;
2. organization and project membership;
3. product license and entitlement;
4. capability grant for the requested agent/tool/action;
5. purpose, resource and customer policy;
6. current revocation and policy epochs;
7. payer and budget eligibility where applicable.

Login does not imply license; license does not imply entitlement; entitlement does not imply permission for a specific action; permission does not imply approval for a high-risk action.

Resolve the exact immutable agent, workflow, skill, tool and dependency releases. Pin their digests, publisher identity, signature/trust version, compatibility metadata and capability declarations to the run. A mutable alias such as `latest` may be resolved at admission, but the run stores the exact resolved digest and never silently follows later updates.

Reject untrusted, revoked, incompatible or unsigned releases according to platform policy. This extends I54 and I61; it does not create a second publisher or registry.

## 5. Server-owned execution envelope

After authorization and artifact resolution, the server creates a canonical envelope containing at minimum:
- envelope schema/version and canonical digest;
- trusted actor, tenant/org/project and workload context;
- run/task/attempt identifiers and correlation chain;
- pinned artifact and dependency digests;
- allowed tools, operations, resource scopes and data classifications;
- purpose and policy version/epoch;
- budget reservation and payer mode;
- memory retrieval constraints;
- approval requirement and exact action hash when applicable;
- expiry, cancellation and revocation semantics;
- idempotency and reconciliation strategy.

The envelope is signed or otherwise integrity-protected by a server-controlled mechanism. Signing keys remain behind the approved crypto/key-provider abstraction. The worker receives only the minimum task capability required, with short expiry and explicit audience. No model or client can enlarge this envelope.

## 6. Memory and context assembly (D71)

If memory is needed, the orchestration service calls the server-side Memory Access Layer. It supplies trusted context and purpose; it does not pass through arbitrary model-generated scope claims.

MAL applies authorization, scope, lifecycle, sensitivity, provenance, validity and freshness filters before similarity ranking. Returned items retain authority/confidence distinction and source references. Retrieval errors, stale observations and partial source coverage are explicit states, not silently converted into empty results or fresh facts.

Memory can inform a plan but cannot grant permission, approve an action, override current customer source data or replace a live source-of-truth check. Context assembly minimizes content, redacts prohibited fields and enforces a context/token budget. Customer records are not copied into durable memory merely because a model read them.

## 7. Model Gateway, payer and budget

All model calls pass through the provider-neutral Model Gateway (I67). The gateway resolves an approved model catalog entry and records provider/model/version, region or processing constraints, payer mode, request class, token/usage estimate and policy decision.

Payer modes remain explicit: Zoon-managed, Developer BYOK, Customer BYOK, customer-local or contract-included. Credentials are retrieved through the credential boundary, never injected into prompts or returned to the client.

Before dispatch, reserve budget/usage through the I66 ledger. After response, capture actual usage idempotently; release unused reservation according to ledger rules. Unknown price, unknown payer, exhausted budget or unavailable entitlement fails closed for billable/consequential execution.

A provider fallback is a new egress decision: re-check provider allowlist, residency, data classification, payer, rate card, budget, model capability and policy. Never fall back to a less restricted provider just because the first provider failed. Record the fallback chain and each provider's usage separately.

## 8. Planning, validation and risk classification

The model may return a structured proposed plan. The server validates it against:
- typed plan schema and size/depth limits;
- pinned artifact's declared capabilities;
- allowed resource and operation scopes;
- policy and customer restrictions;
- data classification and outbound egress rules;
- budget and time limits;
- tool-specific argument schemas;
- deterministic safety constraints and domain invariants.

No arbitrary model-generated SQL, shell, filesystem path, URL fetch, code execution or unrestricted tool name is accepted. High-impact writes must be represented as typed domain actions, not free-form instructions.

Classify actions by risk and reversibility: read-only, low-risk reversible, consequential write, financial/legal/security-sensitive, destructive or irreversible. Policy maps classes to approval, dual control, step-up authentication, execution limits or denial. A model confidence score is not a risk authorization.

## 9. Human approval contract

When approval is required, create a pending approval bound to the **exact canonical action envelope hash**. The approval record binds:
- approver's verified identity and eligible role;
- tenant/project and resource scope;
- exact action and canonical arguments digest;
- policy version and approval rule;
- expiry and one-time decision/idempotency key;
- relevant evidence and preview;
- required separation-of-duties constraints.

Any change to target, amount, recipient, query, arguments, release, scope or material precondition changes the action hash and invalidates the prior approval. Approval is not a reusable boolean and is not transferable to another run.

Decision and audit/outbox persistence must be atomic. Before dispatch, re-check approver eligibility, membership, policy epoch, action hash, expiry, revocation and resource preconditions. Rejection, expiry or revocation prevents dispatch. This extends I52 and EX-04.

## 10. Durable run, task, attempt and worker lifecycle

Canonical logical records:
- **WorkflowRun:** user/business intent, pinned workflow release, overall state and result.
- **Task:** one independently schedulable unit with dependencies and required capability.
- **Attempt:** one execution attempt, worker lease/fencing token, timestamps and outcome.
- **Outbox event:** durable handoff to queue/event delivery.
- **Checkpoint:** approved resumable state, versioned and integrity-protected.

A workflow node may create zero, one or many tasks as defined in ZTOE v1.1. Ad-hoc tasks remain supported but use the same durable task/attempt controls.

Queue claim uses PostgreSQL transaction semantics such as `FOR UPDATE SKIP LOCKED`, followed by a lease with expiry, heartbeat and monotonically increasing fencing token. Every state-changing worker write validates the current lease/fencing token. A stale worker cannot commit after lease loss or reassignment.

Use transactional outbox for enqueue and state transitions; delivery is at-least-once and handlers are idempotent. Retry classification distinguishes transient, permanent, policy-denied, rate-limited, expired, cancelled and unknown external outcome. Retry is not a generic callback replay. Use bounded attempts, backoff, dead-letter/incident path and operator-visible reason.

A process-local Map, in-memory Promise, timer or queue is never canonical run state. `Promise.race` timing out does not prove the underlying external operation stopped.

## 11. Tool and connector dispatch

Before each tool call, the dispatcher checks the task envelope, current lease/fencing token, policy epoch, grant, resource scope and tool release. Credential Broker resolves a short-lived secret reference for the specific connector/action. Workers do not receive broad database credentials or long-lived customer passwords.

Prefer a customer-side Runtime Gateway making outbound authenticated connections to Zoon, with mTLS or the approved workload identity mechanism. The gateway validates task audience, signature, expiry, customer deployment, connector grant and allowed operation locally. It connects to Oracle Fusion REST, Oracle EBS APIs, Oracle Database drivers or other systems through distinct protocol adapters; “Oracle” is not one generic protocol.

No arbitrary SQL or shell is allowed. Where SQL access is explicitly approved, use a constrained, read-only, parameterized query contract with object/column allowlists, row limits, timeout and audit. Writes use typed business APIs or reviewed command adapters.

Secrets never enter prompts, memory, task result payloads, telemetry or client-visible errors. Connector output is classified, minimized and marked with source timestamp/watermark and coverage.

## 12. External side effects and UNKNOWN outcomes

A timeout or worker disconnect after dispatch does not prove failure. The external system may have completed the action while Zoon lost the response.

For every side-effecting connector, define:
- external idempotency/correlation key if supported;
- precondition and postcondition checks;
- authoritative lookup/reconciliation operation;
- deduplication window and retention;
- compensating action, if safe and supported;
- manual reconciliation path and ownership.

State `UNKNOWN` is a first-class outcome. Do not blindly retry an action with unknown completion. First reconcile against the customer source of truth. If reconciliation is unavailable or ambiguous, hold the task, notify the responsible operator/user and request manual resolution. Never report “failed” if completion is unknown; never report “succeeded” without authoritative evidence.

Cancellation is best-effort after dispatch. It can stop future steps and signal cooperative cancellation, but cannot promise rollback of an already committed external side effect. A compensating action is a new governed action, potentially requiring fresh approval.

## 13. Event, audit and metering separation (I62/I66)

Emit distinct event families, linked by trusted correlation IDs:
1. **Security audit:** authentication, authorization, denial, grant, approval, revocation and administrative security decisions.
2. **Business action history:** intended and confirmed customer business changes, actor, resource and source-system reference.
3. **Execution trace:** spans, task attempts, model/tool timing, errors and causal relationships.
4. **Metering ledger:** reserved, captured, released and adjusted billable usage with payer and immutable rate-card snapshot.

These families have different access controls, retention and integrity needs. A trace span is not an audit event; a log line is not a billing ledger entry; an agent's claim is not proof of a business action.

Persist critical security/business events with the relevant state transition through a transaction/outbox design. Define fail-closed versus controlled-degraded behavior per event class. Redact secrets and sensitive payloads at source; use allowlisted structured fields. Preserve immutable source references and integrity evidence without indiscriminately copying customer data.

## 14. State machine and user-visible outcomes

Suggested run states:

`RECEIVED → AUTHENTICATING → AUTHORIZED → RESOLVING_RELEASE → PLANNING → AWAITING_APPROVAL → QUEUED → RUNNING → RECONCILING → SUCCEEDED`

Alternative terminal or holding states: `REJECTED`, `DENIED`, `CANCELLED`, `EXPIRED`, `FAILED`, `PARTIAL`, `UNKNOWN`, `NEEDS_RECONCILIATION`.

Task states include `PENDING`, `READY`, `LEASED`, `RUNNING`, `WAITING_APPROVAL`, `RETRY_WAIT`, `RECONCILING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED`, `UNKNOWN`, `DEAD_LETTER`.

Terminal state transitions are monotonic except through explicit reconciliation/correction records; do not rewrite history to make an uncertain outcome appear clean. Partial workflows identify completed, skipped, failed and unresolved tasks separately.

The client receives a truthful result with run ID, status, completed actions, unresolved actions, approval requirement, source freshness, warnings and next required actor. “Accepted” means request accepted, not task completed. “Queued” means queued, not running. “Succeeded” requires verified outcome evidence.

## 15. Revocation, failure and recovery

Re-check authorization at admission, before approval, before each consequential dispatch and at defined checkpoints. Policy/grant changes invalidate pending capabilities. Active-run response depends on risk:
- stop not-yet-dispatched tasks immediately;
- revoke task capabilities and prevent new leases;
- signal running workers and wait for cooperative cancellation;
- reconcile in-flight external side effects;
- preserve evidence and mark unresolved outcomes;
- require reauthorization before resuming.

Lease expiry causes a new attempt only when safe. Fencing prevents stale workers from mutating canonical state. If an external operation may have completed, move to reconciliation rather than retry. Recovery from database/provider/gateway outage follows explicit retry budgets and backpressure; no fail-open authorization.

Backup/restore must coordinate run/task/lease/outbox/audit/metering state and ensure revoked credentials, grants, approvals and deleted memory are not resurrected. Disaster recovery follows I63 and must be tested before production claims.

## 16. Sequence scenarios

### A. Simple read-only request
1. User submits “show current order status”.
2. Ingress authenticates user/device and derives tenant/project membership.
3. Server resolves licensed agent release and read-only connector capability.
4. Policy permits the purpose and resource scope.
5. Orchestrator creates durable run/task and leases it.
6. Gateway reads the customer's authoritative order API.
7. Result carries source timestamp and freshness/coverage.
8. Audit, trace and usage are persisted; user sees the result with source context.

### B. Consequential write with approval
1. User asks to issue a purchase order.
2. Server resolves policy, customer source and current preconditions.
3. Model proposes a typed action; validator normalizes and hashes exact arguments.
4. Policy classifies the action and requires an eligible approver.
5. Approval UI displays target, amount, vendor, terms and evidence.
6. Approver decision is bound to exact hash and persisted atomically.
7. Dispatcher re-checks approval, policy epoch, budget, release and lease.
8. Gateway submits the idempotent command; source system confirms the created order.
9. Business action history and metering are recorded; user sees confirmed order reference.

### C. Worker disconnect after dispatch
1. Worker submits a payment/order command and loses connection before response.
2. Lease expires; Zoon marks outcome UNKNOWN, not FAILED.
3. New worker does not repeat the command.
4. Reconciliation queries the source system using external reference/idempotency key.
5. If found, record success with evidence; if not found and safe, reauthorize retry; if ambiguous, hold for manual reconciliation.

### D. Offline Desktop
1. Desktop stores only bounded encrypted drafts and permitted cached material.
2. A consequential action cannot use offline cache as approval or authorization.
3. On reconnect, server reauthenticates user and device, rechecks membership, policy, expiry and revocation.
4. Each pending intent is accepted, rejected or quarantined idempotently.
5. UI distinguishes locally saved draft from server-accepted and completed action.

### E. Model provider fallback
1. Primary provider is unavailable.
2. Gateway evaluates alternate provider against region, data class, contract, payer, model capability and budget.
3. If any condition fails or cannot be established, execution pauses/fails closed.
4. If approved, fallback is recorded as a separate provider dispatch with separate usage and provenance.

### F. Tenant switch during an active session
1. Client requests a different tenant/project.
2. Server discards old scope as authority and resolves new membership.
3. Existing run remains bound to its original scope; it is not retargeted.
4. Old scoped caches/capabilities are invalidated; pending tasks are reauthorized or stopped according to policy.
5. Cross-tenant data and memory never enter the new context.

## 17. Acceptance and adversarial test matrix

Before enabling production execution, test at minimum:
- forged tenant/user/project/role/approval/budget fields at every ingress;
- user vs device vs workload identity confusion;
- cross-tenant and cross-project task, artifact, memory and connector access;
- revoked membership/grant/policy between admission, approval and dispatch;
- artifact alias changes after run creation; digest/signature mismatch;
- approval replay with changed amount/target/arguments/release or expired approver;
- duplicate ingress and outbox delivery; idempotency key reused with different payload;
- lease expiry, stale worker, fencing-token replay and concurrent claim;
- worker disconnect before/after external dispatch;
- external side effect completes but response is lost;
- provider fallback to disallowed region/payer/model or unknown price;
- secret leakage in prompts, logs, traces, errors, memory and client payloads;
- arbitrary SQL/shell/URL/path injection in model-produced plan;
- cancellation during an irreversible external action;
- partial workflow completion and truthful client status;
- restore with revoked grants, expired approvals, deleted memory and pending outbox;
- offline replay after device/user/tenant revocation.

Acceptance evidence must include exact commit, commands, test environment, outputs and security review. Architecture documentation alone does not satisfy tests.

## 18. Implementation sequence and dependencies

| Stage | Work | Dependencies / exit evidence |
|---|---|---|
| E0 Contract | Envelope, identity, state machine, event taxonomy, risk and approval contracts | D72 + I39/I52/I62/I66/I67 accepted |
| E1 B0 closure | Execute B0-01..10 and owner actions | All B0 P0 evidence; no shortcut |
| E2 Independent foundation | Create independent Zoon project only after B0 closure and explicit approval; establish identity and base policies | B1/B2 approval, reviewed SQL/RLS/grants |
| E3 Durable execution core | Run/task/attempt, queue, leases, fencing, outbox, idempotency | B2 schema; EX-01..03, EX-05 |
| E4 Governed execution | Trusted envelope, artifact pinning, authorization, approval and revocation | ID-01..03, ART-01..07, EX-04/06 |
| E5 One vertical slice | Read-only customer gateway connector end-to-end, trace/audit/metering | GW-02, CON-01/02, OPS-03/04, I66/I67 |
| E6 Controlled write | One typed, approved, idempotent write with reconciliation | E5 proven; customer authorization and adversarial tests |
| E7 Expand | Workflow graph, more tools/providers/domains, offline and DR | Evidence per capability; no blanket production claim |

Do not install Prisma, create a new database or apply schema as part of E0. Prisma remains selective/server-only after B1/B2; SQL migrations remain the single schema history. No per-customer database is required by this execution lifecycle.

## 19. Traceability to prior decisions

| Prior record | D72 relationship |
|---|---|
| ZTOE v1.1 | WorkflowDefinition → WorkflowRun → WorkflowNode; nodes create 0/1/N tasks; immutable workflow version pin; SKIP LOCKED; disconnect vs external process distinction |
| I54 / I61 | Immutable artifact releases, publisher trust, install/license/revocation and run pinning |
| I52 / EX-04 | Exact action-hash approval and atomic decision/audit/outbox |
| I55 / I56 | Durable run/task/attempt, lease/fencing, retry and no in-memory canonical state |
| I60 / GW-01..04 | Desktop is client; customer-side gateway and workload identity |
| I62 / OPS-01..10 | Separate security audit, business action history, execution trace and incident lifecycle |
| I63 / DR-01..14 | Backup, restore, disaster recovery and no resurrection of revoked/deleted state |
| I66 | Reservation/capture/release and payer-aware append-only usage ledger |
| I67 | Provider-neutral model gateway and per-fallback reauthorization |
| I68 / THREAT-01..15 | Threat model and integrated adversarial acceptance |
| D70 | Customer systems remain source of truth; Zoon owns governed control-plane and execution state |
| D71 | Memory Access Layer and memory lifecycle; memory never authorizes |
| I39 / ID-01..07 | Identity, membership, server-derived scope and grants |

## 20. Task register

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| EXEC-01 | P0 | DOCUMENTED | Canonical ingress, idempotency and correlation contract |
| EXEC-02 | P0 | DOCUMENTED | Distinct user/device/workload/agent/execution identities |
| EXEC-03 | P0 | DOCUMENTED | Server-derived authorization and entitlement sequence |
| EXEC-04 | P0 | DOCUMENTED | Immutable artifact/release resolution and run pinning |
| EXEC-05 | P0 | DOCUMENTED | Server-owned integrity-protected execution envelope |
| EXEC-06 | P0 | DOCUMENTED | MAL context assembly and provenance/freshness controls |
| EXEC-07 | P0 | DOCUMENTED | Model Gateway, payer, reservation and fallback reauthorization |
| EXEC-08 | P0 | DOCUMENTED | Plan validation, risk classes and constrained tool contract |
| EXEC-09 | P0 | DOCUMENTED | Exact-action approval and atomic decision/audit/outbox |
| EXEC-10 | P0 | DOCUMENTED | Durable run/task/attempt, queue, lease, fencing and outbox |
| EXEC-11 | P0 | DOCUMENTED | Least-privilege credential and customer gateway dispatch |
| EXEC-12 | P0 | DOCUMENTED | UNKNOWN outcome, idempotency and source reconciliation |
| EXEC-13 | P0 | DOCUMENTED | Separate audit, action history, trace and metering |
| EXEC-14 | P0 | DOCUMENTED | Truthful state machine, partial result and client status |
| EXEC-15 | P0 | DOCUMENTED | Revocation, cancellation, recovery and restore semantics |
| EXEC-16 | P1 | DOCUMENTED | Sequence scenarios and adversarial acceptance matrix |
| EXEC-17 | P1 | OPEN | Implement and prove one read-only end-to-end vertical slice on independent Zoon foundation |
| EXEC-18 | P1 | OPEN | Implement and prove one approved, idempotent write with external reconciliation |

**Status meaning:** EXEC-01..16 are DOCUMENTED contracts, not implemented. EXEC-17..18 are OPEN implementation outcomes. No task in this document closes B0 or authorizes B1.

## 21. Explicit non-actions and gate status

This D72 work is architecture documentation only. No source/runtime code, schema, database, SQL, migration, RLS, grants, provider, credential, customer connector, Desktop package, test, build, merge or deployment was changed or executed. No independent Zoon database was created. No test result is claimed.

**B0 remains OPEN. B1 remains BLOCKED.** Creating the independent Zoon project remains gated on verified B0 closure and the user's explicit approval of project, region, plan/budget and owner setup.

## 22. Final decision

Zoon agents execute only through a server-owned, policy-authorized, immutable and durable lifecycle. Models propose; trusted services authorize, validate, schedule and reconcile. Workers receive short-lived task authority; connectors receive least-privilege access; external uncertainty is represented honestly; and every consequential outcome is supported by durable evidence. This is the control-flow foundation for an Enterprise Agent Execution OS.
