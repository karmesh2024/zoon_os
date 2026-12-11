# ZOON B1 — Platform User Directory Database Design V1

**Status:** DESIGN PROPOSAL / NOT APPROVED FOR DATABASE EXECUTION  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Scope:** Read-only directory projection for Mother Core  
**Database:** Independent Zoon Supabase project only  
**Execution policy:** This document is not a migration. No DDL, grants, RLS policies, role creation, data writes, or deployment are authorized by it.

## 1. Decision

Keep the existing `zoon_identity_reader` dedicated to canonical-principal resolution. Do not broaden it into a directory reader. Introduce a separate no-login capability role `zoon_org_directory_reader` and a separate LOGIN principal provisioned out-of-band. The application connection string for that principal must be server-only and distinct from `ZOON_IDENTITY_DATABASE_URL`.

The directory must have two independent authorization gates:

1. API gate: resolve the verified Zoon Auth subject to the canonical platform principal and require both exact PLATFORM permissions:
   - `platform.organizations.manage`
   - `platform.users.read`
2. Database gate: transaction-local `request.jwt.claim.sub` is set only from the verified Auth subject; RLS on the directory and authorization-evidence tables independently confirms that the same subject currently has both permissions.

A client-supplied ID, query parameter, request header, or body field must never set the database subject.

## 2. Confirmed live schema facts (SELECT-only inspection)

The following facts were read from the independent Zoon database; they are not assumptions:

- `identity.users` columns include `id uuid`, `status text`, timestamps. Its status check permits ACTIVE, SUSPENDED, DEACTIVATED, PENDING_DELETION.
- `identity.user_profiles` has `user_id uuid` as its primary key/FK to users, nullable `display_name text`, and sensitive/unneeded columns including `avatar_storage_path`, `locale`, and `time_zone`.
- `identity.auth_identities` maps `auth_user_id uuid` to canonical `user_id uuid`; `auth_user_id` is nullable and unique when present.
- `identity.platform_role_assignments` has `user_id`, `role_id`, `revoked_at`, and `expires_at`.
- `identity.platform_role_permissions` has `role_id`, `permission_id`, and `permission_scope`.
- `identity.permission_catalog` has `id`, `permission_key`, and `scope`.
- RLS is enabled (not FORCE RLS) on users, user_profiles, auth_identities, platform_role_assignments, platform_role_permissions, and permission_catalog.
- Existing SELECT policies on auth_identities, platform_role_assignments, platform_role_permissions, and permission_catalog target `zoon_identity_reader`; the users policy also targets that role and limits rows to the current Auth subject's own canonical user. No policy was returned for user_profiles.
- Existing permission catalog contains `platform.organizations.manage` and `platform.users.read`.
- The proposed directory reader role and login principal were not found in the inspected role inventory.

These observations came from SELECT-only catalog queries. No database state was changed.

## 3. Role and grant design

### Capability role

Create `zoon_org_directory_reader` as NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS. It must not own schemas/tables and must not have membership with ADMIN OPTION in any privileged role.

Provision a separate LOGIN principal out-of-band, for example `zoon_org_directory_reader_login`, with no direct broad privileges. Grant membership in the capability role without ADMIN OPTION. Keep its credential only in a server-side secret store/environment; never expose it to browser bundles or logs.

### Schema access

Grant USAGE on schema `identity` only. Do not grant CREATE.

### Directory projection privileges

Grant SELECT only on these columns:

- `identity.users(id, status)`
- `identity.user_profiles(user_id, display_name)`

Do not grant access to `avatar_storage_path`, locale/time zone, auth identity data, emails, provider subjects, tokens, or session data through the directory query.

### RLS authorization-evidence privileges

The target-table RLS predicates must be able to inspect only the minimum authorization graph for the current actor. Grant SELECT only on these columns:

- `identity.auth_identities(auth_user_id, user_id)`
- `identity.platform_role_assignments(user_id, role_id, revoked_at, expires_at)`
- `identity.platform_role_permissions(role_id, permission_id, permission_scope)`
- `identity.permission_catalog(id, permission_key, scope)`

The new role needs its own narrow SELECT policies on these support tables. Existing policies for `zoon_identity_reader` do not automatically authorize the new directory role. The support policies must expose only the current actor's authorization graph through `auth.uid()`, not all operators' or users' assignments.

