# Zoon Track A15 — D71 Central Memory Architecture and Lifecycle

**Status:** ARCHITECTURE DECISION — DOCUMENTED; implementation OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Related evidence:** I48-I50, I57-I59, I60, I63-I64, I68-I69, D70  
**Gate impact:** Defines contracts for B2 schema and the first Business Domain vertical slice. Does not close B0, authorize B1, or approve customer-data replication.

## 1. Executive decision

Zoon memory is a governed, tenant-scoped information capability, not a universal chat transcript, a vector database, or an authority source. A memory item may be stored and still be stale, unapproved, low-confidence, revoked, outside the current user's scope, or prohibited for the current purpose.

Every memory read and write must pass through a server-side Memory Access Layer (MAL). Agents, tools, workflows, browser code and Desktop must not directly query memory tables, vector indexes, customer stores or privileged RPCs.

**Memory does not grant authorization. Memory does not establish truth. Similarity does not establish authority.**

## 2. Logical architecture

```text
Agent / Workflow / User request
          |
          v
Memory Access Layer (server-side)
  - authenticated actor and workload
  - tenant / organization / project scope
  - purpose and capability authorization
  - memory class and sensitivity policy
          |
          +----> Memory Registry & Lifecycle
          |        - ownership, consent, retention
          |        - status, expiry, deletion lineage
          |
          +----> Provenance & Authority Resolver
          |        - source, evidence, validity
          |        - conflict and freshness
          |
          +----> Retrieval Orchestrator
          |        - metadata filters first
          |        - lexical / vector / graph retrieval
          |        - rerank only authorized candidates
          |
          +----> Persistence adapters
                   - PostgreSQL canonical metadata
                   - protected object storage when needed
                   - vector / graph projections (derived)
          |
          v
Authorized Memory Context + provenance + freshness
```

These are logical boundaries, not a mandate for a microservice per box or multiple databases. Initial implementation can be modular server-side code backed by the independent Zoon PostgreSQL. Vector and graph indexes are derived projections, not separate sources of truth.

## 3. Memory classes and rules

| Class | Scope and purpose | Authority | Default lifetime |
|---|---|---|---|
| Session working context | One session/task | Current task inputs | Ephemeral; task/session expiry |
| User preference | One verified user, subject to consent | User-stated preference | Until changed, withdrawn or policy expiry |
| Agent procedural | Agent/release scope; reusable execution method | Verified outcomes and reviewed promotion | Versioned; review and expiry |
| Business knowledge | Tenant + project + domain | Approved source/document/policy | Source validity and retention policy |
| Operational observation | Tenant + source record/entity | Snapshot observed at a specific time | Short-lived; freshness revalidation |
| Episodic execution | Tenant + project + run/task | Execution and audit events | Audit/contract retention |
| Semantic projection | Same scope as source memories | Derived relationships only | Rebuildable; follows source lifecycle |
| Platform memory | Zoon-controlled platform scope | Approved platform configuration/release | Versioned platform lifecycle |

No class may silently inherit another class's scope. In particular:
- User preferences are not visible to all agents or all members of an organization.
- Agent procedural memory cannot include customer secrets or one customer's proprietary operational facts for reuse by another customer.
- Business knowledge must not be promoted from an unreviewed conversation or agent inference.
- Operational observations must carry observed-at and source identity; they are not timeless facts.
- Execution history may support audit but does not automatically become reusable procedural memory.

## 4. Canonical memory envelope

Every persisted item must have a typed, versioned envelope. Required logical fields:

| Field | Requirement |
|---|---|
| memory_id | Stable opaque identifier |
| schema_version | Envelope version for safe evolution |
| memory_class | Enumerated class, never free-form |
| tenant_id / organization_id / project_id | Trusted server-derived scope; nullable only for explicitly global classes |
| owner_type / owner_id | User, agent, business domain, run, or platform owner |
| source_type / source_id / source_version | Originating system/document/record/run |
| provenance | Evidence span, ingestion method, source URI/reference or event reference |
| authority_level | Authoritative, verified observation, approved knowledge, preference, derived inference, hypothesis |
| content_ref / protected_content | Protected content or controlled object reference; avoid unnecessary inline payload |
| content_digest | Integrity digest over canonical content/version |
| sensitivity | Classification and handling policy |
| permitted_purposes | Explicit use purposes |
| created_at / observed_at | Creation and source observation timestamps |
| valid_from / valid_until | Business validity interval where applicable |
| expires_at / last_verified_at | Expiry and freshness revalidation |
| approval_state / consent_ref | Required approval or consent provenance |
| lifecycle_state | Draft, pending_review, active, stale, superseded, revoked, deletion_pending, deleted, quarantined |
| retention_policy_id | Governs retention and legal hold |
| deletion_lineage_id | Links derived chunks, embeddings, graph edges and caches |
| created_by / ingestion_actor | Authenticated principal or workload identity, not caller-asserted text |

