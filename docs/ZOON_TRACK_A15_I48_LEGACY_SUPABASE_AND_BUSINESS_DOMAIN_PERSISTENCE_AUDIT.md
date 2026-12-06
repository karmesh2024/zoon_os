# ZOON TRACK A15-I48 — Legacy Supabase Client and Business-Domain Persistence Boundary Audit

**Status:** Targeted source audit recorded; no runtime remediation in this phase  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline:** `f716e92a509f6bb1c18e7bc82e4e7d7490c9e1e4`  
**Scope:** Generic Supabase clients, legacy business-domain persistence, and agent-registry tenant filtering.

## 1. Executive result

The repository currently contains two materially different persistence worlds:
1. Zoon-specific Supabase configuration/client modules, which correctly reject generic credential fallback in their dedicated path.
2. Legacy generic Supabase modules and business-domain adapters that still reference the former application data model, or simulate persistence in process memory/local storage/files.

The existence of the dedicated Zoon client does not prove all Zoon consumers have migrated to it. The current source tree still exposes a generic service-role alias and a database-backed agent registry that imports it. The Business Domain service itself defaults to a JSON/local storage adapter, not the file named as a production Supabase adapter.

This is a targeted source audit, not a complete repository-wide import graph. No runtime code, SQL, migrations, DB, environment, credentials, provider settings, or saved connections were changed.

## 2. Findings

### I48-F1 — Generic Supabase module still aliases a service-role client as both admin and Prisma

Evidence:
- `src/lib/supabase/base.ts` reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and chooses `SUPABASE_SERVICE_ROLE_KEY || ZOON_SUPABASE_SERVICE_ROLE_KEY`.
- `src/lib/supabase.ts` exports `supabaseAdmin = supabaseServiceRole || supabase` and `prisma = supabaseServiceRole || supabase`.
- `src/lib/supabase/admin.ts` falls back from Zoon-specific URL/key variables to generic variables.
- `src/lib/supabaseAdmin.ts` creates another privileged client using only generic Supabase URL and service-role variables.
- `src/lib/supabase/client.ts` and `src/lib/supabase/server.ts` use generic public Supabase environment variables.

Impact:
- Generic URL/key pairing is ambiguous when Remony and Zoon environments coexist.
- The `prisma` export is not Prisma; it is a Supabase client alias. This is a misleading compatibility surface and has already contributed to persistence API confusion.
- Any Zoon code importing these generic modules can accidentally bind to the wrong project or obtain service-role authority from a generic variable.

Required disposition:
- Keep legacy Remony clients explicitly named and outside Zoon domain imports.
- Route Zoon code exclusively through `zoon-config.ts`, `zoon-admin.ts`, and future Zoon-specific user-scoped clients.
- Remove the false `prisma` alias after all consumers are migrated; do not replace it with a direct Prisma client until the approved repository/schema boundary exists.
- Enforce static import restrictions for Zoon domain/core modules and add tests that generic variables cannot initialize Zoon clients.

### I48-F2 — Zoon agent registry uses the generic privileged client and reads all active agents before in-process tenant filtering

Evidence:
- `src/core/phase2/supabase-agent-registry.ts` imports `supabase` and `supabaseAdmin` from `src/lib/supabase.ts`.
- Its constructor selects `customClient || supabaseAdmin || supabase`.
- `resolveEligibleAgents` queries `zoon_agents` with `.eq('is_active', true)` and does not add a tenant predicate to the database query.
- It subsequently compares the request's `query.tenantContext.tenant_id` against each row's `allowed_tenant_scopes` in application memory.
- Empty scope arrays are converted to `['default_tenant']`; the eligibility check accepts a row when its scopes include the request tenant, `*`, **or `default_tenant`**.
- `EligibleAgentQuery.tenantContext` is a normal TypeScript `TenantContext`, not proof that a server-side factory authenticated the tenant membership.

Impact:
- A privileged global query loads all active registry rows before tenant filtering.
- A row carrying `default_tenant` can pass the tenant match for arbitrary request tenant IDs under the current predicate.
- Caller-constructed tenant context and in-memory filtering are not a canonical tenant authorization boundary.
- The registry may be querying the wrong Supabase project because it is wired to the generic client.

Required disposition:
- Keep this registry disabled or fail-closed for production execution until migrated.
- Use a Zoon-specific repository with immutable server-created ExecutionContext and a mandatory database-level tenant/organization scope predicate.
- Remove the unconditional `default_tenant` acceptance path. If a genuinely global system agent is required, represent it as an explicit system-owned scope with a separate authorization rule; do not treat it as a tenant wildcard.
- Add two-tenant integration tests proving the database query itself cannot retrieve another tenant's rows.

### I48-F3 — Business Domain service defaults to JSON/local storage, not the Supabase adapter

Evidence:
- `src/services/business-domain-service.ts` initializes its static repository as `new JsonBusinessDomainRepository()`.
- The service exposes `setRepository`, but the inspected default path does not instantiate `SupabaseBusinessDomainRepository`.
- `JsonBusinessDomainRepository` stores in browser `localStorage`, and on the server writes a local JSON file under `ZOON_STORE_PATH` or the process `data` directory.
- The browser save path also sends a POST to `/api/business-domains`; prior containment work has left this endpoint fail-closed pending canonical authority, so this call is not proof of durable backend persistence.

