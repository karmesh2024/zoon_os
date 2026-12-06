# I59 — Customer Data Freshness, Connector Failure, and Live-Data Trust Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Status:** Targeted source audit completed; B0 remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Read-only review of customer connection UI/service, Odoo connector, PostgreSQL query adapter/API, and memory retrieval callsites. Documentation-only change.

## 1. Executive decision

Zoon must treat customer-system data as **time-bounded observations**, not timeless facts. A successful TCP/HTTP connection is not proof that the queried business data is complete, current, authorized, or suitable for a consequential action.

Adopt this rule:

> Every external-system result carries source identity, tenant/project scope, query/operation identity, observed time, source event time or watermark where available, freshness policy, connector/version, and integrity/status metadata. If freshness cannot be established for a decision that requires it, Zoon must say it cannot verify the current value and must not silently substitute an old cache entry.

Customer operational records (balances, inventory, invoices, employee status, order state) remain in the customer's source system by default. Zoon may retain narrowly scoped evidence, metadata, or approved knowledge according to explicit retention and customer policy; it should not replicate the entire ERP database into Memory.

## 2. Current implementation findings

### 2.1 Customer connection records are currently demo/local state, not canonical grants

`src/domains/bd-connect/customer-connection-service.ts`:
- Stores connections, grants and approval requests in process-local Maps and browser localStorage.
- Seeds a fixed demo customer connection and a pending request at module initialization.
- Creates connection IDs and authorization references locally; `createConnection` accepts tenant, domain and approver IDs as ordinary parameters.
- Connection records include authorization expiry and revocation fields, but this local service does not establish that a verified owner authorized them or that every read checks expiry/revocation.
- Cross-tab synchronization is localStorage synchronization, not durable server synchronization or multi-device consistency.

`CustomerConnectionStudio.tsx` defaults tenant/domain identifiers and uses demo connector presets. The UI is not proof of a live customer integration. It also contains a managed Neon test profile, which must remain a development/test fixture and never be confused with a customer's production source.

### 2.2 Odoo connector is correctly fail-closed, but not operational

`src/domains/bd-connect/odoo-connector-service.ts` defines a read-method allowlist and JSON-RPC request helper. However, `testOdooConnection` deliberately returns `success: false` with `ODOO_SERVER_SIDE_CONNECTOR_REQUIRED`; the old browser-side credential flow was disabled. This is the correct security posture until a server-side tenant-authorized connector exists. Do not display Odoo as connected or certified-live based only on the connector definition.

### 2.3 The PostgreSQL query route is an administrative query tool, not a tenant connector runtime

`src/app/api/admin/database/query/route.ts`:
- Authorizes through `authorizeDatabaseAdmin`, then resolves a saved connection by connection ID and executes read-only SQL.
- It does not visibly derive a customer organization/project/connection grant from a canonical ExecutionContext, nor enforce the customer's allowed entity scopes in this route.
- The API returns `executedAt`, engine and latency, but not a source watermark, source transaction/snapshot identity, freshness class, data completeness, connector version or customer-grant version.
- It is useful as a constrained admin diagnostic path, but it must not be reused as the production Business Domain data-access contract.

### 2.4 Query UI overstates freshness

`useRealDatabaseQuery.ts` records the response in component state and returns `null` on error. `RealDataWorkspacePanel.tsx` labels a successful query `LIVE DATA` and “real records”. The API's execution timestamp only proves when Zoon ran the query; it does not prove that upstream replication, source transactions, ETL or materialized views are current.

The interface must distinguish:
- query executed successfully;
- source responded successfully;
- result is fresh within the domain's freshness objective;
- result is complete enough for the requested decision;
- result is approved/authoritative for that business purpose.

A successful query can still return stale replica data, partial pages, filtered rows, or a view refreshed hours ago.

### 2.5 PostgreSQL adapter has basic transport and read-only protections, not a freshness protocol

`src/core/database/adapters/postgres-adapter.ts`:
- Uses TLS certificate verification and an 8-second connection timeout.
- Runs read queries in a read-only transaction with a 10-second statement timeout.
- Checks SQL with lexical rules and returns rows; it does not implement domain-specific snapshot/watermark/freshness semantics.
- Socket errors are logged, but no durable connection-health state, circuit breaker, backoff policy, source cursor, replication lag measurement, or per-tenant health record is visible in this adapter.
- A query response is not a CDC event stream and does not establish that no changes occurred after the query.

### 2.6 Memory retrieval can blur the distinction between remembered claims and current source observations

The inspected `context-injector.ts` retrieves user facts, graph relations and semantic memories. Its result contract is a MemoryContext of strings/relations/preferences, not a typed envelope that consistently carries source authority, source-system observed time, freshness, validity interval, or whether the claim is a customer record versus a user memory. A relevance boost or high confidence cannot establish current operational truth.

The experience service also retrieves similar prior agent experiences by agent filter without a visible tenant/project parameter in the call. Prior experience may guide strategy, but it must never be treated as current customer data or as proof that a previous action remains valid.

## 3. Required data classes and storage boundaries

