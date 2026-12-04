# ZOON TRACK A15-I1 — Core Execution Engine and Capability Dispatch Audit

**Status:** Targeted source audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Pipeline Engine, Function Orchestrator, Universal Agent tool dispatch, State Manager, Capability Handlers, Phase-2 Agent Runtime Adapter and Capability Binder.

## 1. Executive assessment

The core execution layer contains useful policy controls, but they are not yet a single mandatory authorization boundary. Different execution paths accept different context shapes, and several paths rely on caller-provided state or local role checks instead of verified server-side identity, tenant membership, entitlement and approval evidence.

The strongest additional findings are:
- Pipeline execution has no authorization check in the engine and can execute arbitrary caller-supplied graph nodes or step arrays.
- Universal Agent invokes a pipeline with hard-coded `userId: 'admin'` and `traceId: 'agent-call'`.
- The Function Orchestrator's database-backed permission check explicitly skips the role gate when `securityLevel === 'off'`; security level is derived from mutable execution state, not a verified policy context in this function.
- State Manager loads a session by `session_id` alone, without binding the query to verified `user_id` or tenant.
- Capability Handlers can fall back to a server/service-role Supabase client and then to hard-coded sample tenant datasets; its context tenant and JWT are accepted as parameters.
- The Phase-2 Agent Runtime Adapter has valuable lifecycle/revalidation/atomic-claim controls, but uses a process-local execution Map and does not itself establish full artifact, entitlement, approval and capability authorization.

## 2. Confirmed findings

### 2.1 P0 — Pipeline Engine has no mandatory authorization boundary

File: `src/core/functions/pipeline/pipeline-engine.ts`

Observed:
- `runPipeline(stepsOrId, context)` accepts a pipeline ID, visual graph object, or legacy array.
- For an ID, it reads `function_pipelines` by ID using the shared Supabase client and executes the returned graph.
- For an object or array, it executes caller-supplied nodes/steps directly.
- No verified actor, organization, project, tenant, entitlement, capability or approval validation occurs in the engine.
- It calls `executeSovereignFunction()` for function nodes.

**Impact:** Any caller that reaches this function can ask it to execute a supplied graph or sequence. The route boundary must be protected, but the engine also needs a mandatory trusted execution context so internal callers cannot bypass authorization.

**Required behavior:** Replace loose `context: any` with a server-issued immutable execution context. Resolve stored pipeline ownership server-side. Validate graph provenance/version and every node's exact capability. Reject raw caller-supplied executable graphs in production unless they are first registered, validated and bound to an authorized draft/run.

### 2.2 P0 — Universal Agent supplies a fixed admin identity to nested pipeline calls

File: `src/core/swarm/universal-agent.ts`

Observed:
- When a dynamic skill is a pipeline, it calls `runPipeline(def.pipeline_id, { userId: 'admin', traceId: 'agent-call' })`.
- This discards the actual verified user/tenant/project context from the running agent state.
- The orchestrator calls in this module pass `args` or small prefetch objects, not a complete verified authority context.

**Impact:** Nested pipeline execution loses end-user provenance and creates a misleading admin identity in execution context. It also makes tenant-specific authorization and audit attribution unreliable.

**Required behavior:** Propagate an immutable server-created ExecutionContext from the authenticated request through graph, agent, tool and pipeline layers. Never synthesize actor IDs such as `admin` or trust model/tool arguments to set the actor.

### 2.3 P0 — Orchestrator permission policy can be disabled by mutable state

File: `src/core/functions/orchestrator.ts`

Observed:
- For database-backed functions, the role/security check is skipped when `secLevel === 'off'`.
- `secLevel` is read from `state.securityLevel`, defaulting to `standard`.
- `agentKey` is read from `state.agentKey`, defaulting to `general`.
- These are ordinary function arguments; this method does not prove they came from a server-verified policy context.
- Direct library handlers call `isToolAllowed()`, but still rely on caller-supplied `agentKey` and `securityLevel`.
- HITL approval records use `requested_by: 'Zoon Engine'`, rather than a verified principal, and the method's `isInternalApproval` boolean is itself a caller parameter.

