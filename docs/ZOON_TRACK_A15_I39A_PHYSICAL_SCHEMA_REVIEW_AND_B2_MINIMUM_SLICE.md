# ZOON Track A15-I39A — Physical Schema Review and B2 Minimum Slice

**Status:** DOCUMENTED — targeted design review; B0-04 remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Review date:** 2026-12-06  
**Inputs:** I22, I39, I40, I44, I45, I69, D76  
**Execution class:** Design review only. No SQL, migration, database, credential, or runtime change.

## 1. Decision

I39 is a coherent security-first physical design, but its complete proposed table inventory must not be treated as one indivisible first migration. Split B2 into independently reviewable migration packages and create only the entities required by the first accepted vertical slice.

The first vertical slice remains:

1. independent Zoon Auth subject verification;
2. canonical organization membership;
3. optional project membership;
4. exact scoped permission;
5. server-issued, short-lived ExecutionContext;
6. organization/project listing and one safe project metadata update;
7. authorization and mutation audit evidence.

**No database is to be created before B0 closes and the user explicitly approves B1.** This review does not authorize SQL generation or application.

## 2. Review findings against I39 and I40

| Finding | Assessment | Required disposition |
|---|---|---|
| Separate Zoon Auth/Postgres/Storage; no Remony identity or credential reuse | Correct and mandatory | Preserve as a hard boundary |
| No direct `anon` / `authenticated` table privileges for protected identity tables; RLS enabled as defense in depth | Correct for server-mediated v1 | Verify actual Supabase default grants, exposed schemas and service-role behavior on the new project before accepting B2 |
| Composite FKs for project + organization + organization membership + user | Strong design | Preserve; test invalid cross-org and cross-user inserts against real Postgres |
| Separate role-assignment tables per scope | Correct; enforceable FKs avoid unsafe polymorphic scope IDs | Preserve |
| Separate entitlement assignments by organization and tenant | Correct | Defer tenant entitlement tables until licensing/customer tenant phase unless first-slice capability demonstrably needs them |
| Tenant is distinct from developer project | Correct | Keep this semantic distinction; do not force customer tenants into the first Developer organization/project slice |
| Platform operator authority is separate from organization admin | Mandatory | Keep bootstrap out-of-band; no self-service or first-login elevation |
| Membership and assignment versions invalidate stale contexts | Correct | Require atomic version increments and immediate revalidation before sensitive side effects |
| Authorization decisions are append-only evidence | Necessary but incomplete for business mutation auditing | Define the separate general security/business audit + transactional outbox contract before the first mutation endpoint |
| I39 project row definition vs I45 mutation contract | Schema mismatch | Add `description` (nullable if desired) and `metadata_version bigint NOT NULL DEFAULT 1` to `zoon_projects`, or revise I45; do not let implementation invent the column |
| Authorization decision scope references | Ambiguous | Specify whether scope IDs are immutable snapshots (no FK to deletable business rows) or enforced composite FKs; preserve evidence after resource deletion without permitting forged scope values |
| I39 operator/audit tables vs general audit requirement in I45 | Incomplete boundary | Keep operator audit separate; define general append-only audit/outbox for project mutations and future domain events |
| `zoon_tenant_memberships` | Does not imply developer-org membership | Correct: customer tenant users may be external to the software publisher's organization; authorize by tenant membership, not publisher org membership |
| Human-only Auth FK model | Adequate for first human identity slice | Defer service principals/workload identities to runtime phase; do not encode machine actors as nullable human user IDs |

## 3. Recommended migration scope

### B2.1 — First identity and Developer Platform slice

Create only after B1 and explicit schema approval:

- `zoon_user_profiles` — non-authoritative profile fields; FK to this project's `auth.users`.
- `zoon_organizations`.
- `zoon_organization_memberships`.
- `zoon_projects` — include `description` and `metadata_version` to match I45.
- `zoon_project_memberships`.
- `zoon_roles`, `zoon_permissions`, `zoon_role_permissions`.
- `zoon_organization_membership_roles` and `zoon_project_membership_roles`.
- The minimum platform operator assignment/grant and bootstrap evidence needed to administer the new installation safely; elevation/dual-control records before enabling sensitive operator mutations.
- General authorization decision and mutation audit/outbox primitives required by the first write path.
- RLS enablement, explicit privilege revocation/grants, indexes, FK constraints and negative tests.

Keep role and permission catalogues server-managed with exact stable keys. Do not add wildcard permission keys or client-editable role claims.

### B2.2 — Customer tenant boundary