| Data class | Canonical owner | Zoon handling |
|---|---|---|
| Current customer operational record | Customer ERP/HR/CRM/database | Query on demand through authorized connector; cache only with explicit TTL/purpose and provenance |
| Approved business policy / SOP | Customer's authorized policy owner | Store immutable approved document/version/evidence in Zoon's controlled knowledge store, subject to customer retention |
| Connector configuration and grants | Zoon independent DB | Store connection metadata, scopes, grant versions, expiry/revocation and secret references; never plaintext secrets in browser |
| Query observation / execution evidence | Zoon audit/evidence layer | Store minimal result digest/metadata or selected evidence, not wholesale ERP replication by default |
| Session context / user preference | Zoon Memory | Separate from official policy and current operational records; scoped to user/session and consent/retention |
| Derived chunks/embeddings/cache | Zoon projection layer | Rebuildable and invalidatable; never authoritative |

## 4. Freshness contract

Every connector read should produce a typed observation envelope:

- `observation_id`, `tenant_id`, `project_id`, `connection_id` and immutable grant version, all server-derived;
- customer source system and endpoint identity (safe identifier, not credentials);
- connector artifact ID/version and mapping/schema version;
- requested entity, operation, parameter digest and purpose;
- `requested_at`, `started_at`, `completed_at`, source-reported timestamp and source watermark/cursor where available;
- source transaction/snapshot ID where supported;
- row count, pagination/completeness status, truncation indicator and partial-result flag;
- result digest and protected evidence reference where retention is authorized;
- freshness class: `FRESH`, `STALE`, `UNKNOWN`, `UNAVAILABLE`, `PARTIAL`;
- source health, latency, retry count, timeout and sanitized error category;
- validity policy and maximum age for the business purpose.

Do not use a universal TTL. Define freshness objectives per entity and action. Example: current available leave balance may require a fresh read at the moment of approval; a monthly supplier trend report may tolerate a scheduled snapshot from the prior day. The owning business policy determines the threshold.

## 5. Failure semantics — never turn outage into false data

Use explicit outcomes:

- `SUCCESS_FRESH`: source read succeeded and freshness/completeness meet the purpose policy.
- `SUCCESS_STALE`: a value exists but exceeds its freshness objective; display with timestamp and warning, and block actions that require fresh data.
- `SUCCESS_PARTIAL`: result is incomplete/truncated or some pages failed; never present it as a complete total.
- `SOURCE_UNAVAILABLE`: no current read could be obtained.
- `AUTHORIZATION_DENIED`: source or Zoon grant rejected the operation.
- `SCHEMA_DRIFT`: expected field/entity/mapping changed; do not guess a replacement.
- `UNKNOWN_OUTCOME`: request timed out after it may have reached the source; reconcile before retrying any operation with side effects.
- `NO_RECORDS`: a successful, authorized, complete query explicitly returned zero matching records. This is not equivalent to an error or outage.

A fallback to cached data is permitted only if:
1. the cache entry is from the same tenant/project/source/entity and authorized scope;
2. its provenance and observed time are preserved;
3. it meets the use case's stale-data policy;
4. the user/agent is told it is cached/stale;
5. any action requiring current state is blocked until a fresh verification.

Never map timeout, missing credentials, RPC error, parser failure, or empty error response to zero balance, zero inventory, “no employees”, or “no records”.

## 6. Change detection and synchronization

Start with **on-demand reads** for operational queries. Add scheduled sync or CDC only where latency, volume, or availability requirements justify it.

For incremental synchronization:
- Prefer source-native change tokens/CDC/watermarks with documented ordering guarantees.
- Persist cursor per connection + entity + mapping version in the Zoon DB.
- Commit each page/batch and cursor advance atomically with idempotency key.
- Detect cursor expiry/gaps and run a controlled reconciliation/backfill; do not silently jump to latest.
- Preserve source event time and Zoon observed time separately.
- Handle out-of-order events using source version/sequence, not arrival time alone.
- Use tombstones/deletion events; absence from one partial page is not proof of deletion.
- Quarantine schema drift and mapping failures; never silently coerce unknown fields.
- Revalidate grants and connection revocation before each sync batch and before consequential action.
- Keep sync workers separate from the interactive desktop client; customer-side agents should use outbound-only communication where on-premises network boundaries require it.

For Oracle specifically, the connector must declare which product/API it uses (Fusion REST, EBS supported services/APIs, or Oracle Database protocol). A generic “Oracle connector” label is insufficient to define authentication, paging, transaction, watermark or change-capture semantics.

## 7. Scenario decisions

### A. Oracle is unavailable while employee asks for leave balance
Attempt authorized live read. If it fails, return “تعذر التحقق من الرصيد الحالي من نظام الموارد البشرية”. If a cached observation exists, optionally show its value with its original observed time and explicit stale label, but do not approve leave based on it if policy requires current balance.

### B. Query succeeds against a lagging read replica
The database returns rows and HTTP 200, but the source reports replication lag beyond the entity's freshness objective. Mark `SUCCESS_STALE`; do not badge as `LIVE DATA` or authorize a decision requiring fresh state.

