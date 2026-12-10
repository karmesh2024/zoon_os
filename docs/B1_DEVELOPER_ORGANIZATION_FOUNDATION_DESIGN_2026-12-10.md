# B1 — Developer Organization Foundation: Architecture and Execution Contract

**Date:** 2026-12-10  
**Status:** Design prepared on feature branch; no migration generated or applied.  
**Parent plan:** ZOON v2.0 — three tracks; B0 → B1 → B2 → B3 → BG.  
**Base:** `745be15a6732873bd070df09932a2659ddee03de`.

## 1. Goal and scope

Create a real `DEVELOPER_COMPANY` or `FREELANCER` organization in the independent Zoon identity database, with:
- one active canonical Zoon owner;
- primary ownership and active membership;
- organization roles and role-permission assignments;
- one audit event;
- one idempotency receipt;
- a server API protected by platform authority.

The entire create operation must commit or roll back as one PostgreSQL transaction.

B1 does not implement invitations, project administration, artifacts/releases APIs, full organization listing UI, customer organizations, or any C-track runtime feature.

## 2. Verified existing schema facts

The current live Zoon database and migration source establish:
- `identity.organizations`, `organization_ownerships`, `organization_memberships`, `organization_roles`, `role_permissions`, `membership_role_assignments`, and `permission_catalog` already exist.
- `identity.role_permissions` requires `organization_id`, `role_id`, `permission_id`, and `permission_scope`; its foreign keys enforce that the role and permission scope belong to the same organization/scope.
- `permission_catalog` currently has `permission_key`, `scope`, and `description`. Do not add speculative `capability` or `resource` columns in B1.
- `governance` has no base tables yet.
- `internal.platform_owner_bootstrap_events` exists; no general idempotency receipt table exists.
- Existing organization tables have RLS enabled and no applicable policies for the new writer path.
- The current-subject reader role is separate and must remain unchanged.

These facts are design inputs, not permission to mutate the live database.

## 3. Authority and runtime connection boundaries

### 3.1 Platform API authority

The API must resolve the caller from verified Zoon Auth, resolve the canonical active Zoon principal, then require:
- `platform.organizations.manage` for create organization;
- both `platform.organizations.manage` and `platform.users.read` for the restricted owner directory endpoint in this first slice.

The database transaction must independently bind the verified Auth subject transaction-locally and verify the same exact platform authority. Never trust actor IDs, role names, scope, or permissions supplied by the browser.

### 3.2 Dedicated organization writer

Proposed group role: `zoon_organization_writer`.

Required properties:
- NOLOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS.
- A separately provisioned runtime LOGIN principal and dedicated connection string/pool, with membership only in this group role and no admin option.
- No use of `postgres`, `service_role`, or the identity reader connection.
- Exact schema/table/column grants for the create operation only.
- RLS policies enforce the platform permission and actor binding.
- No broad table ownership or default grants.

The database-side permission check must be a fixed-purpose predicate. If SECURITY DEFINER is needed to avoid RLS recursion, use a dedicated NOLOGIN function-owner role, fixed search_path, fixed permission key/scope, no dynamic SQL, no data-returning behavior, and EXECUTE granted only to the organization writer. Before migration generation, prove the function/RLS design in disposable PostgreSQL with two distinct Auth subjects and inspect effective privileges. Keep this a short, focused acceptance test—not a broad security audit.

### 3.3 Dedicated owner directory reader

Do not broaden `zoon_identity_reader` and do not reuse the separate platform-operator registry reader design.

Proposed endpoint:
`GET /api/platform/users/directory`

It is protected by `platform.organizations.manage` and returns only:
- canonical `user_id`;
- `status`;
- `display_name`.

No email, Auth UUID/provider subject, phone, session, login history, or private profile fields.

Use a separate fixed-query, read-only database capability and connection pool, with RLS bound to the verified actor's platform permission. The endpoint must not accept caller-selected SQL, role, scope, or arbitrary filters. Pagination is bounded. If the display name projection cannot be granted narrowly under the current schema, return user ID and status first; do not broaden the existing identity reader.

