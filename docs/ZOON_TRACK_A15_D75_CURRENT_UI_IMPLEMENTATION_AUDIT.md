# D75 — Current Business Domain, Customer Chat and Connector UI Implementation Audit

**Status:** Source-level audit completed; findings documented. No application code or runtime behavior changed.  
**Repository:** `karmesh2024/zoon_os`  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit scope:** Current Business Domain workspace, Customer Chat, customer Connector / BD-CONNECT services, and the separate administrative Database Connectors tab.  
**Purpose:** Compare implemented UI and supporting code with D70–D74 ownership, identity, authorization, persistence and execution decisions.

## 1. Executive decision

The existing interfaces contain useful product concepts and presentational work, but they are **not yet an enterprise-ready implementation of the D74 operating model**. Several flows are still demo/local-state flows, and some UI actions can display success without a server-side execution result.

The correct direction is **targeted containment and staged replacement**, not a wholesale visual rewrite:

1. Preserve useful Business Domain concepts (business objects, evidence, policies, processes, approvals, results and capability-gap presentation).
2. Preserve the Chat's conversational and execution-visibility concepts, but remove any client-side authority to approve or report execution.
3. Preserve the distinction between a published connector definition and a customer-owned connection, but move all customer grants, connection state and approval transitions to server-owned persistence and authorization.
4. Separate the **Customer Connector / Runtime Gateway** experience from the existing **Admin Database Connectors** tool. They serve different actors and different trust boundaries.
5. Build UI against canonical server contracts only after B0/B1/B2 prerequisites; this audit does not authorize database creation or runtime implementation.

## 2. Business Domain — findings

### BD-UI-01 — Local/demo persistence is still the active path
Evidence:
- `src/components/business/BusinessDomainStudio.tsx` calls `BusinessDomainService` directly in client event handlers.
- `src/services/business-domain-service.ts` instantiates `JsonBusinessDomainRepository` and maintains process-local static Maps.
- `src/services/business-domain-repository.ts` stores browser state in `localStorage`; its server-side development fallback writes a JSON file.
- The browser adapter attempts `POST /api/business-domains`, but `src/app/api/business-domains/route.ts` intentionally returns HTTP 503 until canonical identity, tenant ownership and action-specific authorization exist.

Impact: UI mutations may appear to work in one browser while not being durable, shared across users, or tenant-isolated. This is not the future independent Zoon PostgreSQL persistence path.

Required direction: client calls authenticated Business Domain APIs; server derives tenant, project, actor and role; repositories persist with explicit tenant predicates and transactional audit. Keep local JSON only as an explicitly named demo/test adapter, never as production authority.

### BD-UI-02 — Tenant and actor context are hard-coded or user-entered
Evidence:
- The workspace loads customer connections using the fixed tenant `cmp-alnoor-hospital`.
- The active connection ID is stored in browser localStorage.
- Policy approval and other transitions construct actor values in the client (including a fixed actor identifier) or accept a typed actor/name.

Impact: changing a browser value or submitting a different actor label must never be enough to change the authority under which an action is performed.

Required direction: authenticated actor, organization membership, delegated role, department scope and project context are server-derived. UI may display the actor and scope, but cannot assert them.

### BD-UI-03 — Business Domain surface does not yet represent the complete digital-workforce model
Current tabs focus on overview, business objects, knowledge, policies, processes, automations, approvals, results and gaps. These are useful foundations, but the current surface does not yet provide a complete governed organization tree and workforce lifecycle.

Required product surfaces:
- Organization and department tree.
- Organization owner and delegated Business Domain administrator.
- Department manager appointment and delegation scope.
- Digital employee catalogue, customer deployment/assignment, manager, department and lifecycle.
- Capability catalogue versus capabilities assigned/enabled for a specific customer and department.
- Department resources, local workflow/policy configuration and approval limits.
- Capability Request inbox and its business, provider, commercial and security stages.

HR must not be assumed to own all departmental policies. A department manager can configure only within the delegation granted by the organization.

### BD-UI-04 — Business policy and connector mapping are too close in the current workspace
The Business Domain UI can create source mappings containing connector IDs, external entities, mapping direction and authority. That is a useful business-semantic mapping surface, but it must not imply that a mapping creates or widens technical access.

Required direction: separate canonical business mapping from customer connector grants. A mapping says how approved source data corresponds to a business concept; a grant separately states which connector, source, entity, operation, tenant, environment and validity window are authorized.

### BD-UI-05 — Production validation UI can create misleading evidence
The `runProductionGateValidation` path registers a Supabase production/RLS evidence item as PASSED directly in the client without performing a live database/RLS verification. It then calls a connector validator whose inspected implementation uses preset credential placeholders and canned validation responses rather than demonstrated external-system calls.

Impact: a UI-triggered “production passed” state can overstate the evidence actually obtained.

