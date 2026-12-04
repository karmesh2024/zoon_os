# ZOON TRACK A15-I1 — Tool, Connector & Human Approval Invocation Security Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit base commit:** `68be0f7926f61cd85270bab0e7fe4547118ada17`  
**Status:** Documentation-only targeted source audit. No application code, database, secrets, runtime, tests, CI, deployment, or production state changed.

## 1. Executive summary

The inspected invocation paths do not yet establish one mandatory, immutable authorization boundary for every Tool and Connector call. Several paths construct executable tools from database/plugin definitions and dispatch them to the orchestrator without carrying a verified principal, tenant/project scope, exact capability, approval reference, or idempotency context. The orchestrator's role guard is not equivalent to tenant/resource authorization and can be bypassed by mutable state in some paths.

The HITL route forwards a caller-provided JWT inside JSON to a backend rather than authenticating the request at the Zoon API boundary. The orchestrator creates pending approvals from function name and parameters, but the inspected approval route does not visibly bind a verified approver decision to a canonical operation digest or enforce one-time consumption.

Connector-related classes include useful concepts (scoped grants, allow-listed Odoo read methods, credential references), but the inspected implementations contain caller-controlled approval booleans, demo/default authorization inputs, process-local state, and simulated connector credentials. They are not evidence of production-grade connector isolation.

**Overall conclusion:** do not treat these paths as production-authorized. Preserve the existing A5 Mother Core server guards and apply the same deny-by-default containment to tool, function, and connector execution until a server-side execution authorization boundary is implemented and tested.

## 2. Findings

### A15-I1-TC-01 — Dynamic tool execution drops execution identity and scope
**Severity: P0**

Files:
- `src/core/tools/tool-registry.ts`
- `src/core/swarm/universal-agent.ts`
- `src/core/functions/orchestrator.ts`

Evidence:
- `fetchAgentTools(agentKey, teamId?)` accepts a team identifier but the shown database reads are not constrained by that team/project/tenant.
- `createDynamicTool()` invokes its handler with only tool metadata (`toolName`, `skillType`, `handlerId`, `pipelineId`); it does not pass a verified principal or immutable execution context.
- `fetchAgentTools()` dispatches every discovered skill through `executeSovereignFunction(functionRef, args)`, with no actor/scope argument.
- Dynamic skill discovery includes database skills, active plugin manifest skills, system skills, and native tools. The resulting callable tool set is assembled by name, without an authorization decision attached to each specific invocation.

Impact:
A tool invocation can reach the orchestrator without a verifiable user, organization, project, tenant, device, entitlement, or exact resource scope. A tool definition being active or visible to an agent is not proof that the current caller may execute it.

Required direction:
Build tool availability from a server-verified ExecutionContext and re-authorize at invocation time. Bind tool ID + immutable version + input digest + exact capability/resource to the authorization decision. Never accept client/agent-supplied scope as proof.

### A15-I1-TC-02 — Handler registry performs privileged database reads without visible tenant authorization
**Severity: P0**

File:
- `src/core/tools/handler-registry.ts`

Evidence:
- A module-level service-role Supabase client is constructed from `ZOON_SUPABASE_URL` and `ZOON_SUPABASE_SERVICE_ROLE_KEY`.
- `inventory_audit` reads `warehouse_inventory` using that admin client without an actor, tenant, project, or resource-scope parameter.
- `handleFinancialStats` reads `waste_collection_items` with the same admin client and returns rows and aggregate profit.
- The handlers accept only `args`; there is no authorization context parameter in the inspected registry contract.

Impact:
If these handlers are reachable through agent tools, the service-role query bypasses row-level policies and has no visible per-customer boundary in the handler itself. The report does not claim the underlying tables are Zoon-owned or that every caller is exposed; it identifies the absence of a demonstrated authorization boundary in this code path.

Required direction:
Move privileged data access behind server-only domain services that require verified tenant/resource scope, use narrow queries and explicit column allow-lists, and fail closed if scope cannot be established. Do not expose generic service-role clients to tool handlers.

