# Zoon Track A15 — Central Task Register and Evidence Ledger

**Purpose:** Single source of truth for unresolved findings, decisions, implementation tasks, acceptance evidence and reasons for deferral.  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Last updated:** B3-01 organization workspace evolution and local project-boundary reconciliation (2026-12-09)  
**Program status:** B0 OPEN — independent Zoon project exists; identity foundation is deployed; runtime identity, grants/RLS validation, local execution evidence, and remaining security gates are still open.

> A report is not implementation evidence. A task is COMPLETE only when its acceptance evidence is linked and verified. Documentation-only work is labeled DOCUMENTED, not COMPLETE. A task blocked by a prerequisite remains OPEN/BLOCKED and must not be silently dropped.

## 1. Status vocabulary

| Status | Meaning |
|---|---|
| COMPLETE | Implementation and all acceptance evidence verified |
| DOCUMENTED | Decision/contract/audit documented; runtime implementation not done |
| IN_PROGRESS | Implementation has started with evidence of changed code |
| OPEN | Work identified but not started or not evidenced |
| BLOCKED | Cannot proceed until a named dependency/approval is satisfied |
| DEFERRED | Explicitly postponed with reason and revisit trigger |
| NOT_APPLICABLE | Reviewed and proven unnecessary for current scope |

## 2. Program gates

| Gate | Status | Exit criteria | Why it matters |
|---|---|---|---|
| B0 — design/security closure | **OPEN** | Persistence census + strict boundary checks executed locally; privileged writes and runtime dependency reviewed; I39 schema/grants/RLS design resolved; credential exposure owner actions completed; tests/typecheck/build evidence; no Remony runtime dependency proven | Prevents building the independent platform on unsafe legacy assumptions |
| B1 — independent Zoon project | **EXISTS — readiness open** | Project `zoon-os` exists; finish configuration, credential, backup, isolation and runtime-principal evidence | Separate Zoon Auth/PostgreSQL/Storage/runtime; no Remony reuse |
| B2 — schema and policies | **FOUNDATION DEPLOYED — validation open** | Seven identity migrations are recorded; reconcile source/ledger, prove runtime principal, grants/RLS and negative tests before declaring acceptance | Establishes durable canonical authority |
| B3 — service migration | **IN PROGRESS — isolated code-only slice** | B3-01A remains blocked on DB runtime identity; safe UI/local repository corrections may proceed; no operational vertical slice until DB/API/UI/tests/docs are all accepted | Evolves existing workspace into durable organization/project persistence |

**Approval rule (reconciled 2026-12-09):** The user explicitly authorized commits to the isolated GitHub branch `security/b3-01-organization-workspace-evolution-2026-12-09`; this authorization does not permit merge to `main`, deployment, Supabase writes/migrations/GRANT/REVOKE, credential rotation, or any change to Remony. Those remain separately controlled actions.

## 3. B0 closure tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| B0-01 | P0 | OPEN | Run `npm run audit:zoon-persistence`; save JSON report, counts, SHA256 and review all callsites | I43 scanner exists but has never been executed; required before migration planning |
| B0-02 | P0 | OPEN | Run `npm run check:zoon-boundary` and `node scripts/check-zoon-db-boundary.mjs --strict`; resolve all failures and archive output | Static DB boundary guard is not verified |
| B0-03 | P0 | OPEN | Complete privileged-write, DB client, RPC, SQL, trigger, scheduled job, worker and service-role inventory | I47–I59 exposed multiple legacy and bypass paths; no exhaustive local census yet |
| B0-04 | P0 | OPEN — review documented, decisions pending | Complete I39 physical identity schema, grants, RLS and role review against target independent topology; resolve I39/I45 project metadata parity, audit/outbox taxonomy, decision-evidence retention semantics, B2.1/B2.2/B2.3 scope, operator bootstrap and Supabase role defaults. Review record: I39A. | Required to avoid trusting user_metadata or caller tenant IDs; documentation does not close the formal review or replace B2 real-project tests |
| B0-05 | P0 | BLOCKED | Owner rotates/revokes exposed Supabase and Neon credentials, audits provider access logs, checks local env/CI and decides Git history remediation; record completion without recording secrets | Credentials appeared in tracked history; code cleanup does not revoke them |
| B0-06 | P0 | OPEN | Verify no runtime/config/CI/worker path depends on Remony or generic legacy Supabase clients; classify each remaining reference | User requires Zoon to be independent |
| B0-07 | P0 | OPEN | Execute relevant tests, typecheck, lint and build; archive exact commands, commit, environment and outputs; fix baseline and branch regressions | No verified test/build evidence in current Track A history |
| B0-08 | P1 | OPEN | Reconcile AST scanner blind spots with manual imports, dynamic calls, RPC names, SQL files and external Supabase configuration | Static scanner is not full semantic dataflow analysis |
| B0-09 | P1 | OPEN | Define backup/restore, retention, deletion, incident recovery and key rotation for independent Zoon control plane | Required before durable customer identity and execution data |
| B0-10 | P1 | DOCUMENTED | Maintain one authoritative architecture decision record and close superseded/conflicting legacy contracts | I53 topology and I41 Prisma decision documented; implementation contracts still need consolidation |

### B0-04 focused review record — I39A

- **DOCUMENTED:** `docs/ZOON_TRACK_A15_I39A_PHYSICAL_SCHEMA_REVIEW_AND_B2_MINIMUM_SLICE.md` records the targeted physical-schema review and publisher/customer authority-boundary scenario (Section 9).
- **Decision:** split schema work into B2.1 identity/Developer Platform first slice, B2.2 customer tenant boundary, and B2.3 licensing/governance expansion. Do not bulk-create agent, Business Domain, connector, memory, queue, or desktop tables in identity migrations. Publisher project ownership/provisioning does not grant customer tenant membership; customer owner acceptance, customer membership, commercial entitlement, connector technical grant, business capability assignment and any publisher support delegation are separate authorities.
- **Open design resolutions:** project `description`/`metadata_version` parity with I45; separate authorization decisions, business/security audit, operator audit and outbox; define evidence snapshot/FK retention semantics; approve bootstrap/recovery and actual Supabase grants/RLS posture. Section 9 resolves the conceptual publisher/customer authority separation, but requires formal review and later negative tests.
- **Status remains OPEN:** I39A is review documentation, not formal approval, migration execution, database testing, or B0 closure.
- **Next evidence:** formal architecture/security review; then B1 only after every B0 gate is closed and the user explicitly approves the independent project.

## 4. Identity, authorization and persistence tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| ID-01 | P0 | DOCUMENTED | Implement server-only verified ExecutionContext factory deriving user, org, project, membership, roles, entitlements and policy; forged IDs rejected | I44/I45 define contract; no factory is proven |
| ID-02 | P0 | DOCUMENTED | Implement Identity/Membership/RolePermission/Entitlement/Audit repositories and organization/project APIs | First vertical slice contracts exist, no runtime implementation |
| ID-03 | P0 | OPEN | Design and test cross-org/cross-project RLS, SQL grants, service-role restrictions and transaction scopes | B0-04 then B1/B2 |
| ID-04 | P0 | DOCUMENTED | Consolidate ambiguous Supabase clients; remove false Prisma alias; fail closed on missing Zoon config | I47/I48 findings; requires census and tests |
| ID-05 | P1 | DOCUMENTED | Keep Prisma server-only and selective; SQL migrations remain single schema history; no production db push/Prisma Migrate | I41 decision; activate after B1/B2 |
| ID-06 | P1 | OPEN | Define provider-neutral crypto/key lifecycle and local development provider; test key rotation, recovery and environment isolation | Approved design direction; no production KMS cost in development |
| ID-07 | P1 | OPEN | Ensure saved connection settings contain references/metadata only, not reusable credentials in source, docs or UI state | User approved removing saved Supabase connection details; verify only after local evidence |

## 5. Business Domain, connector, knowledge and data trust tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| BD-01 | P0 | DOCUMENTED | Replace localStorage/JSON/Map canonical writes with authenticated server API and PostgreSQL repositories; explicit UI persistence states | I49/I50 show current UI can look saved while API returns 503 |
| BD-02 | P0 | DOCUMENTED | Server derives immutable tenant/org/project context; no caller tenant IDs or mutable tenant selector as authority | Prevents cross-tenant access |
| BD-03 | P0 | DOCUMENTED | Replace client-side Track 2 PASS evidence with trusted CI/server-signed evidence | I50 found UI can self-register PASS |
| CON-01 | P0 | DOCUMENTED | Implement customer-side connector gateway with outbound mTLS, workload identity and scoped tasks; one read-only connector vertical slice | I51/I60 show current connectors/gateway are mock or absent |
| CON-02 | P0 | OPEN | Separate Oracle Fusion REST, Oracle EBS APIs and Oracle Database driver implementations; test real supported endpoint only with customer authorization | They are distinct protocols, not one Oracle connector |
| CON-03 | P1 | DOCUMENTED | Connector grants, secret references, health and revocation persisted server-side; OS/customer vault integration for gateway secrets | Current connection service uses local/demo state |
| CON-04 | P1 | DOCUMENTED | Add freshness/provenance envelopes and distinguish fresh/stale/partial/unavailable/unknown/no-records | I59; prevents false LIVE DATA claims |
| CON-05 | P1 | OPEN | Implement sync cursors/CDC only after on-demand read is proven; atomic cursor+batch and gap recovery | Avoid premature data replication |
| MEM-01 | P0 | DOCUMENTED | Implement canonical Memory Access Layer with typed scope, purpose, provenance and server ExecutionContext | I57 |
| MEM-02 | P1 | DOCUMENTED | Implement durable memory versions/evidence/consent/approval/conflict/outbox; embeddings as scoped projections only | I57/I58 |
| MEM-03 | P1 | OPEN | Test cross-tenant retrieval, deletion derivatives, retention, outage semantics, model/version mismatch and prompt injection | I57/I58 acceptance set |
| DATA-01 | P1 | DOCUMENTED | Keep customer ERP records in source systems by default; do not auto-ingest Oracle results into memory | I57/I59 |

## 6. Execution, queue, approval and audit tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| EX-01 | P0 | DOCUMENTED | Implement durable WorkflowDefinition/Run/Node/Task model with immutable release pins | I55; current state manager is not durable canonical execution |
| EX-02 | P0 | DOCUMENTED | Implement PostgreSQL task queue with SKIP LOCKED, leases, fencing, heartbeat, retry classification and outbox | I56; legacy queue consumer unsafe |
| EX-03 | P0 | DOCUMENTED | Prevent timeout retry while external side effect may still be running; AbortSignal + reconciliation/unknown outcome | I55 |
| EX-04 | P0 | DOCUMENTED | One server-owned approval decision endpoint; immutable action envelope hash; atomic decision + audit + outbox | I52 |
| EX-05 | P1 | OPEN | Add worker identity separate from user/device and short-lived task-scoped capabilities | I34/I60 |
| EX-06 | P1 | OPEN | Define emergency revocation behavior for active runs by risk class, checkpoint and source-system reconciliation | I52/I55/I61 |

## 7. Desktop, customer gateway and distribution tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| DESK-01 | P0 | DOCUMENTED | Replace Map-backed device identity/workspace/secret/entitlement cache with durable OS-protected storage and independent trust | I25/I60; current classes are prototypes |
| DESK-02 | P0 | OPEN | Choose native shell after Tauri 2 vs Electron threat-model prototype; prove IPC allowlists, renderer isolation and signed build | No native packaging manifests were found in inspected tree |
| DESK-03 | P1 | OPEN | Build signed installers, code-signing pipeline, secure update, real rollback and anti-downgrade | Current updater changes in-memory state only |
| GW-01 | P0 | DOCUMENTED | Customer-side Runtime Gateway architecture: outbound-only, workload identity, scoped task envelope, private source connectivity | I60 |
| GW-02 | P0 | OPEN | Implement one customer-side service with one read-only connector and mTLS; no arbitrary SQL/shell | Required to prove Hybrid deployment |
| GW-03 | P1 | OPEN | Durable offline task queue/checkpoint, bounded signed offline lease, revocation freshness and reconnect reconciliation | Current offline tokens fail closed without pinned trust |
| GW-04 | P1 | OPEN | OS-enforced service account, secret store, network/filesystem allowlists and subprocess sandbox | A TypeScript sandbox class is not OS isolation |
| ART-01 | P0 | DOCUMENTED | Connect V1 certified package to one server-side registry, admission and install path; legacy path remains disabled | I61 confirms V1 end-to-end wiring gap |
| ART-02 | P0 | OPEN | Consolidate all publishers behind one Mother Core publication command; derive publisher authority from ExecutionContext | Multiple competing publishing authorities |
| ART-03 | P0 | DOCUMENTED | Define immutable release envelope: content/manifest digest, cert/key version, dependency lock, runtime compatibility, capabilities and evidence | I54/I61 |
| ART-04 | P0 | OPEN | Persist artifact registry, certification, listing and validation evidence in independent Zoon DB; immutable release enforcement | Current stores are Maps; B1/B2 prerequisite |
| ART-05 | P0 | OPEN | Implement customer-scoped installation admission and atomic installation+audit/outbox; bind exact release digest | Caller-supplied tenant/installer fields are not authority |
| ART-06 | P1 | OPEN | Implement license/entitlement issuance and verification using pinned trust provider, complete signed claims and revocation version | Current service deliberately blocks; old token/cache path unsafe |
| ART-07 | P1 | OPEN | Durable scoped revocation notices, monotonic versions, delivery attempts, acknowledgements and trust-anchor rotation | Existing revocation stores are Maps/localStorage |
| ART-08 | P1 | OPEN | Implement staged/canary rollout, signed update manifest, real atomic update/rollback and anti-downgrade | Current updater is simulation |
| ART-09 | P1 | DOCUMENTED | Pin release/dependency/action digests in WorkflowRun; define queued/running/emergency revocation behavior | I55/I61 |
| ART-10 | P1 | OPEN | Execute end-to-end multi-org install/update/revoke/offline/rollback acceptance suite on independent Zoon DB and real test gateway | No tests executed in this audit; depends ART-04–08 and GW-02 |

## 8. Audit-to-task closure map

| Audit | Subject | Result | Follow-through |
|---|---|---|---|
| I46 | B0 evidence ledger | DOCUMENTED; B0 open | B0-01 through B0-10 |
| I47 | Privileged DB/config/tenant scope | DOCUMENTED | B0-03, ID-01, ID-03, ID-04 |
| I48–I49 | Legacy persistence and Business Domain truth | DOCUMENTED | BD-01, BD-02, ID-04 |
| I50 | UI-to-persistence traceability | DOCUMENTED | BD-01, BD-03 |
| I51 | Customer connector/Oracle reality | DOCUMENTED | CON-01, CON-02, CON-03 |
| I52 | Approval-to-execution/audit | DOCUMENTED | EX-04, EX-06 |
| I53 | Independent PostgreSQL topology | DOCUMENTED | B1/B2 gate; ID-03 |
| I54 | Artifact ownership/version/licensing/install | DOCUMENTED | ART-01–ART-10 |
| I55 | Workflow version/run/task durability | DOCUMENTED | EX-01, EX-03, ART-09 |
| I56 | Queue/worker/lease reality | DOCUMENTED | EX-02, EX-05 |
| I57 | Memory/knowledge/retrieval | DOCUMENTED | MEM-01–MEM-03 |
| I58 | Provenance/evidence/conflicts | DOCUMENTED | MEM-02, MEM-03 |
| I59 | Customer freshness/connector failure | DOCUMENTED | CON-03–CON-05, DATA-01 |
| I60 | Desktop/customer-side runtime/hybrid | DOCUMENTED | DESK-01–DESK-03, GW-01–GW-04 |
| I61 | Artifact lifecycle/update/revocation | DOCUMENTED | ART-01–ART-10 |

## 9. Completed work versus not completed

### Verified repository changes in Track A
- Architecture/security audit documents I41–I61 added on the isolated Track A branch.
- I43 persistence census scanner and package script added, but not executed.
- I60 and I61 are source-audit/design records, not implementation commits.
- This register records all known open work and its dependency/reason.

### Not verified / not done
- No full persistence scanner output, strict DB boundary output, test suite, typecheck, lint or build result.
- No owner-confirmed credential rotation/revocation or provider log review.
- No new Zoon Supabase project, database, SQL migration or production deployment.
- No native Desktop installer, customer gateway, real Oracle connection or end-to-end artifact install/update/revocation tested.
- No runtime feature should be described as production-ready solely because a TypeScript contract/class or unit test file exists.

## 10. Operating rules for future audits and implementation

1. Every new finding gets a stable task ID here in the same work unit as its audit.
2. Every task records priority, status, reason, dependency, exact acceptance evidence and the audit that raised it.
3. When work begins, update status to IN_PROGRESS and record commit/file paths.
4. When implementation is complete, attach test command/results, build/CI evidence and relevant security acceptance results before marking COMPLETE.
5. If a task is split, create child IDs and keep the parent open until all required children are accepted.
6. If a task is deferred, record the owner decision, reason and revisit trigger; never silently delete it.
7. Decisions that change architecture update the relevant ADR and task register.
8. A source review can close an audit question, but it does not close implementation tasks.
9. No task authorizes changing Remony, main, the protected branch, live DBs, secrets, provider settings, deployment or B1 without explicit approval.
10. Review this register at the start and end of each continuation. No new topic is left without closure or a task ID.


## 11. Operational observability and incident operations — I62

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| OPS-01 | P0 | DOCUMENTED | Define canonical versioned event envelope and trusted correlation propagation; IDs must never act as authority | I62-F01; contracts duplicated and provenance not established |
| OPS-02 | P0 | DOCUMENTED | Separate security audit, business action history, execution trace and metrics contracts, access policies and retention | I62-F03; event families currently overlap |
| OPS-03 | P0 | OPEN | Implement field classification, allowlisted structured events and adversarial redaction tests across console/DB/webhook/exporter/UI/error paths | I62-F06; policy docs exist but end-to-end enforcement is unproven |
| OPS-04 | P0 | BLOCKED | Implement durable server-only audit/trace repositories and transactional outbox with explicit failure/partial-write semantics | I62-F02/F03; requires ID-01, B1/B2 |
| OPS-05 | P1 | OPEN | Define provider-neutral metrics/tracing/alert interfaces; choose vendors only after cost, residency, portability and volume review | I62-F04; no verified complete telemetry provider stack |
| OPS-06 | P1 | OPEN | Define liveness/readiness/health freshness semantics, measure workload baselines, then establish SLOs and alert ownership | I62-F04; existing 15s threshold is not a measured SLO |
| OPS-07 | P0 | DOCUMENTED | Define failure taxonomy, UNKNOWN external outcome, reconciliation-before-retry and incident lifecycle | I62-F07; I55 external callback race and rollback overclaim |
| OPS-08 | P0 | BLOCKED | Secure trace history/live-stream APIs with verified ownership, role filtering, bounded access and adversarial route tests | I62-F05; routes intentionally return 503 until canonical authority exists |
| OPS-09 | P1 | OPEN | Add privacy-preserving customer gateway health/offline/reconnect/revocation-freshness telemetry | I60/I62; depends on GW-02 and gateway workload identity |
| OPS-10 | P1 | OPEN | Define retention, deletion, legal hold, export, backup/restore and evidence integrity per event family | I62; required before customer production data is retained |

**I62 audit:** `docs/ZOON_TRACK_A15_I62_OPERATIONAL_OBSERVABILITY_AND_INCIDENT_RESPONSE_AUDIT.md` — DOCUMENTED, read-only source audit. No runtime changes or tests were executed. B0 remains OPEN; B1 remains BLOCKED.

## 12. I62 audit-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I62-F01 | Correlation provenance and duplicated IDs | OPS-01, ID-01, EX-01, EX-02 |
| I62-F02 | Legacy trace persistence and silent loss | OPS-04, B0-03, B0-06 |
| I62-F03 | Audit/business/operational log mixing | OPS-02, OPS-03, OPS-04 |
| I62-F04 | Partial metrics and alert delivery | OPS-05, OPS-06 |
| I62-F05 | Fail-closed trace routes | OPS-08, ID-01, ID-03 |
| I62-F06 | Privacy policy enforcement gap | OPS-02, OPS-03 |
| I62-F07 | Uncertain external outcomes and incident handling | OPS-07, EX-03, EX-06, OPS-10 |


