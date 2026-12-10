# ZOON B1 — Platform User Directory Contract V1

**Status:** DOCUMENTED / implementation blocked on database authorization prerequisites  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Scope:** Read-only platform user directory for Mother Core  
**Database policy:** No remote schema, grant, policy, data, migration, or deployment changes are authorized by this document.

## 1. Purpose

Provide an authenticated, server-side directory for platform operators who are authorized to manage organizations and read platform users. The directory is a read-only projection of canonical Zoon identity records. It is not an authentication provider, profile editor, membership API, or organization-creation API.

## 2. Endpoint contract

- Method: `GET`
- Path: `/api/platform/users/directory`
- Required exact PLATFORM permissions (all required):
  - `platform.organizations.manage`
  - `platform.users.read`
- Authorization source: verified Zoon Auth subject resolved to the canonical `identity.users.id` and active platform role permissions.
- Client-supplied user IDs, role names, permissions, organization IDs, and headers are never authority.
- Response projection is allowlisted to:
  - `user_id`: canonical `identity.users.id`
  - `status`: canonical `identity.users.status`
  - `display_name`: nullable `identity.user_profiles.display_name`
- Never return Auth UUIDs, provider subjects, email addresses, phone numbers, session/token data, profile storage paths, or internal authorization records.
- A missing profile row is valid; return `display_name: null`. Do not synthesize a profile or a display name.
- The endpoint is read-only. It must not create, update, invite, activate, suspend, or otherwise mutate identity records.

## 3. Authorization and database boundary

The existing `zoon-identity-repository` remains a read-only canonical-principal resolver. It must not be expanded into a general directory reader or writer.

The directory query must use a separate, server-only, least-privilege database principal and connection configuration, provisioned out-of-band. It must not use `service_role`, `postgres`, the existing `zoon_identity_reader` credential, or a caller-provided connection string.

The directory principal must be read-only and narrowly constrained to the required columns in `identity.users` and `identity.user_profiles`. It must not receive INSERT, UPDATE, DELETE, TRUNCATE, schema ownership, role membership with admin option, or RLS bypass.

Every request must:
1. Verify the Zoon Auth token using the existing Zoon-only verifier.
2. Require both exact PLATFORM permissions from the same canonical principal.
3. Obtain the verified Auth subject from the verifier, never from request input.
4. Execute the read in a transaction and set the verified subject transaction-locally for RLS evaluation.
5. Return only the allowlisted projection.

The current schema has RLS enabled on both tables, but the reviewed policy inventory did not establish a directory-specific read policy for the proposed separate principal. Therefore the route must remain unavailable until the dedicated principal's grants and RLS behavior are independently reviewed and tested. Do not work around missing policies with broad grants, `service_role`, or an unreviewed `SECURITY DEFINER` function.

## 4. Failure behavior

- Missing/invalid Zoon authentication: `401`.
- Authenticated user without either required permission: `403`.
- Authenticated user without canonical identity mapping: `403`.
- Directory database not configured, unavailable, or denied by grants/RLS: fail closed with `503`; log only safe error metadata.
- Never fall back to a legacy Supabase client, legacy `admins` table, localStorage, or mock/demo directory data.

## 5. Query and response constraints

- Use a LEFT JOIN from `identity.users` to `identity.user_profiles` on `user_profiles.user_id = users.id`.
- Return only active canonical users in the initial directory view unless a separately authorized lifecycle filter is explicitly designed.
- Bound each page to at most 50 rows.
- Use stable keyset pagination by canonical user UUID; do not expose offset-based unbounded scans.
- Sort by canonical user UUID.
- Treat `display_name` as nullable and untrusted display text; escape it at the UI boundary.
- Do not add email or Auth-provider fields to improve search convenience.

## 6. Acceptance criteria

The directory is not complete until all of the following are evidenced:

1. Separate directory database role and LOGIN principal provisioned out-of-band with no RLS bypass.
2. Exact column privileges and narrow RLS policies reviewed; no broad policy or unreviewed privileged function.
3. Positive test: authorized platform operator reads the allowlisted projection.
4. Negative tests: unauthenticated request, missing either permission, forged identity headers, cross-user/cross-scope attempts, database unavailable, and denied RLS.
5. Missing profile row returns null display name without creating data.
6. Response tests prove that Auth UUID, email, provider subject, tokens, and profile storage paths are absent.
7. API/UI integration displays explicit loading, empty, error, and unavailable states; no demo fallback.
8. Local tests and typecheck pass; exact evidence is recorded before marking the task complete.

## 7. Current implementation status and next dependency

- Combined exact-permission authorization helper is implemented in `src/lib/auth/require-platform-permission.ts`.
- Its test suite includes all-of permission success, missing-permission denial, and empty-list rejection.
- Existing canonical identity repository remains read-only and unchanged.
- `GET /api/platform/users/directory` is implemented as an authorization-first, fail-closed API boundary. It requires both exact PLATFORM permissions and returns `503 PLATFORM_USER_DIRECTORY_UNAVAILABLE` after successful authorization because no directory query is configured.
- Route tests cover missing either permission, passing both permissions to the guard, and the unavailable response. GitHub Actions run `48674861908` passed these route tests, the organization route tests, parser/permission tests, ESLint, and the identity-boundary TypeScript check.
- Read-only inspection of the live Zoon project confirmed the two required platform permission keys exist. It did not find `zoon_org_directory_reader` or a dedicated LOGIN principal. No directory database repository is enabled.
- Blocking dependency: design and separately approve the dedicated read-only directory principal, exact column grants and RLS policy path. The live database was queried with SELECT statements only; no schema, grant, policy, data, migration, or deployment changes were made.

## 8. Non-goals

This contract does not authorize organization creation, membership/ownership/role writes, audit schema creation, idempotency storage, database migrations, grants, policies, deployments, or changes to the legacy Remony project.

## 9. Database design follow-up

The detailed least-privilege database design is recorded in [ZOON B1 Platform User Directory Database Design V1](./ZOON_B1_PLATFORM_USER_DIRECTORY_DATABASE_DESIGN_V1.md).

The design separates the directory reader from `zoon_identity_reader`, uses API authorization plus an independent RLS permission predicate, limits table access to the allowlisted projection and minimum actor-authorization columns, and requires disposable PostgreSQL 17 tests for policy recursion, privilege boundaries, permission scope, pagination, and revocation behavior.

**Status remains blocked / not approved for execution.** The design is documentation only. No database roles, LOGIN principals, grants, policies, migrations, or remote data were changed. Each remote operation still requires explicit user approval.