### A15-I1-TC-03 — Orchestrator policy checks can be lowered or bypassed by mutable state
**Severity: P0**

File:
- `src/core/functions/orchestrator.ts`

Evidence:
- `executeSovereignFunction(functionId, state, isInternalApproval)` accepts arbitrary state and a caller-supplied boolean.
- The direct library-handler path calls `isToolAllowed()` but derives `agentKey` and `securityLevel` from state, with defaults.
- The database-function path skips `isToolAllowed()` entirely when `secLevel === 'off'`; that value is read from mutable `state.securityLevel`.
- The function may execute a registered library handler, invoke a Python endpoint, or recursively call `runPipeline(fn.pipeline_id, filteredArgs)`. The recursive pipeline call receives filtered arguments rather than a verified immutable execution context.
- HITL handling uses a boolean `isInternalApproval` and later a state flag `_hitl_approved`; these are not cryptographic or server-verified approval evidence.

Impact:
An agent or upstream caller able to influence state may lower the security level, select an agent identity, or assert approval state. Nested pipeline execution can lose the original identity and authorization envelope. Role/tool allow-lists are not a substitute for tenant, entitlement, connection, and resource authorization.

Required direction:
Remove caller-controlled security-level and approval bypasses. Pass a server-created, immutable ExecutionContext. Every nested function/pipeline call must preserve the same principal/scope and obtain a child authorization decision limited to the parent grant. Unknown or missing context must deny.

### A15-I1-TC-04 — HITL API does not establish verified approver identity at the Zoon boundary
**Severity: P0**

File:
- `src/app/api/zoon/hitl-approve/route.ts`

Evidence:
- The route reads the request body and extracts the Authorization header as a string, then forwards that value inside JSON as `userJwt`.
- It does not visibly call the Zoon `get-current-user` verification path or validate the approver's organization/project/tenant authority before forwarding.
- The forwarded internal header uses `process.env.INTERNAL_API_SECRET || ''`, so a missing secret becomes an empty value rather than a fail-closed configuration error.
- The route forwards the caller body to the backend with the supplied token appended.

Impact:
The Zoon route itself does not prove who approved, whether that person has approval authority over the requested resource, or whether the JWT belongs to the Zoon project. Backend enforcement may exist outside the inspected repository; this audit cannot verify it.

Required direction:
Authenticate with Zoon-specific server verification, resolve approver permissions and scope server-side, require a configured internal service credential, and send a signed/verified approval command—not a raw user-supplied JWT field.

### A15-I1-TC-05 — Pending approval record is not visibly bound to an immutable operation
**Severity: P0**

File:
- `src/core/functions/orchestrator.ts`

Evidence:
- Pending approval rows are inserted with `function_name`, `parameters`, `status: 'pending'`, and `requested_by: 'Zoon Engine'`.
- The shown record does not include a canonical operation digest, workflow/run/node identity, exact connector/resource/action, policy version, requester principal, expiry, or idempotency key.
- Execution can be allowed through `isInternalApproval` or `state._hitl_approved` flags rather than a verified, one-time approval record.

Impact:
The inspected contract does not prevent an approval from being detached from the exact operation, replayed, or reused after parameters or target resource change.

Required direction:
Approval must reference an immutable operation envelope (canonical payload digest, target resource, action, capability, tenant, artifact/version, and workflow/run/node), a verified approver, policy version, expiry, nonce/idempotency key, and one-time atomic consumption. Any material parameter change requires a new approval.

### A15-I1-TC-06 — Credential proxy trusts caller-provided approval booleans and agent identifiers
**Severity: P0**

File:
- `src/core/security/credential-proxy-integration.ts`