Add when Business Domain onboarding is ready:

- `zoon_tenants`.
- `zoon_tenant_memberships`.
- `zoon_tenant_membership_roles`.
- Tenant-scoped authorization evidence and tenant lifecycle constraints.

A tenant belongs to an owning publisher organization, but tenant users need not be members of that publisher organization. If a tenant is provisioned by a developer project, retain the composite FK proving that project and tenant owner belong to the same organization.

### B2.3 — Licensing and platform governance expansion

Add when P4 licensing and governance flows are ready:

- `zoon_entitlements`.
- `zoon_organization_entitlement_assignments`.
- `zoon_tenant_entitlement_assignments`.
- Full operator elevation, dual-control approvals, and immutable operator audit controls where not already required by B2.1.

Entitlement is not membership and is not a role. A licensed feature does not independently authorize a user.

### Deferred domain schemas — do not include in identity migrations

Do not bulk-create or migrate the following as part of B2.1:

- agent catalogue, bindings, skills, tools, workflows and immutable artifact releases;
- Business Domain departments, digital employees, business policies, processes and approvals;
- customer connector configurations, grants, secret references and gateway state;
- sessions, run/task/attempt/lease/outbox worker state;
- personal memory, tenant knowledge, vector projections and provenance;
- billing, metering, model routing and desktop device state.

Each domain needs its own ownership model, lifecycle, retention, audit, RLS/grants, repository contract and acceptance tests. I40's source references are dependency evidence, not proof that matching tables exist or should be migrated now.

## 4. Required schema corrections and design decisions before B2 approval

1. **Project metadata parity:** reconcile I39 and I45 on `description`, `metadata_version`, update timestamps and optimistic concurrency.
2. **Audit taxonomy:** define distinct authorization-decision evidence, business/security audit events, operator audit events, and transactional outbox. Do not overload one table for all four.
3. **Audit immutability:** specify insert-only grants, denied UPDATE/DELETE, retention/partitioning, and a narrowly controlled migration/retention path. Service-role bypass of RLS must not be mistaken for an immutable audit guarantee.
4. **Authorization decision scope:** define snapshot-vs-FK semantics and how evidence survives membership/resource deletion.
5. **Bootstrap procedure:** document how the first platform operator is provisioned out-of-band, reviewed, recoverable and auditable; no public endpoint may create the first operator.
6. **Slug normalization:** define one canonical normalization function and test case/Unicode/confusable behavior; database uniqueness must apply to the stored normalized key.
7. **Membership lifecycle:** specify invited → active → suspended/revoked transitions, actor authorization, version increments, expiry semantics and restoration rules.
8. **Permission seeding:** version and checksum the initial stable permission catalogue; seed only the minimum permissions needed by the first vertical slice.
9. **Supabase grants:** inspect actual role defaults and PostgREST exposed schemas on the independent project; do not infer that enabling RLS alone blocks access.
10. **Target safety:** migration preflight must verify the exact approved Zoon project reference; never rely on the current CLI link or an environment default.

## 5. Repository evidence and limits

The inspected branch tree contains `supabase/migrations/knowledge_vault_v2_1_migration.sql` and its rollback file, but no canonical identity migration package under `supabase/migrations`. This is a source-tree observation only; it says nothing about remote database contents.

I40 also records legacy persistence consumers such as `zoon_states`, `zoon_sessions`, `zoon_agents`, `zoon_agent_bindings`, memory/RPC objects and connector names. They must be individually reconciled. Their presence in source or old SQL does not prove that those objects exist in the future independent Zoon project.

## 6. Acceptance criteria for closing B0-04 design review

- [ ] I39/I45 schema parity resolved, especially project metadata/version fields.
- [ ] Audit and outbox taxonomy approved.
- [ ] Authorization decision FK/snapshot retention semantics approved.
- [ ] B2.1/B2.2/B2.3 table scope approved; deferred domains excluded from identity migrations.
- [ ] Composite FK, uniqueness, lifecycle and index plan reviewed.
- [ ] Supabase role/grant/RLS and service-role bypass assumptions reviewed.
- [ ] Operator bootstrap and recovery procedure reviewed.
- [ ] Negative cross-org/project/tenant test matrix mapped to constraints, grants, policies and repository checks.
- [ ] Migration target preflight and rollback/recovery plan reviewed.

B0-04 remains OPEN until the formal review decisions are recorded. Actual SQL grants/RLS tests against a real independent Zoon project remain B2 acceptance evidence, not something this document can complete.

## 7. Explicit non-actions

