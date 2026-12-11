# ZOON B1 — Organization Creation Database Design V1

**Status:** Design baseline for disposable PostgreSQL 17 implementation; NOT an executable migration and NOT authorization for remote changes.  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Reviewed source:** identity foundation migrations 001–006, organization creation contract, role permission matrix, and read-only independent-Zoon schema inspection.

## 1. Decision

Implement organization creation as one transaction in the existing Zoon PostgreSQL database. Reuse the existing `identity` tables and constraints. Do not introduce a microservice, a second organization database, or a generic SQL executor.

The route remains fail-closed until the disposable-database implementation and the independent production privilege review are complete. This document does not authorize a Supabase remote migration, role, grant, policy, data write, or deployment.

## 2. Existing schema to reuse

The source migration and read-only inspection establish these relevant columns:

- `identity.organizations(id, slug, name, organization_type, status, created_by, created_at, updated_at)`
- `identity.organization_roles(id, organization_id, role_key, name, description, is_system, created_at)`
- `identity.organization_memberships(id, organization_id, user_id, status, joined_at, ended_at, created_at)`
- `identity.organization_ownerships(id, organization_id, user_id, is_primary, started_at, ended_at, created_at)`
- `identity.membership_role_assignments(id, membership_id, organization_id, role_id, assigned_by, assigned_at, revoked_at)`
- `identity.role_permissions(organization_id, role_id, permission_id, permission_scope, created_at)`
- `identity.permission_catalog(id, permission_key, scope, description, created_at)`
- `identity.users(id, status, created_at, updated_at)`
- `identity.auth_identities(user_id, auth_user_id, provider metadata...)`
- `identity.platform_role_assignments`, `identity.platform_role_permissions`, `identity.platform_roles`

Existing constraints to retain:
- Global unique organization slug.
- Organization type check includes FREELANCER, DEVELOPER_COMPANY, CUSTOMER, PLATFORM; this endpoint accepts only the first two.
- Current membership partial unique index and terminal statuses LEFT/REVOKED.
- At most one active primary ownership per organization.
- Organization-scoped role uniqueness and composite (id, organization_id) key.
- Composite membership/role foreign keys prevent cross-organization role assignment.
- Active membership-role partial unique index.

Do not invent `expires_at` on `membership_role_assignments`; the inspected table uses `revoked_at`.

## 3. New persistence objects proposed

### 3.1 Idempotency receipts

Proposed table: `internal.idempotency_receipts`.

Required logical columns:
- `id uuid primary key`
- `actor_user_id uuid not null references identity.users(id)`
- `operation_key text not null` (fixed value for this endpoint, e.g. `platform.organizations.create`)
- `idempotency_key text not null`
- `request_hash bytea not null` (32-byte SHA-256)
- `result_organization_id uuid not null references identity.organizations(id)`
- `created_at timestamptz not null default now()`

Unique key: `(actor_user_id, operation_key, idempotency_key)`. Validate hash length. The receipt is inserted in the same transaction as all organization rows and the audit event. It must not be writable by browser roles.

Concurrency algorithm: attempt to claim the unique receipt key under the transaction. A concurrent request waits on the unique index. If an existing receipt is found, compare request hash: equal returns the stored organization; different returns a stable conflict. A failed transaction leaves no receipt and no organization.

### 3.2 Append-only audit events

Proposed table: `governance.audit_events`.

Required logical columns:
- `id uuid primary key`
- `occurred_at timestamptz not null default now()`
- `actor_user_id uuid not null references identity.users(id)`
- `action_key text not null`
- `target_type text not null`
- `target_id uuid not null`
- `organization_id uuid null references identity.organizations(id)`
- `request_id text null`
- `idempotency_receipt_id uuid null`
- `metadata jsonb not null default '{}'::jsonb`

For this operation, store the canonical actor, selected owner, organization ID, organization type, slug, and idempotency receipt reference. Do not store secrets, raw credentials, Auth access tokens, or arbitrary request bodies.

Enforce append-only behavior with grants (INSERT only for the writer group; no UPDATE/DELETE/TRUNCATE) and a trigger that rejects row mutation. Audit insertion failure must abort the entire organization transaction.

## 4. Privilege and RLS boundary

Create a purpose-built NOLOGIN group role for organization creation. Provision any LOGIN principal separately/out-of-band; no credential belongs in source control or migrations. The application writer pool must use only a dedicated Zoon writer connection variable. It must not fall back to `service_role`, `postgres`, the identity reader, or the directory reader.

The writer should be an ordinary RLS-constrained database role, not a table owner, superuser, BYPASSRLS role, or generic elevated connection. Grant only the minimum schema usage, sequence usage if required, SELECT columns needed for identity/authority checks, and INSERT/SELECT columns required for this transaction. Do not grant UPDATE/DELETE/TRUNCATE or broad table privileges.

Set `request.jwt.claim.sub` transaction-locally from the verified Zoon Auth subject returned by the server-side auth resolver. Never accept the subject from request JSON, headers, cookies, or client code. Derive the canonical actor by joining `identity.auth_identities.auth_user_id` to `identity.users.id`; require one unambiguous mapping and ACTIVE user.

RLS policies must:
- Bind the writer to the transaction-local verified Auth subject.
- Permit the actor to create organizations only when the actor holds active PLATFORM-scoped `platform.organizations.manage`.
- Permit child inserts only for the organization created in the same authorized transaction.
- Require the selected initial owner to be one ACTIVE canonical user with a suitable verified Zoon Auth identity.
- Prevent the writer from reading or writing unrelated organizations.
- Permit idempotency receipt access only for the canonical actor and fixed operation.
- Permit audit INSERT only for the authorized operation.
- Never make a platform permission available through an organization-scoped role.