## 13. Backup, restore, disaster recovery and business continuity — I63

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| DR-01 | P0 | DOCUMENTED | Define complete asset/dependency recovery inventory and versioned recovery manifest | I63-F01; no complete cross-system inventory verified |
| DR-02 | P0 | BLOCKED | Select independent Zoon PostgreSQL backup/PITR/export strategy and prove isolated restore | Requires B1 provider-plan review; no project exists yet |
| DR-03 | P0 | BLOCKED | Define Auth, Storage, configuration and object recovery/reconciliation procedure | Requires independent Zoon project and provider capability evidence |
| DR-04 | P0 | BLOCKED | Implement durable workflow/task checkpoints, lease/fencing recovery and outbox/inbox replay controls | I55/I56/I63; requires canonical persistence and execution authority |
| DR-05 | P0 | DOCUMENTED | Define external side-effect idempotency and UNKNOWN outcome reconciliation before retry | I55/I63; database rollback cannot reverse remote actions |
| DR-06 | P0 | OPEN | Implement purpose-separated encryption/signing/trust key backup, recovery, rotation and compromise procedures | I63-F05; key provider and controlled recovery process not implemented |
| DR-07 | P0 | BLOCKED | Implement immutable artifact object backup and digest/signature verification on restore | I61/I63; requires durable registry/object storage |
| DR-08 | P1 | OPEN | Implement real Desktop workspace disk persistence, encrypted export/backup and recovery-key workflow | I60/I63; current store is process-local Map |
| DR-09 | P1 | OPEN | Define customer-side gateway offline queue/checkpoint backup and reconnect/revocation reconciliation | I60/I63; gateway service not implemented |
| DR-10 | P1 | DOCUMENTED | Define customer ERP backup ownership and connector continuity contract; Zoon does not assume ERP backup responsibility | I51/I60/I63; customer data plane remains customer-owned |
| DR-11 | P0 | BLOCKED | Implement isolated restore environment and post-restore tenant/RLS/grant/security validation | Requires B1/B2 and canonical identity |
| DR-12 | P1 | OPEN | Define tiered RPO/RTO and retention from measured workload, customer requirements and provider costs | No workload baselines or provider plan verified |
| DR-13 | P0 | OPEN | Implement immutable/off-account backup protection, monitoring, integrity checks and restore-drill evidence | No backup job or restore evidence verified |
| DR-14 | P0 | OPEN | Create incident-specific recovery runbooks and conduct timed restore/failover exercises | Requires DR-02 through DR-13 implementation |

**I63 audit:** `docs/ZOON_TRACK_A15_I63_BACKUP_RESTORE_DISASTER_RECOVERY_AND_BUSINESS_CONTINUITY_AUDIT.md` — DOCUMENTED, read-only source/design audit. No backup, restore, provider configuration, database or recovery drill was executed. B0 remains OPEN; B1 remains BLOCKED.

## 14. I63 audit-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I63-F01 | Missing complete recovery inventory | DR-01, DR-02, DR-03, DR-13 |
| I63-F02 | Workflow/task state not yet durable | DR-04, EX-01, EX-02, EX-03, EX-05 |
| I63-F03 | External side effects and uncertain outcomes | DR-05, EX-03, EX-06, OPS-07 |
| I63-F04 | Desktop workspace persistence and recovery | DR-08, DESK-01, DESK-02, DESK-03 |
| I63-F05 | Encryption/signing key recovery | DR-06, OPS-10, ART-06, ART-07 |
| I63-F06 | Artifact package/registry recoverability | DR-07, ART-04, ART-05, ART-07, ART-08 |
| I63-F07 | Auth/Storage/database coordinated recovery | DR-02, DR-03, DR-11, ID-01, ID-03 |
| I63-F08 | Customer ERP data ownership | DR-09, DR-10, GW-02, GW-03, CON-01, CON-03 |
| I63-F09 | Backup integrity and restore proof | DR-11, DR-12, DR-13, DR-14, OPS-10 |


## 15. Data governance, privacy, retention, deletion and customer export — I64

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| PRIV-01 | P0 | DOCUMENTED | Define data ownership and controller/processor responsibility per processing activity, contract and deployment; identify accountable customer/Zoon owners | I64-F01; no canonical responsibility inventory |
| PRIV-02 | P0 | DOCUMENTED | Define classification, data inventory, purpose limitation and field-level minimization across DB, Storage, prompts, traces, exports and Desktop | I64-F02; existing trace policy is not an end-to-end inventory |
| PRIV-03 | P0 | DOCUMENTED | Define versioned retention schedules, trigger events, expiry actions, legal-hold checks and enforceable lifecycle jobs for each data category | I64-F04; no centralized enforceable schedule verified |
| PRIV-04 | P0 | DOCUMENTED | Implement tenant-scoped export/portability requests, signed manifest, integrity digests, temporary package expiry and access audit | I64-F06; no canonical tenant data export path identified |
| PRIV-05 | P0 | DOCUMENTED | Implement idempotent deletion orchestration across canonical rows, objects, vectors, memory, caches, processors, Desktop/gateway and backup tombstones; provide partial/completion evidence | I64-F05/F07; UI delete controls do not prove propagation |
| PRIV-06 | P0 | DOCUMENTED | Implement narrow legal-hold workflow, approval/review/release, minimal audit retention, anonymization and backup expiry/tombstone semantics | I64-F08; immutable audit must not become blanket indefinite retention |
| PRIV-07 | P0 | DOCUMENTED | Persist server-authorized consent/capability grants bound to tenant, exact release digest, purpose, approver, policy version, expiry and revocation | I64-F03; current consent modal is presentation/callback only |
| PRIV-08 | P1 | OPEN | Build deployment-specific residency, data-flow and subprocessor register; verify regions, transfers, support access, backups and contractual terms, including Egypt/customer requirements | I64-F10; UI residency claims are not provider evidence |
| PRIV-09 | P0 | DOCUMENTED | Enforce prompt/model-context minimization, retrieval scope before ranking, provider disclosure policy, memory consent and redaction tests | I64-F02/F09; I57/I62 expose inconsistent memory/log paths |
| PRIV-10 | P1 | DOCUMENTED | Implement tenant offboarding state machine, connector revocation, export window, device/gateway acknowledgement, deletion deadlines and final certificate | I64-F07; no unified offboarding lifecycle identified |
| DATA-02 | P0 | DOCUMENTED | Maintain canonical data-category inventory linking owner, purpose, source, scope, classification, retention, export/deletion and derived projections | I64-F01/F02/F04; foundational governance metadata |

**I64 audit:** `docs/ZOON_TRACK_A15_I64_DATA_GOVERNANCE_PRIVACY_RETENTION_DELETION_AND_EXPORT_AUDIT.md` — DOCUMENTED, read-only source audit. No data export/deletion, retention job, database, provider or runtime change was executed. B0 remains OPEN; B1 remains BLOCKED.

## 16. I64 audit-to-task closure map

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



## 17. Tenant lifecycle, onboarding, suspension, recovery and offboarding — I65

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| TEN-01 | P0 | DOCUMENTED | Define tenant lifecycle states, guarded transitions, reason codes, CAS/versioning, idempotency and immutable lifecycle history | I65-F01; current Tenant status enum is only ACTIVE/SUSPENDED/ARCHIVED |
| TEN-02 | P0 | DOCUMENTED | Define separate tenant, membership, commercial subscription, entitlement, device/workload and execution state machines | I65-F01/F04/F05/F07; prevent status conflation |
| TEN-03 | P0 | DOCUMENTED | Implement server-authorized, idempotent tenant onboarding/provisioning with verified owner, invitation, default project/domain/roles and compensating recovery | I65-F02; current onboarding endpoint intentionally returns 503 |
| TEN-04 | P0 | DOCUMENTED | Enforce opaque server-derived ExecutionContext and verified membership/role on every lifecycle command; forged IDs rejected | I65-F03; TenantContext shape is not authority |
| TEN-05 | P0 | DOCUMENTED | Consolidate subscription/license/entitlement state and signed issuance/verification behind Mother Core; test webhook authenticity, replay and reconciliation | I65-F04; legacy gates fragmented, token trust provider fail-closed |
| TEN-06 | P0 | DOCUMENTED | Implement durable device/workload enrollment, OS-protected key custody, signed heartbeat, revocation version, bounded offline lease and re-enrollment | I65-F05/F06; current registries/caches are process-local |
| TEN-07 | P0 | DOCUMENTED | Implement reason-coded suspension/reinstatement orchestration across sessions, API admission, runs/tasks, artifacts, connectors, devices and external side-effect reconciliation | I65-F07; no unified suspension workflow verified |
| TEN-08 | P0 | DOCUMENTED | Separate member removal from tenant closure; integrate tenant closure with I64 export/retention/deletion and I63 restore tombstones | I65-F08; lifecycle domains currently disconnected |
| TEN-09 | P0 | DOCUMENTED | Implement durable offboarding case, owner approval, export/hold window, downstream acknowledgements, retry/reconciliation and final closure certificate | I65-F09; no complete offboarding workflow identified |
| TEN-10 | P0 | DOCUMENTED | Persist lifecycle state + append-only audit + transactional outbox atomically; notification retries independent of committed state | I65-F10; I62/I47/I52 evidence gaps |

**I65 audit:** `docs/ZOON_TRACK_A15_I65_TENANT_LIFECYCLE_ONBOARDING_SUSPENSION_AND_OFFBOARDING_AUDIT.md` — DOCUMENTED, read-only source audit. No onboarding, suspension, reinstatement, device revocation, offboarding, database or runtime change was executed. B0 remains OPEN; B1 remains BLOCKED.

## 18. I65 audit-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I65-F01 | Tenant state machine | TEN-01, TEN-02 |
| I65-F02 | Safe idempotent onboarding | TEN-03, ID-01, ID-02 |
| I65-F03 | Trusted membership/actor scope | TEN-04, ID-01, ID-03 |
| I65-F04 | Commercial state and entitlement authority | TEN-05, ART-06 |
| I65-F05 | Device/workload enrollment and revocation | TEN-06, DESK-01, GW-03 |
| I65-F06 | Durable Desktop cache and offline policy | TEN-06, DESK-01, ART-07 |
| I65-F07 | Suspension/reinstatement orchestration | TEN-07, EX-06, EX-02 |
| I65-F08 | Member removal vs tenant closure/data deletion | TEN-08, PRIV-05, PRIV-10, DR-12 |
| I65-F09 | Offboarding and final closure | TEN-08, TEN-09, PRIV-04, PRIV-05 |
| I65-F10 | Atomic lifecycle audit/outbox/notifications | TEN-10, OPS-01, OPS-02, OPS-04 |



## 19. Usage metering, billing, quotas and credit ledger — I66

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| BILL-01 | P0 | DOCUMENTED | Define canonical commercial domain boundaries for subscription, entitlement, quota, reservation, usage, ledger, invoice/payment and settlement | I66-F01/F02/F05; existing concepts are split across local engines and schemas |
| BILL-02 | P0 | DOCUMENTED | Define append-only double-entry credit ledger with integer minor units, balanced journals, compensating entries and immutable references | I66-F05; no durable authoritative ledger proven |
| BILL-03 | P0 | DOCUMENTED | Implement idempotent quota reservation/capture/release and concurrency-safe limit enforcement | I66-F03/F04/F06; process-local counters and pre-dispatch increment risk |
| BILL-04 | P0 | DOCUMENTED | Implement trusted usage event envelope, event deduplication, provenance, run/task/provider/model attribution and late-event handling | I66-F06/F09; no durable ingestion/deduplication proof |
| BILL-05 | P0 | DOCUMENTED | Implement immutable versioned rate cards and deterministic settlement; separate Zoon units from BYOK/provider charges | I66-F08/F09; no complete pricing/rate snapshot model |
| BILL-06 | P0 | DOCUMENTED | Implement invoice, payment attempt/webhook, refund, chargeback and period-close lifecycle with signature/replay validation | I66-F08/F10; no payment/finance lifecycle proven |
| BILL-07 | P0 | DOCUMENTED | Implement separate developer payable/revenue-share and customer budget accounts with reconciled settlement | I66-F08; developer/platform/customer money must not be pooled |
| BILL-08 | P1 | OPEN | Define Egypt market currency, tax, settlement, payment provider and merchant-of-record requirements with business/legal owner | I66-F08; EGP, VAT, payment and payout assumptions not approved |
| BILL-09 | P0 | DOCUMENTED | Add adversarial concurrency/property tests for overspend, duplicate events, retries, partial failure, UNKNOWN outcomes, refund and ledger invariants | I66-F03/F04/F06/F10; no verified finance acceptance suite |
| BILL-10 | P1 | OPEN | Define usage analytics, cost attribution, budget alerts, anomaly detection and customer/developer reporting without leaking other tenants | I66-F09; source metrics do not establish tenant-safe finance reporting |

**I66 audit:** `docs/ZOON_TRACK_A15_I66_USAGE_METERING_BILLING_QUOTAS_AND_CREDIT_LEDGER_AUDIT.md` — DOCUMENTED, read-only source audit. No runtime billing implementation, financial transaction, database, payment provider, test, build or deployment was executed. B0 remains OPEN; B1 remains BLOCKED.

## 20. I66 audit-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I66-F01 | Desktop usage meter is process-local | BILL-03, BILL-04 |
| I66-F02 | Hard-coded commercial plan catalog and device plan assignment | BILL-01, BILL-05, TEN-05 |
| I66-F03 | Resource ledger is in-memory and non-atomic | BILL-02, BILL-03, EX-02 |
| I66-F04 | Usage increments before connector dispatch succeeds | BILL-03, BILL-04, EX-03 |
| I66-F05 | No proven append-only credit ledger | BILL-02 |
| I66-F06 | No durable idempotent usage ingestion/settlement | BILL-03, BILL-04, BILL-09, OPS-04 |
| I66-F07 | Entitlement trust provider deliberately fail-closed | BILL-01, ART-06, ID-06 |
| I66-F08 | Pricing/revenue share/payment lifecycle incomplete | BILL-05, BILL-06, BILL-07, BILL-08 |
| I66-F09 | Usage attribution and cost dimensions incomplete | BILL-04, BILL-05, BILL-10 |
| I66-F10 | Reconciliation and finance controls unproven | BILL-02, BILL-06, BILL-07, BILL-09 |



## 21. AI model cost governance and provider routing — I67

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| MODEL-01 | P0 | DOCUMENTED | Establish Mother Core server-authoritative model policy and provider-neutral gateway contract across Developer, Business Domain and customer-side runtime | I67-F01/F02; multiple competing routing paths |
| MODEL-02 | P0 | DOCUMENTED | Build versioned provider/model/region catalog with capability, context, modality, tool, structured-output and streaming profiles | I67-F02/F10; hard-coded catalogs are incomplete |
| MODEL-03 | P0 | DOCUMENTED | Implement policy-aware routing using trusted tenant context, classification, residency, approved provider list, quality, latency and cost | I67-F02/F08 |
| MODEL-04 | P0 | DOCUMENTED | Require fallback to re-run data-egress, region, capability, payer, credential and I66 budget checks before payload transfer | I67-F03/F10; fallback is a new egress decision |
| MODEL-05 | P0 | DOCUMENTED | Integrate immutable I66 rate-card versions, quota reservations, per-run/per-agent caps and actual usage settlement | I67-F04/F05/F11 |
| MODEL-06 | P0 | DOCUMENTED | Define explicit payer/credential ownership modes: Zoon-managed, Developer BYOK, Customer BYOK, Customer-side local and contract-included | I67-F06/F12 |
| MODEL-07 | P0 | DOCUMENTED | Implement provider credential references, secret broker, OS/customer-boundary custody, rotation, revocation and no-secret telemetry | I67-F06/F07 |
| MODEL-08 | P0 | DOCUMENTED | Implement trusted provider usage evidence, unknown-usage handling, request correlation, deduplication and provider invoice reconciliation | I67-F05; adapter not proven wired to all paths |
| MODEL-09 | P0 | DOCUMENTED | Enforce data classification, regional residency, customer egress approval, retention terms and customer-side/local routing | I67-F08 |
| MODEL-10 | P0 | DOCUMENTED | Extend pinned model/version governance to all production Agents, workflows, fallbacks and prompt-policy releases with golden/adversarial certification | I67-F09 |
| MODEL-11 | P0 | DOCUMENTED | Add routing/fallback/secret-isolation/budget concurrency tests and degraded-mode semantic safety tests | I67-F03/F06/F10/F11 |
| MODEL-12 | P1 | OPEN | Define model quality/cost SLOs, provider risk scorecards, regional availability and contract-specific price/discount policy | I67-F04/F10; requires measured workloads and commercial/provider contracts |

**I67 audit:** `docs/ZOON_TRACK_A15_I67_AI_MODEL_COST_GOVERNANCE_AND_PROVIDER_ROUTING_AUDIT.md` — DOCUMENTED, read-only source audit. No model API request, provider credential, runtime code, DB, payment, test, build or deployment was executed. B0 remains OPEN; B1 remains BLOCKED.

## 22. I67 audit-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I67-F01 | Multiple model routing paths | MODEL-01, MODEL-02 |
| I67-F02 | Hard-coded routing not tenant-policy-derived | MODEL-02, MODEL-03 |
| I67-F03 | Fallback changes provider without proven policy re-check | MODEL-04, MODEL-11 |
| I67-F04 | Duplicate/static pricing and unknown-model default | MODEL-05, BILL-05 |
| I67-F05 | Simulated/estimated or incompletely wired usage telemetry | MODEL-08, BILL-04 |
| I67-F06 | BYOK custody/ownership incomplete end-to-end | MODEL-06, MODEL-07 |
| I67-F07 | Provider env credentials and fallback fail-closed controls | MODEL-07, MODEL-11 |
| I67-F08 | Data sovereignty not integrated into routing | MODEL-03, MODEL-09 |
| I67-F09 | Model pinning isolated to MTS | MODEL-10 |
| I67-F10 | Capability and degraded-mode compatibility gaps | MODEL-02, MODEL-04, MODEL-11 |
| I67-F11 | No proven dispatch-boundary budget reservation | MODEL-05, BILL-03 |
| I67-F12 | Developer/customer/platform payer ambiguity | MODEL-06, BILL-07 |



## 23. Platform threat model and trust boundaries — I68

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| THREAT-01 | P0 | DOCUMENTED | Implement canonical server-side ExecutionContext issuer; prohibit caller-created/cast contexts; test authentication, membership, entitlement, audience, expiry and resource scope | I68-F01/F06 |
| THREAT-02 | P0 | DOCUMENTED | Remove demo/default secrets and hard-coded connector credential fixtures from production paths; scan full Git history and rotate any real exposed credentials | I68-F02/F10; critical credential hygiene |
| THREAT-03 | P0 | DOCUMENTED | Replace caller-supplied identity, tenant, approval and license booleans with canonical authority and durable approval lookups | I68-F02/F03 |
| THREAT-04 | P0 | DOCUMENTED | Build connector egress gateway with URL canonicalization, host/IP allowlists, DNS rebinding/redirect protections and TLS destination identity | I68-F04; customer network boundary |
| THREAT-05 | P0 | DOCUMENTED | Harden webhook verification: no default secret or deployed dev bypass; raw-body HMAC, timestamp window, replay/idempotency store and rotation | I68-F05 |
| THREAT-06 | P0 | DOCUMENTED | Make TenantContext provenance server-verifiable and enforce scope predicates/RLS/grants on every repository operation | I68-F06, ID-01 |
| THREAT-07 | P0 | DOCUMENTED | Prove OS-enforced Desktop/Worker sandbox, filesystem/network restrictions, resource limits and secret isolation on supported platforms | I68-F07 |
| THREAT-08 | P0 | DOCUMENTED | Persist grants, connector registrations, approvals, revocations and security audit; enforce atomic revocation-at-use across instances | I68-F08, OPS-01 |
| THREAT-09 | P0 | DOCUMENTED | Constrain service-role memory/data access to narrow server-only scoped repositories/RPCs; adversarial cross-tenant tests | I68-F09, MEM-01 |
| THREAT-10 | P0 | DOCUMENTED | Establish workload identity, signed immutable task envelope, lease/fencing, single-use grant and revocation checks at side-effect boundary | I68-F11, EX-01/EX-02 |
| THREAT-11 | P0 | DOCUMENTED | Make approval consumption, audit and outbox/task creation atomic; idempotent retries and UNKNOWN side-effect reconciliation | I68-F12, EX-03, OPS-04 |
| THREAT-12 | P0 | DOCUMENTED | Enforce AI-provider egress policy and reauthorize every fallback for data classification, region, payer and budget | I68-F13, MODEL-03/MODEL-04 |
| THREAT-13 | P1 | DOCUMENTED | Complete artifact supply-chain trust: immutable digest, publisher, provenance, dependency lock, anti-downgrade, signing-key rotation and revocation | I68-F14, ART-01/ART-02 |
| THREAT-14 | P1 | DOCUMENTED | Complete independent audit, incident response, immutable backup, restore and key/artifact recovery drills | I68-F15, OPS-01, DR-01 |
| THREAT-15 | P0 | OPEN | Run integrated adversarial threat scenarios across identity, tenants, desktop, worker, connector, AI, finance and offboarding; retain evidence and remediation sign-off | I68 TH-01..TH-15; requires implementation and isolated test environment |

**I68 audit:** `docs/ZOON_TRACK_A15_I68_PLATFORM_THREAT_MODEL_AND_TRUST_BOUNDARY_AUDIT.md` — DOCUMENTED, read-only threat-model audit. No runtime remediation, DB, secret, CI, penetration test, build, merge or deployment was performed. B0 remains OPEN; B1 remains BLOCKED.

## 24. I68 finding-to-task closure map