- No SQL or executable migration was created.
- No Supabase project or database was created, linked, queried or modified.
- No Remony or Neon connection was made.
- No credentials, environment files, Auth users, Storage buckets or production resources were changed.
- No runtime code, API route, repository or UI was changed.
- No tests, typecheck, lint, build or CI workflow was run.
- No branch merge or deployment occurred.

## 8. Next action

Keep B0 as the sole execution front. At the next design checkpoint, reconcile I39A's schema corrections with I69 and the task register. When the user is at the computer, execute the local B0 evidence gates and owner credential actions; request B1 approval only after B0 is genuinely closed.


## 9. Authority boundary scenario — software publisher to customer Business Domain

This section resolves the identity semantics for the first customer deployment. It is a design contract only; it does not add runtime or database objects.

### 9.1 Actors and authority ownership

| Actor | Canonical authority scope | May do | Does not automatically gain |
|---|---|---|---|
| Zoon platform operator | Platform scope, separately elevated | Operate platform controls under explicit operator grant, purpose, expiry and audit | Customer business authority or unrestricted ERP data access |
| Software publisher owner/admin | Publisher organization; publisher projects | Manage publisher users/projects, build and publish releases, administer its commercial relationship within granted scope | Membership in customer tenant; customer HR/finance/clinical authority; ability to approve customer-side business actions |
| Publisher developer | Assigned publisher project | Build/test artifacts and request publication according to project permissions | Publisher billing/admin or customer production access |
| Customer organization owner | Customer tenant ownership/admin scope | Accept the solution, appoint customer administrators, approve commercial/customer onboarding actions | Publisher project administration or platform operator authority |
| Customer Business Domain admin | Exact customer tenant | Manage departments, digital workforce, local roles, policies and assignments within delegated tenant scope | Publisher organization administration or unrestricted connector secret access |
| Department manager | Delegated department/resource scope | Approve local workflow/process/resource operations within delegation | Tenant-wide administration, publisher authority, or unrelated department access |
| Customer employee | Assigned user/department/capability scope | Use approved digital employee/workflow capabilities | Configure connector grants, assign platform roles, or alter tenant-wide policies |
| Customer connector workload | Exact workload identity + connector grant + audience | Execute only named technical operations against approved customer endpoints | Human identity, organization admin, capability approval, or permission to invent new business capabilities |

### 9.2 Critical distinction: provisioning link is not membership

A software publisher may provision a customer tenant through one of its projects. The relationship between `zoon_tenants.owning_organization_id` and optional `provisioning_project_id` records who commercially/technically provisioned the tenant. It does **not** create a publisher user membership in the customer tenant, nor a customer user membership in the publisher organization.

The tenant owner appoints customer administrators. Customer-side membership is independently established and verified. A publisher user may receive a narrowly scoped support/deployment grant only through a separately approved, expiring, purpose-bound delegation. No implicit access is created by project ownership, license issuance, connector installation, or possession of a connection identifier.

### 9.3 Lifecycle and authorization sequence

1. Publisher user authenticates against independent Zoon Auth and is resolved to active publisher organization/project membership.
2. Publisher project submits a release/provisioning request. The request identifies the intended customer organization/tenant as an untrusted target selector; server verifies the publisher's permission and the target onboarding workflow.
3. Customer owner (or explicitly delegated customer approver) accepts the solution and the applicable commercial/security terms. This is distinct from technical connector authorization.
4. Zoon creates/activates the tenant through an idempotent server-side lifecycle command and records owner, provisioning publisher/project, release digest, terms/policy versions and audit/outbox evidence.
5. Customer owner appoints a Business Domain administrator. That person receives a customer-tenant membership and tenant-scoped role assignment; they do not become a publisher organization member.
6. Business Domain admin configures departments, digital employees and business assignments. Department managers receive only explicitly delegated scope.
7. Connector setup is a separate technical workflow. Customer-authorized technical approver grants a connector workload identity named endpoints, operations, resources, validity and revocation conditions. Credentials remain in the approved secret custody boundary and are never exposed to the browser or ordinary tenant members.
8. A user request enters Chat/Orchestration as intent only. Runtime resolves the user's customer membership, assigned capability, business policy, connector grant and required approval independently before any side effect.
9. Revoking a tenant membership, capability assignment, connector grant, or publisher support delegation invalidates only the relevant authority; it must not silently mutate the other state machines.

### 9.4 Required independent records and FK semantics