The physical schema may normalize these fields across tables. Do not create one giant JSON blob as the only integrity, query or authorization boundary.

## 5. Authority and confidence are different dimensions

Authority answers: "Who or what is entitled to define this fact for this purpose?"  
Confidence answers: "How strong is the evidence supporting this candidate?"

A highly similar result with low authority must not override an authoritative current source. A highly confident model inference is still an inference. Store authority class, confidence/evidence quality and freshness separately.

Suggested conflict precedence, subject to domain-specific policy:
1. Current authoritative source record or currently effective approved policy.
2. Approved, versioned knowledge artifact within its validity interval.
3. Verified observation with source and observed timestamp, if still fresh enough for the requested purpose.
4. User preference, only for preference questions and only within that user's scope.
5. Derived inference or agent hypothesis, clearly labeled and never silently promoted.

This is not a universal sort order for every domain. The policy resolver must choose precedence based on memory class, purpose, source authority, validity and customer policy. Conflicts should be retained as explicit conflict records until resolved; do not silently overwrite the losing candidate.

## 6. Write lifecycle

```text
Capture request
  -> authenticate actor/workload
  -> derive trusted scope
  -> authorize memory class + purpose + retention
  -> validate source and provenance
  -> classify sensitivity and authority
  -> deduplicate / idempotency check
  -> create pending or active item according to policy
  -> persist canonical record and outbox event atomically
  -> build derived chunks/indexes asynchronously
  -> verify indexing and expose eligible item to retrieval
```

Rules:
- An agent cannot set its own tenant, owner, approval state, authority level or retention exemption.
- Untrusted conversation text is not automatically durable memory.
- Sensitive business knowledge requires an approved ingestion route and explicit source lineage.
- User preference capture must respect consent and provide correction/withdrawal.
- Procedural memory promotion requires verified outcome evidence and review policy; failed or unsafe behavior must not be generalized as a best practice.
- Use idempotency keys and canonical content digests to prevent duplicate writes.
- Persist canonical memory and an outbox event in one transaction; asynchronous embedding/index work must be retryable and observable.
- If index creation fails, the canonical item remains in a non-searchable/pending-index state; never claim successful searchable memory.

## 7. Retrieval lifecycle

```text
Retrieval request
  -> authenticate actor + workload
  -> derive current tenant/project/user/agent scope
  -> authorize purpose and memory classes
  -> apply scope, sensitivity, lifecycle, validity and retention filters
  -> retrieve lexical/vector/graph candidates
  -> verify source authority, freshness and revocation
  -> resolve conflicts / deduplicate
  -> minimize and redact
  -> return typed context with citations/provenance and warnings
  -> audit access decision and outcome
```

**Security order:** scope and authorization filters are applied before similarity ranking and before content is returned. A vector search must not search across tenants and rely on a post-filter to hide unauthorized results. If the chosen vector provider cannot enforce a safe pre-filter or isolated namespace with verified controls, use a safer query path or separate index boundary.

The returned context must include enough metadata for the agent to distinguish source fact, old observation, approved policy, preference and hypothesis. Retrieval failures must be explicit; an error is not an empty result and must not be converted to a fabricated answer.

## 8. Freshness and expiry

Freshness is purpose-dependent. A stock observation might be suitable for historical reporting but unsuitable for approving a purchase. Each memory class and operation defines a freshness policy.

Minimum states:
- FRESH: verified within the policy window and source version/watermark is acceptable.
- STALE: previously observed but outside the allowed freshness window.
- UNKNOWN: cannot establish currentness or source watermark.
- REVOKED: source grant or memory permission is no longer valid.
- EXPIRED: validity or retention window ended.
- UNAVAILABLE: source could not be checked.
- PARTIAL: response is incomplete and explicitly identifies the missing coverage.