| Finding | Subject | Follow-through |
|---|---|---|
| I68-F01 | ExecutionContext contract has no issuer | THREAT-01 |
| I68-F02 | Demo trust state and embedded sample credential material | THREAT-02, THREAT-08 |
| I68-F03 | Caller-supplied proxy approval/identity selectors | THREAT-03 |
| I68-F04 | Connector destination/SSRF controls unproven | THREAT-04 |
| I68-F05 | Default webhook secret and development bypass | THREAT-05 |
| I68-F06 | Tenant guard checks shape, not provenance | THREAT-06 |
| I68-F07 | Desktop sandbox not proven OS-enforced | THREAT-07 |
| I68-F08 | Process-local grants/revocations/registries | THREAT-08 |
| I68-F09 | Service-role memory path increases blast radius | THREAT-09 |
| I68-F10 | Hard-coded connector credential fixtures/synthetic health | THREAT-02, THREAT-04 |
| I68-F11 | Workload/task authority binding incomplete | THREAT-10 |
| I68-F12 | Approval, audit and side effect lifecycle split | THREAT-11 |
| I68-F13 | AI provider fallback egress policy incomplete | THREAT-12 |
| I68-F14 | Artifact supply-chain and update trust | THREAT-13 |
| I68-F15 | Incident, backup and recovery evidence incomplete | THREAT-14 |



## 25. B0 closure master reconciliation — I69

**Reconciliation:** `docs/ZOON_TRACK_A15_I69_B0_CLOSURE_MASTER_RECONCILIATION.md`  
**Decision:** B0 remains OPEN; B1 remains BLOCKED. No P0 B0 gate is evidenced COMPLETE.

| B0 item | Reconciled status | Evidence / closure requirement |
|---|---|---|
| B0-01 persistence AST census | OPEN — not executed | Run scanner locally, review all findings/errors, archive JSON and SHA256 |
| B0-02 normal + strict DB boundary | OPEN — not executed | Run both commands; strict debt must be zero or explicitly reviewed |
| B0-03 privileged-write census | OPEN — partial audits only | Complete routes/actions/RPC/SQL/triggers/jobs/workers/service-role inventory |
| B0-04 I39 physical identity/RLS/grants | DOCUMENTED — review open | I39 physical design exists; complete formal review and then actual B2 DB tests |
| B0-05 exposed credential rotation/provider logs | BLOCKED — owner action | Owner rotates/revokes affected Supabase and Neon credentials and reviews provider logs; never share secrets |
| B0-06 Remony independence | OPEN — partial evidence | Prove no Zoon runtime/config/worker/desktop/CI path resolves to Remony |
| B0-07 tests/typecheck/lint/build | OPEN — not executed | Exact-HEAD local commands and outputs required |
| B0-08 scanner blind-spot review | OPEN | Manual reconciliation of dynamic imports, RPC, SQL, server actions and external config |
| B0-09 backup/recovery/retention/key lifecycle | DOCUMENTED — implementation open | I62-I64/I63 define requirements; actual independent project drills remain later gates |
| B0-10 architecture decision consolidation | DOCUMENTED — closeout open | I39/I41/I53 and I69 are current decisions; reconcile conflicts if discovered |

### I69 closure map

| I69 conclusion | Existing tasks affected |
|---|---|
| Local persistence and boundary commands have not been evidenced | B0-01, B0-02, B0-08 |
| Privileged writer and legacy dependency review remains incomplete | B0-03, B0-06 |
| I39 is a physical design package, not an applied/tested schema | B0-04, ID-03 |
| Historical credentials require owner rotation and provider audit | B0-05, ID-07 |
| Exact-HEAD tests/typecheck/lint/build remain unverified | B0-07 |
| Recovery/privacy/retention designs exist but need implementation | B0-09, DR-01–DR-14, PRIV-01–PRIV-10 |
| B1 must not start before B0 evidence and explicit approval | B1 gate |

### Execution order agreed for closure

1. Collect local verification evidence on the exact Track A branch.
2. Complete owner credential rotation/revocation and provider log review.
3. Finish privileged-write and Remony dependency inventory.
4. Review and accept I39 schema/grants/RLS design.
5. Reconcile the evidence; close B0 only if every mandatory P0 gate is satisfied.
6. Only then ask for explicit B1 approval (new project owner, region, plan and budget).

No new architecture-only audit should replace these evidence actions. Continue existing tasks; do not silently downgrade any P0 requirement. No database, SQL, credential, provider, production, merge or deployment action was performed by I69.


## 26. Business Domain data ownership and storage boundaries — D70

**Decision record:** `docs/ZOON_TRACK_A15_D70_BUSINESS_DOMAIN_DATA_OWNERSHIP_AND_STORAGE_BOUNDARIES.md`  
**Status:** DOCUMENTED architecture decision; no runtime implementation.  
**Gate:** Supports B2 and the Business Domain vertical slice. Does not close B0 or authorize B1.

### Core ownership decisions

- Zoon's independent PostgreSQL is the source of truth for Zoon-owned identity, organizations/projects, entitlements, Business Domain governed configuration, connector grants, execution metadata, audit and evidence references.
- Customer operational records (ERP/HR/CRM, invoices, inventory, payroll, orders) remain in the customer's source system by default; no wholesale replication into Zoon.
- Customer access occurs through a server-side/customer-side Connector Gateway with least-privilege entity/operation grants, revocation-at-use and typed freshness/provenance envelopes.
- Desktop is not a database server, authorization authority or connector-secret vault. Local data is limited to encrypted drafts and explicitly permitted, bounded caches.
- Initial topology remains one independent Zoon control-plane database, not one database per customer. Optional customer-hosted/on-premises data-plane storage is a deployment choice requiring an explicit sovereignty contract.
- Memory is partitioned into session, user preference, agent procedural, business knowledge, operational observation, episodic execution, semantic projection and platform memory. Similarity/confidence never substitutes for authorization or source authority.
- Offline mode permits drafts and policy-approved pending intents only; consequential writes, approvals, entitlement/security changes and current-state reads are blocked by default. Reconnect requires server reauthorization, idempotency and outcome reconciliation.

### D70 task register

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| DATA-OWN-01 | P0 | DOCUMENTED | Inventory each persisted entity with owner, source of truth, purpose, classification, location, retention and deletion |
| DATA-OWN-02 | P0 | DOCUMENTED | API-only canonical Business Domain access with trusted tenant/project scope and repository predicates |
| DATA-OWN-03 | P0 | DOCUMENTED | Connector grants, operation allowlists, revocation-at-use and freshness contract |
| DATA-OWN-04 | P0 | DOCUMENTED | Separate operational observations from approved knowledge and authoritative customer records |
| DATA-OWN-05 | P0 | DOCUMENTED | Typed memory classes, provenance, validity, scoped retrieval, conflict resolution and deletion lineage |
| DATA-OWN-06 | P1 | DOCUMENTED | Encrypted local drafts/cache, tenant-switch isolation and expiry |
| DATA-OWN-07 | P1 | DOCUMENTED | Offline intent queue with idempotency, expiry and server reauthorization on reconnect |
| DATA-OWN-08 | P1 | DOCUMENTED | Cloud/hybrid/customer-hosted deployment profiles and residency policy |
| DATA-OWN-09 | P1 | DOCUMENTED | Retention, export, deletion and backup-expiry controls |
| DATA-OWN-10 | P1 | DOCUMENTED | Adversarial tests for cross-tenant memory, stale data, offline replay, deletion and revocation |

### Traceability to earlier findings

| Prior finding | D70 decision / task |
|---|---|
| I48-I50: Business Domain persistence is local JSON/localStorage/Map, API 503 | DATA-OWN-01, DATA-OWN-02 |
| I51: connector path is not a production customer gateway | DATA-OWN-03, DATA-OWN-08 |
| I57-I58: memory provenance, tenant scope and source authority gaps | DATA-OWN-04, DATA-OWN-05, DATA-OWN-10 |
| I59: source freshness and failure semantics missing | DATA-OWN-03, DATA-OWN-04 |
| I60: Desktop/customer-side runtime boundary | DATA-OWN-06, DATA-OWN-07, DATA-OWN-08 |
| I63: local state and recovery/key lifecycle unproven | DATA-OWN-06, DATA-OWN-09 |
| I68: caller-supplied identity, trust and revocation gaps | DATA-OWN-02, DATA-OWN-03, DATA-OWN-10 |

No database, schema, SQL, credentials, customer source, local storage, runtime code, dependencies, tests, deployment or production configuration changed. B0 remains OPEN; B1 remains BLOCKED pending I69 evidence and explicit approval.


## 27. Central memory architecture and lifecycle — D71

**Decision record:** `docs/ZOON_TRACK_A15_D71_CENTRAL_MEMORY_ARCHITECTURE_AND_LIFECYCLE.md`  
**Status:** DOCUMENTED architecture contract; implementation OPEN.  
**Gate:** Required for B2 memory schema and production Business Domain memory; does not close B0 or authorize B1.

### Core decisions

- All memory reads and writes pass through a server-side Memory Access Layer; no direct agent/browser/Desktop access to canonical stores or privileged memory RPC.
- Memory is typed: session working, user preference, agent procedural, business knowledge, operational observation, episodic execution, semantic projection and platform memory.
- Every persisted item carries trusted scope, owner, source/provenance, authority class, validity, freshness, sensitivity, permitted purposes, lifecycle and deletion lineage.
- Authority and confidence are separate. Similarity never establishes truth or authorization; retrieval applies trusted scope/purpose/lifecycle filters before similarity ranking.
- Operational observations are timestamped and freshness-bound; stale/unknown/unavailable/partial states must be explicit.
- Canonical PostgreSQL metadata/lifecycle is authoritative; vector and graph indexes are derived, rebuildable projections.
- Writes use idempotency and transactional outbox; deletion/revocation immediately blocks retrieval and propagates through chunks, embeddings, graph edges, caches and restore lifecycle.
- Offline Desktop memory is bounded and encrypted; pending intents are reauthorized on reconnect and never treated as committed writes.

### D71 task register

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

### Traceability

| Prior finding | D71 response |
|---|---|
| I48-I50: Business Domain state in local JSON/localStorage/Map and incomplete APIs | MEM-01, MEM-02 |
| I57: mixed memory stores, raw IDs and unclear scope | MEM-01..03 |
| I58: weak provenance, authority and conflict handling | MEM-04 |
| I59: missing freshness and failure semantics | MEM-05 |
| I60/I63: Desktop state and recovery/key lifecycle gaps | MEM-09, MEM-12 |
| I64: privacy, retention, deletion and export | MEM-07, MEM-08 |
| I68: identity, trust and revocation weaknesses | MEM-02, MEM-03, MEM-07, MEM-10 |

No runtime code, database, SQL, migration, RLS, grants, vector provider, credentials, customer data, Desktop storage, dependencies, tests, build or deployment changed. B0 remains OPEN; B1 remains BLOCKED pending I69 evidence and explicit approval.


## 20. D72 — Agent execution lifecycle and control flow

**Architecture record:** `docs/ZOON_TRACK_A15_D72_AGENT_EXECUTION_LIFECYCLE_AND_CONTROL_FLOW.md` — DOCUMENTED, target end-to-end execution contract. No runtime or database implementation was performed.

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| EXEC-01 | P0 | DOCUMENTED | Canonical ingress, idempotency and correlation contract | Prevents duplicate or untraceable requests |
| EXEC-02 | P0 | DOCUMENTED | Distinct user/device/workload/agent/execution identities | Prevents identity confusion and privilege inheritance |
| EXEC-03 | P0 | DOCUMENTED | Server-derived authorization, membership, entitlement and capability sequence | Caller IDs and login state are not authority |
| EXEC-04 | P0 | DOCUMENTED | Immutable artifact/release resolution and run pinning | Prevents mutable release drift and untrusted execution |
| EXEC-05 | P0 | DOCUMENTED | Server-owned integrity-protected execution envelope | Worker/model/client cannot self-assert scope or grants |
| EXEC-06 | P0 | DOCUMENTED | MAL context assembly with provenance, authority and freshness | Extends D71; memory is context, never authorization |
| EXEC-07 | P0 | DOCUMENTED | Model Gateway, payer, budget reservation and fallback reauthorization | Extends I66/I67; prevents unapproved egress and billing |
| EXEC-08 | P0 | DOCUMENTED | Plan validation, risk classification and constrained tool contract | Blocks arbitrary model-generated SQL/shell/tool execution |
| EXEC-09 | P0 | DOCUMENTED | Exact-action approval and atomic decision/audit/outbox | Extends I52/EX-04; approval cannot be replayed for changed action |
| EXEC-10 | P0 | DOCUMENTED | Durable run/task/attempt, queue, lease, fencing and outbox | Extends ZTOE v1.1/I55/I56 |
| EXEC-11 | P0 | DOCUMENTED | Least-privilege credential broker and customer gateway dispatch | Keeps secrets out of prompts and limits customer-system access |
| EXEC-12 | P0 | DOCUMENTED | UNKNOWN external outcome, idempotency and source reconciliation | Prevents duplicate side effects after timeout/disconnect |
| EXEC-13 | P0 | DOCUMENTED | Separate security audit, business action history, execution trace and metering | Extends I62/I66; different evidence has different authority |
| EXEC-14 | P0 | DOCUMENTED | Truthful state machine, partial results and client status semantics | Prevents queued/unknown/partial work being reported as success |
| EXEC-15 | P0 | DOCUMENTED | Revocation, cancellation, recovery and restore semantics | Prevents stale capabilities/workers and resurrection of revoked state |
| EXEC-16 | P1 | DOCUMENTED | Sequence scenarios and adversarial acceptance matrix | Makes design testable before implementation |
| EXEC-17 | P1 | OPEN | Implement and prove one read-only end-to-end vertical slice on independent Zoon foundation | Requires B0 closure, B1/B2 and customer-authorized gateway |
| EXEC-18 | P1 | OPEN | Implement and prove one approved idempotent write with external reconciliation | Requires EXEC-17 plus approval and reconciliation evidence |

**D72 closure map:** ZTOE v1.1; I52, I54–I68; D70 and D71; ID-01..07; EX-01..06; OPS-01..10; DR-01..14; ART-01..10; GW-01..04. D72 consolidates these contracts into one execution lifecycle and does not supersede their task ownership.

**Not done:** No code, DB, SQL, migration, RLS, grants, credentials, provider, customer connector, Desktop package, tests, build, merge or deployment changed/executed. EXEC-01..16 are DOCUMENTED only; EXEC-17..18 remain OPEN. B0 remains OPEN; B1 remains BLOCKED. “استمر” is not authorization to create the independent Zoon project or apply schema.


## 21. D73 — Enterprise runtime architecture

**Architecture record:** `docs/ZOON_TRACK_A15_D73_ENTERPRISE_RUNTIME_ARCHITECTURE.md` — DOCUMENTED, target runtime topology and deployment boundaries. It separates Zoon Control Plane, Execution Plane and Customer Data Plane; defines the server application, separately runnable workers, optional customer-side gateway and two distinct Desktop products. Initial direction is modular server-first, not premature microservices; one independent Zoon PostgreSQL after B0/B1/B2 gates; customer source systems remain the source of truth.

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| RT-01 | P0 | DOCUMENTED | Control Plane / Execution Plane / Customer Data Plane boundaries | Prevents platform governance, execution and customer records from being conflated |
| RT-02 | P0 | DOCUMENTED | Modular server-first architecture; no premature microservice fleet | Reduces early operational complexity while preserving module boundaries |
| RT-03 | P0 | DOCUMENTED | Runtime component ownership and forbidden responsibilities | Prevents ambiguous authority and privilege sharing |
| RT-04 | P0 | DOCUMENTED | Separate deployable worker and task-scoped workload identity | Supports durable independent execution and blast-radius control |
| RT-05 | P0 | DOCUMENTED | Desktop is client only; Developer and Business products remain distinct | Prevents local client state from becoming platform authority |
| RT-06 | P0 | DOCUMENTED | Customer Runtime Gateway and private network boundary | Enables controlled access to private customer systems |
| RT-07 | P0 | DOCUMENTED | Zoon-owned versus customer-owned data placement | Protects customer source-of-truth ownership |
| RT-08 | P0 | DOCUMENTED | Communication channels and trust requirements | Internal network location is not an authorization boundary |
| RT-09 | P0 | DOCUMENTED | Initial durable queue/outbox design and broker deferral criteria | Avoids process-local queue state and premature infrastructure |
| RT-10 | P0 | DOCUMENTED | Secret, network, artifact and tenant blast-radius controls | Reduces cross-tenant and credential compromise impact |
| RT-11 | P1 | DOCUMENTED | SaaS/hybrid/customer-hosted deployment profiles and restrictions | Makes hosting promises explicit and testable |
| RT-12 | P1 | DOCUMENTED | Scaling, backpressure and service-separation criteria | Scales by measured bottleneck rather than fashion |
| RT-13 | P1 | DOCUMENTED | Failure/degraded behavior and truthful availability semantics | Prevents false success and fail-open behavior |
| RT-14 | P1 | DOCUMENTED | Version compatibility, rollout, migration and rollback principles | Prevents unsafe mixed-version deployment |
| RT-15 | P1 | DOCUMENTED | End-to-end placement scenarios and architecture acceptance tests | Makes topology testable before implementation |
| RT-16 | P1 | OPEN | Prototype and threat-review Tauri 2 versus Electron; no shell decision yet | Requires local prototype and security evidence |
| RT-17 | P1 | OPEN | Measure workload and validate PostgreSQL queue/outbox before broker decision | Avoids premature broker/Redis selection |
| RT-18 | P1 | OPEN | Define and test customer-hosted execution profile only when customer requirement exists | Requires a real customer deployment requirement and operational model |

**D73 closure map:** ZTOE v1.1, I53–I68, D70, D71 and D72. D73 defines physical placement and communication boundaries for the prior identity, artifact, execution, memory, connector, observability, metering and threat contracts; it does not supersede their task ownership.

**Not done:** No code, DB, SQL, migration, RLS, grants, credentials, provider/network configuration, Desktop package, customer gateway, tests, build, merge or deployment changed/executed. RT-01..15 are DOCUMENTED only; RT-16..18 remain OPEN. B0 remains OPEN; B1 remains BLOCKED. No authority to create the independent Zoon project or modify Remony is implied.


## 23. Customer integration and delegated operations — D74

Architecture: `docs/ZOON_TRACK_A15_D74_CUSTOMER_INTEGRATION_AND_DELEGATED_OPERATIONS_ARCHITECTURE.md`

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| CIP-01 | P0 | DOCUMENTED | Developer Company role and explicit delegated-operator boundary | Separates technical delivery from customer authority |
| CIP-02 | P0 | DOCUMENTED | Customer remains authority for data access, business approvals and revocation | Prevents vendor self-grant and customer lock-in |
| CIP-03 | P0 | DOCUMENTED | Platform, business and technical connector permission families separated | Prevents broad business roles from overriding source controls |
| CIP-04 | P0 | DOCUMENTED | Customer Integration Package contents and immutable digest contract | Makes installation and permission requests reviewable |
| CIP-05 | P0 | DOCUMENTED | End-to-end install, grant, configure, validate, operate and revoke lifecycle | Closes lifecycle gaps between publisher and customer |
| CIP-06 | P0 | DOCUMENTED | Customer Chat → Business Domain → Zoon Runtime → Connector → source flow | Establishes the authorized request path |
| CIP-07 | P0 | DOCUMENTED | Versioned customer-owned connector grant and layered enforcement | Keeps customer-side technical access enforceable |
| CIP-08 | P1 | DOCUMENTED | Delegated support consent, expiry, observability and redacted telemetry | Prevents support access becoming a backdoor |
| CIP-09 | P0 | DOCUMENTED | Multi-customer publisher/operator isolation requirements | Prevents cross-customer privilege leakage |
| CIP-10 | P0 | DOCUMENTED | Offline, failure, suspension and revocation semantics | Avoids stale authority and false success |
| CIP-11 | P0 | DOCUMENTED | Data ownership and persistence boundary aligned to D70/D71 | Customer source systems remain source of truth |
| CIP-12 | P1 | DOCUMENTED | Package/version compatibility and permission-change review | Ensures scope expansion requires customer approval |
| CIP-13 | P1 | DOCUMENTED | Required Developer, Customer Admin and Department Manager surfaces | Makes responsibilities operable in product UI |
| CIP-14 | P0 | OPEN | Implement and adversarially test delegated installation and customer grant approval | Requires B1/B2 and server-side authorization |
| CIP-15 | P0 | OPEN | Implement one read-only typed connector vertical slice with real customer-authorized source | Requires gateway workload identity and customer test system |
| CIP-16 | P0 | OPEN | Implement server-side Business Domain policy evaluation and Customer Chat execution path | Requires canonical policy and execution repositories |
| CIP-17 | P1 | OPEN | Implement support-session consent, redacted diagnostics and vendor access audit | Requires identity, audit and telemetry enforcement |
| CIP-18 | P0 | OPEN | Implement permission-aware package update, suspension and revocation reconciliation | Requires immutable releases and active-run reconciliation |
| CIP-19 | P0 | OPEN | Execute multi-customer isolation and privilege-escalation acceptance suite | Required before claiming enterprise isolation |

