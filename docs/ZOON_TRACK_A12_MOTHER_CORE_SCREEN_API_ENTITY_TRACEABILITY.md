# ZOON TRACK A12 — Mother Core Screen-to-API-to-Entity Traceability

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only screen/callback trace — design findings only  
**Source:** `src/domains/mother-core/MotherCoreConsole.tsx` and A11 inspected service contracts.

## 1. Purpose and scope

A12 extends A9/A11 from center-level permission mapping to a concrete screen → callback → service → resource trace for the current Mother Core Console. It identifies current UI wiring and gaps; it does not authorize implementation, database changes, or removal of A5 guards.

The inspected Console has 11 centers and 32 sub-tabs. Its current import set includes `MotherCoreService`, but the file contains **no calls** to `MotherCoreService.*`. Its live-data refresh and mutation handlers instead call the newer `mc-*` service modules. Those modules are currently blocked by A5 browser read/write guards.

## 2. Verified read path

`refreshData()` invokes ten read operations in one `Promise.all`:

| UI state populated | Service method | Source resource referenced by service | Current status |
|---|---|---|---|
| developers | `developerService.listAll()` | `mc_developer_companies` | A5 guarded |
| licenses | derived from developer service response / associated license rows | `mc_developer_licenses` | A5 guarded; relation shape needs verification |
| releases | `releaseService.listAll()` | `mc_product_releases` | A5 guarded |
| deployments | `deploymentService.listAll()` | `mc_deployment_nodes` | A5 guarded |
| settlements | `settlementService.listAll()` | `mc_settlements` | A5 guarded |
| revocations | `revocationService.listActive()` | `mc_revocations` | A5 guarded |
| eventsTimeline | `getMCTimeline(100)` | `mc_event_timeline` | A5 guarded |
| pendingInboxCount | `approvalService.getPendingInboxCount()` | approval tables | A5 guarded |
| pendingBusinessNeeds | `approvalService.listPendingBusinessNeeds()` | `mc_business_need_approvals` | A5 guarded |
| pendingConnections | `approvalService.listPendingConnections()` | `mc_connection_approvals` | A5 guarded |
| signedArtifactsList | `artifactService.listAll()` | `mc_signed_artifacts` | A5 guarded |

The ten methods above populate eleven state values because licenses are extracted from the developer response. Because the operations are combined with `Promise.all`, one rejected operation rejects the refresh as a whole. The catch path displays a temporary-unavailable message. No live refresh success is established.

## 3. Callback → service trace

| Callback | UI action | Service call | Resource / side effect | Current disposition |
|---|---|---|---|---|
| `handleApproveBusinessNeed` | Approve business need | `approvalService.updateBusinessNeedStatus` | `mc_business_need_approvals` + audit intent | A5 blocked; caller passes literal `MOTHER_CORE_ADMIN` actor |
| `handleRejectBusinessNeed` | Reject business need | `approvalService.updateBusinessNeedStatus` | same | A5 blocked; literal actor |
| `handleApproveConnection` | Approve system connection | `approvalService.updateConnectionStatus` | `mc_connection_approvals` + audit intent | A5 blocked; literal actor |
| `handleRejectConnection` | Reject system connection | same | same | A5 blocked; literal actor |
| `handleCreateDemoApprovalRequest` | Create demo business/connection requests | `requestBusinessNeed`, `requestConnectionApproval` | approval tables | A5 blocked; explicitly demo-only handler |
| `handleToggleEntitlement` | Enable/disable feature grant | `developerService.toggleEntitlement` | `mc_entitlement_grants` | A5 blocked |
| `handleCertifyArtifact` | Certify artifact | `artifactService.updateGovernanceState` | `mc_signed_artifacts` | A5 blocked |
| `handlePublishArtifact` | Publish artifact | `artifactService.publishArtifact` | `mc_signed_artifacts` | A5 blocked |
| `handleRegisterDev` | Register developer | `developerService.register` | developer, license, entitlement tables | A5 blocked |
| `handleRegisterRelease` | Register release | `releaseService.createRelease` | `mc_product_releases` | A5 blocked |
| `handleTriggerKillSwitch` | Trigger emergency revocation | `revocationService.triggerKillSwitch` | `mc_revocations` | A5 blocked |
| `handleRunSimulator` | Evaluate runtime request / issue ticket | `runtimeService.evaluateAndIssueTicket` | runtime ticket and prerequisite lookups | A5 blocked; UI contains fallback/demo ticket fields |
| `handleToggleLicenseStatus` | Suspend/reactivate license | `developerService.updateLicenseStatus` | `mc_developer_licenses` | A5 blocked |
| `handleCenterChange` | Navigate between centers | no backend call | React navigation state | Local UI state only |

