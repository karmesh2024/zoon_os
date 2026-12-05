# ZOON TRACK A15-I13 — Tool, Capability, SMITH & Connector Invocation Security Audit

**Date:** 2026-12-05  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline reviewed:** `558dc9f667de56c4970eb83e870aa8ce3c6be489`  
**Scope:** Tool Registry, Handler Registry, Capability Dispatcher/Registry, SMITH execution and memory, Plugin Loader, Universal Agent, Sovereign Function Orchestrator, runtime revalidation and capability provider.  
**Change class:** Audit/documentation only. No runtime code, schema, SQL, secrets, database, or production changes.

## 1. Executive decision

**A15-I13 remains OPEN — execution paths are not safe to restore.** The reviewed code does not yet carry a server-created immutable principal, tenant/project scope, entitlement, capability decision, and binding authority from ingress through the final handler. A caller-visible `tenantId`, `userId`, `userJwt`, `teamId`, agent key, or role is not an authority proof.

Do not implement the final ExecutionContext migration as a local patch to each handler. First establish the canonical identity/membership schema and authority factory described in A15-I12; then migrate these invocation paths together. Keep affected API ingress fail-closed until the end-to-end contract and tests exist.

## 2. Critical findings

### I13-01 — Capability dispatcher accepts caller-shaped authority and has a synthetic-success path
**File:** `src/core/execution/capability-handlers.ts`

