# ZOON TRACK A15-I1 — User Ingress, Session Ownership & Graph Execution Boundary Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit base commit:** `67a0b6383fc9d0101eb592a03f652121c66efedb`  
**Status:** Documentation-only targeted source audit. No application code, database, secrets, runtime, tests, CI, deployment, or production state changed.

## 1. Executive summary

The main chat ingress still has an identity trust defect: `src/app/api/zoon/route.ts` accepts a non-zero `x-user-id` header as the authenticated user before validating a JWT. The comment describes JWT fallback, but the implementation returns the header value immediately. The route also accepts a client-controlled session ID and loads persisted state by session ID alone. It then overwrites the loaded state's `userId` with the newly resolved request user. This does not prove that the loaded session belonged to that user.

The StateManager compounds the issue: `loadState()` filters only by `session_id`; `saveState()` upserts with conflict key `session_id` and does not enforce ownership in the query. A caller who can supply another user's session identifier may therefore cause cross-user state to be loaded and then rewritten under a different user identity. The exact exploitability depends on route reachability, session-ID secrecy/guessability, database policies, and deployment configuration; the source path itself lacks the required ownership predicate.

The graph's capability path also does not consistently use the stronger AgentRuntimeAdapter. `dynamicAgentNode` checks that a binding exists and has status ACTIVE or VALIDATED, then calls `universalAgent` directly. It does not invoke the adapter's live revalidation, atomic ACTIVE→EXECUTING claim, or execution-record lifecycle. The legacy path invokes an agent based on `state.intent` without a binding. The separately implemented AgentRuntimeAdapter is therefore not, by itself, proof that graph execution is protected.

## 2. Findings

### A15-I1-ING-01 — Client-supplied x-user-id is accepted as authenticated identity
**Severity: P0**

File:
- `src/app/api/zoon/route.ts`

Evidence:
- `resolveUserId(req, rawHeaderId)` immediately returns `rawHeaderId` when it is present and is not the NIL UUID.
- JWT validation occurs only when the header is absent or nil.
- The resulting value is used for rate limiting, state creation, memory writes, and swarm execution.
- The route does not call the established Zoon-specific verified-user helper before accepting this identity.

Impact:
A client can supply another user's identifier in `x-user-id` and have the route treat that string as the authenticated actor. This is an identity spoofing defect, not merely a missing authorization check.

Required direction:
Remove header-based identity acceptance. Derive the principal only from a verified Zoon JWT/session using the canonical auth helper. Client identity headers must be ignored. Fail closed if verification fails.

### A15-I1-ING-02 — Session state is loaded without verifying owner
**Severity: P0**

Files:
- `src/app/api/zoon/route.ts`
- `src/core/execution/state-manager.ts`

Evidence:
- The route takes `x-session-id` or body `sessionId` as `currentSessionId`.
- `StateManager.loadState(sessionId)` selects `state_json` from `zoon_states` using only `.eq('session_id', sessionId)`.
- The query does not constrain `user_id`, organization, project, or tenant.
- After loading, the route overwrites `initialState.userId` with the current request's resolved user ID.

Impact:
The request can attempt to load a session by an identifier supplied by the client without proving ownership. Replacing the embedded user ID after retrieval does not repair the missing ownership check and can conceal the original owner in the in-memory state.

Required direction:
Make session lookup require both session ID and verified owner/scope in the database predicate. Treat a mismatch as 404/403 without returning state. Do not rewrite ownership fields to convert an existing session to a new principal. Use an opaque server-generated session identifier and verify organization/project/tenant membership where applicable.

### A15-I1-ING-03 — Session upsert is keyed only by session_id
**Severity: P0**

File:
- `src/core/execution/state-manager.ts`

Evidence:
- `saveState()` upserts `session_id`, `user_id`, `team_id`, and the complete `state_json`.
- Conflict handling uses `onConflict: 'session_id'`.
- The method does not first establish that the existing row belongs to the same verified user and tenant.
- The route saves the graph's final state using this method.

Impact:
If an untrusted caller can reach an existing session ID, the upsert path has no application-level owner guard and may overwrite the row while replacing its user ID. Database constraints/RLS may add protections, but they were not established by this source inspection.

