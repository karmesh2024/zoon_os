# I61 — Artifact Release, Customer Installation, Update, and Revocation Lifecycle Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Status:** Targeted source audit completed; implementation blocked by B0/B1 and registry integration gaps  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Developer authoring → validation → certification → publication → licensing → customer admission/installation → update/rollback → suspension/revocation → running workflow behavior.

## 1. Executive decision

Adopt one authoritative, immutable release lifecycle controlled by Mother Core server APIs:

`DRAFT → VALIDATED → CERTIFIED → PUBLISHED → CUSTOMER_ADMITTED → INSTALLED → ACTIVATED`

Operational states are separate from release identity:
- installation: `PENDING / INSTALLED / SUSPENDED / REVOKED / UNINSTALLED`;
- rollout: `PENDING / STAGED / CANARY / ACTIVE / PAUSED / ROLLED_BACK`;
- runtime admission: evaluated per task/run against current entitlement, policy, trust and revocation state;
- artifact release: immutable forever; a fix is a new version/digest, never an in-place mutation.

A release is identified by immutable artifact ID + semantic version + canonical manifest digest + content digest + certification envelope/key version + dependency lock + runtime compatibility. The exact identity is pinned in each customer installation and every WorkflowRun/Task snapshot.

**No Desktop client, developer-supplied ID, marketplace UI, or customer installation request is an authority.** Developer ownership is derived from verified server ExecutionContext. Mother Core alone certifies, publishes, issues entitlements and records revocation; the customer organization authorizes installation and rollout within its scope.

## 2. Current repository evidence

### 2.1 Positive controls to preserve

1. `ArtifactCertificationServiceV1` is server-only. It resolves an active signing-key descriptor against an independent trust anchor, checks algorithm/purpose/environment/status/key version/fingerprint, signs a versioned statement and self-verifies the signature.
2. `ArtifactTrustEngine` computes canonical content digests and the V1 path rejects prohibited customer credential fields.
3. Legacy digest-only signing is deliberately disabled; `SovereignDistributionService.publishRelease` returns `ARTIFACT_CERTIFICATION_V1_REQUIRED`.
4. `SignedEntitlementTokenService` refuses token issue and local verification without a pinned Mother Core trust provider/bundle. This is a correct fail-closed barrier.
5. `SovereignDistributionVerticalSliceEngine` refuses to run until V1 certification and trust bundle integration exists.
6. Prior I55 audit establishes the requirement to pin workflow version and execution snapshot; a new release must not rewrite a running workflow.

These are real safety barriers in source code, but tests were not executed as part of this audit.

### 2.2 Blocking defects and incomplete connections

**A. V1 certification is not wired end-to-end.**  
`ArtifactDistributionPackageEngine.createCertifiedDistributionPackageV1` creates a V1 package. However, `MotherCoreArtifactRegistryService.publishPackage` and the inspected customer installation path still accept the legacy package shape and legacy verification, which is disabled. Result: V1 package creation exists, but the full publish → registry → customer admission → installation path is not connected. Do not re-enable legacy verification to make the demo work.

**B. Competing publishing authorities.**  
The repository contains `DeveloperArtifactPublisher`, `DesktopMarketplacePublisher`, `SovereignDistributionService`, and `MotherCoreArtifactRegistryService`. They accept different input/package contracts and use different stores. Older publisher paths accept caller-provided developer identity, key pair, capabilities, artifact ID and version. Desktop Marketplace catalog is a static Map. Mother Core Sovereign Store records are also static Maps. This creates inconsistent trust and commercial authority.

**C. Entitlement claims are incomplete / not a durable control plane.**  
The signed entitlement token service intentionally blocks until a pinned trust provider exists. I54 also found older cache/token paths whose signature payload does not cover all claims and a deterministic local cache key. These older paths must remain disabled or be replaced; never treat a client cache as the licensing authority.

**D. Revocation is fragmented and non-durable.**  
`ScopedRevocationService` uses an in-memory Map; `CrlRevocationService` seeds demo revocation and syncs browser localStorage. Neither is an authoritative durable revocation ledger. Desktop local CRL is a cache only. No proven event delivery/acknowledgement/freshness contract exists across control plane, Desktop, gateway and active workers.

**E. Update controller is a model, not a verified updater.**  
`DesktopUpdateChannelController` compares supplied manifests, hashes a downloaded buffer and checks a signature; its inspected apply/rollback logic changes an in-memory version field and creates a synthetic backup hash. It does not prove OS installer replacement, code-signing trust, staged rollout, atomic filesystem update, real backup/rollback, anti-downgrade or native auto-update integration. `DesktopInstallerPackagingEngine` defines manifest/profile contracts but repository inspection did not establish native installers or signing pipeline.

