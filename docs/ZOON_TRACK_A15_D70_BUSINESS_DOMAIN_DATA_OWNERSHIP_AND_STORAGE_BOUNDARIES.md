# Zoon Track A15 — D70 Business Domain Data Ownership and Storage Boundaries

**Status:** ARCHITECTURE DECISION — DOCUMENTED; implementation remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Decision scope:** Business Domain data ownership, storage placement, customer-system access, offline behavior, memory separation and deployment profiles  
**Related evidence:** I48, I49, I50, I51, I57, I58, I59, I60, I63, I68, I69  
**Gate impact:** Supports B2 schema and runtime design; does not close B0 or authorize B1.

## 1. Executive decision

Zoon will not mirror a customer's ERP/CRM/HR database into its own PostgreSQL by default. Every datum must have an explicit owner, system of record, purpose, classification, storage location, retention rule and permitted use.

The initial topology remains:
- One independent Zoon control-plane PostgreSQL project for Zoon-owned identity, organization/project, licensing, Business Domain configuration, connector grants, execution metadata, audit/evidence references and other Zoon-owned records.
- Customer operational records remain in the customer's Oracle, SAP, SQL Server, PostgreSQL or other authoritative system.
- Business Domain accesses those records through a server-side or customer-side Connector Gateway using least-privilege, tenant-scoped grants.
- Desktop is a user interface and local encrypted workspace, not a database server, authorization authority or secret vault.
- Optional customer-hosted/on-premises data-plane components are deployment choices. They do not imply a separate Zoon control-plane database for every customer.

This is a logical ownership and placement decision. It is not an approved SQL schema, migration, deployment topology for a named customer, or authorization to create infrastructure.

## 2. Non-negotiable ownership principles

1. **Source of truth follows ownership.** A customer ERP record remains authoritative in the customer's system; a Zoon license or connector grant remains authoritative in Zoon.
2. **No silent replication.** Do not copy a whole customer database, table, document corpus or employee directory merely because a connector can read it.
3. **Minimum necessary data.** Retrieve only the fields, rows and documents needed for an approved purpose.
4. **Purpose-bound retention.** Every retained copy has a documented purpose, owner, access scope, retention period and deletion behavior.
5. **Derived data is not authority.** Embeddings, summaries, caches, extracted facts and agent memories are projections; they cannot override a current source record or approved policy.
6. **Authorization is evaluated at use.** A cached connector selection, desktop session, remembered approval or previously issued task does not itself authorize a new read or write.
7. **Fail closed for consequential actions.** If source freshness, authorization, identity or outcome is unknown, do not infer success or silently substitute stale data.
8. **Customer isolation is structural.** Tenant and project scope comes from trusted server identity and grants, never from a browser field, local storage key or agent-generated argument.

## 3. Data ownership and placement matrix

