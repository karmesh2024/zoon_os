# B3-01H — Legacy Connection and Database Administration Boundary Audit

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** PARTIAL SOURCE AUDIT — IMPLEMENTATION OPEN  
**Parent:** B3-01A administrative client inventory; B3-01G independent-state baseline; MC-01A runtime authority review.

## 1. Binding architecture decision

The independent Zoon platform has no operational relationship with Remony. No Remony user, customer, organization, tenant, project, role, session, credential, connection, or data may be used as Zoon authority or runtime data.

This is stronger than a no-migration rule. Zoon runtime must not be able to select Remony through generic environment variables, generic Supabase clients, legacy cookie namespaces, or default connection aliases.

Code concepts may be retained only after their identity, configuration, persistence, and runtime dependencies are separated from Remony.

Neon remains a testing connection only. It is not an identity store, production platform database, or customer runtime.

## 2. Newly verified source findings

### 2.1 Database connection resolver

File: `src/lib/database/resolve-server-dsn.ts`

- Uses the Zoon-specific admin adapter to read `zoon_database_connections`.
- Defaults a missing connection ID to `supabase_primary`.
- Resolves `supabase_primary` from `ZOON_SUPABASE_DATABASE_URL`.
- Resolves `neon_test_db` from `NEON_TEST_DATABASE_URL` or `NEON_DATABASE_URL`.
- Performs secret-store migration and database metadata updates while resolving a connection. Therefore a function that appears to be a read/resolve operation can cause writes.
- For non-system connection IDs, it may migrate a stored custom DSN into the secret provider and update the connection row.

Decision:
- Remove the implicit `supabase_primary` default from Zoon runtime paths.
- Replace generic system aliases with explicit, documented Zoon-owned connection identities.
- Keep Neon explicitly test-only and prevent it from being selected as a production identity/control-plane database.
- Separate pure secret resolution from any one-time migration command; reads must not silently mutate connection records.
- No actual environment value was inspected, and no connection was opened by this source review.

### 2.2 Database APIs

Inspected:
- `src/app/api/admin/database/connections/route.ts`
- `src/app/api/admin/database/catalog/route.ts`
- `src/app/api/admin/database/connectors/test/route.ts`
- `src/app/api/admin/database/query/route.ts`

Findings:
- These routes use `authorizeDatabaseAdmin`, which depends on the transitional `admins` table lookup.
- Catalog, connector-test, and query routes use `supabase_primary` as a fallback connection ID.
- Connector test labels `supabase_primary` as “Supabase Production ERP Database (الرئيسية)”.
- The connections POST accepts `projectId` and `organizationId` from the request body and persists them as scope metadata; this is not a substitute for deriving authorized ownership and membership on the server.
- The catalog POST source references `supabaseServiceRole` without importing it in the inspected file, while the same file imports `getSupabaseAdmin`. This is a likely implementation defect and must be confirmed by local typecheck/build before correction.
- The connections resolver's one-time secret migration is a write side effect inside a resolver used by read and test flows.

Decision:
- Keep all database-connection APIs unavailable to non-authorized callers until they use canonical platform permissions.
- Introduce a narrow permission such as `platform.database_connections.manage` only after the role/permission matrix is approved and seeded.
- Derive platform/project/organization scope from canonical server-side identity and membership, never request-supplied IDs alone.
- Separate platform-owned infrastructure connections from future organization/customer-owned connections.
- Add route tests for unauthenticated, non-platform operator, missing permission, suspended/revoked operator, forged scope IDs, unknown connection IDs, and test-only connection restrictions.

### 2.3 Generic Supabase clients

The earlier B3-01A inventory remains valid:
- `src/lib/supabase/zoon-admin.ts` is the explicit Zoon privileged adapter.
- `src/lib/supabase/admin.ts` still falls back to generic Supabase variables.
- `src/lib/supabaseAdmin.ts` uses generic Supabase URL and service-role variables.
- `src/lib/supabase/base.ts` constructs a generic client and a generic service-role client.
- `src/lib/supabase.ts` re-exports compatibility aliases including `supabaseAdmin` and `prisma`.

