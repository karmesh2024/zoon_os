# B1 — Live Schema and RLS Constraint Review

**Date:** 2026-12-10  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Review mode:** Read-only inspection of the independent `zoon-os` Supabase project and source migrations.  
**Status:** Findings recorded; no SQL draft applied and no database writes performed.

## 1. Verified live schema facts

The following organization tables exist and are empty:
- `identity.organizations`
- `identity.organization_ownerships`
- `identity.organization_memberships`
- `identity.organization_roles`
- `identity.role_permissions`
- `identity.membership_role_assignments`

Current counts:
- `identity.users`: 1
- `identity.auth_identities`: 1
- `identity.user_profiles`: 0
- each organization/role/ownership/membership/role-permission table above: 0

The one canonical user currently has no `user_profiles` row. Therefore the owner-directory API must tolerate a null display name; it must not fabricate one.

## 2. Existing constraints that B1 must preserve

### Organizations
- `organization_type` allows FREELANCER, DEVELOPER_COMPANY, CUSTOMER, PLATFORM.
- `status` allows ACTIVE, SUSPENDED, CLOSED.
- `slug` is globally unique.
- `created_by` references `identity.users(id)`.

### Ownership
- `uq_active_primary_owner` permits at most one current primary owner per organization.
- Ownership history is retained through `ended_at`; do not delete history.

### Membership
- Current membership uniqueness is partial over INVITED/ACTIVE/SUSPENDED rows with `ended_at IS NULL`.
- Membership status check allows INVITED, ACTIVE, SUSPENDED, LEFT, REVOKED.
- `joined_at` and `ended_at` have a chronological check.

### Roles and assignments
- Organization role key is unique per organization.
- Composite unique `(id, organization_id)` constraints support same-organization foreign keys.
- Membership-role assignments reference both membership and role within the same organization.
- Active role assignment uniqueness is partial on `(membership_id, role_id)` where `revoked_at IS NULL`.

### Permission catalog
- Permission key is globally unique.
- Scope is constrained to PLATFORM, ORGANIZATION, PROJECT, TENANT.
- `role_permissions` enforces same-organization role ownership and exact permission scope using composite foreign keys.

No additional uniqueness or owner-invariant trigger currently exists beyond the listed indexes and constraints.

## 3. Existing RLS facts

RLS is enabled on the identity tables inspected. It is not FORCE RLS.

Existing identity policies are only on:
- `auth_identities`
- `users`
- `platform_role_assignments`
- `platform_roles`
- `platform_role_permissions`
- `permission_catalog`

The current reader policies target `zoon_identity_reader`. The organization tables, `user_profiles`, and `role_permissions` currently have no policies. No non-internal triggers were found in identity/internal/governance.

Implications:
- The current `zoon_identity_reader` must remain unchanged.
- New writer and directory-reader policies must target their exact database roles.
- The owner directory needs an explicit narrow SELECT path to `identity.user_profiles.display_name`; the current reader does not have it.
- Do not grant broad table-level access when column-level grants suffice.

## 4. Platform permission facts

Current platform role assignments in the permission catalog show:
- PLATFORM_OWNER: `platform.organizations.manage` and `platform.users.read`.
- PLATFORM_ADMIN: the same two permissions.
- PLATFORM_SECURITY_ADMIN, PLATFORM_AUDITOR, PLATFORM_SUPPORT_READONLY: `platform.users.read`, but not `platform.organizations.manage`.

Therefore the owner-directory endpoint must require both:
- `platform.organizations.manage`
- `platform.users.read`

This intentionally restricts directory access to platform owner/admin while preserving the existing read permission semantics. The planned `platform.organizations.members.manage` permission is not yet present and remains a B1 catalog/role-permission addition for the later member-management scope; do not conflate it with create-organization authority.

## 5. Required B1 database objects

Add only the following objects/rows after the design is approved:

1. Five permission catalog entries:
   - `platform.organizations.members.manage` / PLATFORM
   - `developer.organization.manage` / ORGANIZATION
   - `developer.members.manage` / ORGANIZATION
   - `developer.artifacts.read` / ORGANIZATION
   - `developer.releases.read` / ORGANIZATION
2. Grant `platform.organizations.members.manage` to PLATFORM_OWNER and PLATFORM_ADMIN only.
3. Seed the six organization role keys in each new organization:
   - FREELANCER_OWNER
   - DEVELOPER_OWNER
   - DEVELOPER_ADMIN
   - DEVELOPER_ENGINEER
   - DEVELOPER_PUBLISHER
   - DEVELOPER_AUDITOR
