# I65 — Tenant Lifecycle, Customer Onboarding, Suspension, Recovery and Offboarding Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit class:** Read-only repository source and architecture audit  
**Status:** DOCUMENTED — lifecycle implementation is not proven end-to-end; B0 remains OPEN  
**Scope:** Organization/tenant creation, verification, activation, membership lifecycle, subscription/license/entitlement state, suspension and reinstatement, device/workload revocation, customer offboarding and closure.

## 1. Executive decision

Zoon needs one canonical, server-authorized Tenant Lifecycle orchestrator. The repository contains useful legacy contracts and containment, but no verified end-to-end lifecycle spanning Mother Core, identity, billing/licensing, Business Domain, Developer Desktop, customer gateway, artifacts, active executions and data governance.

**Decision:** separate these state machines and their authorities:
- **Tenant/Organization lifecycle:** provisioning, verification, active, restricted, suspended, closure pending, offboarding, closed.
- **Membership lifecycle:** invited, active, suspended, removed; membership revocation is not user-account deletion.
- **Commercial lifecycle:** trial, active, grace, past due, suspended, cancelled/expired; billing state is not by itself the complete authorization decision.
- **Entitlement lifecycle:** granted, narrowed, expired, revoked; a signed entitlement is a scoped capability snapshot, not a substitute for live server-side policy.
- **Device/workload lifecycle:** pending, verified, active, stale, quarantined, revoked; device identity is distinct from user identity and worker identity.
- **Execution lifecycle:** admission stopped, in-flight actions reconciled, safe cancellation/checkpoint, completed or explicitly unknown.
- **Data lifecycle:** export/retention/legal hold/deletion handled by I64 governance workflow.

A tenant suspension must immediately stop new privileged actions and new task admission, then safely reconcile in-flight external side effects. It must not silently delete data or pretend that a running external ERP action was rolled back. Reinstatement must require fresh policy evaluation and re-admission, not simply flip a status field back to ACTIVE.

No legal, billing-provider or contractual behavior is inferred from this code audit.

## 2. Evidence reviewed

Read-only review of the Track A branch included:
- `src/app/api/admin/phase2/onboarding/route.ts`
- `src/core/phase2/tenant-contracts.ts`
- `src/core/phase2/tenant-guard.ts`
- `src/core/developer-platform/developer-entitlement-gate.ts`
- `src/core/mother-core/entitlement-enforcement-boundary.ts`
- `src/core/mother-core/signed-entitlement-token-service.ts`
- `src/core/desktop/device-identity-engine.ts`
- `src/core/desktop/desktop-entitlement-cache.ts`
- `docs/P0_TENANT_RLS_MATRIX.md`
- `docs/ZOON_TRACK_A15_I44_FIRST_VERTICAL_SLICE_REPOSITORY_AND_API_CONTRACTS.md`
- `docs/ZOON_TRACK_A15_I47_PRIVILEGED_DATABASE_AND_TENANT_BOUNDARY_AUDIT.md`
- `docs/ZOON_TRACK_A15_I54_DEVELOPER_ARTIFACT_OWNERSHIP_VERSIONING_LICENSING_AND_INSTALLATION_AUDIT.md`
- `docs/ZOON_TRACK_A15_I60_CUSTOMER_SIDE_RUNTIME_AND_ON_PREMISES_BOUNDARY_AUDIT.md`
- `docs/ZOON_TRACK_A15_I61_ARTIFACT_RELEASE_INSTALLATION_UPDATE_AND_REVOCATION_LIFECYCLE_AUDIT.md`
- `docs/ZOON_TRACK_A15_I63_BACKUP_RESTORE_DISASTER_RECOVERY_AND_BUSINESS_CONTINUITY_AUDIT.md`
- `docs/ZOON_TRACK_A15_I64_DATA_GOVERNANCE_PRIVACY_RETENTION_DELETION_AND_EXPORT_AUDIT.md`

The repository tree was searched for tenant, organization, membership, subscription, license, entitlement, provisioning, onboarding, offboarding, suspension, revocation, device and session lifecycle paths. This is a targeted source review, not proof that every provider or external billing integration was inspected.

## 3. Findings

### I65-F01 — Tenant lifecycle contract is partial and does not define a complete state machine

`tenant-contracts.ts` defines Tenant status as `ACTIVE | SUSPENDED | ARCHIVED`, Company as `ACTIVE | SUSPENDED`, and Domain as `DRAFT | ACTIVE | SUSPENDED | ARCHIVED`. It also distinguishes Tenant as security/isolation boundary, Company as commercial ownership boundary and Domain as knowledge boundary.

