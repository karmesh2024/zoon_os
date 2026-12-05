# ZOON Track A15-I8 — Core Execution, State, and Trace Ingress Containment

Date: 2026-12-05  
Branch: `security/track-a-zoon-independent-identity-2026-12-04`

## Scope

Reviewed the core runtime and state boundaries, including:

- `src/core/execution/state-manager.ts`
- `src/core/execution/capability-handlers.ts`
- `src/core/functions/orchestrator.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/supabase-agent-registry.ts`
- `src/core/phase2/supabase-binding-store.ts`
- `src/core/smith/SupabaseMemory.ts`
- `src/core/tools/handler-registry.ts`
- `src/core/tools/tool-registry.ts`
- `src/core/swarm/pipeline/pipeline-loader.ts`
- `src/core/swarm/universal-agent.ts`
- `src/core/swarm/execution/dag-analyzer.ts`
- `/api/zoon`
- `/api/zoon/functions/run`
- `/api/zoon/trace/stream`

## Critical findings

1. **Chat execution ingress trusted a spoofable identity header.** The `/api/zoon` route returned `x-user-id` as the user identity before validating a JWT. It also loaded state by `session_id` only, then overwrote the loaded state's `userId` with the new request identity. The subsequent save upserts by `session_id`, creating a cross-user session takeover/overwrite risk. `teamId` was also accepted from the request body without canonical membership proof.
2. **Trace data was not session-authorized.** `/api/zoon/trace/stream` accepted a caller-selected session ID for both live SSE subscription and historical trace lookup without proving session ownership.
3. **A mock execution endpoint claimed success.** `/api/zoon/functions/run` returned a successful execution response containing the caller payload without performing the claimed operation.
4. **State persistence is not ownership-safe.** `StateManager.loadState(sessionId)` queries only by session ID. `saveState` and `finalizeSession` upsert on session ID and trust `state.userId` / `teamId` from the supplied state. The current schema and atomic owner-preserving write contract have not been verified.
5. **Agent registry tenant matching is not canonical authorization.** The registry reads all active agents through a privileged client and evaluates a tenant ID supplied in `query.tenantContext`. It treats `default_tenant` as a match for any requested tenant and accepts wildcard scopes. These are data labels, not verified membership.
6. **Binding persistence can silently become process-local.** `SupabaseBindingStore.saveBinding` falls back to a Map after database errors and still returns a binding. Status updates can update memory while ignoring database update errors; the atomic transition also has a local fallback when no database client exists. The field-pilot helper can synthesize an ACTIVE binding with a system actor and fabricated authorization snapshot.
7. **Runtime authorization and audit are incomplete.** `AgentRuntimeAdapter` receives a binding and request but does not receive a verified immutable principal/tenant context. Execution records are held in a process-local Map rather than durable audit storage. The request input is cast to `ZoonState` and passed to the agent runner.
8. **Orchestrator controls are caller-influenced.** The orchestrator accepts an `isInternalApproval` boolean, reads `securityLevel` from mutable state and permits the `off` level to bypass a database-function policy check. It also uses a fixed actor label when creating approval records.
9. **Core data services retain broad privileged access.** Capability handlers can fall back to generic `supabaseAdmin` / `supabase` clients when no user JWT is supplied. SMITH memory uses a service-role-first client for tool, episode, snapshot, and metrics operations, with several lookups keyed by tool or session ID rather than a canonical tenant/project scope. Tool and handler registries also query shared catalogs without an immutable actor scope.
10. **Pipeline loading crossed the project credential boundary.** The loader previously paired a generic Supabase URL/service-role fallback with Zoon variables. That credential fallback has now been removed, but its active-pipeline query and process cache are still global and lack a verified project/system scope. Do not treat the credential fix as a complete tenant-isolation fix.

## Containment applied

The following three externally reachable routes now fail closed with HTTP 503 and `ZOON_CANONICAL_AUTHORITY_REQUIRED`:

- `/api/zoon` — blocks the legacy chat-to-swarm execution ingress until identity and session ownership are fixed.
- `/api/zoon/functions/run` — disables the mock-success endpoint.
- `/api/zoon/trace/stream` — blocks unauthenticated live and historical trace access.

The pipeline loader now uses `getSupabaseAdmin()` from the server-only Zoon admin module. It no longer falls back to generic `SUPABASE_SERVICE_ROLE_KEY` or `NEXT_PUBLIC_SUPABASE_URL` credentials.

## Required implementation before restoring runtime

- Introduce a verified immutable `ExecutionContext` containing user, organization, project, tenant, device/session, entitlements, and operation permissions. Build it only from validated Zoon Auth and canonical database membership.
- Replace session-only state reads with owner-scoped reads. Design an atomic owner-preserving save/upsert contract; never overwrite a session belonging to another user.
- Make session and trace reads/writes enforce the same owner and project boundary, including SSE subscriptions and historical reads.
- Remove all `x-user-id`, body-supplied tenant/team/organization IDs, actor labels, approval booleans, and mutable security-level values as authorization evidence.
- Replace registry tenant labels and wildcard/default fallbacks with canonical project/tenant membership and explicit system-agent policy.
- Remove silent Map fallback from production binding persistence. Require durable atomic writes and durable execution audit; test concurrency and DB failure behavior.
- Make orchestrator approval authority server-derived and non-bypassable. A caller boolean must never approve HITL.
- Replace global SMITH/tool/handler/pipeline access with explicit system-catalog or project-scoped reads and writes.
- Keep all privileged clients Zoon-only and server-only. No generic Remony credential fallback.
- Add integration tests for spoofed identity, cross-user session IDs, cross-tenant bindings, unauthorized trace subscriptions, database outage, duplicate/idempotent execution, and HITL spoofing.

## Verification status

- Source changes committed to the dedicated Track A branch.
- No SQL or database changes were made.
- No Supabase project, Production environment, or secrets were changed.
- Tests, typecheck, build, real JWT tests, and two-tenant RLS tests have not been run.
- Core execution remains intentionally contained at the identified ingress routes; B0 remains OPEN.
