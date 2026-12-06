# ZOON Track A15-I46 — B0 Closure Evidence Ledger

**Status:** Consolidated gate ledger; B0 remains OPEN
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`
**Baseline HEAD:** `4db62093c0dbc0463634bd982d4901ff9ed6e56f`

## 1. Executive decision

B0 is NOT closed. Architecture contracts and repository containment work are documented, but essential runtime verification and credential-owner actions are not evidenced. B1 must not start until mandatory B0 evidence is complete and the user explicitly approves creation of the independent Zoon Supabase project.

## 2. Evidence status

Status values: DOCUMENTED means a report/code exists but is not executed; PENDING LOCAL means it must run in the actual repository environment; PENDING OWNER requires provider/account action; PENDING REVIEW requires design review; BLOCKED ON B1/B2 cannot be completed before the independent project/schema exists.

| Gate | Current status | Evidence or required action |
|---|---|---|
| Track A isolation | DOCUMENTED | I40/I44/I45 commit comparisons; verify before merge |
| Zoon config isolation | DOCUMENTED; execution pending | A1/A23/A24; run boundary guard locally |
| Zoon Auth verification | DOCUMENTED; tests pending | A2; run get-current-user tests |
| Canonical membership schema | PENDING REVIEW / BLOCKED ON B2 | I39; no independent Zoon schema exists yet |
| ExecutionContext factory | BLOCKED ON B2 | I38/I44; only the type contract exists |
| Prisma decision | DOCUMENTED | I41/I42/I45; no Prisma package installed |
| Persistence AST census | PENDING LOCAL | Run npm run audit:zoon-persistence; inspect generated JSON |
| DB boundary guard | PENDING LOCAL | Run npm run check:zoon-boundary; self-tests not yet executed |
| Automated tests | PENDING LOCAL | Auth, config, admin, context and containment tests need actual run evidence |
| TypeScript check | PENDING LOCAL | No verified execution |
| Production build | PENDING LOCAL | No verified execution |
| Full privileged-write census | PENDING REVIEW | Routes/workers covered in multiple audits; full server-action/desktop/cron proof remains |
| No Remony runtime dependency | PENDING REVIEW / LOCAL | Verify canonical import graph and runtime env separation |
| I39 schema/grants/RLS | PENDING REVIEW | Review physical design; no executable migration exists |
| Exposed credential rotation | PENDING OWNER | Rotate/revoke affected Supabase and Neon credentials at providers; never share values in chat |
| Provider audit review | PENDING OWNER | Review provider logs for use of exposed credentials |
| Secret scanning/history | PENDING OWNER / REVIEW | Enable scanning; assess history remediation with collaborators |
| Two-org/two-project acceptance tests | BLOCKED ON B1/B2 | I44/I45 define tests; independent target does not exist |
| Backup/recovery | BLOCKED ON B1 | Configure and test during independent project provisioning |

## 3. Local verification sequence

Run from the repository root on the approved Track A branch. Never paste .env.local, DSNs, API keys, JWTs, or secret values into chat.

1. Confirm branch: git status --short --branch
2. Confirm HEAD: git rev-parse HEAD
3. The current tracked tree contains `package-lock.json` with lockfileVersion 3. After confirming the worktree is clean and the branch is correct, use `npm ci` (not `npm install`) to reproduce the locked dependency tree. Stop if it fails; do not regenerate the lockfile as a workaround.
4. Run: `npm run audit:zoon-persistence`.
5. Review `reports/zoon-persistence-census.json`, all findings, and parser/read errors; the scanner is an inventory aid, not a complete semantic dataflow proof.
6. Run: `npm run check:zoon-boundary` and separately `node scripts/check-zoon-db-boundary.mjs --strict`; the normal guard intentionally tolerates bounded legacy debt, while strict mode must fail until that debt is removed.
7. Run focused tests with `npx jest --runInBand` and explicit paths for Zoon config, Zoon admin, get-current-user, ExecutionContext contract, connection-secret provider, and impacted API containment. The current `package.json` does not define a `test` script.
8. Run TypeScript validation with `npx tsc --noEmit` against the tracked `tsconfig.json`; the current `package.json` does not define a `typecheck` script.
9. Run production build with `npm run build`.
10. Record command, exit code, runtime version, and concise output summary. Do not include secrets.

The current branch tree has no `.github/workflows/` files, so do not treat the absence of CI runs as a successful CI result. Local execution evidence remains mandatory.

If dependency installation or a check fails, record the exact error and stop. Do not weaken security checks merely to get a green result.

## 4. Credential owner actions

Previously committed database connection strings for external Supabase and Neon systems were identified in repository history. Treat them as exposed even though current source files no longer contain the plaintext values.

Required owner actions:
1. Rotate/revoke affected Supabase database credentials and review provider logs.
2. Rotate/revoke affected Neon database credentials and review provider logs.
3. Verify old credentials are no longer active in app environments, local settings, CI, or deployment configuration.
4. Enable/verify secret scanning and agree on Git-history remediation with repository collaborators.
5. Confirm completion without pasting credential values.

Do not reuse exposed credentials. Do not use the connected Remony project for Zoon migrations or tests.

## 5. B1 approval package

Only after B0 passes, the explicit B1 request must specify the new project name, owning Supabase organization, available region, plan/cost, independent Auth/DB/Storage setup, backup/restore and retention, MFA/least-privilege access, recovery procedure, and confirmation that the target project reference is new and not Remony.

No project creation or SQL application is authorized by this ledger.

## 6. B0 closure rule

B0 can close only when mandatory local checks have recorded successful execution (or an explicitly reviewed exception), credential rotation and provider audit review are confirmed by the owner, full privileged-write and canonical runtime dependency reviews are complete, I39/I44/I45 are reviewed, tests/typecheck/build pass, and no critical blocker remains.

A report, proposed test, script, or GitHub commit is not proof that a command ran or a provider action completed.

## 7. Explicit non-actions

- No database, SQL migration, Supabase project, Auth user, Storage bucket, or production resource was created or modified.
- No credential was rotated or revoked by this work.
- No provider audit log was accessed.
- No environment file or saved connection was changed.
- No tests, typecheck, lint, build, or scanner was executed.
- No merge or deployment occurred.

## 8. Next step

Collect local verification evidence and owner confirmations. Once mandatory B0 rows are satisfied, request explicit B1 approval. Do not keep adding architecture-only documents as a substitute for required execution evidence.