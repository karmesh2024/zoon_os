# I58 — Source of Truth, Provenance, Evidence, and Conflict Resolution Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Status:** Completed as a targeted source audit; B0 remains OPEN  
**Scope:** Read-only inspection of tracked source, routes, UI, and legacy SQL. Documentation-only commit.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`

## 1. Executive decision

Zoon must not treat Memory, a vector hit, an LLM extraction, or a confidence score as a source of truth. The canonical model must distinguish:

1. **Authority:** who or what is permitted to establish or change a fact/policy.
2. **Evidence:** the exact source material or live system response supporting a claim.
3. **Assertion:** the normalized claim extracted from evidence.
4. **Validity:** when the claim applies in business time and when Zoon observed it.
5. **Lifecycle:** proposed, approved, active, superseded, revoked, expired, rejected, or disputed.
6. **Retrieval projection:** searchable chunks/embeddings derived from canonical records, never an independent authority.

A model may propose an assertion and explain its evidence. It cannot approve policy, resolve authority disputes, or promote its own inference to an operational fact.

**Recommendation:** implement a canonical Evidence & Knowledge Provenance layer in the independent Zoon PostgreSQL project after B1/B2. Do not retrofit the legacy Knowledge Vault SQL or treat its existing RAG status as production assurance.

## 2. Audited implementation evidence

### 2.1 Knowledge intake is a proposal prototype, not a trustworthy document pipeline

`src/core/phase2/knowledge-intake.ts`:
- Accepts only `documentName` and raw `content`; no immutable document ID, content digest, uploader identity, source authority, tenant/project provenance, effective dates, or parser version.
- Uses simple substring checks to emit fixed HR concepts and definitions. The resulting snippets are hard-coded rather than exact spans from the uploaded document.
- Assigns confidence values such as 0.90/0.95, but these are not calibrated probabilities or approval evidence.
- Creates `PROPOSED` entries, which is a good “silence is not approval” invariant.
- Passes the document name as source and generated evidence IDs based on time/randomness; these IDs do not resolve to a retrievable immutable evidence object.
- The `TenantContext` accepted by the guard is a plain object contract; the guard checks presence of tenant/company strings, not cryptographic or server-derived authority.

**Conclusion:** preserve the proposal-only invariant, but replace the intake provenance and authority model before production.

### 2.2 Semantic knowledge lifecycle is process-local

`src/core/phase2/semantic-memory-repository.ts` stores entries in a process-local `Map`. It provides basic tenant string matching and state transitions, but no durable transaction, version history, source object, approval decision record, effective-time conflict detection, or concurrency control. Restarting/redeploying loses state; multiple processes do not share one canonical lifecycle.

### 2.3 Legacy Knowledge Vault schema is not acceptable as the independent tenant knowledge model

`supabase/migrations/knowledge_vault_v2_1_migration.sql` defines a public table with:
- global/role/schema layer, role key, title/content, one integer version, active flag and conflict status;
- vector embedding and chunk index fields;
- `created_by` as free text;
- no organization/project/tenant ownership, immutable source document, content hash, exact source span, approval actor/decision, authority type, effective dates, observed-at timestamp, revocation, supersession link, parser/model version, or durable audit relation;
- an authenticated SELECT policy with `USING (true)`, which is not tenant isolation;
- a search function filtered by active/layer/optional role and similarity threshold, not by trusted organization/project scope.

This migration belongs to the legacy design and must not be copied blindly into the new Zoon project. The previously audited legacy SQL also includes policies that are not a safe substitute for canonical membership-based authorization.

### 2.4 Conflict scanner does not implement the advertised three-level engine

`src/core/knowledge/conflict-scanner.ts` advertises regex, semantic similarity, and LLM judge tiers, but the inspected implementation performs fixed string checks and returns regex/semantic-labelled findings. There is no actual vector comparison or LLM judge in this function. The `globalConstitution` and `docVersion` inputs are not used to establish version-aware conflict analysis. The tests cover three narrow string scenarios only.

The UI component `ConflictBanner` can display a tier badge, but a displayed “Semantic Vector” or “LLM Judge” badge is not proof those engines actually ran. UI wording must reflect measured execution evidence, not planned capability.

### 2.5 Evidence builder can create a misleading pre-execution support signal

`src/core/evidence/evidence-builder.ts` creates a `SAMPLE_DATA` evidence item with direction `SUPPORTS`, `supports_decision: true`, and confidence 0.90 when no actual query result exists, while its observed text says the query is still being checked. This is a material semantic mismatch: a pre-execution signal must never count as supporting observed data.

It also creates IDs from timestamps, records schema evidence as a string assertion, and may describe a user confirmation as confidence 1.0 without embedding a durable confirmation reference. Evidence must distinguish a plan/precondition from an observation.

### 2.6 Knowledge API and UI currently disagree about operational capability

- The canonical Knowledge Vault documents/RAG/scan/audit routes return 503 `ZOON_CANONICAL_AUTHORITY_REQUIRED`.
- Agent knowledge upload is explicitly blocked until canonical ownership exists.
- A legacy GET route still reads knowledge source metadata by `agent_id` after database-admin authorization; that is not the same as project-scoped membership authorization.
- `KnowledgeAssetManager` still presents instant 768D indexing, active vector status, and successful upload/update messaging when an API reports success. The current fail-closed routes prevent the advertised workflow from being a working canonical pipeline.
- Legacy source SQL uses broad authenticated Storage policies and a legacy authenticated-table policy; neither should be reused as a new tenant security design.

**Conclusion:** keep canonical write paths fail-closed until the independent identity and ownership boundary exists. Update UI status semantics later so “queued”, “indexed”, “approved”, and “available for retrieval” are separate server-confirmed states.

## 3. Required source-of-truth classes

| Source class | What it can establish | Required handling |
|---|---|---|
| User statement / chat | User-reported claim, preference, request, or correction | Attribute to actor and time; may be remembered as user-reported, never silently promoted to official business policy |
| LLM inference / extraction | Candidate interpretation or proposed structured assertion | Mark as model-generated, retain model/prompt/parser version and source span; require validation/approval appropriate to risk |
| Approved business document | Policy/procedure within the issuer’s authority and effective period | Verify issuer/approver, document version/hash, approval, effective dates, revocation and scope |
| Live Oracle/ERP/HR response | Current authoritative record for the queried field, subject to source-system semantics | Preserve connector/system identity, query/operation reference, observed time, freshness and response integrity; do not replace it with cached memory |
| Execution event / audit record | What Zoon actually attempted, authorized, executed, or observed | Append-only event with actor/device/worker, action envelope, policy/version references and outcome evidence |
| Platform constitution / code-enforced guardrail | Platform-wide non-overridable safety boundary | Versioned platform authority; customer documents and agent instructions cannot weaken it |

Precedence is **field- and domain-specific**, not one global ranking. A live HR system may own an employee’s current leave balance, while an approved HR policy document owns the rules for calculating entitlement. The user’s statement may be relevant context but cannot overwrite either.

## 4. Canonical evidence and provenance record

Each source artifact and extracted assertion should be independently addressable. Proposed logical fields (not a migration):

### Source artifact
- `source_id`, tenant/project/domain scope;
- source kind and authority class;
- issuer/owner and verified ingestion actor;
- original filename/media type and controlled storage object reference;
- immutable content digest (e.g. SHA-256), byte size and ingestion timestamp;
- source-system/document identifier and source version/ETag where applicable;
- classification, retention rule, legal hold if applicable;
- parser/extractor version and processing status;
- source lifecycle: received, quarantined, parsed, approved, revoked, expired, deleted.

### Evidence span / observation
- `evidence_id`, `source_id`, exact page/section/character span or structured field path;
- evidence type: document span, live connector observation, user confirmation, signed approval, execution event;
- normalized value plus protected reference to raw evidence;
- observed-at time, source event time, valid-time range where known;
- connector identity and operation/query reference for live reads (never credentials);
- digest/signature or integrity metadata;
- limitations, redactions, and freshness classification.

### Assertion / knowledge claim
- `assertion_id`, subject-predicate-object or typed domain fields;
- tenant/project/domain scope derived by the server;
- claim origin: human-authored, source-extracted, model-inferred, connector-observed;
- linked evidence IDs and exact support/contradiction direction;
- confidence kept separate from authority and approval;
- lifecycle state, version, created-by, approved-by, reason and timestamps;
- `valid_from`, `valid_to`, `observed_at`, `supersedes_id`, `revoked_at`;
- conflict group and resolution record.

An embedding/chunk is only a derived index row pointing back to the exact assertion, evidence span, source version and embedding model. Re-indexing must not change the source claim or its approval.

## 5. Lifecycle to implement

`receive → quarantine → parse → normalize → extract candidates → attach exact evidence → validate source/authority/scope → detect conflicts → submit for approval → approve/reject → activate by effective date → index asynchronously → retrieve within authorized scope → cite exact evidence → supersede/revoke/expire → propagate index and cache invalidation`

Controls:
- Upload success is not parse success; parse success is not approval; approval is not necessarily effective immediately; vector indexing is not authority.
- Each transition is server-authorized, version-checked and audited.
- Approval and audit event plus outbox record must commit atomically.
- Indexing is asynchronous and idempotent. A failed index must not roll back an approved source or pretend it is searchable.
- Revocation/supersession invalidates retrieval caches and derived chunks; historical audit evidence remains under retention policy.
- A document's new version creates a new immutable version. Do not overwrite the prior approved version.
- Unknown source authority, ambiguous scope, unresolved material conflict, or failed integrity check means no activation.

## 6. Conflict resolution policy

Do not resolve conflicts by “highest embedding similarity”, “latest upload”, LLM preference, or numeric confidence alone.

For each conflict, evaluate:
1. **Scope:** same organization, project, business domain, entity and population?
2. **Authority:** who is authorized to issue or approve this type of claim?
3. **Version:** which immutable approved version is applicable?
4. **Valid time:** what was effective at the business event time?
5. **Observed time:** when did Zoon receive/verify it?
6. **Revocation:** has it been withdrawn or superseded?
7. **Evidence:** exact source span or live source response; is it sufficient and intact?
8. **Policy rule:** does a domain-specific precedence rule decide the conflict, or must a human owner resolve it?

Outcomes: resolved-by-authority, resolved-by-effective-time, resolved-by-live-source, manual-review-required, or unresolved. For material unresolved conflicts, block consequential action and ask the authorized owner; do not synthesize a compromise rule.

## 7. Operational scenarios

### A. Two attendance policies conflict
Policy v3 is approved and effective from 1 January; v2 remains in historical records. On 10 January, an employee asks about grace period. Retrieve v3 and cite its exact clause. If a draft v4 says 10 minutes but is not approved, show it as proposed only; it cannot override v3. If v4 is approved but effective 1 February, use v3 for January events and v4 for February events.

### B. User says “the grace period is 30 minutes”
Record this as a user-reported assertion if useful. Compare it with the currently approved HR policy. Do not change the policy or train the agent to treat 30 minutes as official. If the user has HR approval authority, still require the formal policy-change workflow and evidence.

### C. Oracle live balance conflicts with cached memory
The agent retrieves a leave balance cached yesterday but a fresh Oracle response says a different value. For the current balance question, the live Oracle result wins if the connector is healthy and authorized. Mark the cached value stale; do not merge or average values. If Oracle is unavailable, say the balance cannot currently be verified and label any cached value with its observed timestamp and staleness.

### D. Approved document is revoked
A signed policy is revoked. Stop returning it as current knowledge, invalidate relevant retrieval projections/caches, and mark linked assertions revoked or superseded. Retain the audit trail and historical validity for explaining past decisions.

### E. Employee transfers departments
A policy applicable to Department A must not remain applicable after the transfer date if the employee is now in Department B. Resolve applicability using authoritative HR assignment history and event-time validity, not a permanent memory fact or a model guess.

### F. Agent retrieves an old SOP
The retrieval layer checks active version, effective interval, revocation and source scope before ranking. If only a stale version is available, return “no current approved procedure found” rather than presenting stale content as current.

### G. Memory generated from conversation
An LLM extracts “the customer prefers email” from a conversation. Store it as a proposed/user preference with conversation provenance and applicable consent/retention. It must not become a company-wide communication policy or be visible to another user without authorization.

## 8. Retrieval contract

Every answer that relies on operational knowledge should carry an internal evidence envelope:
- authorized scope and purpose;
- claim/assertion ID and version;
- source ID/version/digest;
- exact evidence span or live observation reference;
- authority and approval state;
- valid-time and observed-time;
- freshness status;
- conflicts considered and resolution basis;
- retrieval/index model metadata, where applicable.

The response layer may render a concise citation to the user. It must not fabricate page numbers, source names, “verified” labels, or citations from vector similarity alone. If no sufficient evidence exists, return insufficient evidence rather than a confident answer.

**Authorization before retrieval:** filter by server-derived scope and policy before semantic ranking. Never search globally and then filter the top-K results afterward.

## 9. B0/B1/B2 impact and implementation order

1. **B0:** complete source and callsite inventory; identify every knowledge writer, upload path, parser, vector RPC, policy transition and cache. Confirm all privileged writes fail closed until canonical authority is implemented. Run scanner, strict boundary guard, tests, typecheck and build locally; obtain owner credential rotation/revocation and provider audit confirmation.
2. **B1:** create the independent Zoon Supabase/PostgreSQL project only after B0 closure and explicit approval. No legacy Remony migration.
3. **B2:** add new migrations for source artifacts, immutable source versions, evidence spans/observations, assertions, approval decisions, conflict groups/resolutions, lifecycle events, outbox and derived retrieval indexes. Exact schema is to be designed against the completed inventory.
4. **B3:** implement one vertical slice first: approved HR policy document → exact evidence spans → proposed claims → authorized HR approval → effective activation → scoped retrieval with citations → supersession/revocation. Only then extend to other knowledge types and agent memory.

## 10. Acceptance tests required before production

- User statement cannot activate a policy.
- LLM inference cannot approve or change an assertion.
- A draft/newer document cannot override an older approved policy.
- Effective dates select the correct policy for historical and current events.
- Revoked documents disappear from current retrieval and invalidate caches.
- Exact citation resolves to the same immutable content digest and span.
- Oracle live response is distinguishable from cached memory and carries observed time.
- Oracle outage is not represented as “zero”, “no records”, or a verified cached answer.
- Cross-tenant/project retrieval is denied before vector ranking.
- Forged tenant/project IDs and caller-supplied actor IDs cannot establish authority.
- Concurrent approvals use version/CAS checks; only one valid transition wins.
- Indexing retries are idempotent and cannot create duplicate claims.
- Failed parsing, signature verification or source validation cannot activate knowledge.
- Unresolved material conflict blocks consequential execution.
- Superseded versions remain auditable but are not current retrieval candidates.
- Retention/deletion propagates to source objects, claims, chunks, embeddings and caches subject to lawful audit retention.

## 11. Files inspected

- `src/core/phase2/knowledge-intake.ts`
- `src/core/phase2/semantic-memory-contracts.ts`
- `src/core/phase2/semantic-memory-repository.ts`
- `src/core/phase2/tenant-guard.ts`
- `src/core/knowledge/conflict-scanner.ts`
- `src/core/knowledge/global-constitution.ts`
- `src/core/knowledge/hard-code-loader.ts`
- `src/core/knowledge/__tests__/conflict-scanner.test.ts`
- `src/core/evidence/evidence-builder.ts`
- `src/core/phase2/execution-evidence.ts`
- `src/app/api/admin/knowledge-vault/[agentKey]/documents/route.ts`
- `src/app/api/admin/knowledge-vault/[agentKey]/rag/route.ts`
- `src/app/api/admin/knowledge-vault/[agentKey]/scan/route.ts`
- `src/app/api/admin/knowledge-vault/[agentKey]/audit/route.ts`
- `src/app/api/admin/agents/[agentKey]/knowledge/route.ts`
- `src/app/api/admin/agents/[agentKey]/knowledge/upload/route.ts`
- `src/lib/supabase/documents.ts`
- `src/components/knowledge-vault/KnowledgeAssetManager.tsx`
- `src/components/knowledge-vault/ConflictBanner.tsx`
- `supabase/migrations/knowledge_vault_v2_1_migration.sql`
- `supabase-knowledge-sources-migration.sql`

## 12. Change and verification record

- This I58 commit adds this audit document only.
- No application runtime code, package dependency, lockfile, SQL, migration, database, Supabase project, environment variable, credential, saved connection, customer system, Remony resource, Neon setup, or deployment was changed.
- No local scanner, test suite, typecheck, lint, build, or CI workflow was executed as part of this documentation commit.
- This is a targeted source audit, not proof that all repository callsites or external provider-side configuration have been exhaustively enumerated.
- **B0 remains OPEN.** B1 database creation is not authorized by this audit or by a generic “continue” instruction.
