# ZOON Track A15-I35 — End-to-End Execution Entry and Side-Effect Containment

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **LEGACY EXECUTION ENTRYPOINTS FAIL-CLOSED / CANONICAL TASK RUNTIME NOT IMPLEMENTED**
Execution class: **Source review and temporary runtime containment; no database operations**

## 1. Executive decision

I33 disabled the legacy queue consumer, but that alone did not close the execution surface. I35 identified multiple in-process entrypoints that could execute agents, caller-supplied pipeline graphs, or autonomous feedback mutations without a canonical task ExecutionContext.

Temporary fail-closed guards were added at the core entrypoints so internal callers cannot bypass disabled HTTP/queue boundaries. This is a deliberate temporary loss of execution availability. It is not a substitute for the canonical runtime implementation.

## 2. Execution paths reviewed

### 2.1 HTTP and background ingress

- `POST /api/zoon/pipelines/run` is already fail-closed with HTTP 503.
- `POST /api/zoon` remains fail-closed from I8.
- `POST /api/webhook` remains fail-closed from I7/I20.
- `triggerZoonAgent(userId, prompt)` still posts caller-supplied userId and messages to the disabled `/api/zoon` route with an optional static internal key. It is not an acceptable future workload delegation protocol.
- `processWebhookEvent(userId, payload)` is fire-and-forget and calls that trigger. It must be replaced with durable server-authorized task submission, not restored as a direct execution path.

### 2.2 Agent execution

`src/core/swarm/universal-agent.ts` exported `universalAgent(agentKey, state, options)` and accepted a plain `ZoonState`. The path loads agent configuration and skills, builds tools, and can reach SMITH. The inspected SMITH branch used `state.userId || "admin"`. There was no mandatory opaque task ExecutionContext at the function boundary.

The delegation pipeline calls `universalAgent` directly. Blocking this core entrypoint also blocks that legacy direct delegation path until it is migrated.

### 2.3 Pipeline engines

Two separate pipeline engines exist:

- `src/core/functions/pipeline/pipeline-engine.ts` accepts a saved pipeline ID, a caller-supplied graph object, or a linear array of steps. It imports the generic Supabase client and can invoke `executeSovereignFunction`.
- `src/core/swarm/pipeline/pipeline-engine.ts` accepts a pipeline object and plain `ZoonState`, then invokes `universalAgent` for agent nodes.
- `src/core/swarm/pipeline/pipeline-loader.ts` reads active/deployed pipelines using the Zoon admin client, but the query does not establish project/tenant ownership and caches globally in process.

The public HTTP pipeline routes are already disabled. The two engine entrypoints still needed independent containment because internal callers can bypass those routes.

### 2.4 Autonomous feedback mutation

`FeedbackLoopService.checkAndAdjust(agentKey)` and `checkAllAgents()` are public methods. The implementation reads experiences and agent configuration globally by agent key, then generates an LLM suggestion and writes directly to `zoon_agents`. It also writes a synthetic all-zero actor ID to the action log. Cooldown lookup is not scoped by agent key.

This behavior is not acceptable as authorization or as an autonomous control-plane mutation. Learning may produce a proposal; a separately authorized approval action must apply it.

### 2.5 State and tool side effects

I10/I29/I30 already documented that StateManager reads/saves by session ID and caller-supplied state user/team IDs; memory producers and tools accept plain user/session identifiers; tool execution has no mandatory context parameter. These findings remain open and are not fixed by I35.

## 3. Runtime containment changes committed

The following exported entrypoints now fail immediately:

| File | Guard | Effect |
|---|---|---|
| `src/core/swarm/universal-agent.ts` | `ZOON_EXECUTION_AUTHORITY_REQUIRED` | Stops direct agent execution and legacy delegation before config/tool/memory access |
| `src/core/functions/pipeline/pipeline-engine.ts` | `ZOON_EXECUTION_AUTHORITY_REQUIRED` | Stops saved, inline graph and linear pipeline execution before database access |
| `src/core/swarm/pipeline/pipeline-engine.ts` | `ZOON_EXECUTION_AUTHORITY_REQUIRED` | Stops direct swarm pipeline execution before agent dispatch |
| `src/core/safety/feedback-loop.ts` | `ZOON_FEEDBACK_APPROVAL_REQUIRED` | Stops both per-agent autonomous adjustment and global feedback scan |

The I33 queue worker remains fail-closed with `ZOON_QUEUE_AUTHORITY_REQUIRED`.

These guards are intentionally placed at exported core entrypoints, not only UI/API routes, to reduce the risk of an internal caller bypassing route containment.

## 4. What is not claimed

- No exhaustive repository-wide call graph is proven. GitHub code search returned no indexed matches for the targeted call expressions; that is not evidence that no callers exist.
- No external scheduler, hosting cron, database trigger, or live queue was inspected.
- The pipeline loader's global cache and unscoped pipeline query are not fixed; execution is blocked at the engines until a scoped repository exists.
- StateManager, memory producers, tool handlers, direct connector calls, and all other service-role write paths are not yet migrated to the opaque task context.
- The current guards may break legacy features that depended on these engines. This is intentional until the secure execution boundary is implemented.

## 5. Required replacement architecture

1. Canonical B1/B2 identity, organization/project/tenant membership, entitlement and RLS.
2. Registered workload principals and credential rotation/revocation.
3. Durable task record and single-use audience-bound delegation grant.
4. Server-only opaque TaskExecutionContext factory.
5. Scoped repositories for agent configuration, pipeline definitions, memory, state, skills, tools and connectors.
6. Atomic task claim, lease, heartbeat, fencing and idempotency.
7. Side-effect gate that revalidates task, workload, membership, entitlement and connector grants immediately before external writes.
8. Feedback learning produces versioned proposals; approval applies changes with a verified actor and audit.
9. Cross-tenant, forged-payload, stale-lease, replay, revocation and duplicate-execution tests.

Only after these modules and tests exist should the fail-closed guards be replaced. Do not remove them merely to restore a UI button or API response.

## 6. Verification

- Updated source files were fetched again from the branch and the expected guard strings were confirmed present.
- This was source inspection only. No local runtime execution, test suite, typecheck, lint, build, or GitHub Actions workflow was run.
- No database, SQL, migration, environment variable, key, credential, Supabase project, Remony project, or Neon setting was changed.
- No merge or deployment occurred.

## 7. B0 impact

B0 remains OPEN. I35 closes several legacy direct execution bypasses but also confirms the actual runtime replacement remains substantial. The independent Zoon database is still the next database milestone after B0 and explicit B1 approval; no migration is to be applied to Remony.
