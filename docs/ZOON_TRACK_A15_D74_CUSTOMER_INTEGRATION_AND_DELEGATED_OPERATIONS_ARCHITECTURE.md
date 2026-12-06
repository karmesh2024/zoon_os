# Zoon Track A15 — D74 Customer Integration & Delegated Operations Architecture

**Status:** DOCUMENTED — target architecture and operating contract  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Depends on:** I51, I54, I60, I61, I68, D70, D72, D73  
**Program gates:** B0 OPEN; B1 BLOCKED  
**Scope:** Developer-company delivery, customer onboarding, Business Domain configuration, customer approval, Connector/Gateway enforcement, user-initiated agent execution, update, suspension and revocation.

> This document defines a target contract. It does not claim that the described installer, package registry, approval UI, connector enforcement or lifecycle automation is implemented.

## 1. Executive decision

The software company that develops a Business Domain solution is normally the technical delivery and integration operator for that solution at a customer organization (company, hospital or other institution). It prepares and installs the integration, configures supported adapters, assists with onboarding and maintains the solution within the authority delegated by the customer.

That delegation does **not** make the software company the owner of the customer's data, identity system, business approvals or technical access grants.

The customer remains the authority for:
- which customer systems and data domains may be connected;
- which operations and fields may be accessed;
- which people belong to departments and which roles they hold;
- which business policies, approvals and risk limits apply;
- whether an integration, credential, deployment or vendor delegation is suspended or revoked.

Business Domain organizes business structure and proposes/executes approved business policies. Zoon independently authenticates and authorizes platform actions and execution. The Customer Connector / Runtime Gateway enforces the narrow technical boundary to customer systems. Customer users initiate requests and approve actions assigned to them.

**Core rule:** developer company operates the integration by customer delegation; customer owns and approves access; Business Domain expresses business intent and policy; Zoon authorizes execution; Connector enforces source-system access.

## 2. Actors and authority boundaries

### 2.1 Developer Company (solution publisher / delegated integrator)
May:
- build, test, publish and version Business Domain packages, agents, skills, tools and workflow definitions;
- declare required connector types, typed operations, data categories and requested scopes;
- install and configure the approved package and gateway through a customer-authorized deployment process;
- diagnose health, compatibility and integration failures within the support scope;
- submit updates and permission-change requests;
- receive only the operational telemetry and support data the customer has authorized.

Must not:
- grant itself customer data access;
- approve its own requested scopes on behalf of the customer;
- use publisher, support or installer identity as a substitute for an end-user or customer administrator;
- broaden access by silently changing a package, connector configuration, secret reference or workflow;
- access raw customer credentials or unrestricted customer records merely because it performs installation;
- retain a hidden backdoor, shared tenant credential or universal support token.

### 2.2 Business Domain (customer business configuration and experience)
Owns the customer-scoped business configuration that is licensed and installed, including:
- department and business-process templates;
- digital employee / agent assignments and workflow definitions;
- business roles, responsibilities and proposed permissions;
- business policies, approval rules and operating limits;
- mapping between business tasks and approved connector operations;
- Customer Chat / departmental user experience.

The customer must approve organization-specific assignments and consequential policies. A vendor may provide templates and administer configuration only under explicit delegation. Business Domain is not a database administrator and cannot independently expand Connector grants.

### 2.3 Zoon Mother Core, Authorization and Execution
Mother Core governs platform identity, publisher trust, organizations, projects, licensing, entitlements, package distribution, device/workload identities and platform-level policy.

Zoon Authorization derives the trusted actor, customer tenant, membership, delegated operator scope, entitlement, capability, policy version and revocation state from server-controlled records. It does not trust tenant IDs, department IDs, role claims or approval booleans supplied by a Desktop client, agent, package or Connector.

Execution Runtime validates the exact requested operation, release pins, current authorization, required approval, budget and task capability before dispatch. It records run/task/attempt state and evidence in the Zoon-owned execution plane.

