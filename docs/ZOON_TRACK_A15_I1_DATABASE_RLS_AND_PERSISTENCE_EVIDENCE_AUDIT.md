# ZOON TRACK A15-I1 — Database RLS, Tenant Claims & Persistence Evidence Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit base commit:** `26947aaada0026d8316ba2f15dc1a9e155327688`  
**Status:** Documentation-only targeted source/schema audit. No SQL was executed and no database, schema, RLS policy, secrets, runtime, tests, CI, deployment, or production state changed.

## 1. Executive summary

The repository contains tenant/RLS-oriented contracts and SQL, but the inspected evidence does not establish a complete production tenant boundary for Zoon.

The most important observations are:

1. The generic Supabase base client still uses `NEXT_PUBLIC_SUPABASE_URL` and generic anon configuration, while its service-role key selection can fall back to `ZOON_SUPABASE_SERVICE_ROLE_KEY`. The exported `supabaseAdmin` is a generic alias for this service-role client. This is inconsistent with the intended strict separation between Zoon-specific clients and legacy/Remony configuration.
2. The Business Domain SQL policies accept tenant identity from either `app_metadata` **or** `user_metadata`. User metadata is user-editable in the Supabase Auth model and must not be used as an authorization authority. A tenant claim must be server-controlled and tied to verified membership.
3. The repository's RLS matrix tests do not prove the claimed live authenticated-session behavior: the helper tests are pure in-memory comparisons, the shared client is initialized with an anon key but the inspected tests do not establish a user JWT session, and several tests return early when the client is absent.
4. The inspected schema inventory does not establish authoritative DDL/RLS for `zoon_states`, despite the state manager using that table for session state. This is a repository-evidence gap, not proof that the table does not exist in the currently connected Supabase project.
5. `SupabaseBindingStore` silently falls back to an in-memory Map when database persistence fails. For binding and idempotency state, this converts a durable-store failure into an apparently successful local operation.

## 2. Findings

### A15-I1-DB-01 — Generic Supabase client remains coupled to generic project configuration
**Severity: P0**

Files:
- `src/lib/supabase/base.ts`
- `src/lib/supabase.ts`
- `src/lib/supabase/zoon-config.ts`
- `src/lib/supabase/zoon-admin.ts`

