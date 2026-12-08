# Zoon Track A15 — I69 B0 Closure Master Reconciliation

**Status:** DOCUMENTED — reconciliation of repository evidence; B0 remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Reconciliation date:** 2026-12-06  
**Reviewed HEAD before this document:** `8897cceaf1d846f7269d06c39207c16c5c36dc54`  
**Decision:** Do not start B1 yet. Complete the named local and owner evidence gates first; do not wait for unrelated product features after B0 closes.

## 1. Executive conclusion

The architecture and audit work is substantial, but **B0 is not closed**. The current record contains designs, source audits, contracts, scripts and task definitions; it does not contain the execution evidence needed to prove the independent identity/persistence boundary safe.

There is no verified evidence in the reviewed Track A record that:
- the persistence census has been run and all results reviewed;
- normal and strict DB boundary checks have been run;
- the full privileged-write and runtime dependency inventory is complete;
- the affected Supabase and Neon credentials have been rotated/revoked and provider logs reviewed by the owner;
- focused tests, TypeScript validation, lint or production build have passed on this exact branch HEAD;
- the I39 grants/RLS design has been formally reviewed and tested against a real independent Zoon project.

Therefore B1 remains BLOCKED. This is a factual gate decision, not a recommendation to continue architecture documents indefinitely.

## 2. Evidence vocabulary used in this reconciliation

- **IMPLEMENTED + VERIFIED:** code is present and its acceptance command/test result is recorded against a known commit.
- **DOCUMENTED:** architecture, contract, audit, test plan or script exists; runtime behavior is not proven.
- **OPEN / NOT EVIDENCED:** required work or proof is absent.
- **OWNER ACTION REQUIRED:** only the user/account owner can perform or attest the provider/account action.
- **BLOCKED ON B1/B2:** cannot be completed until the independent Zoon environment exists and is approved.

A Git commit, design document, test file, script or passing static self-test is not evidence that the production behavior works.

## 3. B0 gate-by-gate reconciliation

| Gate | Current classification | Evidence reviewed | What closes it |
|---|---|---|---|
| B0-01 persistence AST census | OPEN / NOT EXECUTED | I43 scanner and package script exist; generated report is not evidenced | Run `npm run audit:zoon-persistence`; review every finding and parser/read error; preserve counts and SHA256 |
| B0-02 DB boundary checks | OPEN / NOT EXECUTED | Guard script exists; normal and strict outputs are absent | Run `npm run check:zoon-boundary` and `node scripts/check-zoon-db-boundary.mjs --strict`; remove all strict-mode debt or record reviewed exception |
| B0-03 privileged-write census | OPEN / PARTIAL DOCUMENTATION | I47-I68 inspect many critical domains, but no exhaustive route/server-action/RPC/SQL/trigger/cron/worker/service-role inventory is evidenced | Complete one route-to-repository-to-table/RPC map; identify every privileged writer and owner |
| B0-04 physical identity/RLS/grants review | DOCUMENTED / REVIEW OPEN | I39 contains a detailed physical schema, composite FK, grants and RLS design; no executable migration or applied/tested grants | Complete formal design review, record decisions, then test on the independent B2 database |
| B0-05 exposed credential rotation and provider logs | OWNER ACTION REQUIRED / BLOCKED | Prior audits identify plaintext database connection strings in repository history; current cleanup does not revoke historical credentials | Owner rotates/revokes affected Supabase and Neon credentials, checks local/CI/deployment usage, reviews provider logs, decides Git-history remediation; attest without sharing secrets |
| B0-06 Remony independence | OPEN / PARTIAL | Track A isolation and Zoon-specific configuration direction are documented; audits still show generic/legacy Supabase paths and no exhaustive runtime proof | Complete dependency/config/worker/desktop/CI/RPC census; prove no Zoon runtime resolves to Remony or generic legacy credentials |
| B0-07 tests/typecheck/lint/build | OPEN / NOT EXECUTED | No exact-HEAD execution evidence; package has build/lint and no test/typecheck scripts | Install from lockfile with `npm ci`; run focused Jest, `npx tsc --noEmit`, `npm run lint`, `npm run build`; archive exact commit, versions, commands and exit codes |
| B0-08 scanner blind-spot reconciliation | OPEN | I43 scanner is AST inventory aid, not semantic dataflow proof | Manually reconcile dynamic imports, RPC names, SQL, server actions, environment references and external Supabase config |
| B0-09 backup/recovery/retention/key lifecycle | DOCUMENTED / IMPLEMENTATION OPEN | I62-I64 provide design and gaps; no independent project restore/retention/key recovery evidence exists | Carry design into B1/B2 and perform restore/key recovery drills before production data |
| B0-10 architecture decision consolidation | DOCUMENTED / CLOSEOUT OPEN | I41/I53 and I39 decisions exist; I69 consolidates the B0 decision | Review I69 as current gate summary; update ADR/task register if decisions change |

