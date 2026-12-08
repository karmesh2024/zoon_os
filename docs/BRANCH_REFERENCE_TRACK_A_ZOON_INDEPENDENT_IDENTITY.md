# Branch Reference — Track A: ZOON Independent Identity

> **Status:** In progress — independent ZOON database and first Platform Owner bootstrap are applied and verified; least-privilege runtime identity access and application authorization remain open.  
> **Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
> **Repository:** `karmesh2024/zoon_os`  
> **Implementation snapshot reviewed:** `fbdce64e09a741561045cec2cb3d7b00a044f615`  
> **Source baseline audited:** `d95a11d64c46a1230685bca8d58f84f5ab1cb81e`  
> **Updated:** 2026-12-07

## 1. Purpose

Establish ZOON's independent canonical identity and platform-authority foundation in its own Supabase project, separate from Remony. This track also provides a controlled, one-time bootstrap path for the first human Platform Owner.

The branch is an isolated engineering workstream. It is not a production deployment and must not be merged into `main` without review and explicit approval.

## 2. Scope

### Included

- Independent ZOON PostgreSQL schemas and identity foundation.
- Canonical internal users and Supabase Auth identity mapping.
- Organization, membership, project, tenant, and service-principal foundations.
- Platform role catalog and permission assignments.
- Secure organization invitation storage contract using HMAC digests.
- One-time out-of-band first Platform Owner bootstrap.
- Runtime identity data-access boundary and least-privilege role design.
- Prepared reader-role migration 006 (not applied).
- Server-only canonical identity repository and request-bound principal resolver, with focused Jest tests (not yet executed).
- Branch and implementation progress documentation.

### Excluded

- No changes to `main` or production deployment.
- No modifications to Remony's database or credentials.
- No Neon production use; Neon remains an external integration test target.
- No automatic copy of Remony users or customer data.
- No public endpoint or browser-side mechanism that grants `PLATFORM_OWNER`.
- No claim that application-level authorization, route migration, or Owner Control Center is complete.
- First route migration candidates reviewed; no routes have been changed or re-enabled.

## 3. Independent database target

- Supabase project: `zoon-os`
- Project ref: `jhnubdncxzvgiuoteawd`
- PostgreSQL major version: 17
- Region: `eu-central-1`
- Organization: `remony`

The project is independent of Remony at the database, Auth, Storage, key, and migration-history levels.

## 4. Applied migration inventory

1. `20261207103648_001_identity_organization_foundation.sql`
2. `20261207103659_002_internal_schema_default_privileges.sql`
3. `20261207104019_003_platform_authority_and_secure_invitations.sql`
4. `20261207104047_004_seed_platform_roles_and_permissions.sql`
5. `20261207104458_005_first_platform_owner_bootstrap.sql`

The `identity` schema contains 19 tables. All have RLS enabled. `anon` and `authenticated` have no schema USAGE on `identity`.

## 5. First Platform Owner — EXECUTED AND VERIFIED

Migration 005 installs `internal.bootstrap_first_platform_owner(uuid)`.

- Requires an existing ZOON Auth user with confirmed email.
- Creates or reuses the canonical `identity.users` record and its `identity.auth_identities` link.
- Assigns the seeded `PLATFORM_OWNER` role once.
- Records the operation in the singleton `internal.platform_owner_bootstrap_events` table in the same transaction.
- EXECUTE is granted only to PostgreSQL `postgres`; it is denied to `PUBLIC`, `anon`, `authenticated`, and `service_role`.
- The event table is protected by RLS and has no application-role table privileges.

The procedure was executed once and verified for the intended owner account. The canonical identity is active and has an active `PLATFORM_OWNER` assignment. **Never run the bootstrap procedure again.** Subsequent platform role changes require a separate audited authorization workflow.

## 6. Runtime authorization status

The database assignment does not automatically make existing application routes recognize the owner.

