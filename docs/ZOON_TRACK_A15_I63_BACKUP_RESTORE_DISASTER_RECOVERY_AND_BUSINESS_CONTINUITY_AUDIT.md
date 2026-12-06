# Zoon Track A15 — I63 Backup, Restore, Disaster Recovery and Business Continuity Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit class:** Read-only source and architecture audit  
**Status:** DOCUMENTED — recovery capability is not certified  
**Scope:** Independent Zoon PostgreSQL, Auth, object storage, signing/encryption keys, immutable artifacts, execution state, Desktop workspaces, customer-side gateway, connectors and operational recovery.

## 1. Executive decision

Zoon must be designed for recoverability as a complete control-and-execution platform, not as a PostgreSQL database with a backup checkbox.

The repository evidence does not establish a tested, end-to-end backup and restore capability. Several state paths are intentionally disabled or process-local; key recovery, object-storage recovery, cross-system consistency, restore orchestration and disaster-recovery drills are not proven.

**Decision:** adopt a layered recovery architecture with:
1. Independent Zoon PostgreSQL backups and point-in-time recovery (PITR), subject to provider plan, region and retention verification at B1.
2. Separate recoverability plans for object storage, Auth/configuration, immutable artifacts, signing/encryption keys and operational configuration.
3. Durable workflow/task checkpoints, idempotency and reconciliation for external side effects.
4. Customer-controlled backup and recovery for ERP source data; Zoon must not silently become a second customer database.
5. Encrypted local Desktop workspace backup with an explicit user-controlled recovery-key process; a device identifier is not a recoverable encryption key.
6. Tested restore runbooks and measured recovery objectives before production claims.

No provider plan, numeric RPO/RTO, retention period or backup schedule is selected by this audit. These require workload, customer tier, legal/data-residency, budget and provider capability evidence. B0 remains OPEN; B1 remains blocked pending closure and explicit approval.

## 2. Evidence reviewed

Source and design records inspected on the isolated Track A branch:

- `docs/ZOON_TRACK_A15_TASK_REGISTER.md`
- `docs/ZOON_TRACK_A15_I53_INDEPENDENT_POSTGRESQL_TOPOLOGY_AND_DOMAIN_OWNERSHIP_DECISION.md`
- `docs/ZOON_TRACK_A15_I55_WORKFLOW_VERSION_PINNING_RUN_TASK_DURABILITY_RETRY_AND_RESUME_AUDIT.md`
- `docs/ZOON_TRACK_A15_I56_QUEUE_WORKER_LEASE_AND_RUNTIME_EXECUTION_AUDIT.md`
- `docs/ZOON_TRACK_A15_I60_CUSTOMER_SIDE_RUNTIME_AND_ON_PREMISES_BOUNDARY_AUDIT.md`
- `docs/ZOON_TRACK_A15_I61_ARTIFACT_RELEASE_INSTALLATION_UPDATE_AND_REVOCATION_LIFECYCLE_AUDIT.md`
- `docs/ZOON_TRACK_A15_I62_OPERATIONAL_OBSERVABILITY_AND_INCIDENT_RESPONSE_AUDIT.md`
- `docs/ZOON_TRACK_A15_I22_CANONICAL_IDENTITY_SCHEMA_RLS_MIGRATION_PACKAGE.md`
- `docs/ZOON_TRACK_A15_I33_QUEUE_PRODUCER_SCHEDULER_AND_WORKER_CONTAINMENT.md`
- `docs/ZOON_SAVED_DATABASE_CONNECTION_SECRET_STORAGE.md`
- `src/core/execution/state-manager.ts`
- `src/core/desktop/desktop-workspace-storage.ts`
- `src/core/safety/queue-processor.ts`
- `src/services/mother-core/mc-release-service.ts`

This was a repository source/document review through GitHub. No local test, build, database query, provider-console check, backup job, restore, failover or disaster-recovery drill was executed.

## 3. Findings

### I63-F01 — A complete Zoon backup inventory and recovery manifest are not established

I53 defines the intended independent Zoon data domains: identity, platform, developer, business, execution, connectors, audit and private schemas. The independent project also includes Supabase-managed Auth and Storage.

