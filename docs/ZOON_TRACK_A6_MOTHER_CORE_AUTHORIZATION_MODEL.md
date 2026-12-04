# ZOON TRACK A6 — MOTHER CORE OPERATOR AUTHORIZATION MODEL

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: **Design-only authorization contract — pending product/security approval**
- Scope: Mother Core operator identity, action permissions, resource scope, elevation, audit, and server API authorization
- Safety boundary: No database schema, migration, Supabase project, environment, secret, production, deployment, or merge changes

## 1. Executive decision

Mother Core must use a dedicated **platform-operator authorization model**. A verified Zoon Auth user is an authenticated identity, not automatically a Mother Core operator. An active legacy `admins` row is not sufficient evidence of permission for every Mother Core action.

Authorization is evaluated as:

`verified identity + active operator assignment + explicit permission grant + matching resource scope + policy constraints + (when required) approval/elevation`

Every element is mandatory. Missing, stale, ambiguous, unavailable, or conflicting evidence results in denial. Client-supplied actor IDs, role names, permission arrays, organization IDs, project IDs, or scope claims are selectors at most; they never establish authority.

The A5 browser read/write containment remains in force until server-side APIs implement this contract and are independently tested.

## 2. Security principals and trust boundaries

### 2.1 Principal types

| Principal | Meaning | May authorize Mother Core? |
|---|---|---|
| Zoon Auth user | Identity verified against the independent Zoon Auth project | No, identity only |
| Platform operator | User with an active, server-managed operator assignment | Only through explicit grants |
| Developer organization member | Member of a Developer customer organization/project | No implicit Mother Core authority |
| Business customer user | User of a Business Domain customer tenant | No |
| Desktop device | Cryptographically enrolled installation/device identity | No; device trust is not human operator authority |
| Service workload | Authenticated backend workload with a narrowly scoped workload identity | Only for explicitly assigned machine permissions |

### 2.2 Non-negotiable rules

1. Never accept `actor_id`, `user_id`, `role`, `permissions`, `is_admin`, or `scope` from the request body or headers as authority.
2. Resolve the actor only from a verified Zoon Auth session/token.
3. Resolve operator assignment and grants from server-controlled records in the independent Zoon control plane.
4. Do not infer Mother Core privilege from Developer organization OWNER/ADMIN, Business tenant roles, email domain, user metadata, or a legacy admin flag.
5. Do not use the Remony project, its users, keys, tables, or memberships as Zoon authority.
6. Do not let a service-role client bypass application authorization. Service role is a database capability, not a human authorization policy.
7. Keep read and write permissions separate. Read access is not implied by write access, and vice versa.
8. Every authorization decision is deny-by-default and resource-scoped.
9. A database error, missing policy record, duplicate active assignment, unknown permission, or unrecognized resource type must fail closed.
10. Test-only identity shortcuts must be impossible in production builds/configuration.

## 3. Permission model

Use **permission grants** as the runtime authority. Roles are manageable bundles/templates that assign permissions and scope constraints; handlers must not implement ad-hoc role-name checks.

### 3.1 Permission catalogue

Permission identifiers are stable API contracts. The list below is the initial minimum set; adding a permission requires a documented owner, resource type, risk tier, and tests.

| Domain | Permission | Risk |
|---|---|---|
| Operators | `mother_core.operators.read` | High |
| Operators | `mother_core.operators.invite` | Critical |
| Operators | `mother_core.operators.update` | Critical |
| Operators | `mother_core.operators.suspend` | Critical |
| Operators | `mother_core.operator_grants.read` | Critical |
| Operators | `mother_core.operator_grants.assign` | Critical |
| Operators | `mother_core.operator_grants.revoke` | Critical |
| Developers | `mother_core.developers.read` | Medium |
| Developers | `mother_core.developers.create` | High |
| Developers | `mother_core.developers.status.update` | High |
| Licensing | `mother_core.licenses.read` | Medium |
| Licensing | `mother_core.licenses.status.update` | High |
| Entitlements | `mother_core.entitlements.read` | Medium |
| Entitlements | `mother_core.entitlements.update` | High |
| Approvals | `mother_core.approvals.read` | Medium |
| Approvals | `mother_core.approvals.decide` | Critical |
| Artifacts | `mother_core.artifacts.read` | Medium |
| Artifacts | `mother_core.artifacts.publish` | Critical |
| Artifacts | `mother_core.artifacts.governance.update` | Critical |
| Deployments | `mother_core.deployments.read` | Medium |
| Deployments | `mother_core.deployments.create` | High |
| Deployments | `mother_core.deployments.status.update` | High |
| Runtime | `mother_core.runtime_tickets.read` | High |
| Runtime | `mother_core.runtime_tickets.issue` | Critical |
| Emergency | `mother_core.revocations.read` | High |
| Emergency | `mother_core.revocations.activate` | Critical |
| Emergency | `mother_core.revocations.deactivate` | Critical |
| Releases | `mother_core.releases.read` | Medium |
| Releases | `mother_core.releases.create` | High |
| Releases | `mother_core.releases.governance.update` | Critical |
| Commercial | `mother_core.settlements.read` | High |
| Commercial | `mother_core.settlements.create` | Critical |
| Commercial | `mother_core.settlements.status.update` | Critical |
| Audit | `mother_core.audit.read` | High |
| Audit | `mother_core.audit.export` | Critical |
| Audit | `mother_core.audit.append` | System-only |