**D74 status:** CIP-01..13 DOCUMENTED; CIP-14..19 OPEN. No runtime implementation or customer integration was performed. B0 remains OPEN; B1 remains BLOCKED. D74 does not authorize project creation, SQL, changes to Remony, credential rotation, merge or deployment.


## 24. Digital workforce provisioning and capability-gap lifecycle — D74 refinement

Architecture refinement appended to `docs/ZOON_TRACK_A15_D74_CUSTOMER_INTEGRATION_AND_DELEGATED_OPERATIONS_ARCHITECTURE.md`. Provider baseline capabilities are distinct from customer digital-employee assignments; the organization owner approves the solution and commercial commitments; a delegated Business Domain administrator manages departments and workforce assignments; department managers define local resources and workflows within delegated limits. HR may be appointed as workforce administrator but does not automatically own every department's business policy. Capability-gap requests are classified before submission and require separate business, commercial and technical approvals. Connector remains a technical enforcement point, not the capability builder or pricing broker.

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| DWF-01 | P0 | DOCUMENTED | Provider baseline catalogue separated from customer assignments and enabled capabilities | Prevents vendor defaults becoming customer policy |
| DWF-02 | P0 | DOCUMENTED | Organization owner, Business Domain administrator, HR delegation and department manager responsibilities separated | Avoids role ambiguity and overbroad HR authority |
| DWF-03 | P0 | DOCUMENTED | Department manager owns local workflow/resource/policy proposals within delegated limits | Keeps operational design with domain experts |
| DWF-04 | P0 | DOCUMENTED | Capability-gap classification distinguishes missing capability from assignment, authorization, connector, source and input failures | Prevents unnecessary development requests and unsafe workarounds |
| DWF-05 | P0 | DOCUMENTED | User consent to submit request separated from spend, data disclosure, installation and execution approvals | Prevents consent escalation |
| DWF-06 | P0 | DOCUMENTED | Capability Request workflow, provider quote, separate commercial/business/security approvals and release acceptance | Establishes traceable provider-customer change lifecycle |
| DWF-07 | P0 | DOCUMENTED | Connector strictly technical enforcement point; not capability factory, price authority or commercial broker | Keeps commercial and technical planes separate |
| DWF-08 | P1 | DOCUMENTED | Digital employee lifecycle, department assignment and capability composition separated | Supports governed digital workforce operations |
| DWF-09 | P0 | OPEN | Implement request state machine, server-side authorization and immutable approval/audit history | Requires independent persistence and authorization foundation |
| DWF-10 | P0 | OPEN | Implement provider collaboration, quote and commercial approval workflow | Requires publisher and customer control-plane contracts |
| DWF-11 | P0 | OPEN | Implement capability catalogue, assignment and department-scoped policy enforcement | Requires canonical artifact and Business Domain repositories |
| DWF-12 | P0 | OPEN | Implement connector grant diff and activation linked to approved capability release | Requires customer gateway and scoped grant enforcement |
| DWF-13 | P0 | OPEN | Test that requester consent cannot authorize cost, data disclosure, install, grants or execution | Mandatory negative authorization tests |

**Status:** DWF-01..08 DOCUMENTED; DWF-09..13 OPEN. No implementation or customer/provider action was performed. B0 remains OPEN; B1 remains BLOCKED.


## 25. D75 — Current Business Domain, Customer Chat and Connector UI implementation audit

Architecture record: `docs/ZOON_TRACK_A15_D75_CURRENT_UI_IMPLEMENTATION_AUDIT.md`

D75 audits the existing Business Domain workspace, Customer Chat, customer BD-CONNECT service and the separate administrative Database Connectors tab. The audit finds useful domain concepts, but local/demo persistence, hard-coded tenant/actor context, client-side approval/success state, auto-activation on generic connector approval, incomplete tenant enforcement in connector helpers and simulated production validation prevent these surfaces from being treated as enterprise authority. The `/api/zoon`, `/api/zoon/hitl-approve` and `/api/business-domains` routes currently fail closed with HTTP 503 pending canonical identity and authorization; preserve that containment.

| ID | Priority | Status | Task and acceptance evidence |
|---|---|---|---|
| UI-01 | P0 | OPEN | Replace Business Domain local/demo authority with authenticated server APIs and tenant-scoped persistence |
| UI-02 | P0 | OPEN | Derive actor, tenant, project, department and delegated role server-side; remove client-supplied identity/authority |
| UI-03 | P0 | OPEN | Implement organization tree, departments, manager delegation and digital-employee lifecycle surfaces |
| UI-04 | P0 | OPEN | Separate capability definitions/assignments/business mappings from customer connector grants |
| UI-05 | P0 | OPEN | Implement customer connector approval, grant-diff, activation, expiry and revocation state machine |
| UI-06 | P0 | OPEN | Remove automatic ACTIVE connection provisioning from generic integration approval |
| UI-07 | P0 | OPEN | Make Chat approval server-authoritative, immutable-action-bound and durably audited |
| UI-08 | P0 | OPEN | Persist conversations and execution events server-side with tenant/actor ownership and bounded local cache |
| UI-09 | P0 | OPEN | Prevent client-side tool output from claiming execution success; render only server-owned run state |
| UI-10 | P1 | OPEN | Separate Customer Connector UI from Admin Database Connectors and reconcile Supabase/Neon defaults |
| UI-11 | P0 | OPEN | Replace simulated production validation with test-only simulation and verifiable real evidence |
| UI-12 | P0 | OPEN | Add adversarial UI/API integration tests for tenant isolation, role escalation, approval replay, revocation and false success |

**D75 status:** Source-level audit and documentation completed; UI-01..12 remain OPEN. No code, UI, database, SQL, credentials, connections, tests, build, merge or deployment changed/executed. No live browser visual inspection was performed. B0 remains OPEN; B1 remains BLOCKED. D75 is inserted before the planned Agent Runtime Internals design, now D76.

D75 additional connector-screen findings: `CustomerConnectionStudio` still has fixed tenant/domain defaults and client-service state; its customer DSN test path is intentionally fail-closed and must stay that way until tenant-scoped API/secret handling exists. Odoo form has demo credential fallback. `RealDataWorkspacePanel` exposes custom SQL through the platform-admin database query route and must be replaced in the customer workspace by typed capabilities through Zoon Runtime and the Customer Gateway. Neon demo preset must be explicitly test-only. Connector connectivity validation must remain distinct from grant approval and activation.

| ID | Priority | Status | Task and acceptance evidence |
|---|---|---|---|
| UI-13 | P0 | OPEN | Remove fixed tenant/domain defaults from customer Connector Studio; derive trusted customer scope server-side |
| UI-14 | P0 | OPEN | Replace customer-facing arbitrary SQL workspace with typed capability calls through Zoon Runtime and customer Gateway |
| UI-15 | P0 | OPEN | Remove implicit demo credential fallback from production Odoo/customer connector flows; use customer-scoped secret handling |
| UI-16 | P1 | OPEN | Label and isolate Neon demo preset to test-only tenant/environment; prevent demo source from appearing as customer production data |
| UI-17 | P0 | OPEN | Implement explicit server-owned connector lifecycle states; separate connectivity validation from authorization/grant activation |


## 26. D76 — Master execution portfolio and database roadmap

Architecture/portfolio record: `docs/ZOON_TRACK_A15_D76_MASTER_EXECUTION_PORTFOLIO_AND_DATABASE_ROADMAP.md`

D76 is now the governing cross-front priority and dependency plan. It consolidates B0/B1/B2/B3, I39/I41–I69, D70–D75, UI-01..17, CIP-14..19, DWF-09..13, EXEC-17..18 and RT-16..18. It establishes one active implementation front at a time and makes the current active front **B0 closure evidence + I39 schema review**. B2 schema preparation may continue offline/documentation-only, but no project or database action is permitted until B0 is evidenced closed and the user explicitly approves B1.

| Phase | Priority | Status | Scope / exit gate |
|---|---|---|---|
| P0 B0 closure | P0 Critical | OPEN | B0-01..10 evidence; exact-HEAD scans, privileged-write and Remony census, I39 review, owner credential/log attestation, tests/typecheck/lint/build |
| P1 B1 independent Zoon project | P0 Critical | BLOCKED | Only after B0 close + explicit owner/region/plan/cost approval |
| P2 B2 schema/RLS/migrations | P0 Critical | BLOCKED | Only after B1 and reviewed migration/privilege matrix |
| P3 B3 identity/org/project vertical slice | P0 Critical | BLOCKED | B2 and cross-tenant tests pass |
| P4 core publisher/artifact/capability governance | P0 High | BLOCKED | B3 stable |
| P5 Business Domain/workforce | P0 High | BLOCKED | B3 + P4 contracts |
| P6 Customer Connector/Gateway | P0 High | BLOCKED | B3 + typed capabilities + customer delegation |
| P7 Chat/Orchestration | P0 High | BLOCKED | B3/P4/P5 and authorized read-only connector path |
| P8 Runtime/memory | P0 High | BLOCKED | Identity and first vertical slice contracts |
| P9 controlled write/advanced operations | P1 | BLOCKED | Read-only path proven |
| P10 Desktop/distribution/scale | P1 | BLOCKED | Stable APIs and measured workload |

**Status distinction:** DOCUMENTED is not IMPLEMENTED. D70–D76 and earlier I-records are design/audit evidence; D75 UI-01..17, D74 CIP/DWF implementation tasks, D72 EXEC-17..18 and D73 RT-16..18 remain open. Existing targeted source changes and fail-closed API states do not establish B0 closure or end-to-end production readiness.

**Database decision:** one independent Zoon Supabase/PostgreSQL project initially, not one DB per customer; customer ERP/Oracle/SAP/CRM records remain in customer systems. Neon remains test-only; Remony unchanged. No independent Zoon project or schema has been created. SQL migrations remain the sole schema history; Prisma is selective/server-only after census and schema review.

**Current active front:** B0-01/02 local verification; B0-03/06 privileged-write and Remony dependency census; B0-04 I39 review; B0-05 owner credential rotation/provider log review; B0-07/08 exact-HEAD quality and blind-spot checks. If the user is away from the computer, only documentation/review continues and local evidence remains OPEN.

**D76 status:** portfolio ordering documented. No code, database, SQL, credentials, connections, tests, build, merge or deployment changed/executed. B0 OPEN; B1/B2 BLOCKED.

## 17. I39A + I65 tenant lifecycle and customer activation reconciliation

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| TEN-01 | P0 | DOCUMENTED | Adopt I65 tenant lifecycle states and guarded transitions: requested, verification, provisioning, active, restricted, suspension/reinstatement, closure/offboarding and exceptional partial/failure/legal-hold states; every transition uses expected version/CAS, reason, idempotency and audit/outbox | I65-F01/F07/F09; prevent a status flag from bypassing lifecycle work |
| TEN-02 | P0 | DOCUMENTED | Define lifecycle command authority and state transition matrix; prohibit arbitrary client status PATCH and client-supplied actor/tenant IDs as authority | I65-F02/F03; server-derived opaque ExecutionContext required |
| TEN-03 | P0 | DOCUMENTED | Define idempotent customer onboarding and exact-release customer acceptance, with owner/delegate approval and atomic tenant provisioning/outbox | I65-F02; acceptance is distinct from provisioning and connector approval |
| TEN-04 | P0 | DOCUMENTED | Define tenant membership invitation/acceptance/activation/suspension/removal, role ceiling, last-owner protection and scoped session/grant revocation | I65-F03/F08; membership removal must not delete global user or other memberships |
| TEN-05 | P0 | DOCUMENTED | Separate commercial subscription state from scoped entitlement grants; verify provider events and derive entitlement server-side | I65-F04; billing state and entitlement are not tenant membership or role |
| TEN-06 | P1 | DOCUMENTED | Keep device identity, workload identity and connector technical grants separate from human membership and Business Domain capability assignment; bounded expiry/revocation | I65-F05/F06; connector access must be exact workload/audience/resource/operation scoped |
| TEN-07 | P0 | DOCUMENTED | Define reason-coded suspension/reinstatement matrix; stop new admissions, reconcile in-flight external effects, re-evaluate policy and never revive revoked credentials | I65-F07; external ERP side effects cannot be assumed rolled back |
| TEN-08 | P0 | DOCUMENTED | Connect tenant closure to I64 export, retention, legal hold, deletion and I63 restore/tombstone rules; partial offboarding remains visible | I65-F08/F09; no false CLOSED state |
| TEN-09 | P1 | OPEN | Implement durable offboarding case, fan-out acknowledgements, retry/reconciliation and final closure certificate | I65-F09; requires B1/B2 and domain-specific stores |
| TEN-10 | P0 | DOCUMENTED | Specify atomic lifecycle event + outbox, event taxonomy, dedupe keys, correlation, before/after state and immutable evidence retention | I65-F10; depends on OPS-02/OPS-04 and B1/B2 for implementation |
| TEN-11 | P0 | DOCUMENTED | Enforce runtime admission conjunction: tenant lifecycle + exact release acceptance + entitlement + active membership + capability/business approval + connector grant + execution admission | I39A Section 11; prevents one grant/status from substituting for another |

### I39A/I65 review checkpoint

- **DOCUMENTED:** I39A Sections 11–13 now reconcile I65 lifecycle states with the I39 identity boundary and explicitly separate customer solution acceptance, commercial entitlement, tenant membership, Business Domain capability/approval and connector technical grant.
- **DOCUMENTED:** negative acceptance cases cover missing/revoked/expired state, stale versions, duplicate idempotency requests, publisher/customer boundary and partial offboarding.
- **OPEN:** B0-04 remains OPEN. This is not formal design approval, SQL/migration implementation, live RLS/grant testing or B0 closure.
- **Next:** resolve B2.1/B2.2/B2.3 physical ownership/FK dependency list against I22/I39/I45, then formalize B0-04 decisions. Local B0 checks and owner credential actions remain outstanding.



## 18. B2 schema package ownership reconciliation — I39A Section 14

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| SCH-01 | P0 | DOCUMENTED | Freeze package ownership: B2.1 identity/Developer Platform, B2.2 customer tenant, B2.3 licensing/entitlements; B3 is the first identity runtime vertical slice | Resolves phase-name collision between I39A and I45; D76 is the portfolio authority |
| SCH-02 | P0 | DOCUMENTED | Define B2.1 admitted tables and explicit exclusions; preserve independent Auth FK, composite organization/project membership FKs and project metadata_version | Prevents broad logical inventory from becoming an oversized first migration |
| SCH-03 | P0 | DOCUMENTED | Replace polymorphic entitlement assignment placeholder with organization- and tenant-specific assignment tables and enforceable FKs | Prevents scope_id without real referential integrity; tenant assignment waits for B2.2 |
| SCH-04 | P0 | DOCUMENTED | Define B2.2 tenant ownership, tenant memberships and tenant roles as a distinct customer security boundary | Customer users need not belong to publisher organization |
| SCH-05 | P0 | DOCUMENTED | Separate B2.1 authorization decisions, business/security audit, operator audit and transactional outbox; defer runtime task queue | Prevents evidence taxonomy collapse and premature runtime schema |
| SCH-06 | P0 | OPEN | Formal architecture/security approval of I39A Section 14, I22 Section 12 and I45 B3 phase correction; record approvers and accepted baseline | Documentation reconciliation is not formal B0-04 approval |
| SCH-07 | P0 | OPEN | Review exact DDL ordering, composite FK/index design, slug normalization, lifecycle transitions, evidence retention and migration preflight | Requires formal B0-04 review; implementation only after B1/B2 gates |
| SCH-08 | P0 | BLOCKED | Execute actual grants/RLS/service-role bypass and two-org/two-project/two-tenant negative tests on independent Zoon Postgres | Requires B1 project and approved B2 migrations; no database exists/approved yet |
| SCH-09 | P1 | DOCUMENTED | Assign customer solution acceptance to artifact/customer onboarding domain; connector grants to P6; business capabilities to P5; runtime queue/memory to P8; desktop state to P10 | Keeps domain ownership and lifecycle separate from identity schema |

### Reconciliation evidence

- **DOCUMENTED:** I39A Section 14 provides the package admission matrix, FK dependency list, domain ownership and explicit B0-04 checklist.
- **DOCUMENTED:** I45 now labels the first runtime vertical slice B3, consistent with D76; the former B2.3 label was a phase-name collision.
- **DOCUMENTED:** I22 Section 12 clarifies that its full logical catalogue is not a single B2.1 migration and replaces the polymorphic entitlement placeholder with scope-specific physical assignment tables.
- **OPEN:** B0-04 remains OPEN pending formal review, exact DDL/grants/RLS review and later real independent database tests. B1 remains blocked; no SQL/database action was performed.


## 19. B2.1 membership, RBAC, bootstrap and evidence review — I39A Section 15

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| MEM-01 | P0 | DOCUMENTED | Define organization membership states, invitation binding/acceptance/expiry, suspension, terminal revocation, reinstatement and re-admission generation | Prevents stale or misbound membership authority |
| MEM-02 | P0 | DOCUMENTED | Define membership_version CAS, idempotency, actor/reason/correlation evidence and atomic lifecycle transition | Prevents concurrent stale writes |
| MEM-03 | P0 | DOCUMENTED | Define last-active-owner invariant, serialized owner-set check, successor transfer and race acceptance test | Prevents permanent organization lockout |
| MEM-04 | P0 | DOCUMENTED | Define project-membership composite FKs and active parent-membership revalidation; no cascade deletion | Prevents cross-organization and stale-parent access |
| RBAC-01 | P0 | DOCUMENTED | Define scope-specific role/permission catalogue, stable keys, version/checksum and deny-by-default | Prevents role ambiguity and unversioned authorization |
| RBAC-02 | P0 | DOCUMENTED | Define same-scope grant ceiling, no self-promotion, no implicit org-to-project privilege inheritance, and no operator grant through org APIs | Prevents privilege escalation |
| SES-01 | P0 | DOCUMENTED | Define scoped session/delegation revocation, version-aware cache invalidation and sensitive-boundary revalidation | Prevents stale contexts while preserving unrelated memberships |
| OPS-BOOT-01 | P0 | DOCUMENTED | Define out-of-band first Platform Operator bootstrap, project/subject/empty-state guards and one-time disablement | Prevents first-signup or first-row self-promotion |
| OPS-BOOT-02 | P0 | OPEN | Approve two-person operator recovery, break-glass custody, provider ownership recovery and periodic recovery test | Requires B0-09 recovery/key-lifecycle decision |
| AUD-01 | P0 | DOCUMENTED | Separate authorization evidence, business/security audit, operator audit and transactional outbox; commit mutation + audit + outbox atomically | Prevents missing evidence and false delivery guarantees |
| AUD-02 | P0 | DOCUMENTED | Specify at-least-once outbox delivery, stable event IDs, consumer deduplication, retry and poison-event reconciliation | Avoids claiming exactly-once external side effects |
| DDL-01 | P0 | OPEN | Resolve invitation generation/uniqueness, CAS fields, owner serialization, role history, permission grammar, scoped revocation and audit/outbox physical columns | Required before exact B2.1 DDL freeze |
| TEST-01 | P0 | OPEN | Execute MEM-01..04, MEM-06..08, RBAC-01..04, OPS-BOOT-01..03, AUD-01..03 and SES-01..02 as adversarial tests on independent Zoon Postgres | Requires B1/B2; no independent DB exists/approved yet |
| REVIEW-01 | P0 | OPEN | Obtain formal owner/security approval of I39A Section 15 and record accepted baseline/approvers | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** I39A Section 15 now defines the proposed logical lifecycle, composite membership coupling, last-owner protection, grant ceiling, scoped revocation, bootstrap/recovery principles, audit/outbox atomicity and negative acceptance cases.
- **OPEN:** DDL decisions and formal approval remain outstanding; the tests are specified but not executed.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, migration, database, connection, runtime code or test execution was performed by this documentation update.