However, the reviewed repository evidence does not establish one complete inventory mapping every durable state store, external dependency, backup method, retention, encryption key, restore order, owner and acceptance test.

A PostgreSQL snapshot alone would not restore:
- Auth configuration and provider settings;
- Storage objects and their metadata;
- artifact packages and signed release envelopes;
- secret-encryption and signing keys, trust anchors and key-version history;
- external telemetry/configuration and deployment settings;
- customer-side gateway state and local durable queues;
- Desktop-local drafts and recovery material.

**Required:** a versioned recovery manifest and asset/dependency inventory. Every recoverable asset must identify its authoritative source, backup mechanism, encryption, retention, restore owner, dependency order and verification procedure.

### I63-F02 — Workflow and task state is not yet a durable recovery foundation

I55 found the legacy StateManager's writes deliberately fail closed with `ZOON_STATE_WRITE_AUTHORITY_REQUIRED`. Its legacy read paths use session/user identifiers without canonical server-derived ownership scope and can conflate missing data with authorization/storage failure.

I56/I33 found the legacy queue path is contained and lacks a verified atomic lease/fencing, durable attempt record and canonical workload identity. The queue consumer is deliberately disabled before touching queue/customer data.

**Required:** before recovery can resume execution, implement durable WorkflowRun/Task/Attempt/Checkpoint records, version/CAS transitions, leases and fencing, idempotency keys, outbox/inbox delivery and a canonical recovery state machine. A restored task must not be automatically replayed merely because its worker lease expired.

### I63-F03 — External side effects require reconciliation, not database rollback assumptions

I55 establishes that a timeout around a callback does not necessarily cancel the external operation. The remote system may complete after Zoon loses its connection or restores an earlier database snapshot.

Therefore:
- restoring Zoon PostgreSQL does not reverse a payment, email, ERP posting, approval or customer-system mutation;
- a restored task may have a stale local status even though the external system committed the action;
- replaying the task may duplicate the action.

**Required:** persist stable operation/idempotency keys and action digests before dispatch; record remote references and acknowledgements; use connector-specific reconciliation queries; classify uncertain operations as `UNKNOWN_OUTCOME` / `RECONCILIATION_REQUIRED`; do not retry non-idempotent operations until reconciled or explicitly resolved by an authorized human.

### I63-F04 — Desktop workspace persistence and key recovery are not proven

I60 found that `DesktopWorkspaceStorageEngine` uses a static in-process `Map` as its store. The inspected key derivation hashes a device identifier hash; it does not demonstrate a hardware-backed secret or a recoverable user-controlled recovery key. The repository audit also did not establish a packaged native Desktop shell or OS keychain integration.

This means the present implementation does not prove durable disk storage, cross-device restore, or safe recovery after device loss. The design comment describing encrypted local workspace data is not evidence of durable encrypted filesystem persistence.

**Required:** implement actual atomic filesystem/database storage in the native Desktop host; use OS keychain/secure storage for device-bound keys where available; define an encrypted export/backup format and a separately protected recovery key or organization-managed key escrow option. Device loss must not silently destroy the only copy of developer source drafts. Conversely, recovery must not make device-bound credentials portable by copying raw secrets.

### I63-F05 — Encryption and signing key backup/recovery is a critical missing dependency

The saved-connection secret design documents a local development AES-256-GCM provider with its key outside PostgreSQL and a provider-neutral interface. It explicitly states production KMS/HSM/Vault integration, key rotation/recovery and production policy remain future work. I61 establishes pinned signing trust and key-version requirements for artifact certification, but not a complete key disaster-recovery procedure.

If database ciphertext is restored without the matching decryption key/version, saved connector credentials become unrecoverable. If a signing private key is lost, future signing may stop; if trust anchors and revocation state are restored inconsistently, the platform may accept revoked or untrusted artifacts.

**Required:**
- Separate encryption keys, signing keys, trust anchors and recovery keys by purpose.
- Never store plaintext keys beside the encrypted backups they protect.
- Maintain key-version metadata and explicit rotation/retirement/revocation history.
- Define at least two authorized recovery custodians or an equivalent controlled recovery process for production-critical keys.
- Test restore/decryption and signature verification using the documented recovery procedure.
- Do not back up ephemeral development keys as if they were production keys; rotate any exposed credentials and treat Git history exposure separately.

