# Branch Reference — Phase 1 Identity & Admin Isolation

> **Status:** In progress — Phase 1A focused identity validation completed; Phase 1B Functions GET isolation implementation and focused regression tests passed locally. Compatibility review and remaining Phase 1 work are pending.  
> **Branch:** `security/phase-1-identity-admin-isolation-2026-12-02`  
> **Base branch:** `main`  
> **Base commit:** `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`  
> **Documentation owner:** Zoon engineering workstream  
> **Last updated:** 2026-12-03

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
- `src/app/api/zoon/functions/route.ts` (Phase 1B GET hardening)
- `src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts` (Phase 1B regression coverage)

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
11. A focused Jest test file covers missing credentials, spoofed identity headers, Bearer verification, malformed Bearer precedence, standard and chunked/base64 cookies, per-request verification reuse, active-admin acceptance, inactive-admin rejection, and fail-closed anon/RLS admin lookup.
12. Phase 1B hardens `GET /api/zoon/functions`: a `projectId` query parameter cannot override the trusted project context; a mismatch returns `403 PROJECT_SCOPE_MISMATCH`.
13. Developer reads of project-owned functions require `DATABASE_VERIFIED_MEMBERSHIP`; developers without verified membership receive only explicitly marked `is_system = true` templates.
14. Admin reads remain limited to the explicitly selected project context plus system templates; cross-project admin browsing remains deferred to a dedicated admin API.
15. Project-owned functions and system templates are fetched in separate database queries and merged, avoiding a user-controlled PostgREST `.or(...)` filter and preventing unassigned legacy rows from being treated as global templates.

## 4. Repository test and CI inventory

The branch tree was enumerated through GitHub's recursive Git tree endpoint at the current branch commit.

- **Tracked files in the tree response:** 874 blobs.
- **Test/spec files matching the repository's Jest-style naming convention:** 123 (122 inventoried before adding the focused identity-helper test, plus this one new file).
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

**Local validation executed on 2026-12-02 and 2026-12-03.** The focused identity-helper Jest suite has an earlier recorded pass of 11/11 tests; the latest supplied rerun in the 2026-12-03 execution log passed 10/10 tests. The Phase 1B Functions lifecycle regression suite passed (12/12 tests), including trusted-scope query-override rejection and system-only visibility for developers without verified membership. ESLint on the two Phase 1B files reports 15 errors and 4 warnings; the same 15 errors and 4 warnings were reproduced on the clean `main` baseline before the targeted Phase 1B typing cleanup. The seven additional lint errors introduced by Phase 1B changes were removed; no new lint violations remain relative to that baseline. A standalone `npx tsc --noEmit` previously reported four errors in `src/tests/developer-workspace/canonical-component-lifecycle.test.ts`; the same four errors were reproduced on a clean `origin/main` worktree at base commit `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`. These are confirmed baseline errors, not introduced by this branch. A post-Phase-1B `npm run build` was executed locally on 2026-12-03 and completed successfully on Next.js 16.2.9: compilation, Next.js TypeScript phase, page-data collection, all 41 static pages, and optimization completed. It emitted one non-fatal Turbopack NFT-tracing warning on the business-gate import chain through `next.config.ts`; this warning is not a build failure and remains a separate investigation item. The branch is not production-ready or approved for merge.

Repository inspection completed:

