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

- `zoon_identity_subjects` — durable internal principal with nullable unique Auth mapping.
- `zoon_user_profiles` — non-authoritative profile fields keyed by `subject_id`, FK to `zoon_identity_subjects`.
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
| zoon_identity_subjects | B2.1 | Durable internal principal; nullable unique auth_user_id FK to this project's auth.users with ON DELETE SET NULL | Auth account lifecycle must not erase Zoon membership history |
| zoon_user_profiles | B2.1 | Profile/display data only; subject_id FK to zoon_identity_subjects | No role, tenant, entitlement or authorization claims in profile metadata |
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

- zoon_identity_subjects.auth_user_id → independent Zoon auth.users.id with ON DELETE SET NULL.
- zoon_user_profiles.subject_id → zoon_identity_subjects.subject_id.
- zoon_organization_memberships → zoon_organizations and zoon_identity_subjects.
- zoon_projects.organization_id → zoon_organizations.
- zoon_project_memberships → composite (project_id, organization_id) project key and composite (organization_membership_id, organization_id, subject_id) organization-membership key.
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


## 15. B2.1 detailed membership, role, bootstrap and evidence contract

Status: **DESIGN REVIEW / PROPOSED CONTRACT — NOT FORMALLY APPROVED; NO DDL OR TEST EXECUTION**. This is a logical contract for exact DDL review, not permission to create a database or migration.

### 15.1 Organization membership lifecycle

zoon_organization_memberships is the canonical human relationship between one independent Zoon Auth subject and one publisher organization. It is not customer-tenant membership and does not itself grant every organization permission.

Required logical attributes:
- id UUID; stable membership identifier, never reused for another user/organization.
- organization_id and user_id, non-null FKs to zoon_organizations and this project's auth.users.
- status, finite allowlist: INVITED, ACTIVE, SUSPENDED, REVOKED. Unknown states deny.
- membership_version, monotonically increasing and incremented for every authority-relevant status or role-assignment change.
- invited_at, accepted_at, activated_at, optional expires_at; timestamps are evidence, not authority.
- created_by, last_changed_by, reason_code, created_at, updated_at; actors are server-verified, timestamps server-generated.
- Optional row_version only if its CAS semantics differ materially from membership_version; avoid redundant counters.

Required keys and indexes:
- UNIQUE (organization_id, user_id) for one current canonical membership.
- UNIQUE (id, organization_id, user_id) to support the project-membership composite FK.
- Reverse lookup index on (user_id, status, organization_id), and administration lookup on (organization_id, status, user_id).
- Do not hard-delete a membership to make room for reinvitation. Invitation secrets, if needed, belong in a separate hashed, expiring, single-use invitation record, never plaintext membership columns.

Allowed transitions:
- INVITED → ACTIVE only after binding the invitation to the intended Auth subject, acceptance, expiry validation and authorized server activation.
- INVITED → REVOKED or expired; expired invitations deny even before asynchronous status cleanup.
- ACTIVE → SUSPENDED or REVOKED only through an authorized lifecycle command.
- SUSPENDED → ACTIVE only through explicit reinstatement with fresh authorization and reason.
- REVOKED is terminal for that membership generation. Re-admission requires a new invitation/generation and audit linkage. The physical uniqueness design for multiple generations is an explicit DDL decision, not an implementation assumption.

Every transition requires a server-side command, expected membership_version, compare-and-swap, idempotency key, verified actor, reason code and correlation ID. State + audit + outbox commit in one transaction. Stale or concurrent commands cannot overwrite a newer state.

**Last-owner invariant:** an organization must never have zero active owners. Owner removal, suspension, revocation or demotion must serialize/lock the organization's owner set, verify another eligible active owner remains, and reject the change unless a successor owner is atomically established in the same transaction. Ownership transfer requires confirmation by the current owner and proposed successor. Recovery/dispute uses the separate platform recovery process, never an ordinary admin bypass. Race-test two simultaneous owner-removal requests.

Membership revocation invalidates organization authority at the next server authorization boundary. Sensitive operations re-read canonical membership status/version inside or immediately before their transaction; an issued ExecutionContext is not a durable grant.

### 15.2 Project membership and parent coupling

zoon_project_memberships requires:
- id UUID PK; non-null project_id, organization_id, user_id and organization_membership_id.
- finite status (ACTIVE, SUSPENDED, REVOKED; project invitation may be separate).
- membership_version, optional expires_at, server timestamps, verified actor and reason.
- UNIQUE (project_id, user_id).
- Composite FK (project_id, organization_id) to the matching project key.
- Composite FK (organization_membership_id, organization_id, user_id) to the exact organization membership.
- Supporting indexes for project/status/user and organization-membership lookup.

The composite FK proves identity and organization alignment, but not that the parent organization membership is currently ACTIVE. Every project authorization and project-membership mutation must therefore revalidate parent status/version at a transaction-safe boundary. If the parent is suspended, revoked or expired, project access is denied even if the project row remains ACTIVE. Do not cascade-delete project memberships.

Organization roles govern only explicitly listed organization permissions. Project roles govern only the named project. No implicit inheritance from organization owner/admin to project runtime permissions, and no project role grants organization administration. Default is no inheritance; any intentional inheritance must be explicit, scope-defined and tested. Project access requires both active parent organization membership and active project membership.

### 15.3 Role/permission catalogue and anti-escalation

zoon_roles and zoon_permissions are server-governed catalogues, not user-editable configuration.

Minimum logical fields:
- Role: stable role_key, scope_type, status, catalogue_version, definition_checksum and display metadata.
- Permission: stable permission_key, scope_type, status, permission_version, risk_class and description.
- Role-permission: unique role/permission pair with explicit scope compatibility. Avoid deny semantics unless precedence is fully specified; otherwise use positive grants and deny-by-default.

Permission keys describe exact actions/resources/scopes, never wildcard *, generic admin, or client-defined authority. The server resolves permissions from the versioned catalogue and canonical assignments. Client role labels/IDs, JWT user metadata and request-body permission arrays are not authorization evidence.

**Grant ceiling:** an actor may assign only roles whose effective permission set is within the actor's own explicitly grantable permission ceiling for the same scope. Permission to administer members does not imply permission to grant that same permission. Platform-operator grants are never assignable through organization/project role administration. High-risk role assignment, owner transfer and recovery require additional approval. Catalogue changes require governed release, version/checksum update, audit and affected-assignment re-evaluation.

No self-promotion, no assignment above the actor's grant ceiling, no cross-scope role reuse, and no ordinary API catalogue mutation. Role-assignment changes increment both assignment version and affected membership version.

### 15.4 Sessions and stale-context revocation

Do not delete the global Auth user or indiscriminately sign them out of every organization when one membership is revoked. A human may belong to multiple publisher organizations.

- Revalidate exact membership status/version for sensitive organization/project requests.
- Cache keys include subject, exact scope and membership/assignment/catalogue versions; TTL is bounded and committed lifecycle events invalidate entries. Cache/version uncertainty denies sensitive actions.
- For immediate revocation, use a scoped server-side revocation/epoch or revoke the relevant app session/delegation; JWT expiry or client logout alone is insufficient.
- Revoke project delegations on project-membership revocation and organization delegations on organization-membership revocation. Do not revoke unrelated tenant membership by implication.
- Worker/desktop handoffs are audience-bound, short-lived, scope-bound and replay-controlled, with revalidation at the side-effect boundary.

### 15.5 First Platform Operator bootstrap and recovery

The first operator is not the first auth.users row, first signup or an organization owner.

1. Only after B1 approval and B2 migrations, verify the exact independent Zoon project reference and reviewed empty-operator state.
2. Project owner confirms the exact Auth subject out-of-band; no public endpoint accepts a self-selected subject or role.
3. A one-time controlled bootstrap creates the minimum operator assignment and immutable operator-audit evidence atomically; it is idempotent, project-bound, expected-state guarded and disabled after success.
4. Require MFA/strong authentication and short-lived, purpose-bound elevation.
5. Subsequent operator grants, recovery and high-risk elevation require two distinct authorized approvers; requester cannot approve their own request.
6. Maintain independently controlled break-glass recovery material, offline-protected custody, documented access, periodic access test and immutable audit. No permanent hidden superuser or committed reusable secret.
7. If all operators are unavailable, recovery requires owner identity verification, two-person approval, provider-side project ownership recovery where needed, a time-bounded bootstrap window and post-recovery review. Never bypass audit or create public self-service elevation.

Exact recovery custody, provider ownership, MFA policy and operational runbook remain OPEN pending B0-09 reconciliation. No operator or recovery credential is created by this design.

### 15.6 Audit, outbox and atomicity

Keep four event families distinct:
1. Authorization decision evidence: allow/deny, policy/catalogue/context versions.
2. Business/security mutation audit: actor, exact scope/resource, action, reason and before/after version or safe snapshot.
3. Platform operator audit: bootstrap, elevation, approval, recovery and privileged actions.
4. Transactional outbox: durable intent to publish a committed domain event.

One transaction for every sensitive membership, role, project or operator mutation must lock/revalidate canonical rows and expected versions; apply the change; increment relevant versions; append immutable audit evidence; insert an outbox row with unique event/idempotency key, aggregate identity/version, event type, schema version, correlation ID and safe payload; then commit all or none.

Outbox delivery is at-least-once. Consumers deduplicate by stable event ID and handle retries, poison events and reconciliation. Do not promise exactly-once delivery or exactly-once external side effects. DB commit means mutation and delivery intent are durable, not that email, webhook, ERP or downstream work completed.

Audit evidence must not cascade-delete with organizations, users, memberships or projects. Use restrictive references where practical and immutable snapshots/tombstones for labels and versions needed after deletion. Ordinary application roles receive no UPDATE/DELETE on evidence tables; retention is a separately reviewed, logged process. Service-role/RLS bypass does not make a table immutable.

### 15.7 Negative acceptance matrix — defined, not executed

