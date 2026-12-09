# Zoon Track A16 — Mother Core Top-Down Authority and UI Gap Audit

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** Source and schema assessment; no runtime implementation or database mutation  
**Purpose:** Establish the correct top-down execution order for the independent Zoon platform, beginning with Mother Core and platform administration before organization workspaces and downstream domains.

## 1. Controlling execution decision

Zoon must be evolved from the top of its authority hierarchy downward:

1. **Mother Core / Platform Control Plane:** platform identity, operator lifecycle, platform roles and permissions, MFA/step-up, dual control, audit, platform settings and administrative APIs.
2. **Organization and Workspace Administration:** organizations, ownership, memberships, projects, scoped roles and their UI.
3. **Developer Platform:** publisher organizations, products, components/capabilities, immutable releases and publication.
4. **Business Domain:** customer organization/tenant boundary, release acceptance, installation, departments, digital employees and assignments.
5. **Connect:** customer-side connector gateway, credentials, owner consent and scoped grants.
6. **Execution and Governance:** workflow/run/task lifecycle, worker identity, approvals, policies and audit.
7. **Supporting capabilities:** memory/knowledge, SMITH/Sandbox/model gateway, billing, operations/observability and Desktop distribution.

Each stage is a vertical slice and is not complete until database model and policies, server repositories, APIs, UI, adversarial/integration tests, operational evidence and documentation are all accepted. A visually complete screen or a deployed table alone is not closure.

This order does not discard legacy assets. Existing code, schemas and workflows are evaluated for their underlying intent and reusable mechanisms, then retained, adapted, redesigned or retired based on evidence.

## 2. Mother Core current-state evidence

### 2.1 Independent identity foundation

- The independent Zoon database has an identity foundation and platform role/permission tables, including `identity.platform_roles`, `identity.platform_role_assignments`, `identity.platform_role_permissions` and `identity.permission_catalog`.
- The repository contains a server-only canonical identity repository at `src/lib/auth/zoon-identity-repository.ts`. It accepts only a verified Auth subject, resolves the canonical identity, and establishes a transaction-local subject claim for RLS reads.
- `resolveCurrentPlatformPrincipal` and `requirePlatformPermission` provide a server-only exact PLATFORM permission boundary. The guard deliberately does not infer platform authority from legacy admin rows, organization roles, request headers or role labels.
- The repository reads `ZOON_IDENTITY_DATABASE_URL`, but code presence does not prove the deployed credential exists or which PostgreSQL LOGIN principal the application actually uses.
- Previous read-only database evidence found the reader group is NOLOGIN and that the observed audit session was `postgres`; it did not establish the application runtime principal. The unexpected postgres membership/admin-option state also remains unresolved. Therefore the runtime database authorization gate is OPEN.

### 2.2 Missing Mother Core API layer

- The inspected branch tree contains no dedicated `src/app/api/platform/**`, `src/app/api/identity/**`, `src/app/api/operator/**` or `src/app/api/mother-core/**` route family.
- The `requirePlatformPermission` helper exists, but the inspected route tree does not yet show a Mother Core platform-administration API surface consuming it.
- `src/app/mother-core/page.tsx` renders `MotherCoreConsole` directly.
- `MotherCoreConsole` imports browser-side Mother Core service objects. `mc-mutation-boundary.ts` makes both protected reads and mutations fail closed before legacy Supabase operations. This containment is correct and must remain until server APIs replace those calls.
- Consequently the current Console is a legacy hybrid prototype, not a connected platform administration workspace. Static/demo records, Map/localStorage stores, and UI badges are not authoritative platform state.

### 2.3 Transitional admin APIs are not the target authority model

- `src/lib/database/require-database-admin.ts` authenticates the Zoon Auth user but then authorizes database administration through the legacy `admins` table. Its own comment marks it transitional and intended for replacement by granular Mother Core operator permissions.
- `src/app/api/admin/database/connections/route.ts` uses that transitional boundary. Its GET path reads connection rows and applies project filtering after retrieval; POST accepts project/organization identifiers from the request and relies on transitional scope behavior. It is not yet a canonical Mother Core database-connection administration API.
- `src/app/api/admin/agents/route.ts` uses `resolveTrustedActorScope`, service-role reads and legacy project scoping rather than the canonical platform permission boundary. It must not be mistaken for the new Mother Core operator control plane.
- `src/app/api/admin/phase2/onboarding/route.ts` is deliberately fail-closed with 503 pending canonical identity and authorization. Keep that containment.

## 3. Legacy Mother Core assets — value assessment

