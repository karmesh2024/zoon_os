# I64 — Data Governance, Privacy, Retention, Deletion, and Customer Export Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit class:** Read-only repository source and architecture audit  
**Status:** DOCUMENTED — governance controls are not yet proven end-to-end; B0 remains OPEN  
**Scope:** Data ownership/classification, controller/processor boundaries, minimization, consent, retention, legal holds, deletion propagation, tenant offboarding, export/portability, residency/subprocessors, AI prompt/log handling, backups and residual copies.

## 1. Executive decision

Zoon must implement privacy as a data-lifecycle control plane, not as a privacy-policy document or a collection of delete buttons.

**Decision:** before Business Domain production data is accepted, Zoon needs a canonical Data Governance and Lifecycle service backed by the independent Zoon database. It must record data ownership, purpose, classification, source, lawful/contractual basis as applicable, retention rule, consent/authorization where required, legal hold, export/deletion state and evidence of completion. All lifecycle actions must be tenant-scoped and server-authorized.

The default product boundary remains:
- Customer ERP/HR/CRM operational records remain in customer systems. Zoon reads them on demand through a scoped connector and stores only minimum approved observations/evidence.
- Customer-approved policies and documents may be stored in Zoon only with source, authority, scope, version and retention metadata.
- Developer source code, agent definitions, skills, tools, workflows, release artifacts and telemetry are distinct from customer business data. Developers do not receive customer prompts, payloads or PII by default.
- Zoon platform identity, security, billing/licensing and operational records have their own purpose, access and retention rules.
- Derived data (embeddings, chunks, caches, summaries, indexes and analytics) inherits the sensitivity and lifecycle obligations of its source; it is not exempt because it is derived.

No legal conclusion is made here about a particular jurisdiction or customer contract. Before onboarding customers, Zoon must map applicable Egyptian law, customer jurisdictions, sector obligations, contractual roles and cross-border transfer requirements with qualified counsel. Do not claim GDPR or any other regime compliance from this audit.

## 2. Evidence reviewed

Repository review on the isolated Track A branch included:
- `docs/P0_TRACE_PRIVACY_POLICY.md`
- `docs/ZOON_TRACK_A15_I57_MEMORY_KNOWLEDGE_AND_RETRIEVAL_DEEP_AUDIT.md`
- `docs/ZOON_TRACK_A15_I58_SOURCE_OF_TRUTH_PROVENANCE_AND_CONFLICT_RESOLUTION_AUDIT.md`
- `docs/ZOON_TRACK_A15_I59_CUSTOMER_DATA_FRESHNESS_AND_CONNECTOR_FAILURE_AUDIT.md`
- `docs/ZOON_TRACK_A15_I62_OPERATIONAL_OBSERVABILITY_AND_INCIDENT_RESPONSE_AUDIT.md`
- `docs/ZOON_TRACK_A15_I63_BACKUP_RESTORE_DISASTER_RECOVERY_AND_BUSINESS_CONTINUITY_AUDIT.md`
- `src/core/governance/trace-privacy-engine.ts`
- `src/tests/phase7-p0/p0-trace-privacy-secrets.test.ts`
- `src/components/marketplace/TenantConsentModal.tsx`
- `src/app/api/admin/knowledge-vault/[agentKey]/documents/route.ts`
- `src/app/api/admin/agents/[agentKey]/knowledge/route.ts`
- `src/app/api/admin/agents/[agentKey]/knowledge/upload/route.ts`
- `src/app/api/admin/phase2/knowledge/route.ts`
- `src/app/api/admin/phase2/semantic-memory/route.ts`
- `src/app/api/memory/kg-graph/route.ts`
- `src/lib/supabase/documents.ts`
- `src/components/knowledge-vault/KnowledgeAssetManager.tsx`
- `supabase/migrations/knowledge_vault_v2_1_migration.sql`
- `supabase-knowledge-sources-migration.sql`

The repository tree was also checked for privacy, retention, deletion, export, consent and offboarding paths. Export-related matches were limited to product/workspace/template export paths; no canonical tenant personal-data export or deletion orchestration endpoint was identified in the inspected tree.

