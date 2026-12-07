# ZOON DB-03 — Identity Foundation Implementation Progress

**Status:** Database identity foundation and first Platform Owner bootstrap completed; application runtime authorization remains open  
**Date:** 2026-12-07  
**Project:** `zoon-os` — `jhnubdncxzvgiuoteawd`  
**Repository branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Repository source baseline before this documentation update:** `25e965e6d8be2f48fedc3b63d82d867018c082bb`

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

## DB-03A — Runtime identity data-access boundary decision

### Verified constraint

The application currently uses `getSupabaseAdmin()`, which returns a Supabase JS/PostgREST client. The canonical `identity` and `internal` schemas were deliberately not exposed through the Data API and have no grants for `anon` or `authenticated`. Therefore ordinary calls such as `getSupabaseAdmin().from("users")` cannot be used to read `identity.users` through the default public PostgREST schema.

The repository also contains a generic PostgreSQL adapter and a `pg` dependency, but that adapter is intended for customer database connectors and exposes generic read/write methods. It must not be reused as the canonical identity repository.

### Decision

Use a dedicated server-only PostgreSQL identity repository backed by a narrowly configured connection pool, using the existing `pg` dependency. It will:

1. Require a dedicated ZOON database connection configuration supplied only as a server-side secret; never use a `NEXT_PUBLIC_` variable.
2. Use parameterized, fixed SQL statements only; no user-supplied SQL, table names, schema names, or query fragments.
3. Read only the required identity/role/permission records, and return a minimal canonical principal.
4. Resolve the Auth subject only after `getCurrentUserId(request)` has verified the token against the ZOON Auth project.
5. Check `identity.users.status = 'ACTIVE'`, the exact `auth_identities.auth_user_id` mapping, active role assignments (`revoked_at IS NULL`, `expires_at IS NULL OR expires_at > now()`), and permission catalog rows.
6. Fail closed if the connection is missing, the mapping is absent/ambiguous/inactive, or the repository query fails.
7. Keep legacy `getCurrentAdminId` unchanged until each route has been deliberately migrated and tested.

### Why not add a public RPC or expose identity tables?

- Do not expose the `identity` schema merely to make PostgREST queries succeed.
- Do not create a `SECURITY DEFINER` function in exposed `public` as a shortcut. Such a function is a privileged API surface and would require a separately reviewed security contract.
- Do not add broad RLS policies or table grants to `anon`/ `authenticated`.
- Do not make the browser or desktop client connect directly to PostgreSQL.
- Do not use the generic customer `PostgresAdapter` as an identity authority.

### Implementation prerequisite

Before wiring the runtime repository, verify the exact server-side database connection variable and secret provisioning for the independent ZOON project. The existing code references `ZOON_SUPABASE_DATABASE_URL` for database administration, but the repository review does not prove that this secret is configured in the deployed application environment. Do not print, request, or commit its value. If the secret is absent, the resolver must return a controlled unavailable result until an approved secret is configured.

## Next implementation slice: DB-03A — Canonical principal and platform permission resolver

Implement in a server-only module, keeping authentication and authorization separate:

1. Verify the request using the existing ZOON-only Auth verifier.
2. Resolve `auth_identities.auth_user_id` to exactly one active `identity.users` row through the dedicated private PostgreSQL repository.
3. Resolve active platform role assignments by canonical `identity.users.id`, checking revocation and expiry.
4. Resolve permissions through `platform_role_permissions` and `permission_catalog`; never trust client-provided role or permission claims.
5. Add a server-only `requirePlatformPermission` boundary for platform-specific routes.
6. Preserve the legacy `getCurrentAdminId` behavior during migration; do not silently reinterpret every legacy admin route as a platform route.
7. Inventory and migrate routes deliberately. In particular, database-connection administration and existing developer workspace routes must retain their intended scopes.
8. Add tests for no token, invalid token, no canonical mapping, inactive identity, expired/revoked assignment, missing permission, cross-project/organization selectors, and fail-closed repository errors.

## Subsequent identity work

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

## DB-03A.1 — Live PostgreSQL privilege audit and least-privilege correction

**Audit date:** 2026-12-07  
**Target:** Independent ZOON project `jhnubdncxzvgiuoteawd`  
**Repository baseline inspected:** `d95a11d64c46a1230685bca8d58f84f5ab1cb81e`  
**Database changes in this audit:** None (read-only catalog queries only).

