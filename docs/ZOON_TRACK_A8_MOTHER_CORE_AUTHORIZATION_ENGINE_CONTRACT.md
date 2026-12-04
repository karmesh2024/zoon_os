# ZOON TRACK A8 — MOTHER CORE AUTHORIZATION ENGINE CONTRACT & TEST PLAN

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: **Design and test specification — implementation not authorized by this document**
- Depends on: A6 authorization model; A7 operator control-plane data model
- Scope: deterministic policy contract, typed decision model, evaluation order, failure semantics, and acceptance test plan
- Safety boundary: no database schema, migration, Supabase project, environment, secret, production, deployment, merge, or changes to other branches

## 1. Executive decision

A8 converts A6/A7 into a testable, implementation-ready authorization contract. It does not create a live authorization engine.

Mother Core authorization must be centralized in a server-only policy boundary. Route handlers may identify the requested operation and pass the verified principal context; they must not independently interpret roles, grants, scope inheritance, or elevation.

The policy engine is **deny-by-default**, exact-permission, explicit-scope, and fail-closed. It must not accept an actor ID or authority claims from request payloads, query parameters, headers, browser state, or Desktop local storage.

A8 is complete only when the contract and test matrix are reviewed. Code implementation, schema creation, and database integration remain separate gates.

## 2. Canonical decision inputs

The policy evaluator receives only server-constructed inputs:

- Verified principal: Zoon Auth user ID, session reference, assurance metadata, and authentication time.
- Operator assignment: authoritative active assignment resolved by the server.
- Requested permission: one exact identifier from the versioned permission catalogue.
- Target: resource type and canonical resource ID, or an explicitly defined collection query.
- Resolved target scope: loaded from the authoritative resource record, never copied from a client claim.
- Effective grants: active grants and immutable role-template versions loaded from the control plane.
- Elevation: authoritative, unexpired, session-bound elevation if the permission requires it.
- Approval: independently authorized approval bound to the exact operation digest where dual control applies.
- Policy version and server time: generated/resolved server-side.

The request must not contain trusted `actorUserId`, role, permission list, scope, grant ID, approval status, MFA success, or policy version fields.

## 3. Typed contract (normative pseudocode)

The following TypeScript-shaped contract is illustrative and normative at the behavior level. It is not a committed runtime implementation.

```ts
type AuthorizationDecision =
  | {
      effect: "ALLOW";
      reason: "AUTHORIZED";
      permission: MotherCorePermission;
      resource: CanonicalResource;
      grantIds: readonly string[];
      policyVersion: string;
      elevationId?: string;
      approvalId?: string;
    }
  | {
      effect: "DENY";
      reason:
        | "AUTH_REQUIRED"
        | "OPERATOR_INACTIVE"
        | "PERMISSION_UNKNOWN"
        | "PERMISSION_MISSING"
        | "SCOPE_MISMATCH"
        | "RESOURCE_UNRESOLVED"
        | "GRANT_INVALID"
        | "GRANT_EXPIRED"
        | "MFA_REQUIRED"
        | "ELEVATION_REQUIRED"
        | "ELEVATION_INVALID"
        | "DUAL_CONTROL_REQUIRED"
        | "APPROVAL_INVALID"
        | "SELF_APPROVAL_PROHIBITED"
        | "POLICY_UNAVAILABLE"
        | "AUDIT_UNAVAILABLE";
      policyVersion: string;
    };

type AuthorizationContext = {
  principal: VerifiedZoonPrincipal;
  operator: ActiveOperatorAssignment;
  permission: MotherCorePermission;
  target: CanonicalResource;
  grants: readonly EffectiveOperatorGrant[];
  elevation?: ActiveElevation;
  approval?: VerifiedApproval;
  now: Date; // server clock only
  policyVersion: string;
};

async function authorizeMotherCore(
  context: AuthorizationContext
): Promise<AuthorizationDecision>;
```

Contract requirements:

1. Types that represent verified identity, canonical resources, active assignments, grants, and approvals must be constructible only inside server-only modules/repositories.
2. A route cannot cast untrusted JSON into these types and treat it as verified.
3. A successful decision is not a substitute for checking the mutation's current state at commit time.
4. The decision object contains identifiers and reason codes only; never raw grant rows, credentials, tokens, secrets, or customer payloads.
5. The engine must not silently widen unknown or missing values into platform scope.

## 4. Permission catalogue contract

Each permission definition must include:

- stable exact key;
- resource type;
- action;
- risk tier;
- human-assignable versus system-only;
- MFA step-up requirement;
- elevation requirement;
- dual-control requirement;
- allowed scope kinds;
- policy/catalogue version and lifecycle state.