- Publisher organization/project membership remains separate from customer tenant membership.
- Tenant owner is an organization FK. Provisioning project, if present, uses a composite FK to the same owning organization.
- Customer user membership references the tenant and the independent Zoon Auth user; it does not require a publisher organization membership.
- Publisher support access, if offered, must be a separate delegation/grant record with issuer, approver, purpose, exact tenant/resource scope, allowed operations, expiry, revocation, version and audit evidence. Do not model it as a normal customer membership.
- Connector workload identity and connector grant are separate from human membership and Business Domain capability assignment.
- A capability assignment is a business authorization record; a connector grant is technical access. Neither substitutes for the other.
- Customer acceptance of a release, commercial subscription/entitlement, tenant membership, and connector authorization are four separate decisions and records.

### 9.5 Negative authorization cases required in acceptance tests

| Attempt | Expected result | Reason |
|---|---|---|
| Publisher developer reads customer tenant merely because their project provisioned it | DENY | Provisioning link is not tenant membership or support delegation |
| Publisher organization admin edits customer department policy | DENY absent explicit customer delegation | Publisher admin scope ends at publisher organization |
| Customer Business Domain admin edits publisher artifact source | DENY | Customer tenant role does not grant publisher project authority |
| Customer employee invokes an unassigned digital employee capability | DENY | Login and tenant membership do not equal capability assignment |
| Connector workload attempts an operation outside its connector grant | DENY | Technical grant is exact-operation and resource scoped |
| Connector grant exists but no business capability/approval exists | DENY | Technical connectivity is not business authorization |
| Business capability exists but connector grant is revoked/expired | DENY | Business authorization cannot bypass technical access |
| Department manager acts in another department | DENY | Delegated scope is bounded |
| Publisher support delegation expires but publisher project membership remains active | DENY customer support action | Independent authority lifecycles |
| Customer user ID or tenant ID is supplied in request body/header | Ignore as authority; resolve canonical records | Caller-controlled selectors are not proof |

## 10. Final design disposition

The first B2.1 schema must not include customer tenant tables simply because the first publisher organization/project slice needs to be implemented. However, the FK and identity contracts must not block B2.2: a tenant belongs to a publisher organization, but customer users are independently admitted to the tenant. Any publisher support access is an explicit delegated grant, not a hidden membership.

This scenario is now documented as part of I39A. It resolves the conceptual ownership boundary, but does not close B0-04: the remaining schema parity, audit semantics, bootstrap, grant/RLS and formal review gates in Sections 4 and 6 remain open.


## 11. Reconciliation with I65 — tenant lifecycle is not a single activation flag

I65 is the governing lifecycle audit for tenant onboarding, suspension, reinstatement and offboarding. This section binds its lifecycle findings to the I39 physical identity boundary. It does not replace I65 or authorize implementation.

### 11.1 Canonical tenant lifecycle (adopt I65 vocabulary)

Use the I65 state model, not a simplified `PENDING → ACTIVE → SUSPENDED → CLOSED` enum:

- Main path: `REQUESTED → VERIFICATION_PENDING → PROVISIONING → ACTIVE`.
- Restricted path: `ACTIVE → RESTRICTED → ACTIVE`.
- Suspension path: `ACTIVE → SUSPENSION_PENDING → SUSPENDED → REINSTATEMENT_REVIEW → ACTIVE`.
- Closure path: `ACTIVE|SUSPENDED → CLOSURE_REQUESTED → OFFBOARDING → CLOSURE_VERIFICATION → CLOSED`.
- Exceptional states: `PROVISIONING_FAILED`, `OFFBOARDING_PARTIAL`, `LEGAL_HOLD_REVIEW`.

Every transition is a Mother Core server command, never a client status PATCH. It requires an authorized actor from a server-issued context, allowed source state, expected lifecycle version/CAS, reason code, idempotency key, correlation ID, and atomic state + lifecycle-audit + outbox persistence. Notifications and downstream fan-out are retriable consequences, not the source of truth. A partial offboarding must never be reported as CLOSED.

Tenant suspension stops new disallowed actions and task admissions, then reconciles in-flight external side effects according to risk. It does not claim that an external ERP action was rolled back, delete customer data, or revive revoked credentials on reinstatement. Reinstatement performs fresh policy evaluation and explicit re-admission.

### 11.2 Four independent customer activation decisions

These records are related by tenant and exact release/resource references, but none is a substitute for another.