No deletion is authorized until all direct and indirect callers are classified. However, no new Zoon Control Plane or Customer Runtime code may import these generic privileged clients.

## 3. Security and architecture implications

1. A default connection alias can accidentally select an unintended database even when the Zoon Auth and identity schema are independent.
2. A service-role client can bypass RLS; it must never be treated as a general-purpose database adapter.
3. A user-authenticated legacy tenant client is still not a Zoon identity client and must remain outside the new Zoon runtime.
4. Database connection administration is a platform capability, not a legacy admin-table capability.
5. Customer database connections must be owned by a canonical Zoon organization/tenant relationship, with authorization derived from that relationship. The publisher/vendor must not gain automatic customer data access.

## 4. Required implementation sequence

1. Complete the repository-wide import/call-site census for generic Supabase clients, aliases, environment variables, old admin helpers, and database connection routes.
2. Remove `supabase_primary` as an implicit fallback from Zoon routes and UI defaults; explicitly classify any retained Zoon-owned infrastructure connection.
3. Separate secret resolution from secret migration; provide a controlled, audited migration operation if still needed.
4. Replace `authorizeDatabaseAdmin` with canonical exact platform permission checks and route-level adversarial tests.
5. Replace request-supplied project/organization ownership with server-derived canonical scope.
6. Fix and test the catalog metadata write path, including its client import and authorization.
7. Prove that no Zoon runtime route can select Remony through generic environment variables, cookies, connection aliases, or clients.
8. Only then enable the Mother Core database-connection panel.

## 5. Evidence limits and non-actions

- This is a source-level review of the named files on the branch, not a repository-wide proof.
- No environment values, passwords, DSNs, tokens, or connection strings were read or printed.
- No Remony or Neon database was accessed.
- No database writes, secret migrations, SQL, grants, revokes, or provider changes were performed.
- No tests, typecheck, lint, or build were run in this review.
- No runtime endpoint was called.
- No merge to main or deployment occurred.

**Conclusion:** The Zoon-specific identity and admin adapters are useful foundations, but the database-connection subsystem still contains legacy production naming, implicit defaults, transitional admin authorization, and resolver-side mutation. These must be corrected before the subsystem can be considered part of the independent Zoon Control Plane.


## 6. UI and secret-provider follow-up

Additional inspected files:
- `src/components/zoon-os/admin/DatabaseConnectorsTab.tsx`
- `src/components/zoon-os/admin/DatabaseCatalogModal.tsx`
- `src/lib/database/connection-secret-provider.ts`

New findings:
- The connector UI initializes `selectedConnectionId` to `supabase_primary`.
- Its default form name is “Supabase Production ERP Database (الرئيسية)”.
- It contains a preset action that explicitly selects `supabase_primary` and triggers catalog loading.
- The catalog modal also defaults its `connectionId` prop to `supabase_primary`.
- Therefore the legacy production alias is not merely a server fallback; it is embedded in the visible user workflow and initial UI state.
- The connection secret provider is explicitly development-only: it rejects production, requires `ZOON_SECRET_PROVIDER=local-development` and a 32-byte base64 key, and stores encrypted ciphertext in Zoon tables through the Zoon admin client. This is a useful low-cost development adapter, not a production key-management solution.

Additional decisions:
- Remove the production ERP label and preset from the Zoon UI rather than merely renaming it.
- Make the connection selector start with no selected connection (or a clearly designated Zoon-owned internal connection once one is approved); do not silently load a database on mount.
- Keep Neon selectable only in an explicitly marked test context, and ensure it cannot be saved or represented as a customer production connection by accident.
- Retain the local AES-256-GCM provider only for development/test. Before production connection-secret storage, implement a provider backed by an approved external key-management boundary or customer-held key design, with key rotation/recovery and backup/restore procedures.
- Do not claim the local provider is secure for production merely because ciphertext is stored in Postgres.

## 7. Updated evidence limits

The UI and secret-provider findings are source-level only. No browser UI was launched, no API was called, no local test/build was run, and no secret or database connection was accessed.