This is a targeted repository review. It does not inspect provider-side settings, customer contracts, actual production data, external processors, legal advice, or every untracked/local file.

## 3. Findings

### I64-F01 — Data ownership and controller/processor roles are not represented as a canonical contract

The architecture audits establish customer-owned ERP data and a Zoon-managed control plane, but the inspected implementation does not establish a complete per-data-category record of:
- customer/business owner and authorized decision-maker;
- Zoon's role for the particular processing activity;
- purpose and permitted processing operations;
- data subjects/categories and recipient groups;
- applicable contract/policy and jurisdiction;
- source system and authoritative owner;
- retention/deletion rule and any legal hold.

The legal role may differ by processing activity and contract. Do not globally label Zoon as controller or processor for every data item. Model the role and responsibility by service/activity and contract.

**Risk:** teams may store or expose data without knowing who owns it, why it is held, who may request export/deletion, and who must approve exceptions.

### I64-F02 — Classification and minimization exist as partial design rules, not a complete enforced inventory

The trace privacy policy separates business, developer and security views and prohibits exposing customer raw prompts/payloads to developers by default. I62 found that policy enforcement across every logger, webhook, trace store, UI and exporter is unproven.

The inspected trace engine redacts a limited set of text patterns and object keys. This is useful defense-in-depth, but it is not a complete data-loss prevention system:
- free-form text, encoded values, nested structures and unfamiliar PII formats can evade patterns;
- the developer view includes diagnostic fields that require explicit classification and review;
- the engine contains a static mock credential vault, which is not an acceptable production secret store;
- a role label passed to a pure filtering function is not proof that the caller is authorized for that role or tenant.

**Required:** classify fields before collection/serialization, use allowlisted event schemas, minimize at source, and enforce authorization separately from presentation filtering.

### I64-F03 — Consent UI is not durable, scoped, revocable consent evidence

`TenantConsentModal.tsx` renders extension capabilities and calls `onConsentGiven` with capability IDs. In the inspected component there is no durable server-side consent record, authenticated approver identity, tenant/project scope derivation, policy/manifest digest, purpose, timestamp, expiry, withdrawal/revocation lifecycle or proof that the selected capabilities are the exact version later executed.

The component also displays strong residency/sandbox assurances that must be backed by the actual deployment and runtime configuration; UI wording alone is not evidence.

**Required:** a server-owned consent/authorization record bound to exact extension release digest, tenant, capability set, purpose, approver, policy version, effective interval and revocation state. Consent must not replace authorization or a legal/contractual basis.

### I64-F04 — Retention schedules and expiry enforcement are not established

The reviewed privacy, memory, provenance, observability and recovery documents discuss privacy, provenance and backup, but no complete machine-enforceable retention schedule was found for:
- identity and membership;
- customer business records and approved knowledge;
- connector observations and caches;
- prompts, model context, memory and embeddings;
- security audit, business history and execution traces;
- support tickets, exports and temporary files;
- Desktop local workspace and gateway queues;
- backups and restored copies.

There is no evidence of a centralized retention scheduler with per-category policy versions, legal-hold checks, deletion queues, retry states and completion evidence.

**Risk:** indefinite retention by default, inconsistent cleanup, or premature deletion of records that must be retained for a legitimate contractual, security or legal reason.

### I64-F05 — User-facing delete controls are not proof of actual deletion

`KnowledgeAssetManager.tsx` offers a delete action and reports success if its API returns success. The corresponding canonical documents route currently returns HTTP 503 for GET/POST/PATCH/DELETE pending canonical identity and ownership. This fail-closed behavior is correct and must remain until the authority boundary exists.

Other knowledge mutation paths are also blocked or require canonical ownership. The inspected legacy knowledge SQL includes broad authenticated Storage policies and a Knowledge Vault SELECT policy using `USING (true)`; I58 already concluded these legacy policies are not safe to copy into the independent tenant model.

**Risk:** a UI may claim a document was deleted even though its source object, chunks, embeddings, cached copies, extracted assertions, search indexes or backups remain. Conversely, an attempted deletion must not silently fail while the UI claims success.

