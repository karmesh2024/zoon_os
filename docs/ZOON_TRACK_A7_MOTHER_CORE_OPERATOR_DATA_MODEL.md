# ZOON TRACK A7 — MOTHER CORE OPERATOR CONTROL-PLANE DATA MODEL

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: **Logical data model and security review — design only; no DDL or migration authorized**
- Depends on: A3 canonical organization/project membership audit, A5 Mother Core read/write containment, A6 Mother Core operator authorization model
- Safety boundary: No Supabase project/database changes, SQL execution, migration files, environment changes, secrets, production changes, merge, or deployment

## 1. Purpose and design decision

A7 translates the A6 authorization contract into a proposed logical data model for the independent Zoon control plane. It does not assert that any of the proposed tables exist.

Mother Core operator authority is a separate security domain from:
- Zoon Auth identity;
- Developer organization/project membership;
- Business customer tenant membership;
- Desktop device identity;
- backend workload identity.

The model stores **who is an operator, which grants they hold, what resources those grants cover, when elevated authority expires, who approved critical actions, and what evidence was recorded**.

The model must live only in the future independent Zoon Supabase/Postgres project. It must not be created in or depend on Remony.

## 2. Logical entity map

Proposed entities:

1. `mc_operator_assignments` — lifecycle/status of a human platform-operator assignment for a Zoon Auth user.
2. `mc_permission_catalog` — stable permission identifiers, risk classification, resource type, and policy metadata.
3. `mc_role_templates` — named, versioned bundles for operator administration.
4. `mc_role_template_permissions` — permission membership in a role-template version.
5. `mc_operator_grants` — direct assignment of a role template or narrowly scoped permission to an operator, with explicit resource scope and validity period.
6. `mc_elevation_sessions` — short-lived, step-up authenticated elevation bound to actor, permission set, resource scope, and reason/reference.
7. `mc_approval_requests` — independent approvals for actions requiring dual control.
8. `mc_audit_events` — append-only authorization and operation evidence.
9. `mc_bootstrap_state` — one-time bootstrap lifecycle and anti-replay state; must never become a general public self-registration mechanism.

Conceptual relationships:

`auth.users` 1—N `mc_operator_assignments` 1—N `mc_operator_grants` N—1 `mc_role_templates`

`mc_role_templates` N—N `mc_permission_catalog` through `mc_role_template_permissions`

`mc_operator_assignments` 1—N `mc_elevation_sessions`

`mc_approval_requests` and `mc_audit_events` reference actors and grants by immutable identifiers, while preserving historical evidence after those records are revoked or superseded.

## 3. Proposed entity contracts

These are logical fields, not executable SQL. Exact Postgres types, indexes, constraints, partitioning, and foreign keys require a separate schema review.

### 3.1 `mc_operator_assignments`

Purpose: establish whether a verified Zoon Auth user is admitted as a Mother Core operator.

Required attributes:
- immutable assignment ID;
- `auth_user_id` referencing the independent Zoon Auth identity;
- status: `PENDING`, `ACTIVE`, `SUSPENDED`, `REVOKED`;
- assigned-at, assigned-by, activated-at, suspended-at, revoked-at;
- reason/reference for admission or status change;
- assurance/bootstrap provenance;
- created-at and updated-at.

Constraints and policy:
- One active operator assignment per Auth user unless a reviewed product need requires multiple operator profiles.
- No role or permission is stored as a trusted client-editable profile field.
- Suspension/revocation takes effect on the next server-side authorization check; do not rely on a long-lived cached grant.
- Historical assignments are retained for audit; do not hard-delete an operator who has performed privileged actions.
- Self-activation and self-reactivation are prohibited.

### 3.2 `mc_permission_catalog`

Purpose: registry of valid, versioned permission contracts.

Attributes:
- immutable permission key, e.g. `mother_core.artifacts.publish`;
- domain and action;
- resource type;
- risk tier: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, `SYSTEM_ONLY`;
- whether MFA step-up is required;
- whether dual control is required;
- whether elevation is required;
- whether the permission is human-assignable or system-only;
- description, policy version, active/deprecated status.

