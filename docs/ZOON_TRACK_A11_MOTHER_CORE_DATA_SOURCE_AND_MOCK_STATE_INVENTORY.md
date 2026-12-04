# ZOON TRACK A11 — Mother Core Data Source & Mock State Inventory

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only inventory and migration classification — no implementation authorized  
**Scope:** Mother Core Console, its current `mc-*` service layer, and the legacy `MotherCoreService` / CRL local stores.

## 1. Executive finding

Mother Core currently contains three distinct data mechanisms that must not be presented as one coherent live system:

1. **Supabase-intended service layer** under `src/services/mother-core/mc-*`. These services issue queries against `mc_*` tables through the browser-safe `getMCClient()`. However, A5 deliberately guards the relevant reads and mutations with `MOTHER_CORE_SERVER_AUTHORITY_REQUIRED`. Therefore the code contains Supabase query definitions, but the current browser Console cannot use these paths as live data sources.
2. **Legacy local simulation** in `src/core/mother-core/mother-core-service.ts` and `crl-revocation-service.ts`. It uses process-memory Maps, seeded demonstration records, and browser `localStorage`. It is not a durable server database, not tenant-isolated persistence, and not an authoritative source for licensing, revocation, runtime authorization, settlements, or governance.
3. **Static UI fixtures and derived presentation** in `MotherCoreConsole.tsx`. Some tabs render hardcoded arrays and sample values directly, including fallback artifacts, developer installations, and audit evidence. These remain visible independently of database state.

**Accurate product status:** Mother Core UI and conceptual service contracts exist; authoritative live data access and production persistence are not verified. The A5 browser guards remain necessary.

## 2. Evidence inspected

All paths below were read from this branch:

- `src/domains/mother-core/MotherCoreConsole.tsx`
- `src/services/mother-core/mc-supabase-client.ts`
- `src/services/mother-core/mc-mutation-boundary.ts`
- `src/services/mother-core/mc-developer-service.ts`
- `src/services/mother-core/mc-approval-service.ts`
- `src/services/mother-core/mc-artifact-service.ts`
- `src/services/mother-core/mc-deployment-service.ts`
- `src/services/mother-core/mc-runtime-service.ts`
- `src/services/mother-core/mc-revocation-service.ts`
- `src/services/mother-core/mc-release-service.ts`
- `src/services/mother-core/mc-settlement-service.ts`
- `src/services/mother-core/mc-event-service.ts`
- `src/services/mother-core/index.ts`
- `src/core/mother-core/mother-core-service.ts`
- `src/core/mother-core/crl-revocation-service.ts`
- `src/core/mother-core/runtime-enforcement-gate.ts`

This is a source-code inventory only. It does not prove that any named Supabase table exists in the connected project or in a future independent Zoon project. No database was queried or modified for this task.

## 3. Current screen inventory

The Console defines 11 control centers and 32 sub-tabs. Their current source classification is:

| Center | Sub-tabs | Current evidence / source classification |
|---|---|---|
| 01 Identity & Authority | Developers & Companies; Constitutional Roles | Developer list is wired to guarded `developerService.listAll()`; role/authority presentation is not backed by a verified Mother Core operator authorization API in this screen. |
| 02 Distribution & Fleet | Developers; Licenses; Devices; Deployments | Developer/license/deployment state is intended to come from guarded services. Devices are rendered from `DEMO_DEVELOPER_INSTALLATIONS` static fixture. |
| 03 Entitlements & Policies | Entitlements Matrix; Policy Rules | Runtime/entitlement simulation uses local component state and demo defaults; the legacy policy store exists separately in `MotherCoreService`. No verified authoritative policy API is wired for these tabs. |
| 04 Products & Artifacts | Releases; Signed Artifacts; Marketplace Governance | Releases and artifacts are wired to guarded services. Signed Artifacts explicitly falls back to `DEMO_SIGNED_ARTIFACTS` when the service list is empty. Marketplace counts and stage descriptions are hardcoded presentation data. |
| 05 Model Intelligence | Model Registry; Providers; Routing; Usage; Zoon Model | No Mother Core model/provider/routing/usage service is present in the inspected service barrel. Treat as static/demo/unknown until each tab's individual source is mapped and a server API contract exists. |
| 06 Runtime | Authorization Tickets; Deployments; Runtime Health; Pilot | Tickets and deployments have guarded service definitions. The Console's simulation inputs/results are local React state. Runtime health and pilot must not be treated as production telemetry or customer pilot evidence without verified sources. |
| 07 Data Governance | Data Sovereignty; Privacy; Training Contributions; Policies | The legacy `MotherCoreService` contains local data-policy Maps and demo policy seed data. The Console also renders fixed sample policy/evidence values. No authoritative server-side governance API was verified. |
| 08 Audit & Evidence | Audit & Evidence Trail; Cryptographic Proofs | The displayed audit evidence cards are from `DEMO_AUDIT_EVIDENCE_RECORDS`. Timeline service has a Supabase query definition but is blocked by A5. Static evidence is not a cryptographic proof registry. |
| 09 Security & Emergency | Kill Switches; CRL Revocation Registry | New revocation service is intended for Supabase but guarded. Legacy CRL service uses Map + localStorage and seeds a demo revocation. Neither browser-side simulation nor seeded CRL is production revocation authority. |
| 10 Commercial | Billing; Credits; Settlements; Revenue Share | Settlements service has a Supabase query definition but is guarded. Some totals are derived from returned settlements; no verified billing/credits/revenue-share source was found in the inspected Mother Core service layer. |
| 11 Timeline | Real-time Event Timeline | `getMCTimeline()` has a Supabase query definition but is blocked by A5. It must not be labeled live/immutable while unavailable. |

