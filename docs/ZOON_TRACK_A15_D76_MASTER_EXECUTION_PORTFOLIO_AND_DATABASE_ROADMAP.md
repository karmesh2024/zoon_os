# Zoon Track A15 — D76 Master Execution Portfolio and Database Roadmap

**Status:** DOCUMENTED — portfolio consolidation and dependency ordering  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Date:** 2026-12-06  
**Purpose:** Consolidate the many opened architecture, audit and remediation fronts into one prioritized execution plan. This record does not claim implementation or authorize database/provider changes.

## 1. Executive decision

Zoon must stop opening parallel implementation fronts without dependency control. All findings and tasks remain in their original records, but their execution is governed by this master sequence.

**Primary rule:** identity, organization/project ownership, trusted authorization and the independent database foundation precede completion of Business Domain, Customer Chat, Connector and Agent Runtime integrations.

**Database timing:** prepare and review the independent Zoon physical schema now as B0/B1 preparation. Create the independent Zoon Supabase project only after B0 is fully evidenced closed and the user explicitly approves B1 (owner, region, plan/cost). Apply schema migrations only after B1 and B2 preflight/review. Do not wait for every product feature before creating the foundation; equally, do not create it while B0 remains open.

**Topology:** one independent Zoon control-plane PostgreSQL project initially. Do not create one Zoon database per customer. Customer ERP/CRM/Oracle/SAP/HR operational data remains in customer source systems; customer-side gateway is the controlled access path. Neon remains test-only and Remony remains untouched.

## 2. Work status vocabulary

- **DOCUMENTED:** decision, architecture, audit or acceptance contract is recorded; no runtime implementation is implied.
- **IMPLEMENTED — verification pending:** source changes exist, but exact-HEAD acceptance evidence is missing.
- **IMPLEMENTED + VERIFIED:** code/configuration and required acceptance evidence are both recorded against a known commit/environment.
- **OPEN:** not completed.
- **BLOCKED:** cannot start until named prerequisite/gate is satisfied.
- **OWNER ACTION REQUIRED:** requires account-owner action/attestation; never ask for secret values.

A task can be documented and still open for implementation. Documentation does not close implementation tasks.

## 3. Master phase plan and precedence

| Phase | Priority | Workstream | Scope | Entry condition | Exit evidence |
|---|---|---|---|---|---|
| P0 | P0 / Critical | B0 security and independence closure | B0-01..10; persistence and DB census; privileged writes; RLS/grants review; Remony dependency proof; credential rotation/log review; exact-HEAD checks | Current Track A branch and local repository access | Every B0 gate evidenced; formal B0 closeout |
| P1 | P0 / Critical | B1 independent Zoon environment | New Supabase project, separate Auth/Postgres/Storage/configuration; no Remony reuse | B0 closed + explicit user approval of owner/region/plan/cost | Independent project identity and endpoint verified; secrets stored only in approved secret settings |
| P2 | P0 / Critical | B2 physical schema and security | Versioned SQL migrations, identity/org/project/membership/roles/assignments, constraints/indexes, grants/RLS, bootstrap operator and rollback | B1 exists; I39 schema review accepted | Migrations applied to new project; pgTAP/negative isolation tests pass; backup/restore baseline |
| P3 | P0 / Critical | B3 identity vertical slice | Authenticated user → organization → membership → project → trusted ExecutionContext → scoped repository/API → audit | B2 security tests pass | Two-org/two-project cross-tenant denial tests and end-to-end API tests pass |
| P4 | P0 / High | Core platform governance | Publisher identity, artifact registry/releases, entitlement/license, capability catalogue, immutable package/version and assignment foundations | B3 stable; related I54/I61 contracts reviewed | Trusted published release and customer assignment contracts work end-to-end |
| P5 | P0 / High | Business Domain foundation | Organization tree, departments, delegation, managers, digital employee lifecycle, business policies, capability assignment, request inbox | B3 + relevant P4 capability/artifact contracts | Server-authoritative BD vertical slice with tenant/department isolation and audit |
| P6 | P0 / High | Customer Connector | Customer connector lifecycle, secrets, typed operations, versioned grant diff, customer approval, Gateway and revoke/expiry | B3; P4 typed capability/release; P5 business need/delegation | One real read-only customer-authorized connector vertical slice; grant revocation proven |
| P7 | P0 / High | Customer Chat and Orchestration | Durable conversations, intent/capability-gap classification, plan preview, exact-action approval, durable run status and truthful result | B3, P4/P5, and P6 read-only path | One end-to-end read-only request; no client-authored approval or success |
| P8 | P0 / High | Execution Runtime and memory | Run/task/attempt, worker identity, queue/outbox/lease/fencing, cancellation/recovery, tool broker, Memory Access Layer, isolation and budgets | B3 and first vertical slice contracts; sequence D72/D73/D71 | Restart/retry/revoke/UNKNOWN outcome tests; cross-tenant and resource-boundary tests |
| P9 | P1 | Controlled write and advanced operations | Exact-action approved idempotent write, reconciliation, provider collaboration, billing/metering, advanced connectors, support | P7/P8 read-only proven | Approved write and external outcome reconciliation demonstrated |
| P10 | P1 | Desktop/distribution and scale | Developer/Business Desktop, Tauri-vs-Electron prototype, installer/updater, customer-hosted profile if justified, broker/scale decisions | Stable API contracts and measured workload | Security-reviewed packages, upgrade/rollback proof, measured capacity evidence |

