# ZOON B0 — Architecture & Database Readiness Closure

**Status:** CLOSED FOR CONTROLLED BUILD EXECUTION  
**Closure date:** 2026-12-07  
**Repository:** `karmesh2024/zoon_os`  
**Working branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Pre-closure repository baseline:** `e40ecd555d956795dbeb5760d9b69800d371a711`  
**Migration-source commit:** `a69f5789f7cfea4bea764dbaf2452acb41de39b3`

## 1. Meaning of this closure

B0 is closed as an architecture and database-readiness gate so that implementation can proceed. This is **not** a claim that ZOON is production-certified, that all application code has been migrated, or that every security test has passed.

The remaining implementation gaps are transferred into the execution backlog with explicit acceptance gates. The team must not reopen broad discovery by default; reopen a B0 decision only when implementation evidence reveals a material contradiction or a new P0 risk.

## 2. Approved product and infrastructure boundaries

1. ZOON is an independent Enterprise Agent Execution OS, not only an Agent Builder.
2. The ZOON backend and PostgreSQL database are independent from Remony.
3. Remony remains a reference/development environment only. No Remony data, credentials, schema, or migrations were copied or modified as part of this closure.
4. Neon is an external test target only. It is not ZOON's primary database or hosting environment. Oracle, Odoo, SAP and other customer systems are external Connect targets.
5. One independent ZOON PostgreSQL database is organized into internal domain schemas. The schemas are not separate databases and are not exposed through the Supabase Data API by default.
6. Supabase Auth provides authentication proof; ZOON's internal `identity.users` is the canonical application identity, mapped through `identity.auth_identities`.
7. Organization, project, tenant, service-principal, workload, and delegated execution authority are distinct scopes/principals.
8. Workflow definitions, runs, nodes, tasks, assignments, attempts, leases, evidence, events and outbox records remain separate concepts. LangGraph checkpointing is not the sole source of durable operational truth.
9. Connect separates connector definition/version, installation, connection, credential reference and customer grant.
10. Business Domain departments and digital employees operate under explicit, bounded delegation. A digital employee is a deployment/organizational assignment, not a human user.
11. Customer operational records remain in customer systems when possible; ZOON stores the minimum metadata, policy, workflow, approval, execution and evidence required to operate safely.

## 3. New independent Supabase project

| Property | Verified value |
|---|---|
| Project name | `zoon-os` |
| Project ref | `jhnubdncxzvgiuoteawd` |
| Organization | `remony` |
| Region | `eu-central-1` |
| PostgreSQL | `17.12.0.002` (major 17) |
| Project status | `ACTIVE_HEALTHY` |
| Creation quote | USD 0 monthly for project creation at time of check |
| Remony project | `yytjguijpbahrltqjdks` — unchanged |

The USD 0 quote is the returned project-creation quote, not a promise that all future database, storage, egress, backup, or compute usage will always be free.

## 4. Database foundation applied and verified

Applied migrations:

- `20261207103648_001_identity_organization_foundation`
- `20261207103659_002_internal_schema_default_privileges`

Created internal schemas:

- `identity`
- `platform`
- `developer`
- `connect`
- `customer`
- `chat`
- `execution`
- `memory`
- `governance`
- `billing`
- `internal`

Created 15 identity tables:

- `identity.users`
- `identity.user_profiles`
- `identity.auth_identities`
- `identity.organizations`
- `identity.organization_ownerships`
- `identity.organization_memberships`
- `identity.organization_roles`
- `identity.permission_catalog`
- `identity.role_permissions`
- `identity.membership_role_assignments`
- `identity.projects`
- `identity.project_memberships`
- `identity.tenants`
- `identity.tenant_memberships`
- `identity.service_principals`

Verification results:

- Project reported `ACTIVE_HEALTHY`.
- Migration history contains both migrations.
- All 15 identity tables have RLS enabled.
- `anon` and `authenticated` have no schema USAGE and no table SELECT privileges on the internal identity schema.
- `service_role` has the required schema/table privileges for trusted server-side repositories.
- Supabase project issue checks returned no warning-or-higher findings at verification time.

