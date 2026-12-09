# MC-01A — Local Runtime Identity Diagnostic Slice

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** IMPLEMENTED IN SOURCE — awaiting local execution evidence  
**Purpose:** Safely verify which PostgreSQL role the actual Next.js application uses through the same connection pool as the canonical identity resolver.

## 1. User-provided environment clarification

The application is hosted locally, and the user confirms that `ZOON_IDENTITY_DATABASE_URL` has been configured. This resolves the earlier uncertainty about an external hosting provider. The variable's value was not requested or inspected.

Configuration presence is user-confirmed, not independently verified by this session. The remaining proof is the actual role used by the running application process.

## 2. Implemented source changes

### 2.1 Same-pool diagnostic

Added `getZoonIdentityDatabaseRuntimeDiagnostics()` to `src/lib/auth/zoon-identity-repository.ts`.

It obtains the existing identity pool via `getIdentityPool()`—the exact pool used by `resolvePlatformPrincipal`—and returns only:

- `current_user` and `session_user`;
- PostgreSQL `application_name`;
- whether the active role can LOGIN and whether it has BYPASSRLS;
- whether the active role is a member of `zoon_identity_reader`;
- whether its direct membership has `admin_option`;
- whether it has any SELECT column access on each of the six identity resolver tables. This is a coarse presence check, not proof that access is limited to the exact migration allowlist.

It never returns the connection string, host, database name, password, Auth subject, or row data.

### 2.2 Permission-gated route

Added:

`GET /api/platform/diagnostics/identity-database`

The route first requires the exact `platform.security.manage` permission through the canonical platform authority guard. It only then runs the metadata query. Unauthorized requests do not invoke the diagnostic. Database errors return a generic 503 with only the error class name.

The endpoint is read-only and is not a public unauthenticated health endpoint.

### 2.3 Focused route tests

Added `src/app/api/platform/diagnostics/identity-database/route.test.ts` for:

- denial before diagnostic query;
- authorized non-secret diagnostic response;
- fail-closed 503 when database diagnostics fail.

These tests have been authored but **not executed** in this remote-only session.

## 3. How to use after pulling the branch locally

1. Start the local Zoon Next.js application with the already-configured environment.
2. Sign in using the independent Zoon Platform Owner account.
3. Make an authenticated GET request to `/api/platform/diagnostics/identity-database` from the same browser session.
4. Share only the JSON response's `diagnostics` object. Do not share request headers, cookies, access tokens, environment files, or connection strings.

The route is expected to return 200 only if the Owner's canonical identity and permission resolve successfully through the same database pool. A 401/403/503 is useful evidence and must not be bypassed.

## 4. Interpretation criteria

The desired runtime posture is:

- `currentUser` is a dedicated application LOGIN role, not `postgres`, `service_role`, or a browser role;
- `currentRoleCanLogin = true`;
- `currentRoleBypassRls = false`;
- `hasReaderMembership = true`;
- `readerMembershipAdminOption = false`;
- `hasAnyColumnSelectAccess` is true for the six intended identity tables. This field does not prove the exact column allowlist or exclude table-level SELECT; a separate catalog-level privilege inventory is still required.

If the observed principal is `postgres`, the runtime is not least-privilege even if the endpoint succeeds. If reader membership is absent or the intended columns are unavailable, the permission resolver should fail closed; do not repair with broad grants.

## 5. Security and acceptance limitations

- This diagnostic proves the connection role used by the identity pool for a real authenticated request. It does not by itself prove cross-subject RLS isolation.
- The current independent Auth dataset has one verified user. Do not create another Auth identity merely to satisfy a test. A separately approved non-customer test fixture or isolated test database is needed to prove two-subject isolation.
- The role catalog snapshot previously showed an unexpected `postgres` membership in the reader group with `admin_option=true`; this route reports the current runtime role's membership and option, not the unrelated postgres membership unless the runtime itself is postgres.
- Migration source/ledger/grantor reconciliation remains separate and open.
- No SQL/DDL/DML/GRANT/REVOKE, secret access, provider change, Remony/Neon access, local test/build/typecheck/lint, merge, or deployment was performed.

## 6. Task state

- Local hosting context: **CLARIFIED by user**.
- `ZOON_IDENTITY_DATABASE_URL` configured: **USER-CONFIRMED; value not inspected**.
- Same-pool runtime diagnostic source: **IMPLEMENTED**.
- Permission-gated API and focused test source: **IMPLEMENTED; tests not run**.
- Actual runtime role/effective grants: **AWAITING local execution evidence**.
- Live two-subject RLS acceptance and 006/007 grantor reconciliation: **OPEN / BLOCKING**.

**Conclusion:** this is the smallest safe next step: it reuses the exact existing identity pool, introduces no database changes, and gives a platform security operator a narrowly scoped way to prove the local application's real PostgreSQL principal.
