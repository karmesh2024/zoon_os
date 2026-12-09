# MC-01D — Platform Role Assignment Lifecycle Schema Review

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** SOURCE REVIEW / DESIGN DECISIONS REQUIRED — no migration or database mutation  
**Depends on:** MC-01A runtime identity validation and MC-01B platform authority model

## 1. Scope

Review the independent-Zoon identity migration source for the platform role/permission model and compare it with the operational requirements for a secure Mother Core operator control plane.

This is not a claim that the checked-in migration files exactly match the live database. Live migration-body reconciliation and runtime-role validation remain part of MC-01A/A2.

## 2. Reusable foundations — retain

The current design has several correct foundations:

1. Platform roles and assignments are separate from organization roles and membership-role assignments.
2. Platform permission records are explicitly scoped to `PLATFORM`, and the server guard requires an exact permission key and exact scope.
3. The role catalogue distinguishes Platform Owner, Platform Administrator, Platform Security Administrator, Platform Auditor, and read-only support.
4. The resolver accepts only an Auth subject verified by the server-side Auth layer; request-supplied actor IDs, role names, and organization claims are not used as authority.
5. The resolver filters inactive identity users and revoked/expired assignments.
6. Migration 006 defines a dedicated NOLOGIN/NOBYPASSRLS reader group, an explicit column allowlist, and subject-bound RLS policies. The intended dedicated LOGIN principal must still be proven through the real application connection.

These are valuable and should be evolved rather than replaced by a parallel legacy `admins` or `mc_operators` model.

## 3. Confirmed source-level lifecycle gap

Migration `20261207104019_003_platform_authority_and_secure_invitations.sql` defines:

- `identity.platform_role_assignments.expires_at`;
- `revoked_at`;
- a partial unique index `uq_active_platform_role_assignment` on `(user_id, role_id)` where `revoked_at IS NULL`.

The resolver correctly ignores assignments whose `expires_at` is in the past. However, the unique index does not consider expiry. Therefore, an expired assignment with `revoked_at IS NULL` continues to occupy the unique key and prevents a new assignment for the same user and role.

This index is not dynamically expiry-aware, and adding `now()` to a partial-index predicate is not a valid solution because index predicates require immutable expressions.

**Decision required:** choose an explicit assignment lifecycle before adding grant/revoke commands. Do not silently update or delete old assignment rows merely to bypass the uniqueness constraint.

Candidate design to evaluate:
- retain assignment history as append-only events or immutable historical rows;
- maintain a separate current-assignment projection/table with one current row per user/role, or use a transactionally maintained lifecycle state with explicit end reason;
- represent expiry distinctly from operator revocation;
- make grant/revoke/expire transitions idempotent and serialized per user/role;
- preserve actor, reason, effective interval, approval reference and audit correlation.

The final schema choice must be reviewed against concurrent grants, expiry processing, revocation, re-grant, and audit-history requirements before migration authoring.

## 4. Additional gaps before operator mutations

The inspected migrations establish role/permission tables, but do not yet establish a complete high-risk operator command boundary:

- No platform operator audit-event table or immutable audit contract was found in the inspected identity/platform migrations.
- No transactional outbox for operator lifecycle changes was found in those migrations.
- The current assignment row has `assigned_by` and `reason`, but no explicit approval/second-approver reference, step-up authentication evidence, or command idempotency key.
- The seeded role/permission matrix is useful as an initial catalogue, but role-permission changes need controlled versioning, audit, and a defined policy for active assignments when a role's permissions change.
- `is_system` is descriptive metadata in the role table; it does not by itself prevent a privileged database writer from changing or deleting a system role.
- `platform.users.manage` and `platform.roles.manage` are separate in the seed matrix. Preserve that separation in every future API and UI action; user lifecycle authority must not imply role-governance authority.
- No command should trust a client-supplied `assigned_by`, approval state, MFA flag, or operator identity.

The absence of these structures in the inspected migration files does not prove they do not exist elsewhere in the repository or live database. They must be included in the full source/live inventory before schema decisions are finalized.

## 5. Recommended staged implementation

### Stage A — read-only operator roster

After MC-01A/A2 passes:
- use the existing identity user, profile, platform assignment, role, and permission tables;
- expose only the minimum approved fields;
- guard with exact `platform.users.read`;
- keep this API independent of legacy Mother Core service refreshes;
- do not expose assignment mutation controls.

### Stage B — role and assignment history read surfaces

After audit schema and source reconciliation:
- show current and historical assignments distinctly;
- show expired, revoked, and active states distinctly;
- show the source of authority and effective period;
- keep permission catalogue and role mapping behind `platform.roles.manage` or a separately defined read permission if required.

### Stage C — controlled operator commands

Only after schema, audit/outbox, MFA/step-up and dual-control design is approved:
- invite/provision operator;
- suspend/reactivate platform identity;
- grant/revoke platform role with grant-ceiling enforcement;
- terminate operator sessions;
- manage recovery and break-glass flows under independent approval;
- re-check authorization at commit time and write audit/outbox atomically.

No Stage C controls should appear as active UI affordances before their server commands and adversarial tests exist.

## 6. Required tests

- grant → active assignment is resolved;
- expired assignment is not resolved as active;
- expired assignment does not block a legitimate re-grant under the selected lifecycle model;
- revoked assignment remains in history but no longer grants authority;
- repeated grant/revoke requests are idempotent;
- concurrent grants cannot create conflicting current assignments;
- role permission changes have deterministic, audited effects;
- user-lifecycle permission does not grant role-governance permission;
- forged `assigned_by`, actor, approval, MFA or role fields are ignored;
- failed audit/outbox write prevents the protected mutation from committing;
- self-approval is rejected where dual control applies;
- DB unavailable or unexpected runtime principal fails closed.

## 7. Non-actions and status

- No SQL or migration was authored or applied.
- No DDL, DML, GRANT, REVOKE, role change, Auth mutation, or live database query was performed in this review.
- No credentials or secret values were read.
- No Remony or Neon access occurred.
- No local test/build/typecheck/lint was run.
- No merge or deployment occurred.

**Conclusion:** keep the independent platform role/permission foundation. Before implementing operator grant/revoke functionality, resolve the expiry-versus-uniqueness lifecycle and define immutable audit, outbox, step-up, dual-control, and role-permission versioning contracts. The first implementation remains read-only and remains blocked on MC-01A/A2 runtime evidence.