| Data class | Owner / system of record | Zoon independent PostgreSQL | Customer system / customer gateway | Desktop local storage |
|---|---|---|---|---|
| Zoon users, organizations, memberships, roles, projects | Zoon | Canonical records | No copy required | Short-lived session cache only |
| Product plans, entitlements, license grants, quotas | Zoon | Canonical grants and ledger references | No copy required | Verified, bounded cache for display; not authority |
| Business Domain definitions, specializations, object models, policies and process definitions authored for Zoon execution | Customer owns business meaning; Zoon stores governed configuration under contract | Canonical versioned configuration, ownership, approvals and evidence references | May retain source documents and authoritative policy originals | Draft edits only, encrypted and syncable |
| Customer operational facts (orders, balances, inventory, payroll, employee status, invoices) | Customer ERP / system of record | No default replica; optional minimal, purpose-limited observation/evidence | Authoritative records and query execution | No durable authoritative copy; bounded encrypted cache only if policy permits |
| Connector metadata, scopes, grant versions, health and revocation | Zoon/customer jointly according to connector contract; Zoon owns platform authorization record | Canonical metadata, secret references, scope and revocation events | Gateway identity and local secret reference; source-native credentials stay in customer custody when configured that way | Connection label/selection preference only |
| Credentials, private keys, tokens | Credential owner (Zoon or customer) | Secret reference and rotation metadata only; encrypted secret storage only under a separately approved vault design | Prefer customer-managed secret store for customer credentials | Never store reusable connector credentials in browser/localStorage; OS-protected device keys only |
| Approved SOPs, policy documents and controlled knowledge | Customer policy owner | Approved version, metadata, content or protected object reference only where contract, data residency and retention permit | Original authoritative document remains in customer repository | Temporary offline document cache only if explicitly allowed |
| Query observations and action evidence | Customer owns source facts; Zoon owns execution/audit record | Minimal observation metadata, result digest, selected evidence and provenance | Full query result/source record remains at source unless explicitly approved | User-visible recent result cache, encrypted and expiring |
| Agent/user/session memory | Depends on memory class (see Section 6) | Scoped durable memory only when authorized; provenance and lifecycle required | Source records remain in source system | Short-lived session context/drafts only |
| Embeddings, search indexes, summaries and caches | Derived by Zoon from source data | Rebuildable projections with source lineage and deletion propagation | Source remains authoritative | Optional bounded cache, never authority |
| Workflow runs, tasks, approvals, usage, audit, connector events | Zoon execution and governance records | Durable canonical state, append-only events where required | Customer gateway keeps local execution evidence where disconnection/sovereignty requires it, then securely reconciles | Offline draft/queue metadata only; no authoritative task state |

A copy in Zoon does not transfer ownership of the underlying customer information. Contracts and data processing terms must define controller/processor roles, location and retention before production use.

## 4. What belongs in the first independent Zoon database

### 4.1 Canonical Zoon-owned records

The first database should contain the minimum durable control plane and Business Domain configuration needed to operate safely:
- identity and tenant hierarchy: users, organizations, projects, memberships and role/permission assignments;
- product/developer/customer installation and entitlement references;
- Business Domain catalog, domain ownership, specializations, object/concept/policy/process/automation definitions and immutable versions;
- approval requests, decisions, assignments and append-only state transitions;
- connector registrations, allowed operations/entities, grant versions, expiry, revocation and secret references;
- workflow release/run/task references, task lifecycle, leases and reconciliation metadata as implemented;
- security audit, business action history, execution trace metadata, usage and evidence references;
- provenance pointers to customer sources and approved knowledge artifacts.

### 4.2 Data not copied by default

Do not make the following canonical Zoon tables that mirror the customer's operational system:
- full employee/customer/vendor master records;
- complete invoices, purchase orders, payroll, stock ledgers or bank records;
- entire Oracle/SAP/SQL Server schemas;
- unrestricted query-result archives;
- raw customer documents and email archives without an approved knowledge-retention design.

If a business use case requires a retained snapshot, define a separate record contract: exact fields, purpose, source identity, observed time, validity, grant, integrity digest, encryption, retention and deletion path. Treat it as an observation/evidence object, not as the current customer system of record.

## 5. Customer data access contract

All Business Domain access must follow this sequence:

```text
Web / Desktop request
    -> Zoon authenticated API
    -> canonical user + organization/project membership
    -> entitlement + capability + purpose policy
    -> connector grant and revocation check
    -> signed, scoped task/request envelope
    -> Connector Gateway (cloud or customer-side)
    -> customer-approved API / database view / stored procedure
    -> typed observation envelope
    -> minimal authorized evidence persistence
    -> UI / agent response
```

Requirements:
- The gateway receives an immutable server-authorized scope, not a free-form SQL request from an agent.
- Customer DB credentials never reach browser code or general agent context.
- Read-only access is the default. Writes require a separate operation grant, approval where policy requires it, idempotency and outcome reconciliation.
- Prefer vendor-supported APIs or customer-owned read-only views/stored procedures. Arbitrary agent-generated SQL is not a production connector contract.
- Every response carries tenant/project/connection/grant version, source identity, connector version, operation/purpose, observed time, source watermark/snapshot when available, completeness, result digest, freshness class and sanitized failure status.
- Re-check authorization and revocation immediately before sensitive reads and at the side-effect boundary for writes.
- A timeout after dispatch may mean UNKNOWN_OUTCOME, not failure. Reconcile against the source before retrying a non-idempotent action.