**Result:** no B0 P0 gate is evidenced COMPLETE. B0 stays OPEN.

## 4. What is actually implemented versus documented

### 4.1 Verified repository artifacts / code changes

- Track A contains isolated documentation and code changes; current branch is not the protected branch or main.
- I43 added an AST persistence scanner and npm script. Its existence is verified; its execution is not.
- The DB boundary guard script exists and has a normal and strict mode. Its execution on this worktree is not evidenced.
- Source changes in earlier Track A slices include targeted identity/admin scoping and removal of plaintext connection values from current SQL/test fixtures. These changes do not prove historical credential revocation or complete application isolation.
- I68 and this I69 are audit/reconciliation documents, not runtime security remediations.

### 4.2 Documented, but not implemented/proven end-to-end

- Independent Zoon PostgreSQL/Auth/Storage topology and physical identity schema.
- Canonical server-side ExecutionContext factory and membership/authorization repositories.
- Business Domain durable persistence and customer-side connector gateway.
- Durable Memory Access Layer, provenance, deletion propagation and tenant-safe retrieval.
- Durable workflow/task queue, lease/fencing, approvals/outbox and side-effect reconciliation.
- Desktop OS-backed key custody, native sandbox, installer and updater.
- Artifact registry, installation, license issuance, revocation and update lifecycle.
- Observability/incident response, backup/restore, privacy/deletion, tenant lifecycle, billing/ledger, model policy and integrated threat testing.

### 4.3 Owner/environment evidence still missing

- Supabase and Neon credential rotation/revocation.
- Provider access-log review and Git history remediation decision.
- Local exact-HEAD scanner, strict boundary, tests, typecheck, lint and build results.
- New independent Zoon project creation approval and B1 setup choices.

## 5. I39 schema/RLS review conclusion

I39 is a substantive physical design package, not a vague placeholder. Its central choices are coherent for the first independent release:
- separate Zoon Auth/PostgreSQL/Storage project;
- server-mediated access to canonical identity tables;
- no direct `anon` or `authenticated` privileges on protected identity/membership/role/entitlement/operator/audit tables;
- RLS enabled as defense-in-depth, not as a substitute for grants or server authorization;
- no permissive `USING (true)` policies;
- service-role access restricted to server-side repositories with exact scope predicates;
- composite foreign keys tying project and tenant memberships to the same organization/user;
- versioned membership/assignment state and revalidation before sensitive side effects.

Remaining review questions before B2:
1. Confirm all table/column names and FK ordering against the complete first vertical slice and every current consumer.
2. Confirm Supabase role defaults, grants, exposed schemas and migration-owner behavior on the new project.
3. Confirm service-role bypass assumptions and ensure repositories always enforce authorization scope.
4. Confirm bootstrap/operator elevation and dual-control procedure.
5. Turn the package into migrations only after B1; test the actual privilege matrix and cross-tenant denials on the independent project.

