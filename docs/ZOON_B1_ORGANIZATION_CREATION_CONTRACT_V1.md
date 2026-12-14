# ZOON B1 — Developer Organization Creation Contract V1

**Status:** DOCUMENTED / implementation blocked on dedicated writer, audit, idempotency and RLS prerequisites  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Scope:** Atomic creation of a FREELANCER or DEVELOPER_COMPANY organization  
**Database policy:** This contract does not authorize remote schema, grants, policies, data, migrations, or deployment changes.

## 1. Endpoint

- Method: `POST`
- Path: `/api/platform/organizations`
- Required exact PLATFORM permission: `platform.organizations.manage`
- Caller identity and actor canonical user ID are derived server-side from verified Zoon Auth and the canonical identity repository.
- The request may nominate an initial owner by canonical Zoon user ID; this is a target subject, not the acting principal or proof of authority.
- Only `FREELANCER` and `DEVELOPER_COMPANY` are accepted in this first slice. `CUSTOMER` and `PLATFORM` are rejected.
- No invitation flow, project creation, customer tenant creation, or cross-domain provisioning is included.

## 2. Request contract

Required:
- `name`: trimmed non-empty organization display name, length bounded server-side.
- `organizationType`: exactly `FREELANCER` or `DEVELOPER_COMPANY`.
- `initialOwnerUserId`: canonical `identity.users.id` UUID for an existing ACTIVE Zoon user.
- `idempotencyKey`: opaque request deduplication key with strict length/character bounds.

Optional:
- `slug`: if omitted, derive a normalized base from the name and append a collision-resistant suffix. If supplied, normalize and validate it; never trust it as a tenant boundary or authorization value.

Forbidden as authority:
- Actor/user ID, platform role, permission, organization ID, membership ID, owner ID derived from cookies/headers, tenant/project IDs, audit actor, or database role.

## 3. Atomic transaction invariants

One transaction must create all of the following or none of them:

1. Organization row with allowed type, ACTIVE status, server-derived creator canonical user ID and globally unique slug.
2. One ACTIVE organization membership for the selected initial owner, with joined timestamp.
3. One primary active ownership row for that owner.
4. The system role templates required for the organization type.
5. One active owner-role assignment for the initial owner.
6. One immutable audit event recording actor, target owner, organization, operation, outcome and correlation/idempotency reference.
7. One idempotency receipt containing a hash of the normalized request and the committed result reference.

Any failure, including audit insertion or idempotency receipt persistence, rolls back every business write. Do not split audit into a later best-effort write.

## 4. Owner and role rules

- The actor is the authenticated platform operator's canonical user ID; it is never taken from the request.
- The selected initial owner must resolve to exactly one ACTIVE canonical `identity.users` row.
- A profile row is not required for ownership or membership.
- A new organization must have exactly one active primary ownership, matching one active membership and one active owner role assignment at COMMIT.
- Organization role templates are scoped to the new organization; do not reuse role IDs across organizations.
- Freelancer organization: `FREELANCER_OWNER`.
- Developer company: `DEVELOPER_OWNER`, `DEVELOPER_ADMIN`, `DEVELOPER_ENGINEER`, `DEVELOPER_PUBLISHER`, `DEVELOPER_AUDITOR`.
- `PROJECT_ADMIN` and invitations are deferred.
- No automatic customer membership, tenant, project, connector, entitlement or billing records are created.

## 5. Idempotency

- The idempotency key is scoped to the authenticated actor and operation.
- Compute a stable hash from the normalized semantic request; do not hash arbitrary JSON serialization.
- Same actor + operation + key + same request hash returns the original committed result without creating duplicates.
- Same actor + operation + key + different request hash returns `409 IDEMPOTENCY_KEY_REUSED`.
- Concurrent requests using the same key must serialize through a unique constraint/transaction-safe insert-or-lock strategy.
- An idempotency receipt is committed in the same transaction as the organization and audit event.
- Never treat an idempotency key as authentication or authorization.

## 6. Database and privilege boundary

