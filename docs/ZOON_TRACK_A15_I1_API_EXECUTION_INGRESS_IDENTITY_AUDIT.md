# ZOON TRACK A15-I1 — HTTP API Execution Ingress and Identity Boundary Audit

**Status:** Targeted route audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Selected Next.js API routes that proxy to the Zoon backend, trigger pipeline/function execution, handle HITL approval, and resolve user identity.

## 1. Executive assessment

The source audit found execution-facing HTTP routes whose visible handlers do not consistently establish a verified user identity, tenant/project scope, entitlement, capability authorization or approval evidence before invoking execution logic or forwarding a request.

The most important findings are:
- `POST /api/zoon/pipelines/run` calls `runPipeline()` without visible authentication or authorization in the route.
- `POST /api/zoon/functions/run` returns a simulated execution response and performs no visible authentication/authorization.
- `POST /api/zoon` accepts a non-zero `x-user-id` header as identity without verifying it; JWT verification is attempted only when the header is absent/zero.
- `POST /api/zoon/hitl-approve` forwards the bearer token as a JSON field named `userJwt` to the backend, rather than forwarding a standard Authorization header for backend verification in the inspected request.
- The catch-all `/api/zoon/[...slug]` proxy forwards Authorization and an internal secret, but defaults the internal secret to an empty string and does not visibly validate user identity or scope before forwarding.

These findings concern the inspected Next.js route handlers; the backend service may have additional controls, but those were not verified in this audit.

No source code, database, environment, secrets, keys, production state, tests or builds were changed or executed.

## 2. Confirmed findings

### 2.1 P0 — Pipeline execution route has no visible authentication or authorization

File: `src/app/api/zoon/pipelines/run/route.ts`

Observed:
- Parses request JSON.
- Accepts caller-provided `userId`, defaulting to the literal `admin`.
- Calls `runPipeline()` directly.
- Does not visibly call `get-current-user`, `resolveTrustedActorScope`, a Mother Core entitlement gate, or capability/tenant authorization.

**Impact:** At the inspected route boundary, a caller can request pipeline execution without the handler establishing a verified principal or authorization scope.

**Required behavior:** Authenticate the request using Zoon-specific verified identity; derive actor, organization, project and tenant exclusively from trusted server context; authorize the exact pipeline and capabilities; enforce policy before execution; persist audit evidence. Never accept `userId` from the body as authority.

### 2.2 P0 — Main Zoon chat/swarm route trusts a client-supplied x-user-id

File: `src/app/api/zoon/route.ts`

Observed:
- `resolveUserId()` immediately returns any non-empty `x-user-id` value other than NIL UUID.
- Supabase JWT verification occurs only when that header is absent or NIL.
- The resolved ID is then used for rate limiting, session state and memory writes.
- The route invokes `swarmGraph.stream()` or `swarmGraph.invoke()`.

**Impact:** A caller can supply another user's non-zero ID in the header and bypass the route's JWT identity resolution. This is an identity spoofing risk on a primary agent execution entry point.

**Required behavior:** Always derive user identity from a verified Zoon JWT/session. Ignore client-supplied user ID headers as identity evidence. If a user ID header is retained for correlation, compare it with the verified subject and reject mismatches.

### 2.3 P0 — HITL approval route transports JWT as body data

File: `src/app/api/zoon/hitl-approve/route.ts`

Observed:
- Reads the Authorization header and strips the Bearer prefix.
- Sends the resulting JWT inside JSON body as `userJwt`.
- Sends `x-internal-secret`, which defaults to an empty string.
- The inspected proxy route does not validate the JWT or bind the approval to verified actor/scope.

**Impact:** Authentication becomes an application-level body convention instead of a standard verified request identity. Approval authority and request binding cannot be established from this handler.

**Required behavior:** Forward Authorization as a standard header over a protected service-to-service channel. Backend must validate the JWT with Zoon Auth, resolve the verified approver, validate approval role/scope/expiry and bind the decision to the exact deployment/artifact digest. Missing internal credentials must fail closed.

### 2.4 P1 — Catch-all backend proxy has an empty-secret fallback and no visible scope gate

File: `src/app/api/zoon/[...slug]/route.ts`