Constraints:
- Permission keys are unique and stable; renaming requires a compatibility/deprecation plan.
- `SYSTEM_ONLY` permissions such as audit append cannot be assigned to a human operator.
- Wildcard grants are prohibited.
- Unknown or deprecated permissions deny by default.

### 3.3 `mc_role_templates`

Purpose: manageable bundles of permission identifiers, not direct authority by name.

Attributes:
- immutable role-template ID;
- stable role key (e.g. `ARTIFACT_GOVERNOR`);
- version;
- display name and description;
- lifecycle status: `DRAFT`, `ACTIVE`, `RETIRED`;
- created-by, approved-by, timestamps.

Constraints:
- Published versions are immutable. Changes create a new version.
- A role key alone never authorizes; only a current active grant referencing an approved version is considered.
- Role template versions cannot silently expand existing operators' permissions.
- A critical template change requires independent review and audit evidence.

### 3.4 `mc_role_template_permissions`

Purpose: normalized mapping from a role-template version to permission catalogue entries.

Attributes:
- role-template version ID;
- permission ID;
- optional policy constraints such as allowed resource types, risk limits, and approval requirements;
- created-at and change reference.

Constraints:
- Unique role-template-version/permission pair.
- Every permission must be active and assignable.
- Constraints may narrow a permission but must never broaden beyond the permission catalogue's maximum risk requirements.

### 3.5 `mc_operator_grants`

Purpose: assign an approved role-template version or a narrow direct permission to an operator.

Attributes:
- immutable grant ID;
- operator assignment ID;
- exactly one of role-template-version ID or direct permission ID;
- explicit scope kind and canonical scope reference;
- status: `PENDING`, `ACTIVE`, `SUSPENDED`, `REVOKED`, `EXPIRED`;
- valid-from and valid-until;
- granted-by, approved-by, revoked-by;
- reason/ticket/change reference;
- creation and lifecycle timestamps.

Constraints and policy:
- Exactly one grant source (role template or direct permission).
- Scope is mandatory; null scope never means platform-wide.
- `PLATFORM` scope requires a dedicated high-risk grant workflow.
- Resource references must be canonical server-resolved IDs, not arbitrary client filter expressions.
- Grant assignment cannot be self-approved. Critical grants require two distinct operators/approvers.
- Expired, suspended, revoked, or not-yet-valid grants are ineffective.
- Direct permission grants are exceptional, narrowly scoped, and separately audited.
- Grant rows are not physically deleted; revocation is a lifecycle event.

### 3.6 `mc_elevation_sessions`

Purpose: represent time-limited step-up authority for a specific operation or bounded set of operations.

Attributes:
- immutable elevation ID;
- operator assignment ID;
- session identifier/reference validated against the Zoon Auth session where supported;
- approved permission IDs and resource scope;
- assurance method/result and verified-at;
- reason/incident/change reference;
- valid-from and expires-at;
- approved-by where required;
- revoked-at and revocation reason.

Constraints:
- No elevation without an active operator assignment and base permission grant.
- Elevation cannot add permissions absent from the operator's base grants.
- Elevation is bound to actor + permission + resource scope + session + expiry.
- Short-lived values are policy-configured; exact TTL remains a product/security decision.
- Elevation is not transferable between users, devices, sessions, or resources.
- Re-authentication and MFA evidence are represented by references/assurance metadata, never raw credentials or OTP values.

### 3.7 `mc_approval_requests`

Purpose: support separation of duties and two-person control.

Attributes:
- immutable approval ID;
- action type and canonical permission key;
- initiating actor and target resource/scope;
- normalized request digest (not secret payload);
- status: `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`, `CANCELLED`;
- required approval count/quorum;
- expires-at;
- reason/reference;
- decision timestamps.

A related decision record (either a child table or append-only audit events) records each approver, decision, reason, and assurance reference.

