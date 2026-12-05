# ZOON Track A15-I32 — Background Trigger, Auto-Save, and Feedback Mutation Boundary

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Base inspected: `7f629b3eaba297d34b2e5c4db3d9927dc2b7397c`
Status: **BACKGROUND MUTATION PATHS REQUIRE CONTAINMENT / SCHEDULER SOURCE NOT LOCATED**
Execution class: **Targeted source audit; no runtime code or database changes**

## 1. Scope

Inspected:
- `src/core/webhooks/trigger-agent.ts`
- `src/core/safety/queue-processor.ts`
- `src/core/safety/judge-service.ts`
- `src/core/safety/feedback-loop.ts`
- `src/core/memory/auto-save.ts`
- package scripts and repository tree for cron/scheduler/queue producer paths.

## 2. Background trigger — caller-supplied user identity

`triggerZoonAgent(userId, prompt)` posts to `/api/zoon` with userId in JSON. It optionally attaches `x-internal-key` only if an environment variable is configured; otherwise it sends no workload authentication.

The current `POST /api/zoon` route is already fail-closed with HTTP 503, so this call does not currently establish a working execution path. However, the producer contract is unsafe for any future re-enable:
- userId is a caller-provided body field;
- an internal static key is not a workload identity or scoped authorization;
- there is no durable task record, tenant binding, idempotency key, or signed task grant;
- the caller logs success only when the route returns an OK response.

**Decision:** keep the route disabled. Replace the trigger with a server-to-server workload-authenticated task submission API. The server derives the user/tenant authority from a verified webhook principal or explicit delegated grant; it must not trust userId in the JSON body.

## 3. Queue producer / scheduler — still unresolved

The repository tree includes `queue-processor.ts`, but no obvious API cron route, Vercel cron configuration, Supabase Edge Function, or named enqueue module was found in the inspected tree/package scripts. The worker comment says it runs every two minutes via Vercel or pg_cron, but this comment is not evidence that either scheduler is configured.

Targeted code-search queries did not return indexed matches for the queue table/task type. Therefore, the producer and scheduler remain **unresolved**. Required follow-up:
- inspect all source and SQL content for insert/upsert/RPC references to `zoon_background_queue`;
- inspect database triggers/functions in any connected database only after explicit scope approval; no live database inspection was done in this pass;
- inspect hosting configuration and external scheduler settings through their authorized connector if available;
- identify the exact authentication and retry contract for every producer.

Do not assume the worker is unreachable merely because a scheduler file was not found in the repository.

## 4. FeedbackLoop — global auto-mutation risk

File: `src/core/safety/feedback-loop.ts`

The service constructs a direct Supabase service-role client from environment variables and operates globally by `agent_key`:

1. Reads the latest experiences by agent_name only, without tenant/project scope.
2. Reads `zoon_agents` by agent_key only.
3. Generates a suggested SOP/routing-rule change using LLM output.
4. Writes an audit row with a hard-coded all-zero user ID.
5. Updates `zoon_agents.tool_routing_rules` by agent_key only.
6. The 24-hour cooldown query filters by `tool_name = feedback_loop` and time, but does not filter by agent key. A mutation for one agent can therefore suppress another agent's cooldown check.
7. No approval, immutable actor, policy version, tenant, project, expected row version, or signed change artifact is required.

Queue processor invokes this service automatically when a verdict score is <= 4.

**Impact:** this is not merely memory persistence. It is an autonomous control-plane mutation path that can alter agent operating rules without a canonical tenant boundary or an attributable human/platform authority. Global agent names may collide across tenants.

**Decision:** do not run this mutation path for customer agents. Keep automatic changes disabled until agent ownership, policy authorization, approval requirements, versioned proposals, audit actor and rollback are implemented. Learning may generate a proposal, but applying it must be a separately authorized operation.

## 5. Auto-save — identity is a parameter, not authority

File: `src/core/memory/auto-save.ts`