## 6. Memory is not one database bucket

Memory must be partitioned by semantic ownership and authority. The following classes are distinct and cannot be blended into a single undifferentiated vector store.

| Memory class | Purpose | Authority / source | Default persistence rule |
|---|---|---|---|
| Session working context | Current conversation/task state | Current authenticated task and its retrieved inputs | Ephemeral; expire with session/task unless explicitly checkpointed |
| User preference memory | User-approved interaction preferences | User-provided/consented preference | User-scoped; purpose-limited, editable and deletable under retention policy |
| Agent procedural memory | Reusable strategy, tool usage patterns and lessons | Verified execution outcomes, not raw speculation | Versioned by agent/release; review before promotion; never contains customer secrets |
| Business knowledge memory | Approved concepts, SOPs, policies and definitions | Customer-authorized, versioned source documents | Tenant/project/domain scoped; provenance, approval, validity and retention required |
| Operational observation memory | Previously observed balances, orders, stock, employee state | Customer source query at a specific time | Time-bounded cache/evidence; freshness shown; never treated as current without revalidation |
| Episodic execution memory | What an agent/workflow did and what happened | Durable workflow/task/action/audit events | Scoped to tenant/project/run; append-only facts with redaction and retention controls |
| Semantic/entity graph | Relationships between approved entities/concepts | Derived from authorized source records and documents | Rebuildable projection with lineage; cannot confer authorization or override source |
| System/platform memory | Platform configuration and operational knowledge | Zoon-controlled releases and policy | Versioned platform scope; isolated from customer memory |

### Mandatory memory envelope

Every persisted memory item or retrievable chunk must carry, as applicable:
- memory class and schema version;
- tenant, organization, project, user, agent and run scope derived by trusted server code;
- source system/document/record reference and source version;
- provenance/evidence span and ingestion method;
- created/observed time, valid-from/valid-to, expiry and last verification time;
- authority class (authoritative policy, source observation, user preference, derived inference, agent hypothesis);
- approval/consent state and permitted purposes;
- sensitivity/classification and allowed retrieval audience;
- deletion/retention lineage to source chunks, embeddings, graph edges and caches.

Retrieval must filter by trusted scope and permitted purpose before similarity ranking. Similarity, confidence score or recency cannot replace authorization or source authority. Contradictions must be preserved and resolved by source authority, validity interval and evidence—not by simply selecting the most similar result.

### Memory behavior example

An agent remembers that available stock for item A was 40 units yesterday. Today's procurement decision requires current stock. The memory is an old operational observation, not a current fact. The agent must query the authorized inventory source. If the source is unavailable, it reports the last observation and timestamp as stale and blocks any action whose policy requires fresh inventory.

## 7. Deployment profiles and database topology

### Cloud profile — initial default

- One independent Zoon control-plane PostgreSQL project serves the Zoon platform.
- Customer ERP remains in the customer's network/cloud.
- Connector execution uses a controlled cloud connector only when network policy allows it; otherwise use a customer-side gateway.
- Customer records are fetched on demand; only approved metadata/evidence is retained.

### Hybrid profile

- Zoon control plane remains in the independent Zoon project.
- Customer-side gateway executes inside the customer's network and initiates outbound mTLS/relay connections.
- Sensitive source data stays inside the customer boundary; only approved task envelopes, status, minimal evidence and audit metadata cross the boundary.
- A customer may choose a local cache or local data-plane store for continuity, but it must be separately scoped, encrypted, governed and reconciled. It is not an uncontrolled replica.

### Customer-hosted / sovereign profile