Required direction:
Use an immutable ownership key and conditional update semantics. A session write must be scoped to session ID + verified principal + tenant/project, and must fail if the stored owner differs. Add database uniqueness and RLS constraints consistent with that ownership model; validate them in a dedicated isolated Zoon database before production.

### A15-I1-ING-04 — Client-controlled teamId is propagated into memory and initial state
**Severity: P1**

File:
- `src/app/api/zoon/route.ts`

Evidence:
- `teamId` is read directly from the request body.
- It is passed to personal-fact and graph-relation persistence calls.
- It is also passed into `StateManager.createInitialState()`.
- The inspected ingress does not resolve team membership or verify that the current principal may access that team before propagation.

Impact:
A caller-controlled team identifier is treated as context for persistence and execution. Downstream protections may exist, but they are not enforced at this ingress boundary.

Required direction:
Resolve team/project/organization scope from verified membership on the server. Ignore body-provided scope as proof. Bind the resolved scope to the immutable execution context and every downstream query.

### A15-I1-ING-05 — Capability graph path bypasses AgentRuntimeAdapter lifecycle
**Severity: P0**

Files:
- `src/core/swarm/nodes/dynamic_node.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/agent-runtime-revalidation.ts`

Evidence:
- For `isCapabilityInvocation`, `dynamicAgentNode` checks only that `agentRuntimeBinding.agent_key` exists and that binding status is ACTIVE or VALIDATED.
- It then calls `universalAgent(binding.agent_key, state)` directly.
- The inspected node does not call `agentRuntimeAdapter.executeBinding()`.
- The adapter contains additional controls: ACTIVE-only status, live revalidation, atomic ACTIVE→EXECUTING claim, execution record, timeout, and final lifecycle update.
- The legacy graph path calls `universalAgent(state.intent || 'general', state)` without requiring a binding.

Impact:
The presence of a stronger adapter implementation does not protect graph calls that bypass it. The new capability path accepts VALIDATED status even though the adapter contract requires ACTIVE. The legacy path remains an alternate execution route with no binding-level checks.

Required direction:
Make one execution entry point mandatory. Route all capability invocations through the adapter or a successor unified execution boundary. Remove the direct universalAgent path for production-sensitive execution. Ensure the adapter receives a server-verified principal and immutable context—not a client-shaped `ZoonState` treated as authority.

### A15-I1-ING-06 — AgentRuntimeAdapter input is not itself a verified identity boundary
**Severity: P1**

Files:
- `src/core/phase2/agent-runtime-adapter-contracts.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/agent-runtime-revalidation.ts`

Evidence:
- `AgentExecutionRequest.input` is a `Partial<ZoonState>`.
- `executeBinding()` passes `request.input` to the runner as execution state.
- Revalidation compares the binding tenant with `binding.security_context_snapshot.userAuthorization`; the adapter does not accept a separately verified principal argument in the inspected signature.
- The execution record is stored in an instance-local Map, despite the contract describing a mandatory audit record.
- Execution ID is generated with timestamp plus `Math.random()`; the execution idempotency key is recorded but the inspected method does not reject a duplicate key before starting a second execution.

Impact:
The adapter is a useful lifecycle scaffold, but the inspected contract does not prove current request identity, durable audit, or idempotent execution. A typed input object and historical binding snapshot are not equivalent to verified live authority.

Required direction:
Require a server-issued execution context and independently verified actor/scope at adapter entry. Persist execution records and idempotency claims atomically. Reject duplicate keys and mismatched binding/request scope before invoking the agent.

### A15-I1-ING-07 — Pipeline HTTP ingress executes caller-supplied graphs without authentication
**Severity: P0**

File:
- `src/app/api/zoon/pipelines/run/route.ts`

Evidence:
- The POST handler reads arbitrary JSON and calls `runPipeline()` with either `payload.steps` or `payload.pipelineId`.
- It accepts `payload.userId` and defaults it to the literal `admin`.
- The inspected handler has no Zoon JWT verification, actor resolution, tenant/project scope check, or authorization decision.
- Inline graph objects are accepted directly from the request body.

Impact:
This endpoint provides a direct execution ingress that does not establish a verified caller or registered workflow lifecycle. It also permits caller-provided graph structure rather than requiring a server-pinned workflow definition.

Required direction:
Disable or quarantine the route until it authenticates with the canonical Zoon identity helper, authorizes the exact workflow/run, rejects arbitrary inline graphs for production execution, and creates a server-owned WorkflowRun with pinned definition/version and immutable execution context.