### Important display-level contradictions

- Header advertises **“Supabase Live”**, while A5 blocks the browser read path. This status indicator is not evidence of a live connection and must eventually be replaced by an API-derived health/data freshness state.
- The Console's `refreshData()` uses `Promise.all` across ten read operations. A5 guards reject those operations; the catch displays a temporary-unavailable message. A successful refresh is therefore not established.
- The Signed Artifacts tab renders the static demo artifact list whenever the guarded service list is empty. An empty list caused by unavailable data is not equivalent to a verified empty database.
- Device installations and audit evidence are directly rendered from static arrays.
- Marketplace stage counts are literal constants, not database aggregates.
- Several UI messages claim that actions were recorded in Supabase, but A5 prevents those browser service mutations. Those messages are not valid evidence of persistence.

## 4. Data mechanism inventory

### A. Supabase-intended Mother Core services

The inspected service modules reference the following table names in source. Their existence, schema, RLS, and data contents have **not** been verified:

| Service | Table names referenced in source | A5 boundary |
|---|---|---|
| Developer | `mc_developer_companies`, `mc_developer_licenses`, `mc_entitlement_grants` | Reads and mutations guarded |
| Approval | `mc_business_need_approvals`, `mc_connection_approvals` | Reads and mutations guarded |
| Artifact | `mc_signed_artifacts` | Reads and mutations guarded |
| Deployment | `mc_deployment_nodes` | Reads and mutations guarded |
| Runtime | `mc_runtime_tickets`, plus developer/entitlement/revocation lookups | Reads and mutations guarded |
| Revocation | `mc_revocations` | Reads and mutations guarded |
| Release | `mc_product_releases` | Reads and mutations guarded |
| Settlement | `mc_settlements` | Reads and mutations guarded |
| Event | `mc_event_timeline` | Reads and writes guarded |

The browser-safe client uses only Zoon public Supabase configuration and anon credentials. Do not solve the current UI outage by removing A5 guards or placing a service-role key in the browser. The correct future path is verified server identity + action-level Mother Core authorization + scoped server APIs + durable audit.

### B. Legacy `MotherCoreService`

Observed implementation:

- Static Maps for developers, licenses, releases, deployments, settlements, and data contribution policies.
- Storage key: `zoon_mother_core_store_v3`.
- `init()` seeds hardcoded records and then overlays localStorage if present.
- Mutations update Maps and write JSON snapshots to localStorage.
- Runtime evaluation uses in-memory license/policy data and `RuntimeEnforcementGate`.
- Sample values include demo developer/company/customer IDs, sample license tokens, release checksums, and sample deployment/settlement records.

This service is a local prototype/simulation. Browser localStorage is user-controlled, device-local, mutable, and not a trusted authority. Its contents must never authorize a real license, entitlement, customer deployment, data policy, or commercial settlement.

The Console imports `MotherCoreService`, but the inspected Console file does not establish it as the source for the current displayed lists. The import alone is not proof of an active data flow. A repository-wide caller inventory remains an explicit follow-up before deprecation.

### C. Legacy `CrlRevocationService`

Observed implementation:

- Static in-memory `Map<string, RevokedEntry>`.
- Storage key: `zoon_crl_revocation_store_v1`.
- Seeds `crl-demo-rev-001` for a demo target.
- Reads/writes localStorage and performs revocation checks against this local collection.

This is a prototype CRL simulation, not a trusted revocation service. A client can alter localStorage; revocation state must be server-authoritative and distributed to runtime enforcement through a controlled, auditable mechanism.

### D. Static fixtures, component state, and derived values

- `DEMO_SIGNED_ARTIFACTS`: static artifacts; used as fallback when service list is empty.
- `DEMO_DEVELOPER_INSTALLATIONS`: static device installation records.
- `DEMO_AUDIT_EVIDENCE_RECORDS`: static audit/proof cards.
- Component `useState`: navigation, modals, form drafts, simulation inputs, simulation result/ticket, and lists populated by `refreshData()`.
- Derived stats: totals/counts calculated from service-returned lists. If those lists are unavailable, the derived values cannot be treated as verified business metrics.
- Marketplace stage counts and multiple governance/policy examples are literal in-component values.

## 5. What to preserve, replace, or retire

| Component | Decision | Reason |
|---|---|---|
| Screen layout, navigation, domain vocabulary, and useful interaction design | Preserve and refactor | Valuable product/UI work, independent of current mock persistence |
| TypeScript domain types and validation contracts | Review and preserve selectively | Reuse only after checking whether they encode valid domain rules and do not imply security guarantees |
| `mc-*` service query intent | Preserve as provisional contracts | Reimplement behind server APIs after canonical operator authorization and independent Zoon schema are ready |
| A5 read/write guards | Keep active | Removing them would restore privileged browser access without server-side authorization |
| `MotherCoreService` Map/localStorage persistence | Retire from production path; keep only in isolated test/demo harness if needed | Not authoritative, durable, or secure |
| `CrlRevocationService` localStorage revocation | Retire from production enforcement path | Client-mutable revocation state |
| Demo arrays and hardcoded counts | Keep only in explicit Demo Mode, visibly labeled | Prevent fabricated records from appearing as real tenants, deployments, artifacts, or evidence |
| “Supabase Live” badge and success claims | Replace before production | Contradict current guarded/unverified state |
| Client-side runtime ticket issuance and crypto fallbacks | Do not promote; redesign server-side | Must not issue production authority from client-generated or fallback data |

## 6. Required future data-source contract

Every screen-level data field must eventually declare:

- `source_kind`: `SERVER_API`, `LOCAL_DRAFT`, `STATIC_DEMO`, `DERIVED`, or `UNKNOWN`.
- `resource` and canonical entity/table contract.
- `read_api` and mutation API, if applicable.
- `scope`: platform, organization, project, developer, deployment, or customer.
- `authority`: verified operator/user/system actor; never a caller-supplied display ID.
- `freshness`: fetched-at timestamp, stale/unknown status, and error state.
- `offline_policy`: whether read-only cached data is permitted; never use offline cache for privileged decisions.
- `audit_event`: required event and server-side correlation ID for sensitive operations.
- `demo_mode`: explicit flag and persistent visual labeling; never silently fall back to demo data when production reads fail.

A failed server request must render an unavailable/error state, not an empty list that silently activates fixture fallback.

## 7. Implementation order after inventory

1. Complete repository-wide caller inventory for `MotherCoreService`, `CrlRevocationService`, and every `mc-*` service.
2. Produce a field-level screen-to-API matrix for all 32 sub-tabs, including callback, service method, entity, table/source, scope, permission, and audit event.
3. Approve canonical independent Zoon schemas and server-side Mother Core operator authorization.
4. Design server APIs and typed response/error contracts; retain A5 guards until each route is independently verified.
5. Replace demo fallback behavior with explicit Demo Mode and unavailable states.
6. Replace local simulation stores with server-authoritative persistence where appropriate; retain isolated simulation fixtures for automated tests.
7. Add acceptance tests proving no fixture is shown as live data, no localStorage value grants authority, and failed reads fail closed.
8. Only then plan migrations and controlled implementation on the approved independent Zoon backend.

## 8. Explicit non-actions

- No Supabase query or schema change.
- No DDL, migration, seed, or data transfer.
- No environment variable, secret, or project configuration change.
- No removal of A5 guards.
- No production API implementation.
- No deletion of legacy code or demo fixtures.
- No merge, deployment, or change to main / the previous security branch.
- No local tests/build/CI execution; this task was source inspection and documentation only.

## 9. Acceptance status