- A customer-side runtime/gateway and selected local data-plane services can be deployed inside the customer environment.
- If contractual or regulatory requirements prohibit central storage of specified Business Domain content, those records and associated indexes remain customer-hosted.
- A local PostgreSQL instance may be required for that customer-hosted deployment profile, but it is not a prerequisite for every customer and is not a replacement for the independent Zoon control plane unless a separately designed sovereign deployment explicitly requires that.
- Identity federation, license verification, policy distribution, audit reconciliation and offline operation require an explicit trust and synchronization contract.

**Important:** Oracle Database is not Zoon's platform database. Oracle Fusion REST, Oracle E-Business Suite APIs and Oracle Database wire/protocol access are distinct connector types with different authorization, paging, transaction and change-capture semantics.

## 8. Offline and connectivity-loss behavior

Offline mode is not a second authority and must not silently become a bypass.

### Allowed while offline
- open the application shell and previously authorized non-sensitive cached configuration;
- create local drafts of Business Domain definitions, process designs and user notes;
- queue explicitly permitted, low-risk, idempotent requests as pending intents, if the tenant policy allows it;
- inspect cached observations with their original source time and a visible stale/unknown state;
- prepare an approval request, but not represent it as approved.

### Blocked by default while offline
- new connector reads requiring current source state;
- new consequential writes to customer ERP;
- approval decisions, license/entitlement changes and security/role changes;
- connector secret rotation or grant changes;
- claims that a task completed, an approval was committed or an external side effect succeeded when no authoritative acknowledgement exists.

### Queue/reconciliation contract
- local queue is encrypted with OS-backed device protection; no hard-coded recoverable key in application code;
- each intent has immutable idempotency key, actor/device identity, creation time, payload digest, expiry and requested operation;
- local queue is not trusted evidence; server re-authenticates user/device, membership, entitlement, policy and connector grant on reconnect;
- expired, revoked, changed-policy or stale intents are rejected or returned for human review;
- server reconciliation records accepted/rejected/unknown outcomes and deduplicates retries;
- no offline queue can manufacture a PASS validation, approval, license or audit event.

## 9. Retention, deletion and privacy requirements

- Assign retention by data class, customer contract, legal basis and operational need; do not invent a universal retention duration.
- Deleting or correcting a source item must trigger the documented lifecycle for retained copies, chunks, embeddings, graph relations, caches and derived summaries where contract/policy requires it.
- Append-only audit records may need redaction/pseudonymization rather than physical deletion; legal review defines the boundary.
- Support export and deletion workflows with tenant verification, scoped impact preview, approval for destructive operations and durable completion evidence.
- Backups and replicas have retention and expiry rules; deletion from primary storage does not imply immediate disappearance from backup media.
- Secrets are excluded from prompts, logs, telemetry, memory and evidence payloads.
- Customer data must not be used to train or improve shared models unless a separate explicit contractual/legal authorization exists.

## 10. Required logical record families (not SQL yet)

These are logical families for B2 schema mapping, not approved physical table names:
1. Tenant and ownership: organizations, projects, memberships, ownership assignments.
2. Business Domain catalog: domains, specializations, definitions and immutable versions.
3. Knowledge governance: sources, documents/artifacts, concepts, evidence spans, approvals, validity and provenance.
4. Business policy/process: policies, policy versions/transitions/exceptions, processes, process versions/steps, automation definitions.
5. Connector control: connector instances, source systems, scopes, grants, grant versions, health/freshness observations, cursors and revocations.
6. Execution: workflow release references, runs, tasks, attempts, leases, task envelopes and reconciliation.
7. Approval and evidence: approval requests/decisions/events, business outcomes, evidence links and validation runs.
8. Memory: memory items, chunks, embeddings/projection metadata, graph edges, provenance, validity, consent, expiry and deletion lineage.
9. Audit and operations: security audit, business action history, execution traces, incident references and usage events.

Physical schema, partitioning, RLS, grants, encryption keys and storage provider choices are B2 design/implementation work after B1 approval.

## 11. Acceptance scenarios