**No phase is allowed to bypass the entry condition.** Product UI can be reviewed and designed earlier, but production persistence/authority integration follows the relevant server/database phase.

## 4. B0 — only current critical blocker

I69 is the current source of truth for B0. B0 is **OPEN**, B1 is **BLOCKED**. No B0 P0 gate is evidenced complete.

| Gate | Current state | Required closure evidence | Responsible party |
|---|---|---|---|
| B0-01 AST persistence census | OPEN / not executed | Run `npm run audit:zoon-persistence`; review findings, errors and report hash | Local repository operator |
| B0-02 DB boundary checks | OPEN / not executed | Run normal and strict `check:zoon-boundary`; review all findings/exceptions | Local repository operator |
| B0-03 privileged write inventory | OPEN / partial | Exhaustive route/server action/RPC/SQL/trigger/cron/worker/service-role → repository/table map | Engineering audit |
| B0-04 I39 identity/RLS/grants review | Review open | Formal review of schema, composite FK, grants, RLS, service-role assumptions and bootstrap | Architecture/security review |
| B0-05 exposed Supabase/Neon credential rotation and provider logs | OWNER ACTION REQUIRED | Rotate/revoke affected credentials, inspect provider access logs, decide history remediation; attest without sharing secrets | Account owner |
| B0-06 Remony independence | OPEN / partial | Prove no Zoon runtime/config/worker/Desktop/CI/RPC path resolves to Remony or generic legacy credentials | Engineering audit |
| B0-07 exact-HEAD quality gates | OPEN / not executed | `npm ci`, focused Jest, `npx tsc --noEmit`, `npm run lint`, `npm run build`; record SHA, versions, exit codes | Local repository operator |
| B0-08 scanner blind spots | OPEN | Manual dynamic import/RPC/SQL/server-action/environment reconciliation | Engineering audit |
| B0-09 backup/recovery/key lifecycle | DOCUMENTED / implementation later | Carry design to B1/B2; prove backup and restore before production data | Platform engineering |
| B0-10 architecture consolidation | DOCUMENTED / closeout open | Review I69 and update decision record if needed | Architecture owner |

If the user is away from the computer, continue design/reconciliation only; do not claim local checks were run. The owner credential action must not be simulated by assistant documentation.

## 5. Consolidated front inventory — completed records vs remaining implementation

### 5.1 Foundation, identity and database
- I39: physical identity/RLS/grants design — DOCUMENTED; formal review and B2 proof remain.
- I41–I50: Prisma, persistence census, identity/API/org/project, privileged writes, Business Domain persistence/UI mapping — audited/designed in records; B0 execution evidence and server implementation remain.
- I53: independent database topology — DOCUMENTED; no independent project exists.
- I69: B0 reconciliation — DOCUMENTED; B0 OPEN.
- B1 project creation — BLOCKED.
- B2 schema/migrations/RLS/constraints/tests — BLOCKED on B1 and explicit schema approval.
- B3 identity/org/project vertical slice — BLOCKED on B2.

### 5.2 Product and data domains
- I54/I61 artifact registry, immutable releases, licensing/install/revocation — architecture/audit documented; implementation remains.
- I55/I56 durable workflow/tasks, queue, leases, fencing — contracts documented; runtime implementation and tests remain.
- I57–I60 memory, provenance, freshness, connectors and Desktop boundaries — audited/documented; implementation remains.
- I62–I64 observability, backup/DR, privacy/deletion — design documented; operational proof remains.
- I66/I67 metering/billing and Model Gateway — contracts documented; implementation remains.
- I68 threat model — DOCUMENTED; integrated threat tests remain.
- D70 data ownership/persistence — DOCUMENTED.
- D71 central memory — DOCUMENTED.
- D72 execution lifecycle — DOCUMENTED.
- D73 enterprise runtime topology — DOCUMENTED.
- D74 delegated customer integration/digital workforce — DOCUMENTED.
- D75 current UI audit — source-level review documented; UI-01..17 OPEN.