Evidence:
- `requestCapabilityProxySession()` accepts `tenantId`, `connectionId`, `capabilityName`, `connectionOwnerApproved`, and `agentId` as ordinary parameters.
- It treats `connectionOwnerApproved === true` as proof of owner approval.
- It calls the Credential Broker with hard-coded `deploymentId: 'dep-client-runtime-node-01'`, `action: 'READ'`, and `businessApproved: true`.
- It returns a one-hour session descriptor and a masked placeholder bearer header; the inspected method does not demonstrate a real broker-to-connector dispatch or a durable approval lookup.
- Endpoint registrations and allowed capabilities are held in a process-local Map.

Impact:
A caller may assert tenant, agent identity, and approval status. A hard-coded deployment and business approval cannot represent customer-specific authorization. Process-local endpoint registration is not durable or centrally governed.

Required direction:
Resolve connection ownership, tenant, deployment, approval record, capability, and resource scope from trusted server-side records. Derive the actor from verified identity. Enforce least-privilege scopes and short TTLs; do not issue a proxy session on caller-supplied booleans.

### A15-I1-TC-07 — Credential Broker authorization inputs are permissive and state is process-local
**Severity: P1 (P0 if wired to production customer data)**

File:
- `src/core/security/credential-broker-service.ts`

Evidence:
- The PDP method defaults `businessApproved` and `connectionApproved` to `true`, and defaults `licenseStatus` to `ACTIVE`.
- Connector registrations, grants, revocations, and audit records are stored in static Maps/arrays.
- The inspected API receives subject, tenant, deployment, capability, connector, resource, action, and approval statuses as caller-supplied arguments; it does not independently resolve their provenance.
- The implementation signs grants with the legacy `RealCryptoEngine`, whose unsafe fallback behavior is already documented in A13/A15-I1 crypto findings.

Impact:
Defaults can create an allow decision when the caller omits approval evidence. Process restarts lose grant/revocation/audit state. A signed token does not repair untrusted authorization inputs or the legacy crypto defects.

Required direction:
Make approval/license/tenant/connector state mandatory and server-resolved; default to deny. Persist grants and revocations durably with atomic single-use consumption. Replace legacy crypto with the approved provider-neutral server-side CryptoProvider before any production use.

### A15-I1-TC-08 — Connector runtime validator is a simulation, not a real credential boundary
**Severity: P1**

File:
- `src/services/connector-runtime-validator.ts`

Evidence:
- The private CredentialBroker class contains hard-coded sample connector IDs and credential-like values.
- Validation checks only whether a connector ID exists in that static Map; the inspected methods return canned endpoint identities and canonical sample data rather than demonstrating a real authenticated external read.
- The default tenant is a fixed sample tenant.

Impact:
A HEALTHY result is not evidence that customer credentials were securely retrieved, that the external system authenticated the request, or that the caller is authorized for the tenant/resource.

Required direction:
Keep this explicitly labelled as a simulation/test harness. Production health checks must use a server-side secret broker, verified connection ownership, outbound destination controls, and an actual bounded read operation whose evidence is independently recorded.

### A15-I1-TC-09 — Odoo connector test can report success after failed connectivity/authentication
**Severity: P1**

File:
- `src/domains/bd-connect/odoo-connector-service.ts`

Evidence:
- `testOdooConnection()` catches version and authentication failures and continues.
- If authentication does not return a valid UID, the method substitutes UID `2`.
- It fabricates a model list and row counts using random values and may return `success: true`.
- `assertSafeReadOperation()` is a useful method allow-list, but the inspected `executeJsonRpc()` itself accepts arbitrary service/method/args and does not call that guard internally.

Impact:
A failed or unauthenticated connection test can appear healthy. The read-only guard can be bypassed by a caller that invokes the lower-level RPC method directly.

Required direction:
Fail closed on version/authentication errors; never synthesize a UID, model inventory, or successful status. Enforce the method allow-list inside the only callable RPC execution boundary, and separately constrain models, fields, domains, row limits, endpoint destinations, and tenant ownership.

### A15-I1-TC-10 — Function execution endpoint is a mock and must not be mistaken for an execution boundary
**Severity: P1**

File:
- `src/app/api/zoon/functions/run/route.ts`