- [x] Inspect available `package.json` scripts — no test script is defined; existing scripts are `dev`, `build`, `start`, and `lint`.
- [x] Inspect Jest configuration — `jest.config.js` uses `ts-jest`, Node environment, and `**/*.test.ts`.
- [x] Inventory tracked test/spec files and CI workflow paths.
- [x] Enumerate 31 tracked Admin API route handlers on the branch and perform an initial static search for explicit active-admin checks and global Next.js middleware/proxy. No `getCurrentAdminId()` call or tracked `middleware.ts` / `proxy.ts` was found; detailed route-by-route review and validation of any external access layer remain open.
- [x] Run focused identity tests: `npx jest --runInBand src/lib/auth/get-current-user.test.ts` — 1 suite passed; 11/11 tests passed.
- [x] Run standalone TypeScript check on the branch and baseline: `npx tsc --noEmit` reports four TS errors in `src/tests/developer-workspace/canonical-component-lifecycle.test.ts` at lines 263, 280, 518, and 527. The exact same four errors were reproduced in a clean worktree of `origin/main` at base commit `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`; they are confirmed pre-existing baseline errors and are not caused by this branch. No unrelated TypeScript fixes were included in Phase 1.
- [x] Run ESLint on changed files: `npx eslint src/lib/auth/get-current-user.ts src/lib/auth/get-current-user.test.ts` — exited without diagnostics (success).
- [x] Run production build after Phase 1B: `npm run build` — Next.js 16.2.9 build completed successfully; compile, Next.js TypeScript phase, page-data collection, 41/41 static pages, and optimization succeeded. One non-fatal Turbopack NFT-tracing warning remains on the business-gate import chain (see Known risks).
- [x] Verify valid Bearer authentication — covered by passing focused test.
- [x] Verify valid cookie-session authentication — standard and chunked/base64 cookie cases passed.
- [x] Verify missing and invalid tokens are rejected — covered by passing tests.
- [x] Verify chunked and `base64-` cookie formats — covered by passing test.
- [x] Verify malformed/stale Bearer plus valid cookie follows the documented Bearer-precedence rule — covered by passing tests.
- [x] Add and execute a dedicated positive active-admin authorization test; the expanded 11-test suite passed locally.
- [x] Verify admin lookup failure caused by missing service-role access/RLS remains fail-closed — covered by passing test.
- [x] Verify repeated helper calls in one request do not repeat Auth verification — covered by passing test.
- [x] Verify local Git worktree remained clean after validation — `git status --short --branch` showed a clean, synchronized branch.
- [x] Run updated Functions lifecycle regression suite: `npx jest --runInBand src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts` — 1 suite passed; 12/12 tests passed, including Gate 5A (Alpha cannot override trusted scope to Beta) and Gate 5B (unverified developer receives system templates only). Executed locally on 2026-12-03.
- [x] Run combined Phase 1A + Phase 1B focused regression suites in one Jest invocation: `npx jest --runInBand src/lib/auth/get-current-user.test.ts src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts` — 2 suites passed; 23/23 tests passed, 0 snapshots. Executed locally on 2026-12-03.

### Focused commands and latest local evidence

```powershell
npx jest --runInBand src/lib/auth/get-current-user.test.ts
npx jest --runInBand src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts
npx eslint src/app/api/zoon/functions/route.ts src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts
```

The identity-helper Jest suite has an earlier recorded pass of 11/11 and a latest supplied rerun of 10/10; the Phase 1B Functions lifecycle suite passed 12/12. ESLint on the Phase 1B files currently reports 15 errors and 4 warnings, matching the previously measured `main` baseline (15 errors / 4 warnings); the seven incremental errors caused by Phase 1B edits were removed by the targeted type changes in commits `f6793cbec2acf0850def2a1dd007f5b77cd02cc6` and `1c02cf3e5761469d21803f70923de3f4122b5cb6`. The warnings are also baseline. Do not describe this ESLint run as clean. A post-Phase-1B `npm run build` completed successfully on Next.js 16.2.9: compilation, build-time TypeScript, page-data collection, 41/41 static pages, and optimization succeeded. It emitted one non-fatal Turbopack NFT-tracing warning associated with `next.config.ts` and the import chain through `business-domain-repository.ts`, `business-domain-service.ts`, `real-business-operation-gate-service.ts`, and `BusinessOperationGateStudio.tsx` to `/business/gate`. This warning is outside the identity-helper files and remains a separate investigation item. Never include secret values, access tokens, or private environment configuration in documentation.

## 7. Known risks and questions to close