### 5.3 Existing UI remediation front (D75)
All listed tasks remain OPEN; no UI code changes were made by the D75 audit.

| Task group | Priority | Work | Dependency |
|---|---|---|---|
| UI-01, UI-02 | P0 | Replace local/demo authority; server-derived actor/tenant/project/department/role | B3 |
| UI-03, UI-04 | P0 | Organization tree/workforce lifecycle; separate capability assignment and connector grants | B3 + P4/P5 |
| UI-05, UI-06 | P0 | Connector grant lifecycle; stop auto-ACTIVE on generic approval | B3 + P6 |
| UI-07, UI-09 | P0 | Server-authoritative exact-action approval; remove client-authored success | B3 + P7/P8 |
| UI-08 | P0 | Durable server-owned conversations and execution events | B3 + P7 |
| UI-10 | P1 | Separate customer connector from platform admin DB tools; reconcile Supabase/Neon defaults | Admin/config review |
| UI-11 | P0 | Replace simulated production evidence with real verifiable server/gateway evidence | P6/P8 |
| UI-12 | P0 | Adversarial tenant/role/replay/revoke/false-success tests | Relevant implementation phases |
| UI-13 | P0 | Remove fixed tenant/domain defaults from Connector Studio | B3/P6 |
| UI-14 | P0 | Replace customer arbitrary SQL panel with typed capabilities through Runtime/Gateway | P4/P6/P8 |
| UI-15 | P0 | Remove implicit demo credential fallback from production connector flows | P6 |
| UI-16 | P1 | Isolate Neon preset as test-only | Test environment/config review |
| UI-17 | P0 | Server-owned connector lifecycle states; validation distinct from grants/activation | P6 |

### 5.4 D74 implementation fronts
- CIP-14..19 remain OPEN: delegated installation/grants; read-only typed connector; server-side BD policy + Chat execution; support consent; package update/revocation; multi-customer isolation tests.
- DWF-09..13 remain OPEN: capability request state machine; provider quote/commercial workflow; catalogue/assignment/department policy; connector grant diff; consent non-escalation tests.
- These tasks are sequenced after B3 and relevant P4/P5/P6 foundation, not parallelized ahead of identity.

### 5.5 D72/D73 execution fronts
- EXEC-01..16 and RT-01..15 are DOCUMENTED only.
- EXEC-17..18 remain OPEN: read-only vertical slice, then approved idempotent write.
- RT-16..18 remain OPEN: Tauri/Electron prototype, queue/outbox workload measurement, customer-hosted execution only if a real requirement exists.
- Do not begin broad runtime implementation before B3 and a first typed connector contract.

## 6. One active implementation front at a time

To reduce context switching and rework:
1. **Current active front:** B0 closure evidence and I39 review only.
2. **Preparation allowed in parallel:** consolidate the B2 schema package, map consumers and produce migration review material without connecting to or changing any database.
3. **Blocked fronts:** Business Domain persistence conversion, production Chat execution, customer connector activation, agent runtime rollout, full memory implementation and Desktop production integration.
4. **Allowed now:** source review, architecture reconciliation, UI design, acceptance criteria, task ordering and documentation.
5. **Not allowed without explicit approval/gates:** create Supabase project, apply SQL, change credentials/connections, modify Remony/Neon, merge, deploy or enable production paths.

After B0 closes and B1 is approved, switch active front to B1/B2. Do not simultaneously implement independent DB-backed UI domains.

## 7. Database design and creation decision

### What is already decided
- Independent Zoon Supabase/PostgreSQL project, Auth and Storage; no shared Remony tables, keys, foreign keys or operational runtime dependency.
- One Zoon control-plane database initially, not a separate Zoon DB per customer.
- Core schema first: organizations, users/profiles, memberships, projects, roles/assignments, tenant/delegation context, entitlements/permissions, audit and bootstrap operator controls.
- Customer ERP records remain in customer systems; Zoon stores governed configuration, execution/control records and explicitly authorized minimal references/evidence.
- SQL migrations are the sole schema history. Prisma is selective and server-only after schema/census; no competing Prisma Migrate or production `db push`.
- Neon remains test-only. Remony remains unchanged.

### What is not yet authorized or done
- No independent Zoon Supabase project has been created.
- No Zoon schema, table, SQL migration, RLS policy or grant has been applied.
- No new production credentials or provider settings have been created.
- B0 is still OPEN; B1 is BLOCKED.

### Exact start point
When B0 evidence is complete, present a concise B0 closeout and request explicit B1 approval, including project owner, region, plan and budget. After approval, create the independent project. Then perform B2 migration review and apply the first schema only to that new project after a target/project preflight. Do not use Remony or Neon for this purpose.

## 8. Governance rules for all future work