- `getCurrentUserId(request)` verifies the access token against the ZOON Auth project and returns the verified Auth subject. It is authentication only.
- `getCurrentAdminId(request)` still resolves the legacy `admins` table and does not read the canonical identity/role tables.
- `authorizeDatabaseAdmin` still depends on the legacy admin resolver.
- `resolveTrustedActorScope` still uses legacy admin/developer records and contains a `DEFAULT_ORG` fallback.
- Do not insert a duplicate legacy `admins` row as a shortcut.
- Preserve legacy behavior while introducing a distinct canonical platform-permission guard and migrating routes deliberately.

## 7. Live database privilege audit — 2026-12-07

Read-only catalog queries against the independent ZOON project confirmed:

- `identity` schema USAGE is denied to `anon` and `authenticated`, and granted to `service_role`.
- All 19 identity tables have RLS enabled.
- `service_role` has SELECT, INSERT, UPDATE, and DELETE on all 19 identity tables.
- `service_role` has `BYPASSRLS=true`; it is therefore not an appropriate least-privilege runtime identity reader.
- The database catalog and migration history were inspected without changing schema or privileges in this audit.

### Runtime reader decision

The approved technical direction is a dedicated server-only PostgreSQL connection using a separate login principal with no elevated memberships and no RLS bypass. Its permissions will be inherited from a dedicated `NOLOGIN` group role, `zoon_identity_reader`, which receives:

- `USAGE` on `identity` only;
- column-level `SELECT` on the minimum six identity/role/permission tables and columns required by the resolver;
- SELECT-only RLS policies targeted only to that reader group.

The application will use a dedicated server-side `ZOON_IDENTITY_DATABASE_URL`. Its password must be provisioned directly into the deployment secret manager and must never be committed or returned in chat. The generic `ZOON_SUPABASE_DATABASE_URL`, `DATABASE_URL`, `service_role`, and customer Postgres adapter are not the identity repository connection.

**Current status:** reader-role migration `20261207142700_006_identity_runtime_reader_role.sql` is prepared in Git but has NOT been applied; dedicated login credential not provisioned. A server-only `ZoonIdentityRepository` and request-bound principal resolver are committed with focused tests, but Jest/typecheck/lint/build have NOT been run. The migration grants only the corrected column allowlist and creates role-targeted SELECT policies on six tables. This shared backend role is not per-user row isolation; fixed subject-bound repository queries remain mandatory.

## 8. Security guardrails

- Never infer platform authority from organization ownership or organization roles.
- Never trust user-editable Auth `user_metadata` for authorization.
- Never treat Supabase `service_role` as a substitute for application authorization.
- Do not expose internal schemas through the Data API.
- Do not let clients nominate their own user, organization, project, tenant, role, or permission.
- Keep first-owner bootstrap separate from ordinary role-management endpoints.
- Do not print, commit, or request secrets in source or documentation.
- Preserve strict separation between ZOON and Remony.
- Keep all runtime repository SQL fixed and parameterized; fail closed on missing secrets, ambiguous mappings, inactive identities, expired/revoked roles, or database errors.

## 9. Remaining implementation sequence

1. Review the prepared migration `20261207142700_006_identity_runtime_reader_role.sql`; apply it to the independent ZOON project only after explicit authorization.
2. Provision a separate login principal and store its password in the server deployment secret manager.
3. Verify actual connection privileges, RLS behavior, column restrictions, and denial of all write/role-escalation paths.
4. Configure the dedicated `ZOON_IDENTITY_DATABASE_URL` secret and validate TLS/connection behavior.
5. Run `npm run test:identity`, TypeScript, lint, and live PostgreSQL negative-permission tests; none are yet claimed as passing.
6. Run `npm run test:identity`, TypeScript, lint, and build; all remain unexecuted in this environment.
7. Migrate one genuinely platform-scoped route using `requirePlatformPermission`; preserve legacy `getCurrentAdminId` and developer/project/tenant guards until individual route migrations are tested.
8. Migrate platform routes incrementally and remove unsafe default-scope behavior only after callsite impact is mapped.
9. Implement organization provisioning, invitation lifecycle, scoped memberships, and immutable ExecutionContext.
10. Add negative cross-organization/project/tenant tests and real-database integration verification.
11. Build the Owner Control Center after its API authorization boundary is real.