**A11 inventory: completed for the inspected Mother Core Console and named service/store files.**  
**Repository-wide caller coverage: pending.**  
**Field-level traceability for every individual sub-tab: pending A12.**  
**Production data-source readiness: not established.**  
**Tests/build: not run.**

Next recommended track: **A12 — Mother Core Screen-to-API-to-Entity Traceability**, expanding the existing 11-center/32-sub-tab map into a callback-level contract and explicitly identifying screens that are still static, simulated, unavailable, or not yet connected.


---

## 10. Additional implementation surfaces inspected in A11 follow-up

The following files were inspected after the initial inventory draft:

- `src/core/mother-core/sovereign-repository-service.ts`
- `src/core/mother-core/sovereign-distribution-service.ts`
- `src/core/mother-core/signed-entitlement-token-service.ts`
- `src/domains/mother-core/FieldPilotHarness.tsx`

### Additional local stores

`sovereign-repository-service.ts` defines independent static in-memory stores:
- `MotherCoreSovereignStore`: companies, identities, developer licenses/entitlements, products/releases, artifact licenses, customer organizations, deployment authorities, artifact registry, client entitlement tokens, signed CRLs, telemetry events, and deployment bindings.
- `DeveloperWorkspaceStore`: developer drafts in a Map.
- `BusinessDomainStore`: business requirements/domain intents in a Map.
- `ConnectIntegrationStore`: connection metadata in a Map with schema validation for vault-reference isolation.

These are separate stores, not aliases for `MotherCoreService` and not durable repositories. Their validation helpers may be reusable, but Map persistence does not establish authorization, tenant isolation, transactionality, or production secret-vault integration.

`sovereign-distribution-service.ts` adds two more independent in-memory registries:
- `ScopedRevocationService.revocationLedger`
- `SovereignDistributionService.releasesRegistry`

The release flow calls signature verification but the inspected implementation stores the release in a local Map and does not establish durable distribution, transactional governance, or a complete production trust chain. These registries must not be conflated with the legacy CRL Map or the Supabase-intended `mc_*` services.

### Field Pilot Harness classification

`FieldPilotHarness.tsx` is a local interactive simulation. It initializes fixed developer/product/artifact/customer/tenant/connection identifiers, creates a hash from a fixed sample payload, invokes local signing/token services, saves connection metadata to `ConnectIntegrationStore`, and evaluates a local PDP/PEP decision.

This demonstrates a code path through prototypes, not a real customer pilot. The inspected flow does not prove:
- a protected production private-key custody boundary;
- an authorized server-issued entitlement or release;
- an actual customer-controlled secret vault;
- a production customer runtime PEP deployment;
- a real business owner and connection owner approval;
- a durable server-side audit/evidence record.

The UI copy must be understood as a harness narrative, not operational evidence.

### Signed token service classification

`SignedEntitlementTokenService` defines a strict Zod payload schema and local Ed25519 issue/verify routines through `RealCryptoEngine`. This is a potentially useful cryptographic component, but local issuance from a client harness is not a production Mother Core signing ceremony. Production use requires server-only signing, protected key custody, key rotation/revocation, operator authorization, durable audit, and strict issuance policy. Do not infer key custody from the existence of a signing method.

## 11. Call-site coverage limitation

The GitHub code-search integration returned no indexed results for targeted symbols such as `MotherCoreService`, `listDeveloperCompanies`, `zoon_mother_core_store_v3`, and `CrlRevocationService.listRevocations` when scoped to this repository. Therefore this report does **not** certify that all call sites across the repository have been discovered. The imported `MotherCoreService` symbol in the Console does not by itself prove active data flow.

A local repository-wide search remains a mandatory A11.1 gate before deleting, deprecating, or rewiring any of these classes. Suggested PowerShell scan (run from the repository root):

```powershell
$patterns = @(
  'MotherCoreService',
  'CrlRevocationService',
  'RuntimeEnforcementGate',
  'MotherCoreSovereignStore',
  'DeveloperWorkspaceStore',
  'BusinessDomainStore',
  'ConnectIntegrationStore',
  'ScopedRevocationService',
  'SovereignDistributionService',
  'zoon_mother_core_store_v3',
  'zoon_crl_revocation_store_v1'
)
Get-ChildItem -Path .\src -Recurse -File |
  Select-String -Pattern $patterns |
  Select-Object Path, LineNumber, Line
```

No claim is made that this scan was run. A12 should use the verified output to bind each screen callback to the exact service, API, entity, permission, scope, and audit event.
