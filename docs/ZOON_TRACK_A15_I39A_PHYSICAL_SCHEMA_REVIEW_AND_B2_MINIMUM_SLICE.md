# ZOON Track A15-I39A — Physical Schema Review and B2 Minimum Slice

**Status:** DOCUMENTED — targeted design review; B0-04 remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Review date:** 2026-12-06  
**Inputs:** I22, I39, I40, I44, I45, I69, D76  
**Execution class:** Design review only. No SQL, migration, database, credential, or runtime change.

## 1. Decision

I39 is a coherent security-first physical design, but its complete proposed table inventory must not be treated as one indivisible first migration. Split B2 into independently reviewable migration packages and create only the entities required by the first accepted vertical slice.

The first vertical slice remains:

1. independent Zoon Auth subject verification;
2. canonical organization membership;
3. optional project membership;
4. exact scoped permission;
5. server-issued, short-lived ExecutionContext;
6. organization/project listing and one safe project metadata update;
7. authorization and mutation audit evidence.

**No database is to be created before B0 closes and the user explicitly approves B1.** This review does not authorize SQL generation or application.

## 2. Review findings against I39 and I40

| Finding | Assessment | Required disposition |
|---|---|---|
| Separate Zoon Auth/Postgres/Storage; no Remony identity or credential reuse | Correct and mandatory | Preserve as a hard boundary |
| No direct `anon` / `authenticated` table privileges for protected identity tables; RLS enabled as defense in depth | Correct for server-mediated v1 | Verify actual Supabase default grants, exposed schemas and service-role behavior on the new project before accepting B2 |
| Composite FKs for project + organization + organization membership + user | Strong design | Preserve; test invalid cross-org and cross-user inserts against real Postgres |
| Separate role-assignment tables per scope | Correct; enforceable FKs avoid unsafe polymorphic scope IDs | Preserve |
| Separate entitlement assignments by organization and tenant | Correct | Defer tenant entitlement tables until licensing/customer tenant phase unless first-slice capability demonstrably needs them |
| Tenant is distinct from developer project | Correct | Keep this semantic distinction; do not force customer tenants into the first Developer organization/project slice |
| Platform operator authority is separate from organization admin | Mandatory | Keep bootstrap out-of-band; no self-service or first-login elevation |
| Membership and assignment versions invalidate stale contexts | Correct | Require atomic version increments and immediate revalidation before sensitive side effects |
| Authorization decisions are append-only evidence | Necessary but incomplete for business mutation auditing | Define the separate general security/business audit + transactional outbox contract before the first mutation endpoint |
| I39 project row definition vs I45 mutation contract | Schema mismatch | Add `description` (nullable if desired) and `metadata_version bigint NOT NULL DEFAULT 1` to `zoon_projects`, or revise I45; do not let implementation invent the column |
| Authorization decision scope references | Ambiguous | Specify whether scope IDs are immutable snapshots (no FK to deletable business rows) or enforced composite FKs; preserve evidence after resource deletion without permitting forged scope values |
| I39 operator/audit tables vs general audit requirement in I45 | Incomplete boundary | Keep operator audit separate; define general append-only audit/outbox for project mutations and future domain events |
| `zoon_tenant_memberships` | Does not imply developer-org membership | Correct: customer tenant users may be external to the software publisher's organization; authorize by tenant membership, not publisher org membership |
| Human-only Auth FK model | Adequate for first human identity slice | Defer service principals/workload identities to runtime phase; do not encode machine actors as nullable human user IDs |

## 3. Recommended migration scope

### B2.1 — First identity and Developer Platform slice

Create only after B1 and explicit schema approval:

- `zoon_user_profiles` — non-authoritative profile fields; FK to this project's `auth.users`.
- `zoon_organizations`.
- `zoon_organization_memberships`.
- `zoon_projects` — include `description` and `metadata_version` to match I45.
- `zoon_project_memberships`.
- `zoon_roles`, `zoon_permissions`, `zoon_role_permissions`.
- `zoon_organization_membership_roles` and `zoon_project_membership_roles`.
- The minimum platform operator assignment/grant and bootstrap evidence needed to administer the new installation safely; elevation/dual-control records before enabling sensitive operator mutations.
- General authorization decision and mutation audit/outbox primitives required by the first write path.
- RLS enablement, explicit privilege revocation/grants, indexes, FK constraints and negative tests.

Keep role and permission catalogues server-managed with exact stable keys. Do not add wildcard permission keys or client-editable role claims.

### B2.2 — Customer tenant boundary

Add when Business Domain onboarding is ready:

- `zoon_tenants`.
- `zoon_tenant_memberships`.
- `zoon_tenant_membership_roles`.
- Tenant-scoped authorization evidence and tenant lifecycle constraints.