### I63-F06 — Artifact and release recoverability is not demonstrated

I61 found the registry and revocation lifecycle fragmented across Maps/localStorage and the V1 certified package path not wired end-to-end through publication, customer admission and installation. Immutable release identity is designed around content/manifest digest, certification envelope/key version, dependency lock and runtime compatibility.

**Required:** immutable, content-addressed release packages in a durable object store with versioning/retention controls; signed manifests and digest verification on restore; durable registry metadata and revocation history; a restore process that refuses missing or mismatched package bytes. Do not reconstruct releases from mutable working directories or latest-version pointers.

### I63-F07 — Auth, Storage and database recovery must be coordinated but not conflated

I53 selects one independent Zoon Supabase project as the initial topology, with Supabase Auth and Storage managed separately from Zoon-owned PostgreSQL schemas. The reviewed evidence does not verify the actual backup/export guarantees or restore procedures for any future provider plan.

Restoring database rows without corresponding Auth subjects, Storage objects or required configuration may create dangling references and incomplete tenants. Restoring Auth without corresponding membership/authorization data may produce authenticated users without valid access. Recovery must preserve the rule that login alone grants no organization, project, tenant or platform authority.

**Required:** test a coordinated recovery sequence with Auth identity reconciliation, database integrity checks, storage-object digest checks, RLS/grant verification and fail-closed API behavior until the recovery is certified.

### I63-F08 — Customer data plane must retain customer ownership and recovery responsibility

I51/I60 establish the target customer-side gateway and customer-owned ERP/network boundary. Oracle Database, Oracle Fusion APIs and other customer systems are separate sources and protocols; Zoon's database is not a replacement backup for them.

**Required:** customer connectors must expose only authorized reads/actions. Business continuity plans must identify the customer's own backup/restore authority and connector recovery procedure. Zoon may preserve scoped execution references and minimal evidence, but must not silently replicate full customer databases or promise ERP disaster recovery.

### I63-F09 — Backup integrity, isolation and restore testing are not proven

No reviewed evidence establishes:
- immutable/off-account backup copies;
- encryption in transit and at rest for every backup class;
- separate backup operator permissions and dual control for destructive actions;
- backup job monitoring and evidence of successful completion;
- restore verification, corruption detection or point-in-time consistency checks;
- isolation of restored test environments from production connectors, email, payment and customer endpoints;
- documented recovery objectives, restore drills or post-restore security validation.

**Required:** backup verification and restore drills must be treated as production controls. A successful backup job is not a successful recovery.

## 4. Target recovery architecture

### 4.1 Recovery domains

| Recovery domain | What must be recoverable | Authority / boundary |
|---|---|---|
| Zoon PostgreSQL | Identity, memberships, entitlements, policies, business definitions, execution state, audit and registry metadata | Independent Zoon project only |
| Supabase Auth | Zoon user identities and required auth configuration | Independent Zoon Auth tenant; validate provider export/restore capabilities |
| Object Storage | Certified artifact bytes, controlled exports and explicitly stored evidence | Independent Zoon storage; content digest verification |
| Key material | Encryption keys, signing keys, trust anchors, key versions and revocation metadata | Separate controlled key recovery process |
| Execution | Workflow runs, tasks, attempts, leases, checkpoints, outbox/inbox and reconciliation state | Durable DB records plus safe worker re-admission |
| Desktop | Local source drafts, workspace assets and user-authorized backups | Customer/developer device; encrypted export and key recovery |
| Customer gateway | Connector configuration references, signed grants, bounded local queue/checkpoints and gateway identity | Customer-controlled host; no Zoon access to private inbound network |
| Customer ERP | Customer source data and its own backups | Customer's Oracle/SAP/SQL Server/etc. governance |

### 4.2 PostgreSQL recovery strategy

