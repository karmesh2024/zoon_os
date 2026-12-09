# B3-01K — Mother Core Server Entry & Session Adapter Audit

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** Source audit completed; implementation intentionally not started  
**Scope:** Mother Core page entry, existing Zoon Auth verification, Next.js 16 server request APIs, and Supabase client boundaries.

## Executive decision

Mother Core must become a server-authorized platform surface before any operator registry data is connected to its UI.

Protecting only `/mother-core` is insufficient: the root client page also imports and renders `MotherCoreConsole` directly inside its `mother_core` tab. Both entry points must converge on one server-authorized route. The preferred direction is to remove the direct console embedding from the root client page and make that tab navigate to `/mother-core`, then enforce the platform permission at the server page boundary.

The existing Zoon request verifier is a useful foundation, but its public contract accepts `NextRequest`. A server component receives request context through Next.js asynchronous request APIs instead. The next implementation should share one verified-header authentication primitive rather than duplicate cookie parsing or create a second identity authority.

No database changes, secret access, service-role reads, Remony access, or production changes are authorized by this audit.

## Evidence reviewed

- `src/app/mother-core/page.tsx`
- `src/app/page.tsx`
- `src/app/layout.tsx`
- `src/lib/auth/get-current-user.ts`
- `src/lib/auth/get-current-user.test.ts`
- `src/lib/auth/resolve-current-platform-principal.ts`
- `src/lib/auth/require-platform-permission.ts`
- `src/lib/auth/zoon-identity-repository.ts`
- `src/lib/supabase/zoon-config.ts`
- `src/lib/supabase/zoon-admin.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/client.ts`
- `src/services/mother-core/mc-supabase-client.ts`
- `src/services/mother-core/mc-developer-service.ts`
- `src/services/mother-core/mc-mutation-boundary.ts`
- `src/app/api/platform/diagnostics/identity-database/route.ts`
- `package.json`
- Repository tree at commit `54c814014a18da52a14caa263722b8d1b243e670`

## Findings

### 1. Mother Core currently has two UI entry paths

- `src/app/mother-core/page.tsx` is a client page and directly renders `MotherCoreConsole`; it performs no server-side platform permission check.
- `src/app/page.tsx` is also a client page. It dynamically imports `MotherCoreConsole` and renders it inside the `mother_core` tab.
- Consequently, adding a guard only to `/mother-core` would leave a second UI path to the same console.
- `src/app/layout.tsx` is a server component but currently renders the global store provider and children without a platform authorization boundary.

**Decision:** the root page must not instantiate `MotherCoreConsole` directly. Its Mother Core tab should navigate to the guarded `/mother-core` route. The guarded page remains the only route-level entry to the console. API authorization remains mandatory independently of page authorization.

### 2. Existing Zoon request authentication is project-bound

`get-current-user.ts`:

- Accepts a `NextRequest`.
- Accepts an explicit Bearer token or the cookie namespace derived from `NEXT_PUBLIC_ZOON_SUPABASE_URL`.
- Rejects malformed explicit Authorization headers rather than falling back to cookies.
- Handles the direct Zoon auth cookie and contiguous numbered chunks.
- Verifies the access token with Supabase Auth `getUser(token)` using only Zoon URL and anon key.
- Does not accept generic Supabase environment variables, legacy cookie names, or client-supplied identity headers.
- Existing tests cover Bearer verification, project-cookie isolation, chunk reassembly, incomplete chunks, spoofed headers, and malformed Authorization behavior.

This is the correct identity source to preserve. It is not acceptable to replace it with a lookup in the legacy `admins` table for platform authorization.

### 3. Server-component adaptation must use Next.js 16 async request APIs

The package declares Next.js `^16.5.1`. Next.js 16 removed synchronous access to request APIs such as `cookies()` and `headers()`; server components must await them.

A server page can obtain incoming headers through `await headers()` from `next/headers`. The cleanest minimal adaptation is to refactor the existing verifier around a shared `Headers`-based primitive, while retaining the current `NextRequest` API as a thin adapter for route handlers.

This avoids:
- a second cookie parser;
- a weaker page-only authentication path;
- a dependency on the legacy `admins` table;
- accepting a user ID or role supplied by the browser.

