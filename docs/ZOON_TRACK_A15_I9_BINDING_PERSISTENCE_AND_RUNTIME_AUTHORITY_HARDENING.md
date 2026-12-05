# ZOON Track A15-I9 — Binding Persistence and Runtime Authority Hardening

Date: 2026-12-05  
Branch: `security/track-a-zoon-independent-identity-2026-12-04`

## Scope

Reviewed and hardened:

- `src/core/phase2/supabase-binding-store.ts`
- `src/core/phase2/supabase-agent-registry.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/phase2/agent-registry-contracts.ts`
- `src/core/phase2/agent-runtime-adapter-contracts.ts`
- `src/core/execution/state-manager.ts`

## Confirmed findings

1. Binding store previously selected generic `supabaseAdmin || supabase`, which could cross the Zoon/Remony credential boundary.
2. `saveBinding` silently returned an in-memory binding after database errors or when persistence was unavailable. This made a successful-looking binding that did not exist durably.
3. `getBindingById` and `getBindingByIdempotencyKey` could trust process-local cache instead of the authoritative DB, allowing stale status to survive revocation.
4. `updateBindingStatus` ignored database update errors and returned an updated in-memory object. The atomic method had a local-memory success fallback when no DB client existed.
5. `findActiveBindingForAgent` allowed an omitted tenant ID and could search across tenants.
6. `getOrCreateBindingForField` fabricated a `system` user authorization snapshot, procurement role, permissions, and an ACTIVE binding without a verified user, organization, project, or approval.
7. `SupabaseAgentRegistry` uses generic Supabase clients, selects every active agent, and treats `default_tenant` and wildcard scope as tenant matches. The `EligibleAgentQuery` contract contains tenant/security labels but no server-verified principal or canonical membership proof.
8. `AgentRuntimeAdapter` receives a binding/request but no immutable verified ExecutionContext. Execution audit records remain in a process-local Map. Request input is cast to `ZoonState` and passed to the runner.
9. `StateManager` still loads state by `session_id` only and upserts state by `session_id`, trusting caller-supplied `state.userId` and `teamId`. Its callers and the deployed table constraints must be mapped before safely changing its method contract.
10. Capability handlers still include generic Supabase fallback and a local mock customer dataset. These remain separate open findings for a dedicated containment pass.

## Source changes applied

In `supabase-binding-store.ts`:

- Replaced generic Supabase client fallback with server-only `getSupabaseAdmin()` from the Zoon client module.
- Made the database the authoritative persistence source. Insert failures now throw `BINDING_PERSISTENCE_FAILED`; no Map fallback reports success.
- Duplicate-key handling returns only a row re-read from the database.
- Binding lookups re-read the database instead of returning stale process-cache entries.
- Lifecycle status updates now require a successful DB update with a returned row; otherwise they throw.
- Atomic status updates do not claim success when no DB row was changed.
- `findActiveBindingForAgent` now requires a tenant ID and filters by that tenant.
- Disabled the field-pilot helper that fabricated a system identity and authorization snapshot; it now throws `CANONICAL_EXECUTION_AUTHORITY_REQUIRED`.

## Important limitations / follow-up

- This is not a complete canonical authorization implementation. `tenantId` and `EligibleAgentQuery` remain caller-provided data until a verified immutable ExecutionContext is introduced.
- `SupabaseAgentRegistry` still needs a Zoon-only client and canonical membership/project filtering; default and wildcard tenant semantics must be removed.
- The binding store's in-memory Map remains only as a post-write cache and must not be used as an authority. Active-binding lookup was changed to DB-only. Additional cache use should be reviewed.
- Execution audit must move from process-local Map to durable storage with idempotency constraints.
- `StateManager` requires a separate migration-aware change after all callers and actual schema/unique constraints are enumerated. Do not assume `zoon_states` or `zoon_sessions` schemas from source references alone.
- No SQL was applied and no schema or production database was modified.

## Verification status

- Source changes committed to the dedicated Track A branch.
- Tests, typecheck, and build have not been run.
- No live Supabase/Neon credentials were used.
- B0 remains OPEN.
