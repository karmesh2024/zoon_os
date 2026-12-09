# B3-01L — Platform Operator Registry Database Read-Path Design

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** Design decision proposed; SQL not generated or applied  
**Parent:** `docs/B3-01J_PLATFORM_OPERATOR_REGISTRY_READ_PATH_BLOCKER_2026-12-09.md`

## 1. Decision

Keep the existing `zoon_identity_reader` role and its subject-bound policies unchanged.

Create a second, independently constrained read capability for the platform operator registry. It must have:
- its own NOLOGIN group role and a separate runtime LOGIN credential/pool;
- no `BYPASSRLS`, no write grants, no service-role use;
- a fixed server-side query and minimal column allowlist;
- a database-side authorization predicate that independently verifies the transaction's verified Zoon Auth subject has the exact active PLATFORM permission `platform.users.read`;
- RLS policies that expose only platform-operator identity/assignment rows, not a general identity directory;
- no access to organization, project, tenant, customer, business, connector, or Remony records.

The application must still call `requirePlatformPermission(request, "platform.users.read")` before the repository. The database predicate is a second, independent enforcement layer, not a replacement for the API guard.

## 2. Existing constraints that must remain intact

Migration 006 deliberately grants `zoon_identity_reader` only the columns needed to resolve the current Auth subject and applies subject-bound RLS. It does not grant profile names or the columns needed to enumerate other users and their assignments.

The repository sets `request.jwt.claim.sub` transaction-locally only after `getCurrentUserId` verifies the access token with Zoon Auth. The identity resolver's fixed query then resolves only that subject.

**Do not:**
- broaden `zoon_identity_reader` into an identity-directory role;
- add `user_profiles` or email access to the current-subject reader;
- use `service_role`, `postgres`, or a BYPASSRLS application connection;
- remove the transaction-local verified-subject binding;
- allow caller-supplied user IDs, organization IDs, project IDs, or role names to define the query scope.

## 3. Why a separate database capability is required

A route-level permission check alone is not sufficient for this registry. If an application defect accidentally calls a broad SQL query, the database must still reject enumeration by a subject without `platform.users.read`.

The current RLS policies on role assignments intentionally expose only the current subject's own authority rows. Reusing that role cannot list other operators. Broadening those same policies would weaken the identity resolver for every call site.

A separate role and pool keep the two purposes distinct:

| Capability | Existing identity resolver | Operator registry |
|---|---|---|
| Runtime credential | Existing identity reader login | New, separate registry reader login |
| Database group role | `zoon_identity_reader` | `zoon_platform_operator_reader` |
| Row scope | Current verified Auth subject | Platform operator rows, only when caller has exact permission |
| Query purpose | Resolve current principal | Read-only operator registry |
| Writes | None | None |
| Customer/org/project/tenant data | None | None |

Do not give one runtime login inherited access to both roles. Separate credentials and pools make accidental scope expansion easier to detect and prevent.

## 4. Database authorization predicate

### 4.1 Required semantics

The database must independently evaluate the current transaction subject and require all of the following:

1. `auth.uid()` resolves to a non-null verified Zoon Auth subject supplied by the trusted server in the same transaction as the registry query.
2. That subject maps through `identity.auth_identities` to exactly one canonical `identity.users` row.
3. The caller's canonical user is `ACTIVE`.
4. The caller has a non-revoked, non-expired `identity.platform_role_assignments` row.
5. That role grants `platform.users.read` with scope exactly `PLATFORM`.
6. No organization/project/tenant permission, role label, or legacy admin row can satisfy this predicate.

The predicate should be fixed to `platform.users.read`; it should not accept an arbitrary permission key parameter from the caller.

### 4.2 RLS recursion and narrowly scoped helper

A direct invoker predicate that reads `platform_role_assignments` to authorize a broader SELECT policy on that same table can recurse through RLS. The current subject-bound reader policies are not a safe shortcut for a platform-wide listing.

**Preferred design for review:** a zero-argument boolean helper in the private `identity` schema, used only by the new registry role's RLS policies. If a SECURITY DEFINER helper is required to evaluate the caller's own authority without recursive RLS evaluation, it must be treated as a privileged security boundary, not a convenience function.

Required controls for that helper:

- fixed function body; no dynamic SQL and no caller-controlled identifiers;
- exact hardcoded permission key and PLATFORM scope;
- explicit `auth.uid()` null handling and canonical ACTIVE-user check;
- non-exposed `identity` schema;
- pinned `search_path` (for example, `pg_catalog, identity, auth`);
- dedicated NOLOGIN function-owner role with only the exact SELECT column privileges required to evaluate the permission predicate and BYPASSRLS only if the tested policy design proves it is unavoidable;
- no membership in that owner role for application, browser, worker, connector, desktop, or customer principals;
- revoke function EXECUTE from `PUBLIC`, `anon`, and `authenticated`; grant only to `zoon_platform_operator_reader`;
- no data-returning function: it returns only boolean authorization state;
- owner, grants, RLS interactions, function definition, and role memberships reviewed in the migration and acceptance tests.