| ID | Attempt | Expected |
|---|---|---|
| MEM-01 | Invitee accepts invitation bound to another Auth subject | DENY |
| MEM-02 | Expired invitation/membership attempts access | DENY |
| MEM-03 | Stale membership_version mutates membership | CONFLICT; no write |
| MEM-04 | Concurrent commands remove/suspend the last two owners | At most one commits; active owner always remains |
| MEM-05 | Revoked organization member uses still-active project row | DENY |
| MEM-06 | Project membership references another organization's membership/user | FK rejection |
| MEM-07 | Project member administers organization without explicit permission | DENY |
| MEM-08 | Organization admin assumes project runtime permissions by inheritance | DENY |
| RBAC-01 | Actor assigns role above own grant ceiling | DENY |
| RBAC-02 | User self-assigns role or edits catalogue via public API | DENY |
| RBAC-03 | Organization/project API assigns platform-operator grant | DENY |
| RBAC-04 | Stale role/catalogue version used for sensitive mutation | DENY/CONFLICT |
| OPS-BOOT-01 | First signup or first Auth row obtains Platform Operator | DENY |
| OPS-BOOT-02 | Bootstrap targets wrong project, non-empty state or wrong subject | ABORT; no partial write |
| OPS-BOOT-03 | Same approver requests and approves recovery/elevation | DENY |
| AUD-01 | Audit or outbox insert fails during mutation | Entire transaction rolls back |
| AUD-02 | Outbox event delivered twice | Consumer deduplicates |
| AUD-03 | Organization/membership deletion cascades audit evidence | RESTRICT/REJECT |
| SES-01 | Revoked membership uses previously issued context/session | DENY at sensitive revalidation |
| SES-02 | Revoking one organization membership removes unrelated memberships | Must not occur |

### 15.8 Unresolved DDL decisions before B0-04 closure

- Separate organization-invitation table vs membership-generation model; exact uniqueness strategy for re-invitation after terminal revocation.
- Whether membership_version alone is the CAS token or a distinct row_version is justified.
- Exact owner-role representation and database-level last-owner serialization mechanism.
- Current-state role assignments plus immutable audit vs validity-interval history rows.
- Permission-key grammar, scope taxonomy, grant-ceiling algorithm and checksum procedure.
- Scoped session/delegation revocation representation and cache invalidation guarantees.
- Audit/outbox columns, partitioning/retention, payload redaction and consumer deduplication.
- Two-person recovery custody and operational runbook.

These are explicit review items, not assumptions to silently choose during SQL authoring. B0-04 remains OPEN until owner/security review accepts these contracts, unresolved DDL decisions are recorded, and later independent-project grants/RLS and adversarial tests pass.


## 16. Decision proposal: separate organization invitations from membership generations

Status: **RECOMMENDED DESIGN DECISION — PENDING OWNER/SECURITY ACCEPTANCE; NO DDL CREATED**.

### 16.1 Decision

Use a dedicated `zoon_organization_invitations` table for invitation lifecycle and keep `zoon_organization_memberships` exclusively for established membership generations.

This is preferred over storing INVITED as a membership status because invitation delivery, expiry, token rotation, email rebinding and acceptance are a separate security lifecycle from an established user's authority. It also avoids reusing a revoked membership row when the same human is invited again.

### 16.2 Invitation lifecycle and fields

Proposed invitation states:
- `PENDING`: issued, not yet accepted, revoked or expired.
- `ACCEPTED`: successfully consumed and linked to the membership created by the same transaction.
- `REVOKED`: invitation invalidated by an authorized issuer/admin.
- `EXPIRED`: terminal expiry state; access is denied by comparing expires_at even if asynchronous cleanup has not updated status.

Proposed logical fields:
- `id` UUID PK; `organization_id` FK.
- `email_normalized` (normalized canonical email used only as invitation target; never treated as identity proof).
- `token_hash` unique, high-entropy single-use token digest; raw token is shown only to the invitee once and never persisted, logged or placed in outbox payloads.
- `status`, `expires_at`, `created_at`, `accepted_at`, `revoked_at`, `consumed_at`.
- `invited_by_user_id` resolved from the authenticated server context, not request body.
- `accepted_by_user_id` populated only after verified Auth identity and verified email match.
- `resulting_membership_id` nullable FK to the exact membership generation created upon successful acceptance.
- `idempotency_key`, `reason_code`, `correlation_id`, and `invitation_version` for safe issue/revoke/accept operations.

The invitation must be time-bounded, single-use, rate-limited and revocable. Store only a cryptographic token hash; compare safely and expire/revoke prior tokens on reissue. Never put raw invitation URLs/tokens, full email addresses or other secrets in audit/outbox event payloads; use redacted or keyed references.

### 16.3 Acceptance transaction

Acceptance is a server-side command, not a client-side membership write:
1. Authenticate the caller against the independent Zoon Auth project.
2. Require a verified Auth email matching `email_normalized`; an unverified or mismatched address is denied. If the invitee changed email, revoke/reissue rather than silently rebinding.
3. Lock the invitation row; verify PENDING, token digest, not expired, not revoked, and expected invitation_version.
4. Revalidate the inviter's authority and current organization policy; invitation creation authority may have been revoked after issue.
5. Check whether the same Auth subject already has a current ACTIVE/SUSPENDED membership in the organization. Do not create a duplicate or bypass suspension; return a safe, non-enumerating result and route to an authorized recovery/reinstatement workflow.
6. Create a new membership generation with a fresh UUID and initial ACTIVE state (or the explicitly approved onboarding state if later product policy requires additional approval).
7. Mark the invitation ACCEPTED and link resulting_membership_id to the new membership.
8. Append membership/security audit and insert the outbox event in the same transaction. Any failure rolls back membership creation and invitation consumption together.

The operation is idempotent: replay of the same successful acceptance returns the same resulting membership reference without creating another generation. A different token cannot consume the invitation after the first commit.

### 16.4 Membership generations and uniqueness

Recommended physical uniqueness model:
- `zoon_organization_memberships` keeps one immutable identity row per membership generation: each re-admission after REVOKED creates a new `id`.
- Allow historical REVOKED generations for the same (organization_id, user_id).
- Enforce at most one current generation using a partial unique index on `(organization_id, user_id)` for statuses `ACTIVE` and `SUSPENDED`. If an explicit non-active onboarding state is later approved, include it in the predicate.
- Keep `UNIQUE (id, organization_id, user_id)` for the project-membership composite FK.
- Project memberships reference the exact membership generation. Revoking a generation revokes its project memberships/delegations through explicit transactional commands and evidence; do not cascade-delete them.
- A revoked generation is terminal and never reactivated. A new invitation and new membership UUID establish a new generation, preserving the old generation as historical evidence.

Do not rely on a unique constraint over all historical (organization_id,user_id) rows; that would make legitimate re-admission impossible. Do not use a broad `UNIQUE (organization_id,email)` as the membership authority key; verified Auth subject/user_id is the authority identity. Email is only an invitation routing attribute.

### 16.5 Invitation uniqueness, reissue and privacy

- At most one PENDING invitation per organization and normalized email, enforced by a partial unique index.
- Reissue revokes the previous pending invitation and creates a new token hash/version; the old token becomes unusable immediately.
- An ACTIVE or SUSPENDED membership blocks invitation-based duplicate admission. Reinstatement or dispute resolution is a separate authorized command.
- Expired/revoked/accepted invitation rows remain as evidence subject to approved retention; they are not reused.
- Public responses must not reveal whether an email belongs to an existing Zoon user or another organization. Apply rate limits, abuse monitoring and generic responses.
- Email normalization must be conservative and deterministic; do not apply provider-specific transformations (such as removing dots or plus tags) that could merge distinct addresses.

### 16.6 Required negative tests — defined, not executed

| ID | Attempt | Expected |
|---|---|---|
| INV-01 | Accept with unverified Auth email | DENY; invitation remains unconsumed |
| INV-02 | Accept with verified email different from invited address | DENY; no membership created |
| INV-03 | Replay already consumed token | Return same result idempotently; no second membership |
| INV-04 | Accept expired/revoked/rotated token | DENY |
| INV-05 | Two concurrent acceptances of same invitation | Exactly one membership generation; other sees idempotent result/conflict |
| INV-06 | Issuer loses invitation authority before acceptance | DENY or require authorized reissue according to policy; never trust stale issuer authority |
| INV-07 | Invite user who already has ACTIVE/SUSPENDED membership | No duplicate; safe non-enumerating response |
| INV-08 | Invite user whose prior membership is REVOKED | New invitation may create a new membership generation; old generation remains immutable |
| INV-09 | Two pending invitations for same org + normalized email | Unique-index rejection; one pending invitation |
| INV-10 | Reissue invitation then use old token | DENY |
| INV-11 | Token or full email appears in audit/outbox/logs | Test fails; sensitive value must be absent/redacted |
| INV-12 | Failure inserting audit/outbox during acceptance | Entire acceptance and membership creation roll back |
| INV-13 | Project membership points to previous revoked generation after re-admission | Old generation remains revoked; new generation gets a distinct project-membership link |

### 16.7 DDL freeze consequences

The separate invitation table is the recommended model. Before DDL freeze, confirm:
- whether initial invitation acceptance activates membership immediately or creates a distinct onboarding/approval state;
- exact email normalization/collation and token hashing/rotation parameters;
- partial unique index predicates and transaction locking strategy;
- invitation issuer authority revalidation semantics;
- membership/project-membership revocation transaction and delegation invalidation;
- retention/redaction policy and operational delivery/rate-limit controls.

**Review outcome:** recommend accepting the separate invitation table plus immutable membership generations and partial uniqueness for one current ACTIVE/SUSPENDED generation. This resolves the historical uniqueness conflict without treating email as identity. B0-04 remains OPEN until formal review and later independent Postgres constraint/RLS/concurrency tests pass.


## 17. Invitation acceptance activation policy and privilege separation

Status: **RECOMMENDED POLICY — DOCUMENTED, PENDING FORMAL OWNER/SECURITY ACCEPTANCE; NO IMPLEMENTATION**.

### 17.1 Decision

On successful acceptance of a valid organization invitation, create the new organization-membership generation in `ACTIVE` state in the same transaction that consumes the invitation, but grant **no administrative or project/runtime permissions by virtue of invitation acceptance alone**.

Invitation acceptance proves admission to the organization as a member; it is not a role assignment, project membership, tenant membership, connector grant, or execution approval.

This is preferred for the first B2.1 slice because it avoids introducing a second pending-approval state into the core identity lifecycle while preserving least privilege. If a future organization policy requires pre-activation approval for a regulated workflow, it must be modeled explicitly as a separate admission-policy state/approval record; it must not be simulated by silently changing invitation semantics.

