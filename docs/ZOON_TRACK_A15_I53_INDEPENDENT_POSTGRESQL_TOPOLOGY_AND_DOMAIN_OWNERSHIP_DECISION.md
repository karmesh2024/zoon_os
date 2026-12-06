# Zoon Track A15 — I53 Independent PostgreSQL Database Topology and Domain Ownership Decision

**Status:** Architecture decision proposal for review; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inspected baseline:** `940c83ea43604c965315c84816e5d2ead5e91ae8`  
**Scope:** Independent Zoon database topology, logical schema boundaries, domain ownership, customer data boundary, and future deployment profiles.

## 1. Executive decision

**Recommended first-release topology:** one independently provisioned Zoon Supabase project with one PostgreSQL primary database, one independent Zoon Auth tenant, and separately secured Storage. Within PostgreSQL, organize Zoon-owned data into explicit domain schemas/modules and enforce server-mediated access, strict grants, RLS defense-in-depth, tenant-scoped repositories, and versioned SQL migrations.

Do not create one PostgreSQL database per Zoon domain at the start. That would introduce distributed transactions, cross-database consistency, operational overhead, and more complicated local development before product demand justifies it.

Do not use the Remony Supabase project, its Auth users, its credentials, its tables, or its network as part of Zoon's runtime. The independent Zoon project is a hard requirement and B1 still requires explicit owner approval.

This recommendation does **not** mean every customer's ERP data is copied into Zoon. Customer data remains in the customer's systems (Oracle, SQL Server, PostgreSQL, SAP, etc.) and is accessed through an authorized connector.

## 2. Why one independent PostgreSQL first

| Option | Benefits | Costs / risks | Decision |
|---|---|---|---|
| One independent Zoon PostgreSQL with domain schemas | Simple transactions across identity, approvals and execution metadata; one migration stream; easier backups and local development | Requires strict module ownership and query boundaries | **Choose for first release** |
| Separate database for every domain | Stronger operational separation and independent scaling | Distributed consistency, cross-domain transactions, more credentials, migrations, backups and observability | Defer until justified |
| One database per customer | Strong isolation and customer-controlled residency | Provisioning, upgrades, fleet management and support cost increase | Offer as an enterprise deployment profile later |
| PostgreSQL on each employee Desktop | Local availability | No shared authority, weak availability/backup, device loss, synchronization conflicts | Reject for production authority |

A single database does not mean a single undifferentiated schema or unrestricted access. The boundaries are enforced by ownership, repository contracts, permissions, constraints, and RLS.

## 3. Logical PostgreSQL schema boundaries

Proposed schemas are logical boundaries. Exact SQL names and objects must be frozen in B2, not created by this document.

| Schema / module | Owns | Does not own |
|---|---|---|
| `identity` | User profile reference, organizations, developer projects, memberships, roles, scoped permissions, entitlements, tenant ownership/membership | Customer ERP business records; platform operator authority |
| `platform` | Mother Core operator registry, operator approvals, developer-company registration, platform licensing, release/distribution metadata, platform-level policy | Customer tenant records and runtime task payloads |
| `developer` | Agent/skill/tool/workflow definitions, immutable versions, capability manifests, publication/approval state, artifact metadata | Runtime attempt state and customer ERP records |
| `business` | Business Domains, specializations, business objects, concepts, policies, process definitions, automation definitions, approvals, owner acceptance, capability gaps, outcomes | Customer ERP source-of-truth tables; worker lease state |
| `execution` | Workflow runs, node/task records, attempts, queues/outbox, leases, checkpoints, worker/workload identity, runtime events and execution evidence | Business policy authoring and customer ERP master data |
| `connectors` | External system registrations, connector instances/versions, mappings, grants, secret references, schema snapshots, health and invocation metadata | Secret plaintext and unrestricted customer database contents |
| `audit` | Authorization decisions, immutable business approval events, platform/operator audit, execution audit and provenance | Mutable application state or unverified client-authored evidence |
| `zoon_private` | Non-exposed helper functions, narrowly scoped internal procedures and migration-only helpers | Public API objects or general-purpose authorization bypasses |

Supabase-managed `auth` and `storage` schemas are managed by Supabase and must not be recreated by Zoon migrations. Zoon migrations create only Zoon-owned objects and explicitly reviewed extensions/permissions.