I39 does not require creating one database per Business Domain customer. The chosen initial topology remains one independent Zoon control-plane PostgreSQL project, with customer ERP data staying in the customer's data plane. Customer-local/on-prem components may be added as gateway/runtime deployments, not as a requirement to install a separate Zoon control-plane database for every customer.

## 6. Dependency ordering — what must happen before B1 and what can follow

### Must close before B1
1. B0-01 and B0-02: local scanners and strict boundary evidence.
2. B0-03 and B0-08: privileged-write and persistence dependency inventory sufficiently complete to bound the migration.
3. B0-04: I39 physical identity/RLS/grants design review signed off as the B2 target.
4. B0-05: owner confirms credential rotation/revocation and provider log review, plus history remediation decision.
5. B0-06: no Remony runtime dependency proven for the intended first vertical slice.
6. B0-07: focused tests, typecheck, lint and build on the exact Track A commit.
7. Explicit user approval for B1 project creation, region, plan/cost and owning organization.

### Can proceed after B1/B2 without blocking creation of the independent project
- Full Business Domain persistence conversion beyond the first identity/organization/project vertical slice.
- Full Memory Access Layer and all retrieval features.
- Oracle/SAP/Workday connector implementations and synchronization/CDC.
- Full billing, payment, developer payout and model cost settlement.
- Native Desktop installer, advanced OS sandbox and full offline mode.
- Full artifact rollout/update automation.
- Comprehensive SLOs after workload baselines.
- Customer-wide deletion/export automation beyond the first safe data inventory and retention controls.

These remain product/security tasks with their own release gates; they are not reasons to postpone B1 indefinitely once B0 is genuinely closed.

## 7. Recommended execution sequence after B0

1. **B1:** create a new independent Zoon Supabase project under the approved owner/organization, after confirming available region, plan and budget. Do not reuse Remony.
2. Verify project reference, Auth issuer, database endpoint, Storage and privileged access; store credentials only in approved secret settings.
3. **B2:** create reviewed, versioned SQL migrations and pgTAP tests from I39; apply only to the new Zoon project after target identity preflight.
4. Implement the first vertical slice: user profile -> organization -> membership -> project -> trusted ExecutionContext -> scoped repository/API.
5. Prove two organizations/two projects isolation and negative authorization cases.
6. Only then migrate the next domain slice.

Prisma remains selective and server-only after the relational schema is established; SQL migrations remain the sole schema history. Supabase SDK remains for Auth/Storage/Realtime functions where appropriate. Neither Prisma nor Supabase service role replaces the Mother Core authorization decision.

## 8. Immediate work queue

| Order | Task | Owner | Evidence |
|---|---|---|---|
| 1 | Run local verification sequence on the exact Track A branch | Repository operator/user at local machine | Command outputs, commit SHA, runtime versions, census JSON SHA |
| 2 | Complete provider credential rotation/revocation and access-log review | Account owner | Confirmation only; no secret values |
| 3 | Complete privileged-write and Remony dependency review | Engineering audit | Route/RPC/worker/config inventory |
| 4 | Review and accept I39 physical identity/RLS/grants package | Architecture/security owner | Recorded decisions and any changes |
| 5 | Reconcile results in task register and decide B0 closure | Joint review | All P0 gates evidenced |
| 6 | Request explicit B1 approval | User | Project owner, region, plan/cost and authorization |

No local command should be claimed complete until actually executed in the user's repository environment. If the user is away from the computer, continue documentation/review only and leave local checks pending.

## 9. Explicit non-actions

- No Supabase project was created.
- No database, SQL migration, schema, grant, RLS policy or Auth user was created or modified.
- No connection to Remony or Neon was made.
- No credentials were rotated, revoked, revealed or changed.
- No provider logs or local environment settings were accessed.
- No local scanner, tests, typecheck, lint or build was executed.
- No main/protected branch merge, production change or deployment occurred.

## 10. Final gate decision