### Personal fact writes
`detectAndSavePersonalFacts(userId, userMessage, teamId, scope)` accepts userId/teamId/scope as ordinary arguments. It writes through a direct privileged client and passes the same values into:
- `upsert_singleton_memory`;
- `agent_memory`;
- `extractAndSaveKGEdges`;
- `memory_dlq`.

The LLM extraction gate/injection checks are content filters, not identity authorization. The userId must come from the immutable context established at trusted ingress.

### Insight writes
`autoSaveInsights(userId, content, context, teamId, scope, thoughtChain)` accepts ownership and scope from its caller, then writes to `agent_memory` and the DLQ. It can also register dynamic rooms.

### Action log
`logAgentAction(data)` accepts caller-provided userId/teamId and writes privileged audit records. This is not a trustworthy audit source until actor identity and tenant scope are server-derived.

### Graph relation writes
`extractAndSaveGraphRelations(userId, messages, teamId, scope)` extracts relationships from chat history and forwards caller IDs into ConflictDetector and GraphService.

**Decision:** no direct service-role client in this module. Split extraction (pure content processing) from persistence (authority-bound repository). The repository must derive ownership from opaque ExecutionContext and refuse when absent. DLQ and action-log rows require the same ownership and audit controls as successful writes.

## 6. Judge and learning semantics

`JudgeService` evaluates content and returns a fallback verdict with score 5 and approved=true when no key/API response exists. This is a quality-evaluation fallback, not proof that the task is authorized or that the user request was executed safely.

The queue processor must not interpret Judge approval as an authorization decision. Keep these independent:
- content quality decision;
- runtime capability authorization;
- customer connection grant;
- human approval;
- platform publication/agent configuration authority.

A high score or `shouldSaveAsSkill` must never grant publishing, tenant sharing, or customer data access.

## 7. Required architecture and safeguards

1. Webhook identity is verified at ingress; map it to a narrow registered workload principal.
2. Trigger API accepts a signed/delegated task request, not a userId assertion.
3. Task record stores immutable organization/project/tenant, initiator, workload, target artifact/version and payload reference.
4. Worker validates task signature/state and reconstructs a task-scoped ExecutionContext.
5. Queue claims use atomic lease/fencing and idempotency.
6. Auto-save/graph/experience repositories require opaque ExecutionContext; no owner IDs from ordinary parameters.
7. FeedbackLoop produces a versioned proposal only. A separate policy-authorized approval path applies it.
8. Agent update predicates include tenant/project ownership and expected version; no global agent_key-only mutation.
9. Audit events include actual verified actor/workload, tenant, project, policy version, proposal hash and decision; never use a fabricated zero UUID actor.
10. Customer/system learning stores are separate scopes with RLS and tenant-aware vector RPCs.

## 8. User-visible and operational state

- `POST /api/zoon` remains 503; background trigger requests therefore cannot start chat execution through this route.
- `POST /api/zoon/pipelines/run` remains 503.
- Semantic memory API remains 503.
- Customer PostgreSQL create/edit/test and browser Odoo test remain disabled.
- No evidence was found in the repository package scripts for a configured queue scheduler. The actual scheduler could still exist externally; status is unknown.
- Do not re-enable feedback-loop auto-mutation merely because the queue route is later restored.

## 9. Verification and limits

- Source review only; no code was changed in I32.
- No test, typecheck, lint, build, or workflow execution was performed.
- No live database or hosting scheduler was queried.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 10. B0 gate impact

B0 remains **OPEN**. I32 adds a separate critical control-plane risk: background quality feedback can mutate agent configuration without tenant ownership or attributable approval. The queue producer/scheduler remains unidentified. These must be resolved before any customer execution or autonomous learning path is enabled.

Next: complete a repository-wide exact-content producer inventory and design the signed workload/task authorization contract. Keep the existing fail-closed routes and customer data paths disabled until canonical identity and worker authority are implemented.