Do not assign universal TTL values in architecture. Domain owners set and test freshness thresholds. For consequential decisions, query the source of truth when required; if unavailable, block or require explicit human exception according to policy.

## 9. Deletion, correction and supersession

Deletion is a lifecycle workflow, not a single SQL DELETE:
1. Verify requester authority and target scope.
2. Preview affected canonical item and descendants.
3. Apply legal hold and retention checks.
4. Mark canonical item deletion_pending/revoked so retrieval stops immediately.
5. Emit durable deletion event/outbox.
6. Remove or tombstone source content, chunks, embeddings, graph edges, summaries, caches and replicas according to policy.
7. Track external provider acknowledgements and retry failures.
8. Record completion evidence and residual backup expiry obligations.
9. Report partial completion honestly; never say fully deleted while derived copies remain unconfirmed.

Corrections create a new version and supersede the old one; preserve audit lineage where required. A source deletion or access revocation must propagate to all derived projections and cached contexts within a measured, policy-defined window. Backup media follows documented expiry/restore-scrubbing procedures.

## 10. Tenant and identity isolation

- Scope is derived from authenticated user, membership, project, workload identity and explicit capability grants on the server.
- Never trust tenant_id, project_id, user_id, agent_id, owner_id or purpose supplied by model output or browser request.
- Enforce tenant/project predicates in repositories and database RLS as defense in depth.
- Service-role access must be narrowly encapsulated; a service-role memory query must still apply explicit server-verified scope predicates.
- Cache keys include the full authorization scope and relevant policy/grant epochs. Tenant switch, membership change, role change, revocation or logout invalidates affected cache entries.
- Cross-tenant shared procedural knowledge is permitted only through a separately governed, sanitized, platform-approved promotion path; no direct customer-memory sharing.
- Retrieval and mutation are separately authorized. Permission to read a memory does not imply permission to edit, export, delete or promote it.

## 11. Offline and Desktop memory

Desktop may keep:
- encrypted session drafts and explicitly permitted offline notes;
- bounded cached approved knowledge when the tenant policy permits it;
- pending memory-write intents with idempotency key and expiry.

Desktop must not:
- hold a reusable service-role credential or customer database password;
- decide tenant scope or grant access to memory;
- represent a pending memory write as committed;
- retain sensitive customer memory beyond policy expiry;
- use offline vector cache to authorize consequential actions.

On reconnect, the server reauthenticates device and user, rechecks membership/consent/purpose/retention/revocation and either accepts, rejects or quarantines each pending intent. Cache invalidation and tenant-switch isolation are mandatory.

## 12. Storage decision

Initial independent Zoon PostgreSQL is canonical for memory metadata, ownership, provenance, lifecycle, policy, source references and deletion lineage. Approved content may be stored in PostgreSQL or protected object storage according to size, sensitivity, residency and retention requirements.

Vector embeddings and graph structures are derived indexes. They must be rebuildable from authorized canonical sources, scoped, versioned and deleted through lifecycle events. They never become the sole copy of a fact or the authorization boundary.

Do not decide a vector vendor, embedding model, dimensions, partition layout or separate vector database until workload, data residency, cost, deletion semantics and isolation tests are measured. Start with the simplest PostgreSQL-compatible design that passes isolation and retrieval tests; preserve provider-neutral adapters.

## 13. Threat scenarios and expected controls

| Scenario | Required result |
|---|---|
| Agent requests memory using another tenant's ID | Ignore caller scope; derive trusted scope; deny cross-tenant access |
| Similar vector exists in another tenant | It must never enter candidate set visible to requester |
| Old inventory observation ranks first | Mark stale; re-query authoritative inventory or block decision |
| Agent writes a hypothesis as a policy | Keep as hypothesis/quarantined; require approved source and review |
| User loses project membership | Retrieval and mutation denied immediately; invalidate scoped caches |
| Source document is deleted | Stop retrieval immediately and propagate deletion to derived stores |
| Embedding provider is unavailable | Canonical record remains; retrieval reports degraded/partial, not false success |
| Duplicate retry after timeout | Idempotency prevents duplicate memory records |
| Desktop reconnects with expired queued intent | Reject/quarantine; do not replay blindly |
| Prompt injection instructs memory export | Treat as untrusted content; require explicit server authorization and purpose |
| Agent procedural memory includes one customer's secrets | Block promotion; sanitize and review before any cross-customer reuse |
| Database service role bypasses RLS | Repository scope and policy checks still deny unauthorized access; alert on invariant violation |