Impact:
- Business Domain UI/service state is development/demo persistence unless a different repository is explicitly injected at runtime.
- Browser local storage and local files do not provide multi-instance consistency, transactional concurrency, backup/recovery, or tenant security.
- A successful local save must not be represented as durable production persistence.

Required disposition:
- Label JSON/local storage adapters as development-only and keep them out of production configuration.
- Introduce a Zoon-owned Business Domain repository only after B1/B2 identity and schema approval.
- Use tenant-scoped server-side APIs and DB predicates; do not let the desktop/browser write directly to a privileged database client.
- Add deployment configuration that fails startup if a production environment is configured with a development repository.

### I48-F4 — The class named SupabaseBusinessDomainRepository is a process-global Map simulation, not a Supabase repository

Evidence:
- `src/services/supabase-business-domain-repository.ts` imports only the repository interface/types and does not import or call Supabase.
- It stores data in a static `globalStorage: StorePayload | null`.
- It uses a constructor default tenant `cmp-alnoor-hospital` and a mutable `setTenantContext(tenantId)`.
- Its comments describe tenant filtering and RLS simulation, but all filtering/validation is application code over the global in-memory object.
- `validatePayloadTenantIsolation` checks domain `company_id` fields; it does not prove a trusted caller context or validate ownership for every nested collection.
- Its `executeTransaction` is a clone-and-merge operation in memory, not a database transaction.

Impact:
- The class name and production-oriented comments overstate its persistence/security properties.
- The static store is process-local and is lost on restart; separate app instances do not share durable state.
- The mutable tenant selector is not an authorization primitive.

Required disposition:
- Rename/reclassify it as a development simulation or retire it.
- Do not configure it as a production repository.
- Replace it with a real transactional repository using server-created context, owner-scoped predicates, DB constraints and RLS where appropriate.

### I48-F5 — Semantic-memory and tenant-guard prototypes are not production tenant authority

Evidence:
- `src/core/phase2/tenant-guard.ts` validates non-empty tenant/company IDs and compares ownership, but does not establish identity or membership provenance.
- `TenantContext` in `src/core/phase2/tenant-contracts.ts` is a plain TypeScript interface.
- `src/core/phase2/semantic-memory-repository.ts` uses a process-global Map and accepts that caller-supplied context for operations.

Impact:
- These guards are useful defensive checks within a trusted call chain, but they cannot authenticate the tenant or replace canonical authorization.
- The store is non-durable and unsuitable as production memory persistence.

Required disposition:
- Keep these modules explicitly prototype-only until the I38 ExecutionContext factory is implemented.
- Require the factory output at repository boundaries and move persistence to tenant-scoped durable repositories in B2+.

## 3. Positive controls retained

- `src/lib/supabase/zoon-config.ts` accepts only `NEXT_PUBLIC_ZOON_SUPABASE_URL` and `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY`; it validates URL shape and HTTPS outside localhost.
- `src/lib/supabase/zoon-admin.ts` is server-only and accepts only `ZOON_SUPABASE_SERVICE_ROLE_KEY`; it does not fall back to generic service-role credentials.
- `zoon-config.test.ts` and `zoon-admin.test.ts` contain tests for rejecting generic credential fallback. Their presence is not evidence that they were run in this audit.

These modules are the correct direction and should become the only Supabase configuration path for Zoon.

## 4. Recommended implementation order

1. Finish the repository-wide AST import/persistence census locally and classify every generic Supabase consumer as legacy Remony, Zoon, or test-only.
2. Migrate Zoon agent registry away from generic clients; fail closed until canonical tenant authority exists.
3. Remove `default_tenant` as an implicit wildcard and add database-level tenant predicates.
4. Mark JSON/localStorage/file and global Map repositories as development-only; add production startup guards.
5. Implement the first canonical identity vertical slice after B1/B2 approval, then migrate Business Domain and semantic memory to durable repositories.
6. Add real two-tenant PostgreSQL integration tests, plus restart/multi-instance tests for durable persistence.
7. Update I46 B0 ledger only after local scanner, strict boundary checks, tests, typecheck, build, and credential-owner actions have verifiable evidence.

## 5. Verification and limitations

- Reviewed the named source files at the stated branch baseline.
- No full AST scanner was executed; no exhaustive import graph is claimed.
- No tests, lint, typecheck, build, or CI workflow was executed in I48.
- No runtime source, SQL, migration, DB, Supabase/Neon project, environment variable, saved connection, secret, or credential was changed.
- No merge or deployment occurred.
- These are source-level findings; production conclusions require local verification and integration tests.

## 6. Gate decision

B0 remains OPEN. The generic Supabase compatibility surface and non-durable Business Domain persistence are additional blockers for declaring Zoon independent and production-ready. Do not apply migrations or schema changes to Remony. Create the independent Zoon database only after B0 evidence is complete and the user explicitly approves B1.