| Existing asset | Reusable value / original intent | Current limitation | Disposition |
|---|---|---|---|
| `src/core/mother-core/control-plane-contracts.ts` | Clear control-plane protocol families for publisher, product, artifact, customer deployment, approvals and runtime tickets | Contracts are not durable storage, authority checks or APIs; some contracts inherit old identity assumptions | **Retain and reconcile** against canonical independent-Zoon identity, Product/Release/Installation and customer-owned runtime boundaries |
| `src/core/mother-core/domain/identity.ts` | Separates developer company/person/device installation, customer organization and deployment node | Mixes several authority domains in one legacy model; email hash and old role fields are not canonical human identity or permission assignments; old UUID/demo assumptions need reconciliation | **Reuse concepts, redesign persistence and ownership links** |
| Mother Core service family | Encapsulates developer, release, artifact, deployment, approval, runtime, revocation, settlement and event operations | Browser-facing direct Supabase access; guards currently block; no canonical server repository/API path | **Preserve domain intent; move operations behind authorized server services incrementally** |
| `MotherCoreService`, CRL and runtime gate | Demonstrates state machines, policy evaluation and revocation concepts | Map/localStorage/client-side state is mutable and non-durable | **Keep only as isolated test/demo fixtures or extract pure logic after tests** |
| `MotherCoreConsole.tsx` | Broad information architecture for central platform operations | Static fixtures, direct browser services, false-live affordances and no verified platform API integration | **Retain useful screen structure; rebuild data/action wiring and status semantics** |
| A5 read/write guards | Prevent old browser service calls from reaching untrusted data or mutation paths | They are containment, not a finished replacement | **Keep until each server API and UI slice is accepted** |

No legacy record, sample operator, developer, customer, organization, tenant, deployment or approval is promoted into independent Zoon authority by this assessment.

## 4. Required Mother Core execution slices

### MC-01 — Platform operator identity and authority (P0; blocking)

**Database and security**
- Reconcile identity migration source against the live migration ledger and deployed definitions.
- Prove the actual application runtime database principal and provision a dedicated least-privilege LOGIN principal for identity reads.
- Resolve the temporary reader membership and postgres admin-option discrepancy using the correct grantor context; do not infer or mutate blindly.
- Freeze operator identity/assignment lifecycle, role versioning, exact PLATFORM permission catalogue, MFA/step-up, dual-control and break-glass semantics.
- Define durable operator audit and transactional outbox behavior.

**Backend/API**
- Implement canonical operator repository and command handlers.
- Add platform administration APIs using exact permissions through `requirePlatformPermission`; never fall back to `admins`, caller-supplied actor IDs or organization roles.
- Keep platform operator authority separate from organization ownership and customer tenant membership.

**UI**
- Replace the Mother Core Console's mock operator/security state with authenticated APIs.
- Separate platform sign-in and operator session lifecycle from Developer and Business Domain entry.
- Render honest loading, empty, unavailable, partial and denied states; never show demo values as live records.

**Acceptance**
- Positive and negative tests for unauthenticated, non-operator, wrong permission, expired/revoked operator, missing MFA/step-up, dual-control self-approval, concurrent grant/revoke and audit atomicity.
- Verify the real runtime database principal and effective grants/RLS with that principal.
- Keep high-risk mutation families disabled until their own approval and audit gates pass.

### MC-02 — Mother Core operational read surfaces (P0; depends on MC-01)

Start with read-only, low-risk panels: operator roster, organization overview, product/release catalogue and platform health. Each panel gets a separately authorized query and explicit freshness/source metadata. Avoid the legacy all-or-nothing `Promise.all` refresh and avoid returning unfiltered rows for client-side filtering.

### MC-03 — Mother Core controlled mutations (P0; depends on MC-01/02)

Implement organization bootstrap/ownership transfer, role grants, approvals, product publication, release certification, revocation and financial actions as separate command families. Require resource-bound authorization, idempotency, commit-time re-check, durable audit/outbox and dual control where risk requires it. Do not reactivate old browser mutations wholesale.

## 5. Organization/workspace stage boundary

After MC-01 and the required Mother Core read surfaces are accepted, continue the already-planned B3 organization/workspace vertical slice:

- canonical organization creation and primary-owner assignment;
- membership, immutable role/permission assignments and lifecycle;
- project and project-membership boundaries;
- server-derived scope and database-enforced isolation;
- authenticated organization/project APIs;
- Developer Workspace screens backed by those APIs;
- cross-organization and cross-project negative tests.

The existing B3-01 work remains relevant and is not discarded. Its organization/project schema and service evolution must be connected to the platform operator authority established above. Do not begin Developer product distribution or Business Domain installation before this boundary is accepted.

## 6. Explicit non-actions and constraints

- No SQL, DDL, DML, GRANT, REVOKE, migration, credential rotation or provider configuration change was performed for this audit.
- No Remony data was read or modified.
- No Supabase or Neon saved credentials were read or printed.
- No merge to main and no deployment occurred.
- No test, typecheck, lint or build is claimed; the repository worktree is not mounted in this session.
- Keep the existing fail-closed Mother Core and onboarding guards until replacement routes pass their acceptance suites.
- Continue on the isolated branch only; no microservices.

## 7. Next actionable task

**MC-01A / B3-01A runtime identity reconciliation:** obtain verifiable deployment/runtime evidence for the actual `ZOON_IDENTITY_DATABASE_URL` principal, reconcile migrations 006/007 and live grants, then complete least-privilege subject-bound RLS validation. This is the first hard blocker because platform administration and every lower layer depend on a trustworthy authority plane.

**Audit conclusion:** Mother Core is the correct starting point, but its current UI is not yet the independent platform control plane. The independent identity schema and server-side permission primitives are valuable foundations; the next work is to complete their runtime authority and connect them to real server APIs and the Console before proceeding downward.