Important: `service_role` bypasses RLS. It must remain server-only and every application operation must still pass through verified identity, organization/project/tenant membership, policy/entitlement evaluation and an immutable execution context. RLS is defense in depth, not a substitute for server authorization.

## 5. B0 gate disposition

| Gate | Closure disposition | Implementation follow-up |
|---|---|---|
| B0-01 Repository baseline | Accepted at recorded commit | Keep branch baseline and tests current |
| B0-02 Product boundaries | Closed by decisions in this document | Preserve independent product boundaries |
| B0-03 Identity & authorization | Foundation schema applied; runtime authorization incomplete | Complete auth mapping, platform roles, invitations, trusted context factory, and isolation tests |
| B0-04 Database logical model | Domain schemas and first identity foundation established | Add domain tables incrementally with composite tenant/org constraints |
| B0-05 Execution & persistence | ZTOE v1.1 architecture accepted | Implement durable queue, leases, fencing, attempts, evidence and outbox |
| B0-06 Connect & external security | Boundaries accepted; runtime not production-ready | Remove generic Supabase fallbacks, replace mock connector repository/validator, implement credential broker and SSRF controls |
| B0-07 Memory governance | Target scopes and privacy rules accepted | Implement scoped repositories, provenance, retention/deletion and authorization-before-retrieval |
| B0-08 Governance, approvals & audit | Conceptual separation accepted | Implement policy evaluation, approval transactions, append-only audit and retention |
| B0-09 Business Domain & Digital Employees | Operating model accepted | Implement template releases, customer installations, employee bindings and bounded delegation |
| B0-10 UI/API/DB traceability | Not yet fully evidenced | Complete route-to-screen-to-table matrix during vertical-slice delivery |
| B0-11 Infrastructure & operations | Independent Supabase project established | Configure backup/restore drills, secrets, monitoring, deployment and recovery procedures |
| B0-12 Migration & acceptance readiness | First migrations applied and checked | Keep SQL source in Git, add CI/database tests, then build later domain migrations |

## 6. Non-negotiable implementation controls

- No application client receives the Supabase service-role key.
- No internal domain schema is added to the exposed Data API schema list without a separately reviewed access design.
- No table is considered complete until grants, RLS, constraints, indexes, and negative cross-tenant tests are defined.
- No client-supplied user, organization, project, tenant, role, or permission identifier is accepted as authority.
- Do not use `auth.users.id` as the canonical ZOON user ID; map it to `identity.users`.
- Organization creation, ownership transfer and closure must run transactionally. The current partial unique index enforces at most one active primary owner; application transaction logic must also enforce the existence of an active owner.
- Do not use `service_role` as a substitute for authorization.
- Do not restore legacy queue, memory, approval, or connector writes merely because the new database exists.
- No data migration from Remony is authorized by this closure.
- Neon remains an external test connection and must not be repurposed as the ZOON database.

## 7. Next execution sequence

1. **DB-03 Identity completion:** platform roles, invitation HMAC lifecycle, auth identity provisioning, ExecutionContext factory and isolation tests.
2. **DB-04 Platform & Developer:** asset/version model, agent definitions/releases, workflows and pinned dependency references.
3. **DB-05 Connect:** connector catalog, installations, connections, credential references and grants.
4. **DB-06 Customer & Business Domain:** customer environments, departments, employee deployments and bounded delegation.
5. **DB-07 Governance & Memory:** policy/approval/audit and governed memory foundations.
6. **DB-08 Execution:** tasks, assignments, attempts, leases, fencing, evidence, outbox and first durable worker.
7. **DB-09 First vertical slice:** one end-to-end workflow through identity, Connect, approval, execution, evidence and audit.

## 8. Explicit exclusions

This closure does not claim that application code has been migrated to the new project, that Auth providers or SMTP have been configured, that a first user/organization has been provisioned, that a production worker is running, or that end-to-end and local repository tests have passed. Those are tracked implementation deliverables, not reasons to continue open-ended architecture discovery.