1. **Standalone TypeScript baseline:** `npx tsc --noEmit` reports four errors in `src/tests/developer-workspace/canonical-component-lifecycle.test.ts` (two `scope` type mismatches, a missing `id`, and a `connection_id` property mismatch). The exact same four errors were reproduced on a clean `origin/main` worktree at base commit `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`. They predate this branch and remain a separate repository cleanup item.
2. **Cookie compatibility:** confirm the exact cookie serialization and chunking behavior used by the installed Supabase packages and the deployed application runtime.
3. **Bearer/cookie interaction:** confirm the application does not attach an expired or malformed Bearer header alongside a valid cookie session in normal requests.
4. **Admin lookup without service role:** confirm expected RLS behavior and ensure the fallback cannot accidentally grant admin access.
5. **Runtime compatibility:** confirm `atob` and `TextDecoder` availability in the configured Node.js/Next.js runtime.
6. **Project authorization:** this change does not, by itself, prove that a user belongs to a requested project or organization. That remains a separate authorization boundary to validate in the next work items.
7. **Organization/project relationship:** validate that a client-supplied organization identifier cannot be used to cross project boundaries.
8. **Turbopack tracing warning:** the successful `next build` emitted a non-fatal NFT tracing warning involving the business-gate import chain and `next.config.ts`; investigate separately before treating deployment packaging as fully clean.
9. **CI automation:** no tracked CI workflow was found in this branch tree; test automation remains a follow-up decision rather than an assumed capability.
10. **Preliminary Admin API authorization gap:** static inspection of all 31 tracked `src/app/api/admin/**/route.ts` handlers found no direct `getCurrentAdminId()` usage and no tracked Next.js `middleware.ts` or `proxy.ts` enforcing a global API guard. Several handlers access privileged `supabaseServiceRole` data or perform sensitive mutations. This is a high-priority potential authorization gap, not yet a runtime-confirmed exploit: inspect each route's complete control flow, any imported custom guards, deployment/network-level access controls, and existing tests before deciding remediation. Do not assume an `/api/admin` URL prefix, project-scope helper, client-side page guard, or RLS protects a service-role query.

Do not weaken fail-closed behavior to make a failing test pass. Resolve the underlying contract or configuration issue instead.

## 8. Remaining Phase 1 work

- [x] **1A — Identity contract:** implementation and focused local validation completed (11/11 Jest tests); broader review and compatibility checks remain part of phase closure.
- [x] **1B — Functions GET isolation implementation and focused regression:** committed and locally tested (12/12 Jest tests). Reads are bound to trusted project scope, require verified developer membership for project-owned functions, and expose only explicitly marked system templates globally. Compatibility review and broader validation remain pending.
- [ ] **1C — Admin API authorization:** initial inventory of 31 `src/app/api/admin/**/route.ts` handlers completed. Static review did not find `getCurrentAdminId()` usage in those handlers or a tracked global `middleware.ts` / `proxy.ts`; detailed per-route authorization classification, external-edge assumptions, and safe remediation remain pending.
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
| 2026-12-02 | Added a dedicated positive active-admin authorization regression test. | Commit `d35b03503f6606c6d25ab0999241fec3096a00b5`; local execution pending. |
| 2026-12-02 | Added this branch reference. | Commit `63081a0f2f95a2bb9ff8dd1e3ce872bc7c0972c6`; validation status unchanged. |
| 2026-12-02 | Added focused Jest coverage for request identity and admin lookup. | Commit `21a7d021f6e4e2f6722c6360320b5906d6a376bd`; tests not yet executed. |
| 2026-12-02 | Added an explicit invalid-Bearer rejection case. | Commit `cdd1cda3e6fc24ec91ac730a64740830f6fdeb91`; tests not yet executed. |
| 2026-12-02 | Added stale-Bearer plus valid-cookie precedence coverage. | Commit `d78b2a2622fd346ea738881ecff121eb708f90b9`; tests not yet executed. |
| 2026-12-02 | Enumerated the recursive branch tree and recorded test/CI inventory. | 122 test/spec files before adding the new identity test; no tracked CI workflow found in inspected paths. |
| 2026-12-02 | Validated identity helper and branch build locally. | Initial focused Jest run: 10 tests passed; ESLint on both changed files exited cleanly; `npm run build` succeeded including Next.js TypeScript phase and 41/41 static pages. Build emitted one non-fatal Turbopack NFT tracing warning on the business-gate import chain. |

| 2026-12-02 | Completed expanded local validation and confirmed TypeScript baseline. | Focused Jest: 1 suite / 11 tests passed, including positive active-admin authorization; ESLint on both changed files exited without diagnostics. Standalone TypeScript check reports four errors, reproduced identically on clean `origin/main` baseline commit `4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d`; classified as pre-existing and out of scope. |
| 2026-12-02 | Added Phase 1B Functions GET regression cases. | Commit `b0176040400220d4630b09a80b9c6a1513fa2a2c`; covers cross-project query override and unverified developer system-only visibility. Local execution pending. |
| 2026-12-02 | Bound Functions GET reads to trusted project scope. | Commit `bf572390946470b8a9240291572bfb17b4e6265e`; separates project-owned reads from explicit system-template reads, requires verified membership for developer project reads, rejects mismatched query scope, and excludes unassigned legacy rows. Local execution pending. |