- Use a dedicated server-only writer LOGIN principal inheriting only a purpose-built NOLOGIN writer role, provisioned out-of-band.
- Do not use `service_role`, `postgres`, `zoon_identity_reader`, the directory reader, or the public Supabase client as the organization writer.
- Keep the existing identity repository read-only.
- The writer may perform only the exact INSERT/SELECT operations required by this transaction; no broad schema ownership, blanket table privileges, TRUNCATE, role administration, or RLS bypass.
- Set the verified Auth subject transaction-locally; derive actor canonical ID through server-verified identity, not caller data.
- RLS policies must be narrowly reviewed and tested for this transaction. Default to ordinary invoker behavior. Do not add SECURITY DEFINER as a shortcut.
- Audit is append-only. The writer receives INSERT only for the required audit operation; UPDATE/DELETE/TRUNCATE are not granted.
- The transaction must be implemented against fixed SQL/repository methods, not a generic caller-controlled SQL executor.

## 6A. Implemented code-only request boundary

The following code-only slice has been added; it does not perform database access or authorize a write:

- `src/lib/platform/organization-creation-input.ts` validates the request as an untrusted object, rejects unknown fields (including caller-supplied actor authority), accepts only FREELANCER/DEVELOPER_COMPANY, normalizes the name and owner UUID, validates the idempotency key, and normalizes or derives a base slug.
- The parser produces a deterministic SHA-256 hash of the normalized semantic request. The idempotency key itself is intentionally excluded from that hash so the same semantic payload can be compared when a key is reused.
- `src/lib/platform/organization-creation-input.test.ts` covers valid organization types, unsupported types, unknown authority fields, malformed owner IDs, weak keys, malformed slugs, semantic hash stability/change, and invalid bodies.
- `.github/workflows/zoon-b1-organization-contract-ci.yml` adds a branch-scoped test and identity-boundary typecheck workflow.

The parser derives only a base slug. The future writer must add a collision-resistant suffix or retry strategy inside the transaction and enforce the database unique constraint. A successful parse is not evidence that the target owner exists or is ACTIVE; that must be checked by the writer within the transaction.

**Evidence status:** the parser, authorization helper, both API route boundaries and their tests are committed to the isolated branch. GitHub Actions run `48674861908` completed successfully and executed the parser, permission-helper, organization-route and directory-route Jest suites. It also passed ESLint for the UI and API files and the identity-boundary TypeScript check. No local test execution is claimed.

## 6B. Mother Core preview UI and CI evidence

A first visible UI slice is now available at `/mother-core/organizations`:

- `src/app/mother-core/organizations/page.tsx`
- `src/domains/mother-core/OrganizationCreationPreview.tsx`

The page presents the organization name, allowed organization type, canonical owner UUID, optional slug and idempotency key. It validates and previews the normalized request in the browser. It is explicitly labeled as a preview and does not call an API or write database data. It does not prove that the owner exists or is active, that the caller has permission, or that a slug is available.

GitHub Actions run `48668989348` for commit `673f322105f9654a707a50400d1f367cfebdc6a7` completed successfully. The run passed:
- Jest tests for the organization input parser and combined platform permission guard.
- ESLint for the new Mother Core organization preview page/component.
- The existing identity-boundary TypeScript check.

This is green evidence for the request-validation, preview-UI and API-boundary slices only. It is not a database integration test, organization-creation proof, or deployment.


## 6C. Implemented API boundaries and live prerequisite inspection