### 2.4 Customer Connector / Runtime Gateway
Runs in the customer-approved network/security boundary or uses a customer-approved public API integration. It:
- authenticates its deployment/workload identity;
- validates signed, scoped, expiring task envelopes and replay protection;
- checks the active customer-approved connector grant and its version/revocation epoch;
- exposes typed, allowlisted operations rather than arbitrary SQL, shell or unrestricted URL access;
- uses customer-controlled least-privilege service identities or secret references;
- enforces source host, port, schema/object, operation, field and row restrictions where supported;
- returns bounded results with provenance/freshness and correlation metadata;
- records security-relevant decisions without leaking secrets or unrestricted payloads.

It is an enforcement point, not the business-policy owner and not a grant-issuing authority.

### 2.5 Customer users and administrators
Customer administrators approve integrations, data scopes, operator delegation and policy changes. Department managers and authorized staff initiate work through Business Domain / Customer Chat. Approvers review the exact action and evidence assigned to them. Their authority is checked server-side for each operation.

Customer Chat is an interaction surface, not an authorization boundary.

## 3. Three separate permission systems

Do not collapse these concepts into a single “permissions” list.

| Permission family | Meaning | Authority / enforcement |
|---|---|---|
| Platform and publisher permissions | Who may publish, distribute, install, support or administer a Zoon artifact | Mother Core identity, publisher trust, organization membership and entitlements |
| Business permissions | Which department/user/agent may request or perform a business activity, under which policy and approval | Customer-approved Business Domain policy, checked by Zoon Authorization and Execution |
| Technical data-access grants | Which connector deployment may call which source, operation, object, fields and bounded records | Customer-approved grant, enforced by Connector/Gateway and source-system privileges |

A request must satisfy **all** applicable layers. A broad business role cannot override a narrow technical grant. A connector grant cannot authorize a business action that policy forbids. A publisher entitlement cannot grant access to customer records.

## 4. Customer Integration Package (CIP)

Introduce a versioned, immutable **Customer Integration Package** as the delivery contract between Developer Platform, Mother Core and the customer installation.

A package should contain:
1. package identity, publisher identity, version and immutable content digest;
2. compatible Business Domain and runtime versions;
3. connector adapter identifiers and supported protocol families (for example Oracle Database, Oracle Fusion REST and Oracle EBS APIs remain distinct adapters);
4. typed operation catalogue with read/write classification and risk level;
5. requested data domains, objects, fields, filters and purposes;
6. requested network destinations and transport requirements;
7. requested customer-side service identity / secret-reference requirements, never plaintext secrets;
8. department, agent, skill and workflow bindings;
9. default policy templates and approval requirements, clearly marked as proposals;
10. data minimization, retention and logging declarations;
11. health checks, compatibility checks, migration/update notes and rollback constraints;
12. signature, publisher trust chain, dependency digests and revocation metadata.

The package declares what it needs; it does not grant itself those rights. The requested scope must be human-readable and reviewable by a customer administrator. A package update that changes data scope, operation risk, network destinations or secret requirements creates a permission-diff requiring renewed approval.

## 5. End-to-end onboarding and delegation lifecycle

### Phase A — Publish
Developer Company publishes a signed immutable release through the Mother Core publication path. Publisher identity and release provenance are verified. A mutable “latest” pointer is never sufficient for an installed or running execution.

### Phase B — Customer order and tenant binding
The customer obtains a license/subscription and creates or selects its own organization/deployment. The installation is bound to a server-derived customer tenant and exact package digest. Installer-supplied tenant IDs are hints only and never authority.

### Phase C — Delegated installer access
A customer administrator grants the named Developer Company operator a limited, time-bounded installation/support role. Delegation is:
- customer-specific and package-specific;
- limited to named operations (install, configure, diagnose, update, support);
- time-bounded or periodically revalidated;
- separately revocable;
- unable to approve its own data scopes or business actions;
- auditable by the customer.

Where possible, the customer performs a one-time approval and the operator receives a short-lived, scoped installation capability rather than a reusable administrator credential.