### Live facts confirmed

The live PostgreSQL catalog confirms:

- `identity` schema USAGE: `anon=false`, `authenticated=false`, `service_role=true`.
- All 19 identity tables have RLS enabled.
- `service_role` has SELECT, INSERT, UPDATE, and DELETE privileges on all 19 identity tables.
- The PostgreSQL `service_role` has `BYPASSRLS=true`; it is not a least-privilege identity reader.
- The standard `anon` and `authenticated` roles have no schema USAGE on `identity`.
- The project is PostgreSQL 17; direct PostgreSQL access is available as a server-side architecture, but a privileged default database connection must not be used as the application identity credential.

This confirms that the previous generic recommendation to use a private `pg` pool needs a stronger database-side permission boundary before code integration.

### Revised decision — dedicated non-login reader group plus dedicated login principal

Prepare a controlled database permission package with these properties:

1. Create a group role `zoon_identity_reader` with `NOLOGIN`, `NOBYPASSRLS`, and no ownership or elevated role memberships.
2. Grant only schema USAGE on `identity`.
3. Grant column-level SELECT only on the minimum required fields:
   - `identity.auth_identities(auth_user_id, user_id)`
   - `identity.users(id, status)`
   - `identity.platform_role_assignments(user_id, role_id, expires_at, revoked_at)`
   - `identity.platform_roles(id, role_key)`
   - `identity.platform_role_permissions(role_id, permission_id, permission_scope)`
   - `identity.permission_catalog(id, permission_key, scope, status)`
4. Add SELECT-only RLS policies on exactly those six tables, targeted only to `zoon_identity_reader`. The policy does not grant access to `anon`, `authenticated`, or `service_role`; SQL column grants remain the independent column boundary.
5. Create a separate login principal out-of-band, with `LOGIN`, `INHERIT`, and `NOBYPASSRLS`, and grant it membership in `zoon_identity_reader` only. Its password must be generated and stored directly in the deployment secret manager; it must never appear in Git, chat, SQL results, or logs.
6. The application receives only that dedicated connection string through a server-only environment variable such as `ZOON_IDENTITY_DATABASE_URL`. It must not use `ZOON_SUPABASE_DATABASE_URL`, `DATABASE_URL`, a generic Supabase client, or a customer connector adapter.
7. The repository uses a fixed parameterized query keyed by the already verified ZOON Auth subject. It returns only the canonical user ID, active platform role keys, and exact permission keys/scopes. It never accepts caller-supplied role claims or SQL fragments.

The targeted RLS policy is an additional control for this private database role, not a client access policy. It must be validated by connecting as the dedicated login principal and proving that SELECT succeeds only for the six intended tables/columns while INSERT, UPDATE, DELETE, access to other identity tables, and role escalation fail.

### Why the login principal is not created by the application migration

A migration must not contain a reusable database password. The migration can create the non-login permission group and grants; the actual login principal and password are provisioned separately through the trusted database administration channel and the deployment secret manager. No secret value is to be returned to this chat or committed.

### Implementation gate

The permission package is **designed, not applied**. Before applying it:

- Verify the exact SQL against the live table definitions and current RLS policies.
- Ensure no conflicting policy or role already exists.
- Apply it only to project `jhnubdncxzvgiuoteawd`.
- Verify effective privileges and RLS behavior while connected as the dedicated login principal.
- Run the Supabase security issues/advisors after the change.
- Only then implement the server-only `ZoonIdentityRepository` and its injected-executor unit tests.

### Current DB-03A status

| Item | Status |
|---|---|
| ZOON Auth token verification | Existing implementation preserved |
| Canonical identity and first Platform Owner records | Applied and verified |
| Live privilege/RLS audit | Completed read-only |
| Least-privilege database reader design | Defined |
| Reader role migration | Not created or applied |
| Dedicated login credential | Not provisioned |
| `ZoonIdentityRepository` | Not implemented |
| Runtime platform permission guard | Not implemented |
| Application tests / typecheck / build | Not run in this slice |

**Security decision:** Do not use `service_role` or the default `postgres` database credential as the runtime identity reader. Do not expose the `identity` schema to the Data API. Do not run the one-time first-owner bootstrap again.


## DB-03A.2 — Application test and implementation-path audit

**Audit date:** 2026-12-07  
**Inspected branch HEAD:** `fd42771af8ff58eb237da5ef6332291adaf5465e`  
**Scope:** Read-only repository inspection; no source, test, or database changes.

