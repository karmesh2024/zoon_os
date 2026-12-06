# ZOON Track A15-I22 — Canonical Identity Schema, RLS & Repository Migration Package

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Baseline: `0fa7770891d315e610437ff796a4fae8135f120b`
Status: **LOGICAL SCHEMA PACKAGE PREPARED / GENERIC CLIENT REMAINDERS IDENTIFIED / B0 OPEN**
Execution class: **Design and repository inventory only — no executable migration**

## 1. Purpose and hard boundaries

This package prepares the initial identity and authorization data model for the future independent Zoon Supabase project. It is intended to be reviewed and frozen before B1/B2.

It does not:
- create a Supabase project;
- apply SQL or change any live database;
- change Remony, Neon, Auth users, Storage, or production configuration;
- import or copy Remony identities;
- enable any currently contained API route;
- claim that B0 is closed.

Zoon must have its own Auth, Postgres, memberships, roles, entitlements, storage, secrets, and service credentials. No cross-project foreign keys, shared Auth identity, shared service-role key, or runtime dependency on Remony is allowed. Future Remony integration is API-to-API only.

## 2. Canonical identity model — logical entities

The names below are proposed canonical names. The exact physical SQL, enum strategy, indexes, grants, policies, and migration ordering remain subject to B2 review.

### 2.1 Authentication and profile

| Entity | Key and relationships | Purpose |
|---|---|---|
| `auth.users` | Supabase-managed primary key `id` | Authentication identity for the independent Zoon project only. Never use Remony's Auth user IDs as an authorization source. |
| `zoon_user_profiles` | `user_id` PK/FK → `auth.users.id` | Non-authoritative display/profile fields. No roles, tenant IDs, permissions, or entitlements are trusted from profile or user metadata. |

### 2.2 Organization and developer projects

| Entity | Primary key | Required relationships / uniqueness |
|---|---|---|
| `zoon_organizations` | `id` UUID | Unique normalized `slug`; lifecycle status; created_by → Auth user; timestamps. |
| `zoon_organization_memberships` | `id` UUID | FK `organization_id` → organizations and `user_id` → Auth; unique (`organization_id`, `user_id`); status and monotonic `membership_version`; unique composite (`id`, `organization_id`, `user_id`). |
| `zoon_projects` | `id` UUID | FK `organization_id`; unique (`id`, `organization_id`); unique (`organization_id`, normalized `slug`); lifecycle status and creator. |
| `zoon_project_memberships` | `id` UUID | `project_id`, `organization_id`, `user_id`, and `organization_membership_id`; composite FK to project (`project_id`, `organization_id`) and to organization membership (`organization_membership_id`, `organization_id`, `user_id`); unique (`project_id`, `user_id`). |

The composite foreign keys are intentional: they make it impossible to create a project membership whose organization does not own the project, or whose user is not the referenced organization member. Do not rely on application-only checks for these relationships.

### 2.3 Customer tenant boundary

| Entity | Primary key | Required relationships / uniqueness |
|---|---|---|
| `zoon_tenants` | `id` UUID | Mandatory `owning_organization_id` FK; optional `provisioning_project_id` with a composite FK proving the same organization; normalized slug unique within owner organization; lifecycle status. |
| `zoon_tenant_memberships` | `id` UUID | FK tenant + Auth user; unique (`tenant_id`, `user_id`); status/version and audit fields. |

A tenant is a customer security boundary, not an alias for a developer project. The owning organization is explicit. Do not derive tenant identity from request headers, body fields, browser storage, default constants, or JWT `user_metadata`.

Service principals should be introduced as a separate entity and membership relation when machine-to-machine execution is implemented. Do not overload nullable user IDs to represent both human and machine identities in the first schema.

### 2.4 Roles, permissions, entitlements

