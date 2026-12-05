# ZOON Track A15-I26 — Business Domain Database Query Contract Alignment

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **CLIENT-SIDE RAW DSN CONTRACT REMOVED / LEGACY WORKER AND MEMORY AUTHORITY DEBT RETAINED**
Execution class: **Targeted client/API contract correction; no database or worker migration**

## 1. Scope

This pass addresses the mismatch identified in I25 between the Business Domain real-database query hook and the server-side saved-connection API contract.

## 2. Changes applied

### `src/domains/bd-connect/useRealDatabaseQuery.ts`

- Removed the `customUrl` option from `UseRealDatabaseQueryOptions`.
- Removed `customUrl` from the request body sent to `POST /api/admin/database/query`.
- Removed the obsolete `DATABASE_URL` fallback wording.
- The hook now sends only `connectionId`, SQL, parameters, and row limit.

### `src/domains/bd-connect/RealDataWorkspacePanel.tsx`

- Removed the `customUrl` component prop and stopped forwarding it to the hook.
- Replaced the UI error guidance that asked users to inspect a raw DSN in `.env.local` with guidance to use the server-saved connection profile.

The server route already validates a saved `connectionId` and resolves the DSN server-side through `resolveServerDsn`; the client no longer has a raw-DSN input path through this hook/panel.

## 3. Why the queue and SMITH memory paths were not migrated here

Two legacy paths remain explicitly identified in I25:

- `src/core/safety/queue-processor.ts`
- `src/core/smith/SupabaseMemory.ts`

A mechanical replacement of their generic client with `getSupabaseAdmin()` would only change which service-role key is used. It would not establish tenant ownership, canonical project membership, immutable execution authority, or worker lease safety.

The queue processor needs a separately designed atomic claim/lease protocol with tenant-scoped job ownership, retry and stale-lease recovery, and audit attribution. SMITH memory needs a tenant/project-aware repository contract and verified execution context for every read/write. Neither authority contract is yet implemented. These paths therefore remain migration debt and must not be treated as production-safe.

## 4. Verification

- Both edited files were fetched again from the Track A branch after the commits.
- Confirmed that neither edited file contains `customUrl`.
- Confirmed that the query hook request body contains `connectionId` and does not send a DSN.
- No local tests, typecheck, lint, build, or runtime database query were executed.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 5. B0 status

B0 remains **OPEN**. This correction closes only the identified client-side raw-DSN contract mismatch. It does not close canonical identity/membership, tenant-aware repositories, RLS proof, queue lease safety, SMITH memory isolation, credential rotation/provider audit, or full automated verification.

## 6. Next required work

1. Inspect all callers of `RealDataWorkspacePanel` and ensure each supplies an intentional saved connection ID.
2. Design and implement canonical tenant/project execution context before changing queue or SMITH persistence clients.
3. Add atomic worker leasing and tenant ownership tests.
4. Add SMITH repository tests for cross-tenant denial and durable persistence.
5. Execute the boundary guard, tests, typecheck, and build in the actual working tree.
