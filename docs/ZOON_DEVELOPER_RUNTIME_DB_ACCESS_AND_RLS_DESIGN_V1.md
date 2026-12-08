# ZOON Developer Runtime Database Access & RLS Design v1

**Status:** Proposed security architecture; not implemented  
**Branch:** security/track-a-zoon-independent-identity-2026-12-04  
**Scope:** Server-side Developer data access, membership/permission checks and PostgreSQL RLS defense-in-depth  
**Prerequisite:** DEV-DB-01 artifact/release schema  
**No roles, credentials, policies, functions or grants are created by this document.**

## 1. Security decision

Developer data must not be accessed through the browser Supabase client or a broad service_role client.

Use a dedicated server-only Developer database principal with:
- no superuser, no create-role/database, no replication, no BYPASSRLS;
- privileges only on the required Developer tables and narrowly scoped helper functions;
- RLS enabled on every tenant/org/project-owned table;
- server-derived canonical actor identity;
- transaction-local actor context set only by trusted repository code;
- RLS policies that re-check organization membership, project membership where required, organization status, membership status and exact permission key.

This is a shared backend database credential, not per-human database identity. It protects against missing filters and accidental cross-scope queries, but it does not make a compromised application server harmless. The trusted server boundary and fixed repository methods remain mandatory.

## 2. Why current roles are not sufficient

The existing Migration 006 proposal creates zoon_identity_reader NOLOGIN, a SELECT-only group role over six identity tables. It does not:
- create a LOGIN database principal or configure ZOON_IDENTITY_DATABASE_URL;
- provide Developer write/read access;
- prove organization or project membership;
- provide a per-user RLS identity;
- replace the need for a trusted request-bound actor resolver.

The existing identity repository uses fixed SQL and a verified Auth subject, which is a good pattern to preserve. However, its DB credential remains unconfigured/unverified, and no Developer repository/credential exists.

Do not expand zoon_identity_reader into a general application role. Keep Identity read and Developer data access separate.

## 3. Proposed database roles and credentials

### 3.1 Group roles (NOLOGIN)

- zoon_identity_reader: existing proposed read-only identity resolver role. Keep its current narrow column allowlist.
- zoon_developer_runtime: new NOLOGIN group role for Developer artifact/release repositories only.
- Neither role has BYPASSRLS or schema ownership.

### 3.2 LOGIN principals

Prefer two separate server-side LOGIN credentials:
- ZOON_IDENTITY_DATABASE_URL → dedicated LOGIN principal granted only zoon_identity_reader.
- ZOON_DEVELOPER_DATABASE_URL → dedicated LOGIN principal granted only zoon_developer_runtime.

This isolates a Developer repository compromise from the identity resolver's direct table access and vice versa. A future consolidated credential may be considered only if operational constraints justify it and the role/session model is reviewed; it is not the default.

Credentials:
- stored only in deployment secret settings;
- never in NEXT_PUBLIC variables, browser bundles, repository, logs or API responses;
- TLS required and certificate verification preferred where supported;
- separate credentials per environment;
- rotation/revocation procedure documented before production.

No database password or login role is provisioned by this design.

## 4. Trusted request context

The application performs authentication and scope resolution before opening a Developer repository transaction.

1. Verify the Supabase Auth session/token against the independent ZOON Auth project.
2. Resolve the Auth subject to the canonical identity.users.id.
3. Resolve active organization membership and selected organization from server-trusted session/context; never accept owner_organization_id from request body as authority.
4. Resolve optional project membership when an operation is project-scoped.
5. Check the exact Developer permission for the requested operation.
6. Begin a database transaction on the Developer pool.
7. Set transaction-local context using parameterized set_config(name, value, true) for:
   - zoon.actor_user_id
   - zoon.active_organization_id
   - optional zoon.active_project_id
8. Execute only fixed repository SQL inside that transaction.
9. Commit/rollback; transaction-local settings disappear automatically.

The context values are derived by server-side identity/membership resolvers. They must not be copied from untrusted request fields. RLS helper predicates must require owner_organization_id to equal the transaction's active organization context. For PROJECT visibility, origin_project_id must equal the active project context. Organization-visible artifacts remain accessible to authorized organization members even when an active project is selected. If the active organization is ambiguous or membership changes during resolution, fail closed and require context refresh.