| Entity | Purpose and constraints |
|---|---|
| `zoon_roles` | Server-managed role catalogue with stable key, scope class, status and version. |
| `zoon_permissions` | Stable permission/action catalogue. Permission keys are not supplied by a client as proof of authorization. |
| `zoon_role_permissions` | Unique role/permission pair; FK to both catalogues. |
| `zoon_organization_membership_roles` | Organization-scoped role assignment; FK to an organization membership; source, status, effective interval and assignment version. |
| `zoon_project_membership_roles` | Project-scoped role assignment; FK to a project membership; source, status, effective interval and assignment version. |
| `zoon_tenant_membership_roles` | Tenant-scoped role assignment; FK to a tenant membership; source, status, effective interval and assignment version. |
| `zoon_entitlements` | Product, plan, feature and capability catalogue; stable key, version, status and policy metadata. |
| `zoon_entitlement_assignments` | Explicit organization or tenant entitlement assignment with exactly one scope, bounded validity, status, issuer and version. B2 must use separate scope-specific assignment tables or enforce scope with composite FKs; a polymorphic ID without a real FK is not acceptable. |

Authentication, organization membership, project membership, tenant membership, role, entitlement, and runtime capability are separate checks. A successful login is not a license and a role is not an entitlement.

### 2.5 Mother Core operator authority

Mother Core platform operators must not be ordinary organization administrators. The initial schema package must include separately reviewed platform-only entities:
- `zoon_platform_operator_assignments` — platform subject, operator role, status, issuer, reason, effective interval and version;
- `zoon_platform_operator_grants` — narrowly named platform permissions and scope;
- `zoon_operator_elevation_sessions` — short-lived elevation with purpose, approver, expiry and revocation;
- `zoon_operator_approvals` — dual-control evidence for high-impact operations;
- `zoon_operator_audit_events` — append-only record of operator actions.

No public signup, first-login trigger, client request, profile field, or user-editable metadata may grant platform-operator status.

### 2.6 Authorization evidence

`zoon_authorization_decisions` records the decision made for a sensitive action:
- decision ID, correlation/request ID and timestamp;
- verified Auth subject and membership identifiers/versions;
- organization/project/tenant scope identifiers;
- action, resource type and resource ID;
- entitlement/capability and policy version;
- allow/deny result and a bounded safe reason code;
- context ID, audience and expiry where relevant.

Ordinary application users must not update or delete decision evidence. The write path should be server-owned, append-only, and independently observable. Do not log bearer tokens, connection strings, private keys, or secret material.

## 3. Key constraints and lifecycle rules

The B2 migration must enforce at database level:

1. UUID primary keys for Zoon-owned identity entities; foreign keys to this project's `auth.users` only.
2. Organization slug uniqueness after normalization; project and tenant slugs unique within their owning organization.
3. Project → organization is mandatory and immutable after creation unless a separately audited transfer workflow is designed.
4. Project membership must reference an active organization membership for the same user and organization.
5. Tenant ownership is mandatory and explicit; any optional project relationship must belong to the same organization.
6. Membership statuses use a finite allowlist (for example invited, active, suspended, revoked); unknown values are rejected.
7. Every membership has a monotonically increasing version updated on status/role-affecting changes.
8. Suspended, revoked, expired, or ambiguous membership denies access. Query errors and missing canonical tables deny access too.
9. Role assignment has an explicit scope and effective interval; no implicit inheritance from an unrelated organization/project/tenant.
10. No `DEFAULT_ORG`, `default_tenant`, wildcard membership, magic admin ID, or client-supplied actor role.
11. No authorization from `raw_user_meta_data` / `user_metadata`. App metadata may carry non-authoritative hints only; canonical database records remain the authority.
12. No cross-database FK or shared user/membership table with Remony.
13. Sensitive lifecycle changes and operator actions are auditable and cannot be silently overwritten.
14. All exposed-schema tables have RLS enabled. Grants and policies are reviewed together, not treated as interchangeable controls.

## 4. RLS and grants policy matrix

Recommended initial posture: **server-mediated identity and authorization**. Browser and desktop clients use Zoon Auth for login and call Zoon APIs; they do not receive service-role credentials or write membership/role/entitlement tables directly.