**B0 = OPEN. B1 = BLOCKED.**

The next decisive step is not I70. It is to collect the outstanding local and owner evidence in Section 8. Once those items pass, request the user's explicit B1 approval. Do not create another architecture-only audit to avoid this gate.



## 11. CI evidence update — persistence census and dependency audit (2026-12-08)

Workflow run: `48042114985`, branch `security/track-a-zoon-independent-identity-2026-12-04`, scanned commit `cdb1b27cd7635102de30d4dff1bf13d66643a9cd`.

### 11.1 Persistence census

- Completed successfully using the TypeScript compiler API.
- 739 source files scanned.
- 907 findings: 650 persistence calls, 167 module imports, 11 dynamic/CommonJS imports, 9 database-client constructions, 57 persistence `any` casts, 5 Prisma property references and 8 module re-exports.
- Zero parse/read errors.
- Census SHA-256: `7ea0687e27958e1fff83e02cf9a624f6195882cf2bf5c73ea5ad9f45a75df461`.
- Artifact uploaded as `zoon-persistence-and-dependency-audit-cdb1b27cd7635102de30d4dff1bf13d66643a9cd`, artifact ID `16159367495`.

The census is an inventory, not proof that all findings are active runtime database dependencies. Each finding still requires ownership, scope, read/write and trust-boundary classification.

### 11.2 Boundary guard

- Guard self-tests: 11/11 passed.
- 170 files scanned in guarded Zoon authority roots.
- Standard boundary guard failed due one unapproved import: `src/core/smith/SMITHAgent.ts` imports the generic legacy Supabase module.
- Six allowlisted legacy violations remain: three Phase 2 adapters/registry, `src/core/execution/state-manager.ts`, `src/core/safety/queue-processor.ts`, and `src/core/smith/SupabaseMemory.ts`.
- Strict guard also fails, as expected while legacy debt remains.

Do not add `SMITHAgent.ts` to the allowlist. Its current use of a generic `supabaseServiceRole || supabase` client reaches dynamic table reads, output storage uploads and native-tools writes. Replace this with a scoped customer connector/storage boundary or disable those operations explicitly until such a boundary exists. Do not replace it with an anonymous client as a shortcut.

### 11.3 Dependency audit

- Production dependency audit: zero reported vulnerabilities.
- Full dependency tree: 18 moderate vulnerabilities, zero high and zero critical. The full audit step returned a non-zero exit code and requires package-level review; do not run broad `npm audit fix` automatically.

### 11.4 Gate outcome

- Census generation: PASS.
- Standard database boundary: FAIL due the unapproved SMITHAgent import.
- Strict database boundary: FAIL due the unapproved import and six known legacy violations.
- Complete dependency audit: FAIL (18 moderate findings).
- Therefore B0 remains OPEN. The next implementation priority is to isolate SMITHAgent's data/storage authority, then retire the six allowlisted legacy dependencies in dependency order and re-run both guards. The audit workflow ran on `cdb1b27`; this report update itself does not claim a new scan on the later documentation-only commits.

No database migration, live Supabase schema, grant, policy, credential or production deployment was changed by this workflow.



## 12. Follow-up result — SMITH database containment (2026-12-08)

Commit: `70c41884cd07c2cff97865ec5475452de8ac079f`.
Workflow: `48042592669` — completed successfully.

- Removed the generic Supabase/service-role import from `src/core/smith/SMITHAgent.ts`.
- Direct dynamic customer-table reads, generic Storage uploads and `native_tools` writes now fail closed / remain disabled until a trusted CustomerSystemConnection boundary exists.
- AST census rerun: 739 files, 906 findings, zero parse/read errors; SHA-256 `bf75ee274d30f8a84eb4aecd115406b99aa0b759ab106c0ef2a324ebfaa08d06`.
- Standard database boundary guard: PASS; 11/11 self-tests pass; no unapproved violations. Six known allowlisted legacy violations remain.
- Strict database boundary guard: FAIL because the six known legacy violations remain. This is expected and keeps the strict migration gate open.
- Production dependency audit: 0 vulnerabilities. Full dependency audit: 18 moderate, 0 high, 0 critical; complete audit step returns non-zero and requires package-by-package review.
- Artifact uploaded by workflow `48042592669`.