**Impact:** Role/tool checks are useful defense-in-depth, but not a substitute for user authorization. A mutable state value can disable one check on the database-backed path. HITL status is not equivalent to verified human approval.

**Required behavior:** Remove caller-controlled security-level bypass. Derive policy from trusted server-side role/grant resolution. Internal approval must be represented by a verified, scoped, single-use approval record, not a boolean. Persist verified requester identity and approver identity separately.

### 2.4 P0 — State Manager session load is not scoped to user or tenant

File: `src/core/execution/state-manager.ts`

Observed:
- `loadState(sessionId)` queries `zoon_states` using `session_id` only.
- The route loads a session by client-supplied `x-session-id` or body `sessionId`.
- The route later overwrites `initialState.userId` with the currently resolved user ID.
- The load method does not verify that the stored row belongs to that user before returning the full state JSON.

**Impact:** If a caller can guess or obtain another session ID, the state can be loaded before ownership is checked. Replacing userId afterward does not undo exposure or prevent cross-user context contamination.

**Required behavior:** Require verified user and tenant context as mandatory arguments; query by both `session_id` and server-derived `user_id`/tenant. Reject mismatches; never relabel a foreign session as the current user. Consider an unguessable session identifier only as defense-in-depth, not authorization.

### 2.5 P1 — Pipeline nodes can be supplied inline without a registered artifact/run boundary

File: `src/core/functions/pipeline/pipeline-engine.ts`

Observed:
- Visual graph and legacy array inputs are executed directly.
- There is no persisted immutable workflow version, ownership check, approved publication state or run record enforced in this function.

**Impact:** Inline execution bypasses a lifecycle boundary for registered workflow definitions and makes reproducibility, audit, policy evaluation and version pinning difficult.

**Required behavior:** Use the approved WorkflowDefinition → WorkflowRun → WorkflowNode model. Pin definition version on run creation; validate each node against the authorized definition; create tasks only through the canonical run service.

### 2.6 P1 — Capability Handler accepts tenant/JWT context and may use service-role execution

File: `src/core/execution/capability-handlers.ts`