### Corrected test-tooling finding

The branch has no `.github/workflows/` directory, so there is no repository GitHub Actions workflow currently available to run this slice automatically. However, the repository **does have a Jest test suite**:

- `jest.config.js` configures `ts-jest`, Node test environment, and `**/*.test.ts`.
- `src/lib/auth/get-current-user.test.ts` already tests ZOON-only token verification, rejects spoofed identity headers, rejects invalid tokens, and verifies the legacy admin lookup behavior.
- `package.json` includes `jest` and `ts-jest`, but currently has no `test` script.
- The existing targeted test can be invoked in a prepared local checkout with `npx jest --runInBand src/lib/auth/get-current-user.test.ts`; this audit did not execute it.

Therefore, absence of GitHub Actions must not be confused with absence of tests. The next implementation slice should add targeted Jest tests alongside the repository and, separately, decide whether to add a CI workflow. Do not claim tests pass until they are actually run.

### Existing implementation boundaries confirmed

- `getCurrentUserId(request)` is the preserved ZOON Auth authentication boundary.
- `getCurrentAdminId(request)` still queries the legacy `admins` table through `getSupabaseAdmin()`; keep it unchanged during the first platform-identity integration.
- `getSupabaseAdmin()` is server-only but uses the broad ZOON service-role credential. It is not suitable for the new identity reader.
- The generic `PostgresAdapter` is a customer database connector with generic catalog/read/write operations. It must not become the canonical identity repository.
- `pg` is already a production dependency, so no new driver dependency is required for a dedicated repository.
- `resolve-server-dsn.ts` currently resolves `supabase_primary` through `ZOON_SUPABASE_DATABASE_URL`; this existing admin/customer connection resolver must not be reused for the least-privilege identity connection. The new repository must read only its dedicated `ZOON_IDENTITY_DATABASE_URL` secret.

### Implementation decision

Implement a separate server-only module and pool for canonical identity reads. Keep its SQL private and fixed, inject a narrow query executor for unit tests, and avoid exporting the pool or raw query interface to route/client code. Authentication remains in `getCurrentUserId`; canonical identity and permission resolution becomes a separate authorization layer.

The first integration should be additive: introduce and test the new resolver without changing `getCurrentAdminId` or migrating all admin routes at once. Only after the resolver is validated should one explicitly selected platform route be migrated as the first vertical slice.

### Status correction

| Item | Status |
|---|---|
| Jest configuration and test framework | Present |
| Existing ZOON auth tests | Present; not executed in this audit |
| GitHub Actions workflow | Absent on inspected branch |
| npm test script | Absent |
| Dedicated identity DB connection secret | Not verified/configured |
| Least-privilege reader role package | Designed only; not applied |
| Dedicated identity repository | Not implemented |
| Runtime platform permission guard | Not implemented |


## DB-03A.3 — Live schema-column correction before reader implementation

**Audit date:** 2026-12-07  
**Database target:** `jhnubdncxzvgiuoteawd`  
**Method:** Read-only `information_schema.columns` query, cross-checked against migrations 001, 003 and 004.

The live schema confirms that `identity.permission_catalog` has columns `id`, `permission_key`, `scope`, `description`, and `created_at`; **it has no `status` column**. Any previous proposed grant or query referencing `permission_catalog.status` is incorrect and must not be implemented.

The six-table reader column allowlist is therefore corrected to:

- `identity.auth_identities(auth_user_id, user_id)`
- `identity.users(id, status)`
- `identity.platform_role_assignments(user_id, role_id, expires_at, revoked_at)`
- `identity.platform_roles(id, role_key)`
- `identity.platform_role_permissions(role_id, permission_id, permission_scope)`
- `identity.permission_catalog(id, permission_key, scope)`

The permission resolver must treat the presence of a permission catalog row with `scope = 'PLATFORM'` as the catalog definition; it must not invent an active/status flag. If later governance requires disabling individual permission definitions, that should be a separately designed schema migration, not an assumption in this reader.

This correction is recorded before any reader-role SQL is authored or applied. No database change was made.


## DB-03A.4 — Shared runtime-reader threat model and RLS limitation

**Date:** 2026-12-07  
**Scope:** Architecture/security review only; no SQL or application changes.

### Security clarification

