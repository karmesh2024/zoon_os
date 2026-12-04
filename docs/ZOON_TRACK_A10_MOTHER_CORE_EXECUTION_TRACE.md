# ZOON TRACK A10 — MOTHER CORE CALLBACK-TO-DATA EXECUTION TRACE

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: **Read-only source trace and remediation findings**
- Depends on: A5 containment, A6 authorization model, A7 operator data model, A8 engine contract, A9 screen-permission matrix
- Primary evidence:
  - `src/domains/mother-core/MotherCoreConsole.tsx`
  - `src/domains/mother-core/FieldPilotHarness.tsx`
  - `src/core/mother-core/mother-core-service.ts`
  - `src/core/mother-core/crl-revocation-service.ts`
  - `src/core/mother-core/runtime-enforcement-gate.ts`
  - `src/services/mother-core/mc-*-service.ts`
  - `src/services/mother-core/mc-supabase-client.ts`
  - `src/services/mother-core/mc-mutation-boundary.ts`
- Safety boundary: no code, database, migration, Supabase project, environment, secret, production, deployment, merge, or other-branch changes

## 1. Executive conclusion

A10 confirms that the current Mother Core Console is a **hybrid legacy control-plane prototype**, not yet a fully connected, server-authorized production console.

Three execution patterns coexist:

1. **Client component → legacy browser service → public Supabase client:** several services are written to query Supabase tables directly, but A5 guards now throw before those reads/writes can execute.
2. **Client component → local simulation/state:** the legacy `MotherCoreService`, CRL service, runtime enforcement gate, and Field Pilot harness use in-memory state, browser localStorage, hardcoded demo records, or client-side calculations.
3. **UI-only/static presentation:** multiple centers render illustrative registry/policy/health/usage/governance data without a dedicated service/API proven in the inspected source.

No direct `fetch()` call or authenticated Mother Core server API invocation was found in the inspected Console component. The inspected Console invokes imported service methods directly. This means the intended future route `Screen → Callback → Service → API → Authorization → Repository → Database` does not currently exist end-to-end for the traced operations.

A5 containment is working as a deliberate blocker: service reads/writes throw before Supabase access. It must remain in place until server-side APIs and authorization are delivered and tested.

## 2. Current execution patterns

### Pattern A — Browser services with direct Supabase table access, now blocked

The service modules use `getMCClient()`, which creates a Supabase client using only Zoon public anon configuration. The client is not a privileged server client.

Each protected service method calls one of:
- `assertMotherCoreServerRead()`
- `assertMotherCoreServerMutation()`

Both functions in `mc-mutation-boundary.ts` unconditionally throw `MOTHER_CORE_SERVER_AUTHORITY_REQUIRED`. They do so before the method reaches its Supabase query.

Consequences:
- The old Console's `refreshData()` runs ten service reads in `Promise.all`; the first rejected read rejects the whole refresh.
- The Console catch shows an Arabic message explaining that Mother Core reads are temporarily disabled.
- Approval, registration, artifact, release, license, entitlement, runtime-ticket, revocation, and settlement actions are caught and surfaced as failures while the guard remains.
- This is expected containment, not a production API implementation.
- The static header badge text “Supabase Live” is not evidence that a successful connection or authorized query currently occurs.

### Pattern B — Local mock/simulation services

`MotherCoreService`:
- Uses static `Map` collections for developers, licenses, releases, deployments, settlements, and data policies.
- Seeds sample developer, license, release, deployment, settlement, and policy records.
- Persists those collections to browser `localStorage` under `zoon_mother_core_store_v3`.
- Implements registration, license issuance/status changes, release registration, data-policy storage, and runtime evaluation locally.
- Does not constitute the authoritative Mother Core database or operator authorization plane.

`CrlRevocationService`:
- Uses an in-memory `Map` and browser `localStorage` under `zoon_crl_revocation_store_v1`.
- Seeds a demonstration revocation entry.
- Uses client-generated IDs/time and a default descriptive actor string if no actor is supplied.
- Its local state must not be treated as the production kill-switch/CRL authority.

`RuntimeEnforcementGate`:
- Evaluates supplied license and data-policy objects in-process.
- Calls the local CRL service.
- Uses local clock calls and local validation.
- Produces a local result object; this alone does not establish a server-authorized, signed, durable runtime ticket.

### Pattern C — UI demonstration data

The Console defines hardcoded sample artifacts, installations, model providers, audit evidence, and other presentation datasets. Several tabs show illustrative protocols, matrices, policies, roadmap stages, health indicators, and evidence cards.