| Data group | anon | authenticated client | Zoon server with verified ExecutionContext | Zoon privileged maintenance |
|---|---|---|---|---|
| `zoon_user_profiles` | No access | Read own profile; update only explicitly safe profile columns | Read/update profile under verified subject | Controlled maintenance |
| Organizations / projects / tenants | No access | No direct table access in initial release; read through scoped API | Read exact authorized scope; mutate only named permission | Migration/bootstrap only |
| All membership tables | No access | No direct writes; minimal self-membership read only if a tested policy is approved | Read exact membership records; mutations through audited membership service | Provisioning/repair with audit |
| Role and permission catalogues | No access | No direct writes; optional read-only published catalogue | Resolve server-side; changes via governed admin service | Catalogue migrations |
| Role assignments | No access | No direct access | Read exact scope; write only through role administration service | Controlled repair |
| Entitlements and assignments | No access | No direct writes; UI reads via API | Evaluate and mutate only through licensing service | Billing/provisioning maintenance |
| Platform operator assignments/grants/elevation/approvals | No access | No access | Read only when platform operator context is independently verified | Dual-control bootstrap/maintenance |
| Authorization decisions and operator audit | No access | No access | Append through dedicated server path; no client rewrite | Read-only audit; controlled retention |

### 4.1 RLS implementation rules

- Revoke default `anon` and `authenticated` table privileges first; grant back only what the approved client data path needs.
- Enable RLS on every table in an exposed schema. RLS does not replace SQL grants.
- Prefer no direct client grants on membership, role, entitlement, operator, secret, and audit tables in the first release.
- If a future screen needs direct membership reads, add a dedicated reviewed policy and a non-exposed helper only where necessary. Avoid recursive membership-table policies.
- Any required `SECURITY DEFINER` helper must be in a non-exposed schema, have a fixed empty/controlled search_path, minimal EXECUTE grants, explicit caller identity checks, and a reviewed owner. It must not become a general authorization bypass.
- UPDATE policies, if any are introduced, need both a correct existing-row predicate and a resulting-row check. UPDATE also needs a SELECT policy.
- Index every membership/scope column used by RLS and authorization queries, including separate indexes for reverse user lookups.
- Views exposed to clients must use `security_invoker = true` where supported, or remain inaccessible to client roles.
- No blanket `USING (true)` / `WITH CHECK (true)` for tenant-owned data.
- Test SELECT/INSERT/UPDATE/DELETE allow and deny cases as real `anon` and `authenticated` roles, including two organizations and two projects.

Supabase's current RLS guidance explicitly treats grants and RLS as separate layers, requires RLS on exposed tables, recommends separate per-operation policies, and calls for pgTAP allow/deny tests. <https://supabase.com/docs/guides/database/postgres/row-level-security>

## 5. Canonical repository contract

Proposed server-only interfaces (names are logical contracts, not code added in this slice):

- `IdentityRepository`: resolve a verified Auth subject; never accept an arbitrary user ID as proof.
- `OrganizationMembershipRepository`: resolve exactly one active membership for subject + requested organization; return membership ID/version/status.
- `ProjectMembershipRepository`: prove project ownership by organization and active project membership linked to the same active organization membership.
- `TenantMembershipRepository`: resolve the explicit tenant and active membership when the action requires customer access.
- `RolePermissionRepository`: resolve active scoped role assignments and permission grants from server-owned records.
- `EntitlementRepository`: resolve current product/license/capability assignments independently from login.
- `AuthorizationDecisionRepository`: append durable allow/deny evidence.
- `PlatformOperatorRepository`: separately resolve platform-operator assignment and elevation; never reuse tenant-admin membership.

Every repository must:
- use Zoon-only server configuration;
- accept a verified opaque context or an explicitly trusted factory-stage subject, not arbitrary tenant/user/role claims;
- use exact scope predicates in the query (not fetch-all then filter in memory);
- fail closed on missing tables, query errors, multiple matches, stale versions, revoked status, or expired grants;
- distinguish not-found, denied, and infrastructure failure without returning sensitive database details;
- never fall back to Remony, generic Supabase variables, a Map, localStorage, or hardcoded default scope.

### 5.1 ExecutionContext factory boundary

The factory remains a future implementation gate, not part of I22. Its required sequence is:

Zoon JWT verification → canonical organization membership → project ownership/membership → tenant membership if required → scoped role/permission → entitlement/capability → policy evaluation → opaque short-lived context → durable decision evidence → revalidation at sensitive transaction boundary.

A context supplied by JSON, header, cookie, browser storage, desktop IPC payload, worker payload, or caller-created TypeScript object is not authority. Worker handoff needs a separate audience-bound, expiring, replay-controlled delegation grant.

## 6. Initial bootstrap administrator flow

The first platform operator must be provisioned out-of-band, not self-granted by signup.