Constraints:
- Initiator cannot approve their own request.
- Approver must independently possess the relevant approval authority and matching scope.
- The approval is bound to the request digest, action, resource, and expiry; changing the payload invalidates the approval.
- Replays and duplicate decisions are rejected.
- Approval is not equivalent to the executor's permission; both must be checked.

### 3.8 `mc_audit_events`

Purpose: durable, append-only evidence for authorization decisions and protected operations.

Required attributes:
- immutable event ID and server timestamp;
- request/correlation ID;
- event type and policy version;
- verified actor user ID and operator assignment ID, if applicable;
- permission key and allow/deny outcome;
- reason code;
- canonical resource type, ID, and scope;
- grant IDs and approval/elevation references;
- operation outcome;
- safe before/after change digest or structured redacted summary;
- previous-event/hash-chain reference if tamper-evident chaining is adopted;
- source service/workload identity for system-generated events.

Constraints:
- No browser INSERT/UPDATE/DELETE.
- No UPDATE/DELETE through normal application paths; corrections are compensating events.
- Never store tokens, passwords, service-role keys, provider secrets, OTPs, raw customer payloads, or unnecessary personal data.
- Audit read/export is separately permissioned and redacted.
- Retention, archival, partitioning, and cryptographic anchoring need an explicit policy decision.

### 3.9 `mc_bootstrap_state`

Purpose: prevent repeated or public bootstrap of the first platform operator.

Attributes:
- fixed bootstrap key/version;
- lifecycle status: `NOT_INITIALIZED`, `INITIALIZATION_PENDING`, `INITIALIZED`, `LOCKED`;
- completion timestamp;
- bootstrap evidence/reference;
- actor/approver references;
- consumed nonce/digest or one-time deployment operation reference.

Constraints:
- No public signup endpoint may write this record.
- Bootstrap can be invoked only through a deployment-controlled, authenticated, one-time administrative procedure.
- The procedure must be idempotent and anti-replay.
- Once initialized, the bootstrap path is permanently closed except for a separately reviewed recovery ceremony.
- Never store the bootstrap secret or raw nonce in the database.
- A reset must not be available through an ordinary Mother Core API.

## 4. Scope representation

Avoid storing arbitrary JSON expressions that the authorization engine must interpret. Use a constrained scope contract:

| Scope kind | Canonical reference | Notes |
|---|---|---|
| `PLATFORM` | fixed platform scope identifier | Explicit, rare, highly controlled |
| `ORGANIZATION` | canonical organization ID | Must resolve against A3 organization record |
| `PROJECT` | canonical project ID | Must resolve project-to-organization relationship |
| `DEVELOPER_ACCOUNT` | registered developer account ID | Does not imply project or customer access |
| `ARTIFACT` | artifact ID | Exact artifact unless server policy defines a bounded collection |
| `DEPLOYMENT` | deployment ID | Exact deployment/fleet resource |
| `CUSTOMER_TENANT` | customer tenant ID | Metadata/operation access only as separately allowed |

Recommended implementation: typed columns `scope_kind` + `scope_ref` with strict server validation, or a normalized scope-reference table if one grant must cover multiple resources. Do not accept wildcard strings or user-supplied SQL/filter fragments.

Scope resolution must happen against the authoritative target row inside the server policy path. For list endpoints, enforce scope in the database query itself.

## 5. Bootstrap: first operator admission

This is the highest-risk lifecycle transition because no existing operator is available to authorize the first one.

Recommended ceremony:

1. Provision the independent Zoon Supabase project and Auth configuration through the approved infrastructure process.
2. Create the first Zoon Auth identity through a controlled invitation/provisioning path; do not infer it from Remony or an email-domain match.
3. Use an out-of-band deployment-controlled bootstrap operation, not a public route and not a client-side UI.
4. Require two-person confirmation for production bootstrap where operationally feasible. If the initial development environment cannot provide two approvers, document the temporary exception, restrict the environment, record the evidence, and require review before production.
5. Bind bootstrap to the exact verified Auth user ID, initial operator assignment, minimal initial grants, environment/project identity, and a one-time anti-replay reference.
6. Write bootstrap state and audit evidence durably as one controlled operation.
7. Permanently close the bootstrap path after success.
8. Test that subsequent attempts, different user IDs, replayed references, and ordinary HTTP calls cannot create or elevate an operator.