Unknown, inactive, deprecated-without-compatibility, wildcard, or system-only human grants are denied.

A role template is only a versioned permission bundle. The engine evaluates the underlying exact permission and constraints; it must never authorize because a role key string matches a handler condition.

No wildcard permissions (`mother_core.*`, `admin.all`, `superuser`) are permitted.

## 5. Deterministic evaluation order

The implementation must evaluate in this order and stop at the first denial:

1. **Authentication:** require a verified Zoon Auth principal.
2. **Operator status:** require exactly one valid active operator assignment for that principal. Zero, duplicate, suspended, or ambiguous assignments deny.
3. **Permission definition:** require an active, known, human-assignable permission matching the requested resource/action.
4. **Target resolution:** resolve the resource from the authoritative server repository. Missing, deleted, ambiguous, or unsupported target denies.
5. **Grant validity:** require at least one active grant whose source is valid (approved immutable role version or permitted direct grant), whose validity interval includes server time, and whose permission set contains the exact permission.
6. **Scope:** require a grant scope that matches the canonical target scope. Null, unknown, malformed, or unresolved scope denies. No implicit parent/child inheritance.
7. **Policy constraints:** enforce operator status, grant status, role version status, explicit deny constraints, resource restrictions, and separation-of-duties rules.
8. **Session assurance:** enforce the catalogue's MFA/strong-session requirement using verified server-side session assurance, not a request boolean.
9. **Elevation:** when required, validate active elevation for the same operator, session, exact permission, target scope, validity window, and policy version rules. Elevation cannot create a base permission.
10. **Dual control:** when required, validate the configured quorum of distinct eligible approvers. Initiator and executor cannot satisfy their own independent approval requirement.
11. **Freshness/commit check:** for mutations, re-check operator, grant, target ownership/scope, approval, and expiry immediately before commit or within the same transactional consistency boundary.
12. **Audit:** persist server-authored decision and operation evidence according to the risk policy. Critical mutation success is prohibited if required audit evidence is not durable.
13. **Return:** return a minimal allow/deny decision. Do not leak which unrelated grants or operators exist.

Evaluation must use one server-generated timestamp per decision. Validity windows use a documented inclusive/exclusive convention consistently; recommended contract: `valid_from <= now < valid_until`. A missing `valid_until` is allowed only if the grant policy explicitly permits non-expiring grants; it must never be interpreted as an accidental default.

## 6. Scope matching contract

Scope matching is an explicit relation, not string-prefix matching.

| Grant scope | Target | Default result |
|---|---|---|
| PLATFORM | Platform-level resource explicitly classified as platform | Match only if permission allows PLATFORM |
| ORGANIZATION A | Resource canonically owned by organization A | Match |
| ORGANIZATION A | Resource owned by organization B | Deny |
| PROJECT A | Resource within project A, only where permission policy allows project scope | Match |
| PROJECT A | Project B or resource with unresolved project | Deny |
| ARTIFACT A | Artifact A | Match |
| ARTIFACT A | Artifact B | Deny |
| CUSTOMER_TENANT A | Tenant A operation metadata explicitly allowed by permission | Match only for approved metadata operation |
| Any | Unknown resource type or null scope | Deny |

Additional rules:

- No implicit ORGANIZATION-to-PROJECT inheritance unless a later reviewed policy explicitly adds it.
- No implicit PROJECT-to-ARTIFACT or CUSTOMER_TENANT-to-customer-data inheritance.
- A resource's owner and parent chain must come from canonical database rows.
- A collection/list query must translate authorized scopes into database predicates before fetching rows. Fetch-all-then-filter is prohibited.
- A client filter is only a narrowing selector; it cannot expand the grant scope.
- If multiple grants exist, only grants that independently satisfy exact permission, scope, validity, and constraints may contribute. A broad grant must not be inferred by combining partial grants.
- Conflicting or ambiguous authority denies the affected request until resolved.

## 7. Grant aggregation and revocation

Effective permissions are the union of individually valid, approved grants that satisfy the same requested permission and target scope. Do not merge a permission from one grant with a scope from another.

- A revoked, suspended, expired, not-yet-valid, retired-source, or invalid grant contributes nothing.
- An operator suspension invalidates every grant and elevation for that operator.
- Revocation must take effect on the next authorization check; long-lived browser/session caches are not authoritative.
- If caching is later introduced, it requires a documented maximum revocation propagation delay, versioned invalidation, and tests. Critical actions must perform a fresh check at commit.
- Re-activation of a revoked grant is not a status flip; it requires a new grant lifecycle event and fresh approval.
- Unknown grant status denies.