1. Create the independent Zoon Supabase project only after explicit B1 approval.
2. Apply the reviewed schema and deny-by-default grants/RLS.
3. Create the initial Auth user through the approved Auth administration process; verify the exact user in the Zoon Auth project.
4. Obtain explicit owner confirmation of the exact Auth user UUID and intended initial platform-operator role outside the public app.
5. Run a one-time, reviewed, idempotent bootstrap operation through a controlled server/administrative channel. It must verify the project reference, exact user, expected empty-bootstrap state, and approved operator role before inserting the assignment and immutable audit event.
6. Require MFA/strong session policy and an elevation/approval process for sensitive platform operations.
7. Disable/remove the bootstrap capability after successful provisioning; subsequent operators require a separate dual-control workflow.
8. Verify a normal signed-up user cannot self-promote, cannot create operator assignments, and cannot access operator routes.

Do not commit a bootstrap UUID, secret, service key, or reusable bearer token. Do not put a bootstrap grant in a public migration seed. The initial operator must not be inferred from the first row in `auth.users`.

## 7. Migration and rollback sequence

### B1 — project creation (not authorized or performed here)

Before creating it, present the exact project name, Supabase organization, region, plan/cost, backup settings, and isolation choices for explicit approval. The project must be independent of Remony. Region choice must be based on actual availability, latency, compliance, and quoted cost; do not assume Egypt hosting is available.

### B2 — schema only on the new Zoon project

1. Create a versioned migration set after the project is approved.
2. Create schema and constraints before any application data.
3. Create non-exposed helper schema/functions only if the RLS design proves they are needed.
4. Apply least-privilege grants and RLS policies in the same migration set.
5. Add indexes for foreign keys, membership lookups, and policy predicates.
6. Add pgTAP tests for positive and negative access paths.
7. Run Supabase security/performance advisors and inspect every finding.
8. Generate TypeScript database types from the new Zoon project and commit the resulting types.
9. Perform two-organization/two-project/two-tenant isolation tests using real Zoon JWTs.
10. Only then connect the first identity-dependent Zoon API.

### Rollback rules

- Before any production data is written: stop application traffic, revert to the previous application build, and apply a reviewed reverse migration only if it is demonstrably non-destructive.
- After identity or audit data exists: do not blindly drop canonical tables or cascade-delete memberships. Prefer forward-fix/disablement; restore from a verified backup for catastrophic rollback.
- Never rollback by reconnecting Zoon to Remony or reusing Remony credentials.
- Preserve audit evidence and migration history. Destructive rollback requires a separate explicit approval and backup verification.

## 8. Generic Supabase and privileged-client remainder inventory

This is a **bounded, evidence-based inventory**, not yet a claim that every repository import has been exhaustively enumerated. The current branch source and prior A15 reviews show the following callsites requiring explicit classification before B0 closure.

