# B3-01A — Supabase Administrative Client Boundary Inventory

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** PARTIAL INVENTORY / CALL-SITE CENSUS NOT YET COMPLETE

## Purpose

Prevent Zoon's independent Control Plane from accidentally using legacy or generic Supabase credentials. This is a source-level inventory only. No environment values were read, no secrets were printed, no database writes were performed, and no Remony project was accessed.

## Distinct client entry points found

| Module | Credential source | Security boundary | Current disposition |
|---|---|---|---|
| `src/lib/supabase/zoon-admin.ts` | Explicit Zoon URL + `ZOON_SUPABASE_SERVICE_ROLE_KEY` | `server-only`; rejects generic key fallback | Preferred Zoon privileged adapter |
| `src/lib/supabase/admin.ts` | Zoon vars with generic URL/key fallback | No visible `server-only`; generic fallback | Unsafe transitional duplicate; quarantine/remove after caller migration |
| `src/lib/supabaseAdmin.ts` | Generic URL + generic service-role key | No visible `server-only`; module-level client | Legacy privileged client; must not be used by Zoon Control Plane |
| `src/lib/supabase/base.ts` | Generic URL + anon key; optionally generic service-role key | Universal module; exports service-role client | Legacy compatibility surface; service-role alias must be retired from Zoon paths |
| `src/lib/supabase/legacy-tenant-client.ts` | Generic URL + anon key + verified user JWT | No service-role key; requires verified JWT | Explicitly legacy tenant adapter; keep isolated from Zoon identity/data plane |

## Architectural conclusions

1. A single file fix is insufficient. The repository currently exposes multiple administrative or privileged client construction paths.
2. Zoon's privileged Supabase access must converge on `src/lib/supabase/zoon-admin.ts` (or a later narrower adapter) with explicit Zoon project configuration and server-only import.
3. The legacy application's generic Supabase clients may remain temporarily for legacy modules. Their existence is not permission to use them for Zoon Control Plane or Customer Runtime operations.
4. The generic service-role export in `base.ts` and the separate `supabaseAdmin.ts` are particularly sensitive because they can bypass RLS. They require a call-site census before deprecation.
5. `getLegacyTenantClient` is materially different: it uses the anon key and a verified user's JWT. Do not replace it with a service-role client or repurpose it for Zoon.
6. Do not make broad renames or delete compatibility exports until call sites, route ownership, and tests prove safe migration.

## Call-site census status

A targeted review of the following likely consumers found no direct textual references to `supabaseAdmin` or `supabase/admin` in the inspected route/service files:

- `src/app/api/admin/agents/route.ts`
- `src/app/api/admin/database/connections/route.ts`
- `src/app/api/admin/database/query/route.ts`
- `src/services/supabase-business-domain-repository.ts`
- `src/core/phase2/supabase-agent-registry.ts`
- `src/core/phase2/supabase-binding-store.ts`

This is not a repository-wide proof. The GitHub code-search endpoint returned no indexed matches, so imports may exist in files not yet inspected, through barrel exports, aliases, or indirect wrappers. Therefore no caller is declared unused and no helper is deleted.

## Required next steps

1. Complete repository-wide import/reference census for:
   - `@/lib/supabase/admin`, relative imports of `supabase/admin`, and `getSupabaseAdmin`;
   - `@/lib/supabaseAdmin` and relative imports;
   - `supabaseAdmin`, `supabaseServiceRole`, and `prisma` exports from `src/lib/supabase` / `base`;
   - direct `createClient` calls paired with generic service-role environment variables.
2. Classify every caller as Zoon Control Plane, legacy platform feature, Business Domain, Customer Runtime, test, or dead code candidate.
3. Move only verified Zoon callers to the explicit Zoon adapter; add route-level tests proving generic credentials cannot be selected.
4. Keep legacy callers functioning during migration, but prevent new Zoon code from importing generic privileged clients.
5. Once zero live Zoon call sites remain, deprecate the duplicate helpers and remove them only after test/build verification.

## Gate decision