### Phase D — Install the gateway and adapters
The operator deploys the approved gateway into the customer-selected environment, registers its workload identity and configures approved adapters. Private network access is outbound-only from the customer gateway to Zoon where feasible. No broad inbound tunnel or generic database proxy is implied.

### Phase E — Request and approve connector grants
The package presents a permission request in understandable terms: system, data domain, object/field, operation, purpose, environment, service identity, network destination, risk and expiration.

The customer administrator can approve, deny or narrow each scope. Approval records the exact package digest, connector deployment identity, grant version, requested scope, approver authority, timestamp and expiry. Changes are versioned; prior approval is not silently reused for a broader request.

### Phase F — Configure Business Domain
Business Domain installs department templates and proposes user/role/agent mappings. Customer administrators and department owners review and approve customer-specific assignments, policies and approval thresholds. Templates are defaults, not customer authority.

### Phase G — Validate before activation
Run non-destructive checks:
- publisher signature and package digest;
- tenant/deployment binding;
- gateway workload identity and mutual authentication;
- approved connector grant and current revocation epoch;
- source account least privilege;
- typed operation allowlist and scope enforcement;
- department/user role checks;
- approval workflow and audit evidence;
- negative tests proving denied objects/operations remain inaccessible.

Activation occurs only after required checks pass. A green “connected” indicator must not imply that every requested scope was approved.

### Phase H — Operate
Customer users submit requests. Zoon authorizes each run; the Connector independently enforces its current grant at dispatch and source access. Results return through authorized APIs and include provenance/freshness. Customer records remain in source systems by default.

### Phase I — Update, suspend and revoke
Updates are staged and digest-pinned. Permission-expanding updates require customer reapproval. Customer administrators can pause a connector, revoke a grant, suspend a deployment or end vendor delegation. Revocation blocks new dispatch immediately after authoritative state is observed; active work follows D72 risk-aware cancellation and reconciliation rules. A gateway offline from the control plane must not treat stale grants as indefinitely valid.

## 6. Runtime request path from Customer Chat

Example: a pharmacy manager asks, “Show medicines below the reorder threshold.”

1. Customer Chat submits the request with the authenticated user session; it cannot assert its own tenant, department or role.
2. Business Domain resolves the intent and proposes the business workflow and agent.
3. Zoon derives the actor/customer/deployment context and checks membership, business permission, license/entitlement, policy version and release eligibility.
4. Execution Runtime creates a durable run/task pinned to the approved Business Domain release, workflow version, agent/tool digests and connector operation.
5. If the operation requires approval, Zoon creates an approval request bound to the exact action envelope and its digest. No dispatch occurs before the required approval.
6. Worker receives a short-lived task capability limited to this operation, customer, connector, purpose and time window.
7. Connector validates the envelope, workload identity, grant version, expiry, replay protection and typed operation; then calls the source using its least-privilege identity.
8. Connector returns bounded results and freshness/provenance metadata.
9. Agent analyzes only the authorized result. Memory may retain governed derived knowledge only under D71 purpose, scope and lifecycle controls; it does not become a shadow ERP.
10. Customer Chat presents the result and relevant evidence. Zoon records execution, security audit, business history and metering as distinct event families.

A read-only report may be automatic if policy allows. A stock adjustment, purchase order, prescription-related action or financial write requires the relevant risk policy and exact-action approval; the example does not imply those writes are automatically permitted.

## 7. Connector grant model

A grant is a customer-owned, versioned authorization record. At minimum it binds:
- customer organization and deployment;
- connector instance/workload identity;
- package ID and exact approved release digest or allowed compatible release range;
- source system and environment;
- typed operation IDs and read/write classification;
- permitted objects, fields, filters and result bounds;
- purpose and data classification;
- allowed network destination/protocol;
- service-account or secret reference identifier (not secret value);
- rate/concurrency/volume limits where applicable;
- approval requirements for sensitive operations;
- grant version, expiry, approver and revocation epoch.