### 12.1 Identity validation evidence on the preceding security commit

Workflow `48042114954` on `cdb1b27` passed:
- 10 focused suites, 42 tests.
- `tsconfig.identity.json` type-check passed.
- Repository-wide TypeScript reporting surfaced 93 existing diagnostics across unrelated areas; that step is explicitly non-blocking. These diagnostics are not an identity-boundary test failure.

### 12.2 Updated B0 decision

The new SMITH import violation is contained and the standard boundary guard is now clean. However, B0 remains OPEN because:
1. Six legacy persistence-boundary allowlist entries remain and strict mode fails.
2. The 18 moderate development-tree dependency advisories remain unresolved.
3. Full-repository TypeScript has 93 diagnostics requiring baseline triage.
4. CustomerSystemConnection scoped resolver/connector/storage authority is not yet implemented.
5. Live Supabase least-privilege runtime login role, credential rotation/access-log review and cross-tenant end-to-end tests remain outstanding.

Do not proceed to new commercial schema migrations or broaden identity routes until the above P0 gates are evidenced and reviewed.



## 13. StateManager fail-closed verification — 2026-12-08

Commits `44caa1a`, `7b1cf51`, `e1acc0b`; verification on exact test commit `e1acc0b06f4241b2f3d64101fde6d4ff0ec27da3`.

- Removed the legacy direct service-role database client from `src/core/execution/state-manager.ts`.
- Legacy session reads now return `null` until an authenticated, server-derived ExecutionContext repository is available. Existing state write methods were already fail-closed.
- Added `state-manager.test.ts` and included it in `npm run test:identity`.
- Identity validation workflow `48042926675`: PASS; 11 suites, 44 tests; focused identity TypeScript check PASS.
- Repository-wide TypeScript diagnostic report remains at 93 diagnostics and is non-blocking in this workflow.
- Persistence audit workflow `48042926691`: PASS; 740 files, 905 findings, zero parse/read errors; census SHA-256 `11de724dabe59de0bc34a19997f51f0afbd5e5081b55af5b274a9927f889068d`.
- Standard boundary guard PASS; no unapproved violations. Strict guard still reports five allowlisted legacy violations: three Phase 2 modules, `queue-processor.ts`, and `SupabaseMemory.ts`.
- Production npm audit: zero vulnerabilities. Full dependency audit: 18 moderate, zero high/critical.

B0 remains OPEN. The five allowlisted legacy dependencies, 18 moderate development dependency findings, 93 repository-wide TypeScript diagnostics, CustomerSystemConnection authorization implementation and remaining live-provider/tenant isolation evidence still require resolution.



## 14. SMITH Memory and legacy queue containment — 2026-12-08

Commits `de89622`, `62bdf76`, `2fb67e3`, `d2b5e2f`, `27b45e9`, `3b0b7ba`, `388f198`, `2559564`.

### 14.1 SMITH Memory

- Removed generic `supabaseServiceRole || supabase` access from `src/core/smith/SupabaseMemory.ts`.
- Reads for shared tools, episodes and aggregate metrics now fail closed/return empty results until a tenant/owner-scoped Memory Access Layer exists.
- Existing write methods remain blocked by `ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED`.
- Added regression coverage for tool/episode retrieval, aggregate metrics and blocked writes.
- Mocked the ESM embedding dependency in Jest tests; this fixed the test harness issue without changing production embedding behavior.

### 14.2 Legacy queue worker