## 20. Organization invitation separation and membership generations — I39A Section 16

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| INV-01 | P0 | DOCUMENTED | Recommend separate zoon_organization_invitations lifecycle; pending/accepted/revoked/expired, hashed single-use token, issuer/acceptor evidence | Separates temporary invitation credentials from durable membership authority |
| INV-02 | P0 | DOCUMENTED | Define acceptance transaction: verified Auth email binding, invitation/issuer revalidation, membership creation, invitation consumption, audit and outbox atomically | Prevents token replay, email substitution and partial admission |
| INV-03 | P0 | DOCUMENTED | Define immutable membership generations; new UUID after terminal revocation; partial uniqueness for one current ACTIVE/SUSPENDED generation | Preserves history while permitting legitimate re-admission |
| INV-04 | P0 | DOCUMENTED | Define one pending invitation per organization + normalized email, token rotation/reissue, generic privacy-safe responses and rate limits | Prevents duplicate pending invitations and account enumeration |
| INV-05 | P0 | DOCUMENTED | Recommend immediate base membership activation on valid acceptance, with no implicit role/project/tenant/connector permissions; any regulated onboarding gate must be explicit | Keeps identity admission separate from authorization and avoids implicit privilege grants |
| INV-06 | P0 | OPEN | Approve exact email normalization, token hash/rotation parameters, partial-index predicates, locking and retention/redaction | Security and physical DDL review required |
| INV-07 | P0 | OPEN | Specify issuer authority revocation behavior, project membership/delegation revocation on generation termination, and delivery/rate-limit operations | Prevents stale invitation authority and orphaned access |
| INV-TEST-01 | P0 | OPEN | Execute INV-01..13 negative/replay/concurrency/privacy tests on independent Zoon Postgres | Requires B1/B2; tests are specified, not executed |
| INV-REVIEW-01 | P0 | OPEN | Obtain owner/security acceptance of I39A Section 16 recommended invitation/membership-generation model | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** I39A Section 16 recommends a separate invitation table, single-use hashed token, verified Auth subject/email binding, atomic acceptance, immutable membership generations and partial uniqueness for one current membership.
- **OPEN:** Activation policy, exact token/email/retention controls, DDL details and adversarial tests.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, migration, database, connection, runtime code or test execution was performed by this documentation update.


## 21. Scoped role-assignment model and immutable role versions — I39A Section 18

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| ROLE-01 | P0 | DOCUMENTED | Use separate organization-membership and project-membership role-assignment tables with real composite FKs | Avoids polymorphic scope FK and cross-scope authority |
| ROLE-02 | P0 | DOCUMENTED | Define assignment generations, ACTIVE/REVOKED/EXPIRED lifecycle, CAS version, grant/revoke actor and reason evidence | Preserves history and prevents stale concurrent mutation |
| ROLE-03 | P0 | DOCUMENTED | Define immutable role-definition versions and exact permission-version mapping/checksum | Prevents silent changes to the meaning of an existing grant |
| ROLE-04 | P0 | DOCUMENTED | Require same-scope grant ceiling, no self-escalation, no operator role via organization/project APIs | Prevents privilege escalation |
| ROLE-05 | P0 | DOCUMENTED | Define transactional role-assignment revocation when parent membership is revoked, with audit/outbox | Prevents orphaned effective authority |
| ROLE-06 | P0 | OPEN | Finalize permission-key catalogue, scope compatibility, high-risk dual-approval matrix and emergency role-version kill switch | Requires policy review before DDL freeze |
| ROLE-TEST-01 | P0 | OPEN | Execute ROLE-01..12 adversarial FK, scope, versioning, concurrency and rollback tests | Requires B1/B2 independent Postgres |
| ROLE-REVIEW-01 | P0 | OPEN | Obtain owner/security acceptance of I39A Section 18 | Documentation is not formal B0-04 approval |

- **DOCUMENTED:** separate organization/project role-assignment tables, composite membership references, immutable role versions and grant-ceiling enforcement.
- **OPEN:** final catalogue, RLS/grants, high-risk approval matrix and actual database tests. B0-04 remains OPEN; B1/B2 remain blocked.


## 22. Last-owner invariant, durable audit and transactional outbox — I39A Section 19

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| OWN-01 | P0 | DOCUMENTED | Represent organization ownership through a reserved organization-scoped owner role assignment tied to an exact active membership generation; avoid competing owner_id authority | One canonical source of owner authority |
| OWN-02 | P0 | DOCUMENTED | Serialize all owner-set mutations by locking the organization row; re-read active owners after lock and apply successor grant + outgoing-owner revoke in one transaction | Prevents concurrent last-owner race |
| OWN-03 | P0 | DOCUMENTED | Require eligible active successor, expected versions, actor authority, reason/idempotency and second approval for high-risk transfer | Prevents transfer to invalid identity and stale commands |
| OWN-04 | P0 | OPEN | Freeze exact SECURITY DEFINER command ownership, safe search_path, execute grants, direct-DML revocation and optional deferred defense-in-depth trigger | Requires exact B2 DDL/grants review |
| OWN-05 | P0 | OPEN | Define organization closure and platform/customer recovery lifecycle separately from owner revocation | Prevents bypassing last-owner invariant |
| AUD-03 | P0 | DOCUMENTED | Define durable audit identifiers, actor/subject/resource snapshots, policy versions, redaction and no cascading FK to mutable business records | Preserves evidence through offboarding/deletion |
| AUD-04 | P0 | DOCUMENTED | Define append-only application privileges, defensive mutation rejection, partition/archive and separately controlled tamper-evidence export | Makes ordinary application mutation unavailable while acknowledging privileged-owner limits |
| AUD-05 | P0 | OPEN | Approve retention/legal-hold/redaction schedule, archive destination, signing-key custody and privileged-access monitoring | Depends on B0-09 and formal governance |
| OUT-03 | P0 | DOCUMENTED | Define stable outbox event IDs, aggregate version, schema version, correlation/causation and idempotency keys | Enables deterministic trace and replay |
| OUT-04 | P0 | DOCUMENTED | Define short claim transaction, bounded lease, network delivery outside DB transaction, retry/backoff and poison-event reconciliation | Prevents long locks and lost deliveries |
| OUT-05 | P0 | DOCUMENTED | Require at-least-once semantics and consumer inbox deduplication; use provider idempotency/reconciliation for external side effects | Avoids false exactly-once guarantees |
| OUT-06 | P0 | OPEN | Freeze event payload allow-list, event schema evolution, per-consumer inbox storage and outbox retention/archive policy | Required before DDL freeze |
| OWN-TEST-01 | P0 | OPEN | Execute OWN-01..06 concurrent transfer/last-owner/rollback/direct-DML tests on independent Zoon Postgres | Requires B1/B2; not executed |
| AUD-TEST-01 | P0 | OPEN | Execute AUD-01..05 deletion, mutation-denial, atomic rollback, redaction and privileged-access tests | Requires B1/B2 plus archive/key controls |
| OUT-TEST-01 | P0 | OPEN | Execute OUT-01..07 replay, lease expiry, dedupe, timeout, poison-event and atomicity tests | Requires B1/B2 and a controlled dispatcher/consumer harness |
| I39A-REVIEW-19 | P0 | OPEN | Obtain formal owner/security approval of I39A Section 19 and record accepted baseline/approvers | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** owner-set serialization and controlled transfer; durable audit independent of mutable-row deletion; transactional outbox with at-least-once delivery and consumer deduplication.
- **OPEN:** exact physical DDL, command function/grants, retention/archive/key custody, event schema and formal approval.
- **Tests:** specified only; none executed. **B0-04:** OPEN. **B1/B2:** BLOCKED. No database, SQL, migration or runtime code was changed.


## 23. B2.1 physical migration dependency order — I39A Section 20

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| MIG-01 | P0 | DOCUMENTED | Define M00 exact-project preflight, database role/extension/exposure checks and backup checkpoint | Prevents applying migrations to Remony, Neon or an unintended Supabase project |
| MIG-02 | P0 | DOCUMENTED | Order durable identity subject + nullable Auth mapping → profile → organization → organization membership → project → project membership; memberships reference subject_id, not auth.users.id | Preserves history across Auth deletion and proves same-org/subject relationships |
| MIG-03 | P0 | DOCUMENTED | Separate versioned role/permission catalogue from organization/project role assignment tables | Keeps catalogue semantics immutable and assignment history explicit |
| MIG-04 | P0 | DOCUMENTED | Place invitation and optional ownership-transfer request records after membership and role foundations | Prevents invitations or pending transfers from becoming implicit authority |
| MIG-05 | P0 | DOCUMENTED | Create authorization/business/operator evidence and outbox before enabling mutation commands | Makes mutation + audit + outbox atomic from the first write endpoint |
| MIG-06 | P0 | DOCUMENTED | Create controlled server commands only after tables/evidence; revoke direct client DML; validate SECURITY DEFINER owner and safe search_path | Avoids broad service-role or direct-table-write bypass |
| MIG-07 | P0 | DOCUMENTED | Apply RLS, explicit grants, function execution grants and schema exposure review as a verified release gate | RLS alone is not a complete access boundary |
| MIG-08 | P0 | OPEN | Freeze exact column types, FK names, index predicates, check constraints and staged validation strategy | Required for executable DDL and migration review |
| MIG-09 | P0 | OPEN | Decide whether ownership-transfer request table is in B2.1 or deferred while retaining atomic transfer command | Avoids unnecessary scope expansion without losing transfer evidence |
| MIG-10 | P0 | OPEN | Prove Supabase managed-role/function-owner capabilities and service-role boundary on approved independent project | Requires B1; do not assume SECURITY DEFINER design is deployable unchanged |
| MIG-11 | P0 | OPEN | Approve migration rollback, backup/restore, exact target preflight and replay policy | Requires B0-09 and B0-04 review |
| MIG-TEST-01 | P0 | OPEN | Execute migration-order, clean replay, composite-FK, RLS/grants, bootstrap atomicity and two-org/two-project isolation tests | Requires B1/B2; not executed |
| MIG-REVIEW-01 | P0 | OPEN | Obtain formal approval of I39A Section 20 and freeze B2.1 migration plan | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** dependency order M00–M12, circular-FK avoidance, atomic first-owner bootstrap, evidence-before-mutation sequencing and Supabase role/grant verification gate.
- **OPEN:** exact DDL/index details, ownership-transfer table scope, function ownership feasibility, rollback/recovery and formal approval.
- **Tests:** specified only; none executed. **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL/database/runtime changes were made.


## I39A-21. Durable identity subject and physical organization/membership review

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| IDN-01 | P0 | DOCUMENTED | Recommend durable `zoon_identity_subjects.subject_id` separate from Supabase Auth account; memberships/roles reference subject ID | Prevents Auth account deletion/provider change from deleting Zoon identity history |
| IDN-02 | P0 | DOCUMENTED | Define nullable unique `auth_user_id` FK to this project's `auth.users(id)` with `ON DELETE SET NULL` | Detaches login mapping while preserving subject and membership history |
| IDN-03 | P0 | OPEN | Approve subject creation, Auth link/unlink/relink, account deletion, PII erasure and membership-offboarding command semantics | FK action alone does not revoke sessions or business access |
| IDN-04 | P0 | DOCUMENTED | Revise M01 and B2.1 identity/profile/membership FK references to use durable subject; formally reconcile prior direct-auth-FK wording | Prevents inconsistent identity keys across schema packages; formal approval remains tracked separately |
| ORG-01 | P0 | DOCUMENTED | Define organization UUID PK, canonical lowercase ASCII slug, Unicode display name, lifecycle/version and no owner_id authority | Provides stable identifiers and one canonical ownership authority |
| ORG-02 | P0 | OPEN | Approve slug reserved-word policy, immutability/rename aliases, lifecycle CHECKs and exact index names | Required before executable organization DDL |
| MEM-05 | P0 | DOCUMENTED | Define membership UUID generations, subject FK, positive CAS version, state/timestamp checks and no invitation rows in membership table | Preserves immutable admission history |
| MEM-06 | P0 | DOCUMENTED | Define composite UNIQUE `(id, organization_id, subject_id)` and partial UNIQUE current membership index for ACTIVE/SUSPENDED | Enables exact downstream composite FKs and blocks concurrent duplicate current memberships |
| MEM-07 | P0 | DOCUMENTED | Define subject/status and organization/status lookup indexes; add further indexes only from query plans | Avoids both missing access paths and premature index bloat |
| MEM-08 | P0 | OPEN | Freeze transition timestamp semantics, audit event linkage, Auth deletion policy and retention behavior | Required before DDL freeze and account-erasure acceptance |
| IDN-TEST-01 | P0 | OPEN | Test Auth deletion SET NULL, detached subject retention, attempted unsafe relink, membership/session revocation and PII erasure | Requires independent Zoon Auth/Postgres after B1/B2 |
| ORG-MEM-TEST-01 | P0 | OPEN | Test slug canonicalization/uniqueness, concurrent admission, ACTIVE↔SUSPENDED, terminal REVOKED generation, composite FK and no-cascade behavior | Requires independent Zoon Postgres; not executed |
| IDN-REVIEW-01 | P0 | OPEN | Obtain formal owner/security approval of I39A Section 21 and revised M01 identity contract | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** I39A Section 21 records the recommended durable subject model, Auth detachment semantics, organization physical contract and membership key/index/lifecycle design.
- **OPEN:** formal approval, Auth account deletion/erasure policy, revised M01 dependency, exact DDL and adversarial tests.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, migration, database, Auth, runtime or test execution was performed.


## I39A-22. Project and project-membership physical schema review

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| PRJ-01 | P0 | DOCUMENTED | Define project UUID, organization composite key, per-organization canonical slug, display name, description, status and metadata_version | Aligns physical schema with I45 metadata concurrency contract |
| PRJ-02 | P0 | DOCUMENTED | Define project FK to organization with RESTRICT and no cascade deletion of project/domain history | Project closure is lifecycle, not destructive deletion |
| PRJ-03 | P0 | OPEN | Approve exact project column names/lengths, slug/reserved-word policy, status transitions and archive restoration policy | Required before executable DDL |
| PM-01 | P0 | DOCUMENTED | Define project membership with exact composite FKs to project+organization and organization-membership generation+organization+subject | Proves all four identities/scopes belong together |
| PM-02 | P0 | DOCUMENTED | Define immutable project-membership generations, positive CAS version, ACTIVE/SUSPENDED/REVOKED lifecycle and partial uniqueness | Prevents duplicate current access and stale-generation role carryover |
| PM-03 | P0 | DOCUMENTED | Define exact-generation composite key for project role assignments and subject/status + project/status lookup indexes | Preserves scope integrity and supports core authorization queries |
| PM-04 | P0 | OPEN | Freeze parent suspension/revocation fan-out command, large-membership handling and runtime parent-state revalidation | Prevents residual project access after org membership termination |
| PM-05 | P0 | OPEN | Confirm system/bootstrap project creator attribution and archive/restore behavior | Avoids fake human actors and ambiguous terminal states |
| PRJ-PM-TEST-01 | P0 | OPEN | Test cross-org/project/subject composite-FK rejection, duplicate current membership race, re-admission generation, parent suspension/revocation and metadata CAS conflicts | Requires independent Zoon Postgres; not executed |
| PRJ-PM-REVIEW-01 | P0 | OPEN | Obtain formal owner/security approval of I39A Section 22 and exact I45 schema parity | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** I39A Section 22 records project and project-membership key/index/lifecycle recommendations and preserves the durable subject identity model.
- **OPEN:** exact DDL, project lifecycle/restore, parent fan-out behavior, I45 field parity, adversarial tests and formal approval.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, migration, database, runtime or test execution was performed.


## I39A-23. Immutable scoped role catalogue and assignment controls

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| AUTHZ-01 | P0 | DOCUMENTED | Define explicit PLATFORM / ORGANIZATION / PROJECT scope classes; platform operator roles stay outside tenant role tables | Prevents tenant admin grants from becoming platform privilege |
| AUTHZ-02 | P0 | DOCUMENTED | Define canonical permission catalogue with stable non-repurposed keys, resource/action and scope | Prevents ambiguous or silently changed permission meaning |
| AUTHZ-03 | P0 | DOCUMENTED | Define immutable role-version rows, version/checksum, DRAFT/PUBLISHED/DEPRECATED/RETIRED lifecycle | Existing assignments cannot be silently reinterpreted when role permissions change |
| AUTHZ-04 | P0 | DOCUMENTED | Define role-permission composite FKs and scope equality; prohibit wildcard and free-form permission arrays | Enforces role/permission scope compatibility |
| AUTHZ-05 | P0 | DOCUMENTED | Preserve separate organization-membership and project-membership role assignment tables pinned to exact role versions and membership generations | Prevents polymorphic scope ambiguity and stale-generation privilege carryover |
| AUTHZ-06 | P0 | DOCUMENTED | Define default-deny runtime authorization chain across subject, organization, exact membership, project, assignment, role version, permission and contextual policy | Ensures no role bypasses parent lifecycle or resource ownership checks |
| AUTHZ-07 | P0 | DOCUMENTED | Define DEPRECATED as no-new-grants and RETIRED as deny for existing pinned assignments; explicit audited role migration | Supports safe evolution and emergency withdrawal |
| AUTHZ-13 | P0 | DOCUMENTED | Reconcile legacy Section 18 assignment actor/subject references with durable `subject_id`; preserve `(role_key, scope_type, role_version)` and permission-version uniqueness | Prevents conflicting identity and catalogue contracts across design sections |
| AUTHZ-14 | P0 | DOCUMENTED | Reserve `organization.owner` from generic grant/revoke APIs; only bootstrap/ownership-transfer commands may mutate it while preserving last-owner invariant | Prevents accidental ownership escalation or removal of the final owner |
| AUTHZ-08 | P0 | OPEN | Approve final permission matrix against actual Developer Platform UI/API operations and command handlers | Candidate permission families are not authorization approval |
| AUTHZ-09 | P0 | OPEN | Decide custom organization-defined roles; recommendation is defer from B2.1 minimum slice | Avoids unreviewed privilege composition before system roles are stable |
| AUTHZ-10 | P0 | OPEN | Define Platform Operator control-plane schema, bootstrap, MFA, dual-control and emergency access | Must not reuse organization/project assignment tables |
| AUTHZ-11 | P0 | OPEN | Define separate Business Domain tenant/customer-user, connector, approval and digital-worker capability authorization model | Developer Platform roles must not grant customer-system data access |
| AUTHZ-12 | P0 | OPEN | Freeze assignment columns, partial unique predicates, exact composite FKs, reason/idempotency retention and grant ceiling | Required before executable DDL |
| AUTHZ-TEST-01 | P0 | OPEN | Test cross-scope role/permission FK rejection, no wildcard, role immutability/checksum, version pinning, DEPRECATED/RETIRED behavior and unauthorized self-promotion | Requires independent Zoon Postgres and command layer; not executed |
| AUTHZ-TEST-02 | P0 | OPEN | Test org role cannot grant project execution, project role cannot cross projects, parent membership suspension/revocation denies, stale cache/session version denies | Requires integration/runtime test harness; not executed |
| AUTHZ-TEST-03 | P0 | OPEN | Test concurrent grant/revoke CAS, duplicate current assignment, grant-ceiling enforcement, idempotent retries and audit/outbox atomicity | Requires independent Zoon Postgres; not executed |
| AUTHZ-TEST-04 | P0 | OPEN | Test owner-role generic API denial, last-owner protection under concurrent revoke/transfer, and audited privileged ownership command | Requires independent Zoon Postgres and controlled command layer; not executed |
| AUTHZ-REVIEW-01 | P0 | OPEN | Obtain formal owner/security approval of I39A Section 23 and permission-to-API matrix | Documentation is not formal B0-04 approval |

### Review checkpoint

- **DOCUMENTED:** I39A Section 23 records role/permission catalogue, immutable version semantics, scope-safe links, separate assignment tables and default-deny authorization.
- **OPEN:** final API permission matrix, custom roles, platform operator and Business Domain policy boundaries, exact DDL, adversarial/concurrency tests and formal approval.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, migration, database, runtime or test execution was performed.


## 12. Independent-Zoon baseline and legacy Remony/test-state disposition — 2026-12-09

**Controlling decision:** Independent Zoon and its approved target architecture are authoritative. The pre-separation Remony environment is historical source material only. The user confirmed that all prior users were experimental/test users, not real customers. No legacy user, organization, tenant, developer/project ID, role, approval, connector grant or sample record may be promoted into independent Zoon authority or customer history merely because it existed in the old environment.

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| B3-01G | P0 | DOCUMENTED / implementation OPEN | Complete repository-wide legacy Remony dependency census and source-data classification; prove no old identity/authority is imported; any proposed import requires provenance, dry-run and separate owner approval | Independent-state baseline; depends B0-03, B0-06, B0-08 and B3-01A |
| MEM-04 | P0 | OPEN | Complete branch-wide caller/import census for memory context, graph, memory service, memory manager, scoped client and tool registry; verify no active route/worker bypasses containment | Targeted review found direct privileged reads and incomplete scope; see B3-01A legacy memory review |
| MEM-05 | P0 | OPEN | Read-only inspect live definitions for search_similar_memories, traverse_kg_multihop, match_search_memories and kg_unified_view; verify owner, SECURITY DEFINER, fixed search_path, EXECUTE grants, RLS and subject/tenant binding | Repository SQL did not establish these runtime definitions |
| MEM-06 | P0 | OPEN | Design and test canonical Memory Access Layer with subject, organization, project, tenant, memory domain, agent/room, purpose and policy scope | Required before memory retrieval/write reactivation |
| TOOL-04 | P0 | OPEN | Separate global/system tool catalogue from organization/project-owned tools; enforce scoped repository reads and capability grants | Service-role catalogue queries lack complete org/project scope |
| LEG-04 | P0 | OPEN | Classify historical SQL/sample datasets; convert only explicitly approved material into isolated synthetic fixtures; no production migration | Prevents experimental sample data being misrepresented as customer records |

### Evidence and limits

