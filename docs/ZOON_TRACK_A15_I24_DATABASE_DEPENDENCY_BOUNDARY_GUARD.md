# ZOON Track A15-I24 — Database Dependency Boundary Guard

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **BOUNDARY GUARD ADDED / LEGACY DEBT EXPLICITLY ALLOWLISTED / NOT YET EXECUTED**
Execution class: **Static architecture guard only**

## 1. Objective

Prevent new trusted Zoon server modules from silently importing the generic Supabase compatibility clients or constructing privileged Supabase clients outside the dedicated Zoon configuration boundary.

The guard is intended to protect the independence decision:
- Zoon uses `NEXT_PUBLIC_ZOON_SUPABASE_URL`, `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY`, and server-only `ZOON_SUPABASE_SERVICE_ROLE_KEY`.
- Zoon privileged access is obtained through `src/lib/supabase/zoon-admin.ts`.
- Zoon public configuration is resolved through `src/lib/supabase/zoon-config.ts`.
- Generic Supabase modules remain legacy compatibility surfaces only; they are not a valid fallback for Zoon.
- No Remony URL, key, user, membership, or database relationship is an authorization fallback.

## 2. Changes made

### 2.1 Guard script

Added `scripts/check-zoon-db-boundary.mjs`.

The script scans these trusted roots:
- `src/lib/auth`
- `src/lib/database`
- `src/lib/supabase/zoon-config.ts`
- `src/lib/supabase/zoon-admin.ts`
- `src/core/security`
- `src/core/phase2`
- `src/core/execution`
- `src/core/mother-core`\n- `src/services/mother-core`

It detects:
1. Imports from generic Supabase compatibility modules (including the generic admin barrel).
2. Reads of generic Supabase URL/service-role environment variable names.
3. Direct `createClient()` construction from `@supabase/supabase-js` inside guarded authority code.

The Zoon-specific `zoon-admin` import is deliberately allowed. The Mother Core public-client factory (`mc-supabase-client.ts`) is also an explicit direct-client construction exception: it reads only the Zoon public URL/anon key and never accepts a service-role key. The scanner includes self-tests for clean Zoon imports, generic imports, direct client construction, generic environment variables, relative Zoon-admin imports, and the approved Mother Core public-client factory.

### 2.2 Bounded legacy debt allowlist

These existing callsites are temporarily allowlisted so the guard can distinguish known migration debt from newly introduced dependencies:
- `src/core/phase2/supabase-agent-registry.ts`
- `src/core/phase2/agent-handle-resolver.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/core/execution/state-manager.ts`
- `src/core/execution/capability-handlers.ts`

The allowlist is path + violation-kind + maximum count. It is not a blanket exemption: new violation classes or counts beyond the declared allowance fail the check. Known debt is printed on every run and remains an explicit B0 blocker.

### 2.3 Package command

Added:
```bash
npm run check:zoon-boundary
```

Strict migration gate (fails while any allowlisted legacy debt remains):
```bash
node scripts/check-zoon-db-boundary.mjs --strict
```

## 3. Important limitations

This is a static source guard, not a proof of runtime isolation. It does not yet:
- resolve arbitrary TypeScript path aliases or re-export chains;
- analyze indirect dynamic imports assembled from string fragments;
- inspect environment variables injected at runtime by deployment platforms;
- inspect generated bundles or desktop IPC boundaries;
- replace the full repository-wide dependency graph/callsite census;
- guarantee that a clean static import is correctly authorized at runtime.

The check is not yet wired into GitHub Actions as a required status check. That should happen only after the repository's CI workflow and branch-protection expectations are inspected and a dedicated workflow change is reviewed.

## 4. Verification status

- Script and package command added to the Track A branch. The guard scope was extended to `src/services/mother-core` after inspection showed that Mother Core persistence services use a shared Zoon public-client factory. That factory is narrowly approved; generic Remony clients remain prohibited.
- Self-test cases are embedded and execute automatically when the command runs.
- **The script has not been executed in the repository runtime in this pass.**
- No test suite, typecheck, lint, build, UI runtime, or GitHub Actions workflow was executed.
- Therefore the guard is implemented but not yet validated against the complete working tree.
- If the first local run finds additional unallowlisted legacy imports, classify each one and migrate it to Zoon-only access; do not expand the allowlist without a documented reason and owner.

## 5. Security disposition

The following remain prohibited:
- Generic `SUPABASE_SERVICE_ROLE_KEY` fallback in Zoon code.
- Generic `SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL` as a Zoon project locator.
- Client-side use of service-role credentials.
- Arbitrary `tenantId`, `organizationId`, `projectId`, or role fields as authorization proof.
- Map/localStorage/mock fallback represented as durable database success.
- Enabling any contained API route before canonical ExecutionContext and ownership checks exist.

## 6. Next implementation sequence

1. Run the guard in the actual local worktree and resolve all unapproved findings.
2. Remove generic imports from the five allowlisted legacy callsites, migrating each to a server-only Zoon repository and immutable ExecutionContext.
3. Add a static dependency test for Zoon modules importing Remony-only barrels.
4. Add the check to CI after workflow inspection.
5. Implement the first canonical identity repository set (organization/project/tenant membership) against the approved schema design.
6. Only after credential rotation evidence, tests, and two-tenant isolation are complete can B0 be considered for closure.

## 7. Safety record

- Only the Track A branch was changed.
- No application runtime behavior was intentionally altered by this guard.
- No SQL or migration was applied.
- No Supabase project, Auth, Storage, Remony, Neon, secret, environment file, or production setting was changed.
- No branch merge or deployment occurred.