| Callsite | Observed boundary | Required disposition |
|---|---|---|
| `src/lib/supabase/base.ts` | Generic `NEXT_PUBLIC_SUPABASE_URL` / anon configuration; service key fallback includes both generic and Zoon service-role variables. | Legacy compatibility only. Must not be imported by Zoon canonical repositories; split legacy Remony and Zoon clients and remove cross-fallback from Zoon path. |
| `src/lib/supabase/admin.ts` | Accepts Zoon URL/service key but falls back to generic Supabase URL/service key. | Keep only for legacy compatibility if required; rename/document clearly and prohibit from Zoon imports. |
| `src/lib/supabase.ts` | Exports `supabaseAdmin = supabaseServiceRole || supabase`, `prisma` alias, and `getTenantClient(jwt)` that returns the same generic client without applying the JWT. | Critical generic compatibility barrel. Migrate Zoon callsites to explicit Zoon repositories; do not treat aliases as tenant-aware or privileged authorization. |
| `src/lib/supabaseAdmin.ts` | Direct generic URL/service-role environment variables and privileged client. | Legacy-only; isolate from Zoon dependency graph. |
| `src/core/phase2/supabase-agent-registry.ts` | Imports generic `supabase` and `supabaseAdmin`; selects active agents globally and filters tenant scopes in memory; has default tenant behavior. | Replace with Zoon-only repository and immutable ExecutionContext; exact tenant/project query filters; remove default/wildcard behavior. |
| `src/core/phase2/supabase-binding-store.ts` | Uses Zoon admin client after I9; DB is authoritative for reads/writes, but the interface still accepts plain tenant ID and optional injected client. | Keep privileged server-only; make context-first, constrain injection to tests, revalidate tenant ownership at transaction boundary. |
| `src/core/phase2/supabase-bd-schema.sql` | Existing Business Domain policies accept `user_metadata` tenant claims in addition to app metadata. | Do not apply as canonical B2 schema. Replace with canonical membership/tenant relationship policies. |
| `src/core/config/routing-cache.ts` | Previously inspected generic Supabase import and fallback to hardcoded rules/cache. | Zoon-only repository, explicit scope, observable errors; no silent fallback presented as authoritative DB data. |
| `src/core/routing/db-loader.ts` | Previously inspected generic `supabaseAdmin` import and hardcoded defaults on read failure. | Migrate to Zoon-only scoped repository and explicit unavailable state. |
| `src/core/execution/state-manager.ts` | Session persistence keyed by session ID and caller-carried user/team values; no owner predicate in the reviewed methods. | Context-first API; composite owner/scope predicates; transactional ownership checks and durable audit. |
| `src/lib/db.ts`, `src/lib/prisma.ts`, `src/core/*` Prisma consumers | Prior audit found remaining Prisma imports in system-context, memory-manager and shared DB adapters; no authoritative Prisma schema was found. | Complete dependency graph and remove or isolate legacy Prisma paths before enabling canonical execution persistence. |
| `src/core/phase2/agent-handle-resolver.ts`, `agent-runtime-adapter.ts` | Prior I11 review found generic client fallback and local Map audit state. | Zoon-only persistence and immutable context; remove local Map as authority. |
| `src/core/phase2/pipeline-loader.ts` | Changed to Zoon-only admin client in prior work, but active pipeline lookup/cache still lacks verified project/system scope. | Keep server-only; add exact project/system filtering and context-aware cache keys. |
| API routes contained in A15-I5 through A15-I20 | Many unsafe paths now return 503 pending canonical authority; this is containment, not final authorization. | Restore one route at a time only after repository, permission, scope, UI, and negative tests are implemented. |

### 8.1 Scope limitation

The I22 inventory does not claim a repository-wide zero-match scan. A complete import census still requires a fresh search over all tracked `*.ts`, `*.tsx`, `*.js`, `*.mjs`, server actions, background jobs, desktop IPC, scripts, and test fixtures for:
- `from "@/lib/supabase"`, `from "../lib/supabase"`, and relative variants;
- `supabaseAdmin`, `supabaseServiceRole`, `getSupabaseAdmin`, `getTenantClient`;
- generic environment variable reads;
- service-role client construction;
- Prisma client construction and imports.

The remaining generic modules are not automatically defects in legacy Remony code. The security requirement is that the Zoon runtime dependency graph cannot reach them or fall back to them.

## 9. Required verification plan

No tests were run in this documentation-only slice. Before B0 closure, create and execute:

- schema constraints: cross-organization project membership rejected; project/organization composite FK enforced; tenant owner mismatch rejected;
- membership lifecycle: invited/suspended/revoked/expired membership denied; version changes invalidate old contexts;
- role/permission: role assignment cannot escape its scope; client cannot self-assign roles or permissions;
- entitlements: valid login without entitlement denied; expired/revoked entitlement denied;
- RLS matrix: anon denied; authenticated self-profile allowed only; direct membership/role/entitlement writes denied;
- isolation: Org A cannot read/write Org B; Project A cannot access Project B; Tenant A cannot access Tenant B;
- operator: ordinary user cannot self-bootstrap, assign operator, elevate, or approve;
- repository failure: missing table, DB timeout, duplicate/ambiguous membership, and stale version all fail closed;
- integration: real Zoon JWTs, not mocked `x-user-id`, caller roles, or user metadata;
- architecture: static import-boundary test prevents Zoon modules from importing generic Remony clients.

## 10. B0 status after I22

