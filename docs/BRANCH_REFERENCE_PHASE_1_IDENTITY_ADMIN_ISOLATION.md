# Branch Reference — Phase 1 Identity & Admin Isolation

> **Status:** In progress — implementation and focused regression tests added; execution/validation still pending.  
> **Branch:** `security/phase-1-identity-admin-isolation-2026-12-02`  
> **Base branch:** `main`  
> **Base commit:** `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`  
> **Documentation owner:** Zoon engineering workstream  
> **Last updated:** 2026-12-02

## 1. Purpose

This branch begins Phase 1 of the security-hardening work for Zoon's identity and tenant-boundary behavior. The objective is to establish a consistent, server-verified identity foundation before proceeding to project authorization, admin-route consistency, and regression coverage.

This is an isolated implementation branch. It is not a production deployment and must not be merged into `main` until the phase's review and acceptance criteria are satisfied.

## 2. Scope and guardrails

### In scope

- Consolidate request-level Supabase user verification.
- Support the application's recognized Supabase session-cookie formats as well as Bearer authentication.
- Ensure user and admin identity helpers share the same verified request identity.
- Preserve fail-closed behavior when identity or active-admin verification cannot be established.
- Add focused regression coverage for the identity helper before moving to project-scope and admin-route work.

### Explicitly out of scope

- No production deployment or merge to `main`.
- No database schema, RLS policy, or data changes.
- No secret rotation or modification of environment variables.
- No broad refactor of unrelated API routes.
- No change to the product's intended user-facing workflows.
- No new package dependency.

## 3. Current implementation

### Files changed

- `src/lib/auth/get-current-user.ts`
- `src/lib/auth/get-current-user.test.ts`

### Implemented behavior

1. A request-scoped `WeakMap<NextRequest, Promise<VerifiedAuthUser | null>>` caches the verification promise so repeated identity-helper calls for the same request do not repeat the Supabase Auth lookup.
2. `verifyRequestUser()` verifies the supplied access token with `supabase.auth.getUser(token)`.
3. `getCurrentUserId()` and `getCurrentAdminId()` use the shared verified identity path.
4. Cookie parsing separates the cookie name from the complete value using the first `=` delimiter, avoiding truncation of values containing additional delimiters.
5. Recognized legacy cookie names include:
   - `sb-access-token`
   - `sb-auth-token`
   - `supabase.auth.token`
   - `sb-<project-ref>-auth-token`
6. Chunked Supabase auth cookies (`.0`, `.1`, etc.) and the `base64-` encoded form are handled.
7. An explicitly present but malformed Authorization Bearer header does not silently fall back to a cookie, avoiding accidental identity mixing.
8. Admin identity still requires a matching active row in `admins` (`user_id` and `is_active = true`).
9. If the service-role key is unavailable, the admin lookup attempts the request-scoped authenticated/anon path. Any RLS or lookup failure must remain fail-closed.
10. The previous `@ts-nocheck` suppression was removed from the identity helper.
11. A focused Jest test file was added to cover missing credentials, spoofed identity headers, Bearer verification, malformed Bearer precedence, standard and chunked/base64 cookies, per-request verification reuse, inactive admins, and fail-closed anon/RLS admin lookup.

## 4. Repository test and CI inventory

The branch tree was enumerated through GitHub's recursive Git tree endpoint at the current branch commit.

- **Tracked files in the tree response:** 874 blobs.
- **Test/spec files matching the repository's Jest-style naming convention:** 124 (including the new focused identity-helper test).
- **Jest configuration:** `jest.config.js` (Jest + ts-jest; Node test environment; `**/*.test.ts`).
- **Package test script:** none currently defined in `package.json`.
- **CI workflow files:** none found under `.github/workflows/` or the inspected common CI configuration paths in this branch tree.
- **Direct helper tests before this change:** none found for `getCurrentUserId` / `getCurrentAdminId`.

The absence of a tracked CI workflow means the new focused test must currently be run in the local workspace; do not infer a passing CI result.

## 5. Security properties intended

- **Server-verified identity:** client-supplied identity headers are not treated as proof of identity.
- **Request consistency:** repeated identity reads in one request share one verification result.
- **Credential precedence:** a malformed explicit Bearer credential is not replaced by a different cookie credential.
- **Active-admin requirement:** a user is not considered an admin solely because they are authenticated.
- **Fail closed:** inability to verify the user or active-admin status returns no trusted identity.

These properties describe the intended behavior of the implementation; they are not a substitute for the test evidence listed below.

## 6. Validation status

**Not yet executed locally.** The test file has been committed, but no Jest, TypeScript, ESLint, or Next.js build result has been observed. The branch must not be described as build-clean, test-clean, or production-ready.

Repository inspection completed:

- [x] Inspect available `package.json` scripts — no test script is defined; existing scripts are `dev`, `build`, `start`, and `lint`.
- [x] Inspect Jest configuration — `jest.config.js` uses `ts-jest`, Node environment, and `**/*.test.ts`.
- [x] Inventory tracked test/spec files and CI workflow paths.
- [ ] Run focused identity tests.
- [ ] Run the repository's applicable TypeScript check.
- [ ] Run the repository's applicable lint command.
- [ ] Verify valid Bearer authentication.
- [ ] Verify valid cookie-session authentication.
- [ ] Verify missing and invalid tokens are rejected (test cases added; execution pending).
- [ ] Verify chunked and `base64-` cookie formats.
- [ ] Verify malformed/stale Bearer plus valid cookie follows the documented Bearer-precedence rule.
- [ ] Verify active admin is recognized and inactive/non-admin users are not.
- [ ] Verify admin lookup failure caused by missing service-role access/RLS remains fail-closed.
- [ ] Verify repeated helper calls in one request do not repeat Auth verification.

### Focused command to run in the local workspace

```powershell
npx jest --runInBand src/lib/auth/get-current-user.test.ts
```

Then run the existing lint command against the changed files where supported by the installed ESLint configuration. Record actual command output, environment/runtime version, and any skipped tests in this section. Never include secret values, access tokens, or private environment configuration in documentation.

## 7. Known risks and questions to close

1. **Test execution:** the newly added Jest tests have not yet been run in the user's local Node/Next environment; TypeScript/Jest transform compatibility remains unverified.
2. **Cookie compatibility:** confirm the exact cookie serialization and chunking behavior used by the installed Supabase packages and the deployed application runtime.
3. **Bearer/cookie interaction:** confirm the application does not attach an expired or malformed Bearer header alongside a valid cookie session in normal requests.
4. **Admin lookup without service role:** confirm expected RLS behavior and ensure the fallback cannot accidentally grant admin access.
5. **Runtime compatibility:** confirm `atob` and `TextDecoder` availability in the configured Node.js/Next.js runtime.
6. **Project authorization:** this change does not, by itself, prove that a user belongs to a requested project or organization. That remains a separate authorization boundary to validate in the next work items.
7. **Organization/project relationship:** validate that a client-supplied organization identifier cannot be used to cross project boundaries.
8. **CI automation:** no tracked CI workflow was found in this branch tree; test automation remains a follow-up decision rather than an assumed capability.

Do not weaken fail-closed behavior to make a failing test pass. Resolve the underlying contract or configuration issue instead.

## 8. Remaining Phase 1 work

- [ ] **1A — Identity contract:** complete review and local validation of the shared identity helper and its focused tests.
- [ ] **1B — Functions GET isolation:** inspect and correct project scoping for the Functions read path, preserving system-template visibility where intended.
- [ ] **1C — Admin API authorization:** inventory admin endpoints and existing guards before introducing or changing shared authorization logic.
- [ ] **1D — Regression tests:** extend and execute authentication, authorization, project-isolation, and admin-role tests.
- [ ] **1E — Phase closure:** review final diff, evidence, unresolved risks, and acceptance criteria before proposing any merge.

## 9. Acceptance criteria

The phase is not complete until evidence demonstrates:

- Missing or invalid credentials are rejected.
- Spoofed identity headers do not authenticate a caller.
- A project identifier supplied by the caller does not establish project membership.
- Non-members cannot perform protected project mutations.
- Non-admin and inactive-admin users cannot access protected admin operations.
- Authorized active admins retain only the access explicitly permitted by each route's policy.
- Intended system templates remain available under the documented access policy.
- Cookie and Bearer session paths behave consistently with the authentication contract.
- Failure to verify identity, membership, or admin status does not grant access.
- The complete branch diff contains only reviewed, in-scope changes and documentation.

## 10. Change log

| Date | Change | Evidence / status |
|---|---|---|
| 2026-12-02 | Created isolated branch from `main` at `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`. | Branch created; no merge or deployment. |
| 2026-12-02 | Updated `src/lib/auth/get-current-user.ts` with request-scoped verification reuse and expanded session-cookie handling. | Commit `6f970817ebc71d5038522f07ef4a173baa0d2e77`; local validation pending. |
| 2026-12-02 | Added this branch reference. | Commit `63081a0f2f95a2bb9ff8dd1e3ce872bc7c0972c6`; validation status unchanged. |
| 2026-12-02 | Added focused Jest coverage for request identity and admin lookup. | Commit `21a7d021f6e4e2f6722c6360320b5906d6a376bd`; tests not yet executed. |\n| 2026-12-02 | Added an explicit invalid-Bearer rejection case. | Commit `cdd1cda3e6fc24ec91ac730a64740830f6fdeb91`; tests not yet executed. |\n| 2026-12-02 | Added stale-Bearer plus valid-cookie precedence coverage. | Commit `d78b2a2622fd346ea738881ecff121eb708f90b9`; tests not yet executed. |
| 2026-12-02 | Enumerated the recursive branch tree and recorded test/CI inventory. | 122 test/spec files; no tracked CI workflow found in inspected paths. |

## 11. Operating rules for this branch

- Keep all implementation commits on this branch.
- Update this document whenever scope, implementation, validation evidence, risks, or decisions change.
- Separate **implemented**, **tested**, and **accepted** states; never mark one based on another.
- Record every test as passed, failed, blocked, or not run.
- Do not commit secrets, tokens, production data, or environment files.
- Do not merge, deploy, or modify production resources without explicit approval.
