# Zoon Track A3 — Canonical Organization & Project Membership Audit

- Date: 2026-12-04
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Status: Read-only audit and proposed contract — no database migration authorized
- Scope: Zoon identity, organization membership, project membership, role resolution
- Safety boundary: No Supabase project/database changes, no secrets or environment changes, no production changes

## 1. Executive finding

The repository contains project-ownership rules and tenant contracts, but the inspected source does **not** establish a canonical, database-backed Zoon organization-membership and project-membership model that can safely replace the current transitional logic.

A3 therefore ends this pass with a proposed canonical contract and explicit implementation gates. It does not create tables or claim that membership is implemented.

## 2. Existing evidence

### 2.1 Trusted actor context

`src/domains/developer-platform/trusted-actor-context.ts` currently:

- authenticates through `getCurrentUserId(request)`;
- resolves administrator status through `getCurrentAdminId(request)`;
- accepts organization context from an option or `x-organization-id`;
- substitutes `DEFAULT_ORG` when organization context is absent;
- checks `dev_projects` using `project_id` and `developer_id`;
- treats a failed optional membership query as if no membership row were found;
- uses test-only headers for test harness authorization.

Security consequence: the project-membership check does not independently establish that the supplied organization belongs to the selected project. The organization ID is not currently proven to be derived from a canonical membership record.

### 2.2 Project ownership governance

`src/domains/developer-platform/project-ownership-governance.ts` defines useful pure contracts:

- `ProjectOwnershipScope` carries user, organization, and project IDs;
- component ownership is project-scoped;
- cross-project mutation checks exist;
- legacy records can be classified as unassigned.

These functions validate the shape and consistency of a supplied scope. They do not load or prove that the scope belongs to the authenticated user.

### 2.3 Tenant contracts and SQL

`src/core/phase2/tenant-contracts.ts` defines Tenant, Company, Domain, and TenantContext interfaces. These are application contracts, not proof of canonical organization/project membership tables.

`src/core/phase2/supabase-bd-schema.sql` creates Business Domain tables using `company_id` and tenant policies. Some policies authorize through `user_metadata.tenant_id`; user-editable metadata must not be used as the source of authorization.

The reviewed SQL and migration inventory did not establish authoritative `zoon_organizations`, `zoon_organization_memberships`, or `zoon_project_memberships` tables.

### 2.4 Historical acceptance artifacts

The UX-02A.1R report describes organization roles and project ownership, but the associated project ownership tests exercise pure in-memory objects. They do not demonstrate database-backed membership resolution.

## 3. A3 security decisions

1. No `DEFAULT_ORG` fallback is permitted in the canonical model.
2. `x-organization-id`, `x-project-id`, query parameters, and request-body IDs are selectors only; they are not proof of membership.
3. A verified Supabase Auth user ID is the only identity input accepted from authentication.
4. Organization and project access must be derived from active server-side membership records.
5. Organization role and project role are separate concepts; a role must be resolved for the requested resource and operation.
6. Membership lookup errors, missing tables, ambiguous rows, suspended memberships, and mismatched organization/project links must fail closed. They must not be converted to a successful empty or default scope.
7. Test-only identity and membership headers remain isolated to explicit test harness execution and must never be enabled in production.
8. Existing `dev_projects` records must not be silently reinterpreted or migrated without an explicit mapping and review.
9. Business Domain tenant/customer authorization remains separate from Developer organization/project membership.

## 4. Proposed canonical data model (design only)

### `zoon_organizations`

- `id` UUID primary key
- `name`
- `slug` unique
- `status` (ACTIVE, SUSPENDED, ARCHIVED)
- `created_by` references the verified Zoon Auth user identifier
- timestamps

### `zoon_organization_memberships`

- `id` UUID primary key
- `organization_id` references `zoon_organizations.id`
- `user_id` references the Zoon Auth identity
- `role` (OWNER, ADMIN, DEVELOPER, VIEWER)
- `status` (INVITED, ACTIVE, SUSPENDED, REVOKED)
- timestamps and audit actor
- unique active membership per organization/user (enforced by a suitable database constraint/index)