4. Seed the four approved organization permission mappings for those roles.
5. Add append-only `governance.audit_events`.
6. Add actor/operation/key unique `internal.idempotency_receipts`.
7. Add a deferred ACTIVE-organization owner invariant.
8. Add exact database roles, grants, and policies for the organization writer and owner-directory reader.

The complete six-role catalog is seeded for both supported organization types. The initial owner receives FREELANCER_OWNER or DEVELOPER_OWNER according to organization type. This keeps the freelancer tier extensible rather than hard-coding it as permanently single-person.

## 6. RLS design direction — no broad bypass

Preferred initial design is SECURITY INVOKER / ordinary RLS, not SECURITY DEFINER:
- Separate NOLOGIN group roles for organization writer and directory reader.
- Separate LOGIN principals provisioned out-of-band; no password or credential embedded in migrations or repository.
- Writer and directory-reader roles receive only the exact column/table privileges needed.
- Bind `request.jwt.claim.sub` transaction-locally from the Auth subject already verified by Zoon Auth.
- Add a fixed-purpose, SECURITY INVOKER permission predicate (or equivalent non-recursive policy expressions) to check canonical actor status and exact platform permission keys.
- Keep policy dependencies directed to avoid RLS recursion: Auth subject mapping → current actor's platform assignments → platform role permissions → permission catalog → protected rows.
- Writer can inspect active canonical user IDs/status only after passing `platform.organizations.manage`; it cannot read profile data.
- Directory reader can read only `users.id`, `users.status`, and `user_profiles.display_name`, and only when both required platform permissions are present.
- Audit writer receives INSERT only; no UPDATE, DELETE, or TRUNCATE. Add an immutability trigger as defense in depth.
- Idempotency writer receives only the insert/read capability needed for the current actor's own operation receipts.
- Do not grant either runtime role membership in `service_role`, `postgres`, or any BYPASSRLS role.

A SECURITY DEFINER helper is not the default solution. If a concrete RLS dependency cycle is demonstrated in disposable PostgreSQL, stop and document the exact cycle before proposing any tightly scoped definer-owned helper. Do not solve recursion by making a broad privileged function.

## 7. Important implementation details

- Directory query joins `identity.users` to `identity.user_profiles` and returns only `user_id`, `status`, `display_name`; display_name may be null.
- The API must use both platform permission checks; the database RLS predicate must repeat them.
- The selected initial owner must be ACTIVE. Decide and test whether B1 also requires a non-null `auth_identities.auth_user_id` so every selectable owner can sign in. Do not silently equate any arbitrary canonical row with an eligible login principal.
- Slug uniqueness must be safe under concurrency; use a collision-resistant suffix and still handle the unique constraint.
- The deferred owner invariant must verify one active primary ownership, matching active membership, and matching active owner-role assignment at COMMIT.
- Idempotency unique conflict handling must rollback before reading the existing receipt in a fresh transaction.

## 8. Focused acceptance tests required before live application

Use a disposable PostgreSQL environment with two distinct Auth subjects:
1. PLATFORM_OWNER and PLATFORM_ADMIN pass both directory permission checks.
2. Other platform roles with users.read only cannot read the owner directory.
3. A second Auth subject without organizations.manage cannot create organizations through the writer path.
4. A caller cannot nominate another actor by setting request data or changing SQL parameters; actor identity comes from the transaction-local verified subject.
5. Writer cannot read profile fields or unrelated identity records.
6. Directory reader cannot read email, provider subject, Auth UUID, locale, time zone, or avatar path.
7. Writer cannot update/delete/truncate audit events.
8. RLS prevents unauthorized inserts even when the API guard is bypassed in the test.
9. ACTIVE organization missing ownership, active membership, or owner assignment fails at commit.
10. Audit failure rolls back the organization and all dependent rows.
11. Idempotency concurrent requests create exactly one organization; mismatched hash returns conflict.

## 9. Current execution status

- Live schema/constraints/indexes/RLS/policy/trigger inventory read-only inspection completed.
- Source migration definitions and current authorization repository reviewed.
- Design document updated to require both directory permissions and seed all six organization roles for both supported organization types.
- No SQL file has been generated.
- No SQL was executed that changes schema or data.
- No grants, policies, roles, tables, functions, or triggers were changed.
- No source code, tests, build, or deployment was changed.
- No Remony access occurred.

**Next step:** translate this reviewed object plan into a non-applied SQL draft, then validate it in a disposable PostgreSQL instance before placing any executable migration under `supabase/migrations`.