### Important limitation

A custom PostgreSQL setting is not cryptographically authenticated. A principal that can issue arbitrary SQL can set it. Therefore:
- the Developer LOGIN credential is server-only;
- the application must not expose a raw SQL endpoint or generic query executor;
- SQL must be fixed and parameterized;
- no client receives the database credential;
- RLS is defense-in-depth, not a replacement for application authentication;
- a stronger signed-context token can be considered if threat modelling later requires protection against a broader SQL injection scenario.

## 5. Permission model

Developer Artifact ownership is always the Developer Organization. Visibility is separate:

| visibility_scope | Required scope | Access rule |
|---|---|---|
| ORGANIZATION | Organization | Active membership in owner organization + exact organization-scoped permission |
| PROJECT | Project | Active membership in owner organization AND active membership in origin project + exact project-scoped permission |

Artifact v1 fields:
- owner_organization_id
- origin_project_id (optional for ORGANIZATION; required for PROJECT)
- visibility_scope: ORGANIZATION / PROJECT
- artifact_kind

Rules:
- Customer and Platform organizations cannot own Developer Artifacts.
- An artifact cannot reference a project belonging to another organization.
- Project visibility cannot be selected without an origin project.
- Project visibility is immutable in v1. Broadening a project-private artifact to organization scope is an audited privileged operation or a new Artifact, not an ordinary metadata edit.
- Organization-wide visibility does not imply that every member can publish or modify releases; exact permission keys still apply.
- A project member cannot create or publish an artifact for an unrelated organization.
- Cross-project reuse is not implicit. If a private project artifact must be shared with another project, add an explicit project-artifact binding and approval model in a later migration.

Proposed exact permission keys in identity.permission_catalog:
- developer.artifacts.read
- developer.artifacts.create
- developer.artifacts.update
- developer.artifacts.archive
- developer.releases.read
- developer.releases.create (or publish, depending on publisher transaction design)

Each key is registered with scope ORGANIZATION or PROJECT as appropriate. Do not overload platform permissions or infer authority from role names.

## 6. RLS policy helper design

RLS policies should not query identity tables through broad direct grants to the Developer runtime role. Instead, use a small set of reviewed SECURITY DEFINER helper functions in the non-exposed internal schema, with:
- fixed search_path (prefer pg_catalog and fully qualified table names);
- no dynamic SQL;
- no caller-supplied permission expression;
- strict EXECUTE grants only to zoon_developer_runtime;
- fixed permission keys passed by the policy, not arbitrary user input;
- no function in public schema;
- tests proving suspended/revoked membership and organization status deny access.

Conceptual helper:

internal.can_access_developer_artifact(actor_user_id, owner_org_id, origin_project_id, visibility_scope, permission_key) → boolean

It checks:
1. transaction-local actor_user_id and active_organization_id are present and valid;
2. the row owner organization equals active_organization_id;
3. actor exists and is ACTIVE;
2. owner organization exists, is ACTIVE, and is FREELANCER or DEVELOPER_COMPANY;
3. active organization membership exists for actor and owner;
4. an active organization role assignment grants the exact permission at the required scope;
5. for PROJECT visibility, active_project_id is present and equals origin_project_id; the origin project is ACTIVE, belongs to the same organization, actor has ACTIVE project membership, and the exact PROJECT-scoped permission is granted.

The function is a narrow policy predicate, not a general authorization API. It must be reviewed for SECURITY DEFINER safety and cannot be added to an exposed schema.

### Policy matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| developer.artifacts | read permission at visibility scope | create permission; owner/creator must match trusted context | update permission; identity fields immutable | denied; archive via lifecycle transition |
| developer.artifact_releases | release read permission inherited from parent artifact scope | release create permission + trusted creator + parent artifact publish authority | denied | denied |
| future typed release specs | parent release read permission | inserted in same publisher transaction as release | denied after release admission | denied |
| future release dependencies/bindings | parent release read permission | inserted in same release transaction | denied after release admission | denied |

