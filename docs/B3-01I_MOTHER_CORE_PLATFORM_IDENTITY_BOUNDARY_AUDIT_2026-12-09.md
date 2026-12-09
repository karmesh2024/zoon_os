# B3-01I — Mother Core Platform Identity Boundary Audit

**Date:** 2026-12-09  
**Status:** SOURCE AUDIT COMPLETE — IMPLEMENTATION OPEN  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Scope:** Mother Core page entry, Platform Operator authority boundary, existing Developer registry UI and service  
**Safety:** Repository source inspection only. No database, environment, deployment, Remony, or Neon access.

## 1. Executive result

The current Mother Core page is not yet a safe Platform Owner / Platform Operator console. Its route directly renders a client component without a server-side platform permission gate. The visible Identity & Authority area combines Developer organization records and a static list of business/developer/customer/platform roles. The latter list is not the canonical platform role registry and includes role descriptions that blur platform authority with developer/customer domain identities.

The canonical identity authorization primitives already exist:
- `requirePlatformPermission(request, exactPermissionKey)`
- `resolveCurrentPlatformPrincipal(request)`
- `getZoonIdentityRepository().resolvePlatformPrincipal(verifiedAuthUserId)`

The permission guard uses the verified Zoon Auth subject and canonical identity tables; it does not infer authority from legacy admin records, organization roles, project membership, request headers, or role names. However, no `/api/platform/operators` route exists on the audited branch, and no Platform Operators panel is present in the current Mother Core identity navigation.

## 2. Confirmed source findings

### 2.1 Mother Core route has no server-side gate

File: `src/app/mother-core/page.tsx`

- The page is marked `'use client'`.
- It directly returns `<MotherCoreConsole />`.
- There is no server-side authentication or `platform.*` permission check at this route boundary.

This does not prove every underlying API is unprotected. It does mean the page itself is not enforcing the intended Mother Core entry boundary. The console must not be treated as protected merely because some service calls or APIs may have their own guards.

### 2.2 Current Identity & Authority navigation is domain-mixed

File: `src/domains/mother-core/MotherCoreConsole.tsx`

The `01_IDENTITY` sub-tabs are:
- Developers & Companies
- Constitutional Roles

The Constitutional Roles view is a hardcoded presentation list containing:
- DEVELOPER_COMPANY
- CERTIFIED_FREELANCER
- BUSINESS_OWNER
- CONNECTION_OWNER
- CUSTOMER_ORG
- PLATFORM_ADMIN

The displayed `PLATFORM_ADMIN` description claims broad sovereign control including Kill Switches. This is not a canonical role/permission lookup and must not be used as the authority model.

Required separation:
1. Platform Operators — canonical Zoon platform identities and platform role assignments.
2. Developer Organizations — canonical organizations, memberships, organization roles and projects.
3. Customer Organizations / Tenants — separately owned customer-side identities, memberships and runtime boundaries.

Developer, customer, tenant, business approval, connector approval, and platform operator concepts must not be collapsed into one role registry or one identity class.

### 2.3 Console reads are coupled to legacy Mother Core services

The console's initial `refreshData()` executes a single `Promise.all` across developer, release, deployment, settlement, revocation, timeline, approval, and artifact services. A failure in one area prevents the entire refresh from completing.

The current Developer service:
- Uses `getMCClient()`.
- Reads `mc_developer_companies` and nested `mc_developer_licenses` / `mc_entitlement_grants`.
- Calls `assertMotherCoreServerRead()`.
- Returns an empty array on read error rather than surfacing a typed failure.

This legacy service is not a substitute for canonical organization membership/role resolution. Its exact underlying client/storage boundary must remain separately audited under B3-01H and the repository-wide persistence census.

### 2.4 Demo data can be rendered as if it were operational evidence

The console contains hardcoded demo signed artifacts, developer installations, audit evidence, and role descriptions. In at least one artifact view, demo artifacts are used when the live list is empty. The device and audit evidence sections also render hardcoded demonstration records.

These fixtures may remain useful in isolated story/demo/test environments, but they must never be presented in the production Mother Core console as real operators, organizations, customer records, approvals, devices, or cryptographic evidence. Production UI must label synthetic/demo data explicitly and fail closed when canonical data is unavailable.

### 2.5 Canonical platform permission guard is suitable as the starting point

Files:
- `src/lib/auth/require-platform-permission.ts`
- `src/lib/auth/resolve-current-platform-principal.ts`
- `src/lib/auth/zoon-identity-repository.ts`