| 2026-12-03 | Removed the seven incremental Phase 1B ESLint errors with explicit project-scoped entity typing in the route and typed mock-row assertions in the regression suite. | Commits `f6793cbec2acf0850def2a1dd007f5b77cd02cc6` and `1c02cf3e5761469d21803f70923de3f4122b5cb6`; local ESLint now matches the measured `main` baseline (15 errors / 4 warnings), not a clean lint run. |
| 2026-12-03 | Executed Phase 1B Functions lifecycle regression suite locally. | `npx jest --runInBand src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts` — 1 suite passed, 12/12 tests passed, including Gate 5A and Gate 5B. |

| 2026-12-03 | Re-ran repository-wide TypeScript validation after Phase 1B typing fixes. | `npx tsc --noEmit` reports the same four pre-existing errors in `src/tests/developer-workspace/canonical-component-lifecycle.test.ts` (lines 263, 280, 518, 527), previously reproduced on clean `main` baseline `4affe45`; no additional TypeScript errors observed. This is a non-clean repository-wide check, not a full TypeScript pass. |
| 2026-12-03 | Re-ran the production build after Phase 1B implementation and regression fixes. | `npm run build` on Next.js 16.2.9 succeeded: compilation, Next.js TypeScript phase, page-data collection, 41/41 static pages, and optimization completed. One non-fatal Turbopack NFT-tracing warning remains in the business-gate import chain; no build failure was reported. |

## 10.1 Phase 1C — Admin route classification (static review)

The initial 31-file inventory was followed by a route-level static classification. This remains source inspection, not a runtime penetration test.

### A. Platform administration and privileged operations

The following route families expose platform configuration, privileged database access, knowledge management, storage, or agent/template mutation. Static review did not find a direct `getCurrentAdminId()` call in these route handlers:

- Agent builder/config/store and agent knowledge/version/test routes.
- Database catalog, saved connections, connector test, and database query routes.
- Knowledge Vault documents, glossary, RAG, audit, scan, constitution, and agent summary routes.
- Swarm template import/export and management, routing test, orchestration traces, and MTS demo.

Several handlers directly use `supabaseServiceRole` or perform sensitive operations. A route prefix such as `/api/admin` is not an authorization mechanism. A shared Platform Admin guard is a likely fit for platform-only operations, subject to verifying actual UI/API consumers and intended operator roles before implementation.

### B. Project-scoped routes are not automatically authenticated

Static review found project-scoping helpers in:
- `src/app/api/admin/agents/route.ts`
- `src/app/api/admin/database/connections/route.ts`
- `src/app/api/admin/swarm-templates/route.ts`

These helpers filter or constrain project-owned records and prevent some cross-project mutations, but their presence alone does not establish a Supabase-verified caller identity or verified project membership. Review each route's full trust chain before accepting it as an authorization boundary.

### C. Business Domain / Phase 2 actor authorization

Static review identified client-controlled or default actor context patterns that require a separate tenant-actor authorization design:
- `src/app/api/admin/phase2/semantic-memory/route.ts`: POST/PATCH consume `context.actor_role` supplied in the request body for `checkAuthority`; GET constructs a fixed `HR_MANAGER` actor context.
- `src/app/api/admin/phase2/onboarding/route.ts`: accepts `actorId` / `actorRole` from the body and defaults the role to `HR_MANAGER`.
- Other Phase 2 handlers accept tenant/business context and need review for authenticated actor binding, tenant membership, and authority checks.

Do not replace these business roles with Platform Admin checks. The correct design is to derive actor identity from verified authentication, resolve tenant/company membership server-side, and derive the effective business role from trusted records before applying the existing authority rules.

### D. Phase 1C implementation decision

Use two distinct authorization layers:
1. **Platform Admin authorization** for platform administration endpoints, backed by verified Supabase identity and an active admin record.
2. **Tenant Actor authorization** for Business Domain endpoints, backed by verified identity, trusted tenant/company membership, and server-resolved business role.

Before implementation, complete caller/consumer mapping and inspect any external deployment gateway or access restrictions. No code changes were made as part of this classification. Add regression tests for unauthenticated, authenticated non-admin, inactive admin, authorized platform admin, cross-project, and spoofed tenant-role cases as appropriate to each route family.


