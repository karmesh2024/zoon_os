# ZOON DB-03 — Identity Foundation Implementation Progress

**Status:** Database identity foundation and first Platform Owner bootstrap completed; application runtime authorization remains open  
**Date:** 2026-12-07  
**Project:** `zoon-os` — `jhnubdncxzvgiuoteawd`  
**Repository branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Repository source baseline before this documentation update:** `bd684e28a50263cbd96c01f16581a92635f6a18e`

## Completed in the independent ZOON database

Applied migrations:

1. `20261207103648_001_identity_organization_foundation`
2. `20261207103659_002_internal_schema_default_privileges`
3. `20261207104019_003_platform_authority_and_secure_invitations`
4. `20261207104047_004_seed_platform_roles_and_permissions`
5. `20261207104458_005_first_platform_owner_bootstrap`

The `identity` schema contains 19 tables:

- Core identity: `users`, `user_profiles`, `auth_identities`
- Organization and ownership: `organizations`, `organization_ownerships`
- Membership and authorization: `organization_memberships`, `organization_roles`, `permission_catalog`, `role_permissions`, `membership_role_assignments`
- Project and tenant membership: `projects`, `project_memberships`, `tenants`, `tenant_memberships`
- Workload identities: `service_principals`
- Platform authority: `platform_roles`, `platform_role_permissions`, `platform_role_assignments`
- Invitations: `organization_invitations`

All 19 identity tables have RLS enabled. The `identity` schema is not exposed to `anon` or `authenticated`; trusted server-side access uses the ZOON service client. The service-role credential remains an infrastructure privilege and is not a substitute for application authorization.

## Platform role catalog

Five platform roles and eleven platform permissions were seeded. Role definitions do not grant authority to a person until an assignment exists.

| Role | Permissions | Intent |
|---|---:|---|
| PLATFORM_OWNER | 11 | Accountable platform owner |
| PLATFORM_ADMIN | 8 | Day-to-day platform administration |
| PLATFORM_SECURITY_ADMIN | 5 | Security, role governance and audit oversight |
| PLATFORM_AUDITOR | 4 | Read-only audit and registry access |
| PLATFORM_SUPPORT_READONLY | 3 | Read-only support context, no implicit impersonation |

## First Platform Owner bootstrap — EXECUTED AND VERIFIED

The intended owner Auth account was created through Supabase Auth invitation and its email was confirmed. The initial owner bootstrap was then invoked out-of-band through the trusted database SQL channel.

Verified Auth account:
- Email: `scopezoon@gmail.com`
- Supabase Auth user ID: `4c47968d-8a55-4a75-81db-6e460da724d4`
- Email confirmation timestamp: `2026-12-07 11:10:15.865391+00`

Canonical ZOON identity created:
- `identity.users.id`: `da8c38a6-cd00-4c50-bb9f-7036351ab0f0`
- Status: `ACTIVE`
- `identity.auth_identities` maps the Auth user ID to this canonical identity.
- Provider: `supabase`
- Provider email: `scopezoon@gmail.com`
- Email verified: `true`

Platform authority assigned:
- Role: `PLATFORM_OWNER`
- Assignment user ID: `da8c38a6-cd00-4c50-bb9f-7036351ab0f0`
- Assignment is active (`revoked_at IS NULL`).
- Assignment reason: `Initial platform owner bootstrap via trusted Supabase SQL Editor`.

Bootstrap security:
- The procedure is callable only by PostgreSQL `postgres`.
- `PUBLIC`, `anon`, `authenticated`, and `service_role` do not have EXECUTE privilege.
- The bootstrap event table has RLS enabled and no table privileges for `anon`, `authenticated`, or `service_role`.
- The singleton bootstrap event was verified after execution.
- The procedure is intentionally out-of-band; no public API or self-service route grants the initial owner role.

The bootstrap procedure must not be run again. Later platform role changes require a separate audited authorization workflow.

## Verification performed

- Supabase migration history includes all five migrations.
- Auth user exists and has a non-null `email_confirmed_at`.
- Canonical identity mapping exists and resolves to an `ACTIVE` `identity.users` row.
- The mapped identity has an active `PLATFORM_OWNER` assignment.
- Bootstrap event was written.
- Function privilege probe returned `postgres=true`; `service_role=false`; `authenticated=false`.
- These checks were performed against the independent ZOON project, not Remony or Neon.

## Application runtime authorization — OPEN / NEXT PRIORITY

The database assignment does not automatically make existing application routes recognize this account as a platform owner.

Repository review at baseline `bd684e28a50263cbd96c01f16581a92635f6a18e` found:

1. `getCurrentUserId(request)` verifies the access token against the ZOON Auth project and returns the verified Supabase Auth subject. This is authentication only.
2. `getCurrentAdminId(request)` still resolves an active row from the legacy `admins` table using `user_id = auth user id`; it does not resolve `identity.auth_identities` or `identity.platform_role_assignments`.
3. `authorizeDatabaseAdmin` depends on that legacy admin resolver.
4. `resolveTrustedActorScope` still classifies admins using the legacy `admins` table and developers using legacy `dev_projects`. It also has a `DEFAULT_ORG` fallback for missing organization context.
5. Therefore the newly assigned `PLATFORM_OWNER` is proven in the database but is not yet proven to have platform-admin access through application runtime authorization. Do not insert a duplicate legacy `admins` row as a shortcut.

### Next implementation slice: DB-03A — Canonical principal and platform permission resolver

Implement in a server-only module, keeping authentication and authorization separate:

1. Verify the request using the existing ZOON-only Auth verifier.
2. Resolve `auth_identities.auth_user_id` to exactly one active `identity.users` row; reject missing, duplicate/ambiguous, or inactive mappings.
3. Resolve active platform role assignments by canonical `identity.users.id`, checking `revoked_at IS NULL` and `expires_at IS NULL OR expires_at > now()`.
4. Resolve permissions through `platform_role_permissions` and `permission_catalog`; never trust client-provided role or permission claims.
5. Add a server-only `requirePlatformPermission` boundary for platform-specific routes.
6. Preserve the legacy `getCurrentAdminId` behavior during migration; do not silently reinterpret every legacy admin route as a platform route.
7. Inventory and migrate routes deliberately. In particular, database-connection administration and existing developer workspace routes must retain their intended scopes.
8. Add tests for no token, invalid token, no canonical mapping, inactive identity, expired/revoked assignment, missing permission, cross-project/organization selectors, and fail-closed repository errors.

### Subsequent identity work

- Implement organization creation and ownership assignment transactionally, ensuring exactly one active primary owner where required. The existing partial unique index enforces at most one primary active owner, not at least one.
- Implement organization invitation create/resend/revoke/accept with HMAC key rotation, email delivery, replay prevention, and audit.
- Implement canonical organization/project/tenant membership repositories and the immutable ExecutionContext factory only after the corresponding canonical records and permission rules are in place.
- Add negative isolation tests for two organizations, two projects, two tenants, revoked membership, role escalation, stale sessions, and service-principal delegation.
- Complete the importer/callsite census and migrate identity-dependent routes to explicit ZOON repositories.

## Guardrails

- Do not expose the internal `identity` schema directly through the Data API.
- Do not add broad RLS policies to make browser clients work.
- Do not use Auth `user_metadata` for authorization.
- Do not use Supabase `service_role` as a substitute for application authorization.
- Do not infer platform authority from organization membership.
- Do not copy Remony identities or data into ZOON without a separate approved migration plan.
- Do not change Remony or Neon as part of this work.