This is a useful conceptual distinction, but it does not define provisioning, verification, restricted operation, suspension reasons, closure request, offboarding, retention hold, export window, final closure or reinstatement semantics. There is no evidence here of transition guards, state versioning, idempotency, actor authority or durable transition history.

**Risk:** different services can interpret the same status differently, or a status can be changed without completing the required downstream controls.

### I65-F02 — Onboarding endpoint is correctly fail-closed but no canonical provisioning path is available

`src/app/api/admin/phase2/onboarding/route.ts` returns HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`. Its comment explicitly rejects client-supplied `actorId`, `actorRole` and synthetic tenant/company/domain IDs as authority.

This is correct containment. It also means the current endpoint does not provision a tenant. Re-enabling it before independent Zoon identity, ownership, idempotent provisioning and adversarial route tests would reintroduce caller-controlled authority.

**Required:** server-derived actor and verified organization owner; explicit invitation/verification; atomic provisioning workflow; durable idempotency key; outbox-driven creation of default project/domain/roles/entitlements; compensating cleanup for partial provisioning.

### I65-F03 — TenantContext shape validation is not trusted membership or organization authority

`tenant-guard.ts` validates non-empty `tenant_id` and `company_id` and can compare object ownership to the supplied context. `TenantContext` itself is an ordinary constructible TypeScript object with `actor_id` and `actor_role`.

I47 already found that this checks context shape, not trusted provenance or membership. A caller-created context is not proof that the user belongs to the tenant or holds the requested role.

**Required:** use the server-only opaque ExecutionContext factory and verified membership/role/permission lookup. Every lifecycle command must authorize the exact tenant and action server-side; IDs in the request are selectors, never authority.

### I65-F04 — Commercial license and product entitlement checks are fragmented across legacy paths

The inspected Developer entitlement gate includes a local `DEV_MODE_LICENSE_TEMPLATE` fallback and an in-memory audit array. Its own comments mark this as development-only, not a real Mother Core license.

The Mother Core enforcement boundary reads a developer through `developerService` and checks developer status, active license and grants, but I47/I48/I53 establish that legacy generic Supabase and persistence ownership boundaries still require reconciliation. The request contract carries a developer ID; the callsite must not treat that ID as proof of actor authority.

The signed entitlement token service deliberately throws `PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED` for signing and returns `TRUST_ANCHOR_REQUIRED` for local verification. This is fail-closed and must remain so until a pinned trust bundle and durable revocation model are implemented.

**Required:** one Mother Core commercial authority with server-derived owner scope, versioned subscription/license records, scoped entitlements, signed token issuance, pinned verification, expiry/grace/revocation policy and durable audit. Do not make the Developer and Business Desktop clients separate licensing authorities.

### I65-F05 — Device identity and revocation are process-local prototypes

`DeviceIdentityEngine` declares static Maps for device registry, hash lookup and device key pairs. Registration accepts an `owner_id` in a request and binds the generated device to it; no durable server-side owner verification or registration transaction is demonstrated in this class.

The code describes device revocation and Mother Core heartbeat trust-state updates, but process-local Maps do not survive process restart and do not prove propagation to every online/offline device. A hash of a device identifier is not proof of device ownership or secure key custody.

**Required:** server-issued enrollment challenge; verified owner and tenant scope; device public-key registration; durable device state and revocation version; short-lived workload/device credentials; signed heartbeat/CRL; offline lease bounded by risk and expiry; lost-device recovery and re-enrollment.

### I65-F06 — Desktop entitlement cache is local and has a non-production key derivation

`DesktopEntitlementCacheEngine` stores entries in a static Map. The inspected implementation derives `LOCAL_CACHE_KEY_HEX` from a fixed source string and SHA-256 rather than demonstrating a device-protected secret from an OS keystore. It can mark a token invalid in local memory, but that does not prove durable invalidation or immediate revocation on disconnected devices.

**Risk:** restart, reverse engineering or a copied application environment may undermine assumptions about cache confidentiality and revocation. A client cache must never be the final authority for high-risk online actions.

**Required:** OS-protected device key storage, encrypted durable cache, signed token bound to device/owner/product/capabilities and policy version, explicit maximum offline lease, revocation freshness and fail-closed behavior for sensitive actions.

### I65-F07 — Suspension and reinstatement semantics are incomplete

Legacy status and license checks can deny some operations, but no unified workflow was identified that coordinates:
- stopping new logins or refreshing sessions where appropriate;
- denying new API actions and task admission;
- pausing/revoking developer publishing and artifact installation;
- stopping new Business Domain runs and connector dispatch;
- handling active tasks and uncertain external side effects;
- revoking device/workload credentials and offline grants;
- preserving customer export and legal-hold rights;
- notifying tenant owners and recording appeal/reinstatement decisions.

Suspension reason matters: billing delinquency, security incident, customer request, policy breach, suspected compromise and legal restriction must not all produce the same behavior.

**Required:** reason-coded suspension policy with risk-specific enforcement and a reinstatement checklist. Reinstatement must not silently resume old queues, grants or credentials.

### I65-F08 — User removal, tenant closure and data deletion must remain distinct operations

I64 defines export, retention, legal hold, deletion propagation and residual-backup semantics. I63 defines backup restore and tombstone replay. The reviewed tenant contracts do not establish a complete orchestrator joining these concerns.

Removing an employee should revoke their membership and sessions while preserving the tenant. Closing a tenant should revoke tenant-scoped access and workloads, allow an authorized export/retention review, reconcile active work and then trigger governed deletion. Neither action should erase immutable security evidence indiscriminately.

**Required:** connect Tenant Lifecycle to I64 data governance and I63 recovery/tombstones; maintain explicit per-resource completion evidence.

### I65-F09 — No complete customer offboarding or final closure workflow was identified

The repository review did not establish a canonical end-to-end customer offboarding API/job that coordinates tenant state, members, devices, sessions, connectors, secrets, workflows, artifact installations, exports, data deletion and final audit certificate.

**Required:** durable offboarding case with owner approval, scheduled effective time, grace/export window where applicable, immediate risk controls, fan-out jobs, per-target acknowledgements, retry/reconciliation and final closure certificate. Partial failures must remain visible and must not produce a false `CLOSED` state.

### I65-F10 — Lifecycle event history and notifications are not proven durable and complete

I62 separates security audit, business action history, execution trace and metrics. I47/I52 found legacy audit paths and non-atomic lifecycle side effects. No evidence in the reviewed paths establishes atomic state transition + audit + outbox for tenant provisioning, suspension, reinstatement, member removal or closure.

**Required:** append-only lifecycle event with actor/workload, tenant, action, reason, before/after state, policy version, request/idempotency key and correlation ID. Persist state change and outbox event atomically; notifications are retriable side effects and cannot be the sole record of a transition.

## 4. Canonical lifecycle model

### 4.1 Tenant lifecycle

Recommended states:
`REQUESTED → VERIFICATION_PENDING → PROVISIONING → ACTIVE`

Restricted paths:
`ACTIVE → RESTRICTED → ACTIVE`
`ACTIVE → SUSPENSION_PENDING → SUSPENDED → REINSTATEMENT_REVIEW → ACTIVE`

Closure:
`ACTIVE|SUSPENDED → CLOSURE_REQUESTED → OFFBOARDING → CLOSURE_VERIFICATION → CLOSED`

Exceptional states:
`PROVISIONING_FAILED`, `OFFBOARDING_PARTIAL`, `LEGAL_HOLD_REVIEW`.

Every transition requires a server-side policy decision, allowed source state, expected version/CAS, reason code, idempotency key and durable audit/outbox event. Do not expose arbitrary status PATCH endpoints.

### 4.2 Membership lifecycle

`INVITED → INVITATION_ACCEPTED → ACTIVE → SUSPENDED|REMOVED`

- Invitation token is single-use, time-limited and bound to tenant, invited address/identity, role ceiling and inviter authority.
- Role changes require authorization and are versioned/audited.
- Removing a member revokes sessions and tenant-scoped grants, but does not delete the user's global identity or other tenant memberships.
- Last-owner removal/tenant closure requires a protected ownership-transfer or closure process.

### 4.3 Commercial lifecycle

`TRIAL → ACTIVE → GRACE → PAST_DUE|SUSPENDED → CANCELLED|EXPIRED`

This is a commercial state machine only. Product entitlements are derived by Mother Core policy from subscription, contract, product, usage and risk state. A payment provider webhook is untrusted input until signature verification, replay protection, amount/currency/customer mapping and idempotent reconciliation succeed.

No specific billing provider is selected by this audit.

### 4.4 Device and workload lifecycle

`ENROLLMENT_PENDING → VERIFIED → ACTIVE → STALE|QUARANTINED → REVOKED`

Device, user and worker identities remain distinct. Revoking a user does not necessarily revoke every other member's device; revoking a device must not delete the user's account. Workload credentials are short-lived and task-scoped, with lease/fencing and independent revocation.

### 4.5 Suspension action matrix

| Cause | New login/session | New API actions | New runs/tasks | In-flight side effects | Data/export |
|---|---|---|---|---|---|
| Billing grace | Apply contract policy | Limited by entitlement | Tier-specific | Continue only if authorized and safe | Preserve |
| Billing suspension | Deny restricted product actions | Deny paid capabilities | Stop new admissions | Reconcile/cancel by risk class | Preserve; allow authorized export |
| Security compromise | Step-up/revoke affected identities | Deny risky actions immediately | Stop affected workloads | Contain and reconcile | Preserve evidence; restrict access |
| Customer-requested pause | Follow tenant owner policy | Restrict tenant operations | Stop new work | Drain/checkpoint safely | Preserve |
| Legal restriction | Per legal instruction | Scope-specific | Scope-specific | Preserve/contain as directed | Legal-hold workflow |
| Tenant closure | Revoke tenant access after approved transition | Deny | Stop all new work | Drain/reconcile; no blind replay | Export/retention/deletion per I64 |

The table is a target policy framework, not an implemented feature or legal instruction.

## 5. Required service boundaries

- **Mother Core Tenant Lifecycle Service:** only authority to create, suspend, reinstate and close tenants.
- **Identity Service:** users, sessions, invitations, memberships, roles and ownership transfer.
- **Commercial Entitlement Service:** subscription/license state and product capabilities; never accepts client claims as authority.
- **Device & Workload Trust Service:** enrollment, heartbeat, trust, lease and revocation.
- **Execution Admission Controller:** prevents new runs/tasks when tenant/product/workload state disallows them; coordinates in-flight action reconciliation.
- **Data Governance Service:** export, retention, legal hold, deletion and tombstone evidence per I64.
- **Notification Service:** informs users of already-committed lifecycle events; notification delivery does not determine state.
- **Audit/Outbox Service:** atomically records lifecycle decisions and dispatches retriable downstream work.

Desktop clients and customer gateways consume signed, scoped decisions. They do not create tenants, grant their own entitlements or override a server revocation.

## 6. Acceptance scenarios

1. A verified organization owner creates a tenant; duplicate requests with the same idempotency key return the same result and do not create duplicate tenants.
2. A caller forges `tenant_id`, `actor_role` or `developer_id`; server-derived identity/membership rejects the request.
3. An invitation is accepted once; expired/replayed invitation tokens are rejected; role ceiling cannot be elevated by the invitee.
4. An employee is removed from Tenant A but remains a valid user/member of Tenant B; A's sessions/grants are revoked only for A.
5. Billing moves to grace; capabilities follow the approved grace policy without accidentally suspending unrelated tenants.
6. A tenant is suspended for compromise; new admissions stop, affected device/workload grants are revoked, in-flight external operations are reconciled and evidence is retained.
7. A tenant is reinstated; fresh authorization is required and old revoked tokens/leases are not revived.
8. A device is revoked while offline; its bounded offline lease expires, and it cannot regain trust merely by restarting or restoring a local cache.
9. A tenant requests closure; authorized export and legal-hold checks occur, new work stops, external side effects reconcile, and I64 deletion runs with per-store acknowledgements.
10. A downstream offboarding job fails; tenant remains `OFFBOARDING_PARTIAL`, retries safely and does not report `CLOSED`.
11. A database restore replays tenant closure/deletion tombstones before traffic resumes.
12. Notifications fail after a committed suspension; lifecycle state and audit remain correct and notification retries independently.

## 7. Implementation order

1. Before B1: approve lifecycle state vocabulary, tenant/member/commercial/device separation, reason codes, suspension matrix and closure invariants.
2. B1/B2: implement canonical tenant, membership, subscription/license, entitlement, device/workload and lifecycle-event tables in the independent Zoon database only.
3. Implement Mother Core tenant lifecycle commands with opaque ExecutionContext, idempotency, CAS and transactional outbox.
4. Integrate session revocation, API admission, queue/workflow admission, artifact publication/install and customer gateway grants.
5. Implement signed device enrollment, durable revocation versions and bounded offline leases.
6. Integrate I64 export/deletion/retention and I63 backup/restore tombstone replay.
7. Run adversarial multi-tenant, partial-failure, duplicate webhook, offline device, reinstatement and closure acceptance tests.
8. Only then re-enable onboarding or customer-facing lifecycle controls.

## 8. I65 finding-to-task map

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

## 9. Change and verification record

- I65 is a documentation-only source audit.
- No application runtime code, package dependency, lockfile, SQL, migration, database, Supabase project, environment variable, credential, saved connection, Neon configuration, customer endpoint, Remony resource, deployment or provider setting was changed.
- No tests, local scanner, typecheck, lint, build, CI workflow, onboarding, suspension, reinstatement, device revocation or offboarding action was executed.
- No customer or user account was created, suspended, modified or deleted.
- **B0 remains OPEN. B1 remains BLOCKED** until B0 closure and explicit user approval.