### Exposure rule

Browser and Desktop clients call authenticated Zoon APIs. They do not receive direct write grants to canonical identity, role, entitlement, platform operator, connector secret-reference lifecycle, approval, execution, or audit tables in the first release. Keep internal schemas out of PostgREST's exposed schema list. If a future read path requires direct PostgREST access, approve it table-by-table with separate grants and RLS policies.

## 4. Ownership and cross-domain references

Each domain owns its records and exposes commands/queries through a server-side service/repository contract. Cross-domain relationships use immutable IDs and version references; they do not grant implicit authority.

Examples:
- `business.process_version` references a published `developer.workflow_version`.
- `execution.workflow_run` pins the exact business process version, workflow version, agent/skill/tool versions, connector version, and policy version used for that run.
- `business.approval_request` references the exact run/node/action envelope hash it authorizes.
- `connectors.connector_instance` belongs to a canonical organization/project/customer tenant and carries explicit operation/entity grants.
- `audit.authorization_decision` records the exact principal, scope, resource, permission, entitlement/policy versions and allow/deny outcome.
- Mother Core platform operator permissions remain physically and logically separate from ordinary organization and tenant administration.

Avoid a generic polymorphic foreign key with no referential integrity. Where a child must prove same-organization ownership, use composite unique keys and composite foreign keys. Where cross-domain coupling would create a cycle, store an immutable external ID/version and validate it in a trusted transaction/service boundary.

## 5. Three separate data planes

### A. Zoon Control Plane
Stores identity, memberships, projects, entitlements, licenses, published artifacts, Business Domain definitions, policies, approvals, connector configuration and audit metadata.

### B. Zoon Execution Data Plane
Stores run/task/attempt/lease/checkpoint/worker state, execution events, idempotency records, and result/evidence references. This is high-churn data and should have explicit retention, partitioning and archival policies as volume grows. It remains in the same PostgreSQL deployment initially, but behind its own repository and schema boundary.

### C. Customer Data Plane
The customer's Oracle/SQL Server/PostgreSQL/SAP or other business system remains the source of truth for customer records. Zoon stores only what it needs to govern a connection and execute an approved operation:
- connector metadata and secret reference;
- approved schema/entity/operation scope;
- mapping definitions and versions;
- opaque customer record references;
- minimum result/evidence snapshots required for the approved workflow;
- execution correlation IDs and audit evidence.

Do not replicate the customer's entire database into Zoon by default. Data minimization, residency, retention and deletion must be explicit per customer contract and deployment.

## 6. Customer tenant vs developer organization/project

Do not collapse these identifiers:
- **Organization:** legal/business owner of a Zoon workspace or developer company.
- **Developer Project:** a project owned by an organization; used for building and publishing artifacts.
- **Customer Tenant:** an explicit customer security boundary owned by an organization; may be provisioned through a developer project but is not synonymous with it.
- **Business Domain:** a domain configuration within the customer tenant and its owning organization/project scope.
- **Desktop Device:** registered installation; device identity is not human identity, organization membership, or license.
- **Workload Principal:** registered worker/service identity; not a human user.
- **Connector Principal:** external integration identity; not a platform administrator or customer human.

All scope must be derived from verified Zoon identity, canonical membership and server-side resource ownership. Never trust `tenant_id`, `company_id`, `organization_id`, `project_id`, actor, role or permission values supplied by browser localStorage, request bodies, query strings, or untrusted JWT user metadata.

## 7. Existing schema assets: migration quarantine

The repository contains older schema files that must **not** be treated as the initial independent Zoon production schema without a fresh review:

- `src/core/phase2/supabase-bd-schema.sql` uses `company_id` and derives RLS tenant scope from both `app_metadata` and `user_metadata`. The latter is user-editable and must not be an authorization source. This file also reflects an older model that does not establish the canonical organization → project → tenant relationship.
- `supabase-database-connections-schema.sql` and `supabase-database-catalog-schema.sql` are legacy connection/catalog schemas and require a new secret-reference and tenant-ownership review before any migration.
- `supabase-agent-config-schema.sql` contains older role/configuration policies based on JWT metadata and needs reconciliation with the canonical platform operator and organization authorization model.
- Existing historical migration files under `supabase/migrations` are not proof that the independent Zoon schema is complete or has been deployed to a Zoon project.

