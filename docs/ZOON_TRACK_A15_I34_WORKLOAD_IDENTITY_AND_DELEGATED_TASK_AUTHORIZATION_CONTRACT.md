# ZOON Track A15-I34 — Workload Identity and Delegated Task Authorization Contract

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **CONTRACT DEFINED / RUNTIME IMPLEMENTATION BLOCKED ON B1 CANONICAL IDENTITY**
Execution class: **Architecture and source-contract review; no runtime authorization code or database changes**

## 1. Executive decision

Zoon must distinguish four principals:
1. Human user authenticated by the independent Zoon Auth project.
2. Registered workload principal representing a worker/service deployment.
3. Desktop device principal representing a registered Developer Desktop or Business Desktop installation.
4. External connector principal representing a customer-authorized integration.

These principals are not interchangeable. A worker must never impersonate a human by copying `userId`, `tenantId`, `projectId`, or role values from a queue payload.

**Decision:** implement workload identity as a server-registered, audience-bound machine principal. A worker receives no general user session and no reusable service-role credential. For each task, a trusted dispatcher creates a short-lived, single-purpose delegation grant referencing a durable task authorization record. The worker proves its workload identity, redeems the grant once, and receives an opaque task-scoped execution context from the server.

The runtime factory is intentionally not implemented against the transitional schema. I19 establishes that canonical memberships, tenant ownership and entitlements do not yet exist in an authoritative independent database. An in-memory registry or signed token with self-declared tenant claims would merely package untrusted authority.

## 2. Principal taxonomy and trust boundaries

| Principal | Authentication proof | Authority source | Must not be treated as |
|---|---|---|---|
| Human | Zoon Auth access token verified server-side | Canonical active membership, scoped roles, entitlement and policy | A worker or desktop device |
| Workload | Workload credential or asymmetric key registered to a deployment | Active workload registration, environment, allowed task classes and audience | A human user or tenant owner |
| Desktop device | Device key proof + server-side device registration and revocation state | Device registry plus the signed-in human's current authorization | Proof of human membership or license |
| Customer connector | Server-side connector identity/credential reference | Tenant-owned connection, grant, capabilities and owner consent | A generic platform administrator |

The existing `DeviceIdentityEngine` is process-local and accepts `owner_id` from registration input; it is not a production device authority. It must not be reused as a workload registry. The existing `TrustedActorScope` is a transitional structural object with DEFAULT_ORG and legacy membership behavior; it is not an ExecutionContext.

## 3. Logical data model for B1/B2 review

These are logical entities, not executable SQL. Exact columns, constraints, indexes, grants and RLS policies must be reviewed before B2.

### 3.1 Workload registry

- `zoon_workload_principals`
  - stable workload principal ID;
  - immutable workload key;
  - workload class (queue-worker, scheduler, webhook-dispatcher, maintenance);
  - environment and deployment identity;
  - lifecycle status (pending, active, suspended, revoked);
  - allowed audiences and task classes;
  - credential/key reference, key version and rotation state;
  - created/approved/revoked metadata and monotonic version.
- `zoon_workload_credentials`
  - workload principal FK;
  - public key or opaque secret reference (never plaintext secret);
  - credential type, key ID, validity window, status and rotation lineage;
  - last-used and revocation evidence.
- `zoon_workload_capability_grants`
  - workload principal FK;
  - explicitly allowlisted task classes and operations;
  - optional environment/project constraints;
  - status, effective interval, issuer and version.

A workload principal must not receive a global tenant wildcard or a generic "admin" role. Deployment identity and workload capability are separate from customer authorization.

### 3.2 Durable task authority

- `zoon_execution_tasks`
  - task ID and unique idempotency key;
  - originating principal and authorization-decision reference;
  - immutable organization/project/tenant scope where applicable;
  - task class, audience and minimal payload reference;
  - pinned agent/workflow/connector artifact IDs and versions/digests;
  - status, attempt budget and timestamps;
  - cancellation/revocation state and authority version.
- `zoon_task_delegation_grants`
  - grant ID, task ID, workload principal ID;
  - audience, exact operation set and resource scope;
  - issued-at, not-before, expiry and one-time redemption state;
  - nonce/JTI and replay-protection evidence;
  - originating authorization decision and policy version.
