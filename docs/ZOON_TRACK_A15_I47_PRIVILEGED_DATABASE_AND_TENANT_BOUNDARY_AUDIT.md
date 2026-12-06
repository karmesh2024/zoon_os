# ZOON TRACK A15-I47 — Privileged Database, Configuration, and Tenant-Context Boundary Audit

**Status:** Source-reviewed findings recorded; remediation not implemented  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit baseline:** `66ae0cf34f288a2be4f680d40415970e80c96e6a`  
**Scope:** Database connection administration and query execution, privileged configuration writes, legacy Supabase client boundary, and semantic-memory tenant context.

## 1. Executive result

I47 reviewed selected privileged routes and repositories after the I37 direct-side-effect containment. It found that some paths are intentionally limited to active Zoon platform administrators, but they are not yet canonical organization/project/tenant authorization boundaries. Other paths retain legacy global-client or caller-constructed tenant-context patterns.

This is a targeted source audit, not an exhaustive proof of every write path. No runtime source files, SQL, migrations, database, environment, credentials, or provider settings were changed in I47.

## 2. Findings

### I47-F1 — Database connection administration is platform-admin-only, not tenant-scoped

Evidence:
- `src/lib/database/require-database-admin.ts` authenticates the request through `getCurrentUserId` and checks an active row through `getCurrentAdminId`.
- `src/lib/auth/get-current-user.ts` resolves that row from `admins` using only `user_id` and `is_active`; the helper does not resolve organization/project membership or granular Mother Core permissions.
- `src/app/api/admin/database/connections/route.ts` accepts project and organization identifiers from request data/query parameters and uses them for display/scoping, but the authorization helper itself does not prove membership in those scopes.
- `src/lib/database/resolve-server-dsn.ts` resolves a saved connection using only its opaque `connectionId`; it has no tenant/project authorization argument.

Impact:
- The current boundary can be treated only as a transitional global platform-admin boundary.
- It must not be reused as the authorization model for organization administrators, customer tenants, Business Domain users, or runtime connector access.
- A project ID in a request is a selector, not proof of project ownership.

Required disposition:
- Keep these routes restricted to explicitly authorized platform operators until canonical Mother Core operator permissions exist.
- For tenant-owned connections, introduce a separate repository/API that resolves ownership from immutable server-side context and enforces organization/project/tenant predicates on every operation.
- Bind connection lookup to owner scope, not just a globally unique caller-supplied ID.

### I47-F2 — Connection secret persistence and metadata mutation are not one atomic operation

Evidence:
- `POST /api/admin/database/connections` stores a new secret first, then upserts connection metadata, then attempts to delete the previous secret.
- The previous-secret deletion failure is swallowed.
- `DELETE /api/admin/database/connections` deletes metadata first, then deletes the secret; a secret deletion failure can leave an orphaned secret after the route returns an error.
- The metadata upsert uses `connection_id` as the conflict key.

Impact:
- Secret-store and metadata state can diverge on partial failures or concurrent requests.
- A connection ID is not itself a tenant boundary.
- The existing project-scope mismatch check is not a substitute for an owner-scoped update predicate or a transactional lifecycle.

Required disposition:
- Use an explicit connection ownership record and compare-and-swap/version checks.
- Add durable lifecycle states/outbox or compensating cleanup for secret create/replace/delete.
- Add concurrency and failure-injection tests before restoring tenant-owned connection mutations.

### I47-F3 — SQL read-only enforcement has a useful database transaction guard, but still needs least-privilege credentials and scope limits

Evidence:
- `src/app/api/admin/database/query/route.ts` accepts SQL and calls `executeReadOnly`.
- `src/core/database/adapters/postgres-adapter.ts` strips comments, applies a SELECT-oriented lexical check, rejects multiple statements and a list of mutation keywords, then runs the query inside `BEGIN READ ONLY` with a statement timeout.
- The route resolves the DSN by saved connection ID and returns catalog/query results to the authorized database administrator.

Impact:
- PostgreSQL's read-only transaction is a meaningful second line of defense against ordinary database writes, stronger than the lexical filter alone.
- It does not establish that the credential itself is read-only, that only approved schemas/tables are visible, or that all callable database functions/extensions are harmless.
- The catalog API currently enumerates public tables and fields for the selected database; it is a privileged administrative capability, not a customer-facing data connector contract.

Required disposition:
- Use a dedicated database role with SELECT-only grants and narrowly scoped schema/table access for query tooling.
- Keep query tooling platform-admin-only; never expose arbitrary SQL to tenant users or agents.
- For customer data, use approved connector operations with allowlisted entities/columns, parameterized predicates, bounded results, and tenant-specific credentials.
- Add tests for CTEs, comments, multiple statements, SELECT INTO, function calls, schema visibility, timeout, and attempted writes against a real disposable PostgreSQL instance.

### I47-F4 — Agent role/style configuration writes are global and can partially succeed