### Critical actor-authority defect

The four approval/rejection callbacks pass `'MOTHER_CORE_ADMIN'` as an actor argument. This string is not verified operator identity and must not be accepted as an audit actor or authorization credential. Future server routes must derive the actor from verified server-side operator context. UI-supplied actor labels may be display metadata only.

### Runtime ticket warning

The runtime simulator includes fallback IDs, signatures, and expiry values when assembling a successful ticket display/payload. Those fallbacks must never be accepted as a production authorization ticket. A future server contract must reject incomplete upstream evidence and return a server-issued ticket with verifiable signature, scope, expiry, and audit correlation.

## 4. Center and sub-tab traceability

Status vocabulary: **GUARDED SERVICE** = method exists but A5 prevents browser invocation; **STATIC DEMO** = literal fixture; **LOCAL SIMULATION** = React state or legacy local simulation; **NO VERIFIED SOURCE** = no live backend source established; **DERIVED** = computed from other data and inherits its trust/freshness limitations.

| Center / sub-tab | Current source evidence | Required future API/resource contract |
|---|---|---|
| 01 Identity — Developers & Companies | `developers` from guarded developer service | Platform-scoped developer directory; operator permission to read; organization-level detail scope |
| 01 Identity — Constitutional Roles | UI presentation; no verified operator-role read path | Operator assignments, role templates, grants, permission catalogue; sensitive-field filtering |
| 02 Distribution — Developers | Same guarded developer list | Reuse canonical developer directory |
| 02 Distribution — Licenses | License state derived from developer data | License resource with lifecycle, owner, plan, expiry, entitlements; scoped read |
| 02 Distribution — Devices | `DEMO_DEVELOPER_INSTALLATIONS` | Device registry API; identity, installation, status, last-seen; no static sample presented as real device |
| 02 Distribution — Deployments | Guarded deployment service | Deployment registry API; developer/org/customer scope, environment, status, heartbeat freshness |
| 03 Entitlements — Entitlements Matrix | UI state / simulator examples; guarded entitlement mutation only | Entitlement catalogue + grants + quotas; read/write permissions separated; audit each grant change |
| 03 Entitlements — Policy Rules | Static/local policy examples; legacy policy Map exists | Versioned policy registry and evaluation contract; owner, scope, effective dates, immutable revisions |
| 04 Artifacts — Releases | Guarded release service | Product release registry; signed immutable release metadata and governance permissions |
| 04 Artifacts — Signed Artifacts | Guarded service, but empty result falls back to `DEMO_SIGNED_ARTIFACTS` | Artifact registry; actual content digest, signature verification evidence, publisher identity, lifecycle; no silent fixture fallback |
| 04 Artifacts — Marketplace Governance | Hardcoded stage counts/descriptions | Server-side aggregates over artifact lifecycle; scoped and timestamped |
| 05 Intelligence — Model Registry | No verified source in inspected Mother Core services | Model registry API; identity/version, provenance, approval, policy status |
| 05 Intelligence — Providers | No verified source | Provider registry + secret-reference metadata; never return provider secrets |
| 05 Intelligence — Routing | UI presentation; no verified source | Routing policy/version API; explainability and rollout state |
| 05 Intelligence — Usage | No verified source | Usage/consumption aggregation API with billing scope and freshness |
| 05 Intelligence — Zoon Model | No verified source | Model catalogue/registry API and deployment/version status |
| 06 Runtime — Authorization Tickets | Guarded runtime service; local simulator state and fallback values | Ticket API; server-issued signature, resource scope, expiry, revocation check, audit ID |
| 06 Runtime — Deployments | Guarded deployment service | Reuse canonical deployment API from Center 02 |
| 06 Runtime — Runtime Health | No verified telemetry source | Runtime health/heartbeat API; source timestamp, stale/unknown state, deployment scope |
| 06 Runtime — Pilot | UI/local simulation in inspected path | Pilot orchestration API with environment, participants, approvals, evidence, status |
| 07 Data Governance — Data Sovereignty | Static policy narrative and local policy model | Data residency/sovereignty API; jurisdiction, storage location, processing boundary, evidence |
| 07 Data Governance — Privacy | No verified privacy record API | Privacy controls/requests API; purpose, data subject scope, retention, approvals, audit |
| 07 Data Governance — Training Contributions | Static examples and legacy policy Map | Consent/contribution registry; opt-in evidence, permitted purpose, expiry/withdrawal |
| 07 Data Governance — Policies | Local/demo policy values | Versioned policy API; client-side policy state must not authorize processing |
| 08 Audit — Audit & Evidence Trail | `DEMO_AUDIT_EVIDENCE_RECORDS` | Immutable server audit query API with actor, action, scope, policy, timestamp, correlation ID |
| 08 Audit — Cryptographic Proofs | Same static records; some fields conditionally displayed | Proof registry API; digest of actual artifact bytes, signature verification result, key ID, trust chain |
| 09 Security — Kill Switches | Guarded revocation service | Server-authorized revocation command API; dual-control where required; durable audit |
| 09 Security — CRL Registry | Legacy CRL Map/localStorage exists; no verified live Console query | Authoritative revocation registry API + runtime distribution/consistency contract |
| 10 Commercial — Billing | No verified billing API in inspected path | Billing ledger/invoice API; finance permission and legal-entity scope |
| 10 Commercial — Credits | No verified credits API | Credit ledger API; immutable adjustments and dual control |
| 10 Commercial — Settlements | Guarded settlement service | Settlement ledger API; period, currency, amounts, approvals, reconciliation evidence |
| 10 Commercial — Revenue Share | UI-derived/summary presentation; no verified revenue-share API | Revenue-share ledger API; versioned formula, source usage, reconciliation |
| 11 Timeline — Real-time Event Timeline | Guarded `getMCTimeline()` | Append-only event query API; server-generated events, cursor pagination, scope and integrity evidence |