Observed:
- `executeCapability()` receives `capabilityKey`, `tenantId`, `bindingId`, `serviceName` and optional `userJwt` as a plain context object.
- It uses a user-scoped client only when a JWT is supplied; otherwise it can use `this.client || supabaseAdmin`.
- Tenant filtering uses the passed `tenantId`.
- When DB data is empty or a query fails, execution can fall back to hard-coded in-memory sample tenant datasets.
- The user-scoped client uses generic `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, rather than a proven Zoon-specific config in this file.

**Impact:** A parameter named tenantId is not proof of tenant membership. Service-role execution bypasses end-user RLS unless a separate server authorization layer has already established and enforced the tenant. Sample data fallback can make a failed real-data access look like a successful execution.

**Required behavior:** Accept only an opaque verified ExecutionContext produced by the server boundary. Resolve customer data-plane connection from approved tenant connection records. Never silently substitute sample data for production requests; return an explicit `SIMULATION` result only in a declared development/test mode. Ensure Zoon-specific config and customer-owned data boundary.

### 2.7 P1 — Phase-2 Agent Runtime Adapter has useful controls but incomplete authority

File: `src/core/phase2/agent-runtime-adapter.ts`

Positive controls:
- Requires binding status ACTIVE.
- Performs live binding revalidation.
- Uses an atomic ACTIVE → EXECUTING transition.
- Creates an execution record and updates final binding status.
- Resolves a deterministic registered agent handle.

Gaps in the inspected adapter:
- It trusts the supplied binding and snapshot as inputs; this method does not independently establish the originating user's current authorization.
- Revalidation checks binding/tenant/registry state, but does not by itself verify artifact digest, customer entitlement, approval evidence, runtime revocation freshness or exact requested capability at the final execution point.
- Execution records are held in a process-local Map in this adapter.

**Required behavior:** Retain the lifecycle and atomic-claim controls, but invoke the canonical authorization service immediately before the runner executes. Store execution records durably and bind them to verified actor, tenant, capability, artifact digest, policy version and decision reference.

### 2.8 P1 — Capability Binder provides tenant checks and approval pause, but approval is only a state flag

File: `src/core/phase2/capability-binder.ts`

Positive controls:
- Looks up capability using tenant context.
- Checks semantic version compatibility.
- Uses `withTenantGuard` and `assertTenantOwnership` before invocation.
- Validates capability input.
- Stops invocation when `approval_state === 'PENDING'`.

Gaps:
- `bindCapability()` receives `TenantContext` as an ordinary parameter; this file does not prove it was derived from verified authentication.
- Approval is represented by a state flag in the invocation, not a resolved signed approval record tied to exact input, resource, tenant and capability.
- The execution plan contains hard-coded demonstration values in the inspected implementation.

**Required behavior:** Construct TenantContext only from the verified API boundary. Approval must be a first-class record with approver, scope, digest/input binding, expiry, status and anti-replay. Separate demo providers/fixtures from production provider execution.

### 2.9 P1 — Tool Executor provides resilience, not authorization

File: `src/core/execution/tool-executor.ts`

Observed:
- Provides timeout/retry and success/error logging.
- Logging is console-based in the inspected implementation.
- It does not perform identity, tenant, entitlement, capability or approval checks.

**Impact:** This is acceptable as a resilience wrapper, but must not be considered a security gate.

**Required behavior:** Keep it below authorization; only accept an already-authorized invocation envelope and emit durable correlated execution evidence through the audit service.

### 2.10 P1 — Runtime Enforcement Gate is not wired as a mandatory orchestrator boundary

File: `src/core/mother-core/runtime-enforcement-gate.ts`

Observed:
- The class implements a local 4-layer license/entitlement/data-policy/CRL evaluation.
- It returns a timestamp + Math.random string named `execution_token`.
- The inspected Pipeline Engine and Function Orchestrator do not invoke this gate before executing handlers.

**Impact:** A well-designed local gate does not protect execution paths if callers can execute without invoking it.

**Required behavior:** Integrate a single server-side policy decision point into every production execution path. Replace pseudo-token with an opaque decision reference or cryptographically issued short-lived authorization. Add architecture tests proving all runners are reachable only after this decision.

## 3. Architecture decision

Adopt a single typed execution envelope, created only by the authenticated server boundary:

- `principal`: verified user/operator/service identity.
- `organization_id`, `project_id`, `tenant_id`: server-derived and membership-verified.
- `device_id`: verified device identity when relevant.
- `workflow_definition_id` + pinned version, `workflow_run_id`, `node_id`.
- `agent_registration_id` and active binding reference.
- `artifact_id`, exact SHA-256 digest and trusted signer/certification references.
- `capability_id`, version, exact resource scope and operation.
- `entitlement_id` and customer approval references.
- `policy_version`, trust-bundle sequence and revocation snapshot.
- `trace_id`, correlation ID and idempotency key.

No component may overwrite principal/scope fields or downgrade the security level. Internal calls propagate the same immutable envelope or derive a narrower child envelope through a trusted policy service.

## 4. Remediation order

1. P0: Fix user identity resolution in `/api/zoon` and scope StateManager session reads by verified user/tenant.
2. P0: Secure `runPipeline()` at the engine boundary and prohibit unregistered inline production graphs.
3. P0: Remove `securityLevel === 'off'` as a caller-controlled authorization bypass.
4. P0: Remove fixed admin identity from nested pipeline execution; propagate verified context.
5. P1: Require verified tenant context before service-role capability execution.
6. P1: Remove sample-data fallback from production capability execution.
7. P1: Add canonical PDP/PEP call to AgentRuntimeAdapter and all tool/function/pipeline runners.
8. P1: Replace HITL booleans/status flags with durable, scoped, anti-replay approval records.
9. P1: Persist execution/audit records durably and bind them to artifact digest and policy decision.
10. P2: Add architecture tests that enumerate every public and internal execution entry point and prove mandatory authorization.

## 5. Audit limits

- Targeted source review of the listed files on the named branch; not a complete dynamic trace of all callers or providers.
- Some controls may exist in upstream services not inspected here; findings describe guarantees absent from the inspected method itself.
- No tests, build, CI, local execution, database query, cryptographic interoperability or production validation was performed.
- No source code, database, keys, secrets or production state was changed.