## 10.2 Phase 1C — UI/API consumer mapping and second-pass findings

This section records the consumer mapping performed against the branch tree and source files on 2026-12-03. It is a static repository review; it does not establish whether an external gateway, hosting control, or network restriction exists in the deployed environment.

### A. Confirmed UI/API consumer paths

- **Agent Builder:** `src/app/admin/agent-builder/page.tsx` renders `AgentBuilderChat`. `src/components/zoon-os/admin/AgentBuilderChat.tsx` calls `/api/admin/agent-builder` and `/api/admin/agents/[agentKey]/test`. `AgentBuilderWizardModal.tsx` calls agent knowledge, database connections/catalog/connector-test, agent config, knowledge upload, suggest, and avatar-upload endpoints. `AgentTestSandboxModal.tsx`, `AgentSystemConfig.tsx`, `DatabaseCatalogModal.tsx`, and `DatabaseConnectorsTab.tsx` add related calls to those route families.
- **Knowledge Vault:** `src/app/admin/knowledge-vault/page.tsx` composes the Knowledge Vault components. Confirmed callers include `AgentSelector.tsx` (agent config), `KnowledgeAssetManager.tsx` (documents), `BusinessGlossaryEditor.tsx` (glossary), `KnowledgeChangeLog.tsx` (audit and scan), `RagSettingsPanel.tsx` (RAG), and `KnowledgeCards.tsx` (constitution).
- **Routing Playground:** `src/app/admin/routing/page.tsx` calls `/api/admin/routing/test`.
- **MTS Demo:** `src/app/admin/mts-demo/page.tsx` calls `/api/admin/mts-demo` for pipeline and execution requests.
- **Agent Store:** `src/app/admin/agent-store/page.tsx` renders `AgentStoreView`; its complete route-consumer mapping remains open and must be finished before implementation decisions for the Agent Store route family.
- **Agent versions:** `src/app/admin/agent-store/[key]/versions/page.tsx` calls the per-agent versions endpoint.

The route consumers are browser-facing application code. Their existence does not prove that the corresponding server endpoints are protected. A client-side page or component is not an authorization boundary.

### B. Second-pass route observations requiring priority review

1. **Database query execution — high priority:** `src/app/api/admin/database/query/route.ts` accepts an optional caller-supplied `customUrl`, constructs a database adapter, and executes `executeReadOnly`. The inspected handler contains no visible Supabase identity or admin guard. The SELECT-only adapter restriction is a query-operation constraint, not caller authorization or tenant isolation. Validate the adapter's DSN restrictions, network egress behavior, connection allow-listing, and whether the endpoint is reachable outside a trusted operator boundary before classifying exploitability.
2. **Avatar upload — high priority:** `src/app/api/admin/agent-builder/upload-avatar/route.ts` uses `supabaseServiceRole` to write to the public `zoon-media` bucket and returns a public URL. The inspected handler performs file-presence, MIME-prefix, and size checks, but no visible caller authentication or active-admin check. Review actual storage policy, content validation, rate limiting, and intended access model.
3. **Knowledge Vault documents — high priority:** `src/app/api/admin/knowledge-vault/[agentKey]/documents/route.ts` uses `supabaseServiceRole` for document operations. The Knowledge Vault UI has confirmed callers, but the inspected route does not show an identity guard. Review all methods and ownership checks before choosing a shared guard.
4. **Phase 2 onboarding actor identity:** `src/app/api/admin/phase2/onboarding/route.ts` accepts `actorId` and `actorRole` from the body and defaults them to `usr-admin-01` and `HR_MANAGER`. It currently constructs an in-memory onboarding event; the supplied actor values must not be treated as authenticated identity if this route is retained or expanded.
5. **Phase 2 semantic memory actor authority:** `src/app/api/admin/phase2/semantic-memory/route.ts` GET constructs a fixed `HR_MANAGER` actor context, while POST/PATCH pass the body-provided `context.actor_role` into `checkAuthority`. This is a business-actor trust issue, distinct from Platform Admin authorization. Resolve actor identity, tenant/company membership, and effective business role on the server before relying on the authority check.
6. **Project-scoped routes:** `agents`, `database/connections`, and `swarm-templates` use project-scope helpers. These helpers constrain records but do not by themselves prove authenticated identity or verified membership. Each method still needs an explicit authorization contract.