Do not grant SELECT on `identity.platform_roles` unless implementation proves it is required; the permission check can be based on role assignment and role-permission edges without returning role names.

No INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, ownership, role-admin, or RLS-bypass capability is required.

## 4. RLS policy behavior

The exact policy SQL must be authored and tested against PostgreSQL 17 before any remote change. Required logical behavior:

- On `identity.auth_identities`: the directory role can see only the mapping row whose `auth_user_id = auth.uid()`.
- On `identity.platform_role_assignments`: only active, unrevoked, unexpired assignments belonging to the canonical user mapped from `auth.uid()`.
- On `identity.platform_role_permissions`: only permission edges attached to those current actor assignments, with PLATFORM scope.
- On `identity.permission_catalog`: only catalog rows reachable from the actor's current PLATFORM role permissions.
- On `identity.users`: preserve the existing self-read policy and add a separate policy for the directory role that permits ACTIVE directory rows only when the current actor's authorization graph contains BOTH required permission keys in PLATFORM scope.
- On `identity.user_profiles`: add a SELECT policy for the directory role that uses the same two-permission predicate. A profile row may be absent; the LEFT JOIN must return `display_name: null`.

The two-permission predicate must count distinct exact permission keys and must not accept organization/project/tenant scopes. Revoked or expired role assignments must not authorize access.

### Recursion review

The support-table policy dependency graph must be tested explicitly. The intended direction is:

`auth_identities -> platform_role_assignments -> platform_role_permissions -> permission_catalog`

The target policies on `users` and `user_profiles` may inspect this graph, but support policies must not query `users` or the target tables. This avoids a cycle back into the directory target policies. If PostgreSQL reports infinite recursion or the graph cannot be proven acyclic, stop and document the exact cycle; do not switch to broad SECURITY DEFINER as a workaround.

RLS policies are permissive by default and combine with OR. Before deployment, inspect all existing policies and verify that no pre-existing policy accidentally grants the directory role a broader path.

## 5. Query contract

Use a single parameterized SELECT inside a transaction:

- set `request.jwt.claim.sub` with transaction-local `set_config(..., true)` using only the verified Zoon Auth subject;
- query ACTIVE canonical users only;
- LEFT JOIN `user_profiles` by `user_profiles.user_id = users.id`;
- return only `users.id AS user_id`, `users.status`, `user_profiles.display_name`;
- keyset paginate by UUID with `id > cursor`, `ORDER BY id ASC`, and a hard maximum page size of 50 (fetch 51 internally to detect next page);
- validate cursor as a UUID; do not accept arbitrary SQL/order/filter expressions;
- do not return email, Auth UUID, provider subject, avatar path, locale, time zone, or authorization graph data.

The API's existing canonical principal check remains authoritative for request authorization; the database RLS check is a second independent guard, not a replacement.

## 6. Required disposable PostgreSQL tests before any remote approval

Run on PostgreSQL 17 in a disposable environment with roles, grants, RLS, and representative fixtures:

1. Authorized actor with both exact PLATFORM permissions can list ACTIVE users.
2. Actor with only `platform.organizations.manage` is denied.
3. Actor with only `platform.users.read` is denied.
4. Same permission keys in non-PLATFORM scopes do not authorize.
5. Revoked or expired platform role assignments do not authorize.
6. Unauthenticated/empty/invalid subject returns no directory rows.
7. A forged client user ID/header has no effect; only verified subject transaction claim is used.
8. User profile absent returns null display name.
9. Profile storage path and all non-allowlisted columns cannot be selected by the directory role.
10. Directory role cannot INSERT, UPDATE, DELETE, TRUNCATE, create objects, assume privileged roles, or bypass RLS.
11. Existing self-read behavior for `zoon_identity_reader` is unchanged.
12. RLS policy evaluation has no infinite recursion.
13. Cursor pagination is stable, bounded, and does not duplicate/skip rows across pages under the chosen consistency model.
14. Concurrent role revocation is handled safely; the query must evaluate current committed authorization state in the same statement/transaction.
15. Database unavailable or RLS denied produces a controlled 503 with safe logging only.

No implementation is considered complete until tests run and the exact role/policy/grant inventory is captured as evidence.

## 7. API and UI integration status

**Source implementation completed (2026-12-11); database activation remains blocked.**