### I64-F06 — No canonical tenant export/portability workflow was identified

The inspected repository tree contains export features for workspace/template artifacts, but no verified tenant-level data export workflow covering customer-owned business data held by Zoon, identity/membership records, approved knowledge, connector metadata, execution history, audit evidence, artifacts, derived indexes and file objects.

**Required:** a scoped, authenticated export request with:
- verified requester and authority;
- exact tenant/project and data categories;
- machine-readable manifest, schema/version and timestamps;
- integrity digests and object references;
- redaction of other tenants' data and secrets;
- asynchronous generation, expiry, download authorization and access audit;
- explicit exclusions for customer source-system data that Zoon does not own or hold;
- a documented portability format and deletion of temporary export packages after their retention window.

Export must not reveal platform secrets, other customers' data, or internal security material.

### I64-F07 — Tenant offboarding and deletion propagation across derived systems are not implemented as one lifecycle

I57/I58 show several memory and knowledge stores with inconsistent persistence and ownership, including process-local Maps, legacy Supabase tables, vector projections and memory retrieval. I59 requires connector observations and caches to preserve tenant/source scope. I62 separates event families. I63 shows that backups and restore consistency are not yet proven.

No canonical offboarding workflow was identified that enumerates and processes all data surfaces:
- PostgreSQL canonical records;
- object storage originals and versions;
- vector chunks, embeddings and search indexes;
- memory facts, knowledge graph relations and summaries;
- caches, localStorage, browser caches and process-local stores;
- connector sync cursors and observations;
- traces, metrics, webhooks and external telemetry;
- Desktop workspaces and customer-side gateway queues;
- export packages and temporary processing artifacts;
- backups, snapshots and disaster-recovery replicas.

**Required:** deletion orchestration with per-system acknowledgements, retry/reconciliation, tombstones where needed, and a completion certificate that states what was deleted, what was retained and why, and which residual backup copies expire on what schedule. A restored backup must re-apply deletion tombstones before serving customer data.

### I64-F08 — Legal hold, immutable audit and deletion exceptions need separate semantics

Security audit and business evidence may need controlled retention even when a user requests deletion of their account or a tenant is offboarded. That does not justify retaining all source payloads indefinitely.

The target design must separate:
- deleting or anonymizing source personal/business content where permitted;
- retaining the minimum audit fact needed to prove an authorized action or deletion;
- legal hold records with authority, scope, reason, start/release and review;
- backup expiry and restoration tombstone enforcement;
- pseudonymization where direct identifiers are no longer necessary.

A legal hold must be narrow, access-controlled, time/review bounded and auditable. It must not become a blanket “never delete” flag.

### I64-F09 — Prompt, model-context and memory minimization is not enforced end-to-end

I57 found overlapping memory systems with inconsistent ownership/retention and a context injector that can format retrieved facts as trusted user context. I58 requires source provenance and authorization before semantic ranking. I62 found raw prompt/payload exposure risks in logs and traces. I59 requires current ERP records to remain in source systems by default.

**Required:** purpose-bound context assembly, server-side scope filtering before retrieval, source classification, minimal fields, per-model/provider disclosure policy, configurable no-retain/no-train terms where supported by the provider contract, and explicit controls for storing conversation-derived memory. Do not send secrets or unnecessary customer records to a model. Do not convert a model inference into a durable business fact without provenance and the required approval.

### I64-F10 — Residency and subprocessors are UI claims rather than verified deployment facts

The consent component displays a fixed residency assurance, but this source review cannot verify actual database, object storage, backups, telemetry, model providers, support access, subprocessors, cross-region replication or disaster-recovery locations.

**Required:** maintain a versioned data-flow and subprocessor register per deployment profile (cloud, hybrid, customer-hosted), including data categories, processing purpose, location/region, transfer path, retention, encryption, support access and contractual terms. Resolve Egypt-specific and customer-sector requirements before selecting production regions/providers. Never infer residency from a UI badge or a provider's marketing page.

## 4. Target governance model

### 4.1 Data inventory record

