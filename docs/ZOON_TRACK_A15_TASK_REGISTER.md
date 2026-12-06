# Zoon Track A15 — Central Task Register and Evidence Ledger

**Purpose:** Single source of truth for unresolved findings, decisions, implementation tasks, acceptance evidence and reasons for deferral.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Last updated:** I62  
**Program status:** B0 OPEN — independent Zoon database creation is not yet authorized.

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
| B1 — independent Zoon project | **BLOCKED** | B0 closed and user explicitly approves project creation, region, plan/budget and owner setup | Creates separate Zoon Auth/PostgreSQL/Storage/runtime; no Remony reuse |
| B2 — schema and policies | **BLOCKED** | B1 exists; reviewed SQL migrations, grants, RLS and tests target only new Zoon project | Establishes durable canonical authority |
| B3 — service migration | **BLOCKED** | B2 accepted; one vertical slice moved to independent repositories and proven end-to-end | Replaces demo/local stores with production persistence |

**Approval rule:** “استمر” means continue the audit/planning work. It is not approval to create a Supabase project, apply SQL, modify production, rotate credentials on the user's behalf, merge or deploy.

## 3. B0 closure tasks

| ID | Priority | Status | Task and acceptance evidence | Why / dependency |
|---|---|---|---|---|
| B0-01 | P0 | OPEN | Run `npm run audit:zoon-persistence`; save JSON report, counts, SHA256 and review all callsites | I43 scanner exists but has never been executed; required before migration planning |
| B0-02 | P0 | OPEN | Run `npm run check:zoon-boundary` and `node scripts/check-zoon-db-boundary.mjs --strict`; resolve all failures and archive output | Static DB boundary guard is not verified |
| B0-03 | P0 | OPEN | Complete privileged-write, DB client, RPC, SQL, trigger, scheduled job, worker and service-role inventory | I47–I59 exposed multiple legacy and bypass paths; no exhaustive local census yet |
| B0-04 | P0 | OPEN | Complete I39 physical identity schema, grants, RLS and role review against target independent topology | Required to avoid trusting user_metadata or caller tenant IDs |
| B0-05 | P0 | BLOCKED | Owner rotates/revokes exposed Supabase and Neon credentials, audits provider access logs, checks local env/CI and decides Git history remediation; record completion without recording secrets | Credentials appeared in tracked history; code cleanup does not revoke them |
| B0-06 | P0 | OPEN | Verify no runtime/config/CI/worker path depends on Remony or generic legacy Supabase clients; classify each remaining reference | User requires Zoon to be independent |
| B0-07 | P0 | OPEN | Execute relevant tests, typecheck, lint and build; archive exact commands, commit, environment and outputs; fix baseline and branch regressions | No verified test/build evidence in current Track A history |
| B0-08 | P1 | OPEN | Reconcile AST scanner blind spots with manual imports, dynamic calls, RPC names, SQL files and external Supabase configuration | Static scanner is not full semantic dataflow analysis |
| B0-09 | P1 | OPEN | Define backup/restore, retention, deletion, incident recovery and key rotation for independent Zoon control plane | Required before durable customer identity and execution data |
| B0-10 | P1 | DOCUMENTED | Maintain one authoritative architecture decision record and close superseded/conflicting legacy contracts | I53 topology and I41 Prisma decision documented; implementation contracts still need consolidation |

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