### A15-I1-ING-08 — Catch-all backend proxy forwards arbitrary paths and methods
**Severity: P1**

File:
- `src/app/api/zoon/[...slug]/route.ts`

Evidence:
- GET, POST, PUT, PATCH, and DELETE all reach a generic `handleProxy()`.
- The target is built from the joined caller-controlled slug.
- The proxy forwards the Authorization header if present but does not verify it locally.
- The internal secret header is set to `process.env.INTERNAL_API_SECRET || ''`.
- There is no visible route allow-list or method/path authorization map in this handler.

Impact:
The proxy becomes a broad forwarding surface. Security depends on backend validation and secret configuration not proven here. Empty internal secret fallback is not a fail-closed configuration check.

Required direction:
Replace catch-all forwarding with an explicit route/method allow-list. Authenticate and authorize at the gateway, require a non-empty server-only internal credential, strip untrusted identity/scope headers, and pass a server-signed actor context to backend services.

## 3. Positive controls and limitations

- The main route does reject missing identity when neither accepted header nor valid JWT exists; however, accepting an unverified non-zero header defeats that control.
- The AgentRuntimeAdapter contains valuable lifecycle design elements (live revalidation, atomic claim, timeout, and execution records), but the inspected graph path does not consistently use it.
- The graph and runtime code contain policy-oriented contracts, but a contract's existence does not prove that every ingress path invokes it.
- This was a targeted source audit, not a runtime exploit demonstration, full route inventory, or verification of database RLS policies and backend services outside this repository.

## 4. Required unified ingress and execution contract

1. Authenticate the caller using Zoon-specific verified credentials; ignore `x-user-id` and caller-supplied role claims.
2. Resolve organization/project/team/tenant scope from canonical server-side membership records.
3. Load and mutate sessions only under verified owner and tenant predicates.
4. Create a server-owned immutable ExecutionContext for the request.
5. Pin WorkflowDefinition/version and create a WorkflowRun; reject caller-supplied executable graph objects in production.
6. Route every agent/capability execution through one mandatory runtime adapter.
7. Preserve principal and scope through graph nodes, tools, functions, pipelines, connectors, and nested calls.
8. Require operation-bound HITL approval where policy demands it.
9. Persist idempotency claims, execution lifecycle, and audit evidence durably and atomically.
10. Re-authorize exact capability/resource at execution and egress.

## 5. Recommended remediation order

1. **Immediate P0 containment:** remove header-trusted identity; disable unauthenticated pipeline-run ingress; prevent session load/write without owner predicates.
2. **Session ownership:** implement user + tenant scoped load and conditional save; audit existing session rows before any data migration.
3. **Graph convergence:** route capability and legacy agent execution through one adapter; reject unbound production execution.
4. **ExecutionContext:** introduce immutable server-created principal/scope/workflow/artifact/capability/approval context.
5. **Gateway hardening:** replace catch-all proxy with explicit route/method authorization.
6. **Durability:** make idempotency and execution audit persistent and concurrency-safe.
7. **Acceptance tests:** spoofed x-user-id, cross-user session read/write, team scope spoofing, duplicate session IDs, arbitrary inline pipeline, VALIDATED binding execution, adapter bypass, replayed execution key, missing internal secret, and unknown proxy route.

## 6. Acceptance gates

- An unverified identity header never authenticates a request.
- Session IDs cannot be used to read or overwrite another principal's state.
- A session's owner cannot be changed by updating embedded JSON or upsert payload.
- Client-provided team/project/tenant values are not trusted until membership is verified.
- No production agent/capability path calls `universalAgent` outside the mandatory runtime boundary.
- VALIDATED bindings cannot execute if the contract requires ACTIVE.
- Duplicate execution idempotency keys cannot create concurrent duplicate work.
- Pipeline ingress cannot execute arbitrary caller-supplied graph objects.
- Unknown proxy paths/methods and missing internal credentials fail closed.
- Audit and execution records survive process restart and concurrent requests.

## 7. Change and validation statement

- Documentation only.
- No application source files modified.
- No Supabase project, database, schema, RLS, migration, or data changed.
- No secrets, keys, environment variables, or credentials accessed or changed.
- No tests, build, CI, or runtime execution performed.
- No branch merge or deployment performed.