| Decision record | Suggested decision lifecycle | Authority | What it enables | What it must not enable |
|---|---|---|---|---|
| Customer solution acceptance | `PENDING → ACCEPTED` or `REJECTED/WITHDRAWN/SUPERSEDED` | Customer owner or explicitly delegated customer approver | Acceptance of one exact publisher + product + immutable release digest + terms/policy versions | Subscription, user membership, connector access, or business capability assignment |
| Commercial subscription / entitlement | Commercial lifecycle follows I65: `TRIAL → ACTIVE → GRACE → PAST_DUE|SUSPENDED → CANCELLED|EXPIRED`; entitlement lifecycle: `GRANTED → NARROWED|EXPIRED|REVOKED` | Mother Core commercial authority, based on verified contract/subscription and policy | Product/feature/usage envelope for exact organization or tenant and product/version | Customer acceptance, membership, connector credentials, or a user's permission to perform a business action |
| Customer membership | I65: `INVITED → INVITATION_ACCEPTED → ACTIVE → SUSPENDED|REMOVED` | Tenant owner / authorized tenant administrator; invitation acceptance by bound invitee | User's tenant identity and eligible tenant-scoped role evaluation | Publisher organization/project membership, product entitlement, or connector technical access |
| Connector technical grant | Proposed grant lifecycle: `REQUESTED → APPROVAL_PENDING → ACTIVE → SUSPENDED|EXPIRED|REVOKED` | Customer-authorized technical approver under tenant policy; server validates workload and connector scope | Exact workload identity, audience, endpoint/resource and operation access for bounded validity | Human membership, Business Domain capability, approval to perform a business action, or tenant activation |

The solution-acceptance record must pin the exact release digest and accepted terms/policy versions; a later release is a new acceptance decision or an explicitly governed upgrade decision. I61 remains authoritative for artifact publication, release, installation and revocation state. The acceptance record does not mutate the publisher's release state.

Entitlement is derived and evaluated by Mother Core; it is not a role and is not a client-held boolean. Billing-provider events, if later added, are untrusted until verified, replay-protected and reconciled idempotently as specified in I65.

Membership is independently created after the customer tenant owner appoints a person. Removing/suspending a member revokes that tenant's sessions/grants only; it does not delete the global Auth user or other tenant memberships. The last-owner case requires protected ownership transfer or closure handling.

A connector grant is issued to a distinct workload identity, not to a human user. It must constrain audience, connector, endpoint/resource, allowed operations, expiry, revocation version and secret reference/custody. Browser clients and ordinary tenant users never receive connector secrets.

### 11.3 Runtime admission is the conjunction, not a shortcut

For a customer-initiated operation, the runtime independently evaluates at least:

1. tenant lifecycle permits the requested operation;
2. exact solution/release is accepted and remains installable/valid under I61;
3. commercial entitlement covers the product, capability and usage;
4. human actor has active membership and exact scoped role/permission;
5. Business Domain capability is assigned and business policy permits the action;
6. any required business approval is present and bound to the exact action envelope;
7. connector workload has an active, unexpired grant for the exact audience/resource/operation;
8. workload/task and execution admission controls permit dispatch.

All required predicates must pass. A connector grant cannot compensate for missing membership/capability/approval; an entitlement cannot compensate for missing customer acceptance; a tenant's ACTIVE status cannot compensate for an expired entitlement; and customer acceptance cannot create connector access.

### 11.4 Atomicity, idempotency and evidence contract

- Each lifecycle command has a server-generated or server-validated idempotency key scoped to command type + tenant + actor authority; repeated requests return the same durable outcome and do not duplicate tenants, grants, invitations or outbox events.
- Use expected-version compare-and-swap for every state transition. Concurrent accept/revoke, invite/remove, grant/revoke and suspend/reinstate races must resolve deterministically; stale commands return a conflict and cannot overwrite a newer decision.
- Persist the state transition, immutable lifecycle event and outbox message in one database transaction. Delivery workers use deduplication keys and per-target acknowledgements.
- Evidence records capture actor/workload, tenant, target record, action, reason, before/after state, prior/new version, policy version, release digest where relevant, idempotency key and correlation ID. Keep authorization-decision evidence, business/security audit, operator audit and outbox as distinct event families per Section 4.
- Preserve evidence after membership/resource deletion. Do not use a cascading FK that erases historical evidence; choose immutable identity/resource snapshots or restrictive references with a documented retention/tombstone strategy.
- Do not store connector secret values in acceptance, entitlement, membership or grant rows; store opaque secret references and custody metadata only.

### 11.5 Cross-state effects — explicitly bounded