### C. Shared UI and edge controls checked

- The recursive branch tree contains 31 tracked Admin API route handlers.
- No tracked root or `src/` Next.js `middleware.ts` / `proxy.ts` was found in the branch tree.
- No `src/app/admin/layout.tsx` was found in the inspected tree; the inspected Admin pages render their feature components directly. This is not proof that an external gateway or hosting-level access control is absent.
- The existing `getCurrentAdminId(request)` helper verifies Supabase identity and requires an active `admins` row. The existing `resolveTrustedActorScope` is designed around Developer project scope and currently maps an active admin to an admin-bypass scope; it should not be applied indiscriminately to tenant business roles or assumed to be a complete route guard without route-specific policy.

### D. Safe implementation sequence

1. Finish the remaining consumer map, including Agent Store and all route methods; inspect imported helpers and tests for every route family.
2. Establish the intended operator and tenant actor for each endpoint. Separate platform administration, Developer project operations, tenant business workflows, and demo/test endpoints.
3. Confirm deployment/network-level restrictions with the deployment configuration owner; repository inspection alone cannot settle this.
4. Add route-level regression tests before code changes: unauthenticated, authenticated non-admin, inactive admin, active platform admin, cross-project request, and spoofed tenant actor/role as applicable.
5. Implement a small cohesive route family at a time. Prefer a shared, server-side authorization primitive with explicit policy parameters; do not introduce a blanket guard that would break legitimate tenant workflows or demo behavior.
6. Re-run focused Jest tests, lint on changed files, TypeScript baseline comparison, and production build as appropriate. Record actual local evidence; do not infer test results from static review.

No application route code was changed during this second-pass review. No production, database, secret, or `main` branch changes were made.



### E. Completion of the second-pass consumer and Phase 2 review

Additional source inspection on 2026-12-03 established:

- **Agent Store:** `src/app/admin/agent-store/page.tsx` renders `AgentStoreView`; that component calls `GET /api/admin/agent-store` to load the store and `POST /api/admin/agent-store` for actions. Its endpoint therefore supports an active UI workflow and must be included in the platform-admin/developer-workspace authorization classification rather than treated as an unused route.
- **Phase 2 Knowledge Intake:** `src/app/api/admin/phase2/knowledge/route.ts` accepts a caller-provided `TenantContext` and passes it to `ingestHRKnowledgeDocument`. The handler checks only that `context.tenant_id` exists; it does not bind actor identity, tenant membership, or business role to a verified server-side identity in the inspected code.
- **Phase 2 Business Process:** `src/app/api/admin/phase2/process/route.ts` likewise accepts a caller-provided `TenantContext`, checks only for `tenant_id`, then binds a capability and may execute an ExecutionPlanIR against `POSTGRES_URL` / `SUPABASE_DATABASE_URL`. The inspected route does not show authenticated actor binding or tenant authorization. This is high priority because the path can reach a database-backed execution runtime; review the executor's own tenant/data boundary and actual route reachability before concluding exploitability.
- **Phase 2 scope distinction:** The Knowledge Intake, Business Process, Semantic Memory, and Onboarding routes represent tenant/business workflows, not automatically Platform Admin-only operations. They need a trusted tenant actor resolver that derives actor ID, company/tenant membership, and business role from server-side records. A valid Supabase user alone is not sufficient to establish HR_MANAGER or another business role.
- **Next.js shared configuration:** The inspected `next.config.ts` contains only an empty configuration object. No repository-level global auth redirects/rewrites or headers were visible there. This still does not establish the absence of controls in the hosting provider, reverse proxy, API gateway, or infrastructure outside the repository.

### F. Authorization design boundary — do not conflate identities

The existing `getCurrentAdminId(request)` is suitable as the identity-plus-active-platform-admin-record check for Platform Admin routes. `resolveTrustedActorScope` is a Developer project scope resolver: it resolves a verified Supabase user and an active admin bypass, or developer project membership. It does not resolve a tenant business role or tenant membership. Therefore:

- Platform Admin endpoints should require verified Supabase identity **and** an active admin record, with explicit per-route policy for sensitive operations.
- Developer project endpoints should require verified identity plus server-verified project membership and ownership/scope checks.
- Business Domain endpoints should require verified identity plus server-resolved tenant/company membership and a server-resolved business role; body-supplied `actor_id`, `actor_role`, or `TenantContext` fields must never be authoritative.
- Demo/test endpoints should be explicitly identified and isolated from production data and privileged credentials; they must not inherit a weaker policy accidentally because they are labeled as demos.