- `zoon_task_attempts`
  - task ID, attempt number, workload principal;
  - lease ID, fencing token, lease expiry and heartbeat;
  - start/end state, safe failure code and correlation ID.
- `zoon_task_audit_events`
  - append-only claim, redemption, renewal, cancellation, revocation, side-effect and completion events.

Payload data is not authority. The task record is the canonical owner/scope source. Payload may contain business input and opaque references, but not permission claims.

## 4. Credential and delegation protocol

### 4.1 Workload authentication

Preferred production design:
- asymmetric workload key pair or supported platform workload identity;
- private key held by the deployment secret boundary, never committed or sent to the browser;
- server pins the registered public key and credential version;
- short-lived proof binds method, endpoint, audience, timestamp, nonce and body digest;
- strict clock skew, nonce replay detection, key rotation and immediate revocation.

A local development credential may be used only in development/test with explicit environment gating. It must not be accepted in production. Do not reuse `INTERNAL_API_KEY` as a universal worker credential.

### 4.2 Task dispatch and delegation

1. A verified human/API action or trusted system event requests a task.
2. The server resolves canonical human/service authority and evaluates the exact task capability.
3. The server writes an immutable task record and authorization decision atomically.
4. The dispatcher selects a workload principal whose registered capabilities include the task class and audience.
5. The server issues a short-lived, single-task delegation grant. The grant contains only opaque task/grant identifiers and bounded protocol claims; it is not a bearer token granting general tenant access.
6. Worker authenticates as its registered workload principal and redeems the grant once.
7. The server verifies workload status, grant audience, task state, idempotency, expiry, replay status, task ownership, membership/entitlement/grant versions and revocation state.
8. The server constructs a non-serializable task ExecutionContext in trusted server memory.
9. Repositories accept only that context and derive tenant/project/resource predicates from it.
10. Immediately before external or irreversible side effects, the server revalidates task cancellation, workload status and the relevant user/tenant/connector grants.
11. Completion/failure is committed only if the current attempt still owns the lease and fencing token.

### 4.3 Do not pass authority in payload

Forbidden authority inputs include:
- `userId`, `organizationId`, `projectId`, `tenantId` as permission evidence;
- `role`, `isAdmin`, `isApproved`, `authorized`, or caller-set security level;
- raw user JWT copied into queue payload;
- connection DSN, service-role key, private key or reusable connector secret;
- caller-selected agent artifact digest without server-pinned publication record.

Identifiers may be carried as lookup hints only when the server independently verifies them against the task record. They never establish access.

## 5. Opaque TaskExecutionContext contract

The production context is created only by the server-side authority factory. It should be a branded/opaque object whose constructor is private to the authority module and whose instance is not accepted from JSON, headers, cookies, local storage or queue payload.

Minimum server-held fields:
- context ID and schema version;
- authenticated workload principal ID, credential version and environment;
- task ID, attempt ID, lease ID and fencing token;
- audience and explicit operation/capability set;
- canonical organization/project/tenant scope;
- originating actor reference and authorization-decision ID;
- membership, entitlement, connector-grant and policy versions;
- pinned artifact IDs, versions and content digests;
- issue/expiry time and correlation ID.

Context is not a portable authorization token. Crossing process boundaries requires a fresh server-side redemption, not serializing this object.

Repositories must require the opaque context, not a plain `{ userId, tenantId, role }` object. The database query must include exact scope predicates, and RLS must independently enforce the same boundary.

## 6. Queue lease and side-effect protocol

Required invariants:
- atomic claim using `FOR UPDATE SKIP LOCKED` or equivalent transaction/CAS;
- one current lease owner per attempt;
- monotonically increasing fencing token per task;
- lease expiry and heartbeat with bounded extension;
- all progress/completion/failure updates compare task ID + attempt ID + lease ID + fencing token;
- stale workers cannot commit after lease expiry or reassignment;
- idempotency key is enforced by a unique database constraint;
- retries have bounded attempts and classified retryable/permanent errors;
- external operations use connector idempotency where supported;
- a worker disconnect is not interpreted as proof that the external process stopped;
- cancellation and revocation are checked before each irreversible side effect;
- workflow, agent, skill, tool and connector versions are pinned for the task lifetime.

