# MC-01B — Platform Operator Authority Model Assessment

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** DOCUMENTED — design assessment; no schema or runtime changes  
**Parent:** `docs/ZOON_TRACK_A16_MOTHER_CORE_TOP_DOWN_AUTHORITY_AND_UI_GAP_AUDIT_2026-12-09.md`

## 1. Purpose and boundary

This assessment continues Mother Core from the platform's highest authority layer. It distinguishes a **Platform Operator** (a person entrusted to administer Zoon itself) from:
- a developer-company member who builds/publishes products;
- a customer-organization owner/member;
- a tenant user or digital employee;
- a service principal, worker, connector or desktop installation.

None of those lower-level identities or roles may imply platform authority. Platform administration is not a special organization membership and must not be represented by a tenant role.

## 2. Existing independent-Zoon schema: reusable foundation

The current identity migrations already provide a strong starting point:

- `identity.users` is the canonical platform subject record, with lifecycle states ACTIVE, SUSPENDED, DEACTIVATED and PENDING_DELETION.
- `identity.auth_identities` binds verified Auth provider subjects to canonical users.
- `identity.platform_roles` is separate from organization roles.
- `identity.permission_catalog` constrains permission scope to PLATFORM / ORGANIZATION / PROJECT / TENANT.
- `identity.platform_role_permissions` binds platform roles only to PLATFORM permissions.
- `identity.platform_role_assignments` records issuer, assignment time, expiry, revocation and reason.
- Migration 004 seeds PLATFORM_OWNER, PLATFORM_ADMIN, PLATFORM_SECURITY_ADMIN, PLATFORM_AUDITOR and PLATFORM_SUPPORT_READONLY, with explicit permission grants.
- Migration 005 provides a one-time, out-of-band bootstrap for the first verified Auth owner and records the bootstrap event in a protected internal table.

**Assessment:** preserve this schema and its separation of platform authority from organization authority. Do not add another generic admins table or reuse legacy `admins` records.

## 3. Gaps to close before operator APIs become operational

### 3.1 Runtime database identity and RLS

MC-01A remains a hard prerequisite. The application must connect using a dedicated LOGIN principal that is a member of the NOLOGIN `zoon_identity_reader` group, without admin delegation or bypass. Live effective grants and subject-bound RLS must be verified with that actual principal. A `postgres` audit session is not evidence of application runtime identity.

### 3.2 Operator lifecycle is not the same as Auth lifecycle

The schema has canonical user states and platform-role assignment expiry/revocation, but does not yet provide a complete operator command model. The first implementation should define explicit commands:
- invite/provision operator through verified Zoon Auth identity;
- activate or suspend canonical platform user;
- grant/revoke a platform role with reason, expiry and grant-ceiling validation;
- terminate sessions / require re-authentication after high-risk authority changes;
- review current and historical assignments.

Do not implement a generic CRUD endpoint over `platform_role_assignments`. Each command must derive the actor from verified Auth and canonical platform principal, check the exact permission, revalidate at commit time, use idempotency, and write audit evidence transactionally.

### 3.3 MFA and step-up

The SQL schema does not prove MFA enrollment or recent step-up. These are authentication assurance signals and must be verified through the Auth provider/session assurance contract, not invented as booleans on a client profile. High-risk operations (owner bootstrap/recovery, role grants, security settings, credential/secret changes, emergency actions) must require a fresh high-assurance session. The server must reject missing or stale assurance.

### 3.4 Dual control and separation of duties

The current role catalogue is a useful starting point, not a complete dual-control workflow. Define command-specific rules:
- no operator may approve their own high-risk role elevation;
- platform owner recovery and security-policy changes require an independent second authorized approver;
- support-readonly must never imply impersonation or customer data access;
- auditor remains read-only and cannot approve or mutate;
- break-glass access must be time-limited, reason-bound, independently reviewed and fully audited.

