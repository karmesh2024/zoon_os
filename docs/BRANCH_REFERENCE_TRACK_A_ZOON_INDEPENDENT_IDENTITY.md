# Branch Reference — Track A: ZOON Independent Identity

> **Status:** In progress — independent ZOON database and first Platform Owner bootstrap are applied and verified; least-privilege runtime identity access and application authorization remain open.  
> **Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
> **Repository:** `karmesh2024/zoon_os`  
> **Implementation snapshot reviewed:** `fbdce64e09a741561045cec2cb3d7b00a044f615`  
> **Source baseline audited:** `d95a11d64c46a1230685bca8d58f84f5ab1cb81e`  
> **Updated:** 2026-12-07

## 1. Purpose

Establish ZOON's independent canonical identity and platform-authority foundation in its own Supabase project, separate from Remony. This track also provides a controlled, one-time bootstrap path for the first human Platform Owner.

The branch is an isolated engineering workstream. It is not a production deployment and must not be merged into `main` without review and explicit approval.

## 2. Scope

### Included

- Independent ZOON PostgreSQL schemas and identity foundation.
- Canonical internal users and Supabase Auth identity mapping.
- Organization, membership, project, tenant, and service-principal foundations.
- Platform role catalog and permission assignments.
- Secure organization invitation storage contract using HMAC digests.
- One-time out-of-band first Platform Owner bootstrap.
- Runtime identity data-access boundary and least-privilege role design.
- Prepared reader-role migration 006 (not applied).
- Server-only canonical identity repository and request-bound principal resolver, with focused Jest tests (not yet executed).
- Branch and implementation progress documentation.

### Excluded

- No changes to `main` or production deployment.
- No modifications to Remony's database or credentials.
- No Neon production use; Neon remains an external integration test target.
- No automatic copy of Remony users or customer data.
- No public endpoint or browser-side mechanism that grants `PLATFORM_OWNER`.
- No claim that application-level authorization, route migration, or Owner Control Center is complete.
- First route migration candidates reviewed; no routes have been changed or re-enabled.

## 3. Independent database target

- Supabase project: `zoon-os`
- Project ref: `jhnubdncxzvgiuoteawd`
- PostgreSQL major version: 17
- Region: `eu-central-1`
- Organization: `remony`

The project is independent of Remony at the database, Auth, Storage, key, and migration-history levels.

## 4. Applied migration inventory

1. `20261207103648_001_identity_organization_foundation.sql`
2. `20261207103659_002_internal_schema_default_privileges.sql`
3. `20261207104019_003_platform_authority_and_secure_invitations.sql`
4. `20261207104047_004_seed_platform_roles_and_permissions.sql`
5. `20261207104458_005_first_platform_owner_bootstrap.sql`

The `identity` schema contains 19 tables. All have RLS enabled. `anon` and `authenticated` have no schema USAGE on `identity`.

## 5. First Platform Owner — EXECUTED AND VERIFIED

Migration 005 installs `internal.bootstrap_first_platform_owner(uuid)`.

- Requires an existing ZOON Auth user with confirmed email.
- Creates or reuses the canonical `identity.users` record and its `identity.auth_identities` link.
- Assigns the seeded `PLATFORM_OWNER` role once.
- Records the operation in the singleton `internal.platform_owner_bootstrap_events` table in the same transaction.
- EXECUTE is granted only to PostgreSQL `postgres`; it is denied to `PUBLIC`, `anon`, `authenticated`, and `service_role`.
- The event table is protected by RLS and has no application-role table privileges.

The procedure was executed once and verified for the intended owner account. The canonical identity is active and has an active `PLATFORM_OWNER` assignment. **Never run the bootstrap procedure again.** Subsequent platform role changes require a separate audited authorization workflow.

## 6. Runtime authorization status

The database assignment does not automatically make existing application routes recognize the owner.

- `getCurrentUserId(request)` verifies the access token against the ZOON Auth project and returns the verified Auth subject. It is authentication only.
- `getCurrentAdminId(request)` still resolves the legacy `admins` table and does not read the canonical identity/role tables.
- `authorizeDatabaseAdmin` still depends on the legacy admin resolver.
- `resolveTrustedActorScope` still uses legacy admin/developer records and contains a `DEFAULT_ORG` fallback.
- Do not insert a duplicate legacy `admins` row as a shortcut.
- Preserve legacy behavior while introducing a distinct canonical platform-permission guard and migrating routes deliberately.

## 7. Live database privilege audit — 2026-12-07

Read-only catalog queries against the independent ZOON project confirmed:

- `identity` schema USAGE is denied to `anon` and `authenticated`, and granted to `service_role`.
- All 19 identity tables have RLS enabled.
- `service_role` has SELECT, INSERT, UPDATE, and DELETE on all 19 identity tables.
- `service_role` has `BYPASSRLS=true`; it is therefore not an appropriate least-privilege runtime identity reader.
- The database catalog and migration history were inspected without changing schema or privileges in this audit.

### Runtime reader decision

The approved technical direction is a dedicated server-only PostgreSQL connection using a separate login principal with no elevated memberships and no RLS bypass. Its permissions will be inherited from a dedicated `NOLOGIN` group role, `zoon_identity_reader`, which receives:

- `USAGE` on `identity` only;
- column-level `SELECT` on the minimum six identity/role/permission tables and columns required by the resolver;
- SELECT-only RLS policies targeted only to that reader group.

The application will use a dedicated server-side `ZOON_IDENTITY_DATABASE_URL`. Its password must be provisioned directly into the deployment secret manager and must never be committed or returned in chat. The generic `ZOON_SUPABASE_DATABASE_URL`, `DATABASE_URL`, `service_role`, and customer Postgres adapter are not the identity repository connection.

**Current status:** reader-role migration `20261207142700_006_identity_runtime_reader_role.sql` is prepared in Git but has NOT been applied; dedicated login credential not provisioned. A server-only `ZoonIdentityRepository` and request-bound principal resolver are committed with focused tests, but Jest/typecheck/lint/build have NOT been run. The migration grants only the corrected column allowlist and creates role-targeted SELECT policies on six tables. This shared backend role is not per-user row isolation; fixed subject-bound repository queries remain mandatory.

## 8. Security guardrails

- Never infer platform authority from organization ownership or organization roles.
- Never trust user-editable Auth `user_metadata` for authorization.
- Never treat Supabase `service_role` as a substitute for application authorization.
- Do not expose internal schemas through the Data API.
- Do not let clients nominate their own user, organization, project, tenant, role, or permission.
- Keep first-owner bootstrap separate from ordinary role-management endpoints.
- Do not print, commit, or request secrets in source or documentation.
- Preserve strict separation between ZOON and Remony.
- Keep all runtime repository SQL fixed and parameterized; fail closed on missing secrets, ambiguous mappings, inactive identities, expired/revoked roles, or database errors.

## 9. Remaining implementation sequence

1. Review the prepared migration `20261207142700_006_identity_runtime_reader_role.sql`; apply it to the independent ZOON project only after explicit authorization.
2. Provision a separate login principal and store its password in the server deployment secret manager.
3. Verify actual connection privileges, RLS behavior, column restrictions, and denial of all write/role-escalation paths.
4. Configure the dedicated `ZOON_IDENTITY_DATABASE_URL` secret and validate TLS/connection behavior.
5. Run `npm run test:identity`, TypeScript, lint, and live PostgreSQL negative-permission tests; none are yet claimed as passing.
6. Run `npm run test:identity`, TypeScript, lint, and build; all remain unexecuted in this environment.
7. Migrate one genuinely platform-scoped route using `requirePlatformPermission`; preserve legacy `getCurrentAdminId` and developer/project/tenant guards until individual route migrations are tested.
8. Migrate platform routes incrementally and remove unsafe default-scope behavior only after callsite impact is mapped.
9. Implement organization provisioning, invitation lifecycle, scoped memberships, and immutable ExecutionContext.
10. Add negative cross-organization/project/tenant tests and real-database integration verification.
11. Build the Owner Control Center after its API authorization boundary is real.

## 10. Validation record

- Five migrations are present in the independent ZOON project.
- 19 identity tables have RLS enabled.
- Platform role catalog contains five roles and eleven permissions.
- First Platform Owner canonical identity and active assignment were verified.
- Bootstrap function EXECUTE privilege: `postgres=true`; `service_role=false`; `authenticated=false`; `anon=false`.
- Live `service_role` privilege and `BYPASSRLS` audit completed.
- Focused Jest suites for auth, repository, request binding, and exact platform permission guard were added, including distinct unauthenticated/missing-canonical-identity handling; no application Jest, TypeScript, lint, build, or end-to-end test is claimed as passing.
- Prepared migration 006 in Git; it has not been applied to the database. No live database privileges were changed.
- Added a server-only `ZoonIdentityRepository`, request-bound principal resolver, focused Jest tests, and `test:identity` package script. These changes are committed but tests/typecheck/lint/build have not been executed.

## 11. Change control

- All work stays on this branch.
- Update this reference and the DB-03 progress record whenever scope or implementation changes.
- Keep migration filenames synchronized with actual Supabase migration history.
- Do not merge, deploy, modify Remony, change credentials, or re-run the first-owner bootstrap without explicit approval.