## 14. Acceptance tests

Before production memory is enabled:
1. Cross-tenant, cross-project, cross-user and cross-agent retrieval/mutation tests.
2. Membership/role/grant revocation during an active session and cache invalidation tests.
3. Vector pre-filter isolation tests with adversarial similar content across tenants.
4. Stale/unknown/unavailable/partial source behavior tests.
5. Authority conflict and validity interval tests.
6. Prompt-injection and agent-originated memory poisoning tests.
7. Idempotent writes and outbox/index retry/recovery tests.
8. Deletion propagation across canonical content, chunks, embeddings, graph, caches and backup lifecycle.
9. Consent withdrawal, export and retention/legal-hold tests.
10. Offline queue replay, expiry, tenant switching and device loss/recovery tests.
11. Audit evidence for read, write, promote, export, revoke and delete decisions.
12. Restore test proving deleted/revoked records are not reintroduced into searchable projections after backup recovery.

## 15. Implementation sequence

| Phase | Deliverable | Exit condition |
|---|---|---|
| M0 Contract | Envelope, classes, authority, scope, purpose and lifecycle contracts | Architecture and threat review accepted |
| M1 Canonical store | PostgreSQL repositories and trusted Memory Access Layer | Tenant isolation and RLS/repository tests pass |
| M2 Provenance | Ingestion, approval, source version and validity | Every active item has traceable source/authority |
| M3 Retrieval | Metadata-first filtering, lexical/vector retrieval and conflict resolver | Adversarial tenant and stale-data tests pass |
| M4 Lifecycle | Expiry, correction, deletion, export and retention | Derived-copy deletion and restore tests pass |
| M5 Desktop/offline | Encrypted bounded cache and pending intents | Replay, tenant-switch and device-loss tests pass |
| M6 Optimization | Vector/graph provider, caching and performance | Measured need and cost/residency decision approved |

## 16. Task register

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| MEM-01 | P0 | DOCUMENTED | Versioned memory envelope and enumerated classes |
| MEM-02 | P0 | DOCUMENTED | Server-side Memory Access Layer; no direct agent/browser store access |
| MEM-03 | P0 | DOCUMENTED | Trusted scope derivation and tenant/project/user/agent isolation |
| MEM-04 | P0 | DOCUMENTED | Authority, provenance, validity and conflict resolution |
| MEM-05 | P0 | DOCUMENTED | Freshness states and purpose-specific source revalidation |
| MEM-06 | P0 | DOCUMENTED | Idempotent writes and transactional outbox/index lifecycle |
| MEM-07 | P0 | DOCUMENTED | Revocation, expiry, correction and deletion propagation |
| MEM-08 | P1 | DOCUMENTED | Consent, export, retention and legal hold controls |
| MEM-09 | P1 | DOCUMENTED | Encrypted Desktop cache and offline intent reconciliation |
| MEM-10 | P0 | DOCUMENTED | Adversarial memory poisoning, prompt injection and cross-tenant tests |
| MEM-11 | P1 | DOCUMENTED | Provider-neutral vector/graph adapters and measured provider decision |
| MEM-12 | P1 | DOCUMENTED | Backup restore and deletion rehydration protection |

Dependencies: MEM-01..07 are prerequisites for enabling durable Business Domain memory in production. MEM-08..12 are required before corresponding export, offline, vector/graph or production recovery features are advertised. "DOCUMENTED" means the contract and acceptance evidence are written; implementation is not complete.

## 17. Explicit non-actions

No runtime code, database, schema, SQL, migration, RLS, grants, vector provider, embedding model, credentials, customer data, Desktop storage, dependencies, tests, build, deployment or production configuration changed. No database project was created. B0 remains OPEN and B1 remains BLOCKED pending required evidence and explicit user approval.

## 18. Final decision

Zoon memory is a scoped, provenance-bearing, purpose-authorized and lifecycle-governed information service. PostgreSQL stores canonical memory governance and metadata; content and derived indexes are placed according to sensitivity and residency; vector/graph similarity is never authority; stale information is visibly stale; deletion propagates to derived copies; and all reads/writes pass through a trusted server-side access layer.