For the future independent Zoon PostgreSQL project:
- Evaluate provider-managed automated backups and PITR, including exact plan eligibility, retention, restore granularity, region, exportability, restore-to-new-project support and cost before B1 approval.
- Keep a separately controlled logical export path for portability and migration validation; do not assume a provider snapshot is a portable database dump.
- Keep SQL migrations and schema version history in Git; migrations describe schema, not customer data backup.
- Preserve database extension versions, roles/grants, RLS policies, auth/storage integration settings and required configuration in a controlled recovery manifest.
- Restore first into an isolated recovery project/environment, validate schema/migrations/constraints/grants/RLS and data integrity, then authorize cutover.
- Do not restore a production snapshot into an environment that can immediately send live connector commands.

No provider-specific backup entitlement is claimed or selected here.

### 4.3 Consistency and execution recovery

Use transactionally consistent checkpoints:
1. Persist the task/run attempt and immutable release/action/policy pins.
2. Persist the outbox command in the same DB transaction.
3. Deliver with a stable idempotency key.
4. Record connector acknowledgement and remote operation reference.
5. Persist the resulting evidence/checkpoint.
6. On recovery, reconcile pending/unknown operations before re-admission or retry.

Lease expiry is not proof of operation failure. A restored worker must obtain a new lease and fencing token; stale workers must be unable to commit results. Restored queues must not replay already acknowledged operations.

### 4.4 Key recovery model

The first development-stage provider can remain local and low-cost, but production architecture must be provider-neutral:
- a key-provider interface;
- purpose-separated keys and explicit key IDs/versions;
- encrypted backup of key material only under a separately protected recovery mechanism;
- dual control or equivalent approval for recovery of high-impact keys;
- rotation, compromise, revocation and restore drills;
- documented provider migration without re-encrypting every application payload through a rewrite of business logic.

The recovery process must prove that a restored ciphertext can be decrypted by the intended key version and that old signatures remain verifiable against the correct historical trust material, while revoked keys remain rejected.

## 5. RPO, RTO and service tiers — decision deferred until evidence exists

Do not invent a single recovery target for all Zoon data. Different classes have different business impact:

| Class | Recovery priority | Target-setting input |
|---|---|---|
| Identity, memberships, operator grants, entitlements | Critical | Maximum tolerable access/control-plane loss; security and audit requirements |
| Approval and business action history | Critical | Irreversibility, customer legal/audit needs and transactional linkage |
| Active execution/task state | Critical | Side-effect idempotency, checkpoint frequency and reconciliation capacity |
| Artifact releases and trust/revocation history | Critical | Immutable bytes, signing continuity and revocation propagation |
| Developer drafts | High, user-controlled | Local backup frequency and recovery-key usability |
| Metrics and debug traces | Lower than authoritative audit | Observability value, volume, cost and privacy retention |
| Customer ERP source records | Customer-defined | Customer's own RPO/RTO and vendor/service contracts |

Before production, define tier-specific RPO/RTO with the product owner and customer, measure backup/restore throughput, and validate the objective in a timed restore drill. Never claim an objective that has not been tested.

## 6. Recovery runbook — required sequence

1. **Declare incident:** classify data corruption, region/provider outage, key compromise, accidental deletion, application defect or customer gateway failure.
2. **Contain:** suspend risky workers/connectors and outbound actions; prevent stale workers and restored environments from issuing side effects.
3. **Preserve evidence:** secure logs/audit references, backup IDs, migration versions, key versions and incident timeline.
4. **Select recovery point:** identify last verified consistent backup/checkpoint and quantify known data-loss window.
5. **Restore isolated environment:** database, required storage objects, Auth/configuration and key material in controlled order.
6. **Validate:** schema/migration version, row counts/checksums where appropriate, FK integrity, grants/RLS, tenant isolation, artifact digests, signature trust, key decryption, outbox consistency and audit integrity.
7. **Reconcile execution:** classify in-flight operations as completed, failed, unknown or requiring human decision; query external systems before replay.
8. **Security revalidation:** rotate compromised credentials, invalidate affected sessions/grants, verify revocation versions and re-register workloads/devices as required.
9. **Cut over:** require explicit incident commander/operator approval; restore traffic gradually and keep external writes disabled until connector-specific checks pass.
10. **Observe and close:** verify health/freshness, audit continuity, customer impact, data-loss window and post-incident actions.