No route implementation was changed during this addendum. This is a static review and policy classification only; the deployment boundary, adapter/executor internals, and all route-specific runtime behavior remain to be verified before implementation.

## 11. Operating rules for this branch

- Keep all implementation commits on this branch.
- Update this document whenever scope, implementation, validation evidence, risks, or decisions change.
- Separate **implemented**, **tested**, and **accepted** states; never mark one based on another.
- Record every test as passed, failed, blocked, or not run.
- Do not commit secrets, tokens, production data, or environment files.
- Do not merge, deploy, or modify production resources without explicit approval.



| 2026-12-03 | Recorded the latest supplied post-Phase-1B build and identity-test evidence. | `npm run build` succeeded on Next.js 16.2.9 with 41/41 static pages and one non-fatal Turbopack NFT-tracing warning; latest supplied identity-helper Jest rerun passed 10/10 tests (an earlier 11/11 run remains recorded). |


| 2026-12-03 | Executed combined Phase 1A identity and Phase 1B Functions regression tests. | Local Jest run: 2/2 suites passed, 23/23 tests passed, 0 snapshots; both focused suites passed together in one invocation. |


| 2026-12-03 | Completed initial static inventory of Admin API route handlers for Phase 1C. | Enumerated 31 `src/app/api/admin/**/route.ts` handlers. No direct `getCurrentAdminId()` use or tracked global Next.js `middleware.ts` / `proxy.ts` was found. Recorded a high-priority potential authorization gap for detailed route-by-route review; no route code changed and no runtime exploit was asserted. |


| 2026-12-03 | Completed a second-pass static classification of the 31 Admin API route files. | Grouped platform-privileged routes, project-scoped routes, and Phase 2 tenant-actor routes. Recorded the distinction between project filtering and authenticated membership, and identified client-supplied/default business-role contexts for deeper review. No application code changed. |


## 10.3 Phase 1C — Tenant membership and database-boundary review

Additional inspection on 2026-12-03 covered the Phase 2 tenant contracts, guard, repositories, IR executor, the checked-in Business Domain SQL schema, and the existing P0 tenant-security documentation/tests.

### A. Tenant membership source is not yet established in the inspected schema

- The recursive branch tree contains only two files under `supabase/migrations/`: the Knowledge Vault migration and its rollback. Neither establishes a canonical tenant/company membership model.
- `src/core/phase2/supabase-bd-schema.sql` defines `business_domains`, `business_objects`, and `business_owner_acceptances`, but no user-to-tenant/company membership table or authoritative business-role assignment table.
- The Business Domain RLS policies in that SQL compare `company_id` to either `app_metadata.tenant_id` **or** `user_metadata.tenant_id`. User-editable metadata must not be treated as an authoritative authorization source. The schema also does not show a verified membership join or a trusted role-resolution path.
- The current repository therefore does not provide enough checked-in schema evidence to safely implement a canonical tenant actor resolver without first identifying the real deployed membership/role source. Do not invent a new table or run a migration as part of this review.

### B. Existing P0 security artifacts are specifications and partial tests, not proof of deployed enforcement

- `docs/P0_TENANT_RLS_MATRIX.md` documents the intended chain `JWT Session Identity → Server Tenant Context Derivation → RLS → Application Authorization` and a deny-by-default policy matrix.
- `src/tests/phase7-p0/p0-tenant-identity-rls-matrix.test.ts` contains a local helper that compares two supplied strings to simulate JWT tenant derivation. That helper does not call Supabase Auth or inspect a real JWT claim. Its database-operation tests use the general `supabase` client and return early when it is unavailable; they do not establish that a real authenticated Alpha user is used in the test.
- `src/tests/phase7-p0/p0-tenant-security-regression.test.ts` similarly includes synthetic tenant/user constants and local boolean assertions. The source comments describe real DB/RLS testing, but the inspected tests do not themselves establish two authenticated sessions or provisioned Alpha/Beta memberships.
- Treat these tests as contract intent / partial regression scaffolding, not as evidence that the deployed RLS policies or grants currently enforce the documented matrix. A separate controlled integration suite with two real test identities and isolated test tenants is required before claiming database enforcement.