- Removed unreachable legacy Supabase-backed auto-skill extraction from `src/core/safety/queue-processor.ts`.
- The exported `processQueue` remains deliberately disabled with `ZOON_QUEUE_AUTHORITY_REQUIRED` until canonical workload identity, immutable task authority, tenant-scoped repositories and lease/fencing are implemented.
- Added a regression test for the fail-closed behavior.

### 14.3 Verification

Identity workflow `48043565293` on commit `25595643d8b5a7dc3644a5c68329d6ba67303e9d`:
- 13 suites / 49 tests PASS.
- Focused identity TypeScript check PASS.
- Repository-wide TypeScript baseline remains 93 diagnostics (non-blocking).

Persistence workflow `48043449134` on code commit `388f1988503c4f14fbef238b03e7a551c933e315`:
- Census: 742 files, 903 findings, zero parse/read errors.
- Census SHA-256: `4040814becc1d4a20fa1cedc06ac7a5d0c2c6e7a2b1147e609b75cff488a8857`.
- Standard boundary guard PASS; no unapproved violations.
- Strict boundary guard FAILS only on three remaining allowlisted Phase 2 modules: `agent-handle-resolver.ts`, `agent-runtime-adapter.ts`, `supabase-agent-registry.ts`.
- Production dependency audit: 0 vulnerabilities. Full dependency audit: 18 moderate, 0 high, 0 critical.

### 14.4 Updated gate

The SMITHAgent, SMITHMemory, StateManager and queue-processor generic Supabase access paths are now contained. The standard guard is clean. B0 is still OPEN because the three Phase 2 generic Supabase dependencies remain, full-repository TypeScript has 93 diagnostics, full dependency audit has 18 moderate findings, and live CustomerSystemConnection/Memory Access Layer/tenant-isolation evidence is incomplete.



## 15. Phase 2 runtime containment and strict-boundary closure — 2026-12-08

Commits `398f1b6`, `cd66401`, `9606fc5`, `ae47ddd`, `ba0626d`, `3eeb318`.

- Removed generic Supabase/service-role fallback from `agent-handle-resolver.ts`, `agent-runtime-adapter.ts`, and `supabase-agent-registry.ts`.
- Runtime agent-handle resolution now refuses execution unless a trusted registry client is explicitly injected.
- The default registry singleton has no database authority and returns no candidates; the default runtime adapter has no registry client and fails closed.
- Added Phase 2 regression tests for missing trusted client behavior.
- Removed all legacy exceptions from `LEGACY_ALLOWLIST` in `scripts/check-zoon-db-boundary.mjs`; the allowlist is now intentionally empty.

### 15.1 Validation

Identity workflow `48043969627` on commit `ba0626dedb1267841431c06f8f5e04d2e505b3a1`:
- 14 suites / 51 tests PASS.
- Focused identity TypeScript check PASS.
- Repository-wide TypeScript report: 93 diagnostics, non-blocking.

Persistence workflow `48044189514` on commit `3eeb318f3c2113b6bff734cd2dbd6fcdbb933e90`:
- Census: 743 files, 901 findings, zero parse/read errors.
- Census SHA-256: `5013d68ac54540dfa1aacb4633c9d9dbefe6dafee61b46d11afc014e8dd5ca46`.
- Standard boundary guard: PASS.
- Strict boundary guard: PASS.
- No unapproved database-boundary violations and no legacy allowlist exceptions.
- Production dependency audit: 0 vulnerabilities.
- Full dependency audit: 18 moderate, 0 high, 0 critical; complete audit remains non-zero and requires package-level review.

### 15.2 Scope and remaining gate

This closes the repository's current generic-Supabase import boundary gate. It does **not** mean every database call is tenant-safe: the AST census is an inventory, and explicit client injection alone does not prove the injected client is tenant-scoped. The Phase 2 registry still needs a trusted factory and database-side tenant/visibility filtering before re-enabling default execution.

B0 remains OPEN for live least-privilege identity credential provisioning, per-user/tenant isolation integration tests, CustomerSystemConnection and Memory Access Layer implementation, 93 repository-wide TypeScript diagnostics, and 18 moderate development dependency advisories. No database migration or live Supabase mutation was performed in this slice.