A rendered card, “ACTIVE” label, green status indicator, sample signature, or dashboard count must not be interpreted as a live backend record unless its exact data source and route are proven.

## 3. Callback-to-service trace

| UI action / callback | Current call path | Current persistence/effect | A10 classification |
|---|---|---|---|
| Initial Console load / `refreshData` | `useEffect → refreshData → Promise.all` of 10 service reads | All reads encounter A5 read guards; refresh catches and shows temporary-unavailable message | **Blocked by A5; no live screen data established** |
| Approve/reject Business Need | `handleApproveBusinessNeed` / `handleRejectBusinessNeed → approvalService.updateBusinessNeedStatus` | Service mutation guard throws before Supabase update; UI passes literal `MOTHER_CORE_ADMIN` actor | **Blocked; unsafe legacy actor argument must be removed** |
| Approve/reject Connection | `handleApproveConnection` / `handleRejectConnection → approvalService.updateConnectionStatus` | Guard throws before Supabase update; UI passes literal `MOTHER_CORE_ADMIN` actor | **Blocked; connection-owner consent remains distinct** |
| Generate demo approvals | `handleCreateDemoApprovalRequest → requestBusinessNeed → requestConnectionApproval` | Both methods hit mutation guard; demo request cannot be created through these guarded browser methods | **Demo-only workflow; must be development-gated** |
| Toggle entitlement | `handleToggleEntitlement → developerService.toggleEntitlement` | Mutation guard throws before update | **Blocked; requires exact entitlement permission and scope** |
| Certify artifact | `handleCertifyArtifact → artifactService.updateGovernanceState` | Mutation guard throws before update | **Blocked; critical governance operation** |
| Publish artifact | `handlePublishArtifact → artifactService.publishArtifact` | Mutation guard throws before insert; UI synthesizes a `contentSha256` value from `crypto.randomUUID()` rather than proving an artifact digest | **Blocked; digest/signature evidence contract incomplete** |
| Register developer | `handleRegisterDev → developerService.register` | Mutation guard throws before insert/license/entitlement writes | **Blocked; multi-row transaction and operator authorization needed** |
| Register release | `handleRegisterRelease → releaseService.createRelease` | Mutation guard throws before insert | **Blocked; release signing/governance evidence not proven** |
| Activate kill switch | `handleTriggerKillSwitch → revocationService.triggerKillSwitch` | Mutation guard throws before insert; actor provenance is not supplied by verified operator context | **Blocked; critical emergency path** |
| Runtime ticket simulator | `handleRunSimulator → runtimeService.evaluateAndIssueTicket` | Mutation guard throws before DB-backed evaluation/ticket issuance; UI contains fallback sample IDs/signature/expiry if a ticket response omits values | **Blocked; simulator must not be confused with production issuance** |
| Toggle license status | `handleToggleLicenseStatus → developerService.updateLicenseStatus` | Mutation guard throws before update | **Blocked; requires license/developer scope** |
| Open modal / change center / sub-tab | React state setters only | Local component state only | **UI navigation; no authorization decision** |
| Dashboard counts | Derived from arrays populated by `refreshData` | Dependent on blocked reads; should not be represented as live | **No verified live data source** |

## 4. Service-to-table trace

The service methods contain direct Supabase table queries, but those queries are currently unreachable through the guarded methods.

| Service | Tables observed in source | Reads | Writes | Guard status |
|---|---|---|---|---|
| Developer | `mc_developer_companies`, `mc_developer_licenses`, `mc_entitlement_grants` | list/get developer and related license/entitlement records | developer registration, license status, entitlement update | A5 read/write guards |
| Approval | `mc_business_need_approvals`, `mc_connection_approvals` | pending lists and counts | create requests and update decisions/status | A5 read/write guards |
| Artifact | `mc_signed_artifacts` (plus developer relation) | list artifacts | publish artifact and governance state | A5 read/write guards |
| Deployment | `mc_deployments` (plus developer/artifact relations) | list deployments | register and update status | A5 read/write guards |
| Runtime | `mc_runtime_tickets`, developer/license/entitlement and revocation relations | list tickets; lookup inputs | issue runtime ticket | A5 read/write guards |
| Revocation | `mc_revocations` | list active revocations | activate/deactivate kill switch | A5 read/write guards |
| Release | `mc_product_releases` | list releases | create release and update governance | A5 read/write guards |
| Settlement | `mc_commercial_settlements` (plus developer relation) | list settlements | create/update settlement | A5 read/write guards |
| Event | `mc_event_timeline` | read timeline | append event | A5 read/write guards |