Do not introduce broad permissions such as `mother_core.*`, `admin.all`, or `superuser` as ordinary grants. `audit.append` should normally be available only to trusted server-side audit infrastructure, not a human operator.

### 3.2 Proposed role templates

These are starting bundles for product/security review, not implemented roles or database records.

| Role template | Intended grants | Explicit exclusions |
|---|---|---|
| `PLATFORM_SECURITY_ADMIN` | Operator read, grant read/revoke, security review, revocation read/activate; tightly controlled grant assignment | No settlements, no artifact publication, no self-elevation |
| `DEVELOPER_OPERATIONS` | Developer read/create/status, licenses read/status, entitlements read/update | No operator grants, no runtime ticket issue, no emergency control |
| `ARTIFACT_GOVERNOR` | Artifact read/publish/governance, release read/create/governance | No operator grants, no commercial settlement |
| `DEPLOYMENT_OPERATOR` | Deployment read/create/status | No artifact certification, no ticket issuance, no kill switch |
| `RUNTIME_OPERATOR` | Runtime ticket read/issue, deployment read, revocation read | No revocation activation/deactivation unless separately approved |
| `COMMERCIAL_ADMIN` | Settlement read/create/status | No operator grants, no runtime or security controls |
| `AUDITOR` | Audit read/export and explicitly approved read-only operational views | No mutation, no secrets, no grant management |
| `PLATFORM_BREAK_GLASS` | Temporary, explicitly activated emergency grants for a narrowly declared incident | Not a standing role; short-lived, MFA, approval/evidence, mandatory review |

No template automatically includes all permissions. Platform-wide access is a separate scope grant and is not implied by the role name. A person may hold multiple templates, but the resulting effective permissions must be calculated from active grants and explicit deny/policy constraints; ambiguous or contradictory grants deny the affected action.

A future `PLATFORM_SUPER_ADMIN` label, if product insists on it, must not be a permanent bypass role. Prefer a protected break-glass workflow with time-bound elevation and independent review.

## 4. Resource scopes

Every grant must include an explicit scope. Proposed scope kinds:

- `PLATFORM`: explicitly global Mother Core resources.
- `ORGANIZATION`: a specific Developer organization or other explicitly supported organization resource.
- `PROJECT`: a specific Developer project, validated through canonical A3 memberships.
- `DEVELOPER_ACCOUNT`: one registered developer account.
- `ARTIFACT`: one artifact or an explicitly bounded artifact collection.
- `DEPLOYMENT`: one deployment/fleet resource.
- `CUSTOMER_TENANT`: only for approved Mother Core operations that legitimately target a customer tenant; never grants access to customer data by itself.
- `RESOURCE_SET`: a server-defined, immutable set of resource IDs, not a client-authored filter.

Scope requirements:

1. A grant with no scope is invalid.
2. A `PLATFORM` scope must be explicitly assigned and approved; it cannot be synthesized from a null organization/project.
3. A project scope must be resolved through the canonical project row and active membership/ownership policy, not trusted from a header.
4. Developer organization/project roles do not grant platform operator permissions.
5. Customer tenant scope does not grant permission to read secrets, payloads, or operational data; separate data access policy is required.
6. Scope inheritance is prohibited unless a named policy explicitly defines it and acceptance tests cover it.
7. List APIs must apply scope constraints in the database query, not fetch broad rows and filter them in memory.
8. If a record's owner/scope cannot be resolved, it is not visible or mutable.