| Scenario | Expected behavior |
|---|---|
| Customer uses Oracle and asks for current purchase order status | Zoon authorizes a scoped read through gateway; Oracle remains system of record; response carries freshness/provenance |
| Customer has no database access from cloud | Customer-side gateway performs outbound-only connection; no inbound database exposure |
| Agent asks to update an invoice | Default denied unless exact write capability, policy and required human approval exist; outcome is reconciled and audited |
| Connector is unavailable | Report unavailable/unknown; do not turn error into zero rows or successful business answer |
| Yesterday's observation is retrieved today | Mark stale; re-read source if current decision requires it |
| User changes organizations in Desktop | Clear or isolate prior tenant caches; new server-issued scope required; no reuse of old connector grants |
| Device remains offline for a day | Drafts may persist encrypted; sensitive operations wait; reconnect revalidates every intent |
| User deletes a knowledge document | Apply approved deletion propagation to source reference, chunks, embeddings, graph projections and caches; retain only legally required audit evidence |
| Two customers use same agent release | Immutable agent artifact may be shared, but memory, connector data, evidence and execution state remain tenant-isolated |
| Customer requires sovereign/on-prem operation | Place designated data plane and gateway locally under an explicit deployment contract; do not assume all customers need a separate database |

## 12. Implementation sequencing and task closure

| ID | Priority | Status | Work / acceptance evidence |
|---|---|---|---|
| DATA-OWN-01 | P0 | DOCUMENTED | Implement a data inventory with owner, system of record, purpose, classification, location, retention and deletion policy for every persisted entity |
| DATA-OWN-02 | P0 | DOCUMENTED | Enforce API-only server access to Business Domain canonical records with trusted tenant/project scope and repository predicates |
| DATA-OWN-03 | P0 | DOCUMENTED | Implement customer connector grant, operation allowlist, revocation-at-use and freshness observation contract |
| DATA-OWN-04 | P0 | DOCUMENTED | Separate operational observations from approved business knowledge and authoritative source records |
| DATA-OWN-05 | P0 | DOCUMENTED | Implement typed memory classes, provenance, validity, scope filtering, conflict resolution and deletion lineage |
| DATA-OWN-06 | P1 | DOCUMENTED | Implement encrypted local drafts/cache with explicit tenant switch and expiry behavior |
| DATA-OWN-07 | P1 | DOCUMENTED | Implement offline intent queue and reconnect reconciliation with idempotency and server reauthorization |
| DATA-OWN-08 | P1 | DOCUMENTED | Implement cloud/hybrid/customer-hosted deployment profiles and data residency policy |
| DATA-OWN-09 | P1 | DOCUMENTED | Implement retention/export/deletion and backup-expiry controls |
| DATA-OWN-10 | P1 | DOCUMENTED | Adversarially test cross-tenant memory, stale-data, offline replay, deletion propagation and connector revocation |

### Dependencies
- DATA-OWN-01..05 depend on B1/B2 for canonical persistence implementation; contracts and inventory can be prepared earlier.
- DATA-OWN-06..10 follow the first authenticated Business Domain vertical slice and require explicit product/security acceptance.
- None of these tasks authorizes a new customer data replica or local database without a data-classification and deployment decision.

## 13. Explicit non-actions

- No Supabase project or database was created.
- No SQL, migration, schema, RLS or grants were applied.
- No customer system, Oracle, SAP, Neon or Remony connection was opened.
- No credentials, customer records or local device data were accessed.
- No runtime code, dependency, Desktop package or environment variable was changed.
- No tests, build, deployment or production operation was performed.

## 14. Final decision

**Approved target boundary:** Zoon PostgreSQL owns Zoon control and governed Business Domain configuration; customer systems own customer operational records; connector gateways mediate access; memory and derived indexes are scoped, provenance-bearing and non-authoritative; Desktop stores only encrypted, bounded local state.

**Implementation status:** DOCUMENTED, not implemented. The next coding tranche should begin with a complete data inventory and the first authenticated Business Domain read/write vertical slice after B1/B2. Do not create a per-customer database by default and do not replicate customer ERP data wholesale.
