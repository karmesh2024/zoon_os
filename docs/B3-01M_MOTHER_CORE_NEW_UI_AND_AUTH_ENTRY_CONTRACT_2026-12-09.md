# B3-01M — Mother Core New UI and Authentication Entry Contract

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** Branch source audit and architecture correction; no UI implementation or runtime mutation  
**Supersedes:** Any interpretation of B3-01K that treats the legacy `MotherCoreConsole` as the target new Mother Core UI.

## 1. Product-owner clarification

The product owner explicitly clarified that the independent Zoon UI has not yet been created. Existing repository pages and components are inherited implementation assets and must not be reported as completed independent Zoon interfaces.

Therefore:

- `src/app/mother-core/page.tsx` and `src/domains/mother-core/MotherCoreConsole` are legacy prototype assets, not the new Mother Core application.
- The root tab labelled Mother Core is another legacy embedding of the same prototype.
- No legacy mock, localStorage, Map-backed state, demo operator, customer-like record, or badge may be treated as canonical Zoon platform data.
- Reusable layout ideas or pure presentation components may be evaluated later, but the new application must have its own route shell, server data contract, authorization boundary, and UI state model.
- The new UI starts from the independent Zoon Platform Owner identity already bootstrapped in the Zoon identity database. Do not create a second Platform Owner.

## 2. Current branch evidence

Reviewed at branch HEAD `71fbbd3bab4d6ad409f6e2648b0a5407a5ac89a1`.

### 2.1 Existing page entry points

- `src/app/mother-core/page.tsx` is a Client Component and directly renders `MotherCoreConsole`; it has no server-side platform authorization.
- `src/app/page.tsx` is also a Client Component. It imports `MotherCoreConsole` dynamically and mounts it in the `mother_core` tab.
- `src/app/layout.tsx` provides the global store provider and does not establish a protected platform entry boundary.
- `src/app/connect/page.tsx` renders the customer connector studio; it is not a human sign-in route.
- The repository tree has no dedicated `src/app/login`, `src/app/sign-in`, `src/app/auth/callback`, root `middleware.ts`, or root `proxy.ts` entry. This path inventory does not rule out an unlabelled sign-in component elsewhere; the complete interactive auth call-site census remains open.

### 2.2 Existing server identity foundations

- `getCurrentUserId(NextRequest)` accepts an explicit Bearer token or the cookie namespace derived from `NEXT_PUBLIC_ZOON_SUPABASE_URL`.
- It rejects malformed explicit Authorization headers rather than falling back to cookies.
- It reassembles contiguous numbered Zoon auth cookie chunks and verifies the token through Zoon Auth `getUser(token)`.
- It does not accept generic Supabase environment variables, legacy cookie names, or caller-supplied identity headers.
- `resolveCurrentPlatformPrincipal` resolves canonical platform identity only after Zoon Auth verification.
- `requirePlatformPermission` enforces exact PLATFORM-scoped permissions and fails closed on unavailable identity authority.
- These are useful server-side foundations, but they do not create a browser session or implement sign-in, sign-out, refresh, recovery, or callback behavior.
- `getCurrentAdminId` still queries the transitional `admins` table and is not a valid Mother Core authority source.

### 2.3 Session lifecycle remains a blocker

The branch audit did not identify an implemented Zoon browser sign-in/session lifecycle that is proven to match the server verifier. In particular, there is no verified end-to-end evidence for:

1. the browser sign-in component and Zoon-only browser client;
2. cookie creation and secure cookie attributes;
3. refresh-token rotation and cookie chunk updates;
4. sign-out and cookie clearing;
5. expired/invalid session handling and safe redirects;
6. CSRF/origin protections for session-changing operations;
7. session behavior across the protected Mother Core route and API handlers.

Do not invent a login route, redirect destination, cookie writer, or refresh adapter. The existing generic Supabase SSR helpers are not approved for Zoon because they use generic Supabase environment variables; the earlier auth implementation plan also records the missing direct `@supabase/ssr` dependency and the need for a real package-manager install/lockfile update. Do not hand-edit package manifests or lockfiles.

## 3. Correct target architecture

Create a genuinely new Mother Core UI as the first independent Zoon application surface:

```text
src/app/
  (public)/
    sign-in/                 # only after the Zoon session contract is implemented
  (platform)/
    mother-core/
      layout.tsx             # server-side platform shell and guard
      page.tsx               # new Platform Owner dashboard
      operators/
      organizations/
      security/
      audit/
src/domains/platform-control-plane/
  application/
  contracts/
  repositories/
  services/
src/components/platform/
  shell/
  navigation/
  dashboard/
```

The exact route-group names may be adjusted to the existing app-router structure after a complete route inventory. Route groups do not change public URLs. Do not move API handlers into UI route groups.

The target page must not import or mount `MotherCoreConsole`. It must not import browser Mother Core service objects or demo fixtures. Build a new server-authorized shell with explicitly typed view models and client components only for interactive presentation.

### First screen: Platform Owner Dashboard

The initial screen is a real control-plane overview, not a collection of invented counts. Its first version should contain:

- Platform identity/session status derived from verified Zoon Auth and canonical identity.
- Operator roster summary only after the dedicated constrained registry read API is implemented.
- Organization/workspace summary only after the organization read contract and scope are accepted.
- Security/audit indicators only from authorized APIs with source and freshness metadata.
- Clear unavailable/empty/denied states; no demo values presented as live data.
- Navigation to Operators, Organizations, Security, Audit, Platform Settings, and later product/runtime operations. Sections remain disabled or absent until their API and permissions exist.

The first screen is not allowed to create or mutate operators, organizations, permissions, or settings until the relevant command API, audit transaction, idempotency, and approval gates are accepted.

