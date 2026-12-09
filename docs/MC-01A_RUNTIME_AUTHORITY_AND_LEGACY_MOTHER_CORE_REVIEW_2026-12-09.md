# MC-01A — Runtime Authority and Legacy Mother Core Review

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** Source-level review and decision record; no runtime or database mutation  
**Parent:** `docs/ZOON_TRACK_A16_MOTHER_CORE_TOP_DOWN_AUTHORITY_AND_UI_GAP_AUDIT_2026-12-09.md`

## 1. Purpose

Continue the Mother Core-first vertical slice by reconciling the deployed identity foundation, repository runtime contract, and legacy Mother Core UI/services. The old implementation is treated as an engineering asset under evaluation: retain useful domain intent and state-machine concepts, but do not treat demo state or browser persistence as platform authority.

## 2. Verified source findings

### 2.1 Identity repository and permission guard

- `src/lib/auth/zoon-identity-repository.ts` is server-only and uses the `pg` pool with fixed parameterized SQL.
- The repository requires `ZOON_IDENTITY_DATABASE_URL`, validates PostgreSQL protocol and TLS mode, and labels the pool `zoon-identity-reader`.
- Each query runs in a transaction and sets `request.jwt.claim.sub` transaction-locally from the verified Auth subject. The subject is not accepted from request payload fields.
- `resolve-current-platform-principal.ts` verifies Auth first, then resolves the canonical principal. It does not fall back to legacy admin rows.
- `require-platform-permission.ts` checks an exact `PLATFORM` permission and converts database/configuration failures into a 503 `PLATFORM_AUTHORITY_UNAVAILABLE`; it does not degrade to allow.
- This is a valuable and appropriately narrow foundation. It does not prove that the deployed application has the required secret, or that the credential maps to the intended PostgreSQL LOGIN role.

### 2.2 Configuration-contract reconciliation required

- The runtime code names its dedicated connection setting `ZOON_IDENTITY_DATABASE_URL`.
- The earlier DB-03 implementation document refers to `ZOON_SUPABASE_DATABASE_URL` as a database-administration configuration prerequisite.
- These names must not be silently treated as aliases. The identity reader credential and any database-administration connection are different trust boundaries and should remain separate.
- **Decision:** retain `ZOON_IDENTITY_DATABASE_URL` as the identity repository's canonical variable name because it expresses the narrower purpose. Document any administrative database credential separately. Do not rename variables or change deployment secrets until the actual deployment inventory and runtime consumer are verified.
- Never print, fetch, log, or commit any connection-string value.

### 2.3 Migration 006/007 source review

- Migration 006 creates `zoon_identity_reader` as `NOLOGIN`, `NOBYPASSRLS`, and grants a limited column SELECT allowlist with subject-bound RLS policies.
- Migration 006 explicitly requires a separate dedicated LOGIN principal provisioned out-of-band; it does not create one.
- Migration 007 source contains `REVOKE zoon_identity_reader FROM postgres;`.
- Previously recorded read-only live evidence still showed a `postgres` membership row with `admin_option=true`, while the audit session itself was `postgres`. Therefore the migration source alone does not prove the intended live grant state.
- The grantor/admin-option discrepancy remains unresolved. Do not repeat the REVOKE or alter role membership without establishing the grantor context and separately approved change procedure.

### 2.4 Legacy Mother Core value assessment

| Asset | Useful intent to preserve | Current disposition |
|---|---|---|
| `control-plane-contracts.ts` | Publisher, product, artifact, deployment, approval and runtime-ticket protocol concepts | Retain and reconcile with canonical Product / immutable Release / customer Installation contracts |
| `domain/identity.ts` | Distinguishes developer, person, device and customer deployment concepts | Reuse concepts; redesign identity and ownership links around canonical subjects and organizations |
| `MotherCoreService` | Centralized state-machine and lifecycle concepts for developer, license, release, deployment, revocation and settlement | Keep as historical behavioral reference and extract pure logic only after tests; its Maps/localStorage and seeded records are not durable authority |
| `MotherCoreConsole.tsx` | Broad administrative information architecture and operational groupings | Retain useful navigation/panel concepts; replace demo data and browser service wiring incrementally |
| `mc-mutation-boundary.ts` | Fail-closed protection preventing browser services from performing privileged reads/writes | Keep until each authorized server API and UI slice is accepted |
| `mc-supabase-client.ts` | Public-credential-only browser client | Not an authority boundary; no privileged identity or platform data should be exposed through it |

### 2.5 UI/runtime state is still demonstrative

- `src/app/mother-core/page.tsx` is a client page that directly renders `MotherCoreConsole`.
- `MotherCoreConsole.tsx` imports the legacy Mother Core service family and contains explicit demo artifact, developer-installation and audit-evidence records.
- `MotherCoreService` seeds fictional developer companies, licenses, releases, deployments and settlements into in-memory Maps, then syncs localStorage.
- `mc-mutation-boundary.ts` blocks browser-side Mother Core reads and mutations before the legacy Supabase operations. This is correct containment, not a functioning replacement.
- The UI must not label these fixtures as live platform records. Preserve useful screen structure, but show honest demo/unavailable states until server-backed reads are implemented.

## 3. Required runtime evidence before enabling Mother Core APIs

The following must be proven without exposing credentials:

1. Deployment inventory confirms whether `ZOON_IDENTITY_DATABASE_URL` is present for the application runtime (presence only; never reveal its value).
2. A safe server-side diagnostic executed by the actual application connection reports `current_user` and `session_user` identifiers only, alongside the deployment/release identity. It must not return a DSN or credential.
3. The resolved principal is a dedicated LOGIN role, not `postgres`, `service_role`, or a broad administrative principal.
4. The principal has only the intended membership in `zoon_identity_reader`, with no admin option and no unintended role memberships.
5. Subject-bound RLS is exercised through the same runtime connection for at least two distinct Auth subjects; cross-subject reads return no rows.
6. Live migration definitions and migration ledger are reconciled to the exact source SQL, including the actual grantor and effective membership state.

Until these checks pass, `requirePlatformPermission` correctly remains fail-closed and Mother Core operational APIs remain blocked.

## 4. Next implementation sequence

1. Obtain non-secret deployment configuration evidence for the identity connection variable.
2. Prove the actual runtime PostgreSQL principal and effective role memberships.
3. Reconcile migration 006/007 against live catalog state and the migration ledger.
4. Validate subject-bound RLS using the real application principal.
5. Freeze platform operator lifecycle, MFA/step-up, dual-control and permission matrix against the existing platform role catalogue.
6. Only then implement the first read-only Mother Core API and connect one Console panel end-to-end before expanding to other panels.

## 5. Explicit non-actions

- No SQL, DDL, DML, GRANT, REVOKE, migration, role change, Auth change, secret change or provider configuration was performed.
- No Remony or Neon database was accessed or changed.
- No code path was reactivated and no demo fixture was promoted to real platform state.
- No tests, typecheck, lint or build are claimed; this session reviewed GitHub source only.
- No merge to main and no deployment occurred.

**Conclusion:** The canonical identity repository and exact platform-permission guard are reusable foundations. The immediate blocker is not a missing UI feature; it is proving the runtime database principal and live RLS/grant behavior. In parallel, the legacy Mother Core Console and lifecycle code retain useful product and operational concepts, but their current demo persistence must remain non-authoritative until migrated behind server-side APIs.
