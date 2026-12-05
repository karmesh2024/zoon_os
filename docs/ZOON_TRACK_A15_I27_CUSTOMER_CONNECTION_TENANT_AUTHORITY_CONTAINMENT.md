# ZOON Track A15-I27 — Customer Connection Tenant Authority Containment

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **CUSTOMER DATABASE DSN PATH FAIL-CLOSED / ODOO CLIENT SIMULATION DISABLED**
Execution class: **Targeted security containment; no database migration or live connection**

## 1. Scope

This pass continued I26 by reviewing the actual Business Domain Customer Connection Studio and its server endpoints. The review found that the platform-admin saved-connection endpoint was not a safe substitute for a customer-owned connection API.

## 2. Critical finding: platform-admin connection storage is not customer tenant storage

The existing `POST /api/admin/database/connections` route:
- authorizes a Zoon database administrator;
- accepts an optional project scope;
- defaults a connection without project scope to `PLATFORM_ADMIN`;
- does not prove the current customer tenant owns the requested connection.

Therefore, sending a customer's DSN to this route would incorrectly place a customer secret in the platform-admin connection namespace. The previous client contract correction in I26 was not sufficient to establish customer ownership.

## 3. Changes applied

### `src/domains/bd-connect/CustomerConnectionStudio.tsx`

- Added a fail-closed `requireTenantConnectionAuthority()` guard.
- Database connection testing now stops before sending a DSN or connection ID to the platform-admin database test API.
- Creating a PostgreSQL customer connection is blocked before the client-side `CustomerConnectionService` can persist the DSN-bearing endpoint to localStorage.
- Editing a PostgreSQL connection is blocked before local mutation.
- Approval of a PostgreSQL connection request is blocked before approval state changes.
- Error messages explain that a tenant-authorized server API and tenant-isolated secret storage are prerequisites.

This deliberately disables the affected customer-database workflow until the correct ownership model exists. It avoids silently saving customer credentials in a global administrative namespace or browser storage.

### `src/domains/bd-connect/odoo-connector-service.ts`

- Disabled the browser-side Odoo test path.
- Removed simulated successful authentication, fabricated fallback UID, and synthetic random row counts from the test result.
- The function returns `ODOO_SERVER_SIDE_CONNECTOR_REQUIRED` without making a network request or transmitting the API key.

### `src/domains/bd-connect/__tests__/odoo-connector-service.test.ts`

- Replaced the former test that expected simulated success.
- Added an assertion that the browser connector returns failure and performs no fetch.

## 4. Remaining architectural requirements

Before re-enabling Customer Connection Studio database or Odoo operations, implement:

1. A tenant-authenticated API that derives organization and tenant ownership from verified canonical membership, never from a caller-selected tenant ID alone.
2. A dedicated customer connection record with immutable tenant/project ownership and an opaque secret reference.
3. Secret encryption/storage scoped to the customer connection, with no DSN returned to the browser.
4. Authorization checks on test, catalog, query, update, revoke and delete operations.
5. SSRF protections for ERP/HTTP connectors: protocol/host policy, private/link-local address blocking, redirect revalidation, DNS rebinding protection, and egress controls.
6. Durable audit events and cross-tenant negative tests.
7. Removal of localStorage as the authority for customer connections and approval decisions.

The current `CustomerConnectionService` remains a localStorage-backed prototype for non-database UI state. It is not a production persistence or authorization authority.

## 5. Verification

- Re-fetched the edited files from the Track A branch after commits.
- Confirmed the Customer Connection Studio no longer contains the `customUrl` request path.
- Confirmed PostgreSQL customer connection create/edit/test/approval stops before writing DSN data to localStorage or calling the platform-admin connection endpoint.
- Confirmed the Odoo test method returns a fail-closed error and makes no fetch call by implementation; the corresponding test was updated but not executed.
- No tests, typecheck, lint, build, or runtime integration tests were executed.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 6. B0 status

B0 remains **OPEN**. I27 is containment, not completion. Canonical identity/membership, tenant-scoped connection repositories, RLS proof, secure server-side connector execution, worker and memory isolation, credential rotation/provider audit, and full automated verification remain outstanding.

## 7. Next step

Implement the canonical tenant-scoped Customer Connection data contract and API only after canonical organization/tenant membership and immutable execution authority are available. Keep these UI actions disabled until then.