Evidence:
- `src/app/api/admin/agent-config/route.ts` uses the global `authorizeDatabaseAdmin` gate.
- Role policies are upserted on `role_key`; styles are upserted on `style_key`; few-shot examples are upserted in a loop.
- The route does not attach organization/project ownership predicates or a canonical policy scope.
- Multi-row role/example writes are performed as separate operations rather than one transaction.

Impact:
- This is a platform-global configuration API under the transitional platform-admin gate, not a tenant customization API.
- If organization-specific policy customization is later enabled through this route, key collisions and partial writes could overwrite or mix policy data.

Required disposition:
- Explicitly classify this endpoint as platform-global configuration and keep it unavailable to tenant administrators.
- If per-organization or per-project policy overrides are required, create separate versioned policy records with owner scope, immutable execution-context authorization, and atomic publication.
- Validate payloads and policy invariants server-side; do not treat client-provided role/tool policy as authority.

### I47-F5 — Generic Supabase base client still permits ambiguous project/credential pairing

Evidence:
- `src/lib/supabase/base.ts` reads generic `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- It also selects `SUPABASE_SERVICE_ROLE_KEY || ZOON_SUPABASE_SERVICE_ROLE_KEY` for a service-role client.
- The dedicated `src/lib/supabase/zoon-admin.ts` correctly uses Zoon-specific URL resolution and only `ZOON_SUPABASE_SERVICE_ROLE_KEY`.

Impact:
- The dedicated Zoon admin client is the correct direction, but the legacy base module remains a potential cross-project credential-pairing path for imports that use it.
- Its presence means the repository cannot yet claim a complete Remony/Zoon configuration boundary.

Required disposition:
- Complete the import/callsite census and migrate Zoon server consumers to Zoon-specific clients.
- Remove generic service-role fallback from Zoon execution paths; make Remony clients explicit and separately named where they legitimately remain.
- Add a static boundary rule that rejects imports of generic legacy Supabase modules from Zoon domains.

### I47-F6 — Semantic-memory tenant guard validates shape, not trusted provenance

Evidence:
- `src/core/phase2/tenant-guard.ts` checks that `tenant_id` and `company_id` are non-empty.
- `src/core/phase2/semantic-memory-repository.ts` accepts a `TenantContext` object and stores its IDs/role/actor fields.
- The context is a normal TypeScript interface and can be constructed by an ordinary caller; the guard does not verify membership, signed provenance, or an opaque server-created execution context.

Impact:
- The guard provides useful defensive validation and cross-tenant comparison once a trusted context exists.
- It does not create that trust. A caller able to construct a context can claim another tenant ID.
- The in-memory Map is also process-local and non-durable, so it is not a production repository.

Required disposition:
- Keep this repository as a prototype only.
- Replace caller-constructible authority with the approved server-only opaque ExecutionContext factory, then use durable tenant-scoped repositories and database policies.
- Do not infer production tenant isolation from the presence of `withTenantGuard`.

## 3. Current containment and architecture status

- I33 queue processing remains fail-closed before queue reads/writes.
- I37 direct memory/state/webhook mutation entrypoints remain fail-closed pending canonical authority.
- I38 ExecutionContext remains a contract/design gate, not a complete runtime factory.
- I39 physical identity schema/RLS/grants remains design evidence, not an applied independent database schema.
- I40 repository and authorization dependency reconciliation remains a blueprint, not deployed authority.
- I46 B0 evidence ledger remains OPEN pending local scanner, boundary checks, tests, typecheck, build, credential rotation/provider review, and remaining owner actions.

## 4. Recommended implementation order

1. Finish local AST persistence census and strict database-boundary checks.
2. Classify every remaining generic Supabase import as Remony-only, Zoon-only, or intentionally shared; eliminate ambiguous service-role selection.
3. Keep database connection/query administration restricted to platform operators; do not repurpose it as customer connector access.
4. Implement canonical operator permission checks and opaque ExecutionContext factory against the independent Zoon identity schema after B1/B2 approval.
5. Design tenant-owned connector/secret records separately from platform database administration.
6. Add real PostgreSQL integration tests for read-only roles, ownership predicates, secret lifecycle failure recovery, and two-tenant isolation.
7. Reconcile the new findings with the I46 closure ledger after local verification.

## 5. Verification and limitations

- Source files were fetched and reviewed at the stated branch baseline.
- No tests, scanner, typecheck, lint, build, or workflow run was executed as part of I47.
- No runtime source code or SQL was modified.
- No Supabase project, Remony database, Neon database, environment variable, saved connection, secret, or credential was changed.
- No merge or deployment was performed.
- Findings are source-level observations and require local verification plus integration tests before closure.

## 6. Next gate

B0 remains OPEN. Do not create or migrate a live database until the local verification evidence and credential-owner actions are complete and the user explicitly approves B1. Never apply Zoon schema changes to Remony.