Every data category must have a governed inventory entry:
- stable category ID and schema version;
- owner/controller/processor role per activity and contract;
- data subjects and classification;
- purpose and permitted operations;
- source of truth and data location(s);
- tenant/project scope;
- recipients and processor/subprocessor references;
- retention rule, trigger and expiry action;
- legal-hold eligibility and approval role;
- export eligibility and format;
- deletion propagation targets;
- audit evidence requirements.

### 4.2 Classification baseline

Adopt at least these classes, with more granular categories where required:
- **PUBLIC:** approved public platform information.
- **INTERNAL:** non-customer operational and developer workspace metadata.
- **CONFIDENTIAL:** customer business documents, internal workflows and non-public commercial records.
- **RESTRICTED:** personal data, HR/finance records, authentication/security events and sensitive connector observations.
- **SECRET:** credentials, private keys, tokens and recovery material. These must not be stored in ordinary application records or exposed in prompts/logs.

Classification is not authorization. Each read/write/export still requires a server-derived scope and purpose check.

### 4.3 Lifecycle state machine

Use a server-owned lifecycle:
`DISCOVERED → CLASSIFIED → PURPOSE_APPROVED → ACTIVE → RETENTION_DUE → DELETE_PENDING → DELETING → DELETED`

Alternative terminal/exception states:
`RETAINED_LEGAL_HOLD`, `ANONYMIZED`, `EXPORT_READY`, `DELETE_FAILED_RETRYABLE`, `DELETE_BLOCKED_REVIEW`.

Every transition records actor/workload, policy version, scope, reason, timestamps, affected object IDs/counts and downstream acknowledgements. State changes use idempotency keys and compare-and-swap/version checks.

### 4.4 Deletion propagation protocol

1. Verify requester authority and exact tenant/project/data scope.
2. Resolve legal hold and mandatory retention exceptions before promising deletion.
3. Freeze new ingestion and revoke affected connector grants where offboarding requires it.
4. Create a durable deletion job and immutable manifest of targets.
5. Delete or anonymize canonical rows and source objects under the approved policy.
6. Delete/rebuild vector chunks, embeddings, graph projections, summaries and caches.
7. Propagate to telemetry/processors under their supported deletion contracts; record acknowledgements or limitations.
8. Clear Desktop/gateway/local copies through signed, scoped commands where devices are online; record offline devices as pending with a deadline and risk state.
9. Record backup tombstones and ensure restored snapshots replay them before tenant access.
10. Verify by scoped absence checks and integrity evidence; issue a deletion completion report with explicit residual-copy expiry.
11. Keep only minimal audit evidence required by policy/contract/law; do not retain the deleted payload in the audit log.

Deletion is not complete merely because the primary row disappeared. If an external processor cannot confirm deletion, the status remains partial/pending and must be disclosed.

### 4.5 Export protocol

Exports are asynchronous, tenant-scoped and short-lived. A signed manifest lists every included category, file digest, schema version, creation time, exclusion and limitation. Download requires fresh authorization and is audited. Temporary packages are encrypted, expire automatically and are deleted through the same lifecycle service.

### 4.6 Retention and legal hold

Retention schedules are policy data, not hard-coded cleanup timers. A policy identifies trigger (creation, last activity, contract end, account closure, source revocation), duration, action (delete, anonymize, aggregate, retain), owner and legal basis. Legal holds override deletion only for the exact scoped records and period approved. On release, queued deletion resumes automatically.

Backups may retain deleted data until their documented expiry, but access must remain restricted and restore must replay deletion tombstones before service resumes. Do not promise immediate erasure from immutable backups unless the selected provider/process actually supports it.

## 5. Required product behavior

- Business Domain: customer admin can view data categories held by Zoon, purpose, source, retention, export and deletion status.
- Developer Platform: developer sees only their own source/artifact/workspace data and sanitized diagnostics, not customer business payloads.
- Mother Core: authorized platform operators manage tenant lifecycle and compliance evidence without unrestricted content access by default.
- Desktop: local cache/workspace classification and retention are visible; device wipe/offline deletion has an acknowledgement state.
- Customer Gateway: connector grants, queued observations and local caches are included in revocation/offboarding; customer ERP source data remains customer-controlled.
- AI/Memories: user memory, business knowledge, approved policy and live ERP observations remain separate data classes with separate retention and retrieval permissions.

