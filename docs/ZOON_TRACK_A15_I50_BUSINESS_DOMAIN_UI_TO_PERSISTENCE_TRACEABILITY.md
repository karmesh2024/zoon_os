# Zoon Track A15 — I50 Business Domain UI-to-Persistence Traceability

**Status:** Repository inspection report; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline inspected:** `1eb6dfa8e81e0cc62ba96ef6fb38aebf444203e0`  
**Scope:** Business Domain Studio, canonical service/repository, Business Domain API route, customer connection service, and production-validation evidence registry.

## 1. Executive decision

The Business Domain screen is currently a functional-looking client-side workspace backed primarily by browser `localStorage` and a server-side JSON file adapter. It is **not currently backed by an independent PostgreSQL database**. The repository named `SupabaseBusinessDomainRepository` is an in-process static-memory implementation, not a Supabase/PostgreSQL adapter. The canonical API route deliberately returns HTTP 503 until authenticated Zoon identity, tenant ownership, and action-specific authorization exist.

The approved target remains:

1. An independent Zoon PostgreSQL database is the source of truth for Zoon-owned Business Domain control data.
2. Customer business records remain in the customer's systems (Oracle, SQL Server, PostgreSQL, SAP, etc.) unless a specific, authorized use case requires storing a minimal copy or evidence snapshot.
3. A server-side connector/gateway accesses customer systems using explicit, least-privilege contracts. The browser and desktop clients never receive database credentials or direct privileged database access.
4. Cloud, customer-hosted/on-premises, and hybrid deployment profiles are supported through deployment configuration and provider-neutral boundaries—not by changing the Business Domain domain model.
5. JSON and browser storage remain explicit demo/local-draft adapters only, never silent production persistence.

No runtime implementation, dependency, SQL, migration, database, environment, credential, saved connection, or deployment was changed by this report.

## 2. Current screen and service traceability

The main inspected UI is `src/components/business/BusinessDomainStudio.tsx`. It is a client component with nine workspace tabs. The tab names in code are not identical to the older UI guide: code uses OVERVIEW, OBJECTS, KNOWLEDGE, POLICIES, PROCESSES, AUTOMATIONS, APPROVALS, RESULTS, and GAPS. Specializations are managed from the Overview flow rather than a separate tab in the inspected component.

| UI area / tab | Current service or state path | Target durable Zoon records | Current persistence classification |
|---|---|---|---|
| Domain list / Overview | `BusinessDomainService.listDomains()`; create domain and specialization handlers | `business_domains`, `business_specializations`; organization/project ownership | JSON/localStorage adapter; seeded demo records present |
| Business Objects | `getBusinessObjectsByDomain`, `addBusinessObject` | `business_objects`, `business_object_versions`, `business_relationships` | Same canonical JSON/localStorage store |
| External Source Mappings | `addSourceMapping`; selected customer connection | `connector_instances`, `external_systems`, `source_mappings`, `mapping_versions` | Mapping in canonical store; connection metadata in separate localStorage service |
| Knowledge / Concepts | `getConceptsByDomain`, `addConcept` | `business_concepts`, `concept_versions`, `concept_evidence_links` | Same canonical JSON/localStorage store; evidence references are metadata, not proof of a managed document vault |
| Policies | `getPoliciesByDomain`, `addPolicy`, `transitionPolicyStatus` | `business_policies`, `policy_versions`, `policy_transitions`, `policy_exceptions` | Same canonical JSON/localStorage store |
| Processes | `getProcessesByDomain`, `addProcess` | `business_processes`, `process_versions`, `process_steps`, `process_capability_requirements` | Same canonical JSON/localStorage store |
| Automations | `getAutomationsByDomain`, `addAutomation` | `business_automations`, `automation_schedules`, references to version-pinned workflows | Same canonical JSON/localStorage store; must not imply durable scheduling/execution until runtime service exists |
| Approvals | `getApprovalsByDomain`, `createApproval`, `transitionApprovalState` | `approval_requests`, `approval_decisions`, `approval_assignments`, append-only `approval_events` | Same canonical JSON/localStorage store; actor text supplied in UI is not trusted identity |
| Results | `getResultsByDomain`, `createBusinessResult` | `business_outcomes`, `outcome_evidence_links`, references to workflow runs | Same canonical JSON/localStorage store |
| Capability Gaps | `getCapabilityGapLedger`, `updateCapabilityGapStatus` | `capability_gaps`, `capability_gap_events`, Developer Platform hand-off reference | Service-owned state; requires canonical persistence and authorized cross-domain hand-off |
| Business Owner Acceptance modal | Acceptance service methods in `BusinessDomainService` | `business_acceptances`, `acceptance_scope_items`, immutable acceptance event | Same canonical store; must derive actor from verified session, not free-form name |
| Production Validation banner | `ProductionValidationEvidenceRegistry` | `validation_runs`, `validation_evidence`, signed/source-linked artifacts | Browser localStorage and in-memory Map; current UI can manufacture a positive Track 2 evidence record (see section 4) |
| Customer Connections banner | `CustomerConnectionService` | `connector_instances`, `connection_authorizations`, `connection_scope_grants`, `connection_health_events` | Browser localStorage and in-memory Maps; demo seed connection/request present |
| Active connection selector | `zoon_active_connection_id` localStorage key | User/device UI preference only; server must re-authorize selected connector per request | Correctly treated as a preference only if never trusted as authorization |