**Decision:** no blind migration or copy/paste of these files into B2. Reconcile each required entity with I22/I39 and the current domain contracts, then write clean versioned migrations for the new Zoon project. Preserve Remony and all current external databases untouched.

## 8. Prisma and migration ownership

- PostgreSQL is the source of truth.
- Supabase CLI versioned SQL migrations own schema evolution in the first independent release.
- Prisma may be introduced selectively after the independent schema exists, as a server-only typed ORM/repository aid.
- Do not use Prisma Migrate as a second schema authority and do not use `prisma db push` for production.
- Do not send Prisma Client to browser or Desktop bundles.
- Do not assume direct Prisma database connections automatically enforce end-user Supabase JWT RLS. The server authorization service and exact scoped predicates remain mandatory.
- If Prisma is used, generate it from the same reviewed schema and ensure migration history remains SQL-first.

## 9. Deployment profiles without changing domain ownership

| Profile | Where Zoon PostgreSQL runs | Where customer records remain | Notes |
|---|---|---|---|
| Zoon Cloud | Independent Zoon-managed Supabase/PostgreSQL | Customer ERP, reached through secure connector | First deployment path to build |
| Customer On-Premises | Customer-managed PostgreSQL on server/cluster, not employee workstation | Customer ERP | Requires packaging, signed upgrades, backup/restore and support lifecycle |
| Hybrid | Zoon control plane centrally; selected connector/runtime and sensitive execution context customer-side | Customer ERP and any explicitly local-only records | Requires explicit data classification and approved egress |
| Local developer/test | Local PostgreSQL or isolated disposable test DB | Synthetic fixtures | Never production authority |

The same domain contracts and migration lineage should be deployable across supported profiles. Provider-specific differences belong in infrastructure adapters and deployment automation, not in Business Domain business logic.

## 10. B1/B2 creation and migration gates

### B1 — create the independent Zoon project
Only after B0 is genuinely closed and the owner explicitly approves:
- project name and ownership;
- supported hosting region and data residency;
- plan/cost ceiling;
- independent Auth/Postgres/Storage and isolated credentials;
- backup/restore and recovery objectives;
- service-role handling and secret-provider strategy;
- network access and operational ownership.

Never use the currently connected Remony project for these steps.

### B2 — build the first schema through reviewed SQL migrations
Recommended migration order:
1. private helpers/extensions and baseline grants;
2. canonical identity: organizations, projects, customer tenants, memberships, roles, permissions, entitlements;
3. platform authority and license/control-plane records;
4. developer artifacts and immutable publication versions;
5. Business Domain definitions, versions, approvals and connector references;
6. execution tasks, workflow runs, attempts, leases, checkpoints and transactional outbox;
7. audit/evidence and storage metadata;
8. RLS, grants, indexes, constraints and pgTAP/two-tenant isolation tests (reviewed alongside each table; not postponed as an afterthought).

Each migration is versioned, forward-only in normal deployment, has a documented rollback/recovery strategy, and is tested against a disposable independent Zoon database before a controlled deployment.

## 11. Decisions intentionally deferred

- Whether high-volume execution tables should later move to a separate PostgreSQL cluster/database.
- Whether enterprise customers require a dedicated database per tenant or a fully self-hosted control plane.
- Whether customer-side connector runtime uses a standalone agent, a local service, or a Kubernetes deployment for each customer profile.
- Whether binary evidence uses Supabase Storage, customer object storage, or a provider-neutral object-storage adapter per deployment.
- Whether the first on-premises package includes all Mother Core functions or a defined subset.

These should be decided from customer requirements, load, residency, recovery and operating-cost evidence—not guessed before the first deployment.

## 12. Verification limits

This is a documentation-only architecture decision proposal based on GitHub source and existing design-package inspection. It is not executable SQL and does not create or modify a database. No source runtime, dependency, migration, environment, credential, saved connection, external project, or deployment was changed. No local scanner, tests, typecheck, lint, build, or CI workflow was run. B0 remains OPEN. B1 still requires explicit owner approval, and B2 must target only a newly approved independent Zoon project.
