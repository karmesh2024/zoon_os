# ZOON Authentication Entry & Onboarding Implementation Plan

**Status:** Architecture decision / implementation backlog  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline reviewed:** `3a9eb24a376282ad6300683e3178877d9ec60e83` (branch HEAD verified during the SSR entry review)  
**Scope:** Human authentication, canonical identity provisioning, organization onboarding, and protected application entry.  
**Non-scope:** Replacing Supabase Auth, redesigning all product screens, or changing production/Remony.

## 1. Decision

ZOON will provide one human identity and one ZOON Auth session across Developer Platform and Business Domain experiences. The application resolves the user's canonical identity, active memberships, selected organization/project/tenant context, and permissions after authentication.

Do not create separate Auth user pools for Freelancer, Developer Enterprise, Customer employees, and ZOON platform staff. Their authorization scopes and onboarding paths differ; their human identity provider remains ZOON Auth.

Digital Employees, agents, workers, connectors, and desktop devices are not human login accounts. They use workload/service-principal identity and delegated authority, not the human sign-in form.

## 2. Repository UI inventory (read-only review)

At the reviewed branch baseline:

- `src/app/page.tsx` is the root application workspace. It renders broad product tabs (Mother Core, agents, skills, workflows, Business Domain, Marketplace, Developer) and fetches agent/skill summaries on mount.
- `src/app/layout.tsx` is a shared root layout and currently provides the global StoreProvider; it does not itself establish an authenticated application boundary.
- `src/app/business/gate/page.tsx` renders `BusinessOperationGateStudio`; it is a product gate, not a human sign-in page.
- `src/lib/auth/get-current-user.ts` verifies a ZOON Supabase Auth access token from the ZOON-specific cookie namespace or Bearer header. It does not create a user, create memberships, or implement browser login/signup UI.
- No dedicated `src/app` login, registration, password recovery, invitation acceptance, or onboarding page was found in the reviewed tree. No matching auth API route was found in `src/app/api` during the same inventory.

This is a repository tree/code inventory, not a live browser test. Existing screens and API routes still require a separate route-by-route authorization audit.


## 2A. Additional security-entry audit (read-only)

The follow-up repository audit found:

- No root or `src/` Next.js middleware file was present in the reviewed tree.
- There are 56 API route handlers under `src/app/api`; this is a route inventory count, not a claim that all 56 are unprotected.
- `src/app/page.tsx` is a client component and fetches agent/skill APIs on mount. It has no server-side page guard of its own.
- `/api/zoon/agents` and `/api/zoon/skills` call `resolveTrustedActorScope`, which verifies ZOON Auth but still resolves admin status from the legacy `admins` table and project membership from legacy `dev_projects`. This is transitional authorization, not the final canonical identity/membership model.
- `/api/admin/database/*` routes sampled use `authorizeDatabaseAdmin`, which also relies on the legacy `admins` table. The first canonical Platform Owner assignment therefore does not automatically grant access to those routes.
- `/api/webhook`, `/api/zoon/[...slug]`, and `/api/business-domains` currently return unavailable responses pending their explicit authorization boundaries. Preserve these fail-closed shutdowns until replacement contracts are ready.
- `package.json` includes `@supabase/supabase-js` but does not include `@supabase/ssr`. The current server verifier reads the ZOON Auth cookie namespace; a browser login implementation must use a compatible cookie-backed session strategy. A default browser client using localStorage alone will not satisfy this server cookie reader.

### Next.js 16 routing decision

The repository is on Next.js 16.2.9. The current framework convention is `proxy.ts` (not a newly introduced `middleware.ts`). Proxy is Node.js-only in Next.js 16, but the official guidance explicitly says it is not a full session-management or authorization solution. Therefore:

- Use Proxy only for cheap optimistic routing/redirect behavior where appropriate.
- Do not treat cookie presence or Proxy execution as proof of identity, canonical user, membership, or permission.
- The authoritative UI guard must run in a server-rendered protected route boundary.
- Keep API authorization inside each route/service; Proxy does not replace it.
- Before moving the current root workspace, inventory all page routes and classify public vs protected. A route-group refactor must preserve existing URLs and avoid moving API handlers into UI protection.
- The final route architecture should isolate public auth routes from protected application routes, rather than relying on brittle pathname checks inside the root layout.

### Consequence

Do not implement the login page using a default localStorage-only Supabase client and assume server authentication will work. Preferred direction is to add the supported Supabase SSR package and use its browser/server cookie adapters, then align the existing verifier with the exact cookie format and refresh lifecycle. The package lock must be updated through a real package-manager install; do not hand-edit the lockfile.

