# MC-01A — Independent Zoon First Platform Owner Live-State Verification

**Date:** 2026-12-09  
**Project:** `zoon-os` (independent project; ref kept out of public docs)  
**Status:** READ-ONLY LIVE DATABASE EVIDENCE — owner bootstrap verified; runtime connection principal remains unresolved  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`

## 1. Why this check was performed

The project owner clarified that the independent Zoon database tables and first Platform Owner account had already been created. This audit verifies that fact directly, rather than treating the owner bootstrap as merely planned.

Only read-only catalog and aggregate SELECT queries were executed. No personal email, Auth UUID, password, token, connection string or secret was retrieved or recorded.

## 2. Independent project health and schema inventory

- Independent project status: `ACTIVE_HEALTHY`.
- PostgreSQL major version: 17.
- The identity schema is present with the platform and organization identity model.
- The protected `internal.platform_owner_bootstrap_events` relation exists.
- Auth contains one user and one linked Auth identity.
- The five seeded platform roles exist.
- The platform role permission mapping contains 31 assignments across the seeded role catalogue.

## 3. First-owner bootstrap — verified

Read-only aggregate checks returned:

| Check | Result |
|---|---:|
| `auth.users` rows | 1 |
| `auth.identities` rows | 1 |
| `identity.users` rows | 1 |
| Active identity users | 1 |
| `PLATFORM_OWNER` role definitions | 1 |
| Active, non-revoked, non-expired Platform Owner assignments | 1 |
| Bootstrap event rows | 1 |
| Bootstrap event ↔ identity user ↔ Auth identity ↔ Auth user chain matches | 1 |

The owner assignment is active and its user is `ACTIVE`. A reason is present. `assigned_by` is NULL, which is consistent with a first-owner bootstrap performed out-of-band; it is not a normal operator-issued role grant.

The Platform Owner role currently resolves to these 11 platform permissions:
- `platform.audit.read`
- `platform.billing.manage`
- `platform.billing.read`
- `platform.organizations.manage`
- `platform.organizations.read`
- `platform.roles.manage`
- `platform.security.manage`
- `platform.settings.manage`
- `platform.support.read`
- `platform.users.manage`
- `platform.users.read`

**Conclusion:** the independent Zoon first-owner bootstrap is not pending. The canonical Auth → identity user → Platform Owner assignment → protected bootstrap evidence chain is present and internally consistent.

## 4. What this proves — and what it does not

### Proven
1. The independent database and identity tables have been created.
2. A first Auth account exists.
3. That Auth subject is linked to one canonical identity user.
4. The canonical identity user is ACTIVE.
5. The user has one active Platform Owner assignment.
6. The bootstrap evidence points to the same Auth and identity user.
7. The Platform Owner role has the listed 11 permissions.

### Not yet proven
1. The deployed Next.js application has `ZOON_IDENTITY_DATABASE_URL` configured.
2. The application connects as a dedicated LOGIN principal.
3. The actual runtime principal is a member of `zoon_identity_reader` with the intended non-admin membership options.
4. The actual runtime principal can execute the identity repository's subject-bound queries and RLS policies correctly.
5. The owner can sign in through the running application and pass `resolve-current-platform-principal` and `requirePlatformPermission` end-to-end.
6. MFA enrollment, fresh step-up, session termination, dual control, and durable operator audit/outbox are implemented and enforced.

The `zoon_identity_reader` role was observed as existing, NOLOGIN and NOBYPASSRLS. That is expected for a group role, but does not identify the application's LOGIN principal.

## 5. Updated execution decision

The previous description that the first-owner bootstrap was awaiting completion is superseded. The owner bootstrap is verified as complete.

MC-01A is therefore split into:
- **A1 — Identity schema and first-owner bootstrap:** VERIFIED.
- **A2 — Dedicated runtime principal, effective grants, RLS through application connection, and migration/grantor reconciliation:** OPEN/BLOCKING.

Next, do not recreate the owner or repeat bootstrap. Continue by proving the actual deployment connection principal and reconciling the 006/007 membership discrepancy. Once runtime identity is proven, perform end-to-end owner authentication and permission tests, then implement the first read-only Platform Operators API and UI panel.

## 6. Explicit non-actions

- Read-only SELECT and schema/catalog inspection only.
- No INSERT, UPDATE, DELETE, DDL, migration, GRANT, REVOKE, role alteration or Auth mutation.
- No credentials or PII were read or disclosed.
- No Remony or Neon access or mutation.
- No code execution, test, typecheck, lint or build is claimed.
- No merge or deployment.

**Final assessment:** the independent Zoon database and first Platform Owner are real, created assets, not merely plans. Preserve them. The remaining blocker is proving that the application itself uses the intended least-privilege runtime connection and can exercise the owner's platform authority end-to-end.