## 10. Validation record

- Five migrations are present in the independent ZOON project.
- 19 identity tables have RLS enabled.
- Platform role catalog contains five roles and eleven permissions.
- First Platform Owner canonical identity and active assignment were verified.
- Bootstrap function EXECUTE privilege: `postgres=true`; `service_role=false`; `authenticated=false`; `anon=false`.
- Live `service_role` privilege and `BYPASSRLS` audit completed.
- Focused Jest suites for auth, repository, request binding, and exact platform permission guard were added, including distinct unauthenticated/missing-canonical-identity handling; no application Jest, TypeScript, lint, build, or end-to-end test is claimed as passing.
- Prepared migration 006 in Git; it has not been applied to the database. No live database privileges were changed.
- Added a server-only `ZoonIdentityRepository`, request-bound principal resolver, focused Jest tests, and `test:identity` package script. These changes are committed but tests/typecheck/lint/build have not been executed.

## 11. Change control

- All work stays on this branch.
- Update this reference and the DB-03 progress record whenever scope or implementation changes.
- Keep migration filenames synchronized with actual Supabase migration history.
- Do not merge, deploy, modify Remony, change credentials, or re-run the first-owner bootstrap without explicit approval.



## 12. Live verification addendum — 2026-12-08

Reviewed against repository HEAD `9244db541bea62e36d9e1edf39dc3af19c9dd95e` and the independent Supabase project using read-only project/catalog checks.

### 12.1 Independent project and migration state

- Project `zoon-os` (`jhnubdncxzvgiuoteawd`) is `ACTIVE_HEALTHY`, PostgreSQL 17, region `eu-central-1`.
- The project is distinct from `remony` (`yytjguijpbahrltqjdks`).
- Live migration history contains 001–005 only. Migration 006 is not applied.
- The live catalog reports 19 tables in `identity` and one in `internal`; all inspected tables have RLS enabled.
- Live counts include one canonical `identity.users` row, one `identity.auth_identities` row, five platform roles, eleven permission-catalog entries, 31 platform-role permission links, and one platform-role assignment. Organization/project/tenant membership tables currently contain no rows.

### 12.2 Runtime database privilege state

Read-only catalog verification found:

- `anon` and `authenticated` have no USAGE on schema `identity`.
- `service_role` has broad table privileges across all 19 identity tables and `BYPASSRLS=true`.
- `zoon_identity_reader` does not exist.
- No policies currently exist in `identity` or `internal`; this is deny-by-default and must not be "fixed" with broad authenticated policies.
- Therefore the direct PostgreSQL identity repository is not operational yet. Do not enable routes that depend on it until the dedicated login principal, group-role membership, restricted grants, TLS connection, and negative permission tests are completed.

### 12.3 Supabase project issues

The Supabase security issue check returned:
- Warning: leaked-password protection is disabled.
- Informational findings: 20 RLS-enabled tables have no policies (19 identity + one internal table). Review these in the context of private-schema grants and the intended restricted reader role; do not add permissive policies to silence the linter.

### 12.4 Source/package reconciliation

- Root `package.json` and `package-lock.json` do not contain `@supabase/ssr`.
- Existing legacy `src/lib/supabase/server.ts` and `src/lib/supabase/client.ts` import `@supabase/ssr` but use generic `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`; they must not be reused as ZOON adapters.
- `src/lib/auth/get-current-user.ts` currently extracts the ZOON cookie/token manually and verifies it with `supabase-js auth.getUser(token)`. This is not the planned ZOON cookie-backed SSR adapter.
- `src/lib/auth/zoon-identity-repository.ts` requires `ZOON_IDENTITY_DATABASE_URL`; the corresponding least-privilege database role/credential is not yet provisioned.
- The persistence census and normal/strict DB-boundary scripts are present, but no generated census report or local command output was verified in this review.