- docs/B3-01G_LEGACY_REMONY_TEST_STATE_DISPOSITION_2026-12-09.md records the independent-state baseline and default no-migration rule.
- docs/B3-01A_LEGACY_MEMORY_TOOL_AND_SAMPLE_DATA_REVIEW_2026-12-09.md records targeted memory/tool/RLS/sample-data findings.
- docs/migration_real_customer_tables.sql contains hard-coded DELETE statements followed by seeded INSERT rows for tenant-despitalia-01; its repository presence does not prove real-customer provenance. Do not execute it or migrate its tenant/rows.
- src/core/phase2/supabase-bd-schema.sql contains tenant RLS predicates that trust JWT user_metadata.tenant_id; this is historical design input, not the independent-Zoon authority model.
- universalAgent currently fails closed at its entrypoint, but its legacy body/imports are not thereby approved for reactivation.
- The identity repository reads ZOON_IDENTITY_DATABASE_URL, but repository/deployment evidence does not establish that a dedicated LOGIN principal or deployment secret is provisioned. The existing runtime DB design document explicitly marks credentials/roles as not implemented; B3-01A remains blocked.
- No Remony data was read or changed. Only read-only SELECT queries were run against the independent Zoon database; no migration, DDL, DML, GRANT, REVOKE, test, typecheck, lint or build was executed in this review.
- B3-01A, B3-01G, B0-06 and B0 overall remain OPEN. Targeted documentation is not implementation closure.


## 13. Top-down Mother Core-first execution order — 2026-12-09

**Controlling sequence:** Mother Core / Platform Control Plane → Organization & Workspace Administration → Developer Platform → Business Domain → Connect → Execution & Governance → Memory/Knowledge, SMITH/Sandbox, Billing, Operations/Observability and Desktop. Each stage is a vertical slice closed across database/security, backend/API, UI, tests and evidence before the next stage begins.

- **DOCUMENTED:** `docs/ZOON_TRACK_A16_MOTHER_CORE_TOP_DOWN_AUTHORITY_AND_UI_GAP_AUDIT_2026-12-09.md` records current Mother Core evidence, the value assessment of legacy assets, the stage boundary and acceptance criteria.
- **MC-01 P0 OPEN/BLOCKING:** Complete platform operator identity and authority: prove actual runtime DB principal; reconcile migration 006/007 and live grants; validate least-privilege subject-bound RLS; freeze operator lifecycle, platform permissions, MFA/step-up, dual control and audit/outbox; implement authorized platform APIs and connect the Mother Core Console.
- **MC-02 P0 BLOCKED by MC-01:** Migrate Mother Core operational read panels to separately authorized APIs with explicit loading/empty/unavailable/partial/freshness states.
- **MC-03 P0 BLOCKED by MC-01/02:** Implement controlled Mother Core mutations as independent command families with idempotency, commit-time authorization, durable audit/outbox and dual control where required.
- **B3 organization/workspace stage:** remains in scope and retains its existing findings and work. Proceed after the platform operator authority foundation is accepted; complete organization ownership/membership, project membership, APIs, Developer Workspace UI and isolation tests as one vertical slice.
- **Legacy asset disposition:** preserve and evaluate concepts, contracts, schemas and service intent; adapt or redesign where needed. Do not bulk-copy old tables or promote experimental Remony identities/data. Keep fail-closed guards until each replacement slice passes acceptance.
- **Evidence boundary:** A16 is a source/schema assessment, not runtime implementation. No SQL/DDL/DML/GRANT/REVOKE/migration, provider configuration, Remony operation, test, typecheck, lint, build, merge or deployment was performed.

- **DOCUMENTED:** `docs/MC-01A_RUNTIME_AUTHORITY_AND_LEGACY_MOTHER_CORE_REVIEW_2026-12-09.md` reconciles the runtime repository contract, migration 006/007 source, legacy Mother Core asset value and required runtime evidence.
- **DOCUMENTED:** `docs/MC-01B_PLATFORM_OPERATOR_AUTHORITY_MODEL_ASSESSMENT_2026-12-09.md` assesses the deployed identity schema as a reusable platform-vs-organization authority foundation and defines operator lifecycle, MFA/step-up, dual-control, audit/outbox, permission matrix and first read-only UI slice.
- **Additional implementation boundary:** existing `identity.platform_roles`, `identity.platform_role_permissions` and `identity.platform_role_assignments` are the canonical platform role model; do not create a parallel legacy admins table. Existing `platform.users.manage` does not imply `platform.roles.manage`. The legacy Mother Core Identity panel's Developers & Companies are not Platform Operators and must be separated in the UI.
- **MC-01A remains BLOCKED:** no evidence yet proves the actual deployed application principal or deployment presence of `ZOON_IDENTITY_DATABASE_URL`; migration 007 source alone does not resolve live membership/grantor state.

- **LIVE DB VERIFIED — first Platform Owner bootstrap complete:** read-only checks against the independent Zoon project confirm one Auth user, one Auth identity, one `identity.users` row (ACTIVE), one active non-expired/non-revoked `PLATFORM_OWNER` assignment, one protected bootstrap event, and a matching Auth ↔ canonical identity ↔ bootstrap chain. Platform Owner currently resolves to 11 PLATFORM permissions. Do not recreate/re-bootstrap this account. Evidence: `docs/MC-01A_INDEPENDENT_FIRST_PLATFORM_OWNER_LIVE_VERIFICATION_2026-12-09.md`.
- **MC-01A split status:** A1 identity schema + first-owner bootstrap = VERIFIED. A2 actual deployed application LOGIN principal, dedicated runtime credential presence, effective group membership/grants, RLS through the application connection, and migration 006/007 grantor reconciliation = OPEN/BLOCKING. The NOLOGIN/NOBYPASSRLS `zoon_identity_reader` group exists; this does not prove which principal the app uses.


### MC-01A follow-up — authentication test and deployment evidence review (2026-12-09)

- **DOCUMENTED:** `docs/MC-01A_RUNTIME_PRINCIPAL_EVIDENCE_SNAPSHOT_2026-12-09.md` records the latest read-only live role-membership, migration-ledger and `pg_stat_activity` snapshot. The application runtime principal remains unidentified; the observed `postgres → zoon_identity_reader` membership still has `admin_option=true`.
- **DOCUMENTED:** `docs/MC-01A_AUTH_TEST_AND_DEPLOYMENT_EVIDENCE_GAP_2026-12-09.md` records the source/test review. Auth and permission unit tests cover important mocked control-flow cases, but do not prove deployed connection configuration, actual PostgreSQL principal, live grants or RLS behavior.
- **No provider-specific runtime inventory was established from the inspected repository configuration.** This does not prove that no deployment exists; deployment secrets may be managed outside Git.
- **A2 remains OPEN/BLOCKING.** Required next evidence: identify the actual Next.js hosting environment; confirm presence-only of `ZOON_IDENTITY_DATABASE_URL`; execute a safe diagnostic through the real application connection; validate effective grants and subject-bound RLS for two Auth subjects; reconcile migration source, ledger and grantor before any separately approved corrective SQL.
- No public diagnostic endpoint, secret inspection, database/provider mutation, Remony/Neon access, tests/build/typecheck/lint, merge or deployment was performed in this follow-up.


### MC-01A follow-up — local runtime identity diagnostic (2026-12-09)

- **USER CLARIFICATION:** Zoon is hosted locally and `ZOON_IDENTITY_DATABASE_URL` has been configured. Its value was not requested or inspected.
- **IMPLEMENTED IN SOURCE:** `getZoonIdentityDatabaseRuntimeDiagnostics()` in `src/lib/auth/zoon-identity-repository.ts` reads non-secret role and effective column-access metadata through the exact pool used by the canonical identity resolver.
- **IMPLEMENTED IN SOURCE:** `GET /api/platform/diagnostics/identity-database` is gated by exact `platform.security.manage` authority and returns no connection string, host, database name, credentials, Auth subject or row data.
- **TEST SOURCE ADDED:** `src/app/api/platform/diagnostics/identity-database/route.test.ts` covers permission denial before DB access, authorized response and fail-closed DB error. Tests have not been executed in this remote-only session.
- **DOCUMENTED:** `docs/MC-01A_LOCAL_RUNTIME_IDENTITY_DIAGNOSTIC_2026-12-09.md` records usage and acceptance criteria.
- **A2 remains OPEN/BLOCKING pending local execution evidence:** run the local app, sign in as the independent Platform Owner, request the diagnostic route, and provide only the returned `diagnostics` object. Do not share cookies, tokens, env files or connection strings.
- Cross-subject live RLS and migration 006/007 grantor reconciliation remain open. No database mutation, secret inspection, test execution, merge or deployment occurred.


- **Diagnostic interpretation clarification:** `hasAnyColumnSelectAccess` is only a coarse check that at least one SELECT-able column exists per listed table. It does not prove the exact column allowlist or absence of table-level SELECT. A separate live privilege-catalog audit remains required before A2 closure.


### MC-01C — Mother Core Identity UI source trace (2026-12-09)

- **DOCUMENTED:** `docs/MC-01C_MOTHER_CORE_IDENTITY_UI_SOURCE_TRACE_2026-12-09.md` records the direct source trace of `src/app/mother-core/page.tsx` and `src/domains/mother-core/MotherCoreConsole.tsx`.
- **Finding:** the current Identity panel mixes Developer & Company registry with a hard-coded "Constitutional Roles" list that spans developer, customer, connector-approval, and platform-operator concepts. It is not a canonical Platform Operators screen.
- **Finding:** static demo data is rendered in device/audit areas and signed-artifact data silently falls back to demo artifacts when the service returns an empty list. These fixtures may be retained for explicit demo/test use only; they are not live customer or platform records.
- **Finding:** the Mother Core page is a client page that directly renders the console; the inspected page itself has no server-side platform permission gate. This is a source observation only and does not rule out external access controls.
- **Decision:** retain the console shell and useful information architecture; split Platform Operators, Platform Roles & Permissions, Platform Security & Audit, Developer Organizations, and Customer Organizations/Tenants into their correct authority domains. Do not create a parallel admins/operator schema.
- **Next implementation after MC-01A/A2 closure:** read-only `GET /api/platform/operators` guarded by exact `platform.users.read`, backed by existing independent-Zoon identity tables, then connect only the Platform Operators panel with truthful loading/empty/forbidden/unavailable states. No demo fallback.
- **Status:** source review DOCUMENTED; API/UI replacement NOT IMPLEMENTED; MC-01A/A2 remains OPEN/BLOCKING. No schema/API/UI mutation, tests, local build, database operation, merge or deployment occurred.


### MC-01D — Platform role-assignment lifecycle schema review (2026-12-09)

- **DOCUMENTED:** `docs/MC-01D_PLATFORM_ROLE_ASSIGNMENT_LIFECYCLE_SCHEMA_REVIEW_2026-12-09.md` reviews the independent identity migration source for platform role and permission lifecycle requirements.
- **Retain:** distinct platform vs organization role tables, exact PLATFORM permission scope, verified Auth-subject resolution, active-user/expiry/revocation checks, and the dedicated subject-bound NOLOGIN/NOBYPASSRLS reader-group design.
- **Confirmed source-level gap:** `uq_active_platform_role_assignment` is unique on `(user_id, role_id)` where `revoked_at IS NULL`; it does not account for `expires_at`. An expired but unrevoked row can therefore block a later grant of the same role. Do not bypass this by silently deleting or rewriting history; decide an explicit current-assignment/history lifecycle first.
- **Further design requirements before mutations:** immutable operator audit, transactional outbox, command idempotency, step-up evidence, dual control, role-permission change versioning, and explicit expiry vs revocation semantics.
- **Implementation order:** read-only operator roster after MC-01A/A2; assignment/role history read surfaces after audit contracts; mutation commands only after their security and transactional requirements are implemented and tested.
- **Status:** source review DOCUMENTED; no schema migration, API, UI, database query, test/build/typecheck/lint, merge or deployment performed. MC-01A/A2 remains OPEN/BLOCKING.


### MC-01E — Platform security audit, transaction and outbox inventory (2026-12-09)

- **DOCUMENTED:** `docs/MC-01E_PLATFORM_SECURITY_AUDIT_OUTBOX_SOURCE_INVENTORY_2026-12-09.md` inventories the scoped source assets for audit logging, field evidence, transaction wrapping, execution security contracts and the checked-in migration list.
- **Reuse selectively:** event vocabulary/severity, trace and binding correlation, evidence/read-back intent, the explicit warning that a TypeScript brand is not runtime authority, provider-neutral secret-provider direction, and the separation of commercial vs security state.
- **Do not reuse as platform audit:** legacy `auditLogger`, `logger-safe`, `ZoonAuditService`, and `FieldAuditLedgerStore` are respectively process-memory/placeholder, browser-local/best-effort, generic Supabase/best-effort, or mixed memory/local-file/Supabase with swallowed persistence errors. Field audit also carries raw prompt and historical metadata identity claims.
- **Confirmed source behavior:** `withTransaction` does not own a DB transaction; it wraps callbacks, swallows audit-start failures, logs outside the protected operation, retries without durable idempotency, and its Promise.race timeout does not cancel the underlying operation. Do not use it for privileged operator commands.
- **No complete platform operator append-only audit, transactional outbox, idempotent command, provider-verified step-up/MFA, dual-control, or session-termination implementation was established in the inspected source/migration scope. This is an evidence gap, not proof about external provider settings.**
- **Target decision:** keep the modular monolith; implement a PostgreSQL transactional outbox and server-authored append-only platform audit written atomically with each privileged state change. Keep diagnostics, customer operational evidence and platform security audit as distinct data classes.
- **Next gates:** MC-01A/A2 local runtime principal/RLS evidence first; then finalize schema/privacy/retention and role-permission versioning; implement audit/outbox/idempotency/step-up/dual-control in an isolated test database; only then activate operator mutations and their UI.
- **Status:** source/design inventory DOCUMENTED; no schema/API/UI change or DB mutation, tests/build/typecheck/lint, merge or deployment. MC-01A/A2 remains OPEN/BLOCKING.


### B1 follow-up — Platform user directory database design (2026-12-11)

- **DOCUMENTED:** `docs/ZOON_B1_PLATFORM_USER_DIRECTORY_DATABASE_DESIGN_V1.md` defines a separate NOLOGIN directory capability role plus an out-of-band LOGIN principal; exact column-level SELECT allowlists; narrow RLS policies for the actor authorization graph; dual API/RLS permission checks; bounded UUID keyset pagination; and disposable PostgreSQL 17 acceptance tests.
- **Confirmed by SELECT-only live inspection:** the existing `zoon_identity_reader` policies expose only the current subject's own canonical user/auth mapping and permission graph; no `user_profiles` SELECT policy was returned. The directory role does not exist. The two exact PLATFORM permissions needed by the endpoint do exist.
- **Important design constraint:** the new directory role needs its own narrow support-table RLS policies. Existing policies targeted only at `zoon_identity_reader` do not authorize the new role. The support-policy dependency graph must be tested for recursion before any remote operation.
- **Implementation remains BLOCKED:** no disposable PostgreSQL test environment was available in this session; no remote DDL, grants, policies, roles, data writes, migrations or deployment were performed. Do not enable the API or remove its 503 fail-closed behavior until the tests pass and each remote operation is explicitly approved.
- **Next:** prepare an isolated PostgreSQL 17 test harness from this design, validate role/grant/RLS behavior and query pagination, then present the exact remote change set for review and explicit approval.


### B1 follow-up — Disposable PostgreSQL 17 RLS harness added (2026-12-11)

- **IMPLEMENTED IN SOURCE:** `tests/database/b1-platform-user-directory-rls.postgres17.sql` creates an isolated synthetic schema, least-privilege directory capability/login roles, support-table policies, target-table policies, and test fixtures.
- **CI UPDATED:** the B1 workflow provisions a disposable PostgreSQL 17 service and executes the SQL harness before the existing Jest, ESLint, and TypeScript checks. The SQL harness path is included in both push and pull-request path filters.
- **Coverage authored:** exact two-permission PLATFORM authorization; missing either permission; wrong scope; revoked/expired assignments; empty subject; ACTIVE-only listing; nullable profile; column-level denial; no DML privileges; no RLS bypass; protected joins under the restricted login role.
- **Verification status:** code and workflow are committed, but no successful run evidence has yet been retrieved for this commit. Do not mark the RLS test gate passed until the GitHub Actions run is inspected. The synthetic fixture must still be compared against exact live DDL and policy semantics.
- **No live database changes:** the SQL file is CI-only and must not be applied to Supabase. No remote roles, grants, policies, schema, or data were changed.


### B1 security prerequisite — verified Auth subject propagation (2026-12-11)

- **SOURCE GAP FOUND:** the platform authorization path previously discarded the verified Zoon Auth subject after resolving the canonical platform principal. A future directory RLS transaction cannot safely derive `auth.uid()` from the canonical `identity.users.id`; these identifiers are distinct.
- **CORRECTED IN SOURCE:** `resolveCurrentPlatformPrincipal` now returns a server-only wrapper containing both the canonical principal and the verifier-returned Auth subject. `requirePlatformPermissions` preserves the verified subject in its internal success result for transaction-local RLS context.
- **TESTS UPDATED:** resolver and permission-helper tests assert the verifier-originated subject is preserved; the directory route test models this internal context while confirming its response remains only the fail-closed error object.
- **Security constraint:** never serialize, log, display, or accept this Auth subject from request data. It is only for setting transaction-local RLS context.
- **Status:** source correction and focused test changes committed; CI execution evidence is pending. Directory query remains disabled and returns 503.


- **CI trigger correction:** push and pull-request path filters now include the PostgreSQL 17 SQL fixture plus both current-principal resolver source and tests, ensuring changes to the RLS subject propagation path trigger the validation workflow.
- **Latest workflow commit:** `bd41f148173cb35a4d9444dcc8d57da4f79c2485`. The GitHub Actions run for this commit was not yet returned by the available run lookup; therefore no pass/fail claim is made.


### B1 RLS fixture correction — active-user profile isolation (2026-12-11)