Enforcement is layered: Zoon Authorization checks business/platform authority; Connector checks the customer technical grant; the source system's own privileges remain least-privilege defense in depth. If the source supports row-level security or equivalent, configure it rather than relying only on application filters.

**No arbitrary SQL from agents.** Agent tools call registered typed operations. Any exceptional query capability requires a separately reviewed, constrained design; it is not the default connector interface.

## 8. Delegated support and customer privacy

Support access is a separate capability, not a side effect of installation:
- customer explicitly enables a support session;
- purpose, operator, tenant, permitted diagnostic data and expiry are explicit;
- sensitive record contents are masked or excluded by default;
- customer can observe and terminate the session;
- access is audited and cannot silently impersonate a department manager;
- production write access is not included in diagnostics;
- emergency access requires a separate customer-controlled process and post-incident review.

Telemetry returned to Developer Company is limited to approved health, version, error class and redacted diagnostics. Customer business records, prompts, attachments and agent outputs are not automatically shared with the publisher.

## 9. Multi-customer isolation for a Developer Company

A publisher may serve many customers, but it must not become a shared security tenant.

- Each customer has distinct tenant/deployment identity, connector grants, secret references, encryption boundaries as required, audit scope and revocation state.
- A vendor operator identity is explicitly delegated into one customer at a time and receives no implicit cross-customer scope.
- No shared database login or universal gateway credential across customers.
- Support dashboards query customer-scoped metadata through authorized APIs; they do not query customer source databases directly.
- Package artifacts may be shared; installations, configuration, secrets, records, grants and execution evidence are customer-scoped.
- Cross-customer analytics use only explicitly permitted, minimized and appropriately aggregated data.
- Tests must attempt tenant substitution, replay, stale grant use, operator privilege escalation and support-session leakage.

## 10. Failure, offline and revocation semantics

| Condition | Required behavior |
|---|---|
| Customer has not approved a requested scope | Keep that operation disabled; do not silently fall back to broader access |
| Business Domain policy allows action but connector grant denies it | Deny source access and report a policy/connector mismatch |
| Connector grant is expired or revoked | Deny new calls; active work is cancelled or reconciled by risk class |
| Zoon authorization unavailable | Fail closed for consequential work |
| Customer gateway disconnected | Mark source unavailable; queue only safe, bounded work; do not claim live data |
| Source system unavailable | Return unavailable/partial/unknown honestly; do not fabricate “no records” |
| Developer Company delegation expires | Disable delegated operator actions; customer runtime may continue within its own valid grants |
| Package update requests broader access | Require new customer approval before enabling the new scope |
| Customer terminates vendor relationship | Revoke vendor delegation and support sessions; customer may retain an authorized installation or uninstall it |
| Customer revokes gateway identity | Reject new task envelopes and reconcile in-flight external outcomes |

Offline operation is not a bypass. A disconnected gateway may only use an explicitly designed bounded lease with signed scope, expiry and monotonic revocation semantics; no indefinite cached authority.

## 11. Data ownership and persistence

Zoon's independent PostgreSQL (after B0/B1/B2) stores platform-owned records: publisher/package metadata, customer tenant and deployment references, delegation grants, connector registrations and grant metadata, policy/version references, installation state, execution records, approvals, audit and metering metadata.

Customer ERP/HIS/Oracle/SAP/CRM/HR records remain in customer source systems by default. Connector credentials stay in a customer-approved secret boundary; Zoon stores references and metadata, not reusable plaintext secrets. The gateway may transiently process the minimum data required for a task. Any persistent copy, synchronization, cache or memory projection requires a defined purpose, scope, retention and deletion lineage under D70/D71.

No per-customer Zoon database is implied in the initial architecture. Strong tenant isolation is required in the shared independent Zoon platform store; a dedicated customer deployment/database is a separate product/security decision.

## 12. Versioning, package changes and compatibility