### `zoon_projects`

- `id` UUID primary key
- `organization_id` references `zoon_organizations.id`
- `name`, `slug`, `status`
- `created_by`
- timestamps

### `zoon_project_memberships`

- `id` UUID primary key
- `project_id` references `zoon_projects.id`
- `user_id` references the Zoon Auth identity
- `role` (OWNER, ADMIN, DEVELOPER, VIEWER)
- `status` (INVITED, ACTIVE, SUSPENDED, REVOKED)
- timestamps and audit actor
- unique active membership per project/user

The project row is the authoritative organization link. A project membership must not be accepted unless its project belongs to an organization in which the user has an active organization membership. Any organization-level inheritance for OWNER/ADMIN must be an explicit policy, not an implicit fallback.

## 5. Canonical resolution algorithm

1. Verify the access token against the dedicated Zoon Supabase Auth project.
2. Obtain `user_id` exclusively from the verified Auth response.
3. Read an active organization membership for the requested organization selector.
4. Read the requested project and obtain its organization ID from the database.
5. Verify that the active organization membership matches the project's organization.
6. Resolve active project membership or an explicitly approved organization-level role inheritance.
7. Evaluate the requested action against the resolved role and policy.
8. Return a trusted scope containing IDs and roles from database records only, with provenance identifying the exact membership records.
9. If any lookup fails or is ambiguous, deny access and emit a safe audit event.

## 6. Role policy baseline for review

| Role | Organization administration | Project read | Project mutation | Membership management |
|---|---|---|---|---|
| OWNER | Full organization governance | Allowed | Allowed subject to policy | Allowed |
| ADMIN | Delegated governance | Allowed | Allowed subject to policy | Allowed except owner transfer |
| DEVELOPER | No organization governance | Assigned projects | Assigned projects | Denied |
| VIEWER | Denied | Assigned projects | Denied | Denied |

This is a proposed baseline and must be reconciled with the existing product permission matrix before implementation.

## 7. Required acceptance tests

- Unauthenticated request cannot resolve a scope.
- Forged user, organization, project, or role headers do not grant access.
- User from Organization A cannot read or mutate Organization B projects.
- Organization membership without project membership does not grant project access unless the explicit OWNER/ADMIN inheritance policy applies.
- Project membership whose project belongs to another organization is rejected.
- INVITED, SUSPENDED, and REVOKED memberships are denied.
- Missing membership tables and database errors fail closed with a controlled 5xx/deny response.
- Duplicate or conflicting membership rows fail closed.
- No `DEFAULT_ORG`, wildcard scope, or user_metadata authorization fallback exists.
- Existing legacy project rows remain unassigned until explicitly mapped.
- Test-only headers cannot authorize in production mode.

## 8. Implementation gates

A3 implementation is blocked until these items are agreed:

1. Confirm the role inheritance policy for organization OWNER and ADMIN.
2. Confirm whether project creation automatically creates an OWNER project membership.
3. Confirm invitation and acceptance lifecycle.
4. Confirm whether a user may belong to multiple organizations and projects (proposed: yes).
5. Approve the canonical table names and constraints.
6. Approve an explicit mapping strategy for legacy `dev_projects` records.
7. Approve RLS policies and server-only service-role access boundaries.

After approval, the next code step is to implement migrations and repository contracts on this branch only, followed by resolver integration and acceptance tests. No migration should be applied to any live Supabase project until the separate Zoon Supabase project exists and is explicitly authorized.

## 9. Current worktree impact

This audit is documentation-only for A3. Related security correction in this branch separates the legacy shared admin client from the dedicated Zoon admin client so that the A1 isolation work does not silently change the shared client behavior:

- Legacy `src/lib/supabase/admin.ts` restored to its pre-A1 behavior.
- New `src/lib/supabase/zoon-admin.ts` contains the server-only Zoon-only service-role factory.
- Zoon authentication, trusted actor context, and Zoon agents/skills API imports use `zoon-admin.ts`.
- Dedicated Zoon admin tests moved to `zoon-admin.test.ts`.

These source changes have not been locally built or tested in this environment.