The server page must resolve the canonical platform principal from the verified Zoon Auth subject and require the exact `PLATFORM`-scoped permission `platform.users.read` (or a separately approved Mother Core entry permission if the permission catalog is intentionally changed). The page guard and every data API guard are separate controls.

### 4. Do not reuse the generic legacy Supabase SSR clients

The files `src/lib/supabase/server.ts` and `src/lib/supabase/client.ts` import `@supabase/ssr` but use generic `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Those variables are not a safe source for the new Zoon identity boundary because they may point to a different project, including Remony.

The audited `package.json` declares `@supabase/supabase-js` but does not declare `@supabase/ssr` as a direct dependency. Do not build a new Zoon auth boundary on those generic modules or silently add a new SSR dependency before the actual sign-in and cookie lifecycle is understood.

The Zoon-specific `getZoonPublicSupabaseConfig()` and the existing `getCurrentUserId` verifier are the approved starting point for the guarded page.

### 5. Mother Core browser data client is not an authority boundary — and legacy service calls are currently contained

`mc-supabase-client.ts` creates a browser-safe client with Zoon public URL and anon key. That is preferable to exposing a service-role key, but it does not establish platform authority.

An important positive finding from `mc-mutation-boundary.ts`: both `assertMotherCoreServerRead()` and `assertMotherCoreServerMutation()` unconditionally throw `MOTHER_CORE_SERVER_AUTHORITY_REQUIRED`. The Mother Core services call these guards before reaching their Supabase operations. Therefore, those legacy service calls are currently contained and do not constitute a functioning server-backed registry. Do not remove these guards until their replacement APIs and authorization tests are accepted.

The current Mother Core UI also contains hardcoded demonstration artifacts and customer-like evidence. These must remain visibly quarantined as demo fixtures and must never be presented as canonical platform operator or customer records.

**Decision:** do not connect the operator registry to `getMCClient()`. The operator registry must use its own server-only repository/API and the dedicated, separately constrained database read path described in B3-01J and B3-01L.

### 6. Root middleware/proxy and sign-in lifecycle are not established by this audit

The inspected repository tree did not show a root or `src`-level `middleware.ts` or `proxy.ts`. Guessed `src/app/login/page.tsx` and `src/app/auth/callback/route.ts` paths were not present. This does not prove that no authentication UI or cookie writer exists elsewhere.

Before implementing the page gate, identify the actual sign-in component, its Zoon Supabase client, and the exact cookie-writing/refresh path. Do not invent a login redirect destination or assume a middleware refresh flow exists.

## Implementation sequence

1. Trace the real Zoon sign-in path and verify how the project-specific auth cookie is created, refreshed, and cleared.
2. Refactor token verification to one shared `Headers`-based primitive; preserve existing NextRequest callers and all existing isolation tests.
3. Add a server-only resolver for the verified request headers that resolves the canonical platform principal and exact platform permission.
4. Convert `/mother-core` to a Server Component. Await Next.js request headers, enforce the approved entry permission, and only then render the client console.
5. Remove the direct `MotherCoreConsole` import/render from the root client page; make its tab navigate to the guarded route.
6. Add tests for unauthenticated, authenticated-but-noncanonical, canonical-without-permission, authorized Platform Owner, expired/invalid token, and identity DB unavailable.
7. Separately complete the B3-01J/B3-01L database design for the read-only operator registry. Do not use the subject-bound reader to enumerate other users and do not use `service_role`.
8. Only after the page boundary and API/database read boundary are verified should the UI panel be connected to `GET /api/platform/operators`.

## Acceptance criteria

- No route or client-side tab can render Mother Core without passing the server entry guard.
- Root page does not bundle or directly instantiate the Mother Core console.
- Authentication uses only the independent Zoon Auth project and its project-specific session.
- Platform authority comes only from canonical `identity.platform_role_assignments` and platform permissions.
- No lookup in legacy `admins`, organization roles, project memberships, or Remony data authorizes Mother Core.
- API guards remain active even when the page guard passes.
- No service-role credential is used for operator registry reads.
- Existing identity isolation tests remain passing; new server-entry tests cover all failure modes.
- No database migration is applied as part of this page-entry task.

## Verification status

This was a remote source audit only. No local test, typecheck, lint, build, browser verification, database query, migration, or deployment was run. Those remain open acceptance items.