**F. Artifact lifecycle state is process-local.**  
`ArtifactLifecycleGovernanceEngine`, marketplace catalog, sovereign stores and revocation ledgers use Maps. State is not durable across process restart and is not backed by independent Zoon PostgreSQL.

**G. Installation scope and audit evidence are not yet authoritative.**  
Older installation contracts accept customer tenant and installer actor values from the request. Installation must derive customer org/project/deployment and actor from verified server context, bind admission to exact release digest, entitlement, policy and approval evidence, and atomically persist installation plus audit/outbox.

**H. Running-workflow semantics need an explicit policy.**  
A revoked release should block new admission and future tasks. Active runs cannot silently switch to a new version. Emergency revocation must support a signed stop/suspend instruction and durable acknowledgement. For non-emergency retirement, an existing run may finish only if its pinned policy and risk class allow it. Unknown worker outcome must be reconciled before retry or rollback.

## 3. Canonical lifecycle and authority

| Stage | Authoritative actor | Required evidence / invariant |
|---|---|---|
| Draft | Developer Platform | Verified developer org/project membership; mutable workspace |
| Validate | Server validation pipeline | Schema, capability policy, dependency lock, runtime compatibility, security scan, tests/evals |
| Certify | Mother Core certification authority | Canonical digest, pinned key version/trust anchor, signed certification envelope |
| Publish | Mother Core registry | Immutable release record; publisher authority derived server-side |
| License | Mother Core commercial authority | Product/plan/license/entitlement state, scope, expiry and usage constraints |
| Customer admission | Customer organization + Mother Core policy | Verified org/project/deployment, exact digest, required approvals and entitlements |
| Install | Customer deployment service | Atomic installation record pinned to exact release, installer identity, device/gateway and policy snapshot |
| Activate | Runtime admission | Fresh entitlement/revocation checks and connector grants |
| Update | Customer rollout policy | New release; staged/canary approval; explicit rollout event |
| Revoke | Mother Core security authority | Signed scoped notice, reason, authority, version, effective time, delivery and acknowledgement |
| Retire | Publisher/Mother Core/customer policy | No new installs; existing installs and active runs follow explicit migration/retirement plan |

## 4. Immutable release envelope

Every published release must bind:
- artifact ID, product ID, semantic version and publisher organization;
- canonical manifest digest and content/package digest;
- certification envelope, issuer, signing key reference/version and trust-anchor fingerprint;
- dependency lock and exact dependency digests;
- required runtime, Desktop/Gateway version and OS compatibility;
- capability list, connector operation identifiers, resource scopes and data classifications;
- required entitlements and commercial distribution channel;
- security scan/evaluation/test evidence references and policy versions;
- creation/certification/publication timestamps;
- release status and supersession/revocation links.

Do not place customer-specific credentials, tenant secrets, ERP records, customer-specific approvals or mutable entitlement status inside reusable artifact bytes. Those belong to installation/deployment configuration and runtime grants.

## 5. Installation and customer rollout

1. Customer admin selects a release from the Mother Core catalog or enterprise-private channel.
2. Server verifies actor's membership/permission and customer deployment scope.
3. Server evaluates release certification, digest, compatibility, license, entitlements, connector requirements and customer policy.
4. Approval, where required, is recorded against an immutable installation/action envelope hash.
5. Server creates a pending installation and rollout event atomically.
6. Registered Desktop/Gateway retrieves a signed installation manifest and package by digest.
7. Client verifies signature, digest, trust anchor, compatibility and revocation freshness before activation.
8. Server records installation acknowledgement and active version; missing acknowledgement remains pending/unknown, not successful.
9. Canary/gradual rollout uses explicit cohorts and health gates; failure pauses rollout and records evidence.
10. Rollback selects a previously certified immutable release and creates a new rollout event. It never mutates the release or rewrites existing WorkflowRun snapshots.

Installation records should include customer org/project/deployment, exact release/digest, certification/key version, entitlement and policy snapshot IDs, connector compatibility, target device/gateway, actor, timestamps, rollout cohort, status and audit correlation.

## 6. Update, rollback and revocation behavior

### Update
- Update metadata and binary/package must be signed and bound to the same release identity.
- Verify the full signed manifest, digest, channel, app type, platform, minimum OS/runtime, dependency compatibility and anti-downgrade sequence.
- Stage to a separate location; verify before switching; preserve a real rollback image/slot; perform health checks; atomically switch; persist outcome.
- Mandatory security update is a server-authorized policy, not simply a client-supplied `breaking_changes` boolean.
- Do not update an executing task's artifact or dependency set in place.

### Revocation scopes
Support at least developer, product, artifact, artifact version, capability, deployment, tenant, credential, runtime, signing key and trust anchor. Each notice includes unique ID, scope/target, reason code, authority, issued/effective/expiry times, monotonic revocation version, key ID, signature and supersession/reinstatement semantics.