No policy should use wildcard permissions or caller-supplied actor/organization identifiers as proof of authority.

## 5. Role templates and exact permission grants

Use the approved matrix in `ZOON_B1_DEVELOPER_ROLE_PERMISSION_MATRIX_V1.md`. Add only these missing catalog keys, all with ORGANIZATION scope:
- `developer.organization.manage`
- `developer.members.manage`
- `developer.artifacts.read`
- `developer.releases.read`

Seed role templates per organization (role IDs are never shared between organizations):
- FREELANCER: `FREELANCER_OWNER`
- DEVELOPER_COMPANY: `DEVELOPER_OWNER`, `DEVELOPER_ADMIN`, `DEVELOPER_ENGINEER`, `DEVELOPER_PUBLISHER`, `DEVELOPER_AUDITOR`

Grant only the exact matrix:
- Freelancer owner and developer owner/admin: all four listed permissions.
- Engineer: artifacts.read only.
- Publisher and auditor: artifacts.read and releases.read only.

No role receives publish, sign, deploy, execute, approve, billing, secrets, data-export, or PLATFORM authority. The platform actor who creates the organization is not automatically a member or owner.

## 6. Transaction algorithm

Within one explicit transaction:

1. Begin and set the verified Auth subject using transaction-local `set_config`.
2. Resolve the canonical active actor and verify active PLATFORM `platform.organizations.manage`.
3. Claim/read the idempotency receipt key. Same hash returns the prior result; different hash returns 409.
4. Resolve the nominated initial owner through canonical Zoon Auth identity and require exactly one ACTIVE user. A UUID supplied in the request is a target selector only, never proof of authority.
5. Create a collision-resistant slug inside the transaction. Preserve explicit slug semantics; append a short random suffix to generated base slugs and retry only on unique-slug conflict, with a strict retry bound.
6. Insert the organization with `created_by` set to the canonical actor.
7. Insert the organization-scoped role templates and exact `role_permissions` rows.
8. Insert the initial owner's ACTIVE membership, primary ownership, and owner-role assignment.
9. Insert the immutable audit event.
10. Insert the idempotency receipt with the semantic request hash and organization reference.
11. Verify the owner invariant and commit. Any error rolls back all business, audit, and idempotency writes.

Use fixed SQL statements and parameterized values. Do not accept table names, SQL fragments, role names, permission arrays, or database authority from the caller.

## 7. Owner invariant

The existing partial unique index enforces at most one active primary owner, not exactly one. A deferred constraint trigger or equivalent commit-time check must enforce, for every ACTIVE organization:
- exactly one active primary ownership;
- the same user has exactly one ACTIVE current membership in that organization;
- that membership has the active owner role assignment matching the organization's owner role key;
- all referenced membership, role, assignment and organization rows belong to the same organization.

The check must work for both organization creation and later ownership/membership/role lifecycle operations. Test deferred behavior at COMMIT, including negative cases that temporarily violate the invariant inside a transaction and restore it before commit.

## 8. API and application integration

Keep `POST /api/platform/organizations` authorization-first. The server route should pass only normalized values and the semantic hash to a server-only repository. The database derives actor identity again from the verified transaction-local Auth subject; it does not trust a route-supplied actor ID.

Return:
- 201 with the safe organization projection for a new creation.
- 200 with the same safe projection for an idempotent replay.
- 400 for invalid input.
- 401/403 for missing identity/permission.
- 409 for slug conflict or idempotency key reuse with a different request hash.
- 503 when the dedicated writer or required database boundary is unavailable.

Never return SQL diagnostics, database role names, connection details, Auth UUIDs, or secrets. UI success must be based only on a committed API response.

## 9. Disposable PostgreSQL 17 acceptance suite

Build the test schema from the reviewed source migrations, not from the current synthetic helper function. Tests must cover:
- positive FREELANCER and DEVELOPER_COMPANY creation;
- all exact role templates and permission rows;
- active actor permission and target owner validation;
- missing/inactive/ambiguous owner and missing actor rejection;
- spoofed actor and unauthorized role/permission rejection;
- audit insertion failure rolls back every row;
- idempotency same-key/same-hash replay;
- same-key/different-hash conflict;
- concurrent same-key requests create one organization;
- generated slug collision retries and explicit slug collision conflict;
- deferred owner invariant at commit;
- no cross-organization reads/writes;
- no UPDATE/DELETE/TRUNCATE for the writer;
- publisher cannot publish and engineer cannot write/execute;
- no PLATFORM permission in organization role grants.

CI must execute this suite on disposable PostgreSQL 17 before any remote proposal.

## 10. Explicit gates

This design is not a migration and has not been applied. Before any remote operation:
1. Implement and pass the disposable PostgreSQL 17 schema + integration suite.
2. Review exact DDL, RLS policies, grants, trigger ownership and rollback behavior.
3. Verify the live independent Zoon schema is still compatible using SELECT-only inspection.
4. Present the exact remote change set and request separate explicit approval.
5. Provision the dedicated LOGIN principal out-of-band only after approval.
6. Keep API fail-closed until the reviewed writer is actually configured.

No Remony schema, data, users, sessions, or business history are in scope.