### 17.2 Role assignment is a separate command

- The invitation record must not contain an authoritative role_id, permission list, grant ceiling, project role or platform-operator grant.
- Any UI may show a suggested role as non-authoritative display metadata, but the server must ignore it for authorization and require a separate role-assignment command.
- After membership creation, an authorized organization actor assigns a scope-specific role under the same-scope grant-ceiling rule and records the actor, reason, expected versions, audit and outbox.
- Default authorization is deny until the member has an explicit role/permission assignment for the requested action and scope.
- Project membership is also separate: joining an organization does not add the person to every project.
- Tenant membership, Business Domain capabilities, approvals and connector grants remain separate decisions and are not implied by publisher organization membership.

### 17.3 Inviter authority at acceptance

The server must revalidate at acceptance that the inviter (or an explicitly authorized replacement approver) still has active organization membership and the exact permission to invite members. A pending invitation is not an irrevocable delegation of the inviter's former authority.

If inviter authority has been revoked, suspended or reduced below the required grant, acceptance is denied until a currently authorized organization administrator explicitly reaffirms/reissues the invitation. The invitee must not be told whether the inviter account still exists or what its status is; return a privacy-safe generic result.

### 17.4 Additional acceptance cases — defined, not executed

| ID | Attempt | Expected |
|---|---|---|
| INV-14 | Invitation payload contains a privileged role_id or permission array | Ignore/reject as non-authoritative; no privilege assigned |
| INV-15 | User accepts invitation and immediately calls organization-admin API without explicit role | DENY |
| INV-16 | User accepts invitation and attempts project API without project membership | DENY |
| INV-17 | User accepts invitation and attempts customer-tenant or connector action | DENY absent the separate tenant/capability/approval/connector grants |
| INV-18 | Inviter loses membership or invite permission before acceptance | DENY until authorized reaffirmation/reissue |
| INV-19 | Role assignment is attempted in same request as invitation acceptance using client-supplied role | DENY; separate authorized role-assignment command required |

**Review outcome:** recommend immediate base membership activation on valid acceptance, with zero implicit privileges and separate post-acceptance role assignment. This decision is still subject to formal owner/security acceptance and policy review; it does not close B0-04.


## 18. B2.1 role-assignment physical model — separate scoped tables, immutable role versions

Status: **RECOMMENDED LOGICAL/PHYSICAL CONTRACT — PENDING FORMAL ACCEPTANCE; NO DDL CREATED**.

### 18.1 Decision: no polymorphic assignment scope

Keep two assignment tables:
- `zoon_organization_membership_roles`: assigns an organization-scoped role to one exact organization-membership generation.
- `zoon_project_membership_roles`: assigns a project-scoped role to one exact project-membership generation.

Do not use one generic assignment table with `scope_type + scope_id` and a polymorphic FK. PostgreSQL cannot enforce a normal FK from one scope_id to two different parent tables based only on a discriminator. Separate tables give real FKs, clear RLS predicates and unambiguous deletion/revocation behavior.

### 18.2 Required organization role-assignment fields and keys

Logical columns:
- `id` UUID PK (one grant generation).
- `organization_membership_id`, `organization_id`, `subject_id` non-null; composite FK to the exact organization-membership generation and durable subject.
- `role_id` non-null FK to an exact immutable ORGANIZATION-scoped role-version row.
- `status` allowlist: ACTIVE, REVOKED, EXPIRED.
- `assignment_version` monotonic CAS version.
- `granted_by_subject_id`, `revoked_by_subject_id`, `reason_code`, optional `approved_by_subject_id`, `granted_at`, `expires_at`, `revoked_at`, server timestamps and correlation/idempotency references.
- Unique `(id, organization_membership_id, organization_id, subject_id)` if required as a referenced composite key.
- At most one current ACTIVE assignment for the same membership generation and role definition, enforced by a partial unique index; expired/revoked generations remain as history.
- Indexes for membership/status, organization/role/status and role-definition reverse lookup.

### 18.3 Required project role-assignment fields and keys

Logical columns:
- `id` UUID PK.
- `project_membership_id`, `project_id`, `organization_id`, `subject_id` non-null; composite FK to the exact project-membership generation and durable subject.
- `role_id` non-null FK to an exact immutable PROJECT-scoped role-version row.
- `status` ACTIVE, REVOKED or EXPIRED; `assignment_version`; verified grant/revoke/approval actor fields, reason, timestamps, expiry and correlation/idempotency references.
- At most one current ACTIVE assignment per project-membership generation and role definition; retain prior generations.
- Indexes for project-membership/status, project/role/status and role-definition reverse lookup.

The assignment's composite parent FK must include all identity/scope columns needed to prevent a role row from being attached to a different user's membership or another organization's project. RLS alone is not a substitute for relational integrity.

### 18.4 Role and permission definition versioning

Treat role definitions as immutable released versions:
- `zoon_roles`: stable `role_key`, `scope_type`, `role_version`, lifecycle status, catalogue release ID, definition checksum, display metadata; unique (role_key, scope_type, role_version).
- `zoon_permissions`: stable `permission_key`, `scope_type`, `permission_version`, lifecycle status, risk class and description; unique (permission_key, scope_type, permission_version).
- `zoon_role_permissions`: exact immutable role-version row to exact immutable permission-version row, with composite uniqueness and scope compatibility enforced.
- A published role version is never edited in place. A changed permission set creates a new role version/checksum and a governed rollout/reassignment plan.
- Existing assignments keep pointing to the exact role version they were granted. A security emergency may disable a compromised role version through a separately audited kill-switch; this is deny-only and must not silently broaden permissions.
- Assignment changes do not mutate the role catalogue. Catalogue publication does not silently rewrite historical assignment rows.
- The reserved `organization.owner` role is not grantable through the generic role API. Only controlled bootstrap/ownership-transfer commands may grant or revoke it, and the last-active-owner invariant must remain true in the same transaction.

This prevents a role's meaning from changing underneath an existing grant without a visible release and review.

### 18.5 Assignment command authorization and revocation

Every grant/revoke/expiry command must:
1. Resolve the actor's durable `subject_id` from verified server context; ignore client-provided actor IDs.
2. Lock/revalidate the exact target membership and parent organization membership, and for project roles both project and organization membership generations.
3. Resolve the exact immutable role version and its effective permission set.
4. Enforce same-scope grant ceiling: actor's grantable set must contain every permission in the proposed role version; sensitive roles may require dual approval.
5. Deny self-escalation and any organization/project attempt to assign a Platform Operator role.
6. Apply expected assignment_version CAS; use idempotency and correlation IDs.
7. Append security audit and outbox in the same transaction.
8. Increment the parent membership_version when effective authority changes, so stale contexts are rejected.
9. Enforce the same-scope grant ceiling: the actor may grant only a role whose complete permission set is within the actor's currently grantable set; no self-promotion and no client-supplied approver.

Revoking a membership must revoke its role assignments and scoped delegations through explicit commands in the same transaction or a rigorously defined transactional batch. Do not rely on ON DELETE CASCADE to clean up authority, and never delete historical assignment evidence.

### 18.6 Role assignment acceptance tests — defined, not executed

| ID | Attempt | Expected |
|---|---|---|
| ROLE-01 | Organization role assigned to project membership or vice versa | FK/scope rejection |
| ROLE-02 | Role assignment points to a different user's or organization's membership | Composite FK rejection |
| ROLE-03 | Actor grants role with any permission outside grant ceiling | DENY |
| ROLE-04 | Actor self-assigns or escalates own role | DENY |
| ROLE-05 | Role definition is edited in place after assignments exist | REJECT; publish new version |
| ROLE-06 | Assignment uses retired/disabled role version | DENY |
| ROLE-07 | Membership revoked while role assignment remains ACTIVE | Entire revocation transaction must also revoke/disable assignment; no effective access |
| ROLE-08 | Two concurrent grants/revokes use same assignment_version | One commit; stale command conflicts |
| ROLE-09 | Project role assignment attempts to grant organization permission | DENY |
| ROLE-10 | Organization role assignment attempts to grant project runtime permission implicitly | DENY |
| ROLE-11 | Client sends role_id/permission list without server-side grant authorization | DENY |
| ROLE-12 | Audit/outbox write fails during assignment mutation | Entire transaction rolls back |

**Review outcome:** recommend two concrete assignment tables with composite FKs and immutable role-definition versions. This avoids polymorphic scope references, preserves historical grants and makes role meaning auditable. Exact RLS/grants, FK names, index predicates and role-key catalogue remain part of DDL freeze. B0-04 remains OPEN pending formal acceptance and real database tests.


## 19. Last-owner enforcement, durable audit evidence and transactional outbox — physical review

This section is a design recommendation for B2.1. It is not executable DDL and does not close B0-04.

### 19.1 Last active organization owner — recommended enforcement

**Decision proposal:** represent ownership as a reserved organization-scoped role assignment (for example, `organization.owner`) attached to an exact active organization-membership generation in `zoon_organization_membership_roles`. Do not add a second, competing owner_id authority column unless a later reviewed requirement proves it necessary. The owner role is an authorization assignment, not a separate user identity.

Use the `zoon_organizations` parent row as the serialization mutex for every operation that can change the active owner set. A single controlled database command must:

1. Lock the organization row with `SELECT ... FOR UPDATE`.
2. Re-read the current active owner assignments and their exact membership generations after acquiring the lock.
3. Validate the acting user's current authority, expected membership/assignment versions, reason, idempotency key and any required second approver.
4. Validate that the proposed successor is an ACTIVE member of the same organization and is eligible to hold ownership.
5. Apply the successor grant and outgoing-owner revoke/demotion in the same transaction, preserving at least one active owner at every committed state.
6. Increment affected membership/organization authority versions and append audit + outbox records before commit.

For transfer, grant the successor first and revoke/demote the outgoing owner second, inside the same transaction. No intermediate state is externally visible. If the successor is not eligible or any write/evidence insert fails, roll back the whole transaction. A transfer request may be initiated by the current owner and accepted by the successor; high-risk ownership changes should require independent second approval. The acceptance command must re-check both parties' current authority and the pending transfer version.