### Important distinction

The proposed tables above are logical target entities, not approved SQL or an instruction to create them now. Final physical schema, foreign keys, indexes, grants, RLS policies, retention, and encryption boundaries belong to B2 after B1 is explicitly approved.

## 3. Verified current persistence behavior

### 3.1 Canonical Business Domain repository

`src/services/business-domain-service.ts` statically initializes:

```ts
private static repository: IBusinessDomainRepository = new JsonBusinessDomainRepository();
```

`src/services/business-domain-repository.ts` implements:
- Browser load/save through `localStorage` key `zoon_business_canonical_store`.
- Server load/save through `ZOON_STORE_PATH` or `data/business-canonical-store.json`.
- Browser save first updates localStorage, then starts a POST to `/api/business-domains`; fetch failure is swallowed.
- Server JSON save writes the complete document synchronously. It does not implement database transactions, row-level locking, compare-and-swap/version checks, or an append-only audit log.
- The interface's `executeTransaction` clones a JSON payload and avoids saving when the callback throws, but this is not an ACID transaction and does not make the file write atomic.

### 3.2 Canonical API route

`src/app/api/business-domains/route.ts` returns HTTP 503 for both GET and POST with `ZOON_CANONICAL_AUTHORITY_REQUIRED`. Its own comment explains that the previous shared filesystem store lacked authenticated identity, tenant ownership, validation, and concurrency control.

Therefore a browser-side successful local update is not evidence that the server accepted or durably committed the change.

### 3.3 Misleading Supabase repository name

`src/services/supabase-business-domain-repository.ts` uses a static process-memory `globalStorage` and a mutable tenant selector, with a hard-coded demo tenant default. It does not use a Supabase client or PostgreSQL. Process restart loses the state; different server processes do not share it; app-side filtering is not database RLS.

### 3.4 Other local/demo registries

- `CustomerConnectionService` stores connection metadata and approval requests in browser localStorage and in-memory Maps, and seeds demo connection/request records.
- `ProductionValidationEvidenceRegistry` stores evidence in a Map and browser localStorage.
- `BusinessDomainStudio` currently requests connections using the fixed demo tenant identifier rather than deriving an authenticated organization/project scope from a verified server session.
- The UI's active connection ID is stored in localStorage; it must remain a presentation preference and never grant access by itself.

