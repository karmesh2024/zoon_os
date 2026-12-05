# ZOON Track A15-I28 — Canonical Customer Connection Contract

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **CONTRACT DEFINED / RUNTIME REMAINS FAIL-CLOSED**
Execution class: **Architecture and repository contract; no database migration or live connector execution**

## 1. Objective

Define the production contract for customer-owned external-system connections in Business Domain. This contract separates:
- Developer-published connector definitions;
- Customer-owned connection configuration;
- Customer authorization grants;
- Encrypted connection secrets;
- Server-side connector execution;
- Immutable audit evidence.

A connector being certified or available in the Developer Plane never grants it access to customer systems.

## 2. Current-state evidence

The current `CustomerConnectionService` is a browser-side prototype:
- Connections, grants and approval requests are held in process-local Maps and synchronized to localStorage.
- The service seeds demo connection and approval records at module initialization.
- `createConnection` accepts caller-provided tenant and owner IDs.
- `revokeConnection` compares a caller-provided tenant ID with the stored record.
- `updateConnection` accepts a connection ID and caller-provided tenant ID but does not enforce a tenant comparison before mutation.
- `deleteConnection` accepts only a connection ID and performs no ownership check.
- These mechanics are not canonical authorization, durable persistence, or production audit.

I27 remains the enforcement boundary: customer PostgreSQL create/edit/test/approval and browser-side Odoo testing remain disabled. I28 does not re-enable them.

## 3. Canonical authority prerequisite

Every customer-connection operation must receive a server-created, immutable execution authority produced only after:

1. Verify the Zoon Auth JWT and derive its subject.
2. Resolve active canonical organization membership.
3. Resolve active project membership and tenant membership.
4. Resolve role assignments and permissions from server-owned records.
5. Resolve the exact connection capability and requested operation.
6. Apply tenant policy and entitlement checks.
7. Create an immutable execution context with principal, organization, project, tenant, permission set, policy version and correlation ID.
8. Revalidate relevant membership/grant/revocation state immediately before external execution.

No route, repository or connector may accept `tenantId`, `organizationId`, `projectId`, `ownerId`, role, permission, or approval booleans from the browser as proof of authority. Client-supplied IDs may be selectors only; the server must prove they belong to the immutable context.

Until the canonical identity and ExecutionContext factory exist, the production adapter must reject all customer-connection mutations and external execution with a stable fail-closed error. Do not substitute `DEFAULT_ORG`, legacy `dev_projects`, `default_tenant`, localStorage, or a plain TypeScript TenantContext.

## 4. Logical data contract (not executable SQL)

### 4.1 `zoon_customer_connections`

Required logical fields:
- `id`: opaque UUID primary key.
- `organization_id`, `project_id`, `tenant_id`: immutable ownership references to canonical Zoon identity records.
- `created_by_user_id`: verified Zoon subject.
- `connector_id`, `connector_version`: pinned Developer Plane connector definition.
- `system_type`: allow-listed connector family.
- `display_name`: customer-controlled label.
- `endpoint_descriptor`: sanitized endpoint metadata; never credentials or full DSN.
- `secret_ref`: opaque reference to secret storage; never secret material.
- `allowed_entity_scopes`: server-validated allow-listed entity scopes.
- `access_mode`: READ_ONLY or READ_WRITE, with READ_ONLY as default.
- `status`: PENDING, ACTIVE, PAUSED, REVOKED, EXPIRED, or ERROR.
- `record_version`: monotonically increasing optimistic-concurrency version.
- `created_at`, `updated_at`, `revoked_at`.

Ownership columns are immutable after creation. A transfer is a separate privileged workflow with explicit audit, not an UPDATE of tenant_id.

### 4.2 `zoon_customer_connection_secrets`

- `id`, `connection_id`, `tenant_id` (ownership-enforcing references).
- `provider`, `key_version`, `ciphertext`, `nonce`, `auth_tag`, `created_at`, `rotated_at`.
- Secret material is encrypted using the provider-neutral secret interface already designed for Zoon.
- No browser, desktop renderer, ordinary authenticated role, or customer query endpoint can read this table.
- The API returns only `has_credentials` and non-sensitive credential metadata.
- A missing key, invalid tag, unsupported provider, or decryption failure is a hard failure. Never fall back to plaintext, mock credentials, or a success-shaped response.

### 4.3 `zoon_customer_connection_grants`

- `id`, `connection_id`, `tenant_id`.
- `grantee_type` and `grantee_id` (agent, capability, workflow, or service identity).
- `allowed_operations`, `allowed_entity_scopes`, `access_mode`.
- `issued_by_user_id` from verified authority, `issued_at`, `expires_at`.
- `revoked_at`, `revoked_by_user_id`, `revocation_reason`, `grant_version`.

A grant must be limited to one connection, one tenant, an explicit grantee, an explicit operation set and explicit data scopes. No wildcard tenant or implicit developer access.

### 4.4 `zoon_customer_connection_audit`

Append-only records for create, update, test, catalog, query, grant, revoke, delete, secret rotation and denied attempts:
- actor subject and authority context reference;
- organization/project/tenant/connection IDs;
- operation and decision;
- policy/grant/record versions;
- timestamp, correlation ID and safe outcome metadata.

Never store DSNs, passwords, API keys, JWTs, decrypted payloads, or full query result sets in audit records.

