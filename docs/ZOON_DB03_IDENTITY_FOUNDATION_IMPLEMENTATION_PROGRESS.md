# ZOON DB-03 — Identity Foundation Implementation Progress

**Status:** Database foundation implemented; application identity integration remains open  
**Date:** 2026-12-07  
**Project:** `zoon-os` — `jhnubdncxzvgiuoteawd`  
**Repository branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Source baseline for this update:** `18e62df673659013d6f5fd4cdaba2edb4d089ba4`

## Completed in the independent ZOON database

Applied and verified migrations:

1. `20261207103648_001_identity_organization_foundation`
2. `20261207103659_002_internal_schema_default_privileges`
3. `20261207104019_003_platform_authority_and_secure_invitations`
4. `20261207104047_004_seed_platform_roles_and_permissions`
5. `20261207104458_005_first_platform_owner_bootstrap`

The `identity` schema now contains 19 tables:

- Core identity: `users`, `user_profiles`, `auth_identities`
- Organization and ownership: `organizations`, `organization_ownerships`
- Membership and authorization: `organization_memberships`, `organization_roles`, `permission_catalog`, `role_permissions`, `membership_role_assignments`
- Project and tenant membership: `projects`, `project_memberships`, `tenants`, `tenant_memberships`
- Workload identities: `service_principals`
- Platform authority: `platform_roles`, `platform_role_permissions`, `platform_role_assignments`
- Invitations: `organization_invitations`

All 19 tables have RLS enabled. Internal schema access remains unavailable to `anon` and `authenticated`; the trusted server `service_role` has object privileges. No user or platform-role assignment has been provisioned yet. The one-time first-owner bootstrap procedure is installed but has not been executed.

## Platform role catalog seeded

Five platform roles and eleven platform permissions were seeded. The migration assigns permissions to role definitions only; it does not assign any role to a person.

| Role | Permissions | Intent |
|---|---:|---|
| PLATFORM_OWNER | 11 | Accountable break-glass platform owner |
| PLATFORM_ADMIN | 8 | Day-to-day platform administration |
| PLATFORM_SECURITY_ADMIN | 5 | Security, role governance and audit oversight |
| PLATFORM_AUDITOR | 4 | Read-only audit and registry access |
| PLATFORM_SUPPORT_READONLY | 3 | Read-only support context, no implicit impersonation |

## Invitation security

Organization invitations store an HMAC digest in `token_hmac` and a `hmac_key_version`; the raw invitation token must be generated and returned once by trusted server code and never stored in the database, logs, traces, or browser storage. HMAC key material belongs in a server-side secret provider, not in PostgreSQL or client configuration.

Invitation acceptance must be a server-side transaction that validates the digest in constant time, verifies email/account binding, status, expiry and organization scope, creates/activates membership, assigns the approved organization role, records acceptance, and emits audit/outbox records when those domains are implemented. A database row alone does not complete the workflow.

## Verification performed

- Supabase migration history lists all five migrations.
- Identity schema inventory lists 19 tables and reports RLS enabled for each.
- Access probe on the four new tables confirmed no SELECT privilege for `anon` or `authenticated`, and SELECT privilege for `service_role`.
- Seed verification returned the five platform roles and their intended permission counts (11, 8, 5, 4, 3).
- Supabase project issue checks returned no warning-or-higher issues at verification time.

## First platform owner bootstrap — procedure installed, not executed

Migration `20261207104458_005_first_platform_owner_bootstrap` creates `internal.bootstrap_first_platform_owner(uuid)` and a singleton record in `internal.platform_owner_bootstrap_events`.

- It requires an existing Supabase Auth user with a confirmed email.
- It creates or reuses the canonical `identity.users` mapping through `identity.auth_identities`.
- It assigns the seeded `PLATFORM_OWNER` role exactly once and records the bootstrap event in the same transaction.
- It is callable only by the PostgreSQL `postgres` role. `PUBLIC`, `anon`, `authenticated`, and `service_role` have no EXECUTE privilege.
- The bootstrap event table has RLS enabled and no table privileges for `anon`, `authenticated`, or `service_role`.
- It is intentionally an out-of-band SQL Editor operation, not a public API or self-service route.
- It has **not** been run. No Auth user has been selected, and no owner access is claimed yet.

Verification performed after migration 005:

- Migration history reports version `20261207104458`.
- Function privilege probe: `postgres=true`; `anon=false`; `authenticated=false`; `service_role=false`.
- Bootstrap event table: RLS enabled; `anon`, `authenticated`, and `service_role` cannot SELECT.
- The procedure was not invoked, so no user, identity mapping, owner assignment, or bootstrap event was created.

## Remaining DB-03 work (not yet claimed complete)

1. Build a server-only Auth provisioning/linking service: verified Supabase Auth principal → canonical `identity.users` → `identity.auth_identities`.
2. Execute the installed first-owner bootstrap only after the intended owner has a verified ZOON Auth account and its Auth UUID is independently confirmed. No default or public route may grant `PLATFORM_OWNER`.
3. Implement organization creation and ownership assignment in one transaction, enforcing at least one active owner (the partial unique index only enforces at most one primary active owner).
4. Implement invitation create/resend/revoke/accept with HMAC key rotation, email delivery, replay prevention, and audit.
5. Add authorization service and immutable ExecutionContext factory; clients cannot nominate user, org, project, tenant, role, or permission authority.
6. Add negative tests for cross-organization/project/tenant access, revoked membership, expired invitation, role escalation, stale Auth sessions, and service-principal delegation.
7. Complete the application importer census and migrate the identity-dependent routes from the Remony-era Supabase clients to the explicit ZOON server client.

## Guardrails

- Do not enable direct Data API exposure for the internal `identity` schema.
- Do not add broad RLS policies just to make the browser client work.
- Assign the initial `PLATFORM_OWNER` only through the installed one-time out-of-band bootstrap; all later role changes require a separate audited authorization workflow.
- Do not use user-editable Auth `user_metadata` for authorization.
- Do not use Supabase `service_role` as a substitute for application authorization.
- Do not copy Remony identities or data into ZOON without a separate approved migration plan.