## 16. Subject-bound identity reader migration applied — 2026-12-08

### 16.1 Repository changes

- Migration `20261207142700_006_identity_runtime_reader_role.sql` now defines a NOLOGIN / NOBYPASSRLS reader group role, exact column-level SELECT grants, and six subject-bound RLS policies.
- Policies bind `auth_identities`, `users`, role assignments, platform roles, role-permission links and permission catalog rows to `auth.uid()`.
- `getZoonIdentityRepository` now executes each identity lookup inside one PostgreSQL transaction. It sets `request.jwt.claim.sub` transaction-locally from the verified Auth subject before the RLS-protected SELECT, then commits or rolls back and always releases the pool client.
- The subject is passed explicitly through `IdentityQueryExecutor`; malformed UUIDs are rejected before acquiring a database connection.
- Tests cover subject propagation, transaction order, rollback and connection release.

### 16.2 Live migration and verification

Applied to the independent Supabase project `zoon-os` (`jhnubdncxzvgiuoteawd`, PostgreSQL 17, `eu-central-1`), not Remony:
- Migration history now contains 001–006 plus cleanup migration 007.
- Role `zoon_identity_reader` exists with `NOLOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`.
- Six reader policies exist.
- Reader has the approved identity column SELECT grants; `provider_email` SELECT and `users` UPDATE are denied.
- `anon` and `authenticated` are not members of the reader role.
- Positive subject test under the reader role saw exactly the matching identity/user/role assignment and the corresponding role/permission catalog rows.
- A different, non-existent Auth subject saw zero rows across all six protected tables.
- Test queries used transaction-local subject context; no customer data or identity rows were modified.

### 16.3 Migration 007 administrative membership note

The migration history includes `20261208105924_remove_temporary_identity_reader_membership`. The live catalog still reports a `postgres` membership in `zoon_identity_reader` with `ADMIN OPTION=true`, `INHERIT=false`, and `SET=false`, granted by `supabase_admin`. This is not an application login and does not permit the postgres role to inherit or assume reader privileges. Neither `anon` nor `authenticated` has membership. Keep this catalog detail visible for future provider-level cleanup; do not treat it as the runtime credential.

### 16.4 Validation

Identity workflow `48044722041` on commit `78e2a4beed04a4a791b053216730e21f3f09d2ee`:
- 14 suites / 54 tests PASS.
- Focused identity TypeScript check PASS.
- Repository-wide TypeScript baseline remains 93 diagnostics (non-blocking).

Persistence workflow `48044721897`:
- 743 files / 901 findings / zero parse errors.
- Standard and strict boundary guards PASS with the allowlist empty.
- Production dependency audit: 0 vulnerabilities; full dependency audit: 18 moderate, 0 high/critical.

### 16.5 Remaining B0 gates

The reader group role is not a LOGIN principal. Do not enable the repository in the application until a separate LOGIN principal is provisioned out-of-band, its credential is stored in the deployment secret manager, `ZOON_IDENTITY_DATABASE_URL` is configured with TLS, and the same positive/negative RLS tests are repeated using that actual login. B0 also remains open for full-repository TypeScript diagnostics, moderate development dependency advisories, customer connector/memory access boundaries and end-to-end organization/tenant tests.



### Administrative membership reconciliation

Migration 007 is present in the repository and migration history. Its `REVOKE zoon_identity_reader FROM postgres` statement did not remove the catalog membership because the recorded grantor is `supabase_admin`. The remaining membership has `ADMIN OPTION=true`, `INHERIT=false`, and `SET=false`; it cannot be used to inherit or assume the reader role and is not granted to `anon` or `authenticated`. Treat this as provider-level administrative metadata to reconcile with the Supabase admin principal later, not as an application credential. The dedicated runtime LOGIN role remains uncreated.