### Runtime response
- New installs and new executions: deny immediately when a relevant valid revocation is observed.
- Queued but unclaimed tasks: cancel/deny and record.
- Claimed but not started: revalidate and release lease or deny.
- Running low-risk read-only task: policy may allow completion or stop at checkpoint.
- Running write/side-effect task: use explicit emergency policy; if safe cancellation is not guaranteed, mark outcome unknown and reconcile with source system.
- Emergency security revocation: stop/contain affected runtime as soon as signed instruction is received; persist acknowledgement. No silent migration to another version.
- Offline clients: enforce bounded signed revocation freshness. If freshness window is exceeded, high-risk work fails closed. Offline cache never outranks a newer verified revocation.

## 7. Target data model (for B2 migration design)

Logical entities, not SQL yet:
- `artifact_releases` (immutable identity and digests)
- `artifact_dependencies` (pinned dependency digests)
- `artifact_certifications` (issuer/key/trust anchor/envelope)
- `artifact_validation_runs` and `artifact_evidence`
- `publisher_authorizations`
- `marketplace_listings`
- `products`, `plans`, `licenses`, `entitlements`
- `customer_installations`
- `deployment_rollouts` and `rollout_events`
- `update_manifests`
- `revocation_notices`, `revocation_delivery_attempts`, `revocation_acknowledgements`
- `runtime_admission_decisions`
- `workflow_run_release_pins`
- `audit_events` and transactional `outbox_events`

All tenant-owned installation and rollout records are scoped by canonical org/project/deployment. Mother Core-owned release/trust/commercial records have explicit ownership and access policy. Immutable release tables should deny UPDATE/DELETE to ordinary application roles; state transitions append events or update a separate lifecycle projection transactionally.

## 8. Required acceptance tests

1. Caller cannot publish under another developer organization by supplying `developerId`.
2. A release digest or manifest changed after certification fails verification.
3. A dependency change creates a new release digest.
4. Legacy package cannot enter V1 registry/admission.
5. V1 certification can traverse one single server-authorized publish/registry/admission path.
6. Customer A cannot install, inspect or revoke Customer B's installation.
7. Installation record binds exact release digest, certification key version and policy snapshot.
8. Duplicate publish/install/update requests are idempotent.
9. Concurrent rollouts cannot overwrite one another; optimistic version/CAS enforced.
10. A stale entitlement or revoked signing key blocks activation.
11. Revocation reaches connected Desktop and Gateway and receives durable acknowledgements.
12. Offline high-risk task fails closed when revocation freshness exceeds policy.
13. Running workflow remains pinned to original release digest after a new release is published.
14. Emergency revocation stops or checkpoints affected tasks per risk policy; unknown side effects reconcile before retry.
15. Update binary, manifest, platform, channel and anti-downgrade checks are enforced.
16. Failed staged update restores the actual prior installation and records rollback evidence.
17. Rollback uses a prior certified release and a new rollout event.
18. Retired release cannot be newly installed but existing installations follow explicit retirement policy.
19. No customer data/secret is included in developer artifact package or Mother Core telemetry.
20. Restart/recovery preserves installation, rollout, revocation and delivery state.

## 9. Closure of I61

**Completed in this audit**
- Inspected V1 certification, legacy distribution gate, distribution package contract, publisher paths, marketplace publisher, entitlement token service, revocation stores, update controller, installer manifest and artifact lifecycle governance.
- Identified positive fail-closed controls and end-to-end integration gaps.
- Decided one Mother Core publication authority, immutable certified release identity, customer-scoped installation, append-only rollout/revocation events, and exact WorkflowRun release pinning.
- Defined logical B2 records and acceptance tests.

**Not completed**
- No runtime source changes or integration wiring.
- No persistent registry/installation/entitlement/revocation/rollout repositories.
- No real desktop installer, code signing, auto-update, rollback or gateway package verified.
- No tests/typecheck/lint/build/workflow executed.
- No database or SQL created.

**Reason:** B0 is still open; independent Zoon database does not exist yet; existing code paths are competing prototypes and must be consolidated behind the verified ExecutionContext and canonical persistence boundary. Implementing them against Remony or in process-local Maps would create another unsafe parallel authority.

## 10. Task handoff

All implementation work from this audit is transferred to the central register:
- `ZOON_TRACK_A15_TASK_REGISTER.md`
- Tasks `ART-01` through `ART-10` cover V1 registry integration, publisher consolidation, durable release/installation/rollout/revocation repositories, entitlement hardening, update/rollback, runtime revocation and release pinning, and full acceptance evidence.

B0 remains OPEN. No B1 approval is inferred.
