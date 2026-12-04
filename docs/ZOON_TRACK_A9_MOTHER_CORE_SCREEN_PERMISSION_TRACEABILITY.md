# ZOON TRACK A9 — MOTHER CORE SCREEN-TO-PERMISSION TRACEABILITY

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: **Read-only screen/service inventory and proposed authorization mapping**
- Depends on: A6 authorization model, A7 logical operator model, A8 policy-engine contract
- Evidence inspected: `src/domains/mother-core/MotherCoreConsole.tsx` and Mother Core service modules
- Safety boundary: no code, database, migration, Supabase project, environment, secret, production, deployment, merge, or other-branch changes

## 1. Executive findings

The current Mother Core Console is organized into **five pillars and eleven control centers**, with nested sub-tabs. It is not yet a complete operator access-management console.

Important distinction:

- The existing screen labels describe Mother Core business/control-plane functions.
- A6/A7 define a separate **platform operator authorization plane** (operators, grants, elevation, approvals, audit).
- The current Console's legacy tabs and roles must not be treated as operator roles or trusted authorization claims.
- A5 browser read/write containment remains active. This mapping does not re-enable any screen or service.

The service inventory confirms the following legacy service operations:

| Service | Existing operation | Proposed exact permission |
|---|---|---|
| Developer | listAll / getById | `mother_core.developers.read` |
| Developer | register | `mother_core.developers.create` |
| Developer | updateStatus | `mother_core.developers.status.update` |
| Developer | updateLicenseStatus | `mother_core.licenses.status.update` |
| Developer | toggleEntitlement | `mother_core.entitlements.update` |
| Approval | listPendingBusinessNeeds / listPendingConnections / getPendingInboxCount | `mother_core.approvals.read` |
| Approval | requestBusinessNeed / requestConnectionApproval | Not an operator decision; requires a distinct authenticated requester/Business-owner or connection-owner contract |
| Approval | updateBusinessNeedStatus / updateConnectionStatus | `mother_core.approvals.decide` |
| Artifact | listAll | `mother_core.artifacts.read` |
| Artifact | publishArtifact | `mother_core.artifacts.publish` |
| Artifact | updateGovernanceState | `mother_core.artifacts.governance.update` |
| Deployment | listAll | `mother_core.deployments.read` |
| Deployment | registerDeployment | `mother_core.deployments.create` |
| Deployment | updateStatus | `mother_core.deployments.status.update` |
| Runtime | listTickets | `mother_core.runtime_tickets.read` |
| Runtime | evaluateAndIssueTicket | `mother_core.runtime_tickets.issue` |
| Revocation | listActive | `mother_core.revocations.read` |
| Revocation | triggerKillSwitch | `mother_core.revocations.activate` |
| Revocation | deactivateKillSwitch | `mother_core.revocations.deactivate` |
| Release | listAll | `mother_core.releases.read` |
| Release | createRelease | `mother_core.releases.create` |
| Release | updateGovernanceState | `mother_core.releases.governance.update` |
| Settlement | listAll | `mother_core.settlements.read` |
| Settlement | createSettlement | `mother_core.settlements.create` |
| Settlement | updateStatus | `mother_core.settlements.status.update` |
| Event | getMCTimeline | `mother_core.audit.read` (subject to confirming event classification and redaction) |
| Event | logMCEvent | System-only `mother_core.audit.append`; never a human UI permission |

Permission identifiers above are proposals aligned to A6's catalogue, not proof that grants or endpoints exist.

## 2. Navigation inventory

The inspected Console defines five pillars and eleven centers:

| Pillar | Center | Sub-tabs |
|---|---|---|
| A — Sovereign Authority | 01 Identity & Authority | Developers & Companies; Constitutional Roles |
| A — Sovereign Authority | 03 Entitlements & Policies | Entitlements Matrix; Policy Rules |
| A — Sovereign Authority | 06 Runtime Authorization | Authorization Tickets; Deployments; Runtime Health; Pilot |
| A — Sovereign Authority | 09 Security & Emergency | Kill Switches; CRL Revocation Registry |
| B — Product & Distribution | 04 Products & Artifacts | Releases; Signed Artifacts; Marketplace Governance |
| B — Product & Distribution | 02 Distribution & Fleet | Developers; Licenses; Devices; Deployments |
| C — Intelligence | 05 Model Intelligence & Routing | Model Registry; Providers; Routing (zoon.auto); Usage; Zoon Model |
| D — Trust & Evidence | 07 Governance & Data | Data Sovereignty; Privacy; Training Contributions; Policies |
| D — Trust & Evidence | 08 Cryptographic Evidence | Audit & Evidence Trail; Cryptographic Proofs |
| D — Trust & Evidence | 11 Immutable Event Timeline | Real-time Event Timeline |
| E — Commercial | 10 Commercial & Settlements | Billing; Credits; Settlements; Revenue Share |

The Console also contains cross-cutting surfaces:
- pending approvals inbox modal (Business Need and Connection approvals);
- signed artifact publication modal;
- add/register developer modal;
- emergency action controls;
- dashboard statistics and operational summaries.

These are separate authorization surfaces even when they are rendered inside a parent tab.

## 3. Screen-to-permission mapping

Risk levels: M = medium, H = high, C = critical. A permission is not inferred from the parent screen; each action requires its own exact key.

| Center / sub-tab | Read contract | Mutation contract | Scope / risk / notes |
|---|---|---|---|
| 01 Identity — Developers & Companies | `mother_core.developers.read` | `mother_core.developers.create`, `mother_core.developers.status.update` | Developer account or explicit PLATFORM scope; create/status H |
| 01 Identity — Constitutional Roles | No operator-role UI verified | No current operator-grant mutation UI verified | Must not expose A6 operator grants through legacy constitutional role labels |
| 02 Distribution — Developers | `mother_core.developers.read` | Reuse exact developer lifecycle permissions only for actual actions | Developer-account scope |
| 02 Distribution — Licenses | `mother_core.licenses.read` | `mother_core.licenses.status.update` | Developer account/license scope; status H |
| 02 Distribution — Devices | No matching dedicated service/API verified | No matching dedicated service/API verified | Requires device enrollment/revocation inventory; device identity is not operator identity |
| 02 Distribution — Deployments | `mother_core.deployments.read` | `mother_core.deployments.create`, `mother_core.deployments.status.update` | Deployment scope; create/status H |
| 03 Entitlements — Matrix | `mother_core.entitlements.read` | `mother_core.entitlements.update` | Exact developer/license/entitlement target; update H |
| 03 Entitlements — Policy Rules | No dedicated policy administration service verified | Proposed new permission required after policy inventory | Policy registry read/write must be separated; no generic policy-admin grant |
| 04 Artifacts — Releases | `mother_core.releases.read` | `mother_core.releases.create`, `mother_core.releases.governance.update` | Release scope; governance C |
| 04 Artifacts — Signed Artifacts | `mother_core.artifacts.read` | `mother_core.artifacts.publish`, `mother_core.artifacts.governance.update` | Artifact scope; publish/governance C; require signing evidence and dual-control policy where configured |
| 04 Artifacts — Marketplace Governance | `mother_core.artifacts.read` | `mother_core.artifacts.governance.update` | Artifact/marketplace scope; C |
| 05 Intelligence — Model Registry | No dedicated Mother Core service/API verified | Not mapped pending inventory | Model inventory is not automatically covered by artifact permissions |
| 05 Intelligence — Providers | No dedicated Mother Core service/API verified | Not mapped pending provider/secret-boundary inventory | Provider credentials must never be returned to browser |
| 05 Intelligence — Routing | No dedicated Mother Core service/API verified | Not mapped pending routing policy inventory | Routing configuration requires its own resource and policy |
| 05 Intelligence — Usage | No dedicated Mother Core service/API verified | Not mapped pending metering inventory | Usage reads must be scoped and data-minimized |
| 05 Intelligence — Zoon Model | No dedicated Mother Core service/API verified | Not mapped pending model governance inventory | No broad model-admin permission assumed |
| 06 Runtime — Authorization Tickets | `mother_core.runtime_tickets.read` | `mother_core.runtime_tickets.issue` | Ticket/deployment scope; issue C, elevation and approval policy required |
| 06 Runtime — Deployments | `mother_core.deployments.read` | `mother_core.deployments.status.update` only where action truly updates deployment | Avoid duplicate or broader authority from Runtime tab |
| 06 Runtime — Runtime Health | No dedicated health-read service verified | No mutation mapped | Health telemetry needs explicit resource scope and field allowlist |
| 06 Runtime — Pilot | No dedicated pilot service verified | No mutation mapped | Pilot actions require separate contract; never treat pilot flag as authorization |
| 07 Governance & Data — Data Sovereignty | No dedicated service/API verified | Not mapped | Customer Data Plane access is not implied by Mother Core operator role |
| 07 Governance & Data — Privacy | No dedicated service/API verified | Not mapped | Privacy export/erasure actions need separate permissions and approval rules |
| 07 Governance & Data — Training Contributions | No dedicated service/API verified | Not mapped | Data contribution consent and customer ownership must be enforced separately |
| 07 Governance & Data — Policies | No dedicated service/API verified | Not mapped | Policy publication and change approval need versioned governance |
| 08 Evidence — Audit & Evidence Trail | `mother_core.audit.read` | `mother_core.audit.export` for export only | PLATFORM or narrowly scoped evidence scope; export C; redact secrets/payloads |
| 08 Evidence — Cryptographic Proofs | No dedicated proof registry service verified | Not mapped | Verification/read and proof issuance must be distinct |
| 09 Security — Kill Switches | `mother_core.revocations.read` | `mother_core.revocations.activate`, `mother_core.revocations.deactivate` | Resource-specific or explicit PLATFORM; C, step-up/dual-control and emergency audit |
| 09 Security — CRL Revocation Registry | `mother_core.revocations.read` only where same record domain | Proposed separate CRL permissions after schema/service inspection | Do not assume kill-switch permission authorizes certificate revocation |
| 10 Commercial — Billing | `mother_core.settlements.read` only for verified settlement rows | No current billing write service mapped | Billing invoices/charges require distinct permissions after data inventory |
| 10 Commercial — Credits | No dedicated credits service verified | Not mapped | Credit issuance/adjustment is financial mutation; likely C and dual control |
| 10 Commercial — Settlements | `mother_core.settlements.read` | `mother_core.settlements.create`, `mother_core.settlements.status.update` | Settlement scope; C; independent approval and durable audit |
| 10 Commercial — Revenue Share | Settlement read only where fields are within approved view | No separate mutation mapped | Financial calculations/rates need separate governance and audit |
| 11 Timeline — Real-time Event Timeline | `mother_core.audit.read` after event classification | No human append permission | System-only append; event query must be scoped, paginated, and redacted |