| Gate | I22 result |
|---|---|
| Logical canonical identity model | Prepared for review; not frozen or implemented |
| Relational keys and constraints | Defined at design level; no SQL applied |
| RLS/grants matrix | Prepared; requires policy implementation and pgTAP validation |
| Bootstrap operator lifecycle | Defined; no operator created |
| Generic client remainder inventory | Key known callsites recorded; repository-wide census remains open |
| Canonical repositories / ExecutionContext | Not implemented |
| Credential rotation and provider audit review | Still unconfirmed |
| Tests/build/two-tenant verification | Not run in this slice |
| Independent Supabase project | Not created; B1 approval not requested yet |

**Decision:** B0 remains OPEN. Do not create B1 until the outstanding code, credential-response, and test gates have evidence. Do not wait for desktop completion or all product features once B0 is genuinely closed.

## 11. Safety record

- Documentation-only change on the Track A branch.
- No application source, SQL migration, environment file, secret, database, Auth, Storage, Remony, Neon, production, or desktop artifact changed.
- No tests, typecheck, lint, build, or UI runtime verification run.
- No branch merge or deployment.



## 12. Package admission and physical-scope reconciliation — I39A Section 14

This section clarifies that I22 is the complete logical identity/authorization catalogue, not a single initial migration. For physical package admission and phase naming, I39A Section 14 is controlling.

### 12.1 Package boundaries

- B2.1: independent Auth subject consumption, user profile, publisher organizations, organization memberships, projects, project memberships, organization/project role assignments, minimum role/permission catalogue, minimum operator bootstrap evidence, authorization decision evidence, business/security mutation audit and transactional outbox primitives.
- B2.2: customer tenant, tenant memberships and tenant-scoped roles, plus tenant lifecycle/offboarding evidence and constraints. Customer users may be external to the publisher organization.
- B2.3: product/plan/feature entitlement catalogue and separate organization- and tenant-scoped entitlement assignment tables.
- B3: first identity runtime vertical slice (repositories, server-only ExecutionContext, org/project APIs and safe project metadata mutation). B3 is not a B2 schema package.

I22's broader logical entities remain valid future contracts where appropriate, but their presence in this document does not authorize creating them in B2.1. In particular, do not create tenant, tenant-role, tenant-entitlement, connector, Business Domain, workflow, memory or desktop tables in the B2.1 identity migration.

### 12.2 Entitlement assignment must use real scope-specific FKs

The earlier logical label zoon_entitlement_assignments is not an instruction to implement a polymorphic scope_type + scope_id relation without a foreign key. The physical design is:

- zoon_organization_entitlement_assignments: FK to zoon_organizations and zoon_entitlements.
- zoon_tenant_entitlement_assignments: FK to zoon_tenants and zoon_entitlements; admitted only after B2.2.

Each assignment must carry explicit status, effective interval, issuer/source, version and audit evidence. Exactly-one-scope constraints on a generic table are not an adequate substitute for enforceable owner FKs. Entitlement remains separate from role, membership, customer solution acceptance, Business Domain capability and connector grant.

### 12.3 Project metadata parity

The physical zoon_projects definition used by B2.1 must include description and metadata_version bigint NOT NULL DEFAULT 1, with metadata_version incremented atomically for every accepted metadata mutation. I45's optimistic-concurrency contract depends on these fields. The SQL migration remains the sole schema history; Prisma models/types are generated or aligned after SQL review and must not introduce a competing migration authority.

### 12.4 Audit and outbox package boundary

B2.1 includes only the minimum primitives needed for the first identity/project mutation path. Keep these event families distinct:

1. authorization decision evidence (allow/deny decision and policy/context versions);
2. business/security audit (who changed which organization/project resource and before/after versions);
3. platform operator audit (privileged operator actions and bootstrap/elevation evidence);
4. transactional outbox (durable delivery intent atomically committed with the mutation).

The B2.1 outbox is not the workflow/task/worker queue described by I55/I56. Runtime queue, lease, attempt, fencing and worker state remain deferred to P8. Evidence must survive deletion through immutable snapshots or restrictive/tombstone semantics; do not cascade-delete audit history.

### 12.5 Status and precedence

I39A Section 14 resolves the package ownership and FK admission baseline at design level. I45 now labels the first runtime vertical slice as B3, consistent with D76. These corrections do not constitute formal B0-04 approval, SQL generation, migration execution, RLS/grant verification or test completion. B0-04 remains OPEN; B1 remains blocked until B0 closure and explicit user approval.