- **CI evidence:** workflow run [#17](https://github.com/karmesh2024/zoon_os/actions/runs/48677939399) executed the PostgreSQL 17 fixture and failed at the suspended-user profile assertion. Earlier setup, schema creation, role creation, grants, and policy creation completed.
- **Root cause:** the synthetic user_profiles policy enforced the actor's two PLATFORM permissions but did not additionally require the profile owner to be ACTIVE. The users policy already enforced ACTIVE status, but direct profile queries were not constrained by that owner status.
- **SOURCE FIX COMMITTED:** directory_authorized_profiles now requires an ACTIVE owning row in identity.users as well as the two-permission actor check. The dependency is one-way (user_profiles policy -> users policy); the users policy does not query profiles, so this does not introduce a policy cycle. The suspended-user assertion now checks that zero profile rows are visible.
- **Commit:** ce95e8c99917c2880c789491b9fd0963bdebf1fa.
- **Verification:** the corrected commit's workflow run has not yet appeared in the run lookup. The PostgreSQL 17 gate remains OPEN until a new CI run completes successfully. No remote Supabase changes were made.


### B1 CI evidence — first full PostgreSQL 17 gate passed (2026-12-11)

- **Successful workflow run #18:** https://github.com/karmesh2024/zoon_os/actions/runs/48678211242 — conclusion SUCCESS for commit ce95e8c99917c2880c789491b9fd0963bdebf1fa.
- Confirmed successful steps: PostgreSQL 17 RLS fixture, organization input/permission Jest tests, B1 UI ESLint, and identity-boundary TypeScript check. The profile-owner ACTIVE isolation correction was included in this tested commit.
- **Follow-up fixture hardening:** commit 20075bf2aadedb685a2bd89bf64d6eec49386c87 adds explicit direct-profile-table zero-row assertions for missing each permission, non-PLATFORM scope, revoked/expired assignment, and empty subject. Its independent workflow run #19 (https://github.com/karmesh2024/zoon_os/actions/runs/48678389242) is queued/pending at the time of this update.
- Gate status: core fixture has a successful CI run; the latest added negative profile assertions still await CI. Live DDL/policy comparison and explicit approval for each remote operation remain outstanding. No Supabase remote writes were made.


### B1 latest RLS fixture — all negative profile assertions green (2026-12-11)

- **Successful workflow run #19:** https://github.com/karmesh2024/zoon_os/actions/runs/48678389242 — conclusion SUCCESS for commit 20075bf2aadedb685a2bd89bf64d6eec49386c87.
- The complete job passed: PostgreSQL 17 RLS fixture; organization input and permission tests; B1 UI ESLint; identity-boundary TypeScript check.
- This run includes direct user_profiles denial assertions for missing either permission, non-PLATFORM scope, revoked/expired assignment, empty Auth subject, and suspended profile owner. It is the latest complete CI proof for the fixture as of this update.
- This is synthetic PostgreSQL CI evidence only. Exact live role provisioning/policies/grants, separate directory DB principal, and organization writer/audit/idempotency persistence remain unimplemented. No remote Supabase changes were made.

### B1 live organization invariant comparison — SELECT-only (2026-12-11)

- Confirmed existing unique slug constraint; current-membership partial unique index; at-most-one active primary owner partial unique index; organization-scoped role keys; active membership-role assignment index; and composite same-organization foreign keys.
- No non-internal triggers were returned on organizations, memberships, ownerships, roles, role_permissions or membership_role_assignments. The database therefore does not yet enforce the full owner + matching active membership + owner-role assignment invariant at COMMIT.
- Reuse the existing tables and constraints. Remaining delta: missing developer/platform permission catalog entries where approved, role templates and grants, restricted writer principal/RLS, append-only audit, idempotency receipts, and deferred owner invariant.
- No DDL/DML/role/policy/grant operation was executed. This is read-only evidence and does not authorize remote changes.


### B1 developer organization role matrix — proposed baseline committed (2026-12-11)

- Added `docs/ZOON_B1_DEVELOPER_ROLE_PERMISSION_MATRIX_V1.md` (commit `7e2cb728790b379b4ff8ede9d289998d9c2c6c65`) and linked it from the organization creation contract (commit `5623f1009ac2f23335d1fc4dcf51e9417453e0dd`).
- Defines exact ORGANIZATION-scope grants for six roles using only the four B1 permission keys already named in the approved design: organization.manage, members.manage, artifacts.read, releases.read.
- Owner/freelancer owner/admin receive those four; engineer receives artifacts.read only; publisher and auditor receive artifacts.read + releases.read. Publisher remains unable to publish; engineer remains unable to write/execute. No PLATFORM permission or wildcard is granted.
- **Status:** design baseline committed, not yet user-approved and not seeded. The four developer.* catalog keys are absent from the live catalog query. Do not implement writer grants or modify remote DB until explicit approval and PostgreSQL 17 tests for the exact matrix.


### B1 writer contract — live column shape reconciled (2026-12-11)

- Added exact read-only column findings to `docs/ZOON_B1_ORGANIZATION_CREATION_CONTRACT_V1.md` (commit `b3ce3ce0b49123127648daede1fd57f5ceb7c565`).
- Important correction: `identity.membership_role_assignments` has no `expires_at` column in the live inspected shape. Writer SQL must use only observed columns. The active assignment is represented by `revoked_at IS NULL` plus active membership status/date fields.
- Canonical owner resolution must map verified Auth UUID through `identity.auth_identities.auth_user_id` to `identity.users.id`, requiring exactly one mapping and ACTIVE user. NULL or ambiguous mappings fail closed.
- Existing organization tables/constraints are reused. This inspection is SELECT-only and does not authorize remote DDL/DML.
- Next engineering gate: implement a disposable PostgreSQL 17 organization-creation transaction fixture using the exact live column and constraint shape; cover rollback at every insert stage, idempotency races, slug collisions, and deferred owner/member/role consistency before drafting remote SQL.


### B1 organization transaction harness — CI implementation in progress (2026-12-11)

- Added `tests/database/b1-organization-creation-transaction.postgres17.sql`, a disposable PostgreSQL 17 fixture that models the observed B1 organization-table columns and key uniqueness/composite-FK constraints. It is explicitly CI-only and is not a Supabase migration.
- The harness exercises canonical Auth-to-user mapping, ACTIVE initial owner validation, FREELANCER and DEVELOPER_COMPANY creation, role-template and proposed role-permission matrix seeding, owner/membership/role consistency at deferred transaction end, same-key/same-hash idempotent replay, same-key/different-hash rejection, distinct slug suffixes for a shared slug base, append-only audit behavior, and rollback after injected failures at organization, roles, membership, ownership, assignment, audit, and idempotency receipt stages.
- Added the fixture to `.github/workflows/zoon-b1-organization-contract-ci.yml` after the directory RLS fixture. Workflow now runs both PostgreSQL 17 database fixtures in the same disposable service.
- **CI run #24:** https://github.com/karmesh2024/zoon_os/actions/runs/48679843673 — in progress for commit `122b9e1d218fa99a2963b157b6e01d86f706de0c`. At last inspection, dependency installation was running; the organization transaction fixture step had not yet executed.
- **CI run #25:** https://github.com/karmesh2024/zoon_os/actions/runs/48679986623 — pending for commit `85be000a731a33fa7db7b769b0408e39cc952c56`, which also includes explicit assertions for the five DEVELOPER_COMPANY role templates and permission counts matching the proposed matrix.
- **Known test boundary:** this fixture is a transaction/invariant behavior harness, not yet a production writer implementation or byte-for-byte clone of the live database. It does not yet prove concurrent same-key races, production RLS/grants for the writer principal, credential provisioning, or live Supabase readiness. Those remain separate gates.
- No live Supabase schema, data, role, grant, policy, migration, or deployment operation was performed. The organization and directory APIs remain fail-closed until the writer and reader prerequisites are separately reviewed and explicitly approved.


- **First transaction-fixture CI feedback:** run #24 failed at the first post-commit assertion because several anonymous DO blocks in the SQL fixture had a malformed single-dollar delimiter. The preceding directory RLS fixture passed. This is a test-harness syntax defect, not a live database failure.
- **Correction committed:** `c3d652769fe73124fb7f9d17199933f9665b208f` repairs the DO-block dollar quoting. The corrected fixture is queued in CI run #26: https://github.com/karmesh2024/zoon_os/actions/runs/48680226936. Do not call the organization transaction gate green until this run completes and its PostgreSQL step is inspected.


- **Concurrency hardening added:** the CI model now serializes requests with the same actor + operation + idempotency key using a transaction-scoped PostgreSQL advisory lock before reading the receipt. This models the required "wait, then return the original committed result" behavior rather than allowing duplicate inserts.
- Added `tests/database/b1-organization-idempotency-concurrency.postgres17.sh`, which launches two independent psql sessions concurrently and asserts both return the same organization ID and exactly one organization row exists.
- Added the concurrency script to the workflow and its path filters. **Run #27** (transaction fixture after dollar-quote correction and advisory lock) is in progress: https://github.com/karmesh2024/zoon_os/actions/runs/48680349928. **Run #28** (includes the two-session concurrency test and workflow integration) is pending: https://github.com/karmesh2024/zoon_os/actions/runs/48680402931.
- The concurrency proof remains pending until run #28's shell step passes. No production writer code has been enabled; this remains a disposable test model.


## Execution priority reset — delivery-first (2026-12-11)

User direction: prioritize fast delivery of the phase's database tables and usable interfaces while maintaining the approved ZOON v2.0 architecture. Confidence in the architecture and schema path is required; exhaustive testing must not precede or delay the deliverable.

### Operating rule
- Stop expanding the disposable PostgreSQL test harness as the primary workstream. Keep only focused tests that catch critical transaction, identity, authorization and tenant-boundary regressions.
- Prioritize, in order: (1) finish the B1 database change-set against the exact read-only inspected schema; (2) implement the dedicated server-side writer and directory reader boundaries; (3) connect Mother Core organization and user-directory screens to the APIs; (4) run focused tests and fix issues; (5) close B1 only after database, API, authorization and UI are all operational.
- Do not spend cycles refining test fixtures beyond what is needed to validate the delivered implementation.
- Reuse the existing identity organization, membership, ownership, role, role-permission and assignment tables. Do not recreate them.
- The latest verbose read-only schema inspection confirms membership terminal states are `LEFT` and `REVOKED` (not `ENDED`), and confirms `membership_role_assignments` has `assigned_at` and `revoked_at` but no `expires_at`. Use the actual live schema as source of truth.
- The role matrix remains proposed least-privilege: owner/admin get four read/manage permissions; engineer gets artifacts.read only; publisher/auditor get artifacts.read + releases.read. No publish, execute, deploy, signing, or approval authority is implied.
- Existing organization and identity tables remain empty for organizations; do not create synthetic real organizations or bootstrap another Platform Owner.
- The remote Supabase project remains read-only until the user gives explicit approval for a specific database operation. Preparing a migration file in GitHub is not the same as applying it.
- Current APIs intentionally return 503 after authorization and validation. Replace that placeholder only when the dedicated writer/reader and database prerequisites are ready; do not represent the preview form as a completed organization workflow.

### Immediate implementation sequence
1. Prepare a single reviewed B1 database migration set for the missing permission catalog entries, append-only audit events, idempotency receipts, deferred owner-graph invariant, and narrowly scoped writer/directory roles and grants. Reuse existing tables and constraints.
2. Implement server-only transaction repository with verified Auth subject context, canonical active actor/owner lookup, idempotency serialization, collision-safe slug handling, role matrix seeding, owner graph, audit and receipt in one transaction.
3. Implement directory reader returning only canonical user ID, status and display name, with both platform permissions enforced.
4. Connect the Mother Core screen to user directory and create-organization APIs; show actionable validation and server errors; show success only after committed transaction.
5. Run focused CI and perform read-only live verification. Remote apply remains a separate explicitly approved operation.

No remote database changes were performed by this strategy update.


### B1 UI/API connection — organization creation request (2026-12-11)

- **IMPLEMENTED IN SOURCE:** Mother Core organization form now sends the validated payload to `POST /api/platform/organizations` instead of stopping at a local preview.
- The UI distinguishes a confirmed server response from an unavailable service, displays actionable failure feedback, disables duplicate clicks while a request is in flight, and never displays success on HTTP 503 or network failure.
- **Current runtime status:** the API deliberately remains fail-closed and returns `ORGANIZATION_CREATION_UNAVAILABLE` after authentication, permission and input validation. Therefore this commit delivers the UI-to-API connection, not a working database write.
- **Commit:** `c26ac39c57611a83b2a029088abe2c7809a1bffd`.
- **Next implementation:** complete and review the exact B1 database change-set and server-only writer before changing the API's 503 behavior. The Supabase project remains read-only; this source commit performs no remote database operation.


### B1 platform user directory — isolated read path and Mother Core UI (2026-12-11)

- **IMPLEMENTED IN SOURCE:** Added `src/lib/platform/platform-user-directory-repository.ts` as a separate server-only repository using only `ZOON_ORG_DIRECTORY_DATABASE_URL`; it rejects missing/invalid/non-TLS configuration and never falls back to `service_role` or the canonical identity reader.
- The query is read-only, transaction-scoped, uses the verified Zoon Auth subject as transaction-local RLS context, selects only active users, left-joins nullable display names, and returns only canonical user ID/status/display name.
- Keyset pagination is bounded to 50 returned rows; the repository fetches at most 51 to determine whether another page exists.
- **API IMPLEMENTED:** `GET /api/platform/users/directory` now calls the isolated repository only after both exact PLATFORM permissions pass. Invalid cursors return 400; database/configuration/RLS failures return a safe 503 without SQL details.
- **UI IMPLEMENTED:** Added Mother Core page `/mother-core/users` with loading, empty, authorization, unavailable, retry and keyset-pagination states. It has no mock/localStorage fallback.
- Added route tests for authorization short-circuit, invalid cursor, allowlisted response projection, and safe unavailable behavior. Added the repository and UI to identity-boundary typecheck and B1 CI lint paths.
- **Commits:** `e6e6863f84d122f6a26c923c6ce3dff99b7ef22e`, `d44a98040842258f6b41b6270363c3f67fae7b37`, `094a46cb8db382e1c9e75b13086d458398172162`, `ef53039ac197dd8a3b902a8e70350be40ff96703`, `8c02f86a8711b3aa528a3d2bfb8fb5641174a62a`, `d98dd05ffbcb31199afdb3c9daac98c1deccf1f2`.
- **Runtime gate remains:** The dedicated LOGIN principal, column grants and RLS policies are not provisioned. The API is expected to return 503 until those prerequisites are approved and provisioned. No remote Supabase changes were performed.
- **Next:** Implement the production organization writer and exact database change-set against the reviewed schema, then add the organization directory listing and connect it to Mother Core. Do not mark B1 complete until persisted creation and read paths work against the independent Zoon database.

- **Design status updated:** `docs/ZOON_B1_PLATFORM_USER_DIRECTORY_DATABASE_DESIGN_V1.md` now records that the isolated repository, API integration and Mother Core directory page are implemented in source, while the database principal/grants/RLS provisioning gate remains open. Commit: `90760b7bf0708a93f862fd97e294d9bfc595e397`.
 

### B1 CI path normalization and directory navigation (2026-12-11)

- Normalized the B1 workflow push and pull-request path filters so both trigger on the same complete set of organization, directory, authorization, UI, and disposable PostgreSQL test files. Removed duplicated path entries and ensured the organization transaction and idempotency concurrency fixtures are included in pull-request validation.
- Added previous-page navigation to the Mother Core user directory. The UI now retains the keyset cursor history, supports returning one page at a time, and still supports resetting to the first page.
- Commits: workflow \`4fc27c0623fc4578ed333df8f712f8f218945253\`; directory UI \`cd6ce09abe01b32af5f5283048dfdf26fcbac343\`.
- Workflow run #39 for the workflow commit is pending and has not exposed a job yet. Do not claim CI success until the run completes.
- These are source/UI/CI changes only. No remote Supabase database operation was performed.


- **Fixture/schema alignment correction:** changed the disposable organization transaction harness membership terminal-state check from the obsolete ENDED value to the live-schema values LEFT and REVOKED. This keeps the synthetic test contract aligned with the read-only live-schema inspection; it does not change the live database. Commit: 2c55b003a3451462f88c81aecd0093b28e6ba6a8. A workflow run for this commit has not yet been confirmed.


- **CI run #40 finding:** directory RLS PostgreSQL 17 fixture passed. The organization transaction fixture failed in its rollback-stage loop because the prior transaction-local Auth subject had correctly expired at COMMIT, but the test loop did not establish a fresh verified actor context. This was a test-harness setup defect; the production API/database were not involved.
- **Correction committed:** the rollback-stage DO block now establishes the fixture Auth subject inside its own transaction before invoking the transaction model. Commit: 0e0f4eb22649a41d7c5621f1b70ca39464268c69. Re-run must pass before treating the transaction harness as green.


- **CI run #42 finding:** the organization transaction fixture now passes after restoring transaction-local actor context in the rollback loop. The subsequent concurrent-idempotency script failed before exercising concurrency because shell variables were escaped as literal text (for example, `${owner_auth}` reached PostgreSQL unchanged). Removed the unintended escapes so Bash expands the fixture variables. Commit: 8a661485c8cfcf9b78037727f3dbb61a2cf2832c. Re-run required; no production database was involved.


- **CI run #43:** all three disposable PostgreSQL 17 checks now passed: directory RLS, organization transaction/rollback, and concurrent idempotency. The Jest step then found one test-only defect: the directory route test parsed the response body and attempted to clone/read it a second time. The test now stores the parsed payload once and asserts the allowlist against that value. Commit: 5259ff639bf3e9d1ab0a423d59d2cfc942d37282. Awaiting a fresh CI run for Jest, ESLint, and TypeScript.


### B1 database change-set — first executable source migration drafted (2026-12-11)

- Added `supabase/migrations/20261211180000_007_b1_atomic_organization_creation.sql`.
- Reuses the existing identity organization, role, membership, ownership, assignment and permission tables. It adds only the missing B1 permission catalog entries, append-only `governance.audit_events`, `internal.idempotency_receipts`, the deferred owner/member/role graph invariant, and the `zoon_org_writer` NOLOGIN capability role.
- Organization creation is exposed through one SECURITY DEFINER transaction function. The function derives the actor from transaction-local verified `auth.uid()`, resolves the canonical active Zoon user, checks active PLATFORM_OWNER/PLATFORM_ADMIN organization-management authority, verifies the target owner is ACTIVE, serializes idempotency keys, allocates a collision-safe slug, creates role templates/permissions and the owner graph, writes audit + idempotency receipt, then returns the committed result.
- The writer capability receives function EXECUTE only; no direct table writes, no LOGIN principal, no credentials, and no service_role fallback. The LOGIN principal remains an out-of-band provisioning step. Audit/idempotency tables explicitly revoke default service_role grants.
- **Source-only:** migration is committed to the feature branch and included in CI path filters. It has NOT been applied to Supabase. No remote schema, data, role, policy, grant or deployment operation was performed.
- **Verification still OPEN:** the migration needs a disposable PostgreSQL 17 execution test against the actual base migrations, followed by focused tests for owner graph, idempotency replay/conflict/concurrency, audit immutability and least privilege. Review migration ownership/execution assumptions before any production apply.
- **Commit:** migration `f65808644be7dd02024878dcb9470af6c8c043ae`; CI path updates `4c513f987f3a87b61bdc8e8b65f7962084de4704`.
- **CI evidence:** workflow run #46 succeeded before this migration was added. It does not validate migration 007. Do not close B1 or enable the organization API yet.

### B1 organization writer and real-migration verification — implementation in progress (2026-12-11)

- **Actual migration test added:** `tests/database/b1-organization-creation-migration.postgres17.sh` prepares a disposable PostgreSQL 17 database, applies the actual Zoon foundation migrations 001, 003, 004 and B1 migration 007, then runs `b1-organization-creation-migration.postgres17.sql`.
- The real-migration test exercises freelancer/company creation, the owner + active membership + owner-role graph, the exact company role-permission matrix, idempotency replay/conflict, deferred owner invariant, append-only audit behavior, audit-failure rollback, and least-privilege writer grants. The companion shell test also sends two concurrent calls to the real migration function and expects the same organization ID.
- **Dedicated source writer added:** `src/lib/platform/organization-creation-repository.ts` uses only `ZOON_ORG_WRITER_DATABASE_URL`, requires TLS configuration, uses transaction-local verified Auth subject context, and invokes only `internal.create_developer_organization`. It does not fall back to `service_role` or the general identity connection.
- **API connected to the writer:** `POST /api/platform/organizations` now calls the dedicated repository after platform permission and request validation. It returns success only after COMMIT; maps idempotency conflict to 409, inactive initial owner to 422, authorization failure to 403, and missing/unavailable writer to 503.
- Route tests cover verified-subject propagation, success projection, idempotency conflict, inactive owner, invalid input, authorization short-circuit and fail-closed 503. The writer and route are included in the identity-boundary TypeScript check and CI lint/test paths.
- **Not yet operational against Supabase:** the remote project remains at migrations 001–006. Migration 007 is still source-only. The dedicated writer LOGIN principal and its membership in the NOLOGIN capability role have not been provisioned. The API will continue to return 503 until the migration is approved/applied and the writer connection is provisioned out-of-band.
- **CI status:** run #56 was created for the complete writer + migration-test change set. Its final conclusion must be checked before calling the implementation validated. Runs #52–55 were cancelled by subsequent rapid pushes and are not evidence of failure or success.
- **Remote safety:** no Supabase schema, data, policies, grants, roles or deployments were modified. All live-project inspection was read-only.
- **B1 remains OPEN:** do not mark organization creation complete until the actual-migration PostgreSQL 17 test is green, the remote operation is explicitly approved and applied, the dedicated writer principal is provisioned, and the UI successfully creates and reads back an organization.

- **CI run #56 result:** directory RLS, the synthetic transaction harness and its concurrency check passed. The new actual-migration step then applied migration 007 successfully through `COMMIT`, but the test SQL stopped at a malformed dollar-quoted `DO` block (`DO $`); therefore the run failed before the migration assertions executed. This was a test-file quoting defect, not a migration execution failure.
- **Correction committed:** replaced the affected test blocks with tagged PostgreSQL dollar quotes (`$b1$`). Also scoped the deferred owner-graph invariant to `FREELANCER` and `DEVELOPER_COMPANY` only, so B1 does not block future CUSTOMER/PLATFORM lifecycles; the actual-migration test now covers that boundary.
- **Latest verification:** run #59 (`9dd61ac4ebb9a5133a6b2eaafa3dd91a8ff3cf35`) was queued for the corrected test. Do not treat it as green until the actual-migration step and the remaining Jest/ESLint/TypeScript steps complete.

### B1 — full organization form, dedicated directory reader, remote rollout gate (2026-12-11)

- **CI #59 passed:** all listed PostgreSQL 17 tests, including actual migration 007 chain, directory RLS test, concurrency, contract/authorization tests, ESLint and identity-boundary TypeScript check. Evidence: https://github.com/karmesh2024/zoon_os/actions/runs/48865379097.
- **Migration 008 added:** `supabase/migrations/20261211210000_008_b1_platform_user_directory_reader.sql` creates a separate NOLOGIN directory capability, exact column SELECT grants, and an RLS permission predicate requiring both `platform.organizations.manage` and `platform.users.read` for an active PLATFORM_OWNER/PLATFORM_ADMIN actor. It does not reuse the identity resolver role.
- **Actual migration-chain test expanded:** the runner now applies migrations 001, 002, 003, 004, 005, 006, the temporary-membership cleanup, then 007 and 008. The SQL test covers directory reader column grants and authorized/unauthorized RLS behavior in addition to organization transaction invariants.
- **Full form expanded:** `/mother-core/organizations` now selects the initial owner from the canonical active-user directory instead of asking the operator to type an arbitrary UUID. It supports directory pagination, automatic idempotency-key generation, slug preview, review-before-submit, and a database-confirmed creation receipt. No fake data fallback is used.
- **Remote baseline verified read-only:** independent project `jhnubdncxzvgiuoteawd` currently records 001–006 and the temporary identity-reader membership cleanup. Pending B1 migrations are 007 and 008 only; do not replay the existing baseline.
- **Provisioning runbook added:** `docs/ZOON_B1_REMOTE_MIGRATION_AND_RUNTIME_PROVISIONING_V1.md` defines the separate writer and directory LOGIN principals, server-only connection variables, deployment sequence, and acceptance evidence. No credentials are stored in GitHub.
- **Latest CI:** run #63 (`f6ed65752523ad097b23af61acc7468cfbcf98fe`) includes the complete form and migration 008. Its final result is pending verification; earlier run #59 remains green for the 007 baseline before 008 was added.
- **Remote state unchanged:** no remote migrations, roles, grants, RLS policies, data, or deployments have been modified. Applying 007 and 008 remains a distinct, explicit approval gate.
- **B1 remains OPEN:** close only after current CI is green, exact remote migrations are approved/applied, both dedicated LOGIN principals are provisioned, the preview web app is deployed, and a real organization is created and read back through the UI.

- **Remote baseline advisory (non-blocking for B1):** Supabase project health/security checks returned one warning: Auth leaked-password protection is disabled. Record this for the platform security configuration track; it does not block the B1 migration or UI acceptance, and no Auth setting was changed.

- **CI #60 passed after the complete 001–008 migration-chain test was added:** directory RLS, organization transaction, concurrent idempotency, actual migration chain, request/authorization tests, ESLint and TypeScript all succeeded. Evidence: https://github.com/karmesh2024/zoon_os/actions/runs/48869362669.
- **CI #63 passed for the complete owner-picker form and migration 008 path filter:** https://github.com/karmesh2024/zoon_os/actions/runs/48869533721.
- **Latest refinements:** form now has directory retry and displays the precise role model before submission. The latest test adds an auditor-without-organization-manage case to prove the directory's two-permission all-of boundary. CI #67 is the validation run for these last refinements.
- **Remote role inspection (read-only):** only `zoon_identity_reader` currently exists among the three capability roles; `zoon_org_writer` and `zoon_org_directory_reader` will be created by 007/008. No LOGIN principals or credentials have been created.

- **CI #66 passed:** directory pagination/retry UI, the complete migration 001–008 disposable chain, directory RLS, transaction/concurrency, request contracts, lint and TypeScript all passed. Evidence: https://github.com/karmesh2024/zoon_os/actions/runs/48869947299.
- **Latest role-key presentation commit:** the organization form now shows the canonical role keys alongside Arabic role labels. CI #69 is running against this final UI-only refinement.

### B1 remote migrations applied — runtime principal provisioning remains (2026-12-11)

- **Explicit requested rollout completed:** applied only the two pending B1 migrations to the independent Zoon Supabase project `jhnubdncxzvgiuoteawd`: `007_b1_atomic_organization_creation` and `008_b1_platform_user_directory_reader`. Existing 001–006 and the temporary-reader cleanup were not replayed.
- Supabase migration history now records both 007 and 008 after the existing baseline.
- Read-only post-apply verification confirms:
  - `zoon_org_writer`, `zoon_org_directory_reader`, and `zoon_identity_reader` are NOLOGIN and do not bypass RLS.
  - Writer can execute only the organization transaction function; it has no direct INSERT grants on organization/role/audit tables.
  - Directory role can read only the approved user/status/display-name columns; it cannot read avatar paths or auth email; both directory RLS policies are enabled.
  - Neither privileged function is executable by anon, authenticated, or service_role.
  - No organization, audit event, or idempotency receipt was created during migration application (all three counts remain zero).
- **Not yet live from the application:** the two dedicated LOGIN principals have not been created and the server-only `ZOON_ORG_WRITER_DATABASE_URL` / `ZOON_ORG_DIRECTORY_DATABASE_URL` variables have not been configured. Therefore the form and directory still fail closed until runtime provisioning is complete.
- **CI #66 passed** for the complete migration chain and current UI; CI #69 is running the final role-key presentation refinement.
- **Next:** provision two separate LOGIN principals out-of-band, configure only server-side connection URLs in the actual web runtime, deploy/preview this branch, then test the directory and create/read back one real organization from the UI. B1 remains OPEN until that end-to-end proof exists.

- **CI #69 passed:** final form presentation including canonical role keys; every step succeeded, including full migration-chain PostgreSQL 17 tests, RLS, transaction, concurrency, contract tests, ESLint, TypeScript and cleanup. Evidence: https://github.com/karmesh2024/zoon_os/actions/runs/48870080893.


### B1 — dedicated runtime LOGIN principals provisioned (2026-12-11)

- After explicit user approval, created zoon_org_writer_login and zoon_org_directory_login in the independent Zoon project jhnubdncxzvgiuoteawd.
- Membership verification: writer LOGIN is a member only of zoon_org_writer; directory LOGIN is a member only of zoon_org_directory_reader.
- Both principals have LOGIN + INHERIT and are explicitly NOT SUPERUSER, NOT CREATEDB, NOT CREATEROLE, NOT REPLICATION, and NOT BYPASSRLS.
- The provisioning change is recorded as provision_b1_runtime_login_principals; no passwords or connection strings were included in that database change or committed to GitHub.
- Remaining runtime gate: set distinct strong passwords through a secure local password-entry workflow, configure ZOON_ORG_WRITER_DATABASE_URL and ZOON_ORG_DIRECTORY_DATABASE_URL in local .env.local only, then start Next.js and verify /mother-core/users and /mother-core/organizations. Never paste secrets into chat or commit them.
- B1 remains OPEN until authenticated directory loading and an actual UI-driven organization creation/read-back have been verified.

---

### إغلاق مرحلة B2 — أساس قراءة المؤسسات (Organization Read Foundation) (2026-12-28)

**الحالة:** **مغلقة (مقبولة مع متابعات غير مانعة)**
**موضع المرحلة في الخطة:** وفق تسلسل **ZOON v2.0** (`B0 → B1 → B2 → B3 → BG`) في وثيقة `docs/B1_DEVELOPER_ORGANIZATION_FOUNDATION_DESIGN_2026-12-10.md` (§10)، تمثّل **B2** أساس قراءة وعرض المؤسسات (`organization list/details UI`) داخل Mother Core، وهي مستقلة عن تسمية البوابة الأقدم في القسم 2 (`B2 — schema and policies`) التي كانت تشير إلى ترحيلات الأساس `001–006`.
**مشروع Supabase:** `jhnubdncxzvgiuoteawd` (`zoon-os`، PostgreSQL `17.12`، المنطقة `eu-central-1`). دون أي اتصال أو اعتماد على Remony.
**الفرع:** `feature/b1-developer-organization-foundation-2026-12-10` (عند الالتزام `3664e40`، مع بقاء ملفات B2 وإصلاحات `401` الستة عشر متزامنة وغير ملتزم بها محليًا بانتظار اعتماد مستقل).

#### أدلة القبول المتحققة

| المجال | الحالة | الدليل الفعلي |
|---|---|---|
| اعتماد قارئ قاعدة البيانات وTLS | **ناجح** | ضُبط `ZOON_ORG_READER_DATABASE_URL` محليًا في `.env.local` (متجاهَل في Git ودون حفظ أي أسرار). تم التحقق عبر `src/lib/database/zoon-pg-tls.ts` على `aws-0-eu-central-1.pooler.supabase.com:5432` باستخدام شهادة `certs/prod-ca-2021.crt` مع `rejectUnauthorized: true`. |
| أقل امتياز ومنع الكتابة | **ناجح** | أثبت الاتصال الحي أن `current_user = session_user = zoon_org_reader_login` وهو عضو في `zoon_org_reader` بالخصائص: `rolcanlogin = true`، `rolsuper = false`، `rolbypassrls = false`، `rolcreatedb = false`، `rolcreaterole = false`، `rolreplication = false`. صفر منح غير `SELECT` على الجداول أو الأعمدة؛ و`has_table_privilege` أعاد `false` لـ `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`/`REFERENCES`/`TRIGGER` عبر الجداول الثمانية جميعها، مع `USAGE` على مخطط `identity` فقط (`has_create = false`). |
| عزل RLS الحي (8 جداول) | **ناجح** | أعاد كلٌّ من المعرّف غير المخوّل (`00000000-0000-4000-8000-000000000001`)، وغياب `request.jwt.claim.sub`، وتمرير `identity.users.id` غير المطابق لـAuth (`da8c38a6-cd00-4c50-bb9f-7036351ab0f0`) صفر صفوف عبر الجداول الثمانية: `identity.organizations`، `organization_ownerships`، `user_profiles`، `organization_memberships`، `organization_roles`، `role_permissions`، `permission_catalog`، `membership_role_assignments`، وأعاد `getPlatformOrganizationDetails` القيمة `null`. |
| القراءة الحية عبر المستودع (المؤسستان) | **ناجح** | باستخدام `auth_user_id` الخاص بـ`PLATFORM_OWNER` (`4c47968d-8a55-4a75-81db-6e460da724d4`): أعادت `listPlatformOrganizations` المؤسستين النشطتين (`bb5764cc-3dc1-428b-9bf1-efb0b7623a41` `شركة اسكوب زوون للبرمجيات` / `DEVELOPER_COMPANY` / `org-3257ff5f19`؛ و`cb394a07-4967-4110-ac41-9882fb33af82` `ممدوح غانم` / `FREELANCER` / `org-9ec373648c`). وأعادت `getPlatformOrganizationDetails` عدد العضويات النشطة (`1`) لكل منهما، و5 أدوار نظامية لـ`اسكوب`، ودور `FREELANCER_OWNER` (4 صلاحيات) لـ`ممدوح`. |
| `GET /api/platform/organizations` | **ناجح** | استجابات `200` حية بجلسة `Platform Owner` (`2.5s` و`1874ms`) بطلب واحد لكل تحميل ودون تكرار `401`. |
| `GET /api/platform/organizations/[organizationId]` | **ناجح (المؤسستان HTTP 200 حيًا)** | • `اسكوب` (`bb5764cc-3dc1-428b-9bf1-efb0b7623a41`): HTTP `200` حي (`1714ms` في `task-786.log`).<br>• `ممدوح` (`cb394a07-4967-4110-ac41-9882fb33af82`): HTTP `200` حي موثّق من سجل جلسة `Platform Owner` (`GET /api/platform/organizations/cb394a07-4967-4110-ac41-9882fb33af82 200 in 2.3s`) إضافةً إلى التحقق الحي عبر مستودع B2 (`FREELANCER_OWNER`، 4 صلاحيات). |
| رفض الوصول غير الموثّق والمنتحل (`401`) | **ناجح** | `7/7` طلبات حية (غياب الكوكي، انتحال `?authUserId`/`?user_id`/`x-auth-user-id`/`x-user-id`، ترويسة `Basic` مشوّهة، و`Bearer` JWT غير صالح) أعادت `401 {"error":"AUTH_REQUIRED","code":"AUTH_REQUIRED"}` دون أي تسريب للبيانات. |
| واجهة Mother Core (`/mother-core/organizations`) | **ناجح** | يعرض `PlatformOrganizationRegistry.tsx` المؤسستين الحقيقيتين (`بيانات حقيقية`) ولوحة تفاصيل `اسكوب` كاملةً (5 أدوار مع صلاحياتها) اعتمادًا على `fetchWithZoonSession` ومسارات B2 فقط، دون `localStorage` أو `sessionStorage` أو بيانات تجريبية أو `fallback`، ودون عرض البريد الإلكتروني أو `auth_user_id`. كما أُصلح تباين أزرار `عرض التفاصيل` و`تحميل المزيد من المؤسسات` ومحاذاة RTL وعلامة `<bdi dir="ltr">` مع نجاح `ESLint` و`check:zoon-boundary` (`178` ملفًا، `0` مخالفات) و`git diff --check`. |
| حواجز عدم الانحدار | **ناجح** | مسار `POST /api/platform/organizations` لم يتغير (مطابق لـ`HEAD` بعد تطبيع نهاية الأسطر). واختبارات Jest لمسارات B2 والهوية والإنشاء `10/10` (`82/82` اختبارًا ناجحًا). |

#### البنود المؤجلة غير المانعة والدَين التوثيقي

- **مؤجل (غير مانع):** اختبار HTTP `403` الحي باستخدام مستخدم مصادَق لا يملك `platform.organizations.read`. لم يُنشأ مستخدم تجريبي ثانٍ؛ والرفض مغطّى باختبارات الوحدات (`route.test.ts` و`[organizationId]/route.test.ts`) وعزل RLS الحي (`0` صفوف). يُعاد التحقق عند توفر مستخدم شرعي غير مخوّل.
- **تم الإغلاق (2026-12-28):** استُعيد النص الأصلي الحرفي للهجرتين `supabase/migrations/20261227101240_010_b1_owner_graph_trigger_security_definer.sql` و`supabase/migrations/20261227135919_011_b2_platform_organization_reader_access.sql` محليًا من `supabase_migrations.schema_migrations` دون تعديل أو إعادة تطبيق على Supabase. وقد تم اعتماد الإصدار المسجّل فعليًا في Supabase (`20261227101240`) للهجرة `010` وحذف النسخة المكررة المطابقة بايت ببايت ذات الاسم السابق `20261214190000` من Git مع تحديث مراجع CI واختبار PostgreSQL 17.
- **ملاحظة حوكمة منح الصلاحيات (إجراء خارج الهجرة 011):** نص الهجرة `011` الأصلي يمنح `SELECT` على مستوى أعمدة محددة فقط لكل جدول (مثلاً دون `organization_memberships.created_at` ودون `membership_role_assignments.assigned_by`). أما منح `SELECT` على مستوى الجداول الثمانية جميعها (والذي ظهر لاحقًا في فحص `information_schema.role_column_grants`) فقد كان **إجراءً لاحقًا مستقلًا خارج نص الهجرة `011`**، ولم تُنشأ له هجرة جديدة.
- **تم الإغلاق (2026-12-28):** توثيق دليل HTTP `200` المستقل لمؤسسة `ممدوح` (`GET /api/platform/organizations/cb394a07-4967-4110-ac41-9882fb33af82 200 in 2.3s`) من سجل جلسة `Platform Owner`.
- **مفتوح (ملاحظة أقل امتياز بسيطة):** أعاد جدول `identity.membership_role_assignments` صفر صفوف تحت `zoon_org_reader_login` (`SELECT` مقيّد بـRLS دون أي صلاحية كتابة) رغم عدم استخدامه في استعلامات B2 الحالية (وسيُستخدم ضمن قراءة الأعضاء في B3-1). كما أن `REVOKE ALL` على دالة `identity.can_read_platform_organizations()` في نص الهجرة `011` استثنى `PUBLIC, anon, authenticated` دون ذكر `service_role` صراحةً (ملاحظة للمراجعة اللاحقة دون تعديل).
- **مفتوح (دَين عزل معماري مؤجل):** ما زال `src/lib/supabase/admin.ts` و17 ملفًا تحت `src/core/` و10 سكربتات تحت `src/tests/phase7-p0/` يعتمدون على `ZOON_SUPABASE_URL` الموجّه حاليًا إلى مشروع `remony` القديم (`yytjguijpbahrltqjdks`). لا يؤثر ذلك على B2 أو هوية Zoon (`NEXT_PUBLIC_ZOON_SUPABASE_URL`).
- **ملاحظة بيانات:** قيمة `primaryOwnerDisplayName` هي `null` حاليًا لأن `identity.user_profiles.display_name` غير مضبوط لسجل المالك؛ لذا تعرض الواجهة المعرّف الداخلي المختصر بأمان.
- **ملاحظة حد ثقة:** `ZOON_ORG_READER_DATABASE_URL` اعتماد خادمي حصري؛ وسياسات RLS المعتمدة على `request.jwt.claim.sub` لا تحمي من حامل بيانات اعتماد القارئ القادر على انتحال قيمة GUC مباشرةً.
- **ملاحظة Git:** ملفات B2 وإصلاحات `401` الستة عشر (مع تحسينات `PlatformOrganizationRegistry.tsx`) ما زالت غير ملتزم بها في `D:\karmesh_githup\zoon-os-full` بانتظار إذن `commit`/`push` مستقل.

---

### B3 — إدارة أعضاء المؤسسة (Organization Member Management) (مقترح نطاق — لم يبدأ التنفيذ)

**الحالة:** **مخطّط / لم يبدأ** (بانتظار موافقة `Platform Owner` على النطاق والقرارات المعمارية قبل أي تصميم تفصيلي أو migration أو كود).
**موضع المرحلة:** وفق تسلسل **ZOON v2.0** (`B0 → B1 → B2 → B3 → BG`) في `docs/B1_DEVELOPER_ORGANIZATION_FOUNDATION_DESIGN_2026-12-10.md` (§10: *member management UI and endpoints (B3)*).

#### الأهداف
1. تمكين إدارة عضويات مؤسستَي `DEVELOPER_COMPANY` و`FREELANCER` وأدوارها بصورة محكومة وقابلة للتدقيق دون كسر قيود رسم المالك الأساسي أو مبدأ أقل امتياز.
2. فرض التحقق الخادمي من هوية Zoon وصلاحية المنصة/المؤسسة (`platform.organizations.members.manage` / `developer.members.manage`) مع سياق RLS محلي للمعاملة.
3. الحفاظ على معمارية Modular Monolith والعزل الكامل عن Remony و`service_role`.

#### المخرجات المقترحة ضمن النطاق
- **مسار قراءة الأعضاء:** عرض عضويات المؤسسة وحالاتها (`INVITED`, `ACTIVE`, `SUSPENDED`, `LEFT`, `REVOKED`) والأدوار المسندة (`identity.organization_memberships`، `identity.membership_role_assignments`، `identity.organization_roles`) عبر دور قراءة مقيّد دون تسريب البريد الإلكتروني أو معرّفات Auth إلا بموافقة صريحة.
- **عمليات إدارة دورة الحياة:** أوامر معاملات ذرية ومؤمّنة بـIdempotency والتدقيق (`governance.audit_events` و`internal.idempotency_receipts`) عبر دور كاتب مخصّص أقل امتيازًا لإضافة/دعوة مستخدم نشط مؤهل، وإسناد/سحب الأدوار غير المالكية، وتعليق/إنهاء العضويات.
- **حماية المالك الأساسي:** الإبقاء على قيد المالك الأساسي النشط الوحيد (الهجرتان `007` و`010`) ومنع أي عملية تترك المؤسسة بلا مالك أو تسحب دوره المالكي خارج مسار مستقل لنقل الملكية.
- **واجهات API وMother Core:** نقاط نهاية تحت `/api/platform/organizations/[organizationId]/members` ولوحة أعضاء مدمجة في `/mother-core/organizations` بكل الحالات (`loading` / `empty` / `denied` / `unavailable` / `data`) دون بيانات تجريبية أو `localStorage`.

#### خارج النطاق (Non-goals)
- مؤسسات العملاء والـTenants وتفويضات الناشر للعميل.
- مسارات المشاريع والأصول والإصدارات في Developer Workspace (مؤجلة إلى `B3-01` / `W1` / `BG` بعد استقرار B3).
- إرسال رسائل بريد الدعوات عبر SMTP أو إنشاء حسابات Auth خارجية (ما لم يُوافق عليها بشكل مستقل).
- مسار نقل الملكية الأساسية (ما لم يُدرَج كمهمة فرعية مستقلة).
- إعادة استخدام `service_role` أو `postgres` أو أي اعتماد على Remony.

#### معايير القبول المقترحة للمرحلة B3
1. إثبات أدوار قراءة وكتابة مخصّصة أقل امتيازًا حيًا (دون `SUPERUSER` أو `BYPASSRLS` أو DML مباشر خارج الدوال والمنح المعتمدة).
2. اختبارات RLS وAPI إيجابية وسلبية بين مؤسستين وهويتين لإثبات عدم تسرب القراءة أو الكتابة عبر المؤسسات، ورفض `401`/`403` لغير الموثّق أو غير المخوّل أو المنتحل.
3. اختبارات الذرية والـIdempotency لإثبات تراجع كامل عند فشل التدقيق وإعادة النتيجة نفسها عند تكرار المفتاح (أو `409` عند اختلاف الحمولة).
4. اختبارات قيد المالك الأساسي لإثبات رفض حذف أو تعليق أو خفض دور المالك الأساسي الوحيد من داخل قاعدة البيانات.
5. عرض العضويات والأدوار الحقيقية داخل Mother Core دون بيانات تجريبية أو مصادر بديلة، مع التحقق الحي على مشروع Zoon المستقل.
6. حفظ ملفات Migrations نصًا حرفيًا في `supabase/migrations/`، واجتياز الاختبارات و`ESLint` و`check:zoon-boundary` و`git diff --check`، وتحديث سجل المهام.

*الانتقال بعد B3:* متابعة مسار `B3-01` / `W1` (تطوير Developer Workspace نحو نموذج Organization → Project والأصول والإصدارات) وفق `docs/BRANCH_REFERENCE_B3_01_ORGANIZATION_WORKSPACE_EVOLUTION.md` و`docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md`.