## 6. Acceptance scenarios

1. Tenant A requests export: package contains only A's authorized data; no Tenant B rows, secrets or customer source-system records never held by Zoon.
2. A tenant admin requests deletion of a knowledge document: canonical source, chunks, embeddings, caches and storage objects are enumerated; UI remains pending until all required targets acknowledge.
3. A vector index is offline during deletion: deletion job remains pending and retries; the source cannot be retrieved from a stale projection after the service resumes.
4. A legal hold covers one investigation record: only that record and required evidence are retained; unrelated tenant data is deleted on schedule.
5. A backup is restored after a tenant deletion: tombstones replay before APIs become available; deleted content does not reappear.
6. An offline Desktop device misses a deletion command: offboarding reports the device as pending, revokes its credentials/leases and applies the documented reconnect/wipe process.
7. A model provider receives a prompt: only fields necessary for the approved purpose are sent; secrets and unrelated PII are absent; provider/region/retention terms match the deployment policy.
8. Customer revokes a connector: future reads stop; cached observations and derived memories follow the relevant expiry/deletion policy.
9. An employee requests deletion but payroll records are subject to a valid retention requirement: only the applicable records are held, with reason, owner, review date and access restrictions.
10. A customer exports and then closes its tenant: export package expires, deletion propagates, and the completion certificate identifies residual backup expiry without exposing retained payloads.

## 7. Implementation order

1. Before B1: approve the data ownership/classification vocabulary, inventory fields, lifecycle contracts and initial retention policy templates; identify legal/contract review questions.
2. B1/B2: implement tenant-scoped governance metadata, grants/RLS and durable lifecycle job/outbox tables in the independent Zoon project only.
3. Implement export and deletion services with idempotency, per-target acknowledgements, audit and restore tombstone replay.
4. Connect knowledge/memory/vector/object storage and telemetry processors to the lifecycle interface; keep legacy unsafe endpoints fail-closed.
5. Add Desktop and customer-gateway offline deletion/acknowledgement protocols.
6. Run cross-tenant, legal-hold, backup-restore, partial-failure and export-integrity acceptance tests.
7. Only then enable customer-facing export/deletion controls and make retention/privacy claims.

## 8. I64 finding-to-task map

| Finding | Subject | Follow-through |
|---|---|---|
| I64-F01 | Ownership and controller/processor role | PRIV-01, DATA-02 |
| I64-F02 | Classification and minimization | PRIV-02, PRIV-09, OPS-03 |
| I64-F03 | Consent evidence and revocation | PRIV-07, ID-01, ART-05 |
| I64-F04 | Retention schedule and enforcement | PRIV-03, OPS-10, DR-12 |
| I64-F05 | Delete controls vs actual deletion | PRIV-05, BD-01, MEM-03 |
| I64-F06 | Tenant export and portability | PRIV-04 |
| I64-F07 | Offboarding and deletion fan-out | PRIV-05, PRIV-10, MEM-03, DR-03, DR-08, DR-09 |
| I64-F08 | Legal holds and immutable audit | PRIV-06, OPS-02, OPS-10 |
| I64-F09 | Prompt/model/memory minimization | PRIV-09, MEM-01, MEM-03, OPS-03 |
| I64-F10 | Residency and subprocessors | PRIV-08, DR-02, DR-03 |

## 9. Change and verification record

- I64 is a documentation-only source audit.
- No application runtime code, package dependency, lockfile, SQL, migration, database, Supabase project, environment variable, credential, saved connection, Neon configuration, customer endpoint, Remony resource, deployment or provider setting was changed.
- No tests, local scanner, typecheck, lint, build, CI workflow, export, deletion, retention job or restore drill was executed.
- No customer data was exported, deleted or modified.
- **B0 remains OPEN. B1 remains BLOCKED** until B0 closure and explicit user approval.