Evidence:
- `base.ts` initializes its URL from `NEXT_PUBLIC_SUPABASE_URL` and anon key from `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Its service-role key expression is `SUPABASE_SERVICE_ROLE_KEY || ZOON_SUPABASE_SERVICE_ROLE_KEY || ''`.
- `src/lib/supabase.ts` exports `supabaseAdmin = supabaseServiceRole || supabase` and `prisma = supabaseServiceRole || supabase`.
- `getTenantClient(jwt?)` returns the same shared `supabase` client and does not apply the supplied JWT.
- A separate Zoon-specific admin client exists, but the generic exports remain available to legacy consumers.

Impact:
The codebase has two configuration paths. A Zoon service-role key can be consumed by a generic client whose URL comes from generic environment variables, creating the possibility of project/key mismatch or accidental cross-project coupling. The generic `supabaseAdmin` alias also makes privileged access broadly available to imports that do not explicitly declare Zoon scope.

Required direction:
Complete the client split: generic legacy clients must never read Zoon service-role secrets; all Zoon server-side privileged access must use the Zoon-specific admin factory and explicit Zoon URL. Replace generic `supabaseAdmin` usage in Zoon services with narrowly scoped repositories. Do not rely on a generic `getTenantClient(jwt)` that ignores its JWT parameter.

### A15-I1-DB-02 — Business Domain RLS trusts user-editable tenant metadata
**Severity: P0**

File:
- `src/core/phase2/supabase-bd-schema.sql`

Evidence:
- Policies for `business_domains`, `business_objects`, and `business_owner_acceptances` authorize rows when `company_id` matches either `auth.jwt() -> 'app_metadata' ->> 'tenant_id'` **or** `auth.jwt() -> 'user_metadata' ->> 'tenant_id'`.
- The policy uses the same OR condition for both USING and WITH CHECK.

Impact:
User-editable metadata must not be accepted as a tenant authorization source. If a user can alter their own user metadata, they may be able to assert another tenant ID and satisfy this policy. This is a schema-level trust flaw in the SQL as written; actual exploitability depends on the deployed Auth configuration and whether this SQL was applied.

Required direction:
Remove `user_metadata` from all authorization predicates. Derive tenant membership from server-controlled `app_metadata` only if that claim lifecycle is rigorously managed, or preferably join against canonical organization/tenant membership tables through a safe server-side policy/helper. Verify claim issuance, refresh, revocation, and membership-change behavior.

### A15-I1-DB-03 — RLS regression tests do not demonstrate a real authenticated tenant session
**Severity: P1**

Files:
- `src/tests/phase7-p0/p0-tenant-identity-rls-matrix.test.ts`
- `src/tests/phase7-p0/p0-tenant-security-regression.test.ts`

Evidence:
- The tenant identity helper is a pure function comparing two strings; it does not verify a JWT or read Supabase Auth claims.
- The tests import the shared `supabase` client. In the inspected base client, that client is initialized with the anon key and has `persistSession: false`, but the tests do not establish an authenticated user session or attach a user JWT.
- Several DB tests return early if `supabase` is absent.
- Some tests merely assert that an error is defined or that hard-coded booleans/objects have expected values; these are not database-backed policy proofs.
- The tests claim a broad table/operation matrix, but the inspected code does not show setup of isolated Alpha/Beta users, verified JWTs, fixture ownership, or cleanup.

Impact:
Passing these tests would not, by itself, prove real cross-tenant RLS isolation. Tests can pass without reaching a live database or without exercising authenticated tenant-specific claims.

Required direction:
Create an isolated test project/database fixture with two real Auth users and distinct server-issued tenant claims. Execute SELECT/INSERT/UPDATE/DELETE as each user using their JWT (never service_role), verify both visible rows and denied writes, and fail the suite if the DB is unavailable rather than silently returning. Keep destructive fixtures isolated and reset deterministically.

### A15-I1-DB-04 — State table ownership and RLS are not established by repository schema evidence
**Severity: P0 evidence gap**

Files:
- `src/core/execution/state-manager.ts`
- schema/migration inventory inspected in this branch

Evidence:
- `StateManager` reads and writes `zoon_states`, and finalizes into `zoon_sessions`.
- The inspected repository schema/migration paths did not establish authoritative CREATE TABLE, ownership constraints, or RLS policies for these tables.
- The route/state-manager audit already identified reads keyed only by `session_id` and upserts with conflict target `session_id`.

Impact:
Without verified ownership constraints and RLS, the state-manager's cross-user session risk remains uncontained at the database layer. This audit cannot conclude whether the tables exist or how they are configured in the connected Remony project or any future Zoon project.

Required direction:
Treat schema state as UNKNOWN until the dedicated Zoon database is inspected. Before enabling session persistence, define owner principal + tenant/project columns, enforce foreign keys and unique ownership semantics, add RLS for authenticated access, and test cross-user session access using real JWT sessions. Do not modify the currently connected Remony database.

### A15-I1-DB-05 — Binding persistence silently degrades to process-local state
**Severity: P1**

File:
- `src/core/phase2/supabase-binding-store.ts`

Evidence:
- The store prefers `supabaseAdmin || supabase`.
- If insert fails or throws, it logs a warning and writes the binding to `memoryStore`.
- If no DB client is configured, it also writes to `memoryStore`.
- The store maintains process-local `memoryStore` and `inFlightBindings` Maps.
- This fallback is incompatible with a claim that binding/idempotency state is durable and shared across workers.

Impact:
A binding may appear successfully saved in one process while being absent in other processes or after restart. Duplicate binding prevention and lifecycle state can diverge across instances. For security-critical binding state, persistence failure must not silently degrade to local success.

Required direction:
Use explicit test-only memory adapters. In production, persistence failure must throw and deny execution. Enforce unique (tenant_id, idempotency_key) in the database and perform atomic transitions with checked affected-row counts. Never mark a binding durable unless the DB confirms it.

### A15-I1-DB-06 — Binding store atomic transition contract is not proven by a database transaction
**Severity: P1**

File:
- `src/core/phase2/supabase-binding-store.ts`

Evidence:
- The inspected implementation loads the current binding, checks its status in application code, and then performs an update filtered by binding ID and tenant ID.
- The inspected update path does not visibly include the required prior status in the database UPDATE predicate or verify returned affected-row count.
- The memory fallback can also satisfy local transitions without a database claim.

Impact:
A read-then-write check is not an atomic compare-and-swap across concurrent processes. Two workers may observe the same prior status before either update completes.

Required direction:
Implement the transition in a database function or one conditional UPDATE with `WHERE binding_id = ? AND tenant_id = ? AND status = ? RETURNING ...`. Require exactly one affected row. No fallback to memory outside tests.

## 3. Important distinction: source evidence versus deployed database state

- This audit reads repository SQL and TypeScript only.
- It does not inspect or modify the currently connected Remony database.
- It does not prove whether the SQL files have been applied to any database.
- It does not prove whether a future independent Zoon Supabase project exists.
- The absence of a migration in the inspected repository paths is an evidence gap, not proof that a remote table/policy is absent.

## 4. Required database security baseline for independent Zoon

1. Dedicated Zoon Supabase project and isolated credentials.
2. Canonical `zoon_users`, `zoon_organizations`, `zoon_organization_memberships`, `zoon_projects`, and `zoon_project_memberships` model (subject to final schema design).
3. Tenant/project authorization derived from server-controlled identity and canonical membership—not user-editable metadata or request-body values.
4. Explicit ownership columns and RLS for sessions, runs, tasks, bindings, artifacts, approvals, connectors, and audit records.
5. Server-only service-role access behind narrow repositories; never expose a generic admin client to domain handlers.
6. Durable execution/idempotency/approval/revocation records with database constraints and atomic transitions.
7. Fail-closed production behavior on DB errors; memory adapters only in explicit test/development mode.
8. Real JWT-backed two-tenant negative test suite, plus service-role bypass tests that verify privileged code performs its own authorization.

## 5. Recommended remediation order

1. Remove Zoon service-role fallback from generic Supabase base configuration.
2. Remove `user_metadata` from tenant RLS policies and define canonical membership enforcement.
3. Establish authoritative schema/RLS for session and workflow execution records in the independent Zoon project.
4. Make binding persistence fail closed and transitions truly atomic.
5. Replace simulated RLS tests with real JWT-backed integration tests.
6. Run all DB acceptance tests only against a dedicated isolated Zoon test project after explicit project setup approval.

## 6. Acceptance gates

- No generic Supabase client can consume a Zoon service-role key.
- All Zoon privileged DB access is explicit, server-only, and scope-checked.
- RLS never trusts user-editable metadata as tenant authority.
- Every tenant-scoped table has verified ownership and RLS policies.
- Session records cannot be read or mutated cross-user or cross-tenant.
- Binding insert/transition/idempotency is durable, atomic, and concurrency-safe.
- DB unavailability causes production execution to deny, not fall back to local memory.
- RLS tests authenticate real users and prove both positive and negative access cases.
- Test suite fails loudly when database fixtures are unavailable.

## 7. Change and validation statement

- Documentation only.
- No SQL executed.
- No application source files modified.
- No Supabase project, database, schema, RLS, migration, or data changed.
- No secrets, keys, environment variables, or credentials accessed or changed.
- No tests, build, CI, or runtime execution performed.
- No branch merge or deployment performed.