## 7. Required task register additions

- DR-01 — Build full asset/dependency recovery inventory and versioned recovery manifest.
- DR-02 — Select and document independent Zoon PostgreSQL backup/PITR/export strategy after B1 provider-plan review.
- DR-03 — Define Auth, Storage, configuration and object recovery/reconciliation procedure.
- DR-04 — Implement durable workflow/task checkpoints, lease/fencing recovery and outbox/inbox replay controls.
- DR-05 — Implement external side-effect idempotency and UNKNOWN outcome reconciliation before retry.
- DR-06 — Define purpose-separated encryption/signing/trust key backup, recovery, rotation and compromise procedures.
- DR-07 — Implement immutable artifact object backup and digest/signature verification on restore.
- DR-08 — Implement real Desktop workspace disk persistence, encrypted export/backup and user/organization recovery-key workflow.
- DR-09 — Define customer-side gateway offline queue/checkpoint backup and reconnect/revocation reconciliation.
- DR-10 — Define customer ERP backup ownership and connector continuity contract; do not assume Zoon backs up ERP source data.
- DR-11 — Implement isolated restore environment, tenant/RLS/grant/security validation and safe cutover.
- DR-12 — Define tiered RPO/RTO, retention and backup cost after workload/customer requirements are known.
- DR-13 — Implement immutable/off-account backup protection, backup monitoring, integrity checks and restore-drill evidence.
- DR-14 — Create incident-specific disaster recovery runbooks and conduct timed restore/failover exercises.

All tasks remain OPEN or BLOCKED pending implementation and evidence. Documentation does not close implementation work.

## 8. Dependencies and sequencing

1. B0 closure: finish identity, persistence, privileged-write and DB boundary evidence; no backup target can be authoritative while the persistence topology is unresolved.
2. B1: provision the explicitly approved independent Zoon project.
3. B2: create the schema and grants/RLS on that project only; freeze the data inventory and backup scope.
4. DR-01 through DR-03: asset inventory, provider capability review and base data recovery.
5. ID/EX/ART/GW work: durable identity, execution, release and gateway state.
6. DR-04 through DR-09: execution, key, artifact, Desktop and gateway recovery implementation.
7. DR-11 through DR-14: isolated recovery validation, objectives and drills before production launch.

## 9. Acceptance evidence required before completion

- A committed asset inventory mapping each data class to source, backup, encryption, retention, owner and restore dependency.
- Successful restore of independent Zoon PostgreSQL into an isolated project at a selected recovery point.
- Auth/Storage/configuration reconciliation with no dangling identity or object references.
- Verified RLS/grants and adversarial cross-tenant access tests after restore.
- Successful decrypt/verify tests for every supported key version and rejection of revoked keys.
- Artifact package digest and signature verification after object restore.
- Workflow/task recovery tests for crash before dispatch, after dispatch before acknowledgement, after remote commit before local checkpoint, lease expiry, stale worker and duplicate delivery.
- Tests proving UNKNOWN external outcome is reconciled before retry.
- Desktop workspace backup and recovery test across process restart and device replacement, without exposing raw BYOK credentials.
- Gateway offline/reconnect/revocation and customer connector recovery drill.
- Timed restore exercise demonstrating the approved RPO/RTO, with evidence and incident review.
- Backup failure alerts and proof that a failed/incomplete backup cannot be reported as successful.

## 10. Explicit non-actions

- No new Supabase project, database, backup schedule, PITR configuration, SQL or migration was created or applied.
- No provider plan, region, retention, RPO/RTO or backup vendor was selected.
- No production, Remony, Neon, environment variable, secret or credential was changed.
- No backup was taken, restored, downloaded, tested or deleted.
- No test, build, typecheck, lint, failover or disaster-recovery drill was executed.
- No claim of production recoverability or backup coverage is made.

**Conclusion:** Zoon's recovery design must cover data, keys, artifacts, execution side effects, customer gateway and Desktop workspaces. The current repository does not prove that end-to-end capability. B0 remains OPEN; B1 remains BLOCKED pending explicit approval.