## 5. Required API contract pattern

Every Mother Core endpoint should declare:

1. **Identity:** verified Supabase Auth user plus verified Mother Core operator context.
2. **Authorization:** permission key, resource scope, deny-by-default decision.
3. **Actor:** server-derived operator ID; never `MOTHER_CORE_ADMIN` or caller-provided actor ID.
4. **Request:** validated schema; client identifiers are selectors, not proof of access.
5. **Response:** typed resource, scope metadata, server timestamp, freshness, correlation ID.
6. **Audit:** server-side append-only event for privileged reads where required and all mutations.
7. **Errors:** stable codes for authentication, authorization, scope mismatch, dependency unavailable, stale state, validation.
8. **Idempotency:** required for retryable commands (approval decisions, releases, revocations, settlements).
9. **Offline:** no offline authority for approvals, entitlement changes, kill switches, ticket issuance, or financial actions.
10. **Demo isolation:** explicit demo source marker; demo data must never enter production API responses.

## 6. Implementation priorities

1. Keep A5 guards active.
2. Remove caller-supplied actor authority from the future API design.
3. Define canonical entities and permissions for all 32 tabs, resolving shared resources once (developers, licenses, deployments, artifacts, events).
4. Implement server routes only after A6–A8 operator authorization contracts are approved and backed by independent Zoon identity/membership data.
5. Replace demo fallback behavior with explicit Demo Mode and unavailable states.
6. Add API acceptance tests for forged actor IDs, cross-org reads, retries, stale records, and failed dependencies.
7. Separate simulator output from production ticket and audit evidence.

## 7. Explicit non-actions

- No route or service implementation.
- No Supabase schema, SQL, migration, or data operation.
- No changes to secrets, project settings, or production.
- No removal of A5 guards.
- No deletion or refactor of legacy stores or demo fixtures.
- No merge, deployment, or changes to main / previous security branch.
- Tests/build/CI were not run; this is a source trace and contract document.

## 8. Acceptance status

**A12 screen-to-service trace:** completed for the current `MotherCoreConsole.tsx` structure and its explicit service calls.  
**32 sub-tabs classified:** yes, at source-category / required-contract level.  
**Every rendered field and nested child component traced:** no; this requires follow-up component-by-component analysis.  
**Repository-wide callback and service consumer inventory:** not established by this single-screen trace.  
**Production API/data readiness:** not established.  
**Tests/build:** not run.

Next recommended track: **A13 — Mother Core Component-Level Data Lineage & Missing API Contract Register**, to trace nested components and rendered values, then consolidate the remaining API gaps into a sequenced server implementation plan.