Confirmed behavior:
- Validates permission key syntax.
- Resolves the authenticated user through `getCurrentUserId(request)`.
- Resolves canonical identity and active platform role assignments from the independent Zoon identity repository.
- Requires an exact `PLATFORM`-scoped permission match.
- Returns 401 for missing authentication, 403 for missing canonical identity or permission, and 503 for unavailable canonical authority.
- Does not grant access based on legacy `admins`, organization roles, project membership, headers, or role names.

This is the correct guard family for the Platform Operators API and Mother Core platform entry. It is not an organization authorization resolver; organization routes will need a separate canonical membership/role/project resolver.

### 2.6 Platform Operators read API is not implemented

The audited source tree contains only:
- `src/app/api/platform/diagnostics/identity-database/route.ts`

No `src/app/api/platform/operators/route.ts` or equivalent operator-list endpoint exists on this branch.

The first implementation slice should be read-only:
- `GET /api/platform/operators`
- Exact permission: `platform.users.read`
- Query canonical Zoon identity records only.
- Return a minimal, privacy-conscious operator projection and platform role assignment metadata.
- Never return Auth tokens, secrets, DSNs, private credentials, or customer tenant data.
- No create/invite/suspend/reactivate/revoke/session-termination mutations in this slice.

## 3. Architecture decisions

1. Mother Core page entry must be server-gated using canonical Zoon platform authority. Do not add a browser-only guard as a substitute.
2. The first Mother Core identity panel must be **Platform Operators**, not Developer Companies.
3. The initial operator registry is read-only and uses `platform.users.read`.
4. Developer Companies must move to a separate Developer Organizations workspace and use canonical organization identity, membership, and role authorization. Existing `mc_developer_companies` records are not automatically canonical organizations.
5. Customer Organizations and Tenants remain a separate domain and must not be created from old Remony users/customers.
6. Remove the static `PLATFORM_ADMIN` constitutional role as an authority source. Canonical platform roles are PLATFORM_OWNER, PLATFORM_ADMIN, PLATFORM_SECURITY_ADMIN, PLATFORM_AUDITOR, and PLATFORM_SUPPORT_READONLY, with exact permission assignments.
7. Preserve useful Mother Core lifecycle, artifact, certification, and distribution logic only after proving its persistence and ownership boundaries. No Remony identity/data/configuration may be imported or used as runtime authority.
8. Split console data loading by domain/panel so one unavailable service does not erase unrelated read-only panels.
9. Replace silent empty-array behavior with explicit typed unavailable/error states for production control-plane reads; never fall back to demo evidence in a production console.

## 4. Implementation order

### B3-01I-A — Secure page entry
- Convert `src/app/mother-core/page.tsx` to a server component.
- Require authenticated canonical platform principal and a deliberate Mother Core entry permission.
- Render the client console only after successful authorization.
- Return a safe unauthorized/unavailable experience without leaking internal errors.

### B3-01I-B — Platform Operators read API
- Define a minimal response contract.
- Add a repository method scoped to canonical platform operators/role assignments.
- Add `GET /api/platform/operators` guarded by `platform.users.read`.
- Add tests for owner/admin/auditor/support/read-denied/no-identity/database-unavailable and ensure no organization role grants platform access.

### B3-01I-C — Platform Operators UI
- Add a distinct Platform Operators panel.
- Fetch only from the new API.
- Render explicit loading, empty, forbidden, unavailable, and success states.
- Keep operator records separate from Developer Organizations and Customer Organizations/Tenants.

### B3-01I-D — Developer Organizations boundary
- Define canonical organization/member/role/project read contract.
- Reconcile legacy developer registry data without importing old Remony identities or treating legacy company IDs as canonical organization IDs.
- Do not enable writes until organization authorization and ownership transfer rules are implemented.

### B3-01I-E — Demo-data quarantine and panel isolation
- Move demo fixtures to explicit demo/test mode.
- Remove silent production fallbacks.
- Decouple independent panel reads and surface typed errors.

Each slice must close schema/read model → permission/ownership → API → UI → tests/acceptance → documentation before moving to the next slice.

## 5. Not performed / evidence limits

- No code implementation was made in this audit.
- No tests, typecheck, lint, or build were run.
- No database query or schema mutation was performed.
- No environment values, credentials, Supabase, Remony, or Neon connections were inspected.
- No local UI was launched or visually verified.
- No deployment, merge, or main-branch update occurred.

## 6. Exit criteria

B3-01I remains open until:
- Mother Core route is server-gated by canonical Zoon platform permission.
- Platform Operators API and UI are read-only and backed by independent Zoon identity tables.
- Developer and Customer organization boundaries are separate.
- Demo records cannot be mistaken for production authority/evidence.
- Tests prove exact permission enforcement and cross-domain isolation.
- Local runtime evidence confirms the application uses the intended independent Zoon identity database principal.