### C. Inventory sync stops midway
Persist only completed batches and cursor positions. Mark the dataset partial; do not calculate total inventory or claim zero stock for missing pages. Resume idempotently from the last committed cursor, then reconcile.

### D. A purchase order changes after Zoon reads it
A read observation is a snapshot, not a permanent fact. Before a consequential action, re-read the order or use a source-supported conditional version/ETag. If it changed, stop and re-evaluate approval against the new version.

### E. Connector grant is revoked during a long sync
Each batch checks the current grant version/revocation state. Stop further reads promptly, mark the run revoked/interrupted, and do not continue using a stale in-memory grant.

### F. ERP field changes name or type
Mark `SCHEMA_DRIFT`, quarantine affected mapping, notify the owner and require a reviewed mapping version. Do not infer that a similarly named field has identical business meaning.

### G. A timeout occurs during a write-capable future connector operation
Treat as `UNKNOWN_OUTCOME`; query/reconcile source state using idempotency/reference before retry. Do not assume the source did nothing because Zoon did not receive a response.

### H. Customer asks Zoon to remember a current invoice balance
Keep the invoice in the customer ERP as source of truth. If needed, store a short-lived observation reference/digest with source time and customer scope, not a free-standing memory fact that appears current forever.

## 8. User interface state model

The Business Domain UI should show explicit connection and data states:
- `NOT_CONFIGURED`
- `PENDING_AUTHORIZATION`
- `CONNECTED` (transport/auth test only)
- `READ_VERIFIED` (a scoped read test succeeded)
- `DEGRADED`
- `STALE`
- `REVOKED`
- `EXPIRED`
- `SCHEMA_DRIFT`

Each dataset/query separately shows:
- `FETCHING`, `FRESH`, `STALE`, `PARTIAL`, `UNAVAILABLE`, `NO_RECORDS`, `FAILED`.

Do not collapse connection health and data freshness into one green status. Do not show a green “LIVE DATA” badge from HTTP success alone. Display “آخر تحقق من المصدر” and source-reported time where available.

## 9. Implementation order

1. Keep Odoo and other customer connectors fail-closed until a server-side connector gateway and canonical tenant authorization are implemented.
2. Do not reuse the platform-admin SQL query route as Business Domain connector access.
3. After B1/B2, implement server-side `CustomerConnectionRepository`, `ConnectorGrantRepository`, `ConnectorObservationRepository`, `SyncCursorRepository` and append-only connector audit events.
4. Build immutable ExecutionContext from verified Zoon identity/membership, connection grant, allowed entity/action and purpose.
5. Implement read-only on-demand connector vertical slice first, with per-entity freshness policy and typed failure states.
6. Add safe cache semantics and source-version revalidation.
7. Add scheduled incremental sync/CDC only after source-specific guarantees, volume and recovery requirements are measured.
8. Add write operations later as separate capabilities with HITL, action envelope hash, idempotency, source reconciliation and audit/outbox.

## 10. Acceptance tests

- Tenant A cannot read or use Tenant B connection, cache, cursor, observations or result references.
- Caller-supplied tenant/project/actor IDs cannot establish scope or grant authority.
- Revoked/expired grant blocks new reads and stops subsequent sync batches.
- A stale source response is never rendered as fresh.
- A successful zero-row result is distinguishable from timeout, permission error and connector outage.
- Partial pagination cannot be represented as a complete result or total.
- Cursor advance is atomic with committed batch and idempotent on retry.
- Out-of-order events do not overwrite newer source versions.
- Deleted records are handled through source tombstones/reconciliation, not missing-page inference.
- Schema drift quarantines data and blocks unsafe execution.
- A cached value cannot authorize an action whose policy requires a fresh read.
- A timeout/unknown outcome is reconciled before any side-effect retry.
- Connector version and mapping version are pinned to each observation/run.
- Revocation invalidates relevant caches and retrieval projections.
- UI never labels transport success as business-data freshness.
- Oracle Fusion, EBS and Oracle Database paths have separate tested connector contracts.

## 11. Files inspected

- `src/domains/bd-connect/odoo-connector-service.ts`
- `src/domains/bd-connect/customer-connection-service.ts`
- `src/domains/bd-connect/types.ts`
- `src/domains/bd-connect/CustomerConnectionStudio.tsx`
- `src/domains/bd-connect/useRealDatabaseQuery.ts`
- `src/domains/bd-connect/RealDataWorkspacePanel.tsx`
- `src/core/database/adapters/postgres-adapter.ts`
- `src/app/api/admin/database/query/route.ts`
- `src/lib/database/resolve-server-dsn.ts`
- `src/core/memory/context-injector.ts`
- `src/core/memory/experience-service.ts`
- `src/core/phase2/knowledge-intake.ts`

## 12. Change and verification record

- Documentation-only I59 commit.
- No runtime source, SQL, migration, database, Supabase project, environment, credentials, saved connection, Neon configuration, customer endpoint, Remony resource or deployment changed.
- No tests, local scanner, typecheck, lint, build, or CI workflow were executed.
- This is a targeted source audit; it does not prove provider-side replication settings or customer ERP behavior.
- **B0 remains OPEN.** B1 creation still requires B0 closure and explicit owner approval.