- Package, Business Domain, agent, workflow, connector adapter and gateway versions are explicit.
- Every installed deployment pins an immutable package digest.
- Every WorkflowRun pins the exact business workflow, agent/tool release and policy/grant versions used at admission.
- A patch that does not affect permissions may follow an approved update policy; any scope expansion, new data category, new write operation, destination or credential requirement requires customer review.
- Rollback cannot restore a revoked grant, expired credential or insecure package version.
- Revoked publisher keys/releases and minimum supported versions are checked before activation and dispatch.
- Installation/update is atomic from the customer's perspective, with health validation and a safe rollback path that preserves audit and revocation state.

## 13. Required user interfaces

### Developer Platform / Developer Desktop
- package builder and signed release publisher;
- integration manifest and typed connector operation catalogue;
- permission request preview and scope-diff;
- customer installation status and compatibility;
- delegated operator task inbox with expiry and customer scope;
- redacted diagnostics and support-session controls;
- update/revocation notices.

### Customer Admin / Business Domain administration
- organization/department structure and user assignments;
- package and publisher identity, installed version and digest;
- integration request review with allow/deny/narrow controls;
- connector grant scope, source identity, expiry and revocation;
- business policies and approval routing;
- delegated vendor operators and support sessions;
- audit history, data provenance and connector health.

### Department Manager / Customer Chat
- task request and conversation;
- selected digital employee/department context (display only; server verifies);
- pending approval inbox for authorized approvers;
- execution status, result, freshness and evidence;
- clear denied/partial/unavailable states and escalation path.

These are logical product surfaces; this document does not assert that all screens already exist.

## 14. Threat cases and mandatory tests

1. Developer Company attempts to approve its own connector grant — must fail.
2. Installer changes customer or deployment ID — server-derived binding must prevail.
3. Agent requests a table/field not in grant — Connector denies it.
4. Business role is broad but technical grant is narrow — narrow technical grant wins.
5. Connector grant is revoked while a task is queued — dispatch rechecks and denies.
6. Old task envelope is replayed — nonce/expiry/idempotency checks reject replay.
7. Gateway uses another customer's identity — tenant/deployment binding rejects it.
8. Vendor support session reads customer records without consent — deny and audit.
9. Package update adds a write operation — customer reapproval required.
10. Customer Chat fabricates department/approver claims — server authorization rejects them.
11. Gateway loses connectivity and has stale grants — bounded lease rules apply; no indefinite access.
12. Source system returns partial/stale data — result preserves freshness and partial status.
13. Agent attempts arbitrary SQL, shell or SSRF — typed operation and network allowlists block it.
14. Customer revokes vendor delegation but keeps product — operator access ends while separately authorized customer runtime may continue.
15. One customer attempts to enumerate another customer's installation — tenant isolation denies it.

## 15. Implementation sequence and gates

| Phase | Work | Exit evidence |
|---|---|---|
| D74-R0 | Architecture contract and authority model | This document reviewed; decision recorded |
| D74-R1 | Package schema and signed release integration | Immutable manifest, signature and scope-diff tests |
| D74-R2 | Delegated installer and customer approval | Customer-scoped, time-bounded capabilities; negative authorization tests |
| D74-R3 | Connector grant enforcement | One read-only typed operation through a real customer-authorized gateway |
| D74-R4 | Business Domain policy and department mapping | Server-side policy evaluation and customer approval audit |
| D74-R5 | Customer Chat vertical slice | User request → authorized run → connector read → evidence-backed result |
| D74-R6 | Update, support, suspension and revocation | Permission-change, support-consent and active-run reconciliation tests |
| D74-R7 | Multi-customer security acceptance | Cross-tenant adversarial suite and operational evidence |

B0 closure remains a prerequisite for independent database creation. B1 requires explicit user approval after B0 closure. “Continue” does not authorize creating a project, applying SQL, changing Remony, rotating credentials, merging or deploying.