- Added a server-only directory repository using a dedicated `ZOON_ORG_DIRECTORY_DATABASE_URL` pool. It is separate from `ZOON_IDENTITY_DATABASE_URL` and never falls back to `service_role`.
- The repository requires TLS, uses a distinct read-only transaction, propagates only the verified Auth subject into transaction-local RLS context, and performs the bounded parameterized keyset query.
- The route calls the repository only after both exact PLATFORM permissions pass. It validates the cursor, allowlists the response projection, and returns a safe 503 for missing configuration or denied database access.
- Added Mother Core UI at `/mother-core/users` with loading, empty, error, unavailable, retry and keyset-pagination states. There is no demo/localStorage fallback.
- Route tests cover permission short-circuit, invalid cursor, response projection, and safe 503 behavior.
- **Still required before runtime availability:** provision the dedicated LOGIN principal out-of-band, apply the exact reviewed column grants and RLS policies to a disposable PostgreSQL 17 clone, run the full policy/privilege test matrix, and obtain separate explicit approval for any remote Supabase operation.
- The owner UUID entry in the organization form is not yet replaced by a directory-backed selector because the endpoint intentionally remains unavailable until the database gate is closed.

## 8. Explicit non-authorization

This design does not authorize:

- creating roles or login principals;
- changing remote grants or RLS policies;
- creating migrations or applying SQL;
- inserting/updating users or profiles;
- enabling directory access on the live database;
- using `service_role`, `postgres`, or a SECURITY DEFINER bypass.

Every remote operation requires separate, explicit approval before execution.

## 9. Disposable PostgreSQL 17 harness

A CI-only integration fixture now exists at `tests/database/b1-platform-user-directory-rls.postgres17.sql`. The B1 GitHub Actions workflow provisions an ephemeral PostgreSQL 17 service, applies this fixture to that disposable database, and then runs the API/parser tests, lint, and identity-boundary typecheck.

The fixture creates synthetic schemas, roles, authorization rows, and RLS policies; it exercises:
- both exact PLATFORM permissions required;
- either permission missing;
- same permission keys in ORGANIZATION scope;
- revoked and expired assignments;
- empty subject;
- ACTIVE-only user visibility;
- missing profile with nullable display name;
- forbidden profile-column access;
- no directory write privileges and no RLS bypass;
- policy recursion by executing the actual protected joins under the restricted login role.

The fixture is intentionally synthetic and is not a byte-for-byte copy of the live schema. It is an integration proof of the policy dependency model and role boundary, not evidence that the live Supabase database has been changed or is ready. The first successful CI run must be inspected before this design gate can be considered passed. A separate comparison against the exact live DDL/policy inventory remains required.


## 10. Verified Auth subject propagation prerequisite

A source review found that the original platform-permission helper returned the canonical platform principal but discarded the verified Supabase Auth subject after resolving it. The directory RLS transaction requires that verified subject for `request.jwt.claim.sub` / `auth.uid()`; the canonical `identity.users.id` is a different identifier and must not be substituted.

**Source correction committed:** `resolveCurrentPlatformPrincipal` now returns a server-only wrapper containing the canonical principal and the verified Auth subject. `requirePlatformPermissions` carries that subject only in its internal success result. The subject must be used solely to establish transaction-local RLS context and must never be serialized, logged, displayed, or accepted from request input.

Focused tests were updated to assert that the subject originates from the Zoon Auth verifier and survives the permission boundary. This closes the context-propagation gap in source; it does not activate a directory DB query or prove live RLS behavior.


## 11. Profile owner status enforcement in the RLS fixture

The disposable PostgreSQL 17 fixture now applies two independent predicates to user_profiles: (1) the requesting actor must hold both exact PLATFORM permissions through a current, non-revoked, non-expired platform assignment; and (2) the profile owner must have an ACTIVE row visible through the users table policy. The dependency is intentionally one-way from user_profiles to users; the users policy does not query profiles, avoiding a policy cycle. A direct profile query for a SUSPENDED user must return zero rows, not merely a NULL display_name. This behavior was added after CI run #17 exposed that the original fixture only protected the actor and not the profile owner's status. The correction is committed as ce95e8c99917c2880c789491b9fd0963bdebf1fa; the follow-up CI run is pending verification.


## 12. CI evidence and follow-up hardening