## 5. Authorization decision contract

Each server-side handler must call one shared policy service with a typed request conceptually equivalent to:

`authorizeMotherCore({ actorUserId, permission, resourceType, resourceId, action, requestId, context })`

The handler must not accept actorUserId as a caller-provided argument. It must inject the ID returned by the verified Zoon Auth helper.

The policy service must:

1. Verify that the user is an active platform operator.
2. Load active grants and role templates from authoritative Zoon control-plane records.
3. Check permission identifier and risk tier.
4. Resolve the target resource and its canonical owner/scope from the database.
5. Match the grant scope against the resolved target.
6. Enforce time bounds, operator status, session assurance, MFA/elevation, separation-of-duties, and approval requirements.
7. Return a minimal decision object: allow/deny, reason code, effective grant IDs, and resolved resource scope. Never return secrets or raw grant internals to the browser.
8. Emit a server-generated audit decision record for both allow and deny.
9. Fail closed if policy evaluation or audit durability requirements cannot be met for critical operations.

Suggested reason codes include `AUTH_REQUIRED`, `OPERATOR_INACTIVE`, `PERMISSION_MISSING`, `SCOPE_MISMATCH`, `RESOURCE_UNRESOLVED`, `MFA_REQUIRED`, `ELEVATION_REQUIRED`, `DUAL_CONTROL_REQUIRED`, `GRANT_EXPIRED`, and `POLICY_UNAVAILABLE`.

## 6. Elevated and dual-control operations

The following operations require stronger controls:

- Assigning or revoking operator grants.
- Inviting, suspending, or changing a platform operator.
- Publishing/certifying an artifact or changing its governance state.
- Issuing high-impact runtime authorization tickets.
- Activating or deactivating a platform-wide kill switch.
- Creating or finalizing commercial settlements.
- Exporting sensitive audit evidence.

Baseline controls:

1. MFA/strong session assurance for critical actions.
2. Short-lived elevation bound to actor, permission, resource, and incident/change reference.
3. Re-authentication for high-impact operations.
4. No self-grant, no self-approval, and no self-review for the same critical transaction.
5. Two-person approval for operator grant assignment, platform-wide emergency changes, and financial finalization.
6. Break-glass access is time-limited, reason-coded, monitored, and reviewed after use.
7. A break-glass actor cannot erase or modify its own audit trail.
8. Emergency deactivation must not be blocked by an unavailable nonessential UI, but it must still require a separately authorized, strongly authenticated operator and durable evidence.

Exact MFA method, approval quorum, and time-to-live values remain product/security decisions and must be agreed before implementation; do not silently invent defaults.

## 7. Audit and evidence contract

Every authorization attempt and every protected operation must produce a server-authored audit record containing, at minimum:

- event ID and server timestamp;
- request/correlation ID;
- verified actor user ID and operator assignment ID;
- permission identifier and decision;
- reason code;
- resource type and canonical resource ID/scope;
- effective grant IDs and policy version;
- session assurance/elevation reference (not credentials or tokens);
- approval references where applicable;
- operation outcome and safe error classification;
- before/after hashes or structured change summary for mutations, excluding secrets and sensitive payloads.

Audit records must be append-only from the application perspective. The browser must never be able to choose the actor, timestamp, decision, or event ID. Audit export is separately permissioned and may require redaction. Never store access tokens, service-role keys, provider secrets, customer payloads, or raw credentials in audit records.

For critical actions, authorization and audit persistence must be transactionally coordinated where supported, or use a durable outbox pattern. A successful critical mutation must not be reported if required audit evidence could not be durably recorded.

## 8. Read API and data minimization

A5 correctly blocked the old browser read path because broad reads and RLS/data scopes were unverified. Future read APIs must:

- authenticate the Zoon user and resolve an active operator;
- require the relevant `.read` permission;
- apply resource scope in SQL;
- select only fields needed by the screen;
- paginate with bounded limits;
- redact secrets and customer payloads by default;
- return explicit authorization/configuration errors rather than empty arrays;
- record sensitive reads and exports in the audit trail.

A UI tab being hidden or disabled is not an authorization control. Every endpoint must independently enforce its permission and scope.

## 9. Server API contract and implementation sequence