## 16. Task register

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| CIP-01 | P0 | DOCUMENTED | Developer Company role and explicit delegated-operator boundary |
| CIP-02 | P0 | DOCUMENTED | Customer remains authority for data access, business approvals and revocation |
| CIP-03 | P0 | DOCUMENTED | Platform, business and technical connector permission families separated |
| CIP-04 | P0 | DOCUMENTED | Customer Integration Package contents and immutable digest contract |
| CIP-05 | P0 | DOCUMENTED | End-to-end install, grant, configure, validate, operate and revoke lifecycle |
| CIP-06 | P0 | DOCUMENTED | Customer Chat → Business Domain → Zoon Runtime → Connector → source flow |
| CIP-07 | P0 | DOCUMENTED | Versioned customer-owned connector grant and layered enforcement |
| CIP-08 | P1 | DOCUMENTED | Delegated support consent, expiry, observability and redacted telemetry |
| CIP-09 | P0 | DOCUMENTED | Multi-customer publisher/operator isolation requirements |
| CIP-10 | P0 | DOCUMENTED | Offline, failure, suspension and revocation semantics |
| CIP-11 | P0 | DOCUMENTED | Data ownership and persistence boundary aligned to D70/D71 |
| CIP-12 | P1 | DOCUMENTED | Package/version compatibility and permission-change review |
| CIP-13 | P1 | DOCUMENTED | Required Developer, Customer Admin and Department Manager surfaces |
| CIP-14 | P0 | OPEN | Implement and adversarially test delegated installation and customer grant approval |
| CIP-15 | P0 | OPEN | Implement one read-only typed connector vertical slice with real customer-authorized source |
| CIP-16 | P0 | OPEN | Implement server-side Business Domain policy evaluation and Customer Chat execution path |
| CIP-17 | P1 | OPEN | Implement support-session consent, redacted diagnostics and vendor access audit |
| CIP-18 | P0 | OPEN | Implement permission-aware package update, suspension and revocation reconciliation |
| CIP-19 | P0 | OPEN | Execute multi-customer isolation and privilege-escalation acceptance suite |

DOCUMENTED means the target architecture is written, not implemented. CIP-14..19 remain OPEN pending code, independent persistence, real gateway/source integration and security tests.

## 17. Explicit non-actions and current gates

This D74 work is architecture documentation only. No application code, package schema, connector grant, installer, UI, database, SQL, migration, RLS, grants, credentials, provider settings, network, tests, build, merge or deployment was changed or executed. No customer system was connected. No customer authorization was obtained or simulated as real.

**B0 remains OPEN. B1 remains BLOCKED.** No independent Zoon database/project is created or authorized by this document.

## 18. Final decision

Adopt the delegated integration model: Developer Company is the authorized technical integrator and publisher; customer is the owner and approver of customer access and organization-specific policy; Business Domain organizes departments, digital employees and business workflows; Zoon provides independent identity, authorization, durable execution and audit; Connector/Gateway enforces the narrow customer-side technical grant; customer managers initiate work and authorized approvers approve consequential actions.

The next technical design after D74 should detail **Agent Runtime Internals and Isolation** (agent loading, artifact pinning, tool invocation, process boundaries, resource budgets, cancellation, checkpoint/resume and LangGraph placement), while retaining D74 as its customer-facing trust and integration contract.


## 19. Digital workforce provisioning and capability-gap lifecycle — D74 refinement

The customer operating model is a governed digital-workforce lifecycle, not merely installation of a connector. The Developer Company publishes the initial capability catalogue and starter Business Domain configuration. The organization owner approves the solution, commercial commitment and foundational delegation. A customer-appointed Business Domain administrator manages the organization structure and digital workforce. This administrator may be HR, an operations administrator or another explicitly delegated role; HR is not automatically the authority for departmental business policy. Department managers define their own department's operating model within delegated limits.

### 19.1 Responsibility model