GitHub Actions run #18 completed successfully for commit ce95e8c99917c2880c789491b9fd0963bdebf1fa. It passed the disposable PostgreSQL 17 RLS fixture, focused organization-input and permission tests, B1 UI lint, and identity-boundary TypeScript validation. This is the first complete CI proof for the active-profile-owner policy correction.

A subsequent test-only commit 20075bf2aadedb685a2bd89bf64d6eec49386c87 adds explicit assertions that direct profile queries return zero rows when either actor permission is missing, permission scope is not PLATFORM, the assignment is revoked/expired, or the Auth subject is empty. Its own workflow run is queued and must pass before the latest fixture can be called green. Neither run modifies the live Supabase project; all PostgreSQL execution occurs in the ephemeral CI service.


## 13. Read-only comparison against the live Zoon schema (2026-12-11)

The independent Zoon Supabase project was inspected using metadata and SELECT-only catalog queries. No DDL, DML, grants, policies, migrations, or deployment were executed.

### Confirmed target and support-table shape

- identity.users exists with id UUID and status constrained to ACTIVE, SUSPENDED, DEACTIVATED, PENDING_DELETION; RLS is enabled.
- identity.user_profiles exists with user_id, display_name, avatar_storage_path, locale, time_zone and timestamps; RLS is enabled; no SELECT policy was returned for this table.
- identity.auth_identities exists with user_id UUID and nullable unique auth_user_id UUID; RLS is enabled.
- identity.platform_role_assignments exists with user_id, role_id, assigned_by, assigned_at, expires_at, revoked_at, reason; RLS is enabled.
- identity.platform_role_permissions exists with role_id, permission_id, permission_scope constrained to PLATFORM; RLS is enabled.
- identity.permission_catalog exists with permission_key and scope; RLS is enabled.
- Existing SELECT policies for the support graph target only zoon_identity_reader. No directory-specific capability/login roles exist. The current reader remains NOLOGIN and NOBYPASSRLS; service_role is BYPASSRLS and is not an acceptable directory principal.
- Exact permission catalog query confirms platform.organizations.manage (PLATFORM) and platform.users.read (PLATFORM) exist. The proposed developer.* permissions and platform.organizations.members.manage were not returned and remain absent from this catalog query.
- The organization foundation tables already exist and are empty: organizations, organization_roles, organization_memberships, organization_ownerships, role_permissions, membership_role_assignments. organizations currently permits FREELANCER, DEVELOPER_COMPANY, CUSTOMER, PLATFORM at the database CHECK level; the B1 API parser intentionally permits only FREELANCER and DEVELOPER_COMPANY for this workflow.
- governance.audit_events and internal.idempotency_receipts were not present in the inspected table inventory. internal.platform_owner_bootstrap_events exists; do not repeat owner bootstrap.

### Consequences for the implementation plan

1. Do not broaden zoon_identity_reader. A separate directory role and LOGIN principal remain necessary.
2. The fixture's support graph is directionally compatible with the observed live columns, but exact grants, role membership, and policy expressions must be implemented in a proposed change set and tested against a disposable clone/fixture before any remote approval request.
3. user_profiles needs a dedicated RLS policy requiring both actor authorization and ACTIVE profile owner; the live table currently has no returned policy.
4. Directory API remains fail-closed (503) until role provisioning, column grants, support policies, target policies, and a dedicated runtime connection are approved and deployed as a single reviewed operation set.
5. Organization creation remains blocked separately by missing append-only audit and idempotency persistence. Do not substitute service_role or write around these prerequisites.

This section records read-only schema evidence only. It is not authorization to change the remote database.


## 14. Latest CI result for profile isolation negative cases

GitHub Actions run #19 completed successfully for commit 20075bf2aadedb685a2bd89bf64d6eec49386c87: https://github.com/karmesh2024/zoon_os/actions/runs/48678389242. The complete job passed the disposable PostgreSQL 17 RLS fixture, focused organization-input/permission tests, B1 UI lint, and identity-boundary TypeScript check. The fixture now confirms direct profile-table access is denied when either required permission is missing, when permission scope is not PLATFORM, when the platform assignment is revoked or expired, when the Auth subject is empty, and when the profile owner is suspended.

This closes the synthetic RLS fixture CI gate only. It does not provision live database roles or policies, implement the runtime directory repository, or activate the 503 route. Live Supabase remains unchanged.