Also, migrate legacy admin and project-membership authorization call sites to canonical `identity` permissions/memberships incrementally. Do not perform a broad replacement before each route's required scope is mapped and tested.

## 2B. Page-route authorization classification (read-only scan)

A scan of the 15 current page entry files found no direct use of the canonical identity resolver, exact platform permission guard, server cookie reader, or server redirect guard in those page files. This does **not** prove their backing APIs are all unprotected; it means the page entry layer currently has no visible server-side identity boundary.

| Existing route | Intended access class | Required scope |
|---|---|---|
| `/` | Protected operational shell | Authenticated human + selected authorized context |
| `/admin/agent-builder` | Platform administration | Exact platform permission |
| `/admin/agent-store` and `/admin/agent-store/[key]/versions` | Platform/developer administration | Exact platform or developer-organization permission, according to action |
| `/admin/knowledge-vault` | Protected administration | Exact platform/developer permission plus data scope |
| `/admin/mts-demo` | Internal demo; disable or restrict outside development | Explicit development/platform access |
| `/admin/routing` | Platform operations | Exact platform permission |
| `/business` and `/business/gate` | Business Domain | Customer tenant context + delegated user permission |
| `/connect` | Connector administration | Customer owner/admin grant; connector-specific authority |
| `/developer` | Developer Platform | Freelancer or developer-organization membership and permission |
| `/mother-core` | ZOON sovereign platform console | Dedicated platform permission; never general authenticated-user access |
| `/workspace` and `/workspace/[specialization]` | Customer operational workspace | Customer tenant membership and task-specific permission |
| `/marketplace` | Public discovery may be allowed; install, publish, purchase, and private developer controls require authentication | Separate public catalog vs authenticated action boundaries |

Implementation decision: use a Next.js route group for protected page entries so URL paths remain unchanged, but do not move API handlers into the group. Keep public authentication pages outside it. The Marketplace route remains a special case: its browse surface must be reviewed before classifying the whole page as public or protected. The route-group move must not be attempted until the SSR session adapter and sign-in redirect destination both exist; otherwise it can lock out the operator without a working sign-in path.

## 2C. API authorization census — first pass

A first-pass scan covered all 57 current `src/app/api/**/route.ts` handler files.

- No API route was found calling the new canonical `requirePlatformPermission` or `resolveCurrentPlatformPrincipal` helpers yet. The new identity boundary exists and is tested, but it has not been wired into operational routes.
- Several existing admin/database and ZOON resource routes still use `authorizeDatabaseAdmin` or `resolveTrustedActorScope`. These are transitional legacy guards and must be mapped to exact platform, organization, project, tenant, and action scopes before migration.
- A number of endpoints are deliberately fail-closed with HTTP 503 while their authority boundaries are rebuilt. Confirmed examples include the legacy webhook, catch-all proxy, Business Domains API, Phase 2 onboarding/process/semantic-memory APIs, knowledge-vault APIs, trace/routing test APIs, legacy function execution, pipeline execution, chat execution, and HITL approval.
- **Critical exception found and contained:** `/api/admin/mts-demo` was still active. It accepted caller-provided query/session/role values, constructed a fabricated tenant and actor context, wrote semantic-memory records, and executed a plan using a generic environment DSN. It had no verified ZOON human identity, canonical tenant ownership, or customer connector grant. The handler has now been replaced with a 503 fail-closed response and a regression test has been added to the focused security test suite.
- The MTS demo screen itself remains present for now; its API is unavailable. Rebuild it later as a controlled demo fixture or a properly authorized read-only customer connector flow. Do not reconnect the generic DSN.

This is a first-pass census, not a claim that every route has completed a full method-by-method authorization review. Each remaining route must be tested for direct API access, caller-supplied actor/context spoofing, object-level scope, and action permission.

## 3. Required public and protected routes

### Public identity routes

- `/auth/sign-in`: email/password sign-in, validation feedback, and session establishment.
- `/auth/sign-up`: personal account creation; no self-assigned platform/admin roles.
- `/auth/forgot-password` and `/auth/reset-password`: recovery flow using Supabase Auth.
- `/auth/verify`: email confirmation/deep-link completion.
- `/invite/accept`: invitation token acceptance; must bind the verified Auth email and token to one organization invitation.
- `/auth/error`: safe, non-sensitive authentication error handling.

### Authenticated onboarding routes

- `/onboarding/profile`: collect minimum profile fields.
- `/onboarding/workspace`: route the user to an existing membership or a permitted workspace creation flow.
- `/onboarding/organization`: controlled organization creation for eligible Developer Enterprise / Customer provisioning paths.
- `/onboarding/select-context`: choose among memberships/projects/tenants where multiple authorized contexts exist.

### Protected application routes

- Developer Platform and Business Domain workspaces must be protected server-side.
- Platform administration must additionally require exact platform permissions.
- Organization, project, tenant, connector, and customer-data APIs must enforce their own scope; a platform permission must not substitute for these scopes.

## 4. Registration and onboarding policy

| Human user type | Entry policy |
|---|---|
| Freelancer | Self-registration; create or provision a Freelancer organization/workspace under explicit product policy |
| Developer Enterprise owner | Controlled company registration/request and verified organization ownership; not a client-selected role |
| Developer Enterprise employee | Invitation from an authorized organization administrator |
| Customer organization owner/admin | Provisioned through the integrating software company or an explicitly approved customer onboarding process |
| Customer employee | Invitation from an authorized customer administrator |
| ZOON Platform staff | Provisioned by trusted platform administration; never self-select platform roles |
| Digital Employee / agent / worker | No human sign-up; provision workload identity and delegated permissions |

The integrating software company may install/configure the ZOON connector and initiate customer onboarding, but it must not automatically gain unrestricted access to the customer's data. Customer-side grants and tenant scope remain explicit.

## 5. Identity lifecycle contract

1. Supabase Auth verifies credentials and owns the browser session.
2. The server verifies the ZOON Auth subject using the ZOON-specific Auth configuration.
3. A trusted, idempotent provisioning flow creates or resolves `identity.users` and `identity.auth_identities`.
4. Organization creation/membership and role assignment are separate authorized operations; signup never grants platform authority.
5. After sign-in, resolve active memberships and ask the user to select a context only when more than one is available.
6. Resolve permissions from canonical identity and scope-specific assignments on every protected request (with safe, bounded caching only after revocation semantics are designed).
7. Account suspension, membership revocation, invitation revocation, and organization status must take effect in authorization checks.
8. Audit identity creation, invitation acceptance, role assignment, context switching, and administrative changes.

Do not expose the internal `identity` schema to browser clients. Do not use a client-supplied user ID, role, organization ID, project ID, or tenant ID as proof of authority. Do not store passwords or raw invitation tokens in ZOON tables/logs.

## 6. Application boundary: P0

The current root workspace is not an authentication page and must not remain the implicit public entry to operational tabs.

Before exposing the application to users:
- Establish a server-enforced protected application boundary (layout/route-group or equivalent server guard).
- Keep public marketing and authentication routes outside that boundary.
- Ensure unauthenticated users are redirected to sign-in before protected data loads.
- Ensure server APIs independently authorize each request; client-side hiding is not security.
- Audit the root page's agent/skill fetches and all child tabs for data/API authorization.
- Do not assume that protecting the page protects its API routes.

This is a P0 release gate. The current inventory does not prove that all API routes are vulnerable; it proves that the UI entry itself does not yet visibly enforce the intended auth boundary.

## 7. Implementation sequence

| ID | Priority | Task | Exit criteria |
|---|---|---|---|
| AUTH-01 | P0 | Complete canonical identity CI and resolve repository-wide TypeScript blockers | Focused identity tests and identity TypeScript pass; repository-wide TypeScript debt remains tracked separately |
| AUTH-02 | P0 | Add server-enforced protected application boundary | Anonymous browser cannot render operational workspace; APIs remain independently guarded |
| AUTH-02A | P0 | Adopt cookie-backed Supabase SSR browser/server session | Browser sign-in, server cookie verification, refresh, and sign-out share one compatible session |
| AUTH-02B | P0 | Replace legacy admin lookup with canonical platform permission checks | Existing admin routes authorize the first Platform Owner through exact platform permissions |
| AUTH-02C | P0 | Map and migrate legacy project membership guards per API | Project APIs use canonical organization/project memberships, not legacy `dev_projects` assumptions |
| AUTH-03 | P0 | Implement sign-in, sign-out, email verification, and recovery UI | ZOON Auth session lifecycle works end-to-end |
| AUTH-04 | P0 | Implement idempotent canonical identity provisioning | Auth subject maps to exactly one active canonical identity |
| AUTH-05 | P0 | Implement context resolver and selection | No implicit or client-spoofed organization/project/tenant context |
| AUTH-06 | P1 | Freelancer self-onboarding | Freelancer workspace is created under approved policy |
| AUTH-07 | P1 | Developer Enterprise organization onboarding and invitations | Owner verification, membership, role assignment and audit are enforced |
| AUTH-08 | P1 | Customer organization and employee onboarding | Integrator/customer grants and tenant boundaries are explicit |
| AUTH-09 | P1 | Invitation acceptance lifecycle | Token digest, expiry, revocation, email binding, atomic acceptance and audit |
| AUTH-10 | P2 | Optional SSO/MFA/passkeys and enterprise identity federation | Added without changing canonical ZOON identity model |

## 8. Preserve / Adapt / Rebuild

- **PRESERVE:** ZOON-specific Supabase Auth verification in `get-current-user.ts`; canonical identity tables; invitation digest design; separate platform/organization/project/tenant scopes.
- **ADAPT:** Root workspace and product navigation to load only after authenticated context resolution; existing login-related UI, if later found outside the current tree inventory, must be assessed before replacement.
- **REBUILD:** Missing sign-in/sign-up/recovery/invitation/onboarding route surfaces and the server-enforced application entry boundary.
- **RETIRE:** Any future or legacy assumption that a browser-selected role, legacy Remony cookie, or generic admin record can establish ZOON platform authority.

## 9. Safety and rollout constraints

- No migration is authorized by this plan.
- Do not apply prepared migration 006 without explicit approval.
- Do not modify Remony, `main`, or production.
- Do not create a new Auth user for the existing first Platform Owner.
- Do not expose service-role credentials or a database DSN to the browser.
- Do not implement open self-service creation of Developer Enterprise or Customer organizations before ownership/verification and abuse controls are specified.
- Test sign-in, signup, invitation acceptance, account suspension, revoked membership, multiple organizations, context switching, and direct API access independently.

## 10. Current CI observation

Latest GitHub Actions run under verification: `47850309708`, commit `321c588423ed5800f3b842d6ef5a6375af78b953`.

- Identity and security-boundary tests: **27/27 passed** across 5 suites, including the new MTS demo fail-closed regression test.
- Focused identity TypeScript project, now including the MTS route and regression test: **passed**.
- Workflow `47850309708` completed with overall conclusion **success**. Its focused identity TypeScript step passed. The repository-wide TypeScript step is configured `continue-on-error`; its logs still contain errors in Database Catalog imports/props, Artifact Lifecycle state types, execution capability handlers, and Mother Core test fixtures. A green workflow therefore does not mean the full repository type-check passed.
- Repository-wide TypeScript check: **still fails**, but is explicitly non-blocking in this workflow. Confirmed examples include an undefined `supabaseServiceRole` reference in `src/app/api/admin/database/catalog/route.ts`, incompatible `DatabaseCatalogModal` props, Artifact Lifecycle state-type mismatches, and Mother Core test fixture/type mismatches. These remain repository-wide technical debt and are not identity-boundary failures established by the focused check.
- Dependency installation reports **53 npm audit findings** (6 low, 29 moderate, 15 high, 3 critical) in the current lockfile install. This is a separate security-dependency workstream; do not run `npm audit fix --force` indiscriminately.

The completed CI proves the focused tests and the then-current identity TypeScript scope passed. It does not prove a full build, full repository TypeScript health, browser sign-in, refresh-token lifecycle, or end-to-end authentication.

## 11. SSR implementation entry criteria

Before adding `@supabase/ssr` or changing the current verifier:

1. Preserve ZOON-only config resolution; never reuse generic `NEXT_PUBLIC_SUPABASE_*` values for ZOON.
2. Build request-scoped browser/server clients using the current ZOON URL and publishable/anon key.
3. Implement the Next.js 16 `proxy.ts` adapter using Supabase's current `getAll`/`setAll` cookie contract, including response cache headers on refresh.
4. Keep `getCurrentUserId` as the trusted Auth-subject verifier or converge it on a request-scoped SSR server client only after equivalent tests prove invalid-token rejection and cross-project cookie isolation.
5. Do not use `getSession()` alone as server authorization. Validate the Auth subject with a server-verified method; authorization still resolves canonical identity and exact scope permissions.
6. Ensure one refresh operation per request path; duplicate refresh handling can invalidate rotating refresh tokens.
7. Add tests for chunked cookies, refresh cookie propagation, expired/invalid sessions, sign-out, and Remony-cookie rejection before routing users through the new UI.
8. Install dependencies through a real package-manager operation and commit both `package.json` and `package-lock.json` together. Do not hand-edit the lockfile.

Current UI route inventory (excluding API handlers): `/`, `/admin/agent-builder`, `/admin/agent-store`, `/admin/agent-store/[key]/versions`, `/admin/knowledge-vault`, `/admin/mts-demo`, `/admin/routing`, `/business`, `/business/gate`, `/connect`, `/developer`, `/marketplace`, `/mother-core`, `/workspace`, and `/workspace/[specialization]`. The only current app layout is the root `src/app/layout.tsx`. Protecting only `/` would leave other operational page routes outside that boundary. Route-group migration must cover the complete protected page inventory while leaving public auth pages and all API handlers correctly separated.

## 12. Existing SSR client collision audit (read-only, 2026-12-07)

The branch review found an important implementation detail that changes the next step:

- `src/lib/supabase/client.ts` already imports `createBrowserClient` from `@supabase/ssr`.
- `src/lib/supabase/server.ts` already imports `createServerClient` from `@supabase/ssr` and adapts Next.js `cookies()`.
- The current `package.json` dependency list does **not** declare `@supabase/ssr`; the lockfile root dependency list also does not declare it. The imports therefore must not be treated as a validated, installable SSR implementation. If these files enter an active build graph, module resolution may fail unless the package is present through an unintended/transitive install.
- Both existing helpers read generic `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, not the ZOON-specific `NEXT_PUBLIC_ZOON_SUPABASE_URL` and `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY`. They must not be reused for ZOON until their call sites are inventoried and project ownership is explicit.
- The existing `get-current-user.ts` is a separate verifier. It extracts only the ZOON project cookie namespace (including numbered chunks) and calls `auth.getUser(token)` against the ZOON project config. Preserve this verifier as the trusted API identity boundary until a replacement has equivalent cookie-isolation and invalid-token tests.
- This review has **not** yet established whether the generic `client.ts` and `server.ts` helpers are imported by active ZOON UI routes or legacy screens. A branch-specific call-site census is still required before adapting or retiring them.

### Updated implementation decision

Do not create another competing SSR client and do not merely change the two existing helpers' environment variable names. First complete the branch-specific call-site census and classify each consumer as ZOON, legacy Remony, or ambiguous. Then isolate the ZOON SSR client behind a dedicated module that uses only ZOON public configuration. Legacy consumers must remain isolated and must not silently inherit ZOON credentials.

The missing `@supabase/ssr` dependency must be installed through a real package-manager operation with a pinned version and a committed lockfile update. Do not hand-edit either dependency manifest or lockfile. The current remote GitHub editing environment has not run npm install, a local build, or the SSR tests; no such verification is claimed.

### Current official Supabase SSR guidance checked

The current Supabase guide (updated Dec 3, 2026) confirms:

- SSR sessions must use cookie-based storage via `@supabase/ssr`.
- Use separate browser and request-scoped server clients.
- In Next.js 16, use the root `proxy.ts` convention. The Proxy refreshes the session with `auth.getClaims()`, passes updated cookies to the request and response, and returns the latest response carrying those cookies.
- Apply the cache headers supplied to the cookie `setAll` callback to the response on refresh; this prevents shared-cache session leakage.
- Use `getClaims()` or `getUser()` to verify identity; do not trust `getSession()` alone for authorization.
- Do not perform duplicate refreshes in the same request path.

References:
- https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework&router=app
- https://supabase.com/docs/guides/auth/server-side/advanced-guide

The Supabase changelog review found no new Dec 2026 breaking change specific to the JS SSR cookie API that changes this implementation direction. The `@supabase/ssr` package remains documented as beta, so pin and review package release notes before upgrading it.

### Task status adjustment

| ID | Priority | Task | Status |
|---|---|---|---|
| AUTH-02A-1 | P0 | Inventory all branch-specific imports/call sites of existing generic Supabase browser/server helpers | Open |
| AUTH-02A-2 | P0 | Install pinned `@supabase/ssr` and update package + lockfile through npm | Blocked on package-manager execution |
| AUTH-02A-3 | P0 | Add ZOON-only browser/server SSR client and Next.js 16 Proxy refresh adapter | Not started |
| AUTH-02A-4 | P0 | Prove cookie chunking, refresh propagation, cache headers, invalid/expired token and Remony-cookie isolation | Not started |
| AUTH-02A-5 | P0 | Integrate sign-in/sign-out flows only after the shared cookie contract is verified | Not started |


## 13. Legacy ZOON account migration disposition (user-confirmed, 2026-12-07)

The product owner confirmed that **there are no ZOON users registered in the legacy system**. This is a product-context fact supplied by the owner; it is not a claim derived from a live Auth-user census.

Consequences:

- No legacy ZOON Auth accounts need to be migrated.
- No legacy ZOON user sessions or refresh-token state need to be migrated.
- New human registration and sign-in must be established directly against the independent `zoon-os` Supabase Auth project.
- Remony Auth users, cookies, identities, and credentials must never be imported or treated as ZOON identities.
- The first ZOON Platform Owner already bootstrapped in the new project remains the canonical initial platform identity; do not recreate or re-bootstrap that account.

This does **not** prove that the legacy generic Supabase helper files are unused. Their code-call-site inventory remains a cleanup/isolation task so that legacy screens cannot accidentally inherit the new ZOON project configuration. However, that inventory is no longer a prerequisite for creating the clean ZOON Auth session path.

### Revised AUTH-02A execution order

1. **AUTH-02A-0 — No legacy account migration:** closed by product decision; no account/session migration work is planned.
2. **AUTH-02A-1 — Legacy helper consumer census:** remains open, but is non-blocking for the isolated ZOON Auth implementation. Classify consumers as ZOON, legacy, or ambiguous; do not silently repoint them.
3. **AUTH-02A-2 — Install a reviewed, pinned `@supabase/ssr` version:** perform through a real package-manager environment and commit the manifest and lockfile together. Current remote GitHub-only work cannot execute npm install.
4. **AUTH-02A-3 — Build ZOON-only browser/server SSR adapters and Next.js 16 `proxy.ts`:** use only `NEXT_PUBLIC_ZOON_SUPABASE_URL` and `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY`; keep the API verifier authoritative until equivalence tests pass.
5. **AUTH-02A-4 — Test cookie chunking, refresh propagation, cache headers, expiry, invalid sessions, sign-out, and explicit Remony-cookie rejection.**
6. **AUTH-02A-5 — Connect the new sign-in/sign-up/recovery UI only after the cookie contract and protected server boundary are proven.**

No Auth account was created, no migration was run, and no application code or dependency manifest was changed as part of this decision update.


## 8. Current SSR implementation checkpoint — 2026-12-08

The current branch does **not** yet contain the required cookie-backed ZOON SSR adapter.

Verified facts at branch HEAD eecde093399113958dc28936994f54e8442e4c7a:
- package.json does not declare @supabase/ssr.
- package-lock.json does not contain node_modules/@supabase/ssr.
- src/lib/supabase/server.ts uses generic NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY. These are currently associated with the legacy Remony configuration and must not be reused for ZOON Auth.
- src/lib/supabase/client.ts uses the same generic variables.
- get-current-user.ts already verifies ZOON Auth tokens using the dedicated ZOON public configuration and ZOON cookie namespace. It is a token verifier, not a complete SSR cookie refresh/session adapter.
- src/lib/supabase/zoon-config.ts provides the dedicated public ZOON URL and anon key and fails closed rather than falling back to generic variables.

### Required next implementation

1. Add the exact pinned @supabase/ssr dependency using the package manager and regenerate package-lock.json. Never hand-edit the lockfile.
2. Add separate ZOON-only browser and server adapters using getZoonPublicSupabaseConfig(). Do not modify the generic Remony adapters as part of this task.
3. Server adapter must use Next.js async cookies(), read all cookie chunks, and safely write refreshed cookies in contexts that permit writes. Server Component write limitations must be handled without silently claiming that refresh succeeded.
4. Align token verification with the same SSR cookie format and chunking behavior. Preserve the rule that an explicit malformed Authorization header does not fall back to a browser cookie identity.
5. Add tests proving the ZOON adapters never read generic Remony variables and that missing ZOON config fails closed.
6. Add sign-in/sign-out UI only after the adapter and callback/redirect behavior are verified.

### Execution limitation and status

The package manager must perform the dependency and lockfile update in a real repository environment. The current GitHub file-edit path cannot execute npm install, and no local shell/repository environment was available during this review. Therefore no partial package.json-only dependency change was committed and no import of a missing package was introduced.

**AUTH-02A remains OPEN / BLOCKED on package-manager install and lockfile generation.** Do not route ZOON sign-in through src/lib/supabase/server.ts or src/lib/supabase/client.ts. Do not change Remony env values. This is a precise implementation blocker, not a reason to stop independent database schema design.