Required direction: production evidence must be emitted only by a trusted server-side test runner or independent verification process, with immutable run ID, actual target identity, timestamp, build/schema versions and raw/derived evidence references. A demo simulation must be labelled SIMULATED and can never satisfy a production gate.

## 3. Customer Chat — findings

### CHAT-UI-01 — The Chat execution endpoint is currently fail-closed
Evidence: `src/app/api/zoon/route.ts` returns HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED` until verified Zoon identity, session ownership, tenant authorization and immutable execution context exist.

This is the correct containment behavior. The Chat UI must show “temporarily unavailable / identity boundary incomplete” rather than implying that a request was executed.

### CHAT-UI-02 — Some approval buttons only mutate client-side UI state
Evidence: in `src/components/zoon-os/ZoonChat.tsx`, the visual workflow's `onApprove` and `onApproveWithEdit` handlers call `addToolOutput` and clear a Redux pending-action value. They do not call a server approval/execution endpoint. The generated output text can say the tool was executed successfully even though no server-side execution result was obtained.

Impact: this is a critical false-success risk. Client-side tool output is presentation state, not proof of execution or approval.

Required direction:
- Approval request includes immutable action/run/tool-call ID, exact action hash, input hash, artifact release digest, policy version, requested scopes and expiry.
- Server re-derives the actor and checks tenant, department, entitlement, business policy, risk, budget, connector grant and approval requirement.
- Server records the decision atomically with audit/outbox and resumes the durable run only after approval.
- Chat displays success only from a server-confirmed terminal result. Client cannot manufacture `output-available` for a privileged action.

### CHAT-UI-03 — The separate HITL resume request contains placeholder identity
Evidence: `handleSwarmHitlAction` posts to `/api/zoon/hitl-approve` and includes a hard-coded placeholder `userId`. The route currently returns HTTP 503 and does not process the request.

Required direction: remove client-supplied actor identity entirely. The server derives actor identity from the authenticated session and binds the decision to the exact pending action. Keep the endpoint fail-closed until that contract is implemented.

### CHAT-UI-04 — Chat history is browser-local
Evidence: session ID and message arrays are saved in localStorage under Chat-specific keys.

Impact: history is not a durable, server-authorized conversation record; it is not suitable as the authoritative execution history, approval record or cross-device conversation state. Browser storage also needs a clear retention/privacy policy.

Required direction: server-owned conversation/session records scoped to tenant and actor; messages, tool events, approvals and execution events stored separately with provenance. A local cache may be used only as a bounded convenience cache and must be reauthorized on reconnect.

### CHAT-UI-05 — Chat is not yet the governed capability-gap front door
Required behavior per D74:
- classify missing capability vs unassigned capability vs user authorization failure vs unavailable/unapproved connector/source vs missing input;
- explain the actual reason;
- ask explicit consent only to submit a Capability Request;
- never interpret that consent as commercial approval, data disclosure, installation, connector grant or execution approval;
- show request lifecycle and provider/customer decision status.

## 4. Connector — findings

### CON-UI-01 — Customer connection and approval state is local and seeded
Evidence: `src/domains/bd-connect/customer-connection-service.ts` keeps connections, grants and requests in static Maps, synchronizes connections and approval requests through localStorage, and seeds sample connectors, connections and approval requests.

Impact: this is a prototype, not a tenant-safe control-plane service. A browser-local state change is not a customer authorization record.

### CON-UI-02 — Approval can automatically create an active connection
Evidence: `approveRequest` changes a request to APPROVED and then provisions an ACTIVE connection using fixed tenant/domain/connector/endpoint values. It derives an allowed-scope array from the request's generic `requestedScope`.

Impact: approval of an integration request is being conflated with customer connection provisioning and technical grant activation. It does not model the separate business, commercial and security approvals defined in D74.

Required direction: request approval, connection configuration, credential installation, technical grant approval, connectivity validation and activation are separate server-side transitions. No connection becomes ACTIVE merely because a generic request was approved.

### CON-UI-03 — Tenant enforcement is incomplete in mutation helpers
Evidence:
- `updateConnection` accepts a tenant ID but does not compare it to the connection's tenant before mutation.
- `deleteConnection` accepts only a connection ID and has no tenant/actor check.
- `revokeConnection` compares a supplied tenant ID, but the tenant value itself must be server-derived rather than trusted from the caller.
- `assertDeveloperAccessDenied` uses actor-ID string matching as a heuristic rather than trusted identity and membership.
- `createConnection` accepts caller-provided tenant, domain and authorizer identifiers and marks the connection ACTIVE.

Impact: these helpers cannot serve as authorization boundaries. They must not be exposed as trusted server operations in their current form.

### CON-UI-04 — Connection validation is not a complete grant check
The current active check tests connection existence, tenant equality, ACTIVE status and expiry. Runtime authorization also needs operation/entity/resource/environment constraints, current grant version, revocation, connector release compatibility, workload identity and customer policy. Every operation must be checked at execution time, not only when the connection is selected in the UI.

### CON-UI-05 — The inspected runtime validator is demonstrative, not live proof
Evidence: `src/services/connector-runtime-validator.ts` contains a preset in-memory credential map and returns canned HEALTHY/read samples. It does not demonstrate an authenticated call to SAP, Workday or Oracle. Its evidence writer can therefore record simulated outcomes.

Required direction: isolate demo fixtures behind explicit test-only providers; production health and contract validation must call the real customer-authorized gateway and produce verifiable evidence. Never store real credentials in this client-facing service.

## 5. Important distinction: two different connector experiences

The repository contains an administrative `DatabaseConnectorsTab` at `src/components/zoon-os/admin/DatabaseConnectorsTab.tsx`. It manages saved database profiles and database catalog inspection through admin APIs. This is not the same product surface as customer BD-CONNECT.

Keep these concepts separate:

| Surface | Primary actor | Responsibility | Must not do |
|---|---|---|---|
| Developer Connector Catalogue | Developer Company | Publish/version/certify connector adapter definitions and typed contracts | Grant customer access |
| Customer Connector Administration | Customer system/security owner and delegated integrator | Configure endpoint/auth reference, review grant diff, approve/revoke narrow technical grants, inspect health | Create business capabilities or approve provider pricing |
| Business Domain | Organization admin and department managers | Define departments, policies, workflows, digital employees and assignments | Expand technical connector grants |
| Admin Database Connectors | Authorized Zoon platform/database administrator | Inspect and administer Zoon/platform database profiles/catalogs | Act as the customer's ERP connector or use customer grants |

The existing DatabaseConnectorsTab defaults to a `supabase_primary` selection and labels it as a production database profile. This audit does not modify connection settings. The previously requested cleanup of saved Supabase connection information and retention of Neon test configuration remains a separate owner-approved configuration task; current UI defaults must be reconciled before that admin screen is used again.

## 6. Target user journeys and screen contracts

### Journey A — customer onboarding and integration
1. Developer Company selects a published connector package and submits an installation/integration proposal.
2. Customer owner approves the commercial solution and delegates named roles.
3. Customer system/security owner reviews endpoint, data classes, entities, operations, environment, expiry and requested scope.
4. Business Domain administrator reviews organizational fit; department manager confirms business need.
5. Customer installs/configures the connector through the customer-controlled gateway; credentials remain server-side/customer-side.
6. Customer explicitly approves the technical grant diff.
7. Gateway validates connectivity and typed read contract; only then can the connection become ACTIVE.
8. Every subsequent tool call is reauthorized against the current grant.

### Journey B — department digital employee
1. Business Domain administrator creates departments and appoints managers.
2. Customer chooses a provider-published digital employee definition/release.
3. Admin assigns it to a department and a named human manager.
4. Manager configures local procedures, resources, limits and policies within delegation.
5. Capabilities are assigned independently from connector grants.
6. Activation requires policy validation and any required human acceptance.
7. Chat can route work only to an active, assigned digital employee with current authority.

### Journey C — Chat request and approval
1. Chat submits a user message with authenticated session context.
2. Orchestration classifies intent and capability gap.
3. Server builds an immutable execution plan and shows a clear preview.
4. If approval is required, Chat displays the exact action, target, data scope, cost/budget, risks and expiry.
5. Approver confirms; server records exact-action approval and rechecks all current authority.
6. Durable execution runs through the authorized capability broker and connector gateway.
7. Chat reports queued/running/partial/unknown/succeeded/failed from server-owned run state.

## 7. Priority remediation sequence

Do not rewrite the interfaces first. Fix their authority and data contracts in this order:

1. Keep `/api/zoon`, `/api/zoon/hitl-approve` and `/api/business-domains` fail-closed until canonical identity and tenant authorization are ready.
2. Replace client mutation of privileged state with typed server APIs and server-derived actor/tenant/department scope.
3. Replace local JSON/localStorage as authority with the independent Zoon persistence layer after B0/B1/B2 gates.
4. Implement the D74 role/delegation and digital-workforce model in Business Domain.
5. Implement customer connector request → review → grant diff → customer approval → gateway validation → activation/revocation as separate states.
6. Make Chat approval server-authoritative and bind it to immutable action hash; prohibit client-authored success.
7. Replace simulated production validation with test-only simulation labels and real server/gateway evidence.
8. Add cross-tenant, cross-department, role-escalation, approval-replay, grant-revocation and false-success tests.
9. Only then refine screen layout, navigation, empty/error/loading states and responsive behavior against the final API contracts.

## 8. Audit task register

| ID | Priority | Status | Task / acceptance evidence |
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

## 9. What this audit did and did not do

**Done:** Read the current branch's Business Domain, Chat, connector service/types, admin Database Connectors UI, relevant API routes and persistence/validation implementations; compared them with D70–D74; documented source-level findings, target journeys and remediation tasks.

**Not done:** No code change, UI redesign, API implementation, database creation, SQL/migration, RLS/grant change, credential/connection change, live external connector call, test execution, build, merge or deployment. The audit does not claim that the UI was visually exercised in a running browser. Findings are source-level unless explicitly stated otherwise.

**Gates:** B0 remains OPEN and B1 remains BLOCKED. This audit does not authorize creating the independent Zoon project/database, changing Remony, or activating a customer integration.

## 10. Sequencing decision

D75 inserts the current-UI audit before the previously planned Agent Runtime Internals design. The next architecture record is therefore **D76 — Agent Runtime Internals and Isolation**. Runtime design must use the UI/API trust boundaries and remediation findings recorded here; the audit does not replace D74 or authorize implementation.


## 11. Additional connector workspace review — BD-CONNECT screens

The source-level review was extended to the actual customer connector components that sit alongside the service:

- `src/domains/bd-connect/CustomerConnectionStudio.tsx`
- `src/domains/bd-connect/RealDataWorkspacePanel.tsx`
- `src/domains/bd-connect/useRealDatabaseQuery.ts`

### CON-UI-06 — Customer Connector Studio still defaults to a fixed customer context

The component accepts `tenantId` and `domainId` props but defaults them to fixed demo identifiers. It obtains connection lists, connector definitions and approval requests from the client-side `CustomerConnectionService`. This is suitable only for a prototype. Production tenant and domain must come from verified server-side membership and delegation, not component defaults or caller props.

### CON-UI-07 — Customer DSN testing is correctly fail-closed, but the UI still contains a demo shortcut

The DSN test handler explicitly stops with `TENANT_CONNECTION_AUTHORITY_REQUIRED` rather than sending customer database credentials through the platform-admin database API. Preserve this fail-closed behavior. However, the UI offers a managed Neon preset path for demo convenience. It must remain isolated to an explicitly labelled test tenant/environment and must never be presented as a customer's real connection or as permission to use customer data.

### CON-UI-08 — Odoo test form contains demo credential defaults

The Odoo form initializes a sample username and substitutes a demo API key when no key is entered. A production connection form must not silently substitute demo credentials or imply a successful test; credentials must be supplied through a customer-scoped server-side secret flow and the result must identify the actual environment and authenticated principal without exposing secrets.

### CON-UI-09 — RealDataWorkspacePanel exposes arbitrary SQL in a customer-facing workspace

The panel allows custom SQL text and sends it through `useRealDatabaseQuery` to `/api/admin/database/query`, using a platform-admin database query route. Although that route is intended to be read-only/admin-authorized, this is not an acceptable customer Business Domain execution contract. It couples customer workspace behavior to platform database administration and exposes SQL as the interaction model.

Required direction: replace this panel's customer workflow with typed business capabilities (for example, list purchase orders, inspect supplier status, summarize inventory) invoked through Zoon Authorization/Execution and a customer Connector Gateway. The gateway maps typed operations to source-specific queries. Do not expose arbitrary SQL to agents, Chat or ordinary Business Domain users. If a privileged database diagnostic console is retained, keep it in the platform-admin product with separate identity, elevated permission, audit and environment banners.

### Connector UI acceptance refinement

A customer connector cannot become usable merely because a row is visible or a connectivity test succeeds. The UI must distinguish: DRAFT configuration, pending business review, pending security/grant approval, credentials pending, connectivity tested, contract validated, ACTIVE, DEGRADED, EXPIRED, PAUSED and REVOKED. Every status must come from server-owned records. Test success proves connectivity/contract only; it does not itself issue or widen a grant.

Add the following tasks to the D75 remediation set:

| ID | Priority | Status | Task / acceptance evidence |
|---|---|---|---|
| UI-13 | P0 | OPEN | Remove fixed tenant/domain defaults from customer Connector Studio; derive trusted customer scope server-side |
| UI-14 | P0 | OPEN | Replace customer-facing arbitrary SQL workspace with typed capability calls through Zoon Runtime and customer Gateway |
| UI-15 | P0 | OPEN | Remove implicit demo credential fallback from production Odoo/customer connector flows; use customer-scoped secret handling |
| UI-16 | P1 | OPEN | Label and isolate Neon demo preset to test-only tenant/environment; prevent demo source from appearing as customer production data |
| UI-17 | P0 | OPEN | Implement explicit server-owned connector lifecycle states; separate connectivity validation from authorization/grant activation |

**Additional review status:** Customer Connector Studio and the Real Data workspace were source-inspected. No live external system was contacted and no UI was exercised in a running browser.