B3-01A remains OPEN. The actual deployed database principal is still unproven, migration 007 membership state remains unreconciled, and the full client call-site census is incomplete. Do not begin organization/project database authorization migrations until those gates are resolved or a documented, approved exception is made.

No source code was changed in this inventory commit.

## Follow-up: confirmed Zoon admin-client consumers

A focused source trace confirmed two direct consumers of the preferred Zoon adapter:

- `src/lib/auth/get-current-user.ts`: `getCurrentAdminId()` uses `getSupabaseAdmin()` to query the legacy `admins` table after Zoon Auth has verified the subject.
- `src/app/api/admin/database/connections/route.ts`: GET/POST/DELETE use `getSupabaseAdmin()` to manage `zoon_database_connections`.

The database-connections route is therefore a real Zoon Control Plane consumer, not a legacy Remony consumer. Its privileged adapter selection is correct; its authorization model remains transitional.

### Newly confirmed authorization gap

`src/lib/database/require-database-admin.ts` first calls `getCurrentUserId()`, then `getCurrentAdminId()`. The latter checks an active row in the legacy-shaped `admins` table. This creates a split authority:

- Authentication subject: Zoon Supabase Auth.
- Database-administration authorization: legacy `admins` record.
- New platform authority model: identity schema platform roles/assignments/permissions.

This is not proof that the legacy table is unsafe by itself, but it is not yet reconciled with the canonical platform-role model. Do not simply replace the check with `requirePlatformPermission` without defining the exact permission key, migration/backfill of existing administrators, bootstrap/emergency access, and route-level denial tests.

### Required migration sequence

1. Keep the current database-admin route fail-closed while documenting it as transitional.
2. Define a narrowly scoped platform permission for database-connection administration; do not grant it through organization/project roles.
3. Reconcile the legacy `admins` records to canonical platform-role assignments under an approved migration and preserve a controlled break-glass path.
4. Add tests for unauthenticated, authenticated non-operator, authorized operator, disabled/revoked operator, and generic/legacy cookie rejection.
5. Only then replace the legacy `admins` lookup and remove its dependency from this route.

### Additional evidence and limits

- The preferred Zoon admin adapter has unit tests that reject generic service-role fallback and pair the Zoon URL with the Zoon service-role key.
- The generic `base.ts` tests assert that a Zoon service-role key is not paired with the generic project URL.
- Test source was inspected; tests were not executed in this session.
- The old `src/lib/supabase/admin.ts` helper and `src/lib/supabaseAdmin.ts` remain unresolved: no repository-wide proof of zero consumers has been established.
- The connection route returns sanitized connection records and a boolean credential-presence indicator; it does not intentionally return the secret value. Its POST/DELETE operations still require a separate security review of scope authorization, secret-store failure compensation, and deletion consistency.

B3-01A remains OPEN. This follow-up narrows the known consumer and authority boundaries; it does not close the full call-site census or runtime-principal proof.


## Platform permission catalogue check

The current migration seed was inspected. It defines platform permissions for users, organizations, security, audit, settings, billing, support, and role governance. It does **not** currently define a dedicated permission for managing saved database connections.

The existing `requirePlatformPermission(request, permissionKey)` guard is suitable in principle: it resolves canonical platform identity and requires an exact `PLATFORM`-scope permission, without accepting legacy admin records or organization/project roles. However, no existing seeded permission should be repurposed casually:

- `platform.settings.manage` is broader than database-connection administration.
- `platform.security.manage` is security governance, not necessarily authority to store arbitrary connection credentials.
- `platform.roles.manage` is unrelated.

**Recommended contract (not yet implemented or seeded):** introduce a dedicated `platform.database_connections.manage` permission, assign it only to explicitly approved platform roles, and protect GET/POST/DELETE with that exact permission. If read and write access need separate controls later, split into `platform.database_connections.read` and `platform.database_connections.manage`; for the current sensitive credential-management surface, default deny until the role matrix is approved.

Before implementation, confirm whether the connection catalog is strictly platform-operator-only or whether future organization-scoped connections are intended. If organization-scoped access is required, it must be a separate organization permission and policy path, not an implicit extension of the platform permission.

This is a recommendation only. No migration file, permission seed, role assignment, database change, or API change was made.