| Event | Required effect | Forbidden implicit effect |
|---|---|---|
| Customer rejects solution | Acceptance decision becomes REJECTED; provisioning does not activate the customer solution | Do not revoke publisher project membership or alter publisher source artifacts |
| Entitlement expires/revokes | Mother Core denies covered product/capability admission according to policy; record reason and audit | Do not delete tenant, remove its users, or silently erase customer data |
| Tenant member removed | Revoke that member's tenant sessions and tenant-scoped grants; preserve other memberships | Do not suspend the tenant or revoke unrelated connector workloads |
| Connector grant revoked/expired | Deny the workload's matching technical operations and reconcile active dispatches | Do not remove human membership or erase the Business Domain capability assignment |
| Tenant suspended | Stop new disallowed actions/admissions; contain affected workloads and reconcile in-flight effects | Do not automatically mark subscription cancelled, delete data, or claim external rollback |
| Tenant reinstated | Fresh policy evaluation; reissue only explicitly approved credentials/grants and re-admit work | Do not reactivate old revoked tokens, leases or grants |
| Tenant closure requested | Enter governed offboarding, export/legal-hold checks, workload/member revocation and deletion workflow per I64 | Do not mark CLOSED while any required offboarding target remains incomplete |

### 11.6 Required negative tests added to I39 acceptance mapping

- Accepted solution but no active entitlement: product admission is denied.
- Active entitlement but customer has not accepted the exact release digest: installation/activation is denied.
- Accepted and entitled tenant but user has no active tenant membership: user action is denied.
- Active tenant member but no assigned Business Domain capability: business action is denied.
- Assigned capability but missing required approval: side effect is denied.
- Valid connector grant but no business capability/approval: connector operation is denied by the runtime authorization envelope.
- Business capability and approval exist but connector grant is expired/revoked or audience/resource mismatches: dispatch is denied.
- Publisher project membership exists but customer acceptance/support delegation does not: publisher cannot read or administer customer tenant.
- Duplicate onboarding/invitation/acceptance/grant command with same idempotency key: one durable result and one logical transition only.
- Stale lifecycle version attempts to reinstate a suspended/closed tenant or reactivate a revoked grant: conflict/deny; no state resurrection.
- Tenant enters OFFBOARDING_PARTIAL: API/UI must not report CLOSED and retry/reconciliation remains visible.

These are acceptance requirements, not executed tests.

## 12. I39A / I65 reconciliation disposition

- **Adopted:** I65 tenant, membership, commercial, entitlement and device/workload lifecycle separation; reason-coded suspension; CAS/idempotency; atomic audit/outbox; I64 export/deletion/legal-hold integration; I61 release lifecycle boundary.
- **Clarified:** customer acceptance, entitlement, membership, Business Domain capability/approval and connector technical grant are independent decisions. This adds no publisher-to-customer implied authority.
- **Deferred:** physical tenant, subscription, entitlement, workload, connector grant and offboarding schema details remain in B2.2/B2.3/domain migrations. Do not pull them into B2.1 identity/Developer Platform migration.
- **Open:** formal I39/B0-04 review, physical audit/evidence FK semantics, I39/I45 project metadata parity, actual Supabase grants/RLS defaults and negative tests against the future independent database.
- **No implementation claim:** no SQL, migration, runtime, database or test was created/executed by this reconciliation.

## 13. Next focused work item

Do not create another lifecycle audit. Reconcile the exact B2.1 versus B2.2/B2.3 table ownership and FK dependency list against I22/I39/I45, then record the formal B0-04 decisions. After that, B0 execution evidence and owner actions—not more speculative schema expansion—remain the path to B1.


## 14. B2.1 / B2.2 / B2.3 physical ownership and dependency baseline

This section is the controlling package-boundary matrix for the next schema review. It reconciles I22's logical inventory with I39's physical review, I45's first vertical slice, and D76's portfolio sequencing. It is a design baseline only; it does not authorize B1, SQL, or migration execution.

### 14.1 Canonical phase names — resolve the B2.3 collision

Use these exact meanings consistently:

- **B2.1 — Identity + Developer Platform foundation:** human Auth subject, publisher organization/project membership, scoped roles/permissions, minimum bootstrap and audit primitives.
- **B2.2 — Customer tenant boundary:** customer tenant ownership, tenant membership/roles and tenant lifecycle. Publisher membership is not customer membership.
- **B2.3 — Licensing and entitlement expansion:** product/plan/feature catalogue and organization-/tenant-scoped entitlement assignments, with commercial event reconciliation contracts.
- **B3 — Identity/org/project first runtime vertical slice:** server-only repositories and ExecutionContext, organization/project APIs, safe project metadata mutation, concurrency and audit. B3 depends on accepted B2 schema and security tests; it is not a B2.3 schema package.

