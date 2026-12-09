# B3-01J — Platform Operator Registry Read-Path Blocker

**Date:** 2026-12-09  
**Status:** BLOCKER CONFIRMED — NO API IMPLEMENTATION UNTIL DB READ CONTRACT IS APPROVED  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Scope:** Runtime identity reader grants/RLS versus platform-wide operator registry read  
**Safety:** Source inspection only. No database connection, SQL execution, credential access, or Remony access.

## 1. Critical finding

The existing `zoon_identity_reader` role and migration `20261207142700_006_identity_runtime_reader_role.sql` are intentionally subject-bound. Their column grants and RLS policies permit the authenticated subject to resolve **their own** canonical identity and platform permissions.

They do not permit a Platform Owner or another operator to list other platform operators.

This is a correct least-privilege boundary for request authentication/authorization, but it is not a data-access contract for an administrative operator registry.

Therefore, implementing `GET /api/platform/operators` on top of the current reader credential would either:
- return only the caller's own row (misleading/incomplete), or
- require bypassing RLS / using a more privileged connection (unacceptable without a separately designed and approved boundary).

The API must not be implemented by silently broadening the current identity reader role or by switching to Supabase service_role.

## 2. Source evidence

### 2.1 Migration 006 column grants

The migration grants SELECT only on:
- `identity.auth_identities(auth_user_id, user_id)`
- `identity.users(id, status)`
- `identity.platform_role_assignments(user_id, role_id, expires_at, revoked_at)`
- `identity.platform_roles(id, role_key)`
- `identity.platform_role_permissions(role_id, permission_id, permission_scope)`
- `identity.permission_catalog(id, permission_key, scope)`

It does not grant access to:
- `identity.user_profiles`
- profile display names
- provider email metadata
- user creation timestamps
- platform assignment IDs, assigner, assigned_at, or reason

### 2.2 Migration 006 RLS predicates

The policies on `identity.auth_identities`, `identity.users`, and `identity.platform_role_assignments` constrain visible rows to the Auth subject installed by the repository's transaction-local `request.jwt.claim.sub`.

The policies on platform roles, role permissions, and permission catalog expose only rows reachable through that same subject's active platform assignments.

This is appropriate for resolving the current principal. It does not expose the platform-wide operator registry.

### 2.3 Existing repository contract

`ZoonIdentityRepository.resolvePlatformPrincipal(verifiedAuthUserId)` is intentionally subject-specific. It resolves one verified Auth subject and its active platform roles/permissions. It must remain the authorization resolver and must not be repurposed as an all-users directory query.

## 3. Required architectural decision

Separate two data paths:

1. **Request principal resolution** — existing subject-bound reader, unchanged:
   - Auth subject verified by Zoon Auth.
   - Own canonical identity and own active platform grants only.
   - Used by `requirePlatformPermission`.

2. **Platform operator registry read** — new, separately constrained capability:
   - Exact permission checked in application code: `platform.users.read`.
   - Database access is limited to a minimal operator projection.
   - The DB-side boundary independently verifies that the transaction subject currently holds `platform.users.read`; application-only permission checks are not the sole data boundary.
   - No broad service_role credential, generic SQL endpoint, arbitrary table access, or unrestricted directory access.
   - No customer organization, tenant, project, business data, or Remony data.
   - No writes.

The implementation design must compare:
- A narrowly scoped SECURITY INVOKER view/function with explicit grants and a rigorously reviewed RLS predicate; versus
- A separate narrowly scoped database role/connection with a fixed query surface and equivalent subject/permission binding.

Do not choose SECURITY DEFINER as a shortcut. If considered at all, it requires a separate security review of owner, search_path, executable grants, row filters, and audit behavior.

## 4. Minimal initial operator projection

Recommended first response fields:
- canonical user ID
- active/suspended/deactivated status
- display name only if the profile read is explicitly granted
- active platform role keys
- assignment start and expiry metadata only if explicitly included in the reviewed projection

Do not include by default:
- personal email or phone
- Auth provider subject/token
- credentials, secrets, DSNs
- organization/customer memberships
- tenant/customer records
- private profile fields
- assignment reasons or actor identity unless a specific audited administrative need is approved

The initial endpoint remains read-only and paginated. It must not expose a general identity directory.

## 5. Required migration review (design only)

Before implementation, produce a separate SQL design package that:
1. Defines the exact row projection and pagination contract.
2. Defines the database-side permission predicate bound to the verified current Auth subject.
3. Proves that a user with only `platform.users.read` can see the intended platform operator rows and no other user/customer directory records.
4. Proves that a user without that permission sees no other operators, even if they can reach the function/view directly.
5. Preserves own-subject identity resolution for all current requests.
6. Uses least-privilege grants; no service_role fallback.
7. Adds positive and negative tests for owner, admin, auditor, support, organization-only user, and unauthenticated caller.
8. Includes RLS and query-plan/performance considerations for pagination.
9. Does not execute or apply the SQL without explicit user approval.

## 6. Mother Core page gate remains a separate work item

The current `src/app/mother-core/page.tsx` directly renders the client console and lacks a server-side platform permission gate.

A safe page gate still needs a server-component authentication adapter that reuses the verified Zoon Auth session and canonical principal resolver. Do not create a second, weaker cookie parser or use a browser-only redirect. Determine the installed Next.js server headers/cookies API and existing SSR session adapter before implementation.

The page entry can use a separately selected platform entry permission, but must not imply that permission grants access to the operator registry data. Page authorization and data authorization remain distinct checks.

## 7. Updated execution sequence

1. **B3-01J-A — DB-side operator registry read contract:** design and security review only.
2. **B3-01J-B — Server-component Mother Core gate:** inspect Next.js version and SSR session adapter; then implement with tests.
3. **B3-01J-C — Read-only operators repository/API:** only after DB read boundary is approved and available.
4. **B3-01J-D — Platform Operators UI:** only after API contract and exact permission tests pass.
5. **B3-01J-E — Developer Organizations:** separate organization membership/role resolver; never infer from platform roles or legacy developer IDs.

The existing `platform.users.read` permission remains the application-level authorization requirement. No new broad permission is needed for this read-only slice.

## 8. Verification limits

- No code was changed in this blocker review.
- No tests, typecheck, lint, or build were run.
- No database, Supabase, Auth, Neon, or environment connection was made.
- No SQL was executed or applied.
- No Remony records, identities, customers, or configuration were accessed.
- No merge or deployment occurred.

## 9. Exit criteria

This blocker closes only when the database-side operator registry read capability has an approved, tested, least-privilege contract that does not weaken the existing subject-bound identity reader or use service_role as a substitute.