The proposed dedicated PostgreSQL login is a shared server-side service credential. PostgreSQL does not receive a cryptographically verified end-user identity automatically on a normal `pg` connection. Therefore, a policy such as `FOR SELECT TO zoon_identity_reader USING (true)` combined with column grants restricts the database role to the approved tables and columns, but **does not provide per-human row isolation**. The role can read all rows in the six allowlisted tables.

Do not treat a caller-set custom GUC (for example, `app.auth_user_id`) as a hard security boundary by itself: a database session able to execute arbitrary SQL can generally set custom GUC values. It is useful for query context only when the application query surface is tightly controlled; it does not defend against arbitrary SQL execution under that same login.

### Accepted boundary for the first slice

For the initial platform identity resolver, the shared reader role is acceptable only as a narrowly privileged backend data-access identity under these conditions:

1. The credential is available only to server-side runtime code and is never sent to browsers, desktop clients, workers, connectors, or customer code.
2. The repository exposes no raw SQL/query API and accepts only a verified ZOON Auth subject as input.
3. Every SQL statement is fixed, parameterized, and filters the canonical mapping by that verified Auth subject before resolving roles/permissions.
4. The resolver returns only the current principal's canonical identity, platform role keys, and permission keys/scopes.
5. Route authorization uses the returned exact permission key; it never accepts caller-supplied role/permission values.
6. No SQL injection path or arbitrary-query facility can reach this pool. Any compromise of the server process or this credential must be treated as potentially exposing all rows/columns granted to the reader role.

### RLS policy semantics

The proposed reader policies are an additional role-scoped gate that works with the dedicated login's membership in the NOLOGIN group. They are not a substitute for the repository's subject-bound query predicates and are not a per-user isolation mechanism. The login role must not own the tables, be a member of privileged roles, or have BYPASSRLS. Verify effective privileges by connecting as the actual dedicated login before enabling the runtime feature.

### Stronger future isolation options

If ZOON later requires database-enforced row isolation for each end-user identity, revisit the connection model rather than pretending a shared login plus a caller-set GUC is sufficient. Candidate designs include per-tenant/per-principal database identities (operationally expensive) or a separately reviewed trusted database gateway with a verifiable context-establishment mechanism. Neither is required to finish the first narrowly scoped platform permission resolver.

### Decision

Proceed with the shared least-privilege reader only as a backend trust boundary with explicit application-level subject binding and a documented server-compromise blast radius. Do not describe it as per-user RLS. This limitation must be included in the implementation tests and operational threat model.


## DB-03A.5 — Prepared migration 006 (not applied)

**Prepared:** 2026-12-07  
**File:** `supabase/migrations/20261207142700_006_identity_runtime_reader_role.sql`  
**Commit:** `4f403a0f4b4b142b6b25352806deb8f6b59ad05b`

The migration file prepares the `zoon_identity_reader` NOLOGIN group role, grants schema USAGE and SELECT on the corrected six-table column allowlist, and creates role-targeted SELECT policies on those six tables.

### Explicit non-actions

- The migration has **not** been applied to Supabase.
- No PostgreSQL role has been created in the live project.
- No login principal or password has been provisioned.
- No deployment secret has been created or changed.
- No application source code has been changed.
- No existing `service_role`, `postgres`, `anon`, or `authenticated` privileges have been modified.

### Review requirements before application

1. Confirm the migration version is not already present in live migration history.
2. Review the SQL on the target branch and confirm the live schema/policy preconditions remain unchanged.
3. Apply only to independent project `jhnubdncxzvgiuoteawd`, after explicit authorization.
4. Verify role attributes, memberships, schema/table/column effective privileges, and policy targets from PostgreSQL catalogs.
5. Provision a separate LOGIN role out-of-band and store its credential only in the deployment secret manager.
6. Connect using that exact login and verify allowed SELECTs, denied unlisted columns/tables, denied writes, and fail-closed behavior.
7. Run Supabase security advisors after application.

The migration intentionally does not create the LOGIN role or store any password. The policies use `USING (true)` for the shared reader role on only the allowlisted tables; they are not per-human row isolation. The server-side repository must bind every query to the Auth subject already verified by ZOON Auth. This trust boundary and its server-compromise blast radius are documented in DB-03A.4.

**Current status:** Prepared in Git for review; awaiting approval before live application.


## DB-03A.6 — First application implementation slice (committed; tests not executed)