Proposed server-side modules (names are conceptual until implementation):

- `mother-core-operator-context.ts`: verified identity + active operator assignment.
- `mother-core-permission-catalog.ts`: typed permission identifiers and risk metadata.
- `mother-core-policy-service.ts`: grant, scope, and policy evaluation.
- `mother-core-resource-scope.ts`: canonical target/resource scope resolution.
- `mother-core-audit-service.ts`: server-authored decision and operation evidence.
- route handlers under `/api/mother-core/**`: one operation family per route, validated schemas, explicit permission requirements.

Recommended delivery order:

1. Approve the principal model, permission catalogue, role templates, scope types, and critical-action policy.
2. Confirm independent Zoon Supabase project and trusted Auth configuration.
3. Design operator/grant/audit schema and RLS as a separate review; do not reuse Remony `admins`.
4. Implement read-only operator context and policy evaluator with unit tests.
5. Add route-level deny tests for unauthenticated, inactive operator, missing grant, wrong scope, expired grant, MFA failure, and policy/database outage.
6. Add narrowly scoped read APIs first; verify database-level scope and redaction.
7. Add ordinary low-risk mutations.
8. Add critical mutations only after dual-control, elevation, and durable audit are implemented.
9. Migrate Mother Core Console from direct service calls to APIs.
10. Remove temporary browser guards only when each corresponding API has passed its acceptance gates.

## 10. Required acceptance tests

- Authenticated non-operator is denied every Mother Core endpoint.
- Active operator without the exact permission is denied.
- Correct permission with wrong resource scope is denied.
- A Developer OWNER/ADMIN is not treated as a platform operator.
- A Business customer administrator is not treated as a platform operator.
- Client-forged actor, role, permission, organization, project, or resource scope is ignored.
- Suspended, expired, revoked, or duplicate conflicting grants deny access.
- Grant expiry and operator suspension take effect without relying on a stale client session.
- A `PLATFORM` grant is required for global resources; missing scope never means global.
- Read endpoints constrain rows in the database and do not fetch-then-filter.
- Sensitive fields and secrets are absent from read responses and audit events.
- Auditor cannot invoke mutations or read secrets.
- Self-grant and self-approval are rejected.
- Critical operations require the configured elevation and independent approval.
- Break-glass grants expire and trigger mandatory review.
- Database/policy/audit failures fail closed for critical operations.
- Audit actor and timestamp are server-generated and immutable from browser input.
- Production mode cannot activate test-only identity or membership shortcuts.
- Existing A5 browser guards remain active until the corresponding API is verified.

## 11. Open product/security decisions

The following require explicit approval before implementation:

1. Who can nominate and approve the first platform operator after Zoon Auth bootstrap?
2. Will there be a two-person rule for all operator grant changes, or only critical grants?
3. Which exact actions require MFA step-up and what assurance method is supported?
4. What are the approved time limits for elevated sessions and break-glass grants?
5. Which resource types may receive organization/project scopes, and which are platform-only?
6. Can a single operator hold multiple role templates? Proposed: yes, with explicit grants and no implicit inheritance.
7. What is the required audit retention, export, and tamper-evidence policy?
8. Which read surfaces may expose developer commercial information, customer metadata, or cryptographic evidence?

## 12. Current status and explicit non-actions

| Area | Status |
|---|---|
| Principal/trust-boundary model | Proposed |
| Permission catalogue | Proposed baseline |
| Role templates | Proposed baseline |
| Resource scope model | Proposed |
| Authorization decision contract | Proposed |
| MFA/elevation/dual control | Requirements identified; values pending |
| Audit contract | Proposed |
| Server-side policy implementation | Not started |
| Operator/grant/audit database schema | Not designed for migration; requires separate approval |
| Server-side Mother Core APIs | Not implemented |
| A5 browser read/write containment | Remains active |
| Local tests/build/CI | Not run or verified for this A6 design document |

No SQL/DDL, Supabase project, environment variables, secrets, production data, deployment, merge, or changes to `main` or the prior security branch were performed.

**Conclusion:** A6 establishes the proposed authorization contract needed before safely restoring Mother Core functionality. It is a design artifact, not a live permission system. The next implementation gate is approval of the operator bootstrap, critical-action/dual-control policy, scope inheritance rules, and audit requirements, followed by a separate schema review for the independent Zoon control plane.
