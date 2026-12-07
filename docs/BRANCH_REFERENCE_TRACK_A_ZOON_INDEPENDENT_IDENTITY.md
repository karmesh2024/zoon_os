# Branch Reference — Track A: ZOON Independent Identity

> **Status:** In progress — independent ZOON identity database foundation and first-owner bootstrap procedure installed; application authorization integration remains open.  
> **Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
> **Repository:** `karmesh2024/zoon_os`  
> **Current recorded implementation commit:** `8f09a5c14b85087c55b8359848c8c2be1f048fe7`  
> **Updated:** 2026-12-07

## 1. Purpose

Establish ZOON's independent canonical identity and platform-authority foundation in the new ZOON Supabase project, separate from the legacy Remony project. This track also provides a controlled, one-time bootstrap path for the first human Platform Owner.

The branch is an isolated engineering workstream. It is not a production deployment and must not be merged into `main` without review and explicit approval.

## 2. Scope

### Included

- Independent ZOON PostgreSQL schemas and identity foundation.
- Canonical internal users and Supabase Auth identity mapping.
- Organization, membership, project, tenant, and service-principal foundations.
- Platform role catalog and permission assignments.
- Secure organization invitation storage contract using HMAC digests.
- One-time out-of-band first Platform Owner bootstrap procedure.
- Migration source files and progress documentation.

### Excluded

- No changes to `main` or production deployment.
- No modifications to Remony's database or credentials.
- No Neon production use; Neon remains an external integration test target.
- No automatic copy of Remony users or customer data.
- No public endpoint or browser-side mechanism that grants `PLATFORM_OWNER`.
- No claim that application-level authorization or the Owner Control Center is complete.

## 3. Database target

- Supabase project: `zoon-os`
- Project ref: `jhnubdncxzvgiuoteawd`
- PostgreSQL major version: 17
- Region: `eu-central-1`
- Organization: `remony`

The project is independent of Remony at the database, Auth, Storage, key, and migration-history levels.

## 4. Migration inventory

1. `20261207103648_001_identity_organization_foundation.sql`
2. `20261207103659_002_internal_schema_default_privileges.sql`
3. `20261207104019_003_platform_authority_and_secure_invitations.sql`
4. `20261207104047_004_seed_platform_roles_and_permissions.sql`
5. `20261207104458_005_first_platform_owner_bootstrap.sql`

The identity schema contains 19 tables. All have RLS enabled; `anon` and `authenticated` have no direct schema/table access. Platform role definitions and permissions are seeded, but no person has yet been assigned a platform role.

## 5. First-owner bootstrap contract

Migration 005 installs `internal.bootstrap_first_platform_owner(uuid)`.

- Requires a real, existing ZOON Auth user with confirmed email.
- Creates or reuses the canonical `identity.users` record and its `identity.auth_identities` link.
- Assigns the seeded `PLATFORM_OWNER` role once.
- Records the operation in the singleton `internal.platform_owner_bootstrap_events` table in the same transaction.
- EXECUTE is granted only to PostgreSQL `postgres`; it is denied to `PUBLIC`, `anon`, `authenticated`, and `service_role`.
- The event table is protected by RLS and has no application-role table privileges.
- It is an out-of-band SQL Editor operation, not an application route.

**Current state:** procedure installed and privilege-checked; not invoked. No Auth user was selected and no owner assignment was created.

## 6. Security guardrails

- Never infer platform authority from organization ownership or organization roles.
- Never trust user-editable Auth `user_metadata` for authorization.
- Never treat Supabase `service_role` as a substitute for application authorization.
- Do not expose internal schemas through the Data API.
- Do not let clients nominate their own user, organization, project, tenant, role, or permission.
- Keep first-owner bootstrap separate from ordinary role-management endpoints.
- Do not print, commit, or request secrets in source or documentation.
- Preserve strict separation between ZOON and Remony.

## 7. Remaining implementation sequence

1. Establish and verify the intended owner's ZOON Auth account, then execute the one-time bootstrap using its independently confirmed Auth UUID.
2. Build a server-only Auth-to-canonical-identity resolver.
3. Introduce explicit identity APIs without silently changing the existing meaning of `getCurrentUserId`.
4. Build permission checks and immutable ExecutionContext creation.
5. Complete the route-consumer census and migrate sensitive routes incrementally.
6. Implement organization provisioning with atomic ownership assignment.
7. Add negative authorization tests and end-to-end isolation tests.
8. Build the Owner Control Center and safe database administration workflows.

## 8. Validation record

Database checks performed on 2026-12-07:

- Five migrations present in the independent ZOON project.
- 19 identity tables have RLS enabled.
- Platform role catalog contains five roles and eleven permissions.
- Bootstrap function EXECUTE privilege: `postgres=true`; `anon=false`; `authenticated=false`; `service_role=false`.
- Bootstrap event table: RLS enabled; application roles have no SELECT privilege.
- Bootstrap function was not invoked; no first-owner identity or assignment was created.

No application-level Jest, TypeScript, or build validation is claimed for migration 005. No application code was changed in this step.

## 9. Change control

- All work stays on this branch.
- Update this reference and the DB-03 progress record whenever scope or implementation changes.
- Keep migration filenames synchronized with the actual Supabase migration versions.
- Do not merge, deploy, modify Remony, or change credentials without explicit approval.