### 12.5 Updated execution order and validation boundary

1. **AUTH-02A:** establish a reproducible local Node/package-manager environment; add and lock the reviewed `@supabase/ssr` dependency only there; implement ZOON-only server/browser cookie adapters using ZOON-specific configuration; add focused SSR/cookie isolation tests.
2. **B3 Identity Runtime:** review migration 006 and its role model; provision a separate LOGIN principal out-of-band, grant only membership in `zoon_identity_reader`, store its credential in the server secret manager, then verify SELECT-only/column allowlist/TLS and denial of writes and role escalation.
3. Run persistence census, normal and strict boundary checks, focused Jest, TypeScript, lint and build on the exact branch HEAD. Preserve command outputs and report SHA; no such local execution is claimed here.
4. Only after the above, migrate one platform-only route to `requirePlatformPermission`, then expand incrementally.

No database migration, role, credential, secret, application source, or production resource was changed during this live verification. The only checks performed against Supabase were read-only project/catalog/issue queries. No tests, package installation, TypeScript check, lint, build, or persistence scanner was executed.



## 12.6 Persistence census and boundary-gate execution — 2026-12-08

Validated by GitHub Actions on the isolated Track-A branch:

- Census commit: `a02e6c24542085c541d2789ad0241cbb3be4892d`.
- Files scanned: 734.
- Findings: 931 total (inventory observations, not 931 defects).
- Parse/read errors: 0.
- Census SHA-256: `1647c00866d7bd211ef692a3e48e2fc1e56901701a9e820a1c8da0bb7c9954d1`.
- Finding classes: 673 persistence calls, 169 module imports, 11 dynamic/CommonJS imports, 9 database-client constructions, 57 persistence-related `any` casts, 5 Prisma property references, and 7 module re-exports.
- The first census attempt was invalid because TSX files were parsed using the TypeScript (non-TSX) grammar. The parser mapping was corrected; the accepted census above has zero parser/read errors.

### 12.7 Boundary gate result

The boundary guard was refined to detect actual generic environment access, ignore test-only environment fixtures, and recognize the ZOON-specific Auth verifier factory. Self-tests now pass 11/11.

The standard and strict boundary gates still fail, as intended, because six unapproved production-code paths remain:

1. `src/core/execution/capability-handlers.ts` — generic `NEXT_PUBLIC_SUPABASE_URL` access. This legacy dispatcher is currently fail-closed; its customer DB connector must be redesigned around explicit customer-owned connection authority, not pointed at the new ZOON database.
2. `src/core/evals/eval-runner.ts` — direct service-role Supabase client construction; migrate to the canonical ZOON factory only after its required evaluation schema exists.
3. `src/core/safety/circuit-breaker.ts` — generic Supabase import for `zoon_circuit_breaker`.
4. `src/core/safety/feedback-loop.ts` — direct service-role client construction. Public methods currently throw `ZOON_FEEDBACK_APPROVAL_REQUIRED`; the dead/unreachable persistence path must not be re-enabled without approval governance.
5. `src/core/safety/rate-limiter.ts` — generic Supabase import for the atomic rate-limit RPC.
6. `src/core/smith/SMITHAgent.ts` — generic Supabase/service-role path, including memory/storage access.

Eight separately allowlisted legacy violations remain in the phase-2 resolver/registry, execution state/capability handlers, queue processor, and Smith memory modules. They are known debt, not remediated code.

The census artifact is retained for 14 days in GitHub Actions run `48036828045`:
`https://github.com/karmesh2024/zoon_os/actions/runs/48036828045/artifacts/16154819790`.

### 12.8 Database and dependency implications

