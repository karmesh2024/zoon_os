# B1 — Implementation Readiness Review

**Date:** 2026-12-10  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Status:** Source-path review completed; implementation not started.

## 1. Existing reusable application boundaries

### Platform authorization

The existing API pattern is:
1. `requirePlatformPermission(request, exactPermissionKey)`;
2. reject with the returned 401/403/503 status;
3. invoke a server-only repository;
4. return a controlled response without leaking database internals.

The current platform principal is resolved only from verified Zoon Auth and canonical `identity` records. The B1 routes should use this path and must not use `getCurrentAdminId`, the legacy `admins` table, caller-supplied IDs as actor identity, or organization roles as platform authority.

### PostgreSQL pool pattern

`src/lib/auth/zoon-identity-repository.ts` provides a reusable implementation pattern:
- `pg.Pool`;
- server-only module;
- strict PostgreSQL URL and SSL-mode validation;
- small pool limits and timeouts;
- explicit transaction;
- transaction-local `request.jwt.claim.sub` from the verified Zoon Auth subject;
- rollback and client release on failure.

B1 must use a separate pool and credential, not reuse `ZOON_IDENTITY_DATABASE_URL`. Proposed environment names:
- `ZOON_ORGANIZATION_DATABASE_URL` — dedicated organization writer;
- `ZOON_ORGANIZATION_DIRECTORY_DATABASE_URL` — separate restricted directory reader.

No credentials are provisioned by this source review. Do not add secret values to source control or ask the user to paste them into chat.

### API route style

The existing `/api/platform/diagnostics/identity-database` route demonstrates the platform permission guard and controlled JSON response style. B1 should follow this style with its own repository/service and exact permission keys.

## 2. Critical separation decisions

- `zoon_identity_reader` remains current-subject-only and unchanged.
- The platform-operator registry read path in B3-01J/L is a different capability and must not be reused as the owner directory.
- The owner directory is protected by `platform.organizations.manage`, has a fixed projection, and uses a separate database role/pool.
- The organization writer is a third capability, write-limited to the B1 operation.
- No path uses `service_role`, `postgres`, or BYPASSRLS for runtime organization writes.
- The current Mother Core page/session adapter work documented in B3-01K is not silently folded into B1. B1 APIs can be built against the existing request verifier; the server-page gate and real UI integration remain B2 work.

## 3. Database design items to prove before migration generation

1. The writer role's exact table/column grants and RLS policies.
2. A fixed-purpose database predicate that binds the transaction subject to an ACTIVE canonical actor with `platform.organizations.manage` at PLATFORM scope.
3. Safe validation that `initialOwnerUserId` is an ACTIVE canonical Zoon user without granting the writer a general user-directory read.
4. The directory reader's minimal projection and database-side permission predicate.
5. The deferred owner invariant trigger for ACTIVE organizations.
6. Append-only audit behavior, including no UPDATE/DELETE/TRUNCATE privilege and an immutability trigger.
7. Idempotency unique-conflict handling across transaction rollback and a fresh receipt read.
8. Slug generation/collision behavior under concurrent organization creation.

If a SECURITY DEFINER predicate is necessary, it must be fixed-purpose, owned by a dedicated NOLOGIN role with minimum privileges, use a pinned search_path, expose no row data, and grant EXECUTE only to the intended runtime role. Do not use SECURITY DEFINER as a shortcut. Prove the RLS behavior with two distinct Auth subjects in disposable PostgreSQL before producing an apply-ready migration.

## 4. Implementation order

1. Finalize SQL object and role contracts.
2. Build a non-applied SQL draft outside `supabase/migrations` until it passes review.
3. Validate syntax and role/RLS behavior in disposable PostgreSQL.
4. Implement the dedicated writer and directory reader pools/repositories.
5. Implement POST organization and GET owner directory APIs.
6. Add focused transaction, permission, idempotency, audit rollback, and directory projection tests.
7. Record evidence and present the migration for separate approval before any live application.

## 5. Verification and limits

- Source files and migration definitions were read from the feature branch.
- The current code uses a dedicated identity pool and request-scoped verified Auth subject binding.
- The existing API guard uses canonical platform permissions and controlled 401/403/503 responses.
- No code files were modified.
- No SQL draft or migration was generated.
- No local tests, typecheck, lint, build, disposable database test, or live DDL/DML was run.
- No secret values were accessed or disclosed.
- No Remony connection or data access occurred.

**Next action:** prepare the non-applied SQL draft and test plan, keeping it outside the Supabase migration discovery directory until reviewed.
