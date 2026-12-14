# ZOON B1 Remote Migration and Runtime Provisioning Runbook

Date: 2026-12-11
Status: Prepared; remote execution requires explicit operation approval.

## Goal

Deliver the Mother Core developer-organization registration form as a real Zoon workflow, using the independent Zoon Supabase project. The form must create an organization only after server authorization and a single committed PostgreSQL transaction.

## Current remote migration baseline

The independent project `jhnubdncxzvgiuoteawd` was inspected read-only. Its migration history contains:

1. `001_identity_organization_foundation`
2. `002_internal_schema_default_privileges`
3. `003_platform_authority_and_secure_invitations`
4. `004_seed_platform_roles_and_permissions`
5. `005_first_platform_owner_bootstrap`
6. `006_identity_runtime_reader_role`
7. `revoke_temporary_identity_reader_membership`

Do not replay or reapply these migrations.

Pending source migrations for B1:

- `20261211180000_007_b1_atomic_organization_creation.sql`
- `20261211210000_008_b1_platform_user_directory_reader.sql`
- `20261213203000_009_b1_organization_creation_contract_hardening.sql` (corrective hardening: replaces the 7-arg signature with the 8-arg `p_slug_mode` contract, adds `auth_identities` verified-auth eligibility check for the initial owner, enforces `409 SLUG_CONFLICT` on `EXPLICIT` collisions, and generates `org-<random_hex>` for non-Latin `AUTO` names)

Migration 007 is the organization creation transaction boundary, hardened by corrective migration 009 (so 007 is not mutated after preparation). Migration 008 provisions a separate, read-only directory capability. Local Jest/TypeScript checks pass on repository code; PostgreSQL 17 migration-chain execution remains gated on CI/approved disposable PostgreSQL and does not authorize remote application.

## Migration 007: organization writer

Creates the NOLOGIN capability role `zoon_org_writer`, the append-only `governance.audit_events`, `internal.idempotency_receipts`, the developer organization owner-graph invariant, the scoped permission catalog entries, and the SECURITY DEFINER transaction function:

`internal.create_developer_organization(text,text,uuid,text,text,text,text)`

The function validates the verified Auth subject, resolves the canonical actor, checks active platform authority and active owner, then atomically creates organization, roles, role permissions, membership, primary ownership, owner-role assignment, audit event, and idempotency receipt.

The runtime writer receives EXECUTE on this function only. It receives no direct INSERT/UPDATE/DELETE privileges on identity, internal, or governance tables.

## Migration 008: directory reader

Creates the NOLOGIN capability role `zoon_org_directory_reader`, exact column-level SELECT grants on:

- `identity.users(id,status)`
- `identity.user_profiles(user_id,display_name)`

RLS is bound to a server-only SECURITY DEFINER permission predicate that requires an active canonical actor with both `platform.organizations.manage` and `platform.users.read`, assigned through PLATFORM_OWNER or PLATFORM_ADMIN. Only active user rows and their display names are visible.

This is separate from `zoon_identity_reader`, which remains the subject-bound identity resolver capability.

## Out-of-band LOGIN principals

The migrations intentionally do not create LOGIN principals or store credentials. After the migrations are approved and applied, provision two distinct LOGIN principals through the project's approved database-role/credential workflow:

- writer LOGIN principal: member of `zoon_org_writer` only.
- directory LOGIN principal: member of `zoon_org_directory_reader` only.

Do not grant either role to `postgres`, `service_role`, `anon`, `authenticated`, browser clients, or the other capability role. Do not use the general `ZOON_IDENTITY_DATABASE_URL` as a fallback.

Credentials must be generated and stored outside GitHub source and outside migration files. No password or connection string belongs in this repository.

## Server runtime configuration

Set these server-only variables in the actual Zoon web runtime:

- `ZOON_ORG_WRITER_DATABASE_URL`: dedicated writer LOGIN principal connection.
- `ZOON_ORG_DIRECTORY_DATABASE_URL`: dedicated directory LOGIN principal connection.

Both connection URLs must use TLS and include `sslmode=require`, `sslmode=verify-ca`, or `sslmode=verify-full`. They must not be prefixed with `NEXT_PUBLIC_`.

The existing platform identity resolver continues to use its own dedicated identity reader configuration. Do not merge the three trust boundaries into one connection.

## Deployment and UI acceptance

The branch must be deployed to a non-production preview or otherwise made available for authenticated testing before production rollout. Do not assume a GitHub commit automatically deploys the web application.

Routes:

- `/mother-core/organizations`: full organization registration form; owner is selected from the active canonical Zoon user directory; preview and confirmation; success only after database COMMIT.
- `/mother-core/users`: read-only active canonical user directory.

Acceptance evidence:

1. Both remote migration versions are present after explicit application.
2. Writer and directory LOGIN principals are provisioned with only their matching NOLOGIN capability roles.
3. Runtime secrets are present server-side only.
4. Directory displays only active canonical users and display names to authorized platform actors.
5. Unauthorized actors receive 403 or no directory rows; database errors fail closed.
6. Creating a freelancer produces exactly one active primary owner, active membership and FREELANCER_OWNER role.
7. Creating a developer company produces the five approved roles and exact role-permission matrix.
8. Same idempotency key and same semantic request replays the same result; a changed request returns conflict.
9. An audit write failure rolls back the entire organization creation.
10. UI displays a success receipt only after the committed API response.
11. A read-back query confirms the new organization and owner graph.
12. No Remony project, identity, cookie or user data is used.

## Explicit change boundary

Remote migration application is a separate operation from source preparation and disposable testing. Before applying, state the exact project and exact pending migration names, then obtain explicit user approval. No remote schema, data, grants, roles, policies, or deployment changes are implied by this runbook.


## Runtime principals provisioned (2026-12-11)

The independent Zoon project now has two separate LOGIN principals, provisioned after explicit user approval:

- zoon_org_writer_login — member only of zoon_org_writer.
- zoon_org_directory_login — member only of zoon_org_directory_reader.

Read-only verification confirmed both can log in, inherit only the intended capability role, and have no superuser, createdb, createrole, replication, or BYPASSRLS attributes.

Passwords were deliberately not written to migrations, source control, or this runbook. They remain to be set by the project owner using a secure local password-entry workflow. Do not put plaintext passwords into GitHub, chat, shell command history, or migration files.

After setting the passwords, configure the two server-only URLs in the local Next.js runtime. Prefer the Supabase Session Pooler connection details shown in the project's Connect panel (region eu-central-1), with the role-specific username and TLS enabled. Keep the two URLs separate and do not use NEXT_PUBLIC_ variables.

The provisioning DDL was executed as the tracked database change provision_b1_runtime_login_principals; it contains no password material.