Important:
- This table records names observed in service source; it does not prove that the tables exist in the connected Remony database or in the future independent Zoon database.
- It does not prove schema constraints, RLS, foreign keys, row ownership, transaction behavior, or canonical scope relationships.
- Do not run queries or migrations against Remony to validate these names.
- Before implementation, reconcile table definitions against the independent Zoon schema only after its provisioning and explicit approval.

## 5. Console load and failure semantics

The Console load uses a single `Promise.all` for developer, release, deployment, settlement, revocation, event timeline, approval counts/lists, and artifacts.

This creates a coupled failure domain: one blocked or failed read prevents the entire state update. That is currently safe in the sense that the page does not partially present the fetched set as complete, but it also means all read surfaces remain unavailable.

Future design should:
- use server APIs with verified operator identity and per-resource scope;
- split independent panels into separate authorized queries;
- expose explicit loading, unavailable, empty, and partial states;
- never substitute demo arrays when a live request fails;
- attach data freshness/source metadata to aggregates;
- avoid showing “Supabase Live” unless a health check proves the intended Zoon environment and authorization boundary.

## 6. Field Pilot Harness — separate local demonstration path

The Console imports and renders `FieldPilotHarness` under the Pilot sub-tab. The inspected component:

1. Uses fixed developer/product/artifact/tenant/connection/vault reference values.
2. Builds a fixed demonstration code payload and calls `RealCryptoEngine.hashSha256` and `signEd25519` in the browser.
3. Creates a signed entitlement token through `SignedEntitlementTokenService.issueSignedToken` from client-side code and hardcoded sample identifiers.
4. Calls `ConnectIntegrationStore.saveConnection` with a constructed sample connection record.
5. Calls `SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP` locally.
6. Stores progress, result, and audit log lines in React component state.

The harness does not call a Mother Core authenticated API in the inspected handlers. It is a local end-to-end demonstration of contracts/components, not evidence of:
- a real developer build pipeline;
- a production signing key held in a protected server/HSM boundary;
- customer-owned connection approval;
- a real secret vault write;
- a server-issued license or entitlement;
- a production customer runtime PEP;
- durable or tamper-evident audit evidence.

The component's own explanatory copy says it is a simulation/harness. Keep it visibly marked as a demonstration and use synthetic fixtures only.

## 7. Screen families and current backend status

| Screen family | Current evidence | Backend/API status |
|---|---|---|
| Identity / Developers | Service methods exist; browser guard blocks; registration modal calls service directly | No authorized server API verified |
| Constitutional Roles | Legacy role display and explanatory data | No proof this is A6 operator grant management |
| Licenses / Entitlements | Developer service methods and sample UI | No authorized server API; local and DB models must not be conflated |
| Devices | Hardcoded installation fixtures observed | No dedicated device API verified |
| Deployments | Deployment service exists; static/demo details also appear | No authorized server API verified |
| Releases | Release service exists; local legacy service also has Map-backed release model | No authorized server API verified |
| Artifacts / Marketplace | Artifact service plus hardcoded signed artifact fixtures | No authorized server API; cryptographic provenance incomplete |
| Model Registry / Providers / Routing / Usage / Zoon Model | Static registry and explanatory cards observed | No dedicated backend API verified |
| Runtime Tickets | Browser service method guarded; local runtime gate and simulator exist | No production issuance API verified |
| Runtime Health / Pilot | UI metrics and Field Pilot harness | No production telemetry/pilot API verified |
| Data Governance / Privacy / Training | Contract/sample policy data and explanatory cards | No dedicated authorized API verified |
| Audit / Evidence / Timeline | Event service query exists but read guard blocks; static evidence examples exist | No authorized server API or immutable evidence proof |
| Kill Switch / CRL | Supabase revocation service guarded; separate localStorage CRL implementation exists | No single authoritative revocation backend verified |
| Billing / Credits / Settlements / Revenue Share | Settlement service exists; local sample settlement data also exists | Settlement API blocked; billing/credits/revenue share APIs not verified |

## 8. Security and correctness issues exposed by the trace