Do not implement dual control as a UI confirmation dialog; it is a server-side state machine and database invariant.

### 3.5 Audit and transactional evidence

The one-time `internal.platform_owner_bootstrap_events` table is bootstrap evidence, not a general platform audit ledger. Before mutation APIs, define an append-only operator/security audit event model and transactional outbox semantics. Events should capture actor subject, action, target, permission, decision, reason, request/idempotency key, assurance level, before/after hashes or minimal diff, and correlation IDs. Avoid copying secrets or unnecessary customer payloads into audit records.

## 4. Initial permission matrix assessment

Existing permissions can support an initial read-only and basic administration slice, but require a route/command matrix before implementation.

| Operation | Existing permission candidate | Additional control |
|---|---|---|
| List platform operators | `platform.users.read` | Return minimum identity/profile fields |
| View operator authority | `platform.users.read` and/or `platform.roles.manage` | Avoid exposing Auth internals |
| Suspend/reactivate canonical user | `platform.users.manage` | Step-up; reason; revoke sessions; audit |
| Grant/revoke platform role | `platform.roles.manage` | Grant ceiling; no self-elevation; dual control for privileged roles |
| Read platform audit | `platform.audit.read` | Append-only and scope-filtered |
| Change security policy | `platform.security.manage` | Fresh step-up and independent approval |
| Bootstrap/recover platform owner | Dedicated one-time recovery command | Offline/out-of-band ceremony; never ordinary API |

The existing permission `platform.users.manage` must not silently authorize role administration. The existing seed keeps `platform.roles.manage` separate; preserve that separation.

## 5. Mother Core UI implications

The current Mother Core Console's legacy Identity panel is labeled Developers & Companies / Constitutional Roles. Those are not the same as platform operators. Keep the panel's useful information architecture only after splitting the concepts:

1. **Platform Operators:** canonical Zoon users with platform assignments and authentication assurance status.
2. **Platform Roles & Permissions:** seeded role catalogue, permission matrix and controlled assignment history.
3. **Developer Organizations:** separate organization registry and memberships, handled in the later Organization/Developer stage.
4. **Customer Organizations / Tenants:** separate customer ownership and tenant access, not visible as operator authority.
5. **Security & Audit:** operator actions, approvals, sessions and emergency events.

The first UI slice should be read-only and use honest loading, empty, unavailable and permission-denied states. No demo operator/developer records should appear as live records. Mutation controls remain disabled until their server command and audit/outbox acceptance tests are complete.

## 6. Recommended implementation order

1. Close MC-01A runtime DB principal, grants, RLS and migration-ledger evidence.
2. Formalize the permission-to-route/command matrix and role grant ceilings.
3. Define append-only operator audit + outbox and step-up/dual-control contracts.
4. Implement a server-only read repository and `GET /api/platform/operators` guarded by `platform.users.read`.
5. Add negative tests: unauthenticated, no canonical identity, no permission, suspended user, expired/revoked role, forged user ID, cross-subject RLS, unexpected DB role, DB unavailable.
6. Connect only the Platform Operators panel in Mother Core Console.
7. Verify UI empty/unavailable/forbidden states and remove any misleading demo operator data.
8. Only after the read slice is accepted, implement operator mutation command families.

## 7. Explicit non-actions

- No migration, SQL, DDL, DML, GRANT, REVOKE, Auth change, database/provider configuration or secret change was performed.
- No legacy Remony identity, organization or sample record was imported or promoted.
- No browser mutation/read guard was removed.
- No test, typecheck, lint or build is claimed; this is a source/schema review only.
- No merge or deployment occurred.

**Conclusion:** the independent-Zoon schema already contains a sound platform-vs-organization authority foundation and a useful first-owner bootstrap. The correct next work is not a new admin schema or wholesale Mother Core rewrite. It is to prove the runtime DB boundary, add missing operator command/audit/assurance controls, and replace the legacy Identity panel with a narrow server-backed Platform Operators slice.