**Scope:** Additive server-side identity repository and request-bound principal resolver.  
**Database:** No changes.  
**Runtime secret:** Not configured or verified.

### Files added

- `src/lib/auth/zoon-identity-repository.ts`
  - Server-only module using the existing `pg` dependency.
  - Reads only `ZOON_IDENTITY_DATABASE_URL`; it does not reuse generic or admin DSNs.
  - Requires a PostgreSQL URL with an explicit TLS mode (`require`, `verify-ca`, or `verify-full`).
  - Uses a small pool (max 3), connection/query timeouts, and a fixed parameterized query.
  - Resolves the canonical identity only from the supplied verified Auth UUID.
  - Filters inactive users, revoked assignments, and expired assignments.
  - Returns only canonical user ID, platform role keys, and PLATFORM permission keys/scopes.
  - Exposes an injected-executor factory for unit tests; no raw SQL API is exposed by the production resolver.

- `src/lib/auth/resolve-current-platform-principal.ts`
  - Calls the existing `getCurrentUserId(request)` first.
  - Does not read caller-supplied identity headers or IDs.
  - Passes only the verified ZOON Auth subject to the repository.
  - Returns null for unauthenticated requests and propagates repository/configuration failures so routes can fail closed.

- `src/lib/auth/zoon-identity-repository.test.ts`
  - Covers parameter binding, deduplicated roles/permissions, missing identity, malformed subject, ambiguous mapping, non-platform permission filtering, and database error propagation.

- `src/lib/auth/resolve-current-platform-principal.test.ts`
  - Covers unauthenticated requests, spoofed identity header resistance, verified-subject binding, and repository outage propagation.

- `package.json`
  - Adds `test:identity` to run the existing ZOON Auth tests and the two new focused suites.

### Important implementation boundaries

- This is additive. `getCurrentAdminId`, `authorizeDatabaseAdmin`, and legacy route behavior have not been changed.
- No route has yet been migrated to the new canonical permission resolver.
- No database role or policy has been created in the live project.
- The repository cannot connect until the dedicated `ZOON_IDENTITY_DATABASE_URL` secret exists and the login principal has been provisioned.
- The query's subject filter is an application trust boundary under the shared reader credential, not per-user RLS. Arbitrary SQL execution or compromise of the server credential could read all allowlisted rows.

### Validation status

The repository and tests were committed through GitHub file operations. **Jest, TypeScript, ESLint, Next build, and live PostgreSQL connection tests have not been run** in this environment. The focused command is:

```bash
npm run test:identity
```

Do not mark this slice validated until that command passes in a prepared local/CI environment. Follow with TypeScript and lint checks, then a real connection test using the dedicated login after migration 006 is explicitly approved and applied.


## DB-03A.7 — First route migration candidate review

**Scope:** Read-only route inspection; no route behavior changed.

Reviewed these existing routes:

| Route | Current state | Decision |
|---|---|---|
| `POST /api/v1/admin/invalidate-config-cache` | Deliberately fail-closed with HTTP 503 pending canonical authority | Candidate for a later `platform.settings.manage` guard, after confirming exact cache scope and side effects |
| `GET /api/admin/traces` | Deliberately fail-closed with HTTP 503 because actor and tenant/project scope are not established | Do not reopen with platform permission alone; trace access also requires project/tenant scoping and audit policy |
| `/api/admin/database/connections` | Uses legacy `authorizeDatabaseAdmin`, plus project ownership/tenant-scope logic | Preserve for now; this is a developer/database-connection authority path, not automatically a platform-owner route |
| `/api/admin/database/catalog` | Uses legacy database-admin authorization and external connection adapters | Preserve for now; requires separate route and adapter review before any identity migration |

### Route decision

Do not mass-replace `authorizeDatabaseAdmin` or `getCurrentAdminId` with a platform permission check. Platform authority, developer-company authority, and project/tenant access are separate scopes. The first migrated route should be a narrow platform-only endpoint whose data and side effects are demonstrably platform-scoped. Cache invalidation is the leading candidate, but it remains disabled until its implementation contract is confirmed and adversarial route tests are added.

This review prevents accidentally giving the Platform Owner blanket authority over customer database connections, project data, or tenant traces.


## DB-03A.8 — Exact platform permission guard added

**Files added:**
- `src/lib/auth/require-platform-permission.ts`
- `src/lib/auth/require-platform-permission.test.ts`

The guard:
- Requires one syntactically valid exact `platform.*` permission key.
- Uses `resolveCurrentPlatformPrincipal`; it does not accept client-supplied user IDs, role names, admin IDs, or organization/project headers as authority.
- Returns 401 when no verified canonical principal exists.
- Returns 403 when the exact permission is absent or is not in PLATFORM scope.
- Returns 503 when the canonical identity database/configuration is unavailable; it never falls back to legacy admin authority.
- Logs only the error class name and permission key, not raw database error messages or connection details.

The focused `test:identity` command now includes the guard suite. Tests have been authored but have NOT been executed. No existing API route has been changed to use this guard yet.

### Route migration rule

A route may use this guard only when its operation is genuinely platform-scoped. Organization, developer-company, project, tenant, customer-data, connector, and digital-employee actions must use their own scoped authorization predicates; a platform permission is not a substitute for those scopes.


## DB-03A.9 — Authentication versus canonical identity distinction

A final semantic review found that the first resolver/guard draft treated both an unauthenticated request and an authenticated Auth subject without a canonical identity mapping as `401 AUTH_REQUIRED`. These are different conditions.

Correction:
- No verified ZOON Auth subject: resolver returns `null`; guard returns `401 AUTH_REQUIRED`.
- Verified Auth subject but no canonical `identity.auth_identities` / active `identity.users` mapping: resolver raises `ZOON_CANONICAL_IDENTITY_NOT_FOUND`; guard returns `403 CANONICAL_IDENTITY_REQUIRED`.
- Canonical identity exists but lacks the exact requested platform permission: guard returns `403 PLATFORM_PERMISSION_REQUIRED`.
- Identity database/configuration failure or ambiguous mapping: guard returns `503 PLATFORM_AUTHORITY_UNAVAILABLE` (fail closed).

Focused tests were added for the distinction. They remain unexecuted. No API routes were changed.

## DB-03A.10 — Branch-scoped CI validation workflow added

**Date:** 2026-12-07  
**Workflow:** `.github/workflows/zoon-identity-ci.yml`  
**Commit:** `5bfdf911ca7e9f4ef3460551c017c63efe46c4f0`

A GitHub Actions workflow has been added on the existing isolated identity branch. It is configured to run on pushes to this branch and on pull requests targeting `main` when identity-related source/configuration paths change.

The workflow performs:

1. `npm ci` using the committed lockfile.
2. `npm run test:identity` for the focused authentication, repository, principal-resolution, and permission-guard suites.
3. `npx tsc --noEmit --pretty false` for repository TypeScript validation.

Security and scope:
- No secrets are required by this workflow.
- Permissions are limited to `contents: read`.
- It does not deploy, run database migrations, or connect to Supabase.
- It does not modify `main` or production.

**Execution status at documentation time:** The workflow file is committed, but GitHub had not yet returned a workflow run for the commit when checked. Therefore no test or typecheck result is claimed. A workflow run and its logs must be inspected before marking this validation gate passed.

**Next gate:** Resolve any CI failures, then provision and validate the dedicated identity reader credential only after the separate database migration approval. Do not migrate an application route until tests, typecheck, and real least-privilege connection checks have passed.

## DB-03A.11 — Jest server-only test mapping correction

**Date:** 2026-12-07  
**Latest source commit:** `587fae330b2f1bd0b395d4117647c07154104d4a`

The first CI attempt showed that Jest could not resolve the `server-only` marker in three newly added suites. A test-only module mapping and stub were introduced. The next CI attempt exposed a malformed edit to `jest.config.js`; the config has now been rewritten as a complete, syntactically valid configuration preserving the existing `ts-jest` transform and `@/` alias while mapping `server-only` to `jest.server-only-mock.js`.

The corrected configuration was re-read from the branch. A new CI run was observed for the latest commit, but at the time of this update it was still in dependency installation. No identity test or TypeScript pass is claimed.

The CI log also reported 53 dependency advisories (3 critical, 15 high, 29 moderate, 6 low) during `npm ci`. This is a dependency-tree signal, not yet a triaged vulnerability report. Do not run blanket `npm audit fix` or force upgrades. Next security task is to capture the full npm audit report, map affected direct/transitive packages and production reachability, then apply targeted compatible updates.

**Gate remains blocked:** do not integrate the permission guard into routes or apply migration 006 until the corrected CI run passes and the dedicated DB reader threat boundary has been validated.