1. **Legacy actor spoofing:** Console handlers pass literal `MOTHER_CORE_ADMIN` to approval decisions. Actor must be derived from verified server operator context, never UI input.
2. **Direct browser service coupling:** client component imports service objects that directly create Supabase clients. Replace with authenticated server APIs; do not expose private operator data to the browser client.
3. **False live-status affordance:** static “Supabase Live” badge conflicts with A5 containment and should be corrected in a separately approved UI change.
4. **Synthetic signature/digest evidence:** a random identifier or sample signature is not a cryptographic digest/signature of the actual immutable artifact bytes.
5. **Fallback ticket fields:** the UI substitutes demo approval IDs, artifact IDs, signature text, and expiry when returned fields are absent. Production rendering must reject incomplete ticket contracts, not fill security fields with demo defaults.
6. **Local CRL split-brain:** localStorage CRL and Supabase revocation service are separate stores. They cannot both be authorities. A single server-side authoritative revocation service is required.
7. **Demo requests in the operator inbox:** the demo generator sits beside approval decision actions. It must be hidden/disabled in production and must never create or imply customer consent.
8. **All-or-nothing page refresh:** one blocked read rejects the entire Promise.all; future panels need independent authorized loading and honest partial states.
9. **Unproven RLS and table existence:** service query strings do not establish schema existence or isolation.
10. **Sensitive data minimization:** provider registry, audit evidence, license tokens, signatures, customer IDs, and commercial figures need explicit field allowlists and redaction before any API returns them.
11. **UI state is not authorization:** navigation, hidden controls, local entitlement flags, and device identity cannot authorize server operations.
12. **Mock persistence is not durable product storage:** Map/localStorage state is browser-local and modifiable by the user; it cannot serve as authoritative licensing, revocation, audit, or financial state.

## 9. Target execution contract per operation

Every future protected operation must be implemented as:

`UI → typed request → authenticated server route → verified Zoon principal → active operator assignment → canonical resource/scope resolver → authorizeMotherCore → server-only repository → transaction/commit re-check → durable audit → minimal response`

Additional requirements:
- The browser never sends a trusted actor ID, role, permission, grant, scope, MFA, elevation, or approval status.
- The server resolves all resource ownership and scope from canonical records.
- List queries are scope-constrained in the database before rows are returned.
- Critical mutations use idempotency, commit-time re-check, dual control, and durable audit/outbox.
- The response contains only the allowlisted fields required by the screen.
- The client displays the operation result returned by the server; it does not infer success from a button click or optimistic local state.
- Desktop clients use the same API boundary and do not connect directly to operator tables.

## 10. Recommended remediation order

1. **A11 — Data-source and mock-state inventory:** classify every state variable and displayed field as Supabase-backed, Map/localStorage, static fixture, derived, or unknown; locate every use of `MotherCoreService` and duplicate legacy store.
2. **A12 — API contract catalogue:** define one endpoint per operation family, request/response schema, permission, resource resolver, scope predicate, idempotency, audit event, and redaction.
3. **A13 — Independent Zoon schema readiness:** after project provisioning and explicit approval only, reconcile logical entities and operational tables; no Remony migration.
4. **A14 — Pure authorization engine:** implement A8 evaluator and tests without database dependency.
5. **A15 — Server repositories and read-only APIs:** implement identity, operator, grant, resource scope, and audit repositories; integrate against isolated Zoon DB only after approval.
6. **A16 — Screen-by-screen migration:** begin with one low-risk read-only screen; keep A5 guards for all unmigrated surfaces.
7. **A17 — Critical mutation families:** grants, approvals, artifacts, deployments, runtime tickets, revocation, and financial settlement only after MFA/elevation/dual-control/audit tests.

## 11. Status and explicit non-actions

| Area | Status |
|---|---|
| Console callback-to-service path | Traced for inspected operations |
| Service-to-table query names | Traced; schema existence not verified |
| A5 browser read/write guards | Confirmed in service modules |
| MotherCoreService local persistence | Map + browser localStorage confirmed |
| Local CRL implementation | Map + browser localStorage confirmed |
| Runtime simulator | Browser handler calls guarded Supabase service; no production ticket established |
| Field Pilot Harness | Client-side demonstration path identified |
| Static/demo data | Multiple fixture collections confirmed |
| Every nested UI field/data source | Not yet exhaustively classified |
| Server-side Mother Core APIs | Not verified/implemented in this trace |
| Authorization engine | Not implemented |
| Database/RLS/schema | Not changed or verified |
| A5 containment | Remains active |
| Tests/build/CI | Not run or verified |

No SQL/DDL, migration, Supabase project, environment variable, secret, production data, deployment, merge, or changes to `main` or the previous security branch were performed.

**Conclusion:** A10 shows why the old Console must not simply be re-enabled. Its browser Supabase service path is intentionally blocked, while a parallel local simulation path and static demo data remain. The next correct step is to inventory every displayed field and state source, remove ambiguity between live and demo data, and define the authenticated server API contract before implementing the new Mother Core control plane.