## 4. Required implementation order

### B3-01M-A — Close the authentication/session contract (P0)

- Inventory all actual browser auth call sites and Supabase client imports from the branch tree.
- Confirm whether any sign-in/sign-out UI exists under a non-obvious component path.
- Select and pin the supported cookie-backed SSR dependency through a real package-manager operation; commit package manifest and lockfile together.
- Implement Zoon-only browser and server adapters using only `getZoonPublicSupabaseConfig()`.
- Implement the framework-appropriate session refresh adapter only after verifying the installed Next.js version and official package compatibility.
- Prove cookie set, refresh, chunking, cache headers, sign-out, expiry, invalid token, and rejection of Remony/generic Supabase cookies.
- Keep the current `getCurrentUserId` API verifier authoritative until a replacement has equivalent tests.

### B3-01M-B — Canonical protected platform route

- Add a server-only resolver that accepts the verified incoming request headers and resolves the canonical platform principal.
- Reuse the same token/cookie parser; do not fork identity parsing.
- Require an explicitly approved platform entry permission, not a legacy admin record or role-name check.
- Return a safe sign-in redirect for unauthenticated requests only after the sign-in route exists.
- Return a safe denied page for authenticated users without the platform permission.
- Keep API authorization independent from page authorization.

### B3-01M-C — New Mother Core shell and first read-only screen

- Build a new server-rendered platform shell and dashboard.
- Use the canonical Platform Owner identity already present in the independent Zoon database.
- Connect only to independently authorized read APIs.
- Start with a minimal session/identity panel; add operator roster only after B3-01L's dedicated registry read path is implemented and accepted.
- Do not reuse the legacy Mother Core console as a hidden child component.

### B3-01M-D — Verification and closure

- Tests: no session, invalid/expired session, Remony cookie, authenticated non-platform user, canonical platform user without entry permission, Platform Owner allowed, identity DB unavailable.
- UI tests: loading, empty, unavailable, denied, partial, and live states.
- Verify root navigation no longer bundles or mounts the legacy console as the new Mother Core.
- Run focused tests, typecheck, lint and build in the actual local worktree; record exact commands and outcomes.
- Only then close this slice and proceed to operator management.

## 5. Database, ownership, and isolation constraints

- No new owner bootstrap or duplicate Platform Owner.
- No identity, user, organization, project, tenant, role, permission, session, or credential imported from Remony.
- No Remony database, credentials, runtime, or customer records accessed or modified.
- No broad reader grants, no `service_role` operator listing, and no browser-side database access for platform administration.
- Keep the current subject-bound identity reader unchanged. Operator enumeration must use the separate least-privilege registry read design in B3-01L.
- No SQL, migration, GRANT/REVOKE, credential rotation, or deployment is part of this audit.
- Preserve the Modular Monolith architecture; do not introduce microservices.

## 6. What changed in this task

This document corrects the earlier B3-01K wording that proposed guarding the existing Console as the target UI. That proposal is no longer the target implementation. The new Mother Core must be independently designed and built; the legacy console remains quarantined as a reference/prototype until a later explicit reuse/retirement decision.

No application code, database schema, credentials, UI route, package manifest, or lockfile was changed. No tests, typecheck, lint, build, browser test, SQL, or deployment were run. This is a branch-specific source audit and architecture correction only.

## 7. Immediate next task

Complete the interactive authentication call-site census and session lifecycle design, then implement the Zoon-only cookie-backed session path. Do not build a login form or protected dashboard that cannot be reached through a verified, refreshable Zoon session.


## 8. Initial platform sign-in policy — no public registration

The first independent Mother Core release is an owner-operated control plane, not a public self-service signup product.

- The already-created independent Zoon Platform Owner signs in to the existing Zoon Auth account. Do not create a replacement owner or another Auth user.
- The first release exposes **sign-in only**. Public sign-up, anonymous access, open operator registration, and automatic conversion of a signed-in Auth user into a platform operator are prohibited.
- New platform operators are created later only through a dedicated, authenticated, permission-checked invitation/provisioning workflow initiated by an authorized Platform Owner/operator. Invitation acceptance must bind the verified Zoon Auth subject to the intended canonical identity; it must never trust a browser-supplied user ID or role.
- Password recovery, MFA enrollment/recovery, session revocation, and break-glass recovery must each have explicit secure flows. Do not silently enable weaker fallback authentication if one is not implemented.
- A valid Zoon Auth session alone is not sufficient to enter Mother Core. The canonical identity must be active and hold the exact platform entry permission.
- A valid session without platform authority must receive a denied state, not be provisioned, redirected into a legacy admin page, or shown organization/customer workspaces.
- Until the cookie-backed session adapter is implemented and tested, do not ship a login form that stores tokens in localStorage or a client-only session state.

## 9. Confirmed dependency and package-lock facts at the current branch HEAD

A direct read of the current branch's `package.json` and `package-lock.json` confirms:

- `next` resolves to **16.5.1** in the lockfile.
- `@supabase/supabase-js` resolves to **2.108.2**.
- `@supabase/ssr` is absent from both the declared direct dependencies and the lockfile package entries.
- The existing generic `src/lib/supabase/client.ts` and `server.ts` nevertheless import `@supabase/ssr`, and use generic `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`. They are not suitable as the independent Zoon session adapter.
- The installed framework target is Next.js 16.5.1; the package manifest's `eslint-config-next` is pinned by range `16.2.9`. Aligning lint tooling should be considered separately and must not be bundled into the authentication dependency change without checking compatibility.

The package-manager and lockfile operation remains a local execution task. Do not add imports or hand-edit package manifests/lockfiles through the remote GitHub editor. No login UI, cookie adapter, dependency change, or test run is claimed by this audit update.