### C. Phase 2 service-layer guard validates shape, not authority

- `src/core/phase2/tenant-guard.ts` checks that `tenant_id` and `company_id` are non-empty and can compare an object's tenant ID with the supplied context. It does not authenticate `actor_id`, establish tenant/company membership, verify that the company belongs to the tenant, or resolve `actor_role`.
- `TenantContext` in `src/core/phase2/tenant-contracts.ts` includes `actor_id` and `actor_role` as plain required fields. Passing this interface through a service/repository is not proof that those values came from a trusted source.
- `semantic-memory-repository.ts` scopes its in-memory entries by `tenant_id` and checks tenant ownership on state transitions, but the API route supplies the context. Consequently tenant isolation inside this in-memory repository does not cure forged actor identity or forged business-role authority at the HTTP boundary.
- The inspected onboarding route currently stores audit events in a process-local array and generates IDs in memory. It is a skeleton, not durable tenant provisioning; do not infer that a production membership record is created by this route.

### D. Business Process execution has a separate data-isolation concern

- `src/app/api/admin/phase2/process/route.ts` accepts caller-provided `TenantContext`, checks only for a non-empty `tenant_id`, and then invokes capability binding and the IR executor.
- The inspected route constructs a fixed `late_employees_by_period` plan. The generated SQL in `src/core/ir/ir-executor.ts` filters late attendance and date ranges, but the inspected SQL does not add a tenant/company predicate or derive one from a verified server context.
- The route can pass `POSTGRES_URL` or `SUPABASE_DATABASE_URL` to the executor. The adapter's SELECT-only check limits statement type; it does not impose row-level tenant authorization. If the connected database role bypasses RLS or the underlying tables are shared without a separate enforced tenant boundary, this can expose cross-tenant rows. This is a conditional high-priority risk; actual database role, RLS, connection target, and runtime reachability have not been verified.
- Do not assume parameterized SQL or SELECT-only execution equals tenant isolation. The execution contract must carry a server-trusted tenant scope and enforce it at the query/data-access boundary, with database RLS/grants as defense in depth.

### E. Required next evidence before implementing a tenant resolver

1. Identify the authoritative deployed tables and foreign keys for tenant, company, user membership, membership status, and business-role assignment. Confirm this from actual schema metadata or migrations; do not use client-provided context or user-editable JWT metadata as a substitute.
2. Inspect RLS policies and grants for those exact tables, including whether the application uses anon/authenticated clients or a service-role/database-owner connection in each path. Never expose or request connection secrets.
3. Confirm the authoritative relationship between `tenant_id`, `company_id`, and `domain_id`; reject inconsistent combinations server-side.
4. Design a resolver that starts with `getCurrentUserId(request)`, loads active membership and role from trusted server-side records, and returns a server-owned context. Client payload may request a tenant/company, but it must be checked against membership and must never supply the actor identity or effective role.
5. Add tests for unauthenticated caller, authenticated non-member, inactive membership, valid member, forged tenant/company, forged actor ID, forged business role, cross-company domain, and role/action matrix.
6. For the process route, prove that the executor cannot query rows outside the resolved tenant even when called through a privileged database connection. Prefer tenant-aware database views/RLS or an explicit validated tenant predicate generated from trusted context; verify query plans and database grants without weakening existing read-only constraints.
7. Only after the above is established should a small implementation slice be selected. No schema migration, database command, production access, or secret change is authorized by this review.

### F. Findings summary

| Area | Finding | Status |
|---|---|---|
| Canonical tenant membership schema | Not found in the inspected checked-in migrations/Phase 2 schema | Evidence gap; verify deployed schema |
| Business-role authority | Client-supplied context currently reaches authority checks | Source-level trust flaw confirmed |
| Tenant guard | Validates context shape and tenant ownership only | Insufficient as an HTTP authorization guard |
| Phase 2 SQL isolation | Inspected generated SQL lacks tenant/company predicate | Source-level concern; DB RLS/role unverified |
| P0 RLS tests | Several assertions are synthetic or conditionally skipped | Not proof of deployed enforcement |
| Business Domain RLS metadata | Includes user_metadata fallback | Unsafe design if user-editable metadata is accepted |

No application code, SQL schema, database, secrets, or production resources were changed during this review.