**Enforcement choice:** do not rely on a PostgreSQL CHECK constraint; it cannot safely enforce a count of rows in another table. Do not rely on an application-only pre-check because concurrent requests can both observe two owners and each remove one. The primary enforcement is a narrow, audited SECURITY DEFINER command/function owned by a dedicated NOLOGIN database role, with a fixed safe search_path, fully qualified object references, validated inputs, and PUBLIC execution revoked. Revoke direct INSERT/UPDATE/DELETE on owner-role assignment rows from client roles and ordinary application roles; grant only the approved command entry point to the trusted server execution role. A deferred constraint trigger may be considered as defense in depth, but it is not a replacement for the organization-row lock and controlled write path.

The invariant is: every non-closed organization must have at least one ACTIVE owner assignment pointing to an ACTIVE membership generation. Organization closure is a separate lifecycle command with its own approvals and must not be used as a shortcut to remove the final owner. Platform recovery is a separately bootstrapped, time-bounded, purpose-bound operator procedure; it must not silently create a customer organization owner or bypass customer-side recovery evidence.

**Important limit:** database superusers and privileged table owners can bypass ordinary grants/triggers. This is why privileged-role custody, provider access, migration controls, backup recovery and external audit retention remain B0/B2 operational requirements. Do not claim absolute immutability against the database owner.

### 19.2 Audit evidence — preserve history independently of mutable rows

Keep four distinct evidence families:
- authorization decision evidence (allow/deny, policy and permission versions, evaluated scope);
- business/security mutation audit (who/what/when, action, outcome, reason, correlation and resource);
- platform-operator audit (operator identity, elevation/approval, purpose, target and expiry);
- transactional outbox (events awaiting reliable delivery; not itself the complete audit ledger).

For B2.1 business/security audit, define a stable event UUID, occurred_at, actor type and stable actor subject ID, organization/project/membership generation identifiers where applicable, action key, resource type + stable resource ID, outcome, reason code, request/correlation/causation IDs, policy/role/catalogue versions, and carefully redacted before/after representation or hashes. Record enough to explain the decision without copying secrets, access tokens, DSNs, connector credentials, raw invitation tokens, full customer payloads or unnecessary personal data.

**FK and deletion rule:** audit evidence must not depend on a cascading FK to a user, membership, project or organization row that may later be revoked, anonymized or retired. Store immutable subject/resource identifiers and the minimum safe historical labels/snapshots needed for interpretation. If a restrictive FK is retained for a specific immutable catalogue/version row, document why its lifecycle is permanent and ensure it cannot prevent lawful offboarding. Never use ON DELETE CASCADE from business identity/resource tables into audit evidence. User deletion or organization closure must not erase the historical event trail.

**Append-only controls:** ordinary application/client roles receive INSERT only through approved transaction commands and no UPDATE/DELETE/TRUNCATE. Add defensive mutation-rejection triggers where useful, separate migration/retention authority, partition and archive according to an approved retention schedule, and monitor privileged access. A trigger and RLS alone are not a cryptographic or superuser-proof immutability guarantee. For stronger tamper evidence, periodically export signed/hash-chained batches to separately controlled append-only/WORM storage after B0-09 key custody and recovery design is approved. Redaction must be explicit, reasoned, audited and narrowly scoped; prefer not collecting sensitive data in the first place.

Authorization decisions should capture both allow and deny outcomes, but avoid turning routine denials into an uncontrolled high-volume data store: define event sampling/rate controls for low-risk denials while always preserving high-risk/security-relevant decisions and mutations. The retention policy must state the distinction.

### 19.3 Transactional outbox — reliable event publication, not a task queue

Every state-changing command that promises an event must commit its business mutation, corresponding audit evidence and outbox event in one PostgreSQL transaction: all three commit or all three roll back. The outbox event should carry a stable event_id, aggregate_type/id/version, event_type, schema_version, occurred_at, correlation_id, causation_id, idempotency_key and a minimal allow-listed payload. Add a unique constraint for the producer idempotency key within its defined scope. Do not place secrets or full customer records in event payloads.

Dispatcher state should include available_at, attempt_count, lease_owner/lease_expires_at (or equivalent bounded claim), delivered_at, last_error_code and dead-letter/reconciliation status. Claim batches using a short transaction and row locking (for example, FOR UPDATE SKIP LOCKED), commit the claim, then perform network delivery outside the database transaction. Use bounded leases, retry with exponential backoff + jitter, classify permanent vs transient failures, and alert/reconcile poison events. Never hold database locks while waiting on an external provider.

Delivery is **at least once**, not exactly once. A crash after a consumer applies an event but before the producer records delivery can cause redelivery. Every consumer that performs a state change must persist an inbox/deduplication record keyed by consumer + event_id in the same transaction as its own mutation. External side effects that cannot share a transaction require provider idempotency keys where available and reconciliation for uncertain outcomes. Do not promise that an email, webhook or ERP operation happens exactly once.

An outbox delivery failure does not undo a business mutation that already committed; it leaves a durable retry/reconciliation obligation. Conversely, if the outbox insert fails before commit, the business mutation and audit insert must roll back together. Outbox is an integration-delivery mechanism, not the B3 workflow/task/lease runtime queue. Retention/deletion is permitted only after delivery/reconciliation and the approved archive/retention policy; preserve stable event evidence.

### 19.4 Minimum adversarial acceptance matrix — specified, not executed

| ID | Scenario | Expected result |
|---|---|---|
| OWN-01 | Revoke, suspend or demote the sole active organization owner | DENY; no committed zero-owner state |
| OWN-02 | Two concurrent requests attempt to remove different owners from a two-owner organization | Serialized; at most one succeeds; organization retains an active owner |
| OWN-03 | Transfer to a suspended, revoked, cross-organization or stale membership generation | DENY; no partial transfer |
| OWN-04 | Successor grant succeeds but outgoing-owner revoke or audit/outbox insert fails | Entire transfer transaction rolls back |
| OWN-05 | Client directly writes reserved owner role or calls an unapproved function | DENY by grants/command boundary |
| OWN-06 | Organization closure is used to bypass owner protection | DENY absent the distinct approved closure lifecycle |
| AUD-01 | Delete/revoke user, membership, project or organization | Historical audit remains readable to authorized auditors |
| AUD-02 | Application role attempts UPDATE/DELETE/TRUNCATE on audit | DENY; evidence unchanged |
| AUD-03 | Audit insert fails during a protected mutation | Mutation and outbox roll back |
| AUD-04 | Audit payload includes token, DSN, secret or prohibited customer payload | Reject/redact before persistence; test log scrubbing |
| AUD-05 | Privileged operator accesses or changes retention/archive policy | Separate operator audit and approval evidence |
| OUT-01 | Same command/event idempotency key is submitted twice | One logical event; deterministic replay response |
| OUT-02 | Dispatcher crashes after claim | Lease expires; another dispatcher safely retries |
| OUT-03 | Consumer receives the same event more than once | Inbox dedupe prevents duplicate consumer mutation |
| OUT-04 | External delivery times out after provider may have applied it | Mark uncertain/retry with provider idempotency or reconciliation; never claim exactly once |
| OUT-05 | Permanent poison event repeatedly fails | Dead-letter/reconciliation alert; evidence retained |
| OUT-06 | Audit or outbox insert fails before transaction commit | Entire business mutation rolls back |
| OUT-07 | Dispatcher performs network call while holding row lock/transaction | Architecture/test rejects this behavior |

### 19.5 Open decisions and disposition

- **DOCUMENTED recommendation:** owner role assignment + organization-row serialization + one controlled transactional command; no cross-row CHECK or app-only guard.
- **DOCUMENTED recommendation:** audit stores stable historical identifiers/snapshots without cascading FKs to mutable business rows; insert-only application boundary plus separate archive/tamper-evidence controls.
- **DOCUMENTED recommendation:** transactional outbox with bounded leases, at-least-once delivery, consumer inbox dedupe and explicit reconciliation; separate from runtime tasks.
- **OPEN:** exact table/column names, indexes, partition/retention schedule, archive provider and key custody, owner transfer approval matrix, function owner/grants, event schema registry and formal owner/security acceptance.
- **B0-04 remains OPEN. B1/B2 remain BLOCKED.** This section is a proposal for review, not formal approval or executable schema.


## 20. B2.1 physical migration dependency order — I39A Section 20

This section proposes a deterministic migration order for B2.1. It is a dependency review only; it does not authorize SQL, project creation or migration execution.

### 20.1 Governing rule: separate table creation from enforcement activation

Use small, ordered migrations with explicit preflight and postflight checks. Do not create all tables first and postpone every constraint, nor mix unrelated domains into one large migration. Each migration must be replay-safe under the repository's migration process, target the explicitly approved independent Zoon project, and have a documented recovery path.

The order below distinguishes:
- **Base objects:** schemas, required extensions, NOLOGIN ownership roles and narrowly scoped helper functions, subject to Supabase role-capability verification.
- **Tables and relational constraints:** create in dependency order; use real FKs and unique indexes.
- **Controlled commands:** create only after their tables exist; revoke direct DML before exposing command execution.
- **RLS and grants:** enable and verify for every exposed table; RLS is defense in depth, not a replacement for grants or server authorization.
- **Evidence and operations:** add atomic audit/outbox write paths before enabling the first state-changing API.

### 20.2 Proposed migration sequence