- Live `public` schema currently contains zero tables. The independent ZOON project presently holds the identity/internal foundation only; no runtime, evaluation, memory, circuit-breaker, or rate-limit tables have been migrated there.
- Therefore, do not redirect the six legacy consumers to the new ZOON project yet. First identify ownership and required schema, then add reviewed migrations before changing their connection factory.
- `npm ci` reported 53 dependency advisories (6 low, 29 moderate, 15 high, 3 critical). A separate `npm audit --json` triage is required to distinguish production from development dependencies. Do not run `npm audit fix --force`.
- Identity validation on commit `d3ccc03c28c87e5ca72b4e134a087577d8e95741`: 6 suites / 33 tests passed; `tsconfig.identity.json` passed. Repository-wide TypeScript baseline still reports 94 diagnostics across 24 files; this remains a separate tracked cleanup and is not represented as green.
- No runtime schema migration, role creation, database credential, or production change was made by the census or boundary workflows.



## 12.9 Legacy Supabase credential and tenant-JWT containment — 2026-12-08

Two additional security fixes were committed on this branch:

1. `src/lib/supabase/base.ts` no longer falls back from the generic project's URL to `ZOON_SUPABASE_SERVICE_ROLE_KEY`. The generic client now accepts only `SUPABASE_SERVICE_ROLE_KEY`, preventing a ZOON service key from being paired with the legacy project's `NEXT_PUBLIC_SUPABASE_URL`.
2. `getTenantClient(jwt)` no longer returns the shared anonymous client while ignoring the supplied JWT. It now delegates to `src/lib/supabase/legacy-tenant-client.ts`, requires a non-empty server-verified user JWT, and attaches it as the Authorization bearer token. This remains a legacy generic-project adapter; it is not approved for ZOON identity or customer-system connections.

Regression coverage added:
- `src/lib/supabase/base.test.ts`: proves the generic client cannot fall back to the ZOON service-role key.
- `src/lib/supabase/legacy-tenant-client.test.ts`: proves missing JWT is rejected and a verified JWT is attached to the user-scoped client.
- Both tests are included in `npm run test:identity`.

Validation on commit `65d50245d28fca161781f9afbb5d256aca3b8300`:
- Identity authorization suite: 8 suites / 37 tests passed.
- `tsconfig.identity.json`: passed.
- Repository-wide TypeScript baseline: 94 diagnostics across 24 files, unchanged from the prior baseline after the single `zoon-admin.test.ts` mock typing correction. This is a non-blocking report and remains open.

## 12.10 Dependency remediation workflow

A branch-scoped, test-gated workflow was added at `.github/workflows/zoon-dependency-remediation.yml`. It:
- pins Next.js to the npm-audit recommended patched line `16.5.1`;
- overrides `cross-spawn` to `7.1.1` and `handlebars` to `4.7.10`;
- regenerates the lockfile without `--force`;
- runs `npm ci`, the identity test suite, and identity TypeScript check;
- refuses to commit if critical production advisories remain;
- commits only `package.json` and `package-lock.json` to this isolated branch.

At this documentation update, the workflow run is still executing; no dependency upgrade is claimed as completed. No change is made to `main`, production, or the live Supabase project.



### 12.11 Dependency workflow first-run correction

- First remediation run `48039576398` applied the targeted package/lockfile update commands, but `npm audit fix --package-lock-only` returned exit code 1 because non-critical advisories remained (47 total: 6 low, 29 moderate, 12 high; no critical were reported in that post-fix full-tree summary). The workflow stopped before `npm ci`, tests, or commit; therefore no package changes were committed.
- The workflow was corrected to continue after npm reports residual advisories, then validate the exact lockfile and require zero critical production advisories before committing.
- Retry run `48039925685` is currently in progress. No successful dependency remediation is claimed yet.



### 12.12 Verified critical dependency remediation — 2026-12-08