Evidence:
- The POST handler accepts `functionId` and `payload` and returns a success-shaped response echoing the payload.
- No authentication, authorization, registered-function lookup, or execution occurs in the shown handler.

Impact:
Callers may mistake a success-shaped mock response for a secured execution result. It is not a real authorization or execution implementation.

Required direction:
Keep it clearly disabled/test-only until replaced with authenticated, authorized server execution. Return a non-success unavailable response in production rather than echoing a success-shaped mock.

## 3. Positive controls and limits of this audit

- Odoo's explicit read-method allow-list is a useful starting policy, but it is not enforced inside the lower-level RPC method in the inspected code.
- Credential Broker token shape includes tenant, deployment, capability, connector, resource scope, action, expiry, invocation limit, nonce, and policy version. These are good contract fields, but their values and backing state are not independently trusted in the inspected implementation.
- Some backend HITL enforcement may exist outside this repository; it was not available for verification from the inspected route.
- This was a targeted source audit of the listed paths, not a full repository-wide call graph or runtime penetration test.

## 4. Required unified contract

Every tool/function/connector invocation should receive one server-created immutable execution envelope containing at minimum:

- verified user/service principal and authentication provenance;
- organization, project, tenant, device, and deployment scope;
- workflow definition/version, run, node, agent identity, and parent invocation;
- exact tool/function/connector ID and immutable version;
- exact capability, action, resource scope, and canonical input digest;
- artifact digest and trust status where applicable;
- entitlement/license reference and policy version;
- approval record reference bound to the same operation digest;
- trust/revocation snapshot sequence and validity;
- idempotency key, invocation budget, deadline, and trace ID.

No agent, tool, plugin, connector, or nested pipeline may replace the principal, widen scope, lower security, assert approval, or omit required context. Child invocations must be attenuated from the parent context and independently authorized. Authorization must be re-evaluated at execution/egress, not only when tools are listed.

## 5. Recommended remediation order

1. **Containment:** disable or quarantine production-reachable paths that use client-supplied identity/approval flags, service-role handlers without tenant scope, or success-shaped connector mocks.
2. **ExecutionContext:** define and enforce one immutable server-created context across agent → tool → function → pipeline → connector.
3. **HITL:** create an operation-bound approval record and authenticated approval API with atomic one-time consumption.
4. **Connector Broker:** server-resolve connection ownership and secrets; bind each grant to exact resource/action/capability and tenant.
5. **Tool registry:** scope discovery and invocation; remove direct admin DB access from generic handlers.
6. **Connector adapters:** enforce destination/model/field/method allow-lists in the actual outbound call boundary and fail closed.
7. **Evidence:** add negative tests for spoofed identity, tenant crossover, omitted approvals, stale/replayed approvals, nested calls, capability substitution, connector revocation, and process restart.

## 6. Acceptance gates

- Missing or invalid verified principal/scope always denies.
- A tool visible to an agent cannot be invoked without an invocation-time authorization decision.
- Nested function/pipeline calls preserve actor and scope; child grants cannot exceed parent grants.
- A service-role query cannot execute without verified tenant/resource scope and narrow data projection.
- HITL approval is bound to an immutable operation digest and cannot be replayed or reused.
- Caller-supplied booleans and state flags cannot assert owner approval, business approval, or internal approval.
- Connector calls are denied on missing credentials, failed authentication, unknown endpoint, unauthorized model/field/method, expired/revoked grant, or tenant mismatch.
- Connector validation cannot return HEALTHY/SUCCESS from fabricated fallback data.
- Grant consumption, revocation, and audit evidence survive process restart and are concurrency-safe.
- Legacy crypto failure causes denial; no placeholder signature or fake hash is accepted.

## 7. Change and validation statement

- Documentation only.
- No application source files modified.
- No Supabase project, database, schema, RLS, migration, or data changed.
- No secrets, keys, environment variables, or credentials accessed or changed.
- No tests, build, CI, or runtime execution performed.
- No branch merge or deployment performed.
