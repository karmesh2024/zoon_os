# ZOON Track A15-I1 — Canonical Identity, Membership and Credential Exposure Findings

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inspected source commit:** `3e02d9067069b65941048a3da4c8308b9482a27d`  
**Status:** Read-only audit and remediation specification  
**No credentials or secret values are reproduced in this report.**

## Executive summary

The repository contains a useful Zoon-specific authentication path that verifies a Supabase access token with the Zoon Auth project. However, project and organization scope are still partly request-declared, and the current membership check is tied to a legacy `dev_projects` row rather than a canonical organization/project membership model. A separate SQL schema file contains plaintext database connection credentials embedded in seed SQL. Treat those credentials as exposed until rotated and verified.

## Findings

### ID-01 — Zoon user identity verification is a sound baseline
**Severity:** Positive control  
**Evidence:** `src/lib/auth/get-current-user.ts`  
The code accepts a Bearer token or the cookie namespace derived from the configured Zoon project, then calls Zoon Supabase `auth.getUser(token)`. It deliberately ignores generic Remony cookie names and generic Supabase environment configuration. It does not trust `x-user-id` as an authenticated identity. Preserve this boundary and build authorization on top of it.

### ID-02 — Organization and project scope remain request-declared
**Severity:** High  
**Evidence:** `src/domains/developer-platform/trusted-actor-context.ts`  
The resolver obtains project ID from an explicit option, `x-project-id`, or query parameter, and organization ID from an option/header. Missing organization defaults to `DEFAULT_ORG`. These values are selectors supplied by the request, not proof of membership. Every selected scope must be resolved against canonical membership rows for the verified user.

### ID-03 — Membership proof relies on a legacy project table and incomplete failure handling
**Severity:** Critical  
**Evidence:** `src/domains/developer-platform/trusted-actor-context.ts`  
The developer membership check queries `dev_projects` by `project_id` and `developer_id`. It does not establish canonical organization membership or a separate project-membership record, and the query error is swallowed as an optional-table failure. Although mutation fails closed if no row is found, the authorization model is incomplete and its provenance label overstates what the legacy row proves. Replace it with canonical organization and project membership records, explicit active status, role assignment, and auditable scope resolution. Query errors must be distinguishable from a legitimate no-membership result and must fail closed.

### ID-04 — Admin status is derived from an active admin row, but is broader than scoped operator authorization
**Severity:** High  
**Evidence:** `src/lib/auth/get-current-user.ts`; `src/domains/developer-platform/trusted-actor-context.ts`  
An active `admins` row promotes the actor to `ADMIN`; the resolver then grants an admin-supervised scope with the requested project or `SYSTEM_GLOBAL`. This is not equivalent to a granular Mother Core operator permission grant. Platform operators need separate operator assignments, permission grants, resource scopes, elevation, approval and audit controls. Do not map a generic admin record to unrestricted platform authority.

### ID-05 — Legacy database connection schema grants all authenticated users unrestricted row access
**Severity:** Critical  
**Evidence:** `supabase-database-connections-schema.sql`  
The RLS policy `authenticated_access_db_connections` applies `FOR ALL` to role `authenticated` with `USING (true)` and `WITH CHECK (true)`. This is not tenant isolation. Any authenticated database user reaching this table through the policy can read or mutate every connection row, subject to table grants. The schema also stores `custom_dsn` directly in the connection table. Replace this policy with deny-by-default organization/project-scoped policies and store only opaque secret references in application tables.

### ID-06 — Plaintext database credentials are embedded in tracked SQL seed data
**Severity:** Critical — credential exposure  
**Evidence:** `supabase-database-connections-schema.sql`  
The SQL seed statement contains literal PostgreSQL connection strings with usernames and passwords for external database services. The values are intentionally omitted from this report. Because this file is tracked in Git, assume the embedded credentials have been exposed to anyone with repository/history access. Removing the strings from the latest file does not remove historical copies from Git history, clones, caches, or backups.

**Required incident response:**
1. Identify each affected database account and determine whether the credentials are still active.
2. Rotate/revoke the affected passwords or database credentials at their respective providers. Do not reuse the old values.
3. Update the legitimate server-side secret store/environment configuration through the approved secure process; never paste secret values into chat or commit them.
4. Review provider connection/audit logs for unexpected access during the exposure window, where available.
5. Remove plaintext values from tracked source and seed fixtures, replacing them with explicit secret references or deployment-time provisioning.
6. Decide whether Git history rewriting is appropriate only after coordinating all collaborators and clones. History rewriting does not replace credential rotation.
7. Add secret scanning to CI and a repository-wide historical secret scan. Do not print discovered secret values in logs or reports.

No credential was tested, accessed, rotated, revoked, or changed during this audit.

### ID-07 — Existing business-domain RLS trusts user-editable metadata as an authorization source
**Severity:** Critical  
**Evidence:** `src/core/phase2/supabase-bd-schema.sql`  
Policies compare tenant/company identifiers against both `app_metadata` and `user_metadata`. User metadata is user-editable and must not grant tenant authorization. Authorization must use server-controlled claims or, preferably, canonical membership rows checked by narrowly scoped RLS helper functions. Do not copy these policies into the new Zoon database.

## B0 canonical identity baseline

The new independent Zoon database should be designed around these records and boundaries:

- Supabase Auth `auth.users` remains the authentication identity source; avoid creating a second password/authentication system.
- `zoon_user_profiles`: application profile keyed to `auth.users.id`; profile attributes are not authorization grants.
- `zoon_organizations`.
- `zoon_organization_memberships`: user, organization, membership status, joined/ended timestamps.
- `zoon_projects`.
- `zoon_project_memberships`: user, project, organization, membership status and role binding.
- `zoon_roles`, `zoon_permissions`, `zoon_role_permissions`, `zoon_membership_role_assignments`: scoped authorization catalogue and assignments.
- Mother Core operator identity and grants remain separate from customer/developer organization membership, with explicit resource scopes and temporary elevation.
- `zoon_audit_events`: append-only evidence with actor, action, resource, scope, decision, correlation/idempotency identifiers and timestamp.
- RLS must deny by default. Helpers derive the actor from `auth.uid()` and verify active membership against protected tables. Never authorize from `user_metadata`, request role fields, `x-organization-id`, or `x-project-id` alone.
- Service-role access is server-only and limited to narrowly defined repository/service functions. No browser component receives privileged credentials.
- Bootstrap the first Mother Core operator through a one-time controlled ceremony, not public registration or first-login self-promotion.

## B0 exit criteria

B0 may be declared closed only after:
1. Canonical organization and project membership model is approved.
2. Operator authorization is separated from tenant membership.
3. RLS policy design is reviewed for every tenant-owned table and tested with real authenticated JWT contexts.
4. Credential incident response is acknowledged and the exposed credentials have been rotated or confirmed revoked by the owner.
5. All generic Supabase client imports and service-role call sites are inventoried and assigned a migration/remediation owner.
6. Legacy admin/database/connector routes are explicitly marked blocked from the new database until protected.
7. The independent project region, budget tier and project naming are selected for the B1 creation approval.

## Limitations

This is source inspection only. No SQL was executed; no live RLS policy was queried; no credential was tested; no provider logs were reviewed; no secrets, environment variables, database projects, production resources, source code or tests were changed/run. Remote project state and infrastructure controls remain unverified.
