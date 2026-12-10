# B3-01N — Zoon Authentication and Session Call-Site Census

**Date:** 2026-12-10  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** PARTIAL SOURCE CENSUS — session lifecycle remains unproven  
**Parent:** `docs/B3-01M_MOTHER_CORE_NEW_UI_AND_AUTH_ENTRY_CONTRACT_2026-12-09.md`  
**Scope:** Existing Zoon Auth verification, browser/server Supabase adapters, session lifecycle evidence, and Mother Core entry points.

## 1. Decision

Do not implement a sign-in form, cookie writer, refresh handler, or protected Mother Core dashboard yet.

The inspected source establishes a server-side verifier for incoming Zoon Auth tokens, but it does not establish a complete browser session lifecycle. Existing generic Supabase SSR modules are not acceptable substitutes because they use generic environment variables and the declared dependency/lockfile do not contain `@supabase/ssr`.

Continue B3-01M-A with a complete local call-site census and a separately reviewed session contract. Keep `getCurrentUserId(NextRequest)` as the API authentication authority until a replacement proves equivalent behavior.

## 2. Confirmed source findings

### 2.1 Zoon request verifier

`src/lib/auth/get-current-user.ts`:
- accepts Bearer authorization or the cookie namespace derived from `NEXT_PUBLIC_ZOON_SUPABASE_URL`;
- rejects malformed explicit Authorization rather than falling back to browser cookies;
- handles a direct Zoon auth cookie and contiguous numbered chunks;
- verifies the token with `auth.getUser(token)` using `getZoonPublicSupabaseConfig()`;
- rejects generic Supabase environment variables, legacy cookie names, and client-supplied identity headers;
- does not create, refresh, rotate, or clear browser cookies.

This is a request-token verifier, not a complete browser session adapter.

### 2.2 Generic Supabase SSR adapters are not approved for Zoon

`src/lib/supabase/client.ts`:
- imports `createBrowserClient` from `@supabase/ssr`;
- uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`;
- is not bound to the independent Zoon project.

`src/lib/supabase/server.ts`:
- imports `createServerClient` from `@supabase/ssr`;
- awaits Next.js `cookies()` and provides `getAll/setAll`;
- uses the same generic Supabase environment variables;
- catches cookie-write failures, so its existence alone is not proof of a working Zoon refresh lifecycle.

Neither module may be reused as the Zoon auth adapter without redesigning it around Zoon-only configuration and verifying the full lifecycle.

### 2.3 Dependency evidence

The current `package.json` declares:
- `next: ^16.5.1`;
- `@supabase/supabase-js: ^2.108.2`;
- no direct `@supabase/ssr` dependency.

The branch audit also records that `@supabase/ssr` is absent from the package-lock package entries. Do not hand-edit package manifests or lockfiles through a remote repository editor. Dependency selection and lockfile generation must occur through a real local package-manager operation after compatibility review.

### 2.4 Zoon-specific adapters and non-session paths

- `src/lib/supabase/zoon-config.ts` correctly accepts only `NEXT_PUBLIC_ZOON_SUPABASE_URL` and `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY`.
- `src/lib/supabase/zoon-admin.ts` is a server-only service-role adapter. It is not a browser session adapter and must not become the Mother Core operator read path.
- `src/lib/supabase/legacy-tenant-client.ts` deliberately uses generic legacy project configuration with a caller-supplied, server-verified JWT. It is not an identity source for Mother Core and must not authorize platform access.
- `src/core/desktop/mother-core-auth-bridge.ts` contains a mock entitlement/auth bridge for desktop simulation. It is not human sign-in, Zoon Auth session issuance, or canonical platform identity.

### 2.5 Mother Core entry points

- `src/app/mother-core/page.tsx` is a Client Component that directly renders the legacy `MotherCoreConsole`.
- `src/app/page.tsx` also dynamically imports and renders `MotherCoreConsole` in the `mother_core` tab.
- `src/app/layout.tsx` provides the global store provider; it does not establish a platform authorization boundary.
- The inspected route tree contains no dedicated `sign-in`, `login`, or `auth/callback` page, and no root `middleware.ts` or `proxy.ts` entry.

This route/path inventory does not prove that no sign-in controls exist inside a differently named component. The complete interactive call-site census remains open.

## 3. What is not proven

No end-to-end evidence currently proves:
1. a browser sign-in component using the independent Zoon project;
2. secure cookie creation and attributes;
3. refresh-token rotation and numbered-cookie chunk updates;
4. sign-out and cookie clearing;
5. expired/invalid session handling and safe redirect behavior;
6. CSRF/origin protection for session-changing operations;
7. browser-to-server continuity across protected pages and API handlers;
8. password recovery, MFA enrollment/recovery, or session revocation flows.

Do not infer these capabilities from the existence of `getCurrentUserId`, the generic SSR modules, or the desktop mock bridge.

## 4. Required local exhaustive census

Before implementation, run a source search from the actual worktree across application, component, domain, and library code for at least:

```text
signInWithPassword
signInWithOAuth
signUp
signOut
onAuthStateChange
refreshSession
setSession
exchangeCodeForSession
createBrowserClient
createServerClient
document.cookie
localStorage
cookies(
```

Classify every match as:
- independent Zoon human authentication;
- legacy/generic Supabase authentication;
- customer/tenant authentication;
- desktop/device simulation;
- unrelated application session state.

Record file path, caller, project configuration source, cookie/session effects, and whether the path is reachable from Mother Core. Do not treat a text match as proof of a functioning flow; inspect the complete call chain.

## 5. Approved next sequence

1. Complete the local call-site census above and inspect the actual sign-in UI, if any.
2. Select a supported cookie-backed SSR dependency compatible with the installed Next.js 16.5.1 and Supabase JS versions.
3. Add the dependency through a real package-manager operation, updating manifest and lockfile together.
4. Implement Zoon-only browser/server session adapters using `getZoonPublicSupabaseConfig()`.
5. Test cookie set, refresh, chunking, cache behavior, sign-out, expiry, invalid token, and rejection of generic/Remony cookies.
6. Keep public registration disabled. The first release is sign-in only for the already bootstrapped independent Platform Owner.
7. Only after session evidence passes, implement the server-authorized Mother Core route and the new independent UI shell described by B3-01M.
8. Keep the operator registry read path separate under B3-01L; do not use the current subject-bound identity reader to enumerate operators.

## 6. Non-actions and verification limits

- This is a source-audit document only.
- No application source, package manifest, lockfile, database, role, grant, policy, or credential was changed.
- No tests, typecheck, lint, build, or browser session test was run.
- No live Supabase, Neon, or Remony connection was made.
- No owner was created and no user/customer identity was imported.
- No merge or deployment occurred.

**Conclusion:** Zoon has a sound starting point for verifying an incoming Zoon Auth token, but no proven Zoon browser session lifecycle. B3-01M-A remains open until the exhaustive call-site census and real cookie-backed session tests are completed.
