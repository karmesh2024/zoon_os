# ZOON Track A15-I25 — Desktop and Background Worker Dependency Boundary Audit

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **TARGETED WORKER FIX APPLIED / DESKTOP AND WORKER ROOTS ADDED TO STATIC GUARD / LEGACY QUEUE-MEMORY DEBT REMAINS**
Execution class: **Targeted source correction + static architecture boundary expansion**

## 1. Scope

This pass extends I24 beyond the previously guarded identity, execution, phase-2, and Mother Core service roots. It inspects selected desktop trust/persistence modules, background workers, Business Domain persistence, and the real-database query hook.

The purpose is to identify paths that could silently reintroduce generic Remony Supabase clients or mistake local mock state for durable production persistence.

## 2. Targeted correction — evaluation worker

File: `src/core/evals/eval-worker.ts`

Before:
- Constructed a Supabase client directly using `@supabase/supabase-js`.
- Read `ZOON_SUPABASE_URL` directly, which bypassed the canonical Zoon public configuration resolver.
- Supplied the Zoon service-role key at the callsite.

After:
- Imports `getSupabaseAdmin` from `@/lib/supabase/zoon-admin`.
- Obtains the privileged client through the existing server-only Zoon factory.
- The URL is now resolved by the canonical Zoon config contract and the service-role key is read only inside the server-only factory.

This removes a direct privileged-client construction from the worker. It does not prove that the worker's queue claim/update protocol is concurrency-safe or tenant-scoped; those require a separate worker authorization and lease audit.

## 3. Expanded static guard

Updated `scripts/check-zoon-db-boundary.mjs` to include:
- `src/core/desktop`
- `src/core/evals`
- `src/core/safety`
- `src/core/smith`

The existing `npm run check:zoon-boundary` command remains the entry point.

Two remaining legacy generic-client imports are explicitly allowlisted, not approved as target architecture:
- `src/core/safety/queue-processor.ts` — generic `@/lib/supabase` import.
- `src/core/smith/SupabaseMemory.ts` — generic `@/lib/supabase` import with `supabaseServiceRole || supabase` fallback.

They remain migration debt and must be removed before B0 closure. The allowlist does not make these modules secure or prove tenant isolation.

## 4. Desktop findings

Selected modules inspected:
- `mother-core-auth-bridge.ts`
- `device-identity-engine.ts`
- `desktop-file-persistence.ts`
- `desktop-workspace-storage.ts`
- `desktop-shell-bridge.ts`
- `desktop-entitlement-cache.ts`

Findings:
- These selected modules did not show a direct generic Supabase client import in the inspected source excerpts.
- Device identity, entitlement cache, workspace storage, and file persistence still rely on process-local `Map` registries in the reviewed implementations.
- Such Maps are not durable operating-system storage, secure keychain storage, or a signed offline trust store.
- The desktop shell bridge currently references mock Mother Core services in its imports; this must not be represented as a production-connected desktop authority path.
- No Tauri/Electron native IPC command allowlist or packaged application boundary was validated in this pass.

Consequently, the desktop architecture remains a prototype/contract layer for these capabilities, not a verified production desktop security boundary.

## 5. Business Domain and database query findings

- `src/services/supabase-business-domain-repository.ts` is currently an in-process static `globalStorage` implementation with a default tenant identifier; it is not a real Supabase repository or durable tenant-isolated store.
- `src/domains/bd-connect/useRealDatabaseQuery.ts` still exposes an obsolete `customUrl` option in its client-side contract and sends it in the request body, despite the server API containment work requiring a saved `connectionId`. This is a UI/API contract mismatch to remove before restoring the feature.
- The query hook's comment also refers to a generic `DATABASE_URL` fallback; the current server-side DSN resolver intentionally does not use generic `DATABASE_URL` for Zoon.

These are tracked as compatibility/UI debt; no database query was executed and no external database was contacted.

## 6. B0 impact

B0 remains **OPEN**. This pass does not close:
- canonical organization/project/tenant membership implementation;
- immutable server-created ExecutionContext and authorization enforcement;
- complete RLS policy proof against a newly approved Zoon project;
- removal of generic clients from queue processing and SMITH memory;
- durable desktop device identity, entitlement, keychain, and workspace persistence;
- native IPC command authorization and package signing;
- credential rotation and provider audit evidence;
- full test, build, and two-tenant isolation evidence.

## 7. Verification and safety record

- The evaluation worker source was updated on the Track A branch only.
- The I24 static guard was expanded to include the selected desktop and background-worker roots.
- The static guard has **not** been executed in a local repository runtime in this pass.
- No unit/integration tests, typecheck, lint, build, packaging, or desktop runtime tests were run.
- No SQL, migrations, database connections, environment files, secrets, Supabase project, Remony project, or Neon credentials were changed.
- No merge or deployment occurred.

## 8. Next sequence

1. Remove the obsolete `customUrl` client contract and align the Business Domain query UI with saved connection IDs only.
2. Migrate queue processor and SMITH memory away from generic Supabase imports through explicit server-side Zoon repositories.
3. Audit worker claim/lease atomicity, tenant ownership, retry semantics, and audit attribution.
4. Design durable desktop storage/keychain and native IPC allowlist before enabling any real device or entitlement authority.
5. Run the expanded guard, tests, typecheck, build, and cross-tenant tests in the actual working tree.