A tenant belongs to an owning publisher organization, but tenant users need not be members of that publisher organization. If a tenant is provisioned by a developer project, retain the composite FK proving that project and tenant owner belong to the same organization.

### B2.3 — Licensing and platform governance expansion

Add when P4 licensing and governance flows are ready:

- `zoon_entitlements`.
- `zoon_organization_entitlement_assignments`.
- `zoon_tenant_entitlement_assignments`.
- Full operator elevation, dual-control approvals, and immutable operator audit controls where not already required by B2.1.

Entitlement is not membership and is not a role. A licensed feature does not independently authorize a user.

### Deferred domain schemas — do not include in identity migrations

Do not bulk-create or migrate the following as part of B2.1:

- agent catalogue, bindings, skills, tools, workflows and immutable artifact releases;
- Business Domain departments, digital employees, business policies, processes and approvals;
- customer connector configurations, grants, secret references and gateway state;
- sessions, run/task/attempt/lease/outbox worker state;
- personal memory, tenant knowledge, vector projections and provenance;
- billing, metering, model routing and desktop device state.

Each domain needs its own ownership model, lifecycle, retention, audit, RLS/grants, repository contract and acceptance tests. I40's source references are dependency evidence, not proof that matching tables exist or should be migrated now.

## 4. Required schema corrections and design decisions before B2 approval

1. **Project metadata parity:** reconcile I39 and I45 on `description`, `metadata_version`, update timestamps and optimistic concurrency.
2. **Audit taxonomy:** define distinct authorization-decision evidence, business/security audit events, operator audit events, and transactional outbox. Do not overload one table for all four.
3. **Audit immutability:** specify insert-only grants, denied UPDATE/DELETE, retention/partitioning, and a narrowly controlled migration/retention path. Service-role bypass of RLS must not be mistaken for an immutable audit guarantee.
4. **Authorization decision scope:** define snapshot-vs-FK semantics and how evidence survives membership/resource deletion.
5. **Bootstrap procedure:** document how the first platform operator is provisioned out-of-band, reviewed, recoverable and auditable; no public endpoint may create the first operator.
6. **Slug normalization:** define one canonical normalization function and test case/Unicode/confusable behavior; database uniqueness must apply to the stored normalized key.
7. **Membership lifecycle:** specify invited → active → suspended/revoked transitions, actor authorization, version increments, expiry semantics and restoration rules.
8. **Permission seeding:** version and checksum the initial stable permission catalogue; seed only the minimum permissions needed by the first vertical slice.
9. **Supabase grants:** inspect actual role defaults and PostgREST exposed schemas on the independent project; do not infer that enabling RLS alone blocks access.
10. **Target safety:** migration preflight must verify the exact approved Zoon project reference; never rely on the current CLI link or an environment default.

## 5. Repository evidence and limits

The inspected branch tree contains `supabase/migrations/knowledge_vault_v2_1_migration.sql` and its rollback file, but no canonical identity migration package under `supabase/migrations`. This is a source-tree observation only; it says nothing about remote database contents.

I40 also records legacy persistence consumers such as `zoon_states`, `zoon_sessions`, `zoon_agents`, `zoon_agent_bindings`, memory/RPC objects and connector names. They must be individually reconciled. Their presence in source or old SQL does not prove that those objects exist in the future independent Zoon project.

## 6. Acceptance criteria for closing B0-04 design review

- [ ] I39/I45 schema parity resolved, especially project metadata/version fields.
- [ ] Audit and outbox taxonomy approved.
- [ ] Authorization decision FK/snapshot retention semantics approved.
- [ ] B2.1/B2.2/B2.3 table scope approved; deferred domains excluded from identity migrations.
- [ ] Composite FK, uniqueness, lifecycle and index plan reviewed.
- [ ] Supabase role/grant/RLS and service-role bypass assumptions reviewed.
- [ ] Operator bootstrap and recovery procedure reviewed.
- [ ] Negative cross-org/project/tenant test matrix mapped to constraints, grants, policies and repository checks.
- [ ] Migration target preflight and rollback/recovery plan reviewed.

B0-04 remains OPEN until the formal review decisions are recorded. Actual SQL grants/RLS tests against a real independent Zoon project remain B2 acceptance evidence, not something this document can complete.

## 7. Explicit non-actions

- No SQL or executable migration was created.
- No Supabase project or database was created, linked, queried or modified.
- No Remony or Neon connection was made.
- No credentials, environment files, Auth users, Storage buckets or production resources were changed.
- No runtime code, API route, repository or UI was changed.
- No tests, typecheck, lint, build or CI workflow was run.
- No branch merge or deployment occurred.

## 8. Next action

Keep B0 as the sole execution front. At the next design checkpoint, reconcile I39A's schema corrections with I69 and the task register. When the user is at the computer, execute the local B0 evidence gates and owner credential actions; request B1 approval only after B0 is genuinely closed.