Observed:
- Proxies arbitrary slug paths and GET/POST/PUT/PATCH/DELETE methods.
- Sets `x-internal-secret` to `process.env.INTERNAL_API_SECRET || ''`.
- Forwards Authorization if present.
- Does not visibly authenticate or authorize the user, constrain allowed backend paths/methods, or bind the operation to a verified project/tenant.
- Uses a default backend URL if the environment variable is missing.

**Impact:** The frontend proxy is a broad forwarding boundary, not a policy-enforcing API gateway. Empty internal-secret configuration can silently reach the backend as an empty credential rather than fail at startup/request time.

**Required behavior:** Require backend URL and service credential at startup; fail closed if missing. Use an explicit route/method allowlist, verified user identity, scoped authorization and request correlation. Backend must independently verify all authority; the proxy secret must never replace user authorization.

### 2.5 P1 — Function run route is a placeholder, not a secured execution API

File: `src/app/api/zoon/functions/run/route.ts`

Observed:
- Accepts `functionId` and payload.
- Returns a string claiming execution and echoes the payload.
- Does not visibly authenticate or authorize.

**Impact:** It is currently a mock endpoint, but its public route shape may be mistaken by clients as an execution boundary. It must not be treated as production execution.

**Required behavior:** Mark as explicitly development-only/mock or replace with the canonical execution API. Production must never return execution success without an actual authorized execution record.

### 2.6 P1 — Current agents route is more restrictive, but not a general execution authorization boundary

File: `src/app/api/zoon/agents/route.ts`

Observed:
- Uses `resolveTrustedActorScope()`.
- Scopes reads to verified membership or system catalog.
- Blocks writes with 503 until canonical membership is available.

**Assessment:** This is a useful fail-closed pattern for agent CRUD, but it does not protect the other execution routes above. It should be preserved and reused as a pattern, not assumed to cover all Zoon endpoints.

## 3. API route inventory implications

The inspected route tree includes distinct routes for:
- `/api/zoon/pipelines/run`
- `/api/zoon/functions/run`
- `/api/zoon/hitl-approve`
- `/api/zoon/[...slug]`
- `/api/zoon` (main chat/swarm execution)
- `/api/zoon/agents` and `/api/zoon/agents/[id]`

These endpoints have different identity and enforcement behavior. The existence of a secured route such as `/api/zoon/agents` does not imply that execution endpoints are protected.

## 4. Required canonical API ingress contract

Every execution, publish, install, approval or privileged mutation endpoint must follow this order:

1. Validate required server configuration and service-to-service trust; missing secrets/configuration fail closed.
2. Verify the Zoon user JWT/session using the independent Zoon Auth project.
3. Resolve user, organization, project, tenant and device scope from verified server-side records.
4. Ignore client-provided actor IDs as authority; compare any supplied correlation ID with the verified subject.
5. Authorize operation, artifact, exact capability and resource scope.
6. Resolve entitlement and owner/connection approvals from authoritative records.
7. Enforce artifact digest, signer trust, revocation and runtime policy where execution is involved.
8. Execute only after all required checks pass.
9. Write durable audit evidence with correlation ID, verified actor, scope, policy version and decision.
10. Return a typed decision/result; never claim execution success for a mock or unexecuted operation.

## 5. Remediation order

1. P0: Remove trust in `x-user-id` from `/api/zoon`; require verified Zoon JWT identity.
2. P0: Secure `/api/zoon/pipelines/run` before calling `runPipeline()`.
3. P0: Rebuild HITL approval identity transport and server-side approval verification.
4. P1: Make catch-all proxy fail closed on missing internal secret/backend URL and add route/method allowlisting.
5. P1: Mark `functions/run` as mock-only or replace it with a real secured execution service.
6. P1: Apply a shared API ingress middleware/service to all execution and privileged routes.
7. P2: Add adversarial route tests: spoofed user ID, absent/invalid JWT, cross-tenant pipeline, unauthorized capability, missing internal secret, expired approval, replayed approval and duplicate execution request.

## 6. Audit limits

- This report is based on the listed Next.js route handlers on the named branch.
- Backend handlers/services behind the proxy were not fully traced, so this audit does not claim that no backend control exists; it records that the frontend route does not establish the relevant guarantees itself.
- No tests, build, CI, local request simulation, database query or production validation was performed.
- No source code or production state was changed.