Workflow `48040314105` completed successfully and pushed commit `0b5d7127a3384fc608e762222fe0a41c8ce4c639` to this isolated branch using fetch + rebase + fast-forward push.

Verified locked versions:
- Next.js: `16.5.1` (package range `^16.5.1`).
- `cross-spawn`: `7.1.1` via npm override.
- `handlebars`: `4.7.10` via npm override.
- `e2b`: `2.67.1`.
- `tar`: `7.5.24`.
- `ts-jest`: `29.4.15`.

Validation:
- `npm ci`: passed.
- Identity and tenant-boundary suite: 8 suites / 37 tests passed.
- `tsconfig.identity.json`: passed.
- Production dependency audit: 4 advisories remain — 2 high, 2 moderate, 0 critical.
  - High: `e2b`, `tar`.
  - Moderate: `@tailwindcss/typography`, `postcss-selector-parser`.
- Full dependency tree: 23 advisories — 3 high, 20 moderate, 0 critical.

The remaining `e2b`/`tar` high findings need a compatibility review before an override or major upgrade. The typography/parser remediation currently recommends a breaking downgrade to `@tailwindcss/typography@0.5.4`; do not apply that downgrade blindly. Evaluate a compatible `postcss-selector-parser` override or a tested plugin upgrade.

Critical production advisories are cleared in this tested lockfile. The remaining high/moderate findings are tracked; no `npm audit fix --force` was used. No database migration or production deployment was performed.



### 12.13 Production dependency audit cleared — 2026-12-08

Dependency remediation commit: `bbb19f54e5088d2ff78f7708d6a90d11f50cb6e2`.

Final tested overrides and versions:
- `next@16.5.1)
- `cross-spawn@7.1.1)
- `handlebars@4.7.10)
- `tar@8.0.3) — E2B transitive dependency compatibility override
- `postcss-selector-parser@6.1.5) — nested copies under typography, postcss-nested, and tailwindcss

Workflow `48040988197` succeeded:
- `npm ci): passed.
- Identity/tenant boundary tests: 8 suites / 37 tests passed.
- `tsconfig.identity.json): passed.
- E2B SDK import smoke test: passed.
- Production `npm audit --omit=dev): **0 vulnerabilities** (0 low, moderate, high, critical).
- Complete dependency tree: 18 moderate, 0 high, 0 critical.

A second audit-only confirmation run `48041257202` also passed and found no package changes to commit. The remaining 18 moderate findings are development/tooling dependency debt and should be triaged separately; they do not currently appear in the production audit.