## 4. Critical validation-integrity defect

The inspected `runProductionGateValidation` handler directly registers a Track 2 record with:
- a production environment label,
- a `PASSED` result,
- a Supabase production persistence subject,
- an artifact reference, and
- metadata asserting tenant isolation and RLS are active.

The handler then invokes connector validation methods. The Track 2 record is created by the UI code itself and persisted only through the local evidence registry. It is not proof of a live PostgreSQL/Supabase query, verified RLS test, trusted CI run, or independently signed validation artifact.

**Required correction before any production-readiness claim:** remove the ability for client UI code to author authoritative PASS evidence. The UI may request a server-side validation run and display its returned status. Only a trusted server/CI validator should create a signed or otherwise verifiable evidence record tied to an immutable run, environment, database project, schema revision, tenant-isolation test artifact, and operator/service identity. Until that exists, the banner must display NOT_RUN / DEMO / UNVERIFIED, never PASS based on local state.

This is a high-priority integrity issue, not a cosmetic UI issue.

## 5. Oracle and customer-system boundary

Oracle is a customer-system connector target, not a requirement to replace Zoon's own PostgreSQL database.

Recommended request path:

```text
Business Domain UI (Web / Desktop)
        |
        v
Zoon authenticated API
        |
        v
Zoon Authorization + policy evaluation
        |
        v
Connector Gateway (server-side / customer-side)
        |
        +---- Oracle
        +---- SQL Server
        +---- Customer PostgreSQL
        +---- SAP / other approved systems
```

Rules:
- The connector is registered to an organization/project and has explicit entity/operation scopes.
- Credentials are stored in a server-side secret provider or customer-managed secret store; never in browser localStorage, UI state, logs, or repository files.
- Prefer outbound-only secure connector communication from the customer network where inbound firewall exposure is unacceptable.
- Read-only is the default. Writes require explicit capability, policy, approval, idempotency key, and auditable execution.
- Use parameterized queries or vendor-supported APIs; prohibit arbitrary SQL generated by an agent.
- Store mapping definitions, schema snapshots where justified, connector authorization metadata, execution references, and minimal evidence in Zoon. Do not mirror the customer's entire Oracle database into Zoon by default.
- For on-premises deployments, the customer's PostgreSQL instance stores the Zoon Business Domain control plane/data plane components selected for local hosting; Oracle remains the customer's system of record for its ERP records.
- For hybrid deployments, classify each data category and keep sensitive customer records in the customer boundary; only explicitly approved metadata, references, and execution/audit evidence may leave it.

## 6. Target persistence model — logical groups

The initial independent Zoon database should separate at least these logical groups:

### A. Tenant and authorization foundation
Organizations, projects, memberships, role/permission assignments, entitlement grants, and authorization decision audit. All tenant-owned Business Domain rows reference canonical organization/project IDs. Tenant scope is derived from verified identity and membership, not request-body tenant IDs.

### B. Business Domain control data
Domains, specializations, business objects and versions, concepts and versions, policies and versions, policy transitions/exceptions, process definitions and versioned steps, automation definitions/schedules, capability gaps, business outcomes, and owner acceptances.

### C. Evidence and audit
Evidence metadata, evidence content references (not necessarily binary content), hashes, provenance, verification decisions, approval events, immutable audit events, validation runs and validation evidence. Binary documents should use a separately secured object-storage abstraction with retention and access policy.

### D. Customer connector control plane
External systems, connector instances, connector versions, entity/operation scopes, mappings and versions, authorization grants, secret references (never secret plaintext), health checks, schema-discovery snapshots, and connector audit events.

### E. Execution references
Business Domain process versions reference pinned WorkflowDefinition versions. Executions reference WorkflowRun/Task identifiers in the execution data plane. Avoid duplicating runtime task queues, leases, and worker state into Business Domain tables.

## 7. Deployment profiles

