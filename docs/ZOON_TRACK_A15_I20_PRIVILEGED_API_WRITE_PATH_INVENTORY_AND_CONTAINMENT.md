# ZOON Track A15-I20 — Privileged API Write-Path Inventory & Containment

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Baseline: `da63c3b58fe58d8a827df13a0b13a27282801d54`
Status: **8 ROUTES CONTAINED / INVENTORY IN PROGRESS / B0 OPEN**

## 1. Scope

Enumerated 56 route handlers under `src/app/api/**/route.ts` on the Track A branch and inspected high-risk routes whose behavior was not covered by prior A15-I5 through I8 containment reports. This is a bounded API-route inventory, not a proof that all server actions, RPC handlers, background jobs, desktop IPC, or indirect service entrypoints are safe.

## 2. New critical findings and source containment

The following eight routes were changed to return HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED` for all exposed methods:

| Route | Exposed method(s) | Reason for containment |
|---|---|---|
| `/api/admin/phase2/onboarding` | POST | Accepted caller-provided actorId/actorRole and generated synthetic tenant/company/domain identities. |
| `/api/admin/phase2/process` | POST | Accepted caller-constructed TenantContext; could execute against environment DSN or return fabricated in-memory rows. |
| `/api/admin/phase2/semantic-memory` | GET/POST/PATCH | Trusted caller-selected tenant/company/domain and caller-provided actor role for reads and mutations. |
| `/api/admin/swarm-templates/export` | GET/POST | Used generic service-role client and performed global export/import without verified admin and ownership scope. |
| `/api/zoon/plugins/[id]/toggle` | PATCH | Used legacy generic admin client and changed plugin state without verified Zoon identity or ownership. |
| `/api/admin/traces` | GET | Read orchestration traces without verified actor or tenant/project scope. |
| `/api/v1/admin/invalidate-config-cache` | POST | Performed admin cache mutation without authentication or authorization. |
| `/api/webhook` | POST | Trusted x-user-id/body userId; verifier allowed development bypass and had a hard-coded default secret. |

These are temporary security containment changes. They intentionally make associated UI or integration functions unavailable until canonical authorization is implemented. No claim is made that the UI has already been adapted.

## 3. Additional uncontained findings requiring separate treatment

### 3.1 Business Domains file-backed store

`/api/business-domains` GET/POST reads and overwrites a process-local JSON file with no authentication, organization scope, validation, concurrency control, or durable database ownership. This is not an acceptable canonical multi-tenant store. Before restoration it must be replaced with an authenticated Zoon server repository, schema validation, ownership checks, and concurrency-safe persistence. Determine whether this route is demo-only and inventory its UI consumers before deciding whether to disable or replace it.

### 3.2 Agent Builder suggestion endpoint

`/api/admin/agent-builder/suggest` POST invokes model generation without a visible identity gate in the inspected handler. It may be a non-persistent suggestion path, but it still consumes provider resources and can expose policy/tool catalog information. Add verified Zoon authentication, request limits, and server-derived role/tool policy before production enablement.

### 3.3 Routing test endpoint

`/api/admin/routing/test` POST has no visible identity gate and reads routing rules, agent catalog, and swarm templates. It is labeled as a test endpoint but must be admin-gated or disabled outside development.

### 3.4 Phase 2 legacy data-plane routes

The Phase 2 semantic/onboarding/process endpoints were contained above. Their dependent repositories and UI remain legacy/demo-shaped and must not be considered production-ready merely because their routes now return 503.

### 3.5 Webhook security follow-up

The route is now contained. Before restoration, replace the global/default secret with per-integration secret references stored encrypted in the independent Zoon secret broker; verify raw request bytes, timestamp tolerance, replay/idempotency, event audience and integration ownership. Do not derive the tenant/user principal from x-user-id or body fields.

## 4. Safe restoration requirements

A route may be restored only when all relevant conditions hold:
- Zoon JWT is verified by isolated Zoon Auth.
- Canonical organization/project/tenant membership is resolved server-side.
- Resource ownership is verified using exact scoped predicates.
- Action and entitlement are evaluated from server-owned policy records.
- No generic Supabase service-role fallback is reachable.
- Reads and writes are tenant/project scoped; failures do not silently broaden scope.
- Mutation is auditable and uses atomic/optimistic concurrency where required.
- Route-level tests cover unauthenticated, wrong organization, wrong project, revoked membership, wrong role/capability, malformed input, and repository failure.

## 5. Database creation decision

I20 does not change the agreed B0 → B1 → B2 → B3 order:
- B1 independent Zoon Supabase project is created immediately after B0 exit criteria are satisfied and the user explicitly approves the exact project/region/plan.
- B2 reviewed identity/membership/tenant schema and RLS are applied only to the new Zoon project.
- B3 moves identity-dependent services first, then other platform services.

The independent database should not be delayed until desktop or all product features are complete. However, the current source still lacks canonical membership repositories and executable two-tenant isolation proof, so B0 remains open.

## 6. Execution status and limitations

- Eight API route handlers were changed to fail closed on the Track A branch.
- No SQL/migration was created or applied.
- No Supabase or Neon project, credential, environment file, or production system was changed.
- No tests, typecheck, lint, or build were run; no passing result is claimed.
- No workflow run was observed for the final commit at the time of this report.
- No merge or deployment occurred.
- UI compatibility for the newly contained endpoints has not yet been tested.
- This inventory covers the inspected API routes only; continue with server actions, background jobs, desktop IPC and service callsites before B0 closure.

## 7. Next slice

A15-I21: inspect and classify remaining privileged routes and non-route entrypoints, starting with business-domains persistence, agent-builder suggestion, routing test, and all service-role imports. Then produce a route-to-screen impact matrix for temporarily contained endpoints so the UI can display accurate unavailable states rather than false success.