## 7. Proposed server module boundaries

Implementation order after B1/B2:
1. `src/core/security/workload-identity-contract.ts` — type contracts only; no secrets or authority factory.
2. `src/lib/auth/verify-workload-proof.ts` — server-only proof verification and replay guard.
3. `src/core/execution/task-authority-factory.ts` — canonical task/grant/workload revalidation and opaque context construction.
4. `src/core/execution/task-repository.ts` — scoped durable task creation, claim, heartbeat and transitions.
5. `src/core/execution/workload-dispatcher.ts` — capability-aware dispatch and one-task grant issuance.
6. `src/core/execution/task-context.ts` — opaque context type, unforgeable construction boundary.
7. `src/core/execution/side-effect-gate.ts` — revalidation immediately before external writes.
8. `src/core/safety/queue-processor.ts` — replace the current fail-closed legacy worker only after the preceding modules and tests are complete.

No direct Supabase service-role client should be constructed inside worker business logic. Infrastructure access stays behind server-only repositories.

## 8. API contract

Suggested internal endpoints (names provisional; do not implement before schema and auth review):
- `POST /api/internal/workloads/tasks/claim`
- `POST /api/internal/workloads/tasks/{taskId}/redeem`
- `POST /api/internal/workloads/tasks/{taskId}/heartbeat`
- `POST /api/internal/workloads/tasks/{taskId}/complete`
- `POST /api/internal/workloads/tasks/{taskId}/fail`

Every endpoint:
- authenticates registered workload identity;
- enforces exact audience and workload capability;
- derives task scope from durable server records;
- rejects caller-supplied ownership/role claims;
- records audit evidence;
- uses conditional state transitions and fencing tokens;
- returns minimal data, never credentials or raw customer connection strings.

## 9. Revocation and key rotation

- Workload principal suspension/revocation blocks new grant redemption immediately.
- Existing leases are revalidated at heartbeat and before each sensitive side effect.
- Credential rotation supports overlapping old/new public keys for a bounded migration window; revoked keys cannot be revived by a worker.
- Human membership, entitlement, tenant connection grant or task cancellation changes invalidate the corresponding authority version.
- Revocation feed/cache must have a bounded freshness policy. If the worker cannot prove the required current revocation state, sensitive operations fail closed.
- Offline desktop trust is a separate protocol; workload delegation must never be accepted as desktop device trust.

## 10. Required security tests

- forged payload userId/tenantId/projectId does not change task ownership;
- workload A cannot redeem workload B's grant;
- wrong audience, task class or environment is denied;
- expired, replayed, revoked or not-yet-valid grant is denied;
- suspended workload cannot claim or heartbeat;
- revoked human membership/entitlement/connector grant blocks side effect;
- task scope cannot be changed after creation;
- duplicate idempotency key cannot create a second task;
- two workers cannot hold a valid lease concurrently;
- stale fencing token cannot complete or mutate;
- lease expiry/reclaim does not permit old worker writes;
- task cancellation prevents subsequent side effects;
- cross-tenant reads/writes and vector retrieval are denied by repository predicates and RLS;
- missing schema, failed authority lookup or stale revocation state denies by default;
- no secrets appear in logs, task payloads or API responses.

## 11. B0/B1/B2 dependency and current status

This contract does not close B0. The following remain prerequisites:
- canonical identity and membership schema/RLS;
- service-principal/workload schema and credential lifecycle;
- opaque ExecutionContext factory;
- scoped task repository and durable queue schema;
- route/service containment inventory;
- exposed credential rotation and provider audit;
- automated two-tenant, queue-race and revocation tests.

B1 remains the next database milestone after B0 is closed and the user explicitly approves creation of the independent Zoon Supabase project. B2 migrations must be applied only to that new project, never to Remony.

## 12. Explicit non-actions

- No runtime workload credentials generated.
- No service-role or environment variables changed.
- No SQL or migration created/applied.
- No Supabase project or external scheduler accessed.
- No routes re-enabled; I33 queue worker remains fail-closed.
- No tests, typecheck, lint, build or workflow executed in this GitHub-only pass.
- No merge or deployment.
