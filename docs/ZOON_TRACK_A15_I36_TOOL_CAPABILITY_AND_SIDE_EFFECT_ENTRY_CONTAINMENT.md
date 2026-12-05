# ZOON Track A15-I36 — Tool, Capability and Customer Side-Effect Entry Containment

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **LEGACY TOOL/CAPABILITY EXECUTION FAIL-CLOSED / TASK AUTHORITY RUNTIME NOT IMPLEMENTED**
Execution class: **Source review and temporary containment; no database operations**

## 1. Decision

I35 blocked the direct agent and pipeline engines. I36 followed the next layer down: tools, handler registries and customer capability dispatchers. A secure API route is insufficient if a caller can import a dispatcher or invoke a handler directly.

The current tool/capability interfaces accept ordinary objects and caller-provided identifiers. They do not require the opaque server-created TaskExecutionContext defined in I34. Some paths also use a service-role client or synthetic customer data. Those paths must not be described as tenant-safe production execution.

## 2. Findings

### 2.1 Dynamic tool execution

`src/core/tools/tool-registry.ts`:
- `createDynamicTool` created an AI SDK tool whose execute callback passed raw arguments plus descriptive metadata to a handler.
- It did not require a verified principal, task ID, workload identity, capability grant or immutable execution context.
- `fetchSkillTools` and related discovery functions read tool/skill/plugin definitions using a service-role client. That discovery/data boundary remains a separate migration item; I36 blocks the execution callback but does not claim to have redesigned the registry reads.

### 2.2 Global handler registry

`src/core/tools/handler-registry.ts`:
- Exposed global handlers for financial and inventory operations.
- Previously constructed a service-role client and queried business tables without a canonical tenant-scoped repository.
- The delegation handler returned a target-agent request based on ordinary tool arguments.

The file was reduced to an explicit unavailable registry. The privileged client, queries and legacy handler implementations were removed from the active source file. All four legacy handler keys now fail with `ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED`.

### 2.3 Capability dispatcher

`src/core/execution/capability-handlers.ts`:
- `CapabilityExecutionContext` is a normal TypeScript interface with caller-set `tenantId`, `userRole`, `bindingId` and optional `userJwt`; it is not proof of authority.
- Dispatcher constructor accepts an arbitrary injected client and otherwise falls back to generic admin/client exports.
- The execution method can query data using tenant IDs supplied by that plain object and can return a hard-coded synthetic tenant dataset as a successful result.
- This cannot establish real customer authorization or actual customer database execution.

The public `executeCapability` method now immediately throws `ZOON_CAPABILITY_AUTHORITY_REQUIRED` before database access or synthetic data fallback.

### 2.4 Related identity and delegation

- `AgentDelegationPipeline` validates agent names against a local registry and builds another plain `ZoonState`; this is not a delegated task grant. Its final call to `universalAgent` is now blocked by I35's core guard.
- I35 also blocks the two pipeline engines and universal agent execution.
- Queue worker remains blocked by I33.
- Customer PostgreSQL connection flows remain blocked by I27 pending tenant-owned connection APIs and secret storage.

## 3. Changes committed

| File | Change | Guard / result |
|---|---|---|
| `src/core/execution/capability-handlers.ts` | Fail-closed at exported dispatcher entry | `ZOON_CAPABILITY_AUTHORITY_REQUIRED` |
| `src/core/tools/tool-registry.ts` | Fail-closed in dynamic tool execute callback before handler invocation | `ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED` |
| `src/core/tools/handler-registry.ts` | Removed service-role client and old direct business queries; retained explicit unavailable keys | `ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED` |

These are temporary containment guards, not the final authorization implementation. They intentionally make the legacy paths unavailable rather than silently returning mock success.

## 4. Important remaining work

1. Tool discovery must be moved to a Zoon-scoped repository and must filter by verified project/tenant and publication state.
2. Handler contracts must accept only an opaque TaskExecutionContext created by the server authority factory.
3. Capability grants must be resolved from canonical membership, entitlement, task scope and connector ownership—not from `tenantId`, `userRole` or `userJwt` fields in a caller object.
4. Customer connection credentials must be resolved by opaque secret reference from tenant-owned storage; never from browser input.
5. Every external write needs an immediate authorization/revocation check and idempotency key.
6. Synthetic datasets must be clearly isolated as fixtures and never returned as successful live execution.
7. Tests must prove direct import/call, forged tenant, forged role, cross-tenant access, revoked task, replay, and failed connector authorization all deny.

## 5. Verification and boundaries

- Updated files were fetched again from the branch after commits; the final handler registry no longer contains its previous service-role client or direct business queries.
- No local test, typecheck, lint, build, or workflow was run. No claim of passing tests is made.
- No SQL, migration, Supabase project, Remony data, Neon settings, environment variables, keys or credentials were changed.
- No merge or deployment occurred.
- B0 remains open. B1 (independent Zoon Supabase project) still requires the user's explicit approval; no schema is to be applied to Remony.

## 6. Next milestone

I37 should inventory remaining direct side-effect producers outside the blocked universal-agent path—especially StateManager, memory write services, connector adapters, webhook processors and any server actions or workers—and distinguish read-only discovery from actual mutation. Only then should we implement the first canonical repository slice against the approved independent Zoon schema.