- **Developer Company / capability provider:** authors, tests, versions and distributes baseline capabilities, agents, skills, tools, workflow templates and connector adapters; declares requirements, compatibility, risk, price and support terms. It cannot assign itself customer authority or approve customer grants.
- **Organization owner / authorized executive:** approves the purchased solution, initial catalogue and commercial commitments, and delegates named administrative/financial/security authorities.
- **Business Domain administrator / digital workforce administrator:** creates departments, appoints department managers, assigns available digital employees and capabilities, maintains organization-wide workforce configuration and routes requests. Authority is explicitly delegated and auditable. HR may hold this role when the organization chooses.
- **Department manager:** defines departmental resources, goals, operating procedures, proposed policies, task limits, human/agent collaboration and required capabilities. The manager may configure only within delegated business authority and cannot expand technical source-system grants.
- **Zoon Orchestration and Authorization:** detect capability gaps, validate actor/department scope, check policy and entitlements, create request records and route approvals. They must not invent or silently execute an unavailable capability.
- **Customer Connector / Runtime Gateway:** enforces approved technical operations against customer systems. It does not create capabilities, set their price, approve commercial requests or negotiate with the publisher.

### 19.2 Capability catalogue versus deployed digital employee

Keep these separate concepts:
1. **Capability definition:** reusable versioned function/skill/workflow contract published by a provider.
2. **Agent/digital employee definition:** a composed role/persona with a bounded set of capabilities and policies.
3. **Customer deployment/assignment:** the customer's instance of that digital employee assigned to a department and manager.
4. **Business configuration:** department resources, procedures, targets, approval thresholds and human collaboration rules.
5. **Connector grant:** separate customer-approved technical permission to invoke specific source operations.

A provider's baseline catalogue is not automatically enabled for every department. Assignment does not grant database access. A manager's business policy does not override connector grants, source privileges, platform entitlements or organization-wide controls.

### 19.3 Capability-gap request lifecycle

When Customer Chat cannot fulfil a request, Orchestration must first distinguish among: (a) capability exists but is not assigned; (b) capability exists but the user lacks authority; (c) a connector/source is unavailable or not approved; (d) required information is missing; (e) genuinely new capability is needed. It must not label every failure as a development gap.

For a genuine gap:
1. Explain the limitation and offer to create a **Capability Request**; obtain the requesting user's affirmative consent before submitting it.
2. Capture customer, department, requester, business outcome, examples, acceptance criteria, data classes, expected frequency/volume, urgency, risk, expected human approvals and known connector dependencies. Treat chat content as untrusted input until reviewed.
3. Route to the Department Manager for business need, scope and priority review; then to the Business Domain administrator for reuse check, organization fit, duplication and policy review. Organization-specific delegation may combine these roles, but the decisions remain separately recorded.
4. If approved for external development, submit a sanitized technical brief to the Developer Company. Do not expose customer records, credentials or sensitive prompts unless separately authorized and necessary.
5. Provider returns feasibility, design, delivery estimate, price/licensing impact, required capabilities, data/connector scopes, risk classification, test plan and support terms.
6. Obtain distinct approvals: department owner for business acceptance; organization owner or delegated budget authority for commercial cost; customer security/system owner for connector/data/network scopes; Business Domain administrator for workforce assignment and policy fit. A single person may satisfy multiple roles only where explicit delegation permits it.
7. Provider builds and tests in a non-production context, publishes a signed immutable release, and supplies release notes, dependency digests, security evidence and requested-scope diff.
8. Customer validates the capability against acceptance criteria, approves installation/activation, assigns it to the department and configures local policies. Connector grants are activated separately and only for the approved typed operations.
9. Orchestration may then offer the newly available capability. Every subsequent task still undergoes current authorization, policy, entitlement, approval and connector-grant checks.

A requester's consent to submit a development request is **not** approval to spend money, share customer data, grant system access, install code or execute the requested business action.

### 19.4 Commercial and technical boundary around Connector

The Connector is not the broker between the customer and the software company for capability creation or pricing. Those functions belong to a Zoon-governed **Capability Request / Provider Collaboration workflow** in the Control Plane, with customer-visible status, estimates, approvals, contract references and audit trail. Connector participates only when the approved capability needs technical access to customer systems: it presents/receives a versioned grant and enforces the permitted operations locally.