- `CapabilityExecutionContext` is a plain object containing `tenantId`, `userRole`, `bindingId`, `serviceName`, and optional `userJwt`; it is not a verified principal or immutable authorization context.
- The dispatcher constructor selects `customClient || supabaseAdmin || supabase`.
- `createUserScopedClient()` uses generic `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, not a verified Zoon/customer connection contract.
- If no JWT is supplied, execution can use the privileged client. If database queries fail or return no rows, the code silently switches to hard-coded tenant fixtures and returns `success: true`.
- The fixture data is keyed by caller-provided tenant strings. `verifyCrossTenantIsolation()` compares two fixture arrays; it does not prove database RLS or caller membership.
- The response labels fixture output as a successful execution source, making mock data indistinguishable from customer-authoritative results to downstream consumers.

**Disposition:** Disable this dispatcher for real customer execution until it accepts a trusted ExecutionContext, resolves a registered customer connection server-side, enforces customer-owned authorization/RLS, and treats missing DB data or DB errors as explicit failure. Fixtures must be test-only and never emitted as production success.

### I13-02 — Tool discovery is not tenant/project scoped; invocation context is dropped
**File:** `src/core/tools/tool-registry.ts`

- `fetchToolDefinitions(teamId?)` accepts `teamId` but the query reads all active `agent_tools` without applying it.
- `fetchSkillTools()` reads active `ai_skill_functions`, `ai_skills`, plugins, and native tools without a verified project/tenant scope.
- `fetchAgentTools(agentKey, teamId?)` reads an agent by `agent_key` only; `teamId` is not enforced.
- `createDynamicTool()` passes metadata to the handler, but the current wrapper calls the downstream handler without preserving a trusted invocation context. Its catch block converts errors to ordinary result objects, which can obscure authorization failures.
- `fetchAgentTools()` calls `executeSovereignFunction(functionRef, args)` with no authenticated actor/scope object.

**Disposition:** Replace free-form team/agent selectors with server-derived scope; load only tools explicitly available to the verified project and capability grant; require the same immutable ExecutionContext at tool construction and invocation; preserve typed authorization errors.

### I13-03 — Global handlers use service-role access without tenant or user authorization
**File:** `src/core/tools/handler-registry.ts`

- Creates a service-role client directly from Zoon environment variables.
- `inventory_audit` and `financial_health` / `financialManager` query business tables without tenant, project, company, or user filters.
- Handler signatures accept only `args`; there is no principal, binding, consent, or capability context.
- The comments explicitly describe the client as bypassing RLS for administrative reporting.

**Disposition:** Do not expose these handlers to customer execution in their current form. Move administrative aggregation behind narrowly scoped server services with explicit authorization and tenant predicates, or use customer-owned authenticated DB credentials with proven RLS.

### I13-04 — SMITH data access permits arbitrary table/field/filter selection under a privileged client
**Files:** `src/core/smith/SMITHAgent.ts`, `src/core/smith/SupabaseMemory.ts`

- SMITH selects `supabaseServiceRole || supabase` as its DB client.
- The `get_real_data` tool accepts caller/model-provided `tableName`, `selectFields`, filters, and limit. Schema discovery/whitelists validate table names but do not establish tenant ownership or row-level authority.
- Query construction does not enforce a trusted `tenant_id` predicate or verified customer connection.
- When a date filter produces fewer than five rows, the code retries after dropping date filters; this can broaden a query beyond the requested time scope.
- Cache isolation uses `userId` in the cache key, but the ID is not itself verified authority and does not isolate organizations/projects or customer data.
- `SupabaseMemory` uses the service-role client for shared `smith_tools`, `smith_episodes`, `smith_snapshots`, and related data. Several methods query/update/delete by tool/session identifiers without tenant/project scope; some read/write failures are converted to null/empty/void outcomes.

**Disposition:** Separate platform-owned SMITH learning memory from customer data access. Customer data must flow through a dedicated customer-data adapter that accepts trusted scope and approved table/column capability, never a model-supplied table name as authorization. Remove automatic filter widening; fail on missing scope and on persistence errors where correctness depends on persistence.

### I13-05 — Universal Agent passes synthetic admin identity and executes tools without immutable authority
**File:** `src/core/swarm/universal-agent.ts`

- SMITH receives `state.userId || "admin"`.
- Pipeline invocation supplies `{ userId: 'admin', traceId: 'agent-call' }`.
- Memory context receives `state.userId || 'admin'`, `state.teamId`, and `state.userJwt` as ordinary state values.
- Skill execution calls the orchestrator with `args` only; global handlers also receive only arguments.
- Role and assigned-tool checks rely on agent configuration, `behaviorConfig.role`, `state.masterConfig.securityLevel`, and `assigned_tools`; these are not substitutes for server-verified user membership, tenant authority, capability permission, or an artifact/binding grant.
- Audit writes use privileged client fallback and are best-effort; failures are logged but do not stop execution.

**Disposition:** Remove all `admin` identity defaults. Execution must require an ExecutionContext minted at trusted ingress. Agent role and tool assignment remain additional policy constraints, never identity/tenant authority.

### I13-06 — Sovereign Function Orchestrator has caller-controlled policy and approval flags
**File:** `src/core/functions/orchestrator.ts`

- Signature accepts arbitrary `state` and `isInternalApproval` boolean.
- `securityLevel` is read from `state`; when it equals `off`, the database-function role check is skipped.
- It uses `supabaseServiceRole || supabase` and retrieves `ai_skill_functions` by function ID/name without tenant/project scope.
- Direct library handlers execute after a tool-policy check derived from `state.agentKey` and `state.securityLevel`; no immutable principal/capability context reaches the handler.
- HITL approval records use a generic actor label (`Zoon Engine`); a caller-controlled boolean can suppress one approval path, and a state flag is also used by a second path.
- Pipeline and Python dispatch paths do not receive a canonical ExecutionContext.

**Disposition:** Replace boolean approval with a durable, server-verified approval record bound to requester, approver, tenant/project, exact action digest, capability, and expiry. Never allow request state to disable policy checks. Resolve functions and pipelines within verified scope.

### I13-07 — Capability registry has wildcard tenant scope
**File:** `src/core/phase2/capability-registry.ts`

- Registered capability `attendance.read` declares `allowed_tenant_scopes: ['*']`.
- Lookup accepts any TenantContext whose `tenant_id` is non-empty and permits wildcard scope.
- The registry receives the legacy plain `TenantContext`, not the proposed immutable authority object.

**Disposition:** Remove wildcard tenant grants. Use explicit platform capability policy plus verified organization/project entitlement and tenant binding. System-wide capabilities require a distinct, audited platform-authority rule, not `*`.

### I13-08 — Runtime revalidation manufactures company and role values
**File:** `src/core/phase2/agent-runtime-revalidation.ts`

- Revalidation creates `company_id: 'current_company'` and `actor_role: 'EMPLOYEE'` rather than resolving current canonical membership and company scope.
- It accepts a plain `UserAuthorizationContext` containing userId/tenantId/roles/permissions/authSource, and compares only tenantId with the binding.
- It does not prove project membership, entitlement, capability permission, membership version, or policy version against an authoritative source before the registry query.

**Disposition:** Revalidation must consume the trusted ExecutionContext and re-resolve/revalidate membership, project, entitlement, capability, binding, artifact digest, and revocation state.

### I13-09 — SMITH availability check fails open and changes requested agent
**File:** `src/core/swarm/smith-router.ts`

- If Supabase is missing or the DB check throws, SMITH is assumed enabled.
- Missing `smith_enabled` defaults to true.
- When disabled, it silently replaces the requested SMITH agent with `reports` and disables sandbox execution.

**Disposition:** Platform capability/configuration lookup errors must fail closed for privileged execution. Any substitute agent must be an explicit policy-approved alternative and recorded as a distinct decision; never silently change an execution target.

### I13-10 — Plugin loading is global and does not enforce manifest authority
**File:** `src/core/plugins/plugin-loader.ts`

- `loadAll()` loads every active `zoon_plugins` row without project/tenant scope.
- `install(manifest, userId)` trusts caller-supplied userId and writes with the generic Supabase client.
- `requires_role` is logged, not enforced. Manifest hooks/skills are accepted as definitions without a verified publisher, project entitlement, signature, or capability grant.

**Disposition:** Treat plugins as signed, version-pinned artifacts. Installation and activation require verified developer/project authority, provenance, manifest validation, and explicit grants. Do not globally activate customer plugins.

## 3. Cross-cutting architecture gaps

1. **No end-to-end authority propagation:** tool, capability, handler, plugin, SMITH, pipeline, and connector signatures are not context-first.
2. **Service-role boundary is porous:** privileged clients are created or selected in execution modules; RLS bypass is treated as a convenience.
3. **Caller-shaped identifiers are confused with authorization:** user/team/tenant/agent/binding IDs are data selectors, not proof.
4. **Mock/fallback success is unsafe:** fixtures, fail-open configuration defaults, and broadening fallbacks can return success without the intended customer operation.
5. **No complete capability-to-data binding:** capability grants are not tied to exact customer connection, allowed tables/columns/operations, artifact version/digest, and tenant membership.
6. **Audit is not authoritative:** local/best-effort logs and generic actor labels cannot establish who authorized an action.
7. **No connector invocation contract:** handlers can reach data services without a uniform credential broker, customer consent record, connection owner, or immutable scope.

## 4. Required remediation sequence

### I13-R1 — Freeze unsafe invocation surfaces
Keep API ingress fail-closed. Do not restore the affected customer-data, SMITH, pipeline, plugin, HITL, or connector routes through ad hoc checks. Mark fixture-backed capability responses as test-only and remove them from production call paths.

### I13-R2 — Establish authority prerequisites
Complete canonical identity/membership tables, RLS helpers, project membership, tenant/company/domain ownership, and entitlement model. This is a prerequisite to trusted context issuance, not something each handler should invent.

### I13-R3 — Implement the single authority factory
Implement the A15-I12 server-only ExecutionContext factory:
Zoon JWT verification → canonical active organization membership → project membership → tenant/company/domain scope → entitlement and capability policy → bounded immutable context.
No caller-provided tenant/user/role/approval boolean may mint or alter it.

### I13-R4 — Migrate invocation contracts together
Require ExecutionContext on:
- tool registry resolution and dynamic tool execution;
- capability dispatch and provider execution;
- handler registry and sovereign function orchestration;
- SMITH customer-data access and customer-bound memory;
- pipeline execution and agent runtime adapter;
- plugin install/activation and connector calls;
- HITL approval and credential broker.
Every data operation must revalidate its exact scope and capability at the server boundary.

### I13-R5 — Separate platform memory from customer data
SMITH's learned tools/episodes and platform metadata need a platform-owned scope. Customer records must be accessed only through customer-specific adapters and consented connections. Do not let a global service-role client query arbitrary customer tables.

### I13-R6 — Remove ambiguous success and unsafe fallbacks
No fixture fallback in production, no assuming SMITH enabled after DB errors, no automatic date-filter removal, no generic empty-success response, and no fallback to a different agent or provider unless policy explicitly authorizes it.

### I13-R7 — Acceptance tests before restoring any path
At minimum:
- two organizations × two projects, with cross-tenant and cross-project denial;
- forged userId/tenantId/teamId/role/bindingId/userJwt;
- absent, expired, revoked, and wrong-audience JWT;
- inactive membership, removed project membership, suspended tenant, expired entitlement;
- capability/table/column/operation not granted;
- customer connection ownership and consent revoked during execution;
- HITL requester/approver separation and action-digest binding;
- DB error, empty result, missing provider, and plugin signature failure all fail closed;
- SMITH cache cannot leak across tenant/project/customer connection;
- direct handler, dynamic tool, pipeline, plugin, and connector paths all enforce the same authority contract.

## 5. Files reviewed

- `src/core/execution/capability-handlers.ts`
- `src/core/tools/tool-registry.ts`
- `src/core/tools/handler-registry.ts`
- `src/core/functions/orchestrator.ts`
- `src/core/swarm/universal-agent.ts`
- `src/core/swarm/smith-router.ts`
- `src/core/smith/SMITHAgent.ts`
- `src/core/smith/SupabaseMemory.ts`
- `src/core/plugins/plugin-loader.ts`
- `src/core/phase2/capability-registry.ts`
- `src/core/phase2/agent-runtime-revalidation.ts`
- `src/core/phase2/providers/capability-provider.ts`
- `src/core/phase2/capability-binder.ts`
- `src/core/phase2/capability-contracts.ts`
- `src/core/phase2/tenant-contracts.ts`
- `src/core/phase2/tenant-guard.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/agent-handle-resolver.ts`

## 6. Verification and limits

- Read-only source inspection on the Track A branch at baseline commit `558dc9f667de56c4970eb83e870aa8ce3c6be489`.
- Compared Track A with `security/phase-1-identity-admin-isolation-2026-12-02`: Track A was 170 commits ahead and 0 behind at audit time.
- No runtime code was changed in this pass.
- No tests, typecheck, or build were run.
- No SQL/migration was applied; no database, environment variable, secret, credential, or production resource was changed.
- This audit does not prove live database RLS behavior or enumerate every runtime caller. Those require repository-wide callsite tests and a dedicated Zoon project after explicit B1 approval.

**Gate result:** A15-I13 documents concrete blockers; B0 remains OPEN. Continue with a bounded callsite/connector inventory and then the crypto fail-closed implementation audit. Do not proceed to B1 until the complete B0 gate is closed and presented for approval.