| Order | Package | Objects / work | Dependency and exit condition |
|---|---|---|---|
| M00 | Preflight and database foundation | Verify exact approved project identity; schemas/exposure; extensions; database roles/ownership capability; default privileges; migration ledger and backup checkpoint | Must be a newly approved independent Zoon project. Never infer target from local CLI link or environment defaults |
| M01 | Durable identity subject and profile | Create `zoon_identity_subjects` first with stable `subject_id` and nullable unique `auth_user_id` FK to this project's `auth.users(id) ON DELETE SET NULL`; then `zoon_user_profiles` keyed by `subject_id` | Membership history must survive Auth account deletion; no Remony/Auth cross-reference |
| M02 | Organization root | `zoon_organizations`, canonical normalized slug, lifecycle/status and row version | No FK to an owner membership; avoids organization↔membership circular dependency |
| M03 | Organization membership | `zoon_organization_memberships`, FK to `zoon_organizations` and durable `zoon_identity_subjects.subject_id`, lifecycle generation, status/version and organization/subject uniqueness rules | Depends on M01/M02; retain revoked generations rather than hard-delete |
| M04 | Project root | `zoon_projects`, organization ownership composite key, slug, `description`, `metadata_version`, timestamps | Depends on M02; metadata version must match I45 optimistic concurrency contract |
| M05 | Project membership | `zoon_project_memberships`, composite FK to project+organization and exact organization-membership generation+organization+subject_id | Depends on M03 and M04; proves project and parent membership belong to same organization and durable subject |
| M06 | Permission catalogue | `zoon_roles`, `zoon_permissions`, `zoon_role_permissions`; stable keys, scope compatibility, immutable published versions and checksums | Independent of membership rows; seed only the minimum reviewed B2.1 permissions |
| M07 | Scoped role assignments | `zoon_organization_membership_roles`, `zoon_project_membership_roles`; assignment generations, lifecycle/version and composite FKs | Depends on M03/M05 and M06; reserve owner role key and prohibit client/direct assignment |
| M08 | Invitations and ownership transfer requests | `zoon_organization_invitations`; if accepted by review, a separate `zoon_organization_ownership_transfers` request record with initiator/successor membership generations, status/version/expiry/approvals | Depends on M03 and M07. Invitation is not membership; transfer request is not effective ownership until the controlled acceptance command commits |
| M09 | Evidence and event delivery | Authorization decision evidence, business/security mutation audit, operator audit boundary, transactional outbox; optional consumer inbox only when a first consumer is in scope | Keep audit/outbox independent of mutable business-row deletion; no cascading FKs from users/orgs/projects/memberships |
| M10 | Controlled command layer | Organization creation/bootstrap, invitation acceptance, membership/role changes, owner transfer/revocation, project metadata update; fixed search_path and least-privilege function ownership | Depends on all relevant tables and evidence. Mutation + audit + outbox in one transaction; direct table DML denied to client roles |
| M11 | RLS, grants and API exposure | Enable RLS, explicit revoke/grant matrix, policies, schema exposure review, function EXECUTE grants, service-role bypass tests | Apply and verify table-by-table; no assumption that RLS alone blocks service-role or privileged access |
| M12 | Verification and release gate | Two-organization/two-project negative tests, concurrency/rollback tests, Auth isolation, role-scope tests, exact migration replay, backup/restore rehearsal and catalog diff | B2 acceptance evidence; only then may B3 implementation begin |

M06 may be created before M03/M04 if the migration plan benefits from independent catalogue seeding; the table above places it after core membership roots for readability, not because it has an FK dependency on them. M09 must be available before M10 enables any mutation command.

### 20.3 Circular dependency resolution and bootstrap

Do **not** add `owner_membership_id` to `zoon_organizations` as a second authoritative owner pointer. Do not add an FK from organizations to membership while membership already references organizations. The canonical owner is the reserved organization-scoped role assignment.

First organization bootstrap is a controlled transaction:
1. Verify the authenticated Zoon Auth subject and bootstrap eligibility.
2. Insert organization root.
3. Insert the first ACTIVE organization membership generation for the creator.
4. Insert the reserved owner-role assignment for that exact membership generation.
5. Insert business/security audit and outbox evidence.
6. Commit all or none.

No other session can observe a committed organization without its first owner. If any step fails, the organization creation rolls back. The bootstrap command is server-only and granted only to the approved execution role; public signup must never self-create a platform operator.

Ownership transfer request records, if adopted, are workflow evidence only. The actual owner-role change remains a single serialized command under the organization-row lock described in Section 19. Never treat a PENDING transfer row as authority.

### 20.4 Constraint and index staging

- Create primary keys and essential non-deferrable FKs with their tables; use named composite unique constraints for referenced key tuples.
- Add partial unique indexes for one current organization membership generation, one pending invitation per normalized organization/email, and one current role assignment per exact membership/role version as approved by the lifecycle predicates.
- Add indexes on referencing FK columns and common authorization lookup paths; do not assume PostgreSQL automatically indexes FK child columns.
- Add check constraints for row-local invariants (valid status values, positive versions, coherent timestamps); do not use CHECK for cross-row last-owner counts.
- Use NOT VALID then VALIDATE CONSTRAINT only where a reviewed backfill/large-table rollout requires staged validation. New empty B2.1 tables should normally receive fully validated constraints immediately.
- Keep immutable role/permission catalogue release data separate from mutable assignment state.
- No cascade delete for memberships, role assignments, audit, invitations or outbox where it would erase security history. Use explicit lifecycle commands and retention policy.

### 20.5 Supabase-specific implementation gate

Before approving M00/M10/M11, verify in the actual independent project:
- which roles can be created/altered and who owns schemas/functions;
- whether a dedicated NOLOGIN function-owner role can safely own SECURITY DEFINER functions;
- default privileges and PostgREST exposed schemas;
- exact `anon`, `authenticated`, service-role and migration-role grants;
- RLS behavior under each relevant JWT/service context;
- whether the chosen command boundary can prevent direct owner-role writes by every ordinary application path.

If Supabase's managed-role limitations prevent the proposed dedicated function owner, do not silently fall back to a broad service-role function. Rework the command boundary and document the residual privileged trust boundary before B2 approval.

### 20.6 Review disposition

- **DOCUMENTED recommendation:** M00–M12 dependency order, with table creation separated from command activation and RLS/grant verification.
- **DOCUMENTED recommendation:** no circular organization-owner FK; first organization + first active membership + owner assignment + audit/outbox are one bootstrap transaction.
- **OPEN:** final names/types/index predicates, whether to include the ownership-transfer request table in B2.1, exact role/function ownership on Supabase, migration rollback strategy and formal approval.
- **B0-04 remains OPEN. B1/B2 remain BLOCKED.** No SQL, migration, database, connection, runtime code or test execution was performed.


## 24. Physical identity, organization and membership constraints — I39A Section 21

**Status:** DOCUMENTED recommendation; not formal approval and not executable DDL. This section supersedes the earlier direct-auth-FK assumption for durable membership history, pending formal B0-04 review.

### 24.1 Identity boundary correction

The durable Zoon principal must not have the same lifecycle as a login credential. A Supabase Auth account can be disabled, deleted for privacy/legal reasons, or replaced by another authentication provider. Organization membership, role history and audit evidence must not disappear merely because that login account is removed.

**Recommended model:**

- Add `zoon_identity_subjects` as the durable internal principal table. Its primary key is `subject_id uuid`, generated by the trusted server/database.
- Store `auth_user_id uuid NULL UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL` as the current Supabase Auth mapping. A null value means there is no currently linked Supabase login; it does not mean the Zoon subject or its history is deleted.
- `zoon_user_profiles` becomes a one-to-one profile keyed by `subject_id`, referencing `zoon_identity_subjects(subject_id)`; it must not be the durable membership identity and must not force profile deletion when Auth is deleted.
- Organization/project/tenant memberships and role assignments reference `subject_id`, not `auth.users.id`.
- An Auth deletion/detachment workflow must write a security/audit event, invalidate sessions and delegations, revoke or suspend active memberships according to the approved policy, and redact profile PII when required. FK `ON DELETE SET NULL` only detaches the mapping; it does not perform those business actions.
- Never retain email, name, phone, token or other personal data in the durable subject row merely to preserve history. Audit records retain only the minimum pseudonymous subject UUID and approved evidence.

This is a deliberate correction to the earlier M01 shorthand that placed a direct Auth FK on `zoon_user_profiles`. M01 must now create the durable subject foundation and nullable Auth mapping before profiles and memberships. It improves provider portability and account-erasure handling without making the desktop client or customer ERP the identity authority.

### 24.2 `zoon_identity_subjects` — proposed physical contract

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `subject_id` | UUID primary key, trusted server/database generated | Stable internal principal; never accept caller-selected IDs as authority |
| `auth_user_id` | Nullable UUID, unique, FK to this project's `auth.users(id)`, `ON DELETE SET NULL` | One current Auth account maps to at most one subject; Auth deletion preserves the subject |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | UTC instant; server/database generated |
| `auth_linked_at` | Nullable `timestamptz` | Operational evidence of current/previous link establishment; avoid copying Auth profile PII |
| Other fields | Add only for a proven lifecycle requirement | Do not store email as a key, raw credentials, provider tokens or customer payloads |

A nullable unique FK permits multiple detached subjects because PostgreSQL unique constraints allow multiple NULLs. Re-linking an Auth account must be a controlled command that verifies the authenticated subject, prevents account takeover/link hijack, checks uniqueness and writes audit evidence. Do not silently attach an arbitrary existing Auth UUID supplied by a client.

### 24.3 `zoon_organizations` — proposed physical contract

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Stable public/cross-service identifier; generated by trusted server/database |
| `slug` | `text NOT NULL`, canonical lowercase ASCII | Global unique key for routing; keep Unicode in display name, not slug |
| `display_name` | `text NOT NULL` | Human-facing name; not unique and may contain Arabic/Unicode |
| `status` | Controlled text/enum: `ACTIVE`, `SUSPENDED`, `CLOSED` | Organization lifecycle is separate from membership lifecycle |
| `organization_version` | `bigint NOT NULL DEFAULT 1` | Positive CAS/version field for lifecycle and sensitive organization mutations |
| `created_at`, `updated_at` | `timestamptz NOT NULL` | UTC; update only through trusted command |
| `closed_at` | Nullable `timestamptz` | Must agree with CLOSED lifecycle |

**Slug contract:** require length 3–63 and exact pattern `^[a-z0-9]+(-[a-z0-9]+)*$`; store only canonical values and enforce with a database CHECK plus global UNIQUE constraint. Do not rely on application-only lowercasing. Maintain a reserved-slug denylist in the controlled creation command. Keep slug immutable in the first slice; a later rename feature must preserve old aliases/redirects and audit history rather than silently rewriting identifiers.

**Indexes/constraints:** primary key on `id`; unique B-tree on `slug`; CHECK for slug grammar/length, positive version and status/closed_at consistency. Do not add a duplicate index on a UNIQUE/PK key. Child FKs should use `ON DELETE RESTRICT`; organization closure is a lifecycle transition, not a hard DELETE. No `owner_id` column: owner authority remains the reserved organization role assignment defined in Section 19.