Do not implement the helper until a disposable/local PostgreSQL test proves its exact behavior and the owner/grant model has been reviewed. If a safe invoker-only predicate can be demonstrated without recursive policies, prefer it and omit SECURITY DEFINER entirely.

## 5. Minimal registry projection

Initial API response should contain only:

- canonical Zoon user ID;
- canonical user lifecycle status;
- active, non-revoked, non-expired platform role keys;
- role assignment expiry, only if the operator UI needs it to distinguish temporary authority.

Do not return by default:

- Auth provider subject or Auth user ID;
- provider email, phone, email verification state, or login history;
- assignment issuer, reason, internal notes, or historical assignment IDs;
- organization, project, tenant, customer, or business memberships;
- service principal, worker, connector, or desktop device records;
- passwords, tokens, secrets, DSNs, or private profile fields.

The existing `identity.user_profiles.display_name` column is not part of the current reader grant. The first slice should use the canonical user ID unless a separately reviewed profile projection is approved. Do not expand the allowlist just to make the first screen look complete.

Suspended canonical users should remain visible if they have a platform assignment, with status shown accurately. A suspended user must not pass the caller authorization predicate. Expired/revoked assignments must not be presented as active roles.

## 6. Proposed SQL object boundary (design only)

The eventual migration is expected to introduce:
- `zoon_platform_operator_reader`: NOLOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS;
- a separate deployment-provisioned LOGIN principal with membership in that role only, no admin option, no BYPASSRLS;
- a dedicated server-side pool using a Zoon-specific secret name, separate from `ZOON_IDENTITY_DATABASE_URL`;
- exact SELECT column grants for canonical user status, active platform role assignments, role keys, and required permission metadata;
- RLS policies that call the reviewed boolean authorization predicate and expose only the minimum operator registry rows;
- no INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER grants;
- a safe runtime diagnostic for the registry pool showing role name, LOGIN/BYPASSRLS flags, group membership/admin option and coarse column access only.

This document is not the migration and must not be applied as SQL.

## 7. Repository/API contract

The first route remains:

`GET /api/platform/operators`

Required behavior:
- call `requirePlatformPermission(request, "platform.users.read")` first;
- do not query the registry if the application permission check fails;
- derive the transaction subject only from the verified principal returned by the canonical Auth path;
- use a dedicated server-only registry repository and pool;
- use fixed SQL, parameterization, deterministic ordering, bounded pagination and a small maximum page size;
- return a minimal projection with no email or Auth identifiers;
- distinguish 401, 403, and 503 without leaking database internals;
- use `Cache-Control: no-store` for operator identity responses;
- do not accept a user ID, role key, or scope selector from the browser.

The UI should connect only the Platform Operators panel. Developer organizations and customer organizations/tenants remain separate panels and APIs.

## 8. Required acceptance tests

### Authorization
- unauthenticated subject: denied;
- missing canonical identity: denied;
- inactive caller identity: denied;
- caller with only organization/project/tenant permission: denied;
- caller with `platform.users.read` only: allowed to read the minimal operator projection;
- expired or revoked caller platform assignment: denied;
- same permission key in a non-PLATFORM scope: denied;
- forged subject in request body/header: ignored;
- absent/invalid transaction subject: no rows.

### Data boundary
- no platform assignment on target user: not listed as an active operator;
- suspended target user with a platform assignment: visible with SUSPENDED status, not treated as an active caller;
- expired/revoked target assignment: not shown as active;
- no provider email, Auth subject, phone, profile-private fields, customer, tenant, project or organization records in the response;
- direct reads outside the fixed projection fail;
- all write attempts fail at the database privilege boundary.

### Runtime principal
- registry runtime login is not `postgres` or `service_role`;
- LOGIN is true for the runtime principal;
- BYPASSRLS is false;
- membership in `zoon_platform_operator_reader` is true;
- membership admin option is false;
- no membership in `zoon_identity_policy_owner` or another privileged role;
- the existing `zoon_identity_reader` grants and RLS behavior remain unchanged.

### RLS and helper review
- two different Auth subjects are tested against the live database boundary;
- caller without permission cannot enumerate rows even if the application guard is bypassed in a test harness;
- function owner and effective privileges are verified;
- function is not executable by PUBLIC/anon/authenticated;
- RLS policy evaluation does not recurse or silently return an overbroad result;
- query plan and bounded pagination are verified.

## 9. Work status and next gate

- Source review completed for migrations 001, 003, 004, 006 and the migration 007 membership cleanup.
- Existing identity reader remains subject-bound; no schema changes are proposed to it.
- The operator registry's database-side authorization design is now specified at contract level.
- No SQL was generated, executed, or applied.
- No database role, grant, policy, function, table, or view was created or changed.
- No local tests, typecheck, lint, build, or live RLS acceptance were run.
- No Remony or Neon access occurred.

**Next gate:** test the proposed RLS/helper design in a disposable PostgreSQL environment using two distinct Auth subjects and inspect effective privileges before preparing a migration. In parallel, finish the Mother Core server entry/session lifecycle work from B3-01K. Only then implement the read-only API and connect the UI.