## 4. Permission catalog and role model

Add these catalog entries only:
- `platform.organizations.members.manage` — scope `PLATFORM`.
- `developer.organization.manage` — scope `ORGANIZATION`.
- `developer.members.manage` — scope `ORGANIZATION`.
- `developer.artifacts.read` — scope `ORGANIZATION`.
- `developer.releases.read` — scope `ORGANIZATION`.

No `capability` or `resource` columns are proposed.

Platform permission assignment:
- `PLATFORM_OWNER`: add `platform.organizations.members.manage`.
- `PLATFORM_ADMIN`: add `platform.organizations.members.manage`.
- `PLATFORM_SECURITY_ADMIN`, `PLATFORM_AUDITOR`, and `PLATFORM_SUPPORT_READONLY`: do not receive it.

Organization role catalog:
- `FREELANCER_OWNER`
- `DEVELOPER_OWNER`
- `DEVELOPER_ADMIN`
- `DEVELOPER_ENGINEER`
- `DEVELOPER_PUBLISHER`
- `DEVELOPER_AUDITOR`

Role seeding by organization type:
- Both supported organization types receive the complete six-role catalog. Assign `FREELANCER_OWNER` as the initial owner role for `FREELANCER`, and `DEVELOPER_OWNER` for `DEVELOPER_COMPANY`. The five `DEVELOPER_*` roles remain available in a freelancer organization too, so the freelancer tier is not hard-coded as permanently single-person.

Initial permission matrix (least privilege, using only the four approved keys):

| Role | organization.manage | members.manage | artifacts.read | releases.read |
|---|---:|---:|---:|---:|
| FREELANCER_OWNER | yes | yes | yes | yes |
| DEVELOPER_OWNER | yes | yes | yes | yes |
| DEVELOPER_ADMIN | yes | yes | yes | yes |
| DEVELOPER_ENGINEER | no | no | yes | no |
| DEVELOPER_PUBLISHER | no | no | yes | yes |
| DEVELOPER_AUDITOR | no | no | yes | yes |

The owner role is assigned to the initial owner. No other membership or user is created in B1.

## 5. Atomic organization creation contract

Input:
- `name` (trimmed, bounded, non-empty);
- `organizationType` (`DEVELOPER_COMPANY` or `FREELANCER`);
- `initialOwnerUserId` (canonical active Zoon user ID);
- `Idempotency-Key` (bounded opaque client-generated key).

Actor identity and permissions come only from verified server context.

One transaction performs:
1. Bind verified Auth subject and canonical actor transaction-locally.
2. Verify actor is ACTIVE and has exact `platform.organizations.manage` at PLATFORM scope.
3. Verify requested initial owner exists as an ACTIVE canonical Zoon user.
4. Claim idempotency key under actor + operation; compare canonical request hash.
5. Insert organization with generated stable slug and `created_by = actor`.
6. Insert applicable default organization roles.
7. Insert active owner membership.
8. Insert primary ownership for the same owner.
9. Insert active owner-role assignment.
10. Insert one append-only audit event identifying actor, organization, operation, and minimal non-sensitive metadata.
11. Store idempotency receipt with request hash and stable result identifiers.
12. Run deferred organization-owner invariant checks at COMMIT.

All writes commit together. Audit failure or any invariant failure rolls back all organization state.

Idempotency behavior:
- Same actor + operation + key + same canonical request hash: return the original result.
- Same actor + operation + key + different hash: HTTP 409.
- On unique violation, roll back the aborted transaction, then read the receipt in a new transaction/connection.
- Never attempt to query a receipt inside an aborted PostgreSQL transaction.

## 6. Database invariants

For every `ACTIVE` organization:
- exactly one active primary ownership row;
- the owner has an ACTIVE membership in the same organization;
- the same owner has the correct active owner role assignment;
- the assigned role belongs to the same organization and has the correct owner role key.