## 8. Self-escalation and separation-of-duties rules

The following must always deny:

- Operator grants a permission or role to themselves.
- Operator approves their own grant request.
- Initiator approves their own critical operation.
- Same person acts as both required independent approvers.
- Approver lacks the relevant approval permission or matching scope.
- Approval is for a different permission, resource, operation digest, or policy version.
- Approval is expired, revoked, replayed, duplicated, or has insufficient quorum.
- A break-glass user edits, deletes, or suppresses their own audit evidence.
- A role-template publisher approves their own critical template expansion.

The executor's own base permission and the independent approval are separate requirements; approval does not grant execution permission.

## 9. Audit contract by risk

Every protected request should produce a server-authored decision event, including denials, subject to an explicitly documented availability policy.

- Low/medium-risk reads: record access decisions according to the approved audit policy; avoid logging sensitive query payloads.
- High-risk reads and all exports: durable access evidence, redaction, and separate export permission.
- Ordinary mutations: operation evidence with safe before/after summary.
- Critical mutations: authorization, approval, mutation, and audit evidence must be coordinated transactionally where possible or through a durable outbox.
- If critical audit persistence fails, do not report success; rollback where transactionally possible.
- For noncritical denial when the audit service is unavailable, deny the operation and emit safe operational telemetry; never convert audit failure into allow.
- Audit event actor, time, decision, and event identity are server-generated. Client-supplied values are ignored.

## 10. Stable API error mapping

Internal reason codes remain structured and stable. Public responses should avoid revealing sensitive policy internals.

| Internal reason | Suggested HTTP status | Public code |
|---|---:|---|
| AUTH_REQUIRED | 401 | AUTH_REQUIRED |
| OPERATOR_INACTIVE | 403 | ACCESS_DENIED |
| PERMISSION_UNKNOWN / PERMISSION_MISSING | 403 | ACCESS_DENIED |
| SCOPE_MISMATCH / RESOURCE_UNRESOLVED | 404 or 403 per enumeration policy | ACCESS_DENIED |
| MFA_REQUIRED / ELEVATION_REQUIRED | 403 | STEP_UP_REQUIRED |
| DUAL_CONTROL_REQUIRED | 409 | APPROVAL_REQUIRED |
| APPROVAL_INVALID / SELF_APPROVAL_PROHIBITED | 403 | ACCESS_DENIED |
| POLICY_UNAVAILABLE / AUDIT_UNAVAILABLE | 503 | AUTHORIZATION_UNAVAILABLE |

Do not return grant lists, operator existence, internal role membership, or cross-tenant resource existence in public error bodies.

## 11. Mother Core API contract

Every endpoint must declare a single operation contract:

- HTTP method and route;
- permission key;
- resource type and canonical target resolver;
- read/write classification and risk tier;
- scope predicate/repository method;
- field allowlist/redaction policy;
- MFA/elevation/dual-control requirements;
- audit event type;
- request schema and idempotency behavior;
- stable public error mapping.

A route handler sequence is:

1. Parse and validate request shape.
2. Verify Zoon Auth session.
3. Resolve operator context server-side.
4. Resolve target resource and canonical scope server-side.
5. Call the shared authorization engine.
6. For list routes, apply authorized scope predicates in the database query.
7. For mutations, re-check critical policy at commit and write durable audit evidence.
8. Return a minimal response.

A hidden UI tab, disabled button, Desktop device identity, or local cached entitlement never replaces endpoint authorization.

## 12. Required test architecture

Tests must be split into four layers:

1. **Pure policy unit tests:** deterministic fixtures, injected server time, no database or network.
2. **Repository contract tests:** verify canonical operator/grant/resource lookups, duplicate/error handling, and no broad fallback.
3. **Route integration tests:** verify authentication, authorization, request validation, scope-constrained queries, redaction, and error mapping.
4. **Database/RLS integration tests:** verify private schema access, grants, constraints, transaction behavior, and actual row isolation against the independent Zoon database after it is provisioned and explicitly approved.

Mocks may prove control flow but cannot be described as proof of database RLS or tenant isolation. Test fixtures must not use production credentials or Remony data.

## 13. Minimum acceptance test matrix

### Identity and operator lifecycle
- Unauthenticated request: 401; no repository mutation.
- Authenticated non-operator: deny.
- Suspended, revoked, or duplicate operator assignment: deny.
- Client-supplied actor ID/role/permissions ignored.
- Developer OWNER/ADMIN and Business tenant ADMIN do not imply platform operator.
- Remony credentials, cookies, or memberships do not establish Zoon operator identity.