No `--force) was used. The tar and selector-parser overrides were validated by lockfile installation, identity tests, type-check, E2B import smoke test, and a zero-vulnerability production audit. This does not replace a full E2B remote execution integration test.



## 12.6 Persistence audit CI evidence — 2026-12-08

- Workflow `48042114985` scanned commit `cdb1b27cd7635102de30d4dff1bf13d66643a9cd`.
- AST census completed: 739 files, 907 findings, zero parse/read errors.
- Census SHA-256: `7ea0687e27958e1fff83e02cf9a624f6195882cf2bf5c73ea5ad9f45a75df461`.
- Standard boundary self-tests passed 11/11, but the guard failed on the unapproved generic Supabase import in `src/core/smith/SMITHAgent.ts`.
- Six allowlisted legacy violations remain; strict guard correctly fails while these remain.
- Production dependency audit: zero vulnerabilities. Full dependency audit: 18 moderate, zero high, zero critical.
- Artifact ID `16159367495`; artifact expires 2026-12-22.

**Execution decision:** do not add SMITHAgent to the allowlist. It uses the generic Supabase/service-role fallback for dynamic customer table reads, output storage uploads and native-tools writes. A scoped connector/storage boundary is required before restoring those capabilities. B0 remains OPEN.

No Supabase schema, migration, role, grant, RLS policy, credential or production deployment was changed by this audit.



## 12.7 SMITH generic database boundary containment — 2026-12-08

Commit: `70c41884cd07c2cff97865ec5475452de8ac079f`.

- Removed the generic `@/lib/supabase` import and `supabaseServiceRole || supabase` fallback from `src/core/smith/SMITHAgent.ts`.
- The module now fails closed for direct customer-table reads, generic Storage uploads and native-tools registry writes until a trusted `CustomerSystemConnection` connector/storage authority is implemented.
- SMITH's non-database planning/execution path remains in place. Data-dependent tool execution that requires direct customer table access will return an explicit `CUSTOMER_CONNECTION_AUTHORITY_REQUIRED` error.
- This is deliberate containment, not the final connector implementation. Do not silently re-enable generic Supabase or add this file to the legacy allowlist.
- Persistence audit workflow `48042592669` was triggered on this commit and was still running when this note was written. Standard/strict boundary results for this commit are therefore pending.
- No database schema, RLS, grant, secret, credential, or production environment was changed.

Next required implementation: design and implement a server-side CustomerSystemConnection resolver that derives tenant, actor, allowed tables/actions and secret reference from trusted server state; never accept a caller-provided DSN or arbitrary table scope as authority. Then add integration tests for two-customer isolation and connector permission denial.



## 12.8 SMITH containment verification — 2026-12-08

- Commit `70c41884cd07c2cff97865ec5475452de8ac079f` removed the generic Supabase/service-role import from `src/core/smith/SMITHAgent.ts`.
- Until a trusted customer connector exists, SMITH direct customer-table reads return `CUSTOMER_CONNECTION_AUTHORITY_REQUIRED`; generic Storage and native registry writes are disabled.
- Audit workflow `48042592669` passed its gate: census 739 files / 906 findings / zero parse errors; standard boundary guard passed with no unapproved violations; strict guard remains failing only on six allowlisted legacy items.
- Production npm audit: 0 findings. Full dependency audit: 18 moderate, 0 high, 0 critical.
- The six legacy boundary files remain tracked debt and must be removed from the allowlist only after their actual access paths are replaced and tested.
- B0 remains OPEN. No database migration or live project mutation was performed.



## 12.9 Legacy StateManager containment — 2026-12-08

Commits:
- `44caa1a12236e056c27d66ef5d40d7755b451d88`: removed the direct global service-role client from `src/core/execution/state-manager.ts`; session reads now return null until a trusted ExecutionContext-scoped repository exists. Existing write paths were already fail-closed.
- `7b1cf51533a9bacaca8dbc27b981b5363770a71b`: added regression tests for fail-closed reads and retained in-memory initial-state creation.
- `e1acc0b06f4241b2f3d64101fde6d4ff0ec27da3`: included the regression test in `npm run test:identity`.

Validation runs `48042926675` (identity) and `48042926691` (persistence boundary) were queued/in progress at the time of this note. Do not claim the new regression passed until the run for exact commit `e1acc0b` completes.



## 12.10 StateManager containment verified — 2026-12-08

- Commit `e1acc0b06f4241b2f3d64101fde6d4ff0ec27da3` adds the regression test to the focused security suite.
- Workflow `48042926675`: 11 suites / 44 tests PASS; focused identity TypeScript check PASS.
- Workflow `48042926691`: census 740 files / 905 findings / zero parse errors; standard boundary guard PASS; strict guard still reports five allowlisted legacy imports.
- Remaining allowlisted files: `agent-handle-resolver.ts`, `agent-runtime-adapter.ts`, `supabase-agent-registry.ts`, `queue-processor.ts`, `SupabaseMemory.ts`.
- Full repository TypeScript reporting still shows 93 diagnostics; no global TS cleanup was attempted in this slice.
- Production dependency audit: 0; full dependency audit: 18 moderate, 0 high/critical.
- No live database schema, credentials or production resources changed.



## 12.11 SMITH Memory and queue containment verified — 2026-12-08

- `SupabaseMemory.ts`: generic Supabase/service-role access removed; unscoped shared-memory reads and aggregate metrics now fail closed/return empty values. Writes remain blocked.
- `queue-processor.ts`: unreachable legacy Supabase auto-skill code removed; `processQueue` remains disabled pending workload identity, tenant scope and lease/fencing.
- Added tests for memory isolation and queue fail-closed behavior. Jest ESM dependency is mocked in the memory test only.
- Identity workflow `48043565293`: 13 suites / 49 tests PASS; focused identity type-check PASS.
- Persistence workflow `48043449134`: 742 files / 903 census findings / zero parse errors; standard boundary guard PASS; strict guard now reports only three Phase 2 legacy imports.
- Production npm audit: 0; complete dependency audit: 18 moderate, 0 high/critical.
- Full-repository TypeScript baseline remains 93 diagnostics.
- B0 remains OPEN. The three remaining strict-boundary files are `agent-handle-resolver.ts`, `agent-runtime-adapter.ts`, and `supabase-agent-registry.ts`.



## 12.12 Strict database-boundary gate closed at source level — 2026-12-08

- Removed generic Supabase fallback from all three Phase 2 runtime modules; default execution/registry now fail closed without explicit trusted client injection.
- Added Phase 2 no-client regression tests.
- Removed every legacy entry from `LEGACY_ALLOWLIST`; it is now empty.
- Identity workflow `48043969627`: 14 suites / 51 tests PASS; focused identity TypeScript check PASS.
- Persistence workflow `48044189514`: 743 files / 901 census findings / zero parse errors; standard and strict boundary guards both PASS with no allowlist exceptions.
- Production npm audit: 0; complete dependency audit: 18 moderate, 0 high/critical.
- Full-repository TypeScript baseline remains 93 diagnostics.
- This closes the current static generic-Supabase import gate only. It does not prove that an explicitly injected Phase 2 client enforces tenant-level visibility. The trusted registry-client factory and cross-tenant integration tests remain open.



## 12.13 Subject-bound identity reader migration applied — 2026-12-08

- Updated migration 006 to create a NOLOGIN/NOBYPASSRLS group role, exact column-level SELECT grants and six subject-bound RLS policies using `auth.uid()`.
- Updated the identity repository to set the verified Auth subject with transaction-local `request.jwt.claim.sub`, execute the identity query in the same transaction, then commit/rollback and release the client.
- Applied migration 006 to independent project `zoon-os` (`jhnubdncxzvgiuoteawd`), not Remony.
- Live checks: role is NOLOGIN/NOSUPERUSER/NOBYPASSRLS; six policies exist; allowed columns readable; provider email and UPDATE denied; anon/authenticated are not role members.
- Positive subject test returned only the matching identity and associated platform authority; unrelated subject returned zero rows across all six protected tables.
- Identity workflow `48044722041`: 14 suites / 54 tests PASS; focused identity TypeScript check PASS.
- Persistence workflow `48044721897`: 743 files / 901 findings / zero parse errors; standard and strict guards PASS with empty allowlist.
- Role remains NOLOGIN. A separate runtime LOGIN credential and secret-manager configuration are still required before application activation.
- Catalog note: `postgres` has an administrative membership entry with `ADMIN OPTION=true`, `INHERIT=false`, `SET=false`; it is not an application principal and does not inherit/assume the reader role. `anon` and `authenticated` are not members.
- B0 remains OPEN.



### Administrative membership reconciliation

Migration 007 is present in the repository and migration history. Its `REVOKE zoon_identity_reader FROM postgres` statement did not remove the catalog membership because the recorded grantor is `supabase_admin`. The remaining membership has `ADMIN OPTION=true`, `INHERIT=false`, and `SET=false`; it cannot be used to inherit or assume the reader role and is not granted to `anon` or `authenticated`. Treat this as provider-level administrative metadata to reconcile with the Supabase admin principal later, not as an application credential. The dedicated runtime LOGIN role remains uncreated.