RLS predicates must be paired with SQL privileges. A policy does not grant table privileges, and a table grant does not bypass RLS for a role without BYPASSRLS.

## 7. Database grants proposal

For zoon_developer_runtime:
- USAGE on schema developer and internal.
- SELECT, INSERT and limited UPDATE on developer.artifacts.
- SELECT and INSERT on developer.artifact_releases.
- no DELETE on either table.
- no UPDATE/DELETE on release rows.
- EXECUTE only on the specific internal RLS helper functions.
- no direct SELECT on identity.* tables.
- no access to platform, customer, connect, billing, memory, execution or other domain schemas unless a later explicit repository requires it.
- no BYPASSRLS.

Prefer column-level UPDATE grants on mutable artifact fields (display_name, description, lifecycle_state, updated_at) and no UPDATE on owner, owner type, origin project, visibility scope, artifact kind, slug, creator or creation time. Add triggers as a second integrity barrier.

For zoon_identity_reader:
- preserve the six-table, column-level SELECT allowlist in the prepared Migration 006;
- no Developer schema privileges.

## 8. Concurrency and membership revocation

- Membership and permission checks occur inside the same DB transaction as the protected mutation where possible.
- RLS helper reads current membership/role state; revoked/suspended membership denies subsequent statements.
- For high-risk publishing, service performs an explicit final authorization re-check immediately before signing/commit.
- Use row locks for operations that mutate shared lifecycle state or consume one-time approval records.
- Do not cache effective Developer permissions beyond a short, explicit policy cache window; revocation invalidation must be defined before production.
- Never infer access from an old browser session or a previously selected project after membership changes.

## 9. Required negative tests

1. User from Org A cannot SELECT/INSERT/UPDATE Org B artifacts by changing body IDs.
2. Active Org A member cannot access Org B project-private artifact.
3. Project A member cannot access Project B private artifact within same org without B membership.
4. Organization-scoped artifact is readable by an authorized org member even if no origin project is selected.
5. User with read permission cannot create artifacts or releases.
6. User with artifact create permission but no release create permission cannot publish.
7. Suspended organization, suspended membership, revoked membership or archived project denies access.
8. Customer/Platform organization cannot own Developer artifact.
9. Missing transaction-local actor context returns no rows / rejects writes.
10. Malformed actor/org/project context fails closed.
11. Connection pool reuse does not leak actor/org/project context between transactions.
12. Direct browser anon/authenticated and service_role have no Developer table access under the proposed grants.
13. SQL injection/raw-query route is absent from the Developer repository boundary.
14. Release UPDATE/DELETE rejected by both grants and immutability trigger.
15. Cross-organization composite FK rejects mismatched origin project.

## 10. Open decisions before runtime migration

- Permission keys and role templates are now defined in docs/ZOON_DEVELOPER_ORGANIZATION_ROLES_AND_PERMISSION_MATRIX_V1.md. Seed them in a separate migration after review.
- Freelancer uses explicit ACTIVE organization membership and FREELANCER_OWNER role assignment; no implicit authorization shortcut.
- V1 project permissions are attached to organization roles and become effective only when active project membership also exists; add project_role_assignments only if later requirements demand project-specific role variants.
- Implement the canonical organization/project context resolver and transaction wrapper.
- Provision dedicated database login credentials out-of-band only after migration review.
- Verify pool/connection transaction handling and SET LOCAL/set_config cleanup under the actual hosting runtime.

## 11. Status

- Shared service_role is not accepted as Developer authorization: DECIDED.
- Separate Identity Reader and Developer Runtime group roles: DESIGN DECIDED.
- Two separate server-only DB credentials preferred: DESIGN DECIDED.
- Transaction-local verified actor context and RLS defense-in-depth: DESIGN DECIDED.
- Organization vs Project visibility model: DESIGN DECIDED.
- Exact Developer permission keys and Freelancer/Enterprise role templates: DESIGN DECIDED in the permission matrix.
- Helper functions, group roles, policies, permission seed, LOGIN principals and secrets: NOT IMPLEMENTED.
- No live database changes performed.