### Permission and grant lifecycle
- Exact active permission and valid grant: allow only when all remaining checks pass.
- Missing, unknown, wildcard, system-only, deprecated, or inactive permission: deny.
- Grant not-yet-valid, expired, suspended, revoked, or unknown status: deny.
- Role-template version retired or altered after publication: deny stale authority.
- Permission in one grant plus scope in another cannot be combined.
- Revocation/suspension after UI load but before mutation: deny at commit check.
- Database timeout, malformed row, duplicate authority, or policy lookup error: fail closed.

### Scope and resource resolution
- Matching exact scope: allow if all policy constraints pass.
- Cross-organization/project/artifact/tenant target: deny.
- Null scope, null owner, unknown resource type, missing target: deny.
- PLATFORM scope required for platform resources; no null-to-global conversion.
- Parent/child inheritance absent unless explicitly registered and tested.
- List API query includes server-derived scope predicate before data retrieval.
- No fetch-all-then-filter behavior.

### MFA, elevation, and dual control
- Missing/insufficient MFA assurance where required: deny with step-up requirement.
- Elevation missing, expired, wrong session, wrong actor, wrong permission, or wrong resource: deny.
- Elevation without base grant: deny.
- Self-grant, self-approval, duplicate approver, insufficient quorum: deny.
- Approval digest/resource/permission mismatch or replay: deny.
- Break-glass expiry and post-use review requirement enforced.

### Audit, failure, and data minimization
- Audit actor/time/decision generated server-side.
- Client-supplied audit actor/time/event ID ignored.
- Critical mutation plus audit failure: no success response.
- Audit record excludes credentials, tokens, secrets, OTPs, and raw customer payload.
- Read response exposes only field allowlist.
- Auditor cannot mutate, manage grants, or access secrets by default.
- Public errors do not reveal unrelated operators, grants, or cross-scope resource existence.

### Production safety
- Test-only identity shortcut cannot activate in production.
- Browser cannot access private operator/grant/elevation/approval/bootstrap/audit tables.
- A5 Mother Core browser guards remain until each replacement endpoint passes its own tests.
- No test reports database/RLS assurance based solely on mocks.

## 14. Decisions that must remain configuration gates

Do not invent these values during implementation:

1. MFA assurance method and exact freshness window.
2. Elevation TTL by risk tier.
3. Break-glass TTL, eligible permissions, and mandatory review SLA.
4. Approval quorum per critical action and emergency exception procedure.
5. Whether non-expiring grants are permitted; default recommendation is time-bounded grants.
6. Audit retention, archival, tamper-evidence, and availability objectives.
7. Public 403-versus-404 enumeration policy.
8. Exact permission-to-resource/scope matrix for every Mother Core screen and endpoint.

Until approved, any action whose required policy values are undefined must be disabled/denied, not assigned a guessed default.

## 15. Implementation gates

A8 does not authorize code or database implementation. Recommended next sequence:

1. Review and approve the decision contract, evaluation order, scope semantics, and test matrix.
2. Map each existing Mother Core service method and Console screen to one permission/resource/risk contract.
3. Resolve the open configuration values and role-template approval workflow.
4. Implement pure TypeScript types and evaluator in a server-only module, with unit tests.
5. Implement repositories and route integration tests only after the independent Zoon control-plane schema and project are approved.
6. Add database/RLS integration tests against the isolated Zoon project.
7. Migrate one read-only Mother Core screen first; keep A5 guards on all other surfaces.
8. Enable each mutation family only after elevation/approval/audit requirements are implemented and verified.

## 16. Status and explicit non-actions

| Area | Status |
|---|---|
| A6 principal, permission, role, and scope model | Design proposed |
| A7 operator/grant/elevation/approval/audit entities | Logical model proposed |
| A8 typed decision contract | Specified; not implemented |
| Evaluation order and fail-closed semantics | Specified |
| Scope matching and grant aggregation | Specified |
| Self-escalation and dual-control tests | Specified |
| API error and route contract | Specified |
| Pure TypeScript engine | Not implemented |
| Unit/repository/route tests | Not implemented or run |
| Database/RLS integration | Not implemented |
| Supabase project/schema/migrations | Not changed |
| Mother Core browser containment (A5) | Remains active |
| Local build/Jest/CI | Not run or verified |

No SQL/DDL, migration, Supabase project, environment variables, secrets, production data, deployment, merge, or changes to `main` or the prior security branch were performed.

**Conclusion:** A8 turns the authorization design into a deterministic contract and a testable acceptance plan. It is still a design artifact. The next safest step is to map every Mother Core Console screen and service operation to exact permission, resource scope, risk, and audit requirements before implementing the policy engine.