## 4. Cross-cutting modal and action contracts

| UI surface | Operations | Required policy |
|---|---|---|
| Pending approvals inbox | Read pending business needs/connections | `mother_core.approvals.read`; list scope must be server-side |
| Business Need decision | Approve/reject | `mother_core.approvals.decide`; validate requester/owner roles and dual-control rules; do not accept actorId from UI |
| Connection decision | Approve/reject/revoke | `mother_core.approvals.decide` or later split permission; validate connection owner authority separately |
| Demo approval generator | Creates demo requests | Must be development-only, unavailable in production, and never treated as a real approval workflow |
| Signed artifact publication modal | Publish signed artifact | `mother_core.artifacts.publish`; validate publisher, signing evidence, immutable artifact digest, target scope, and required independent approval |
| Developer registration modal | Register developer | `mother_core.developers.create`; actor from verified operator context, not form values |
| Emergency kill-switch controls | Activate/deactivate | Exact revocation permission, resource scope, step-up, independent approval according to approved emergency policy, durable audit |
| Dashboard statistics | Read aggregates | Each aggregate requires an explicit data source, scope, field allowlist, and permission; dashboard visibility alone grants no access |

## 5. Critical distinction: requester authority vs operator decision authority

The current Approval service contains both request-creation methods and decision methods.