| Profile | Zoon Business Domain control data | Customer ERP/source data | Recommended use |
|---|---|---|---|
| Zoon Cloud | Independent Zoon-managed PostgreSQL | Remains in customer Oracle/SQL Server/etc. via secure connector | Customers permitting managed cloud |
| Customer On-Premises | PostgreSQL on customer-managed server/cluster | Remains in customer systems | Strict residency, regulated or disconnected environments |
| Hybrid | Split by explicit data classification; local connector and sensitive execution context remain customer-side | Remains in customer systems | Customer allows limited central control plane but not data egress |

Desktop applications are clients, not the production database host. A local developer/test profile may use a local database, but a user's workstation must not silently become the authoritative shared database for a company.

## 8. Required UI state model

Replace optimistic local-only success with explicit persistence states:
- `DEMO`: seeded/sample data, visually and behaviorally isolated from live tenant data.
- `LOCAL_DRAFT`: local unsaved work, explicitly labeled and never presented as shared.
- `SAVING`: server request pending.
- `SAVED`: server confirms committed record and returns canonical ID/version.
- `SAVE_FAILED`: durable save failed; retain draft and show retry/recovery.
- `LIVE`: authenticated data loaded from the configured Zoon deployment and authorized for the current scope.
- `OFFLINE`: no server confirmation; queue only explicitly offline-safe commands with idempotency and conflict handling.

No mutation should be presented as saved before the server commits it. Local cache must be disposable and rebuildable from authorized server responses.

## 9. Implementation order and gates

1. **B0 (still OPEN):** finish identity/tenant authorization, repository contracts, privileged write census, persistence boundary scanner and strict guard, owner credential rotation/review, and local test/typecheck/build evidence. Do not claim completion from documentation alone.
2. **B1 (after B0 closure and explicit owner approval):** create a new independent Zoon Supabase/PostgreSQL project. Do not use or modify Remony. Confirm region, plan, backup/restore, and operating-cost decision with the owner.
3. **B2:** implement versioned SQL migrations, least-privilege roles, RLS, tenant-scoped constraints/indexes, audit strategy, and integration tests against the new Zoon database only.
4. **B3:** implement server-only PostgreSQL repositories and authenticated APIs; make production composition explicitly select PostgreSQL. Keep JSON/localStorage only for demo/test/local drafts.
5. **B4:** implement connector gateway contracts and Oracle first as a customer-system adapter, then SQL Server and customer PostgreSQL based on demand.
6. **B5:** introduce on-premises and hybrid deployment packaging, secret-provider adapters, backup/restore procedures, upgrade/rollback, and signed release artifacts.

## 10. Acceptance criteria

- Two organizations and multiple projects cannot read or mutate each other's Business Domain records.
- Caller-supplied organization/project/tenant identifiers cannot widen scope.
- Every create/update/transition is authorized server-side and audited.
- Policy, process, object, mapping, and automation versions are immutable once published; new changes create new versions.
- Approval decisions include verified actor identity, assigned authority, decision, reason, timestamp, and immutable event history.
- Evidence provenance and content references are tenant-scoped and access-controlled.
- PostgreSQL commits are transactional; concurrent updates use optimistic versioning or equivalent concurrency controls.
- Browser/desktop local storage contains no customer DB credentials or authoritative tenant records.
- Oracle connector tests cover least-privilege reads, denied operations, schema changes, timeout, retry, idempotency, and audit.
- Restart, multi-instance, backup, restore, and disaster-recovery tests pass for supported deployment profiles.
- UI never displays authoritative PASS or SAVED without trusted server/CI evidence.

## 11. Verification limits

This report is based on GitHub source inspection at the stated branch/commit. It is not a local execution result. No persistence scanner, unit test, E2E test, lint, TypeScript check, build, migration, live database test, or CI workflow was run as part of this report. B0 remains OPEN. The report does not authorize B1, any live database creation, SQL execution, merge, or deployment.