1. Every new finding gets an ID, priority, owner, dependency, acceptance evidence and phase before work starts.
2. Every task has one canonical status; do not label DOCUMENTED as IMPLEMENTED.
3. One active implementation front at a time; cross-front dependencies are explicit.
4. A blocked task remains visible in the register but is not repeatedly reopened as a new architecture topic.
5. Every code change gets targeted tests and a statement of user-visible impact, remaining gaps and alternatives.
6. Every phase closes with evidence, not narrative confidence.
7. No new schema/provider action without the named B0/B1/B2 gate and explicit approval.
8. Keep work on the independent Track A branch; no main/protected merge, Remony change or deployment.

## 9. Immediate next actions

| Order | Task | Status now | Next evidence |
|---|---|---|---|
| 1 | B0-01/02 local scanner and strict DB boundary checks | OPEN | Exact-HEAD reports and reviewed output |
| 2 | B0-03/06 privileged-write + Remony dependency inventory | OPEN | Route/RPC/worker/config map |
| 3 | B0-04 formal I39 schema/RLS/grants review | OPEN | Signed decision record and B2 schema baseline |
| 4 | B0-05 credential rotation and provider log review | OWNER ACTION REQUIRED | Owner attestation only; no secrets |
| 5 | B0-07/08 tests, typecheck, lint, build and scanner blind-spot review | OPEN | Exact commit/version/exit codes |
| 6 | B0 closeout | BLOCKED | All gates reconciled |
| 7 | B1 approval and independent project creation | BLOCKED | Explicit user approval with owner/region/plan/cost |
| 8 | B2 schema and RLS implementation | BLOCKED | New project + reviewed migrations and test plan |

**Do not create another parallel architecture front before these immediate B0 actions are resolved.** D76 is the governing portfolio plan; D76 does not itself implement any of these tasks.

## 10. Non-actions and truthful status

This D76 work only consolidates existing records and task dependencies. It did not:
- run local commands, tests, typecheck, lint or build;
- change application code or UI;
- create a Supabase project or database;
- create/apply SQL migrations, tables, RLS or grants;
- connect to or change Remony or Neon;
- rotate credentials or inspect provider logs;
- merge, deploy or enable production execution.

**Current gate:** B0 OPEN; B1 BLOCKED; B2 BLOCKED.  
**Current implementation focus:** B0 closure evidence, not more parallel feature development.


## 15. Superseding live database state — 2026-12-08

Sections 1, 4, 5 and any other statements in this document that say the independent ZOON project does not exist, B1 is blocked because no project exists, or B2 migrations are wholly blocked pending project creation are historical as-of 2026-12-06 and are superseded by:
- docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md
- docs/ZOON_IDENTITY_SCHEMA_RECONCILIATION_AND_NEXT_MIGRATION_PLAN.md

Current verified state:
- Independent ZOON Supabase project exists and is ACTIVE_HEALTHY on PostgreSQL 17.
- Migrations 001–005 are applied.
- identity contains 19 tables; internal contains one bootstrap evidence table.
- The other domain schemas exist but do not yet contain their domain tables.
- Migration 006 remains unapplied and requires separate review/approval.
- First Platform Owner bootstrap was executed once and must never be repeated.

Updated phase interpretation:
- B0 is not to be re-opened as a generic pre-project checklist; outstanding B0 security and operational evidence remains tracked in its own source records and must be completed before production readiness.
- B1 project creation is complete; ongoing secret, region, backup, restore and operational controls remain separate tasks.
- B2 is partially implemented: Identity/Internal migrations 001–005 are applied. Domain schemas and required security/negative tests remain open.
- B3 Identity Runtime remains partial and is the immediate application prerequisite.
- Developer Artifact/Capability/Digital Employee schema is designed in docs/ZOON_DEVELOPER_ARTIFACT_AND_DIGITAL_EMPLOYEE_SCHEMA_V1.md but has no physical tables yet.
- Customer, Connect, Execution, Memory and Billing schema work remains sequenced by docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md.

This section changes status and sequencing only. It does not close outstanding B0 evidence, declare production readiness, apply migrations, or authorize changes to Supabase settings.


## 16. DEV-DB-01 design progression — 2026-12-08

The Developer Artifact/Release slice now has a detailed DDL review proposal at docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md, reconciled with the live identity composite FK structure. This does not create physical tables. DEV-DB-01 remains blocked from migration application until signing-key custody, private immutable package storage, and dedicated Developer runtime/RLS actor context are resolved and the user explicitly approves application. The proposal intentionally denies table access to browser roles and service_role pending that runtime design. See also docs/ZOON_DEVELOPER_PLATFORM_CURRENT_CODE_TO_TARGET_SCHEMA_MAPPING_V1.md and docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md.