Enforce this with a deferred constraint trigger evaluated at transaction commit, plus an application pre-commit check for clear error handling.

Prevent multiple active primary owners with the existing partial unique index. Preserve ownership and membership history; do not delete history to simulate revocation.

## 7. Audit and idempotency tables

### `governance.audit_events`

Append-only event table with:
- UUID primary key;
- actor canonical user ID;
- event key/action;
- subject type and subject ID;
- organization ID where applicable;
- occurred timestamp;
- minimal JSONB metadata with no secrets, tokens, DSNs, provider subjects, or raw request bodies.

Runtime writer gets INSERT and the minimum SELECT needed to verify its own operation; no UPDATE/DELETE/TRUNCATE. Use database privileges and an immutability trigger to reject UPDATE/DELETE. Keep audit retention and future partitioning out of B1.

### `internal.idempotency_receipts`

Fields:
- UUID primary key;
- actor canonical user ID;
- operation key;
- opaque idempotency key;
- canonical request hash;
- result organization ID / minimal result reference;
- created timestamp.

Unique key: actor + operation + idempotency key. No general-purpose response cache or arbitrary payload store.

## 8. API contracts

### POST `/api/platform/organizations`

- Require verified Zoon Auth and canonical platform principal.
- Require `platform.organizations.manage`.
- Validate input and Idempotency-Key.
- Call the dedicated server-only organization service/repository.
- Return organization ID, slug, name, type, status, and owner canonical user ID.
- Return 401 unauthenticated, 403 unauthorized, 409 idempotency conflict, 422 invalid input, and 503 authority/database unavailable. Do not leak SQL details.

### GET `/api/platform/users/directory`

- Require verified Zoon Auth and `platform.organizations.manage`.
- Return only the approved minimal projection.
- Use `Cache-Control: no-store`.
- Fixed SQL, bounded pagination, deterministic ordering.
- No email/Auth identifiers or caller-defined query scope.

## 9. Focused B1 acceptance tests

Required tests only:
- authorized platform owner can create a company and freelancer organization;
- unauthorized or unauthenticated caller cannot create;
- caller-supplied actor/role/permission fields are ignored;
- inactive/nonexistent initial owner is rejected;
- organization, roles, membership, ownership, owner assignment, audit and receipt are all present after success;
- simulated audit failure rolls back all organization writes;
- active organization missing any owner invariant fails at commit;
- same idempotency request returns original organization;
- same key with different request hash returns 409;
- concurrent same-key requests produce one organization;
- writer cannot update/delete audit events or write outside its exact grant boundary;
- a second Auth subject without platform permission cannot use the database writer path;
- directory response contains no fields outside the allowlist.

No broad penetration testing, fuzz campaign, or full-system security audit is a B1 completion requirement.

## 10. Explicit non-goals and gates

Not included:
- invitation lifecycle;
- member management UI and endpoints (B3);
- organization list/details UI (B2);
- artifacts/releases read APIs despite catalog entries;
- project roles or `PROJECT_ADMIN`;
- customer organizations and tenant setup;
- changes to `permission_catalog` structure beyond inserting approved rows;
- changing the existing `zoon_identity_reader` role;
- changing existing platform operator registry design;
- Remony data, identities, cookies, connections, or migrations.

## 11. Current execution status

- Verified live schema and migration definitions read-only.
- Verified existing `role_permissions` structure and empty initial state.
- Verified no governance audit table and no general idempotency receipt table currently exist.
- Verified an existing separate platform-operator registry read-path design; this B1 owner directory must remain a distinct capability.
- Created a dedicated B1 feature branch from the verified current branch head.
- No SQL migration has been generated, executed, or applied.
- No database grants, roles, policies, tables, functions, or rows have been changed.
- No application source code has been changed.
- No tests/build/typecheck/lint have been run.

**Next step:** review this contract against the actual schema constraints and existing server connection patterns, then prepare a migration draft and implementation plan on this feature branch. The migration remains unapplied until separately approved.