Do not implement a hidden “first user becomes super admin” rule. Do not allow the first signed-up user, first organization owner, or first user with a particular email domain to become platform operator automatically.

Recovery after losing all operators must be a separate break-glass infrastructure ceremony, not a public API or database flag toggle.

## 6. RLS and database access boundary

The future implementation must decide which tables belong in a private, non-exposed schema. Preferred baseline:

- Put operator, grant, elevation, approval, bootstrap, and audit tables in a private schema not exposed through the Supabase Data API.
- Revoke direct table access from `anon` and `authenticated` unless a narrowly justified policy requires it.
- Keep service-role credentials server-only; no `NEXT_PUBLIC_` service key.
- Route all operator administration and authorization decisions through server-only repositories and policy services.
- Enable RLS as defense in depth where appropriate, but do not mistake RLS enabled or `TO authenticated` for complete authorization.
- Never use `user_metadata` as an authority source.
- Do not create broad `SECURITY DEFINER` functions to bypass RLS. If a narrowly scoped privileged function is proven necessary, isolate it in a non-exposed schema, pin its search path, validate identity and arguments, restrict EXECUTE grants, and review its bypass behavior independently.
- Views must not accidentally bypass intended RLS; use security-invoker behavior where supported and verify privileges.
- Use database constraints for lifecycle invariants where possible, and repeat critical checks in server policy logic.

No actual RLS policy or SQL is authored in this A7 document.

## 7. Authorization transaction flow

For every protected API operation:

1. Verify token/session against the independent Zoon Auth project.
2. Resolve verified Auth user ID and session assurance; ignore caller-supplied actor data.
3. Resolve active `mc_operator_assignments` row.
4. Load effective active grants and the immutable role-template version.
5. Resolve the target resource and canonical scope from trusted database records.
6. Evaluate exact permission, scope, validity window, operator status, MFA/elevation, and dual-control requirements.
7. For a critical mutation, verify the independent approval bound to the exact request digest.
8. Execute the mutation in a transaction or equivalent safe consistency boundary.
9. Persist the audit event durably; use a transactional outbox where the operation spans systems.
10. Return a minimal result without exposing grant internals or secrets.

If policy lookup, target resolution, approval verification, or required audit persistence fails, deny the action. Do not turn database errors into empty lists or successful no-op results.

## 8. Revocation and cache consistency

- Operator suspension/revocation invalidates all effective grants and elevations.
- Grant revocation invalidates derived role permissions immediately on subsequent checks.
- Elevation expiry is checked server-side on every use.
- Avoid long-lived authorization caches. If caching is introduced, define a revocation propagation bound and invalidate by operator/grant version.
- Sensitive operations should re-check operator status and grant validity at commit time to reduce time-of-check/time-of-use races.
- A session remaining valid in Supabase Auth does not mean the operator assignment remains active.
- For strict session revocation, evaluate session ID against authoritative session state where supported and justified.

## 9. Data integrity and lifecycle invariants

1. Every operator assignment references an existing Zoon Auth identity.
2. Every active grant references an active operator assignment.
3. Every grant has exactly one authority source and one explicit scope contract.
4. Every role grant references an immutable active role-template version.
5. Every role-template permission references an active permission catalogue entry.
6. Critical grants require independent approval and strong session assurance.
7. No operator may grant or approve their own privilege escalation.
8. A revoked or expired grant cannot be reactivated by changing only a client-controlled status.
9. Audit history is append-only and preserves actor/grant references even after revocation.
10. Bootstrap is one-time, anti-replay, and closed after initialization.
11. No foreign key, credential, or authorization lookup points to Remony.
12. Developer/Business memberships do not implicitly create Mother Core operator assignments.

## 10. Acceptance test matrix