- `requestBusinessNeed` and `requestConnectionApproval` represent requests made by business/system stakeholders. They should not automatically be granted to Mother Core operators.
- `updateBusinessNeedStatus` and `updateConnectionStatus` are decision operations and belong to the Mother Core operator authorization path only if the product confirms that the platform is the decision authority.
- Business owner approval and customer IT/connection owner approval are domain approvals, not interchangeable with Mother Core platform operator grants.
- A6 dual control for platform operators must not replace or impersonate Business-owner or customer-system-owner consent.

## 6. Missing A6 permission catalogue entries

The following surfaces have no exact permission key in the current A6 baseline. They require an explicit catalogue decision before implementation:

- operator administration screens: operator read/invite/update/suspend and grant read/assign/revoke (A6 already lists these);
- device registry and device enrollment/revocation;
- model registry, provider configuration, routing, usage, and Zoon Model governance;
- data sovereignty, privacy operations, training contributions, and data policy governance;
- cryptographic proof registry;
- CRL/certificate revocation distinct from kill-switch revocation;
- billing and credits distinct from settlement ledger;
- dashboard aggregate reads;
- pilot management and runtime health.

Do not create a broad `mother_core.settings.manage` or `mother_core.admin` permission to cover these gaps. Define exact resource types, risk tiers, scope kinds, redaction, and audit events per operation.

## 7. Current implementation evidence and gaps

1. The current Console imports Mother Core services directly and renders the legacy control plane as a client component.
2. A5 guards block the existing browser service read/write methods; those guards must remain until each replacement API is implemented and tested.
3. Several visible centers have no corresponding dedicated service method in the inspected service inventory. Their presence in JSX does not prove persistence, backend enforcement, or secure authorization.
4. Some dashboard statistics are rendered from state; their source and scope must be traced before assigning permissions.
5. Legacy UI role labels (e.g. developer/customer roles) are not Mother Core operator roles.
6. A5 service guards are not a substitute for server-side route authorization. No new endpoint is authorized by A9.
7. This is a first-pass static traceability map. It does not establish that every nested modal, callback, fetch, or data source has been exhaustively traced.

## 8. Required route/service traceability fields

Before implementation, every screen action must have one row in the final matrix with:

- center, sub-tab, component, modal/drawer, and action identifier;
- user persona and whether it is a platform operator, business owner, customer IT owner, or system workload;
- route/method or explicit `NO API` status;
- service/repository and authoritative table/resource;
- exact permission key and risk tier;
- canonical resource resolver and allowed scope kinds;
- query predicate for list/read;
- field allowlist and redaction;
- MFA/elevation/approval requirements;
- audit event type and durability class;
- offline/Desktop behavior (read-only cache vs prohibited action);
- A5 guard status and acceptance-test IDs.

No route/API mapping may be inferred solely from a button label.

## 9. Recommended next execution sequence

1. Complete a callback-to-service-to-route inventory for all eleven centers and all modal actions.
2. Inspect each source of dashboard state, especially intelligence, data governance, cryptographic proofs, CRL, billing, credits, pilot, and device tabs.
3. Decide the missing exact permission keys and resource types.
4. Approve the final screen/action matrix.
5. Only then implement the pure TypeScript policy engine and tests.
6. Add server routes one operation family at a time; keep A5 guards active until the specific surface passes its acceptance tests.

## 10. Status and non-actions

| Area | Status |
|---|---|
| Five pillars / eleven centers / sub-tabs | Inventoried from current Console source |
| Existing Mother Core service methods | Inventoried |
| Existing A6 permission matches | Proposed and mapped |
| Cross-cutting modals | Identified and mapped |
| Missing permission domains | Listed for decision |
| Full callback/API/database trace | Not complete |
| Final approved permission catalogue | Not approved |
| Policy engine / route authorization | Not implemented |
| Database/Supabase/migrations | Not changed |
| A5 browser containment | Remains active |
| Tests/build/CI | Not run or verified |

No SQL/DDL, migration, Supabase project, environment variable, secret, production data, deployment, merge, or changes to `main` or the previous security branch were performed.

**Conclusion:** A9 exposes the mismatch between the current eleven-center Mother Core Console and the smaller, explicit A6 permission catalogue. The correct next move is to finish callback/API/data-source tracing and approve missing permissions—not to implement a broad administrator role or enable the old Console.