**Correction required in I45:** its heading “B2.3 — first runtime vertical slice” conflicts with I39A and D76, where B2.3 is licensing and B3 is the first identity runtime vertical slice. I45 must use “B3 — first runtime vertical slice.” No other sequencing is changed.

### 14.2 Table ownership and phase admission matrix

| Logical table / record family | Owning package | Admission rule / dependency | Explicit exclusion |
|---|---|---|---|
| auth.users (Supabase-managed) | B1 provider foundation; consumed by B2.1 | Independent Zoon Auth only; no Remony identity reuse | Never create a shadow copy of Auth credentials |
| zoon_user_profiles | B2.1 | Profile/display data only; user_id FK to Zoon auth.users | No role, tenant, entitlement or authorization claims in profile metadata |
| zoon_organizations | B2.1 | Publisher organization root; normalized unique slug; creator subject | Not a customer tenant |
| zoon_organization_memberships | B2.1 | Human membership with status/version and composite uniqueness | Does not imply membership in any customer tenant |
| zoon_projects | B2.1 | Must include description and metadata_version bigint NOT NULL DEFAULT 1 to satisfy I45; composite owner FK; normalized slug | No tenant lifecycle or customer business data |
| zoon_project_memberships | B2.1 | Composite FK proves project, organization and same active organization membership/user | No customer tenant membership |
| zoon_roles, zoon_permissions, zoon_role_permissions | B2.1 | Seed only stable minimum keys needed for org/project first slice; version/checksum catalogue | No broad Business Domain capability catalogue |
| zoon_organization_membership_roles, zoon_project_membership_roles | B2.1 | Scope-specific assignment tables, effective interval, status and version | No tenant role assignments in B2.1 |
| Minimum platform operator assignment/grant + bootstrap evidence | B2.1 | Out-of-band bootstrap, explicit subject, reason, issuer and immutable evidence; separate elevation/dual-control before sensitive operator mutations | No signup/first-login self-promotion; do not prematurely enable high-risk operator actions |
| Authorization decision evidence | B2.1 foundation | Append-only allow/deny evidence for first slice; actor/scope/action/policy/version/reason and correlation | Not a substitute for business audit or operator audit |
| Business/security mutation audit + transactional outbox | B2.1 foundation | Atomic with first project mutation; insert-only application path, dedupe/correlation and failure rollback | Not merged into authorization decisions or operator audit |
| Operator audit events | B2.1 minimum bootstrap evidence; expand with governance | Separate event family, tightly controlled reader/writer and retention | Not ordinary project business history |
| zoon_tenants | B2.2 | Mandatory owning organization; optional provisioning project composite FK to same owner; lifecycle version and guarded transitions | Do not create in B2.1 merely to anticipate Business Domain |
| zoon_tenant_memberships | B2.2 | Tenant + independent Zoon Auth user; customer users may be external to publisher org; lifecycle/version | No required publisher organization membership |
| zoon_tenant_membership_roles | B2.2 | Tenant-scoped role assignment tied to exact tenant membership | No implicit org/project role inheritance |
| Tenant lifecycle events / offboarding case references | B2.2 or dedicated lifecycle package at B2.2 admission | State transitions, CAS, idempotency, audit/outbox, legal hold/export/deletion dependencies; use I65/I64/I63 contracts | Do not mark CLOSED while offboarding remains partial |
| zoon_entitlements | B2.3 | Versioned product/plan/feature catalogue | Not a user role or business approval |
| zoon_organization_entitlement_assignments | B2.3 | Organization FK; explicit scope, validity, issuer and version | Do not use a polymorphic scope_id without a real FK |
| zoon_tenant_entitlement_assignments | B2.3 | Tenant FK; add only after B2.2 tenant exists | Not a membership or connector grant |
| Customer solution acceptance records | P4/P5 artifact-install/customer-onboarding contract; physical schema admitted only with that domain package | Must pin publisher, product, immutable release digest and terms/policy versions; customer-authorized approver; idempotent audit | Not a tenant status, entitlement, membership or connector grant |
| Business Domain departments, digital employees, policies and capability assignments | P5 Business Domain | Tenant boundary + domain lifecycle + capability and business-approval model first | Not part of identity B2.1 or licensing B2.3 |
| Connector configuration, workload identity, connector grants, secret references and gateway state | P6 Customer Connector | Separate workload principal, audience/resource/operation scope, expiry/revocation and customer technical approval | No credentials in browser; no connector access from human membership or capability assignment alone |
| Workflow/task/run/lease/outbox worker state | P8 Runtime | Durable execution and worker identity contract; D72/D73/I55/I56 | Do not add to identity migration; B2.1 outbox primitive is not a runtime queue schema |
| Memory, vectors, provenance and retention projections | P8 Memory | Memory Access Layer and source-of-truth/derivative boundaries from D71/I57/I58 | No memory/vector tables in B2.1 |
| Desktop device/workspace/update state | P10 Desktop/distribution | OS-protected local state, device identity and signed distribution lifecycle | Desktop is not database host and no desktop tables in B2.1 |