The Control Plane may coordinate the provider response and customer approvals; it must not disclose source credentials or give the provider unrestricted access to the gateway. Price approval, package publication, customer installation approval and connector-grant approval are distinct records.

### 19.5 State model and audit

Capability Request states should include: DRAFT, SUBMITTED, DEPARTMENT_REVIEW, BUSINESS_DOMAIN_REVIEW, PROVIDER_REVIEW, QUOTED, COMMERCIAL_APPROVAL, SECURITY_SCOPE_REVIEW, APPROVED_FOR_BUILD, IN_DEVELOPMENT, PROVIDER_VALIDATION, CUSTOMER_ACCEPTANCE, READY_TO_INSTALL, INSTALLATION_APPROVAL, ACTIVE, REJECTED, CANCELLED, EXPIRED and CLOSED. Not every request traverses every state; transitions are policy-controlled and auditable. A declined quote or denied connector scope must not be bypassed by changing the request state manually.

Record requester consent, each reviewer identity and authority, decision, comments, timestamps, request version, quote version, package digest, scope diff, customer approvals, connector grant version, activation and revocation events. Keep commercial records, business approvals, security audit and execution traces as distinct evidence classes.

### 19.6 Required product surfaces

- Provider Developer Platform: baseline catalogue, capability/agent builder, package signing, compatibility, quote/estimate response, development status and release evidence.
- Organization Business Domain Admin: organization tree, departments, manager appointments, digital workforce assignments, capability catalogue, request inbox and organization policies.
- Department Manager workspace: departmental resources, procedures, proposed policies, budgets/limits, assigned digital employees, capability requests and acceptance testing.
- Customer Chat: task conversation, transparent capability-gap explanation, consent to submit a request, request tracking and later capability availability.
- Zoon Control Plane: provider collaboration, quote and commercial approval workflow, customer delegation, grant approval records and immutable audit.
- Connector administration: technical adapter health, requested/approved grant diff, source identity, allowed typed operations, expiry and revocation. No pricing or capability-authoring authority.

### 19.7 D74 refinement task IDs

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| DWF-01 | P0 | DOCUMENTED | Provider baseline catalogue separated from customer assignments and enabled capabilities |
| DWF-02 | P0 | DOCUMENTED | Organization owner, Business Domain administrator, HR delegation and department manager responsibilities separated |
| DWF-03 | P0 | DOCUMENTED | Department manager owns local workflow/resource/policy proposals within delegated limits |
| DWF-04 | P0 | DOCUMENTED | Capability-gap classification distinguishes missing capability from assignment, authorization, connector, source and input failures |
| DWF-05 | P0 | DOCUMENTED | User consent to submit request separated from spend, data disclosure, installation and execution approvals |
| DWF-06 | P0 | DOCUMENTED | Capability Request workflow, provider quote, separate commercial/business/security approvals and release acceptance |
| DWF-07 | P0 | DOCUMENTED | Connector strictly technical enforcement point; not capability factory, price authority or commercial broker |
| DWF-08 | P1 | DOCUMENTED | Digital employee lifecycle, department assignment and capability composition separated |
| DWF-09 | P0 | OPEN | Implement request state machine, server-side authorization and immutable approval/audit history |
| DWF-10 | P0 | OPEN | Implement provider collaboration, quote and commercial approval workflow |
| DWF-11 | P0 | OPEN | Implement capability catalogue, assignment and department-scoped policy enforcement |
| DWF-12 | P0 | OPEN | Implement connector grant diff and activation linked to approved capability release |
| DWF-13 | P0 | OPEN | Test that requester consent cannot authorize cost, data disclosure, install, grants or execution |

DWF-01..08 are documented decisions only; DWF-09..13 remain OPEN. No code, database, integration, commercial workflow, connector grant or UI was implemented by this refinement.