### 24.4 `zoon_organization_memberships` — proposed physical contract

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Each admission is a distinct immutable membership generation |
| `organization_id` | UUID NOT NULL FK to organization | `ON DELETE RESTRICT`; organizations are closed, not cascade-deleted |
| `subject_id` | UUID NOT NULL FK to durable identity subject | `ON DELETE RESTRICT`; never directly FK membership to Auth |
| `status` | `ACTIVE`, `SUSPENDED`, `REVOKED` | Invitations remain in the separate invitation table |
| `membership_version` | `bigint NOT NULL DEFAULT 1` | Positive CAS value; increment atomically on every accepted state transition |
| `joined_at` | `timestamptz NOT NULL` | Set on accepted admission |
| `suspended_at`, `revoked_at` | Nullable `timestamptz` | State/timestamp consistency checks |
| `created_at`, `updated_at` | `timestamptz NOT NULL` | UTC; trusted command controls updates |
| actor/reason evidence | Subject UUIDs where applicable; bounded reason code/text under audit policy | Do not trust actor IDs supplied by the caller |

**Required keys and indexes:**

1. PK on `id`.
2. Composite UNIQUE on `(id, organization_id, subject_id)` so downstream project-membership FKs can prove the exact membership generation belongs to the same organization and subject.
3. Partial UNIQUE index on `(organization_id, subject_id)` WHERE status IN (`ACTIVE`, `SUSPENDED`). This prevents two simultaneous current generations while retaining any number of historical REVOKED generations.
4. B-tree index on `(subject_id, status, organization_id)` for the user's organization listing and authorization resolution.
5. B-tree index on `(organization_id, status, created_at)` for organization administration and lifecycle operations. Confirm actual query plans before adding further indexes.

**Lifecycle rules:**

- No membership row is created for a pending invitation.
- Accepting a valid invitation creates a new membership UUID.
- SUSPENDED remains the current generation; it blocks authorization but prevents a second parallel admission.
- REVOKED is terminal. Re-admission creates a new UUID; never reactivate the revoked generation.
- Every transition uses expected `membership_version`, checks current organization status and actor authority, increments version atomically, and writes audit + outbox in the same transaction.
- The partial unique index is the final concurrency guard; application pre-checks alone are insufficient.
- A revoked membership and its role-assignment history are retained under the approved retention policy; no cascading delete.

**CHECK constraints:** positive version; allowed status values; ACTIVE requires `revoked_at IS NULL` and `suspended_at IS NULL`; SUSPENDED requires `suspended_at IS NOT NULL` and `revoked_at IS NULL`; REVOKED requires `revoked_at IS NOT NULL`. Define whether `suspended_at` is cleared on reinstatement to ACTIVE or whether a separate transition-history table is authoritative. Recommendation: use a dedicated append-only membership transition/audit event as the complete history; keep current-row timestamps as current-state convenience only.

### 24.5 Referential integrity and deletion behavior

- Organization FK: RESTRICT; use CLOSED lifecycle and a controlled retention/offboarding workflow.
- Membership `subject_id` FK: RESTRICT to `zoon_identity_subjects`; preserve the pseudonymous principal while membership evidence exists.
- Auth mapping FK: SET NULL; account deletion must not cascade to subject, profile history, memberships or audit.
- Profile FK: RESTRICT to subject; erase/redact personal profile attributes through a controlled privacy workflow, not by deleting the durable subject.
- Audit/outbox: do not add cascading FKs to mutable organization, membership, profile or Auth rows. Preserve stable UUID snapshots and approved minimal metadata.
- Account deletion does not automatically decide business access policy. The controlled account-offboarding command must revoke sessions/delegations and suspend or revoke memberships before/with Auth detachment, atomically where the architecture permits; the database FK action alone is not sufficient.

### 24.6 Open design decisions before executable DDL

- [ ] Approve the durable subject model and revise M01 dependency order.
- [ ] Define Auth account unlink/relink, account deletion, legal erasure and membership offboarding semantics.
- [ ] Define whether identity subject creation is coupled to first Auth signup or created only through a verified server-side onboarding command.
- [ ] Freeze exact timestamp/state CHECKs and whether transition history needs a dedicated table beyond audit.
- [ ] Validate Supabase Auth FK behavior and deletion semantics on the approved independent project.
- [ ] Confirm query-driven indexes with representative EXPLAIN plans after B1/B2.
- [ ] Formal owner/security approval; no DDL until B0 closes and B1 is explicitly approved.

### 24.7 Review checkpoint

- **DOCUMENTED:** stable internal subject, nullable unique Auth mapping with SET NULL, organization UUID/slug/lifecycle contract, membership generations, composite key and partial uniqueness.
- **OPEN:** formal approval, exact DDL, Auth unlink/erasure policy, transition-history decision, query-plan validation and live negative/concurrency tests.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. This section is design documentation only; no SQL, database, Auth user, connection, runtime code or test was changed/executed.


## 25. Physical project and project-membership constraints — I39A Section 22

**Status:** DOCUMENTED recommendation; exact DDL and formal approval remain open. This section applies the durable `subject_id` correction from Section 28 to the Developer Platform project boundary.

### 25.1 `zoon_projects` — proposed physical contract

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Stable project identifier; trusted server/database generated |
| `organization_id` | UUID NOT NULL | Owning publisher organization; never caller-authoritative |
| `slug` | Canonical lowercase ASCII text | Unique within the owning organization, not globally |
| `display_name` | Text NOT NULL | Human-facing project name; Unicode allowed |
| `description` | Nullable text | Required by the I45 metadata-update contract; bounded length at API boundary |
| `status` | Controlled lifecycle: `ACTIVE`, `SUSPENDED`, `ARCHIVED` | Archived is terminal in the first slice; suspended blocks execution without deleting history |
| `metadata_version` | `bigint NOT NULL DEFAULT 1` | Required optimistic concurrency/CAS token for safe metadata updates |
| `created_by_subject_id` | UUID FK to durable subject | Audit/creator attribution; not an owner or permission grant |
| timestamps | `created_at`, `updated_at` as `timestamptz`; optional `archived_at` | UTC; updated only through trusted commands |

**Keys and checks:**

1. PK on `id`.
2. Composite UNIQUE on `(id, organization_id)` for project-membership and tenant-provisioning FKs.
3. UNIQUE on `(organization_id, slug)`; the same slug may exist in two different organizations.
4. CHECK on slug grammar/length using the same canonical lowercase ASCII rule as organization slugs; uniqueness is scoped to organization.
5. CHECK `metadata_version > 0`; enforce status/archived_at consistency.
6. FK `organization_id → zoon_organizations.id ON DELETE RESTRICT`.
7. FK `created_by_subject_id → zoon_identity_subjects.subject_id ON DELETE RESTRICT` where creator attribution is required; bootstrap/system creation may use a separately modeled system actor, not a fake human subject.

A project is not a tenant and does not own customer operational records. Project archive/suspension must not cascade-delete published artifacts, workflow versions, audit, customer tenant or connector history. Those domains apply their own lifecycle and retention rules.

### 25.2 `zoon_project_memberships` — proposed physical contract

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Immutable project-membership generation |
| `project_id`, `organization_id` | UUID NOT NULL pair | Composite FK proves project belongs to the same organization |
| `organization_membership_id` | UUID NOT NULL | References exact organization-membership generation |
| `subject_id` | UUID NOT NULL | Must match the subject on that exact organization-membership generation |
| `status` | `ACTIVE`, `SUSPENDED`, `REVOKED` | Project-scoped lifecycle, independent but subordinate to organization membership |
| `membership_version` | `bigint NOT NULL DEFAULT 1` | Positive CAS token for project-membership transitions |
| timestamps | `joined_at`, `suspended_at`, `revoked_at`, `created_at`, `updated_at` | UTC; consistency checks mirror organization membership |

**Required keys and indexes:**

1. PK on `id`.
2. Composite FK `(project_id, organization_id) → zoon_projects(id, organization_id)`.
3. Composite FK `(organization_membership_id, organization_id, subject_id) → zoon_organization_memberships(id, organization_id, subject_id)`.
4. Composite UNIQUE on `(id, project_id, organization_id, subject_id)` so project role assignments can reference the exact generation and scope.
5. Partial UNIQUE index on `(project_id, subject_id)` WHERE status IN (`ACTIVE`, `SUSPENDED`); historical revoked generations remain.
6. B-tree index on `(subject_id, status, project_id)` for a user's project resolution.
7. B-tree index on `(project_id, status, created_at)` for project administration.

The two composite FKs are mandatory: separate single-column FKs would not prove that the project, organization, organization-membership generation and subject all belong together.

### 25.3 Parent-state and lifecycle rules

- A project membership may be created only when the project is ACTIVE and the exact parent organization membership is ACTIVE.
- If the organization membership becomes SUSPENDED or REVOKED, all dependent project memberships must be suspended/revoked through one controlled transactional command; runtime must still revalidate parent state as defense in depth.
- Suspending a project membership blocks project-scoped permissions but does not suspend the user's organization membership or other project memberships.
- Revocation is terminal for that generation; re-admission creates a new project-membership UUID.
- A project being SUSPENDED or ARCHIVED blocks new project membership and execution. Archive is not a cascade delete.
- Every transition uses expected version, actor authorization, reason/idempotency, audit and outbox in the same transaction.
- Project role assignments reference the exact project-membership generation; they must not reference only `project_id + subject_id` and accidentally survive a re-admission.

### 25.4 Open design decisions before DDL

- [ ] Confirm exact project display-name and description column names/length limits against I45 API contract.
- [ ] Approve project status transitions, especially whether ARCHIVED is terminal and whether restore is allowed.
- [ ] Freeze composite FK/UNIQUE names and partial-index predicates.
- [ ] Define atomic fan-out behavior when an organization membership is suspended/revoked; bound large-organization work without leaving effective access active.
- [ ] Confirm creator attribution for system/bootstrap-created projects.
- [ ] Validate representative query plans and index necessity after B1/B2.
- [ ] Formal owner/security approval; no DDL until B0 closes and B1 is explicitly approved.

### 25.5 Review checkpoint

- **DOCUMENTED:** project organization ownership, metadata_version, per-organization slug uniqueness, exact project-membership composite FKs, generation semantics and parent-state rules.
- **OPEN:** exact I45 column parity, status/restore policy, cascade/fan-out command design, DDL/index freeze and formal approval.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. No SQL, database, migration, runtime code or test was changed/executed.


## 26. Physical role catalogue, permissions and scoped assignments — I39A Section 23