| Test | Expected result |
|---|---|
| First public signup attempts to self-create operator | Deny |
| Bootstrap operation replayed | Deny |
| Bootstrap attempted after initialized | Deny |
| Bootstrap targets a different Auth user | Deny |
| Authenticated user without operator assignment | Deny |
| Suspended/revoked operator | Deny all protected actions |
| Active operator with no matching grant | Deny |
| Grant expired or not yet valid | Deny |
| Grant with null/unknown scope | Deny |
| Platform resource without explicit PLATFORM grant | Deny |
| Project grant targets project in another organization | Deny |
| Role template version retired or modified | Deny stale/invalid authority |
| Direct grant references system-only permission | Deny |
| Operator attempts self-grant/self-approval | Deny |
| Approval digest differs from requested operation | Deny |
| Approval expired/replayed/duplicate | Deny |
| MFA/elevation absent for critical action | Deny |
| Elevation used by another session/user/resource | Deny |
| Operator suspended after UI load but before mutation | Deny at execution/commit check |
| Policy DB unavailable | Fail closed |
| Audit persistence unavailable for critical mutation | Do not report mutation success |
| Browser attempts to read/write private control tables | Deny |
| Audit record contains credential or customer payload | Test failure |
| Auditor attempts mutation or secret read | Deny |
| Remony credentials or tables are configured | No effect on Zoon authority |

## 11. Recommended implementation sequence after approval

1. Approve the logical entities, field contracts, lifecycle states, and bootstrap ceremony.
2. Confirm independent Zoon Supabase project and Auth project reference.
3. Review the exact Postgres schema, constraints, indexes, grants, RLS, and private-schema exposure.
4. Create migration files only after explicit migration authorization and using the installed Supabase workflow.
5. Implement server-only repositories and typed policy evaluator.
6. Implement bootstrap as a deployment-controlled operation with anti-replay.
7. Add unit and database integration tests for constraints and RLS.
8. Add read-only operator administration APIs and verify row-level scope.
9. Add grant/elevation/approval APIs with dual-control protections.
10. Migrate Mother Core Console reads and writes to server APIs by operation family.
11. Remove each A5 browser guard only after the corresponding API and acceptance tests are verified.

## 12. Open decisions before schema implementation

1. Confirm whether operator identities are always human Zoon Auth users, or whether a separately modeled workload principal is also required in the first release.
2. Approve the initial operator bootstrap ceremony and whether two-person confirmation is mandatory in all environments.
3. Approve whether direct permission grants are allowed at all; recommended: only exceptional, narrowly scoped grants.
4. Decide if one grant can cover multiple resource IDs or if each resource requires its own grant.
5. Confirm the initial audit retention period, archive policy, and tamper-evidence requirement.
6. Confirm whether audit records are partitioned by time and whether an external immutable archive is required.
7. Define the exact session/MFA assurance mechanism supported by the independent Zoon Auth deployment.
8. Approve the scope of Auditor access and redaction rules.

## 13. Current status and non-actions

| Area | Status |
|---|---|
| Logical operator/control-plane entities | Proposed |
| Field and lifecycle contracts | Proposed |
| Bootstrap ceremony | Proposed |
| Scope representation | Proposed |
| RLS/private-schema baseline | Proposed; no policies implemented |
| DDL/migration | Not created or executed |
| Independent Supabase project | Not provisioned/configured by this task |
| Server-side repositories/policy engine | Not implemented |
| Mother Core APIs | Not implemented |
| A5 browser read/write containment | Remains active |
| Local tests/build/CI | Not run or verified for this design document |

No database connection was used for writes. No SQL/DDL or migration was created or applied. No secrets, environment variables, production data, deployment, merge, or changes to `main` or the previous security branch were performed.

**Conclusion:** A7 defines the proposed control-plane data model and one-time bootstrap boundary. It is a logical design only. The next gate is approval of the entity/lifecycle model, bootstrap ceremony, workload-principal requirement, and audit retention/tamper-evidence policy. Only then should a concrete SQL/RLS schema be prepared for review; migration execution remains a separate explicit authorization.