### 14.3 Dependency graph — physical foreign keys versus runtime prerequisites

Physical FK edges to preserve:

- zoon_user_profiles.user_id → independent Zoon auth.users.id.
- zoon_organization_memberships → zoon_organizations and auth.users.
- zoon_projects.organization_id → zoon_organizations.
- zoon_project_memberships → composite (project_id, organization_id) project key and composite (organization_membership_id, organization_id, user_id) organization-membership key.
- Organization/project role assignments → their exact membership rows and the role catalogue.
- zoon_tenants.owning_organization_id → zoon_organizations; optional (provisioning_project_id, owning_organization_id) → matching project composite key.
- zoon_tenant_memberships → tenant + independent Auth user; do not FK to publisher organization membership.
- Tenant role assignments → exact tenant membership + role catalogue.
- Organization entitlement assignments → organization; tenant entitlement assignments → tenant; both → entitlement catalogue.

Do not create physical foreign keys from customer ERP records, connector secrets, runtime tasks, or memory projections into B2.1 identity tables unless a later domain package documents ownership, deletion behavior and evidence retention. Where an audit must survive deletion, store immutable subject/resource snapshots or use restrictive/tombstone semantics; never cascade-delete evidence.

Runtime prerequisites are not automatically FK dependencies. For example, customer solution acceptance requires a tenant, product/release and commercial terms, but the acceptance record is a domain decision record; it must not be collapsed into the tenant row or entitlement assignment. Connector grant depends on a customer tenant and workload identity, but is not a tenant membership row. Business capability assignment and connector grant are both required where the action needs them; neither is a foreign-key substitute for the other.

### 14.4 I22 / I39A reconciliation corrections

1. I22's generic zoon_entitlement_assignments description is only a logical placeholder. Physical B2.3 must use zoon_organization_entitlement_assignments and zoon_tenant_entitlement_assignments with real scope-specific FKs; do not implement a polymorphic owner ID.
2. I22's complete logical catalogue is not a single B2.1 migration inventory. B2.1 admission is controlled by Section 14.2; tenant tables are B2.2 and entitlement tables are B2.3.
3. I45's “B2.3” runtime label is corrected to B3. D76 remains the governing portfolio order: B2 schema/security first, B3 identity runtime vertical slice second, then P4/P5/P6 domain foundations.
4. Project metadata must be consistent across I39/I45 and the eventual SQL/Prisma generated types: description, metadata_version, and explicit optimistic concurrency. SQL migration is the schema source of truth; Prisma is a selective server adapter, not a second migration authority.
5. Outbox in B2.1 is the transactional event-delivery primitive for identity/project mutations only. It is not a prematurely created workflow queue, task lease or worker runtime schema.

### 14.5 B0-04 review checklist update

- [x] Package ownership B2.1/B2.2/B2.3 versus B3 runtime is explicitly classified at design level.
- [x] Physical FK dependencies and the no-polymorphic-scope-FK rule are stated.
- [x] Customer acceptance, entitlement, membership, capability/approval and connector grant are assigned to distinct domain packages.
- [ ] Formal architecture/security approval of this baseline.
- [ ] Review exact DDL, composite FK/index ordering, slug normalization and lifecycle constraints.
- [ ] Approve audit/outbox immutability and evidence retention semantics.
- [ ] Verify actual independent Supabase grants, exposed schemas and service-role bypass behavior after B1/B2.
- [ ] Execute cross-org/project/tenant RLS and constraint negative tests against independent Zoon Postgres.

The checked items mean the design classification is documented in this section; they do not mean B0-04 is closed. B0-04 remains OPEN.

## 15. Next focused work item

Reconcile the I22 logical table definitions and I45 runtime sequencing against this package baseline, then update the task register with any explicit correction tasks. Do not generate SQL until B0 closes, B1 is explicitly approved, and the schema review is formally accepted.