**Status:** DOCUMENTED recommendation; exact DDL, policy matrix and formal approval remain open. This section extends the separate organization/project assignment model in Sections 18–19 and the durable `subject_id` identity model in Section 21.

### 26.1 Governing authorization rules

1. **A role is not an identity and is not a membership.** A role version is a reusable bundle of permission keys. A role assignment attaches one exact immutable role version to one exact membership generation and scope.
2. **No implicit scope inheritance.** Organization membership does not imply project membership. An organization role does not silently become a project role. A project role does not authorize another project. Developer Platform roles do not become Business Domain customer-user roles.
3. **No platform elevation through tenant tables.** Platform Operator access is a separate privileged identity/assignment boundary with separate bootstrap, MFA, approval and audit controls. It is not represented by assigning an organization or project role.
4. **No direct user-permission grants in the first slice.** Do not bypass the reviewed role catalogue with ad-hoc permission rows, wildcard grants or client-supplied permission arrays.
5. **Authorization is conjunctive.** A request must pass authenticated-subject resolution, active subject/Auth link, active organization, active exact organization membership, active project and exact project membership when project-scoped, active role assignment, usable role version, and the requested permission/scope check. Any failed parent condition denies access.
6. **Default deny.** Unknown permission keys, unknown scopes, missing assignments, stale versions and ambiguous scope resolution deny.
7. **Management authority is explicit.** An organization-level permission may manage a child project only when a named organization-scope permission explicitly describes that management action and the policy checks the same owning organization. This is not automatic inheritance of the organization's roles into project execution permissions.

### 26.2 `zoon_permissions` — canonical permission catalogue

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Stable catalogue row identifier |
| `permission_key` | Canonical lowercase dotted text, e.g. `organization.members.invite` | Stable machine key; unique and never repurposed |
| `scope_type` | `PLATFORM`, `ORGANIZATION`, `PROJECT` | Permission is valid in one explicit scope class |
| `resource_key`, `action_key` | Bounded canonical text | Machine-readable resource/action; avoid ambiguous free-form strings |
| `description` | Text | Human explanation only; never authorization input |
| `permission_version` | Positive integer | Immutable version within permission_key + scope_type |
| `catalog_version` | Positive integer or bigint | Controlled catalogue release marker |
| `status` | `ACTIVE`, `DEPRECATED`, `RETIRED` | Retired permission always denies; deprecation blocks new role-version publication unless explicitly approved |

**Keys/checks/indexes:**

- PK on `id`; UNIQUE on `permission_key`.
- UNIQUE on `(id, scope_type)` to support scope-safe composite FKs from role-permission rows.
- UNIQUE on `(permission_key, scope_type, permission_version)`; each semantic change creates a new permission version/key as appropriate.
- CHECK on allowed `scope_type`, key grammar/length and positive `catalog_version`.
- Index on `(scope_type, status)` only if catalogue filtering/query plans require it; the unique permission key is the primary lookup path.
- Permission keys are never silently renamed or reused for a different semantic meaning. A breaking semantic change creates a new key; the old key is deprecated/retired with an explicit compatibility/migration record.

### 26.3 `zoon_roles` — immutable role-version catalogue

Treat each published role version as a distinct immutable row. Do not mutate the permission bundle behind an already assigned role.

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `id` | UUID primary key | Identifies one exact role version |
| `role_key` | Canonical stable text | Stable logical role family, e.g. `organization_admin`, `project_builder`; not an authorization grant by itself |
| `role_version` | Positive integer | Monotonic version within role_key |
| `scope_type` | `ORGANIZATION` or `PROJECT` in this table | Platform roles stay outside this tenant role catalogue |
| `display_name`, `description` | Text | Presentation only |
| `status` | `DRAFT`, `PUBLISHED`, `DEPRECATED`, `RETIRED` | Only PUBLISHED can receive new assignments; DEPRECATED preserves existing pinned assignments; RETIRED denies them |
| `definition_checksum` | Fixed-length digest text/bytes | Detects accidental mutation of a published permission bundle |
| `published_at`, `created_at` | `timestamptz` | Publication and creation evidence |
| `created_by_subject_id` | Nullable UUID to durable subject where a human created it | System/bootstrap creation must use an explicit system actor, not a fabricated user |

**Keys/checks/indexes:**

- PK on `id`.
- UNIQUE on `(role_key, scope_type, role_version)`; this preserves the existing Section 18 identity contract.
- UNIQUE on `(id, scope_type)` for assignment and role-permission composite FKs.
- CHECK on positive version, allowed scope and valid status/publication timestamp combination.
- Index on `(scope_type, status, role_key)` for role selection and administrative catalogue views.
- Published rows and their permission links are immutable to ordinary application roles. A controlled publication command validates the bundle, computes the checksum, writes audit evidence and transitions DRAFT → PUBLISHED atomically.
- New semantics create a new `role_version`; never edit a published row in place. DEPRECATED means no new grants but existing assignments continue only while policy allows. RETIRED is an explicit deny for all assignments pinned to that version and requires audited migration/revocation planning.

### 26.4 `zoon_role_permissions` — exact role bundle

| Element | Recommendation | Constraint / rationale |
|---|---|---|
| `role_id` | UUID NOT NULL | Exact role-version row |
| `role_scope_type` | Same scope type as role | Included to enforce scope-compatible composite FK |
| `permission_id` | UUID NOT NULL | Canonical permission |
| `permission_scope_type` | Same scope type as permission | Included to enforce scope-compatible composite FK |
| `created_at` | `timestamptz NOT NULL` | Publication evidence |

**Required constraints:**

- Composite PK/UNIQUE on `(role_id, permission_id)`; no duplicate permission in a role bundle.
- Composite FK `(role_id, role_scope_type) → zoon_roles(id, scope_type)`.
- Composite FK `(permission_id, permission_scope_type) → zoon_permissions(id, scope_type)`; permission_id identifies one exact permission-version row.
- CHECK `role_scope_type = permission_scope_type`; prevents an organization role from containing a project or platform permission and vice versa.
- No wildcard permission keys and no free-form JSON permission arrays.
- A role bundle is frozen once its role version is PUBLISHED. Bundle changes require a new role version and checksum.

### 26.5 Assignment tables and scope enforcement

Keep the two assignment tables already defined; do not replace them with a polymorphic `scope_id` table.

**`zoon_organization_membership_roles`:**

- References the exact organization-membership generation and its `subject_id`/organization composite identity.
- References `zoon_roles(id, scope_type)` with required scope `ORGANIZATION`.
- Assignment lifecycle/version is independent: `ACTIVE`, `REVOKED`, `EXPIRED`; positive `assignment_version`.
- Store verified grant/revoke/approval actor `subject_id`s, reason, timestamps, expiry and idempotency/correlation references; reference the exact role-version row.
- A partial unique index prevents duplicate current assignment of the same role version to the same membership generation.
- Use a composite FK to the exact organization-membership generation and subject; do not store a caller-authoritative user_id.
- No assignment can be granted to a suspended/revoked membership or by an actor whose own active organization-scoped authority/grant ceiling is insufficient.
- The reserved `organization.owner` role is excluded from generic grant/revoke APIs; ownership commands must preserve the last-active-owner invariant atomically.

**`zoon_project_membership_roles`:**

- References the exact project-membership generation, project, organization and `subject_id` through composite FKs.
- References `zoon_roles(id, scope_type)` with required scope `PROJECT`.
- Assignment lifecycle/version is independent: `ACTIVE`, `REVOKED`, `EXPIRED`; positive `assignment_version`.
- A partial unique index prevents duplicate current assignment of the same role version to the same project-membership generation.
- Use a composite FK to the exact project-membership generation, project, organization and subject; do not store a caller-authoritative user_id.
- No project role can be granted through an organization-membership-only API or to a project membership whose parent organization membership is inactive.
- A project role cannot grant Platform Operator or Business Domain tenant/customer permissions.

**Both tables:**

- Store `granted_by_subject_id`, `granted_at`, `revoked_by_subject_id`, `revoked_at`, bounded `reason_code`, `assignment_version`, and idempotency/correlation reference as required by the command/audit contract.
- Enforce FK to the exact immutable role-version row, not merely `role_key`; role upgrades are explicit migrations.
- Use CAS on `assignment_version`; grant/revoke commands re-check actor's current authority and grant ceiling inside the same transaction.
- No self-promotion, no caller-supplied actor identity, no direct client DML and no cascade deletion.
- Assignment history is retained. Regrant after revocation creates a new assignment generation/UUID; never reactivate the old row.

### 26.6 Runtime authorization algorithm

For a project-scoped action, the authorization service must resolve and verify in this order:

1. Resolve authenticated Auth account to exactly one durable `subject_id`; reject missing, detached, ambiguous or disabled identity.
2. Verify organization is ACTIVE and the exact organization-membership generation for that subject is ACTIVE.
3. Verify project is ACTIVE and belongs to that organization.
4. Verify exact project-membership generation is ACTIVE and references that same organization membership and subject.
5. Load ACTIVE assignment rows attached to that exact project-membership generation.
6. Load each pinned role version; reject RETIRED versions and reject any role/permission scope mismatch.
7. Resolve the exact permission key and check it is ACTIVE and PROJECT-scoped.
8. Evaluate explicit contextual conditions (resource belongs to same project/organization, approval state, capability grant, delegation expiry, policy version).
9. Record the authorization decision with actor/subject, action, resource, scope, outcome, reason code, policy/role version and correlation ID, without logging secrets or customer payloads.

For organization-level actions, use the organization membership and organization role assignments only. A project membership is not required unless the permission/resource policy explicitly requires project scope. For Platform Operator actions, use the separate operator boundary; never fall back to organization/project roles.

### 26.7 Versioning and emergency revocation

- Published role versions are immutable. Adding/removing a permission creates a new version and new checksum.
- Existing assignments remain pinned to the old version until a controlled migration explicitly moves them to the new version; never silently reinterpret them.
- DEPRECATED blocks new assignments but does not by itself revoke existing access.
- RETIRED immediately denies authorization for the pinned version. This is the emergency/withdrawal control and must be audited, approved and followed by assignment migration/revocation.
- Permission retirement is distinct from role retirement; a RETIRED permission always denies even if an old role version still references it.
- Session/token claims must not be treated as the sole source of truth for role membership. Revalidate assignment/membership versions at authorization boundaries and use bounded caching with invalidation/version checks.
- A role-version migration must be idempotent, scoped, concurrency-safe, auditable and reversible only through a separately approved compensating migration; do not rewrite audit history.