## 5. Server API contract

All routes are server-only and require canonical ExecutionContext. The tenant is derived from that context, not from the request body.

| Operation | Contract |
|---|---|
| List / Get | Query only within context tenant and project; return redacted metadata. |
| Create | Validate connector/version/scopes; create immutable ownership; encrypt credentials; commit record, secret reference and audit atomically. |
| Update | Allow-list mutable fields; require expected record_version; ownership remains immutable. |
| Test | Resolve secret server-side; enforce connector and egress policy; audit attempt and outcome; never expose credentials to browser. |
| Catalog | Read-only by default; use the same connection grant and scope; bound time, rows and response size. |
| Query | Explicitly authorized query capability; parameterized/read-only execution by default; never accept arbitrary DSN or arbitrary network destination from client. |
| Grant / Revoke | Customer owner/admin permission required; revoke increments grant version and invalidates cached authority. |
| Delete | Soft-delete/revoke first; secret destruction follows retention policy and is audited. |

A platform database administrator is not automatically a customer tenant owner. Platform-admin saved database connections must never be used as a substitute for customer-owned connection storage.

## 6. Connector runtime and SSRF controls

Connector execution belongs in a server-side worker/runtime, never in a browser component or desktop renderer.

For HTTP/ERP connectors:
- permit only explicitly supported schemes and ports;
- reject loopback, private, link-local, multicast, reserved and cloud metadata destinations;
- resolve and validate every DNS answer;
- pin the validated destination for the connection attempt where feasible;
- revalidate every redirect and prevent redirect-to-private-network;
- defend against DNS rebinding and mixed public/private DNS answers;
- apply egress firewall/network policy, timeouts, response-size limits and concurrency limits;
- do not forward ambient cookies, internal service credentials, or caller Authorization headers.

For database connectors:
- TLS certificate validation is mandatory;
- default to read-only transaction and bounded statement timeout;
- reject multi-statement input and unsafe statement classes;
- use per-connection least-privilege database credentials;
- disconnect in all success and error paths.

## 7. Transaction, revocation and concurrency rules

- Connection metadata, secret reference and audit event are committed atomically.
- Secret rotation creates a new version; old ciphertext is retired only after successful validation and policy-defined overlap.
- Grant revocation and connection revocation must become effective before the next connector operation; cached contexts must be revalidated.
- Mutations use optimistic concurrency or row locking to prevent lost updates.
- A connector operation rechecks connection status, grant version, expiration and current membership immediately before opening the external session.
- Retries use idempotency keys; they must not duplicate grants, audit decisions, or secret versions.

## 8. Required negative tests before enablement

1. Tenant A cannot list, get, update, test, query, revoke or delete Tenant B's connection.
2. Project A cannot access a connection owned by Project B, even within the same organization unless an explicit policy allows it.
3. A developer/connector publisher cannot read customer endpoint secrets or grant customer authorization.
4. Forged tenant/org/project/owner IDs and approval booleans in request bodies have no authority.
5. Suspended/revoked membership and expired/revoked grants deny immediately.
6. Connection ownership cannot be changed by ordinary update.
7. Secret values never appear in API responses, browser logs, audit logs, traces or error messages.
8. DNS rebinding, redirects to private IPs, IPv6 local ranges and metadata endpoints are denied.
9. Invalid ciphertext/tag, missing key and provider failure deny without plaintext fallback.
10. Concurrent update/revoke/query races cannot allow execution after revocation.
11. Browser and desktop renderer cannot call the external connector directly.
12. Database query mode rejects writes, multiple statements, unbounded reads and TLS downgrade.

## 9. Migration and UI impact

- Do not migrate demo/localStorage records as trusted customer data.
- Remove module-initialized demo connection and approval seeds before production persistence is introduced.
- Treat existing localStorage records as disposable prototype state; never auto-import them into tenant-owned tables.
- Keep the Customer Connection Studio UI visibly unavailable for operations that require server authority. Do not show a green success state for local-only persistence.
- Keep Odoo testing disabled until server-side connector runtime and SSRF controls are implemented.
- Preserve the connector catalog as read-only metadata only; certification is not authorization.

## 10. Implementation order

1. Complete canonical identity schema/RLS and the immutable ExecutionContext factory (I19/I22).
2. Implement repository methods that require that context and cannot accept caller-owned tenant authority.
3. Implement encrypted secret repository and key lifecycle using the provider-neutral secret contract.
4. Implement tenant APIs and atomic audit.
5. Implement isolated connector worker plus SSRF/DB egress controls.
6. Add cross-tenant, revocation-race, secret-redaction and connector safety tests.
7. Only then re-enable the relevant UI actions.

## 11. Verification and safety boundary

- This document is a logical contract, not executable SQL or a deployed schema.
- No runtime authorization factory, repository, API route, connector worker, or migration is implemented by this I28 pass.
- No tests, typecheck, lint, build, or runtime integration tests were executed.
- No database, SQL migration, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 12. B0 status

B0 remains **OPEN**. The contract is now explicit, but canonical identity, tenant-scoped persistence, RLS, execution authority, secure connector runtime, credential rotation/provider audit, and automated verification remain outstanding.

Next implementation focus: inspect and contain the memory/queue persistence paths, then return to canonical identity implementation. Do not create or apply a database migration until the independent Zoon Supabase project (B1) is explicitly approved and available.