- `POST /api/platform/organizations` now enforces `platform.organizations.manage` before parsing the body, rejects malformed/unsupported input, and returns `503 ORGANIZATION_CREATION_UNAVAILABLE` for otherwise valid input. It intentionally has no database writer and performs no write.
- `GET /api/platform/users/directory` now requires both `platform.organizations.manage` and `platform.users.read` through the combined all-of permission guard. It returns `503 PLATFORM_USER_DIRECTORY_UNAVAILABLE` after authorization because the dedicated directory reader is not configured.
- Route tests cover authorization-first behavior, malformed JSON/input, the fail-closed valid organization request, the two-permission directory requirement, and unavailable directory behavior.
- GitHub Actions run `48674861908` (run #5) completed successfully. Its steps for locked dependency installation, all four Jest test files (parser, permission helper, organization route, directory route), ESLint for preview UI and API files, and `tsconfig.identity.json` typecheck all succeeded.
- A subsequent workflow-only commit `91daaf283b49636f9390358886949c6fddef1628` adds the API route/test paths to the `pull_request` path filter as well as the existing push filter. A CI run for this workflow-only commit had not yet appeared at the time of this record.
- Read-only inspection of the live independent Zoon database confirmed `platform.organizations.manage` and `platform.users.read` exist in `identity.permission_catalog`. It did not find `platform.organizations.members.manage` or the proposed `developer.*` organization permissions.
- The same inspection did not find the dedicated `zoon_org_writer` or `zoon_org_directory_reader` roles/LOGIN principals, nor the expected `governance.audit_events` and `internal.idempotency_receipts` tables.
- These were SELECT-only inspections. No remote DDL, grants, policies, data writes, migrations, or deployments were performed.

**Current gate:** API request and authorization boundaries are implemented and CI-verified; organization creation and directory retrieval remain unavailable until their dedicated database principals, least-privilege grants/RLS paths, audit and idempotency persistence, and transaction invariants are designed and tested. Do not weaken the fail-closed responses to make the preview appear functional.

## 7. Current schema facts and unresolved prerequisites

The reviewed identity foundation includes:
- `identity.organizations` with globally unique `slug`, allowed organization type/status checks and `created_by` canonical-user FK.
- `identity.organization_memberships` with lifecycle status and partial uniqueness for current memberships.
- `identity.organization_ownerships` with a partial unique index for one active primary owner per organization.
- `identity.organization_roles` with organization-scoped role keys.
- `identity.membership_role_assignments` with same-organization composite foreign keys and active assignment uniqueness.
- `identity.permission_catalog` and platform role/permission assignments.

The reviewed database state did not establish the required dedicated writer LOGIN/group role, narrow writer grants, complete RLS policy path, governance audit table, or internal idempotency receipt table. The current ownership uniqueness index alone does not enforce the complete owner-membership-role invariant. A deferred constraint trigger or equivalent transaction-end enforcement remains a design prerequisite.

Therefore no organization-creation route may write to the database until these prerequisites have been designed, tested against a disposable PostgreSQL instance, reviewed, and separately approved for any remote operation.

## 8. HTTP failure behavior

- `401 AUTH_REQUIRED`: no verified Zoon identity.
- `403 PLATFORM_PERMISSION_REQUIRED`: caller lacks exact platform permission.
- `403 INITIAL_OWNER_NOT_ACTIVE`: target owner does not resolve to one ACTIVE canonical user.
- `400 INVALID_ORGANIZATION_REQUEST`: malformed or unsupported request.
- `409 SLUG_CONFLICT`: explicit slug conflicts after bounded retry/normalization handling.
- `409 IDEMPOTENCY_KEY_REUSED`: same key reused with a different semantic request.
- `503 PLATFORM_AUTHORITY_UNAVAILABLE`: canonical identity or writer authority unavailable.
- `503 ORGANIZATION_CREATION_UNAVAILABLE`: writer/audit/idempotency/RLS prerequisite unavailable.
- Never disclose SQL, constraint names, connection strings, credentials, Auth UUIDs or internal stack traces.

## 9. Acceptance criteria

1. Positive create for each allowed organization type.
2. Reject CUSTOMER, PLATFORM and unknown organization types.
3. Reject missing/inactive/ambiguous initial owner.
4. Actor cannot be spoofed through request fields or headers.
5. Organization, owner membership, primary ownership, owner role assignment, role templates, audit and idempotency receipt commit atomically.
6. Forced failure at every write stage proves complete rollback.
7. Concurrent same-key requests produce exactly one organization.
8. Same key/different request returns 409.
9. Unique slug collision is handled without duplicate or partial state.
10. Deferred owner invariant is verified at transaction commit.
11. Negative RLS/grant tests prove cross-organization and unauthorized writes fail.
12. Audit is append-only and cannot be changed by the writer.
13. Local API/UI/tests demonstrate persisted success and explicit error states.
14. Exact test and DB evidence is recorded before marking B1 complete.

## 10. Explicit non-goals

This contract does not authorize applying migrations, grants, RLS policies, triggers, schema changes, data writes, deployment, creating credentials, using the legacy Remony project, or opening customer/Business Domain workflows.


## 11. Read-only live organization invariant inspection (2026-12-11)

SELECT-only inspection of the independent Zoon database confirmed the existing organization foundation tables and their current constraints/indexes:

- organizations has a globally unique slug and checks for FREELANCER, DEVELOPER_COMPANY, CUSTOMER, PLATFORM plus ACTIVE/SUSPENDED/CLOSED statuses.
- organization_memberships has a partial unique index uq_current_org_membership for current INVITED/ACTIVE/SUSPENDED memberships where ended_at is NULL, plus status/date checks and composite unique key (id, organization_id).
- organization_ownerships has uq_active_primary_owner on organization_id where is_primary=true and ended_at IS NULL. This guarantees at most one active primary owner, not that one exists.
- organization_roles has organization-scoped unique role keys and composite unique key (id, organization_id).
- membership_role_assignments has uq_active_membership_role for unrevoked (membership_id, role_id) pairs and same-organization composite foreign keys.
- No non-internal triggers were returned for organizations, memberships, ownerships, roles, role_permissions or membership_role_assignments. Therefore the full owner/membership/role consistency invariant is not currently enforced at transaction end.
- governance.audit_events and internal.idempotency_receipts remain absent from the inspected inventory.

**Implementation consequence:** reuse these existing constraints and tables. Do not recreate or rename them. The remaining database delta is limited to missing permission catalog rows, role templates/permission assignments created transactionally per organization, narrowly scoped writer authority and RLS, append-only audit persistence, idempotency receipts, and a deferred owner-consistency invariant. Exact DDL and grants must first be tested in a disposable PostgreSQL 17 environment. No live database change has been performed or authorized by this inspection.


## 12. Role-template permission boundary still requiring closure

The six organization role keys are approved as identity/role-template labels, but the live permission catalog currently lacks the required developer.* permission rows. The B1 contract therefore does not yet authorize inserting role_permissions rows or treating the role labels as operational authority.

Before the writer transaction is implemented, the permission matrix must be explicitly fixed and tested. In particular, DEVELOPER_PUBLISHER must not be represented as having publish authority when the catalog only contains developer.releases.read; read access is not publish permission. Likewise, DEVELOPER_ENGINEER must not receive write/execute authority merely from its title. Until the exact matrix and corresponding permission catalog keys are approved, create no implicit grants. The initial owner role may receive only the exact approved organization permissions; every other role must follow a documented least-privilege matrix.

The next design artifact must enumerate, for each of FREELANCER_OWNER, DEVELOPER_OWNER, DEVELOPER_ADMIN, DEVELOPER_ENGINEER, DEVELOPER_PUBLISHER and DEVELOPER_AUDITOR: allowed actions, exact permission keys, scope, and denied actions. This matrix is a blocking prerequisite for the writer and cannot be inferred from role names.


## 13. B1 role permission matrix reference

The six organization roles and their least-privilege ORGANIZATION-scoped grants are specified in [ZOON_B1_DEVELOPER_ROLE_PERMISSION_MATRIX_V1.md](./ZOON_B1_DEVELOPER_ROLE_PERMISSION_MATRIX_V1.md). The matrix is a proposed baseline, not an applied grant. It intentionally keeps publisher and engineer read-only because the current permission vocabulary does not contain approved publish, write or execute permissions. The writer remains blocked until the matrix is reviewed, the missing catalog keys are added through an approved/tested database change set, and the positive/negative authorization tests pass.


## 14. Read-only live column-shape verification for the writer (2026-12-11)

A SELECT-only information_schema.columns inspection was performed against the independent Zoon project. This section records observed column names/types and highlights implementation constraints; it is not a migration instruction.

### Existing identity table columns relevant to B1

- `identity.organizations`: `id uuid`, `slug text`, `name text`, `organization_type text`, `status text`, nullable `created_by uuid`, `created_at timestamptz`, `updated_at timestamptz`.
- `identity.organization_roles`: `id uuid`, `organization_id uuid`, `role_key text`, `name text`, nullable `description text`, `is_system boolean`, `created_at timestamptz`.
- `identity.organization_memberships`: `id uuid`, `organization_id uuid`, `user_id uuid`, `status text`, nullable `joined_at timestamptz`, nullable `ended_at timestamptz`, `created_at timestamptz`.
- `identity.organization_ownerships`: `id uuid`, `organization_id uuid`, `user_id uuid`, `is_primary boolean`, `started_at timestamptz`, nullable `ended_at timestamptz`, `created_at timestamptz`.
- `identity.membership_role_assignments`: `id uuid`, `membership_id uuid`, `organization_id uuid`, `role_id uuid`, nullable `assigned_by uuid`, `assigned_at timestamptz`, nullable `revoked_at timestamptz`. The table does **not** expose an `expires_at` column in this inspection; do not write one in the organization membership role assignment path.
- `identity.role_permissions`: `organization_id uuid`, `role_id uuid`, `permission_id uuid`, `permission_scope text`, `created_at timestamptz`.
- `identity.users`: `id uuid`, `status text`, `created_at timestamptz`, `updated_at timestamptz`.
- `identity.auth_identities`: `user_id uuid`, nullable unique `auth_user_id uuid`, provider metadata and timestamps. The canonical owner lookup must require exactly one suitable mapping to the verified Zoon Auth user; NULL or ambiguous mappings must fail closed.
- `identity.permission_catalog`: `id uuid`, `permission_key text`, `scope text`, nullable `description text`, `created_at timestamptz`.

### Writer implementation consequences

1. Resolve the initial owner only by joining `auth_identities.auth_user_id` to `users.id` and require `users.status = 'ACTIVE'`. Reject missing, NULL, suspended or ambiguous identity mapping. Never accept a canonical owner ID as proof of authentication by itself.
2. Insert owner membership with `status='ACTIVE'`, set `joined_at`, and keep `ended_at` NULL. Insert the primary ownership with `is_primary=true`, `started_at=now()`, `ended_at=NULL`.
3. Insert the owner role assignment using only the observed `membership_id`, `organization_id`, `role_id`, `assigned_by`, `assigned_at`, `revoked_at` columns. No invented expiry column.
4. Seed `role_permissions` using all four observed columns plus timestamp, and only the exact matrix in the linked role-matrix document after approval.
5. Continue to reuse existing partial unique indexes and composite same-organization foreign keys. Do not recreate them.
6. This column inspection does not provide the complete check/FK/trigger definitions for every table. The writer SQL must still be tested against the exact disposable PostgreSQL schema before a remote change proposal is submitted.

No database state was changed by this inspection.

---

## 15. Approved Platform Owner Reconciliation Addendum (2026-12-13)

The following decisions were explicitly approved by the `Platform Owner` and supersede conflicting earlier V1 design text where noted:

1. **Writer Trust Boundary (Alternative A — Modular Monolith Server Boundary):**
   - `internal.create_developer_organization` remains a `SECURITY DEFINER` function owned by `postgres` with pinned `search_path`, invoked only by `zoon_org_writer` (`EXECUTE` only; zero direct table privileges).
   - Earlier V1 preference text (`§6` "Default to ordinary invoker behavior") is superseded for B1 by this narrow `SECURITY DEFINER` boundary.
   - `zoon_org_writer_login` is an exclusive trusted server secret (`ZOON_ORG_WRITER_DATABASE_URL`). No HMAC assertion layer or `service_role` fallback is added in B1.
2. **Initial Owner Eligibility:**
   - The database function (`20261213203000_009_b1_organization_creation_contract_hardening.sql`) requires `identity.users.status = 'ACTIVE'` **and** an `identity.auth_identities` row for `p_initial_owner_user_id` with `auth_user_id IS NOT NULL` and `email_verified = true` (returning `422 INITIAL_OWNER_AUTH_LINK_REQUIRED` when missing/unverified, and `422 INITIAL_OWNER_NOT_ACTIVE` when inactive/missing user — superseding the `403 INITIAL_OWNER_NOT_ACTIVE` status wording in `§8`).
   - Migration `008` (`zoon_org_directory_reader`) remains unchanged; `OrganizationCreationPreview.tsx` explains directory vs DB-enforced Auth eligibility while keeping the database authoritative.
3. **Explicit vs Auto `slug` Contract (including Arabic Names):**
   - `EXPLICIT` (non-empty `slug` supplied): single insert attempt; any collision returns `409 SLUG_CONFLICT` without silent mutation.
   - `AUTO` (`slug` omitted/empty): Latin names normalize to a safe base with bounded collision-suffix retry (`rtrim(..., '-')`); pure Arabic or non-Latin names (`slugBase = null`) generate `org-<random_hex>` directly instead of `"organization"`.
   - `requestHash` is computed deterministically from normalized inputs + `slugMode` + `slugBase` **before** any random suffix is generated, and idempotency check/replay runs before slug allocation, returning the original committed `response_payload` (including the generated `slug`).
4. **Read-Back Verification Scope for B1:**
   - Adding `GET /api/platform/organizations` is deferred out of B1. B1 read-back acceptance is verified via `POST` response + UI display + read-only `SELECT` inspection in Zoon PostgreSQL.