### 26.8 Minimum permission families — catalog seed candidates, not final grants

Seed only permission keys justified by implemented commands and UI/API needs. Candidate families for review:

- Organization administration: `organization.profile.read/update`, `organization.members.read/invite/suspend/revoke`, `organization.roles.read/grant/revoke`, `organization.projects.create/read/manage`.
- Project administration: `project.read/update/archive`, `project.members.read/invite/suspend/revoke`, `project.roles.read/grant/revoke`.
- Developer Platform: separate project-scoped permissions for `agents`, `skills`, `tools`, `workflows`, `swarms`, `executions`, `secrets` and `releases`, with action-level distinctions (read/create/update/publish/execute/approve).
- Business Domain: do not seed tenant/customer permissions into the Developer organization role catalogue. Business Domain customer-user, connector, data-access, approval and digital-worker capabilities require their own tenant-scoped authorization model and explicit capability grants.
- Platform operations: excluded from these tenant role tables; separate operator control plane.

Do not create a generic `admin.*` wildcard. Avoid granting `execute`, `approve`, `publish`, `manage_secrets` or connector/data access merely because a user is an organization or project administrator. Each is a separately reviewed permission.

### 26.9 Open design decisions before executable DDL

- [ ] Confirm whether custom organization-defined roles are in B2.1 or deferred; recommendation: system-defined immutable roles only in the minimum slice.
- [ ] Approve exact role/permission key grammar, scope enum and permission family matrix against implemented APIs/UI.
- [ ] Define role-version retirement authority, emergency approval and migration process.
- [ ] Define exact assignment-generation schema, uniqueness predicates and idempotency key retention.
- [ ] Define Platform Operator table/control-plane boundary and bootstrap references without reusing tenant assignment tables.
- [ ] Define Business Domain tenant/capability policy tables separately; do not overload Developer roles.
- [ ] Verify database constraints/RLS cannot be bypassed by client-facing grants; test SECURITY DEFINER and role ownership capabilities on the approved project.
- [ ] Formal owner/security approval; no DDL until B0 closes and B1 is explicitly approved.

### 26.10 Review checkpoint

- **DOCUMENTED:** explicit scope separation, immutable role versions, permission catalogue, scope-safe role-permission links, separate organization/project assignments, default-deny authorization algorithm and emergency retirement behavior.
- **OPEN:** final permission matrix, custom-role scope, platform operator schema, Business Domain tenant policy, exact DDL/indexes and security/concurrency tests.
- **B0-04:** OPEN. **B1/B2:** BLOCKED. This is design documentation only; no SQL, database, migration, runtime code or test was changed/executed.


## 27. Superseding correction — Customer Tenant owner vs Publisher/Integrator

**Decision source:** docs/ZOON_TENANT_OWNERSHIP_AND_PROVIDER_RELATIONSHIP_DECISION_V1.md (2026-12-08).

The earlier wording in Sections 9–10 that ties the Tenant owner and its provisioning project to the same organization must not be used for the publisher-to-customer product lifecycle. It conflates customer ownership with the developer/provider relationship.

The corrected rule is:

1. A customer Business Domain Tenant is owned by an organization whose organization_type is CUSTOMER.
2. A Publisher or Integrator Project remains owned by its Developer Organization (FREELANCER or DEVELOPER_COMPANY).
3. A provider project may be related to a customer tenant through a separate customer-owned provider relationship. The customer may have multiple publishers, integrators or support providers.
4. The provider relationship does not create tenant membership, customer data access, connector access or business-action authority.
5. Any support/deployment access requires a separate purpose-bound, resource-scoped, time-limited governance delegation approved by the customer.
6. Customer acceptance, commercial entitlement, tenant membership, provider relationship, connector grant and support delegation remain independent records and decisions.

For the current identity schema, identity.tenants.organization_id is interpreted as the owning Customer Organization for customer tenants. identity.tenant_memberships must bind customer members to the same owning organization. No tenant data was present at the time this correction was made, so no data migration is planned. Any future schema refinement must be delivered through a reviewed forward migration; do not change the live table ad hoc.

The composite relationship proposed in the earlier text between Tenant owner organization and provisioning project is superseded. A future customer.tenant_provider_relationships model must carry both customer tenant/owner scope and provider project/provider organization scope, with composite foreign keys on each side. This is a relationship record, not an authorization grant.

This correction supersedes only the conflicting Tenant-owner/provider-project statements in Sections 9–10. Other I39A identity boundary decisions remain in force unless separately superseded.


## 28. Post-B1 reconciliation — the independent ZOON database and Identity migrations now exist

**Review date:** 2026-12-08  
**Controlling live-state record:** docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md and docs/ZOON_IDENTITY_SCHEMA_RECONCILIATION_AND_NEXT_MIGRATION_PLAN.md.

Sections 1–8 and the earlier proposed B2.1 table inventory were written before the independent ZOON project was created and before migrations 001–005 were applied. Their statements that no independent project/database exists and that the first B2.1 schema should create new identity tables with zoon_ prefixes are historical proposals. They must not be followed literally now.

### 21.1 Verified current baseline

The independent project is active on PostgreSQL 17. Its migration ledger contains 001–005. The private schemas contain 19 tables in identity and one table in internal. The other domain schemas exist but do not yet contain domain tables. Migration 006 remains a Git proposal and is not applied. The first Platform Owner bootstrap has already been executed and must never be repeated.

### 21.2 No parallel identity model

**Do not create proposed duplicate zoon_-prefixed identity tables.** The live identity.* model is now canonical unless a specific defect is proven and corrected by a reviewed forward migration.

Map the earlier conceptual B2.1 inventory to the live schema as follows:

| Earlier conceptual entity | Current canonical live object |
|---|---|
| Identity subject | identity.users + identity.auth_identities |
| User profile | identity.user_profiles |
| Organization | identity.organizations |
| Organization membership | identity.organization_memberships |
| Project | identity.projects |
| Project membership | identity.project_memberships |
| Organization role | identity.organization_roles |
| Platform role | identity.platform_roles |
| Permission catalogue | identity.permission_catalog |
| Organization role permissions | identity.role_permissions |
| Platform role permissions | identity.platform_role_permissions |
| Organization membership role assignment | identity.membership_role_assignments |
| Platform role assignment | identity.platform_role_assignments |
| Organization invitation | identity.organization_invitations |
| Customer tenant | identity.tenants |
| Tenant membership | identity.tenant_memberships |
| Workload/service principal | identity.service_principals |
| First-owner bootstrap evidence | internal.platform_owner_bootstrap_events |

This mapping is conceptual; it does not assert that every proposed lifecycle/version/audit feature is already implemented in the live tables. Gaps are handled through targeted additive/forward migrations, not a second identity system.

### 21.3 Updated migration rule

- Preserve migration history 001–005 exactly; never rewrite applied migrations.
- Do not replay the old B2.1 package against the live project.
- Any identity correction must be a new forward migration after a precise contract review.
- The next identity/runtime work is to complete trusted Auth-to-canonical-user resolution, organization/project/tenant membership resolution, exact permission evaluation and request-bound ExecutionContext.
- Migration 006 must be reviewed against the actual runtime connection and credential architecture; it is not a ready-to-use database login.
- Tenant ownership follows the correction in Section 27 and the separate TEN-OWN-01 decision: identity.tenants.organization_id is the Customer Organization owner, while provider projects are recorded separately.

### 21.4 Gate status correction

B0 was closed for controlled build execution, and the independent project was created. This does not mean application runtime, RLS adversarial tests, backup/restore, all B0 follow-ups or production readiness are complete. Historical B0/B1 statements in this document and older D76/D71 records are superseded by the 2026-12-08 database blueprint for current project state and execution order.

This reconciliation supersedes only the pre-creation project-status and duplicate B2.1 identity-table proposals. All useful security and relational design findings remain applicable where they do not conflict with the live schema and the later ownership correction.


## 29. Global supersession rule for pre-creation B2.1 physical DDL proposals

The independent ZOON database now has an applied Identity schema. Therefore, all earlier I39A sections that propose creating a parallel B2.1 identity model with tables named zoon_identity_subjects, zoon_organizations, zoon_projects, zoon_organization_memberships, zoon_project_memberships, zoon_roles, zoon_permissions, zoon_role_permissions, zoon_organization_membership_roles, zoon_organization_invitations, zoon_tenants or zoon_tenant_memberships are **design history only and are not executable instructions**.

This includes later detailed project and project-membership proposals in Sections 24–26 and any migration sequence whose object list assumes those duplicate identity tables. Their useful constraints and threat controls may be retained as design requirements, but they must be mapped onto the live identity.* tables and verified against their actual columns, constraints and lifecycle.

Controlling rules:
1. identity.users + identity.auth_identities remain the canonical human identity model.
2. identity.organizations, organization_memberships, organization_roles, projects, project_memberships, tenants and tenant_memberships remain the canonical existing objects.
3. Existing platform role, permission, invitation, service-principal and bootstrap tables remain canonical.
4. Do not create a second identity schema or duplicate identity entities under zoon_* names.
5. New domain data belongs in the already-created domain schemas (platform, developer, connect, customer, chat, execution, memory, governance, billing) according to the ownership map in the current database blueprint.
6. Where a live identity table lacks a required version, lifecycle or metadata attribute, first prove the runtime contract and then add a narrow forward migration; never rewrite applied migrations or replay a pre-creation schema package.
7. Migration 006 remains unapplied until the dedicated runtime principal, credential source, query boundary and operational secret configuration are approved.

The conceptual security recommendations in I39A remain useful where compatible: composite FKs, explicit lifecycle transitions, CAS/version checks, immutable audit evidence, transactional outbox, last-owner serialization, scope-specific role assignments, and negative cross-tenant tests. They are requirements to reconcile, not a license to reproduce the old table inventory.

For current project state and migration order, this Section 26 is subordinate only to the newer live-state and execution baseline in docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md and docs/ZOON_IDENTITY_SCHEMA_RECONCILIATION_AND_NEXT_MIGRATION_PLAN.md. This rule prevents a future engineer or automation from executing obsolete B2.1 SQL against the already initialized ZOON database.
