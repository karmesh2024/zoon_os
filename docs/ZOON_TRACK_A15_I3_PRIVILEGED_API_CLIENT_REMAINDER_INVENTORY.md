# Track A15-I3 — Privileged API Client & Authorization Remainder Inventory

**Status:** Read-only inventory plus targeted fail-closed source remediations; B0 remains open.  
**Scope:** Route-level inspection of the 56 `src/app/api/**/route.ts` files present at the inspected branch snapshot. This is not a proof of all downstream service authorization.

## 1. Targeted remediations completed

The following privileged APIs were moved away from generic Remony-compatible Supabase clients and placed behind a Zoon server-side identity boundary:

- `/api/zoon/prompts` — GET/POST now require a verified Zoon user with an active admin record; uses `zoon-admin`. The `created_by` actor is derived from the verified user, not the request body.
- `/api/zoon/prompts/[id]` — PUT/DELETE require the same admin boundary and use `zoon-admin`.
- `/api/zoon/prompts/[id]/activate` — PATCH requires the same admin boundary and uses `zoon-admin`.
- `/api/admin/agent-config` — GET/POST require the Zoon admin boundary and use `zoon-admin`.
- `/api/admin/agent-builder` — resolves a trusted project actor with MUTATION semantics before model generation; requires a project scope and uses the Zoon admin client for ownership reads.
- `/api/admin/agents` — GET/POST now use `resolveTrustedActorScope`; unauthorised project reads fail closed, unscoped developer reads are limited to system catalog records, mutations require verified project membership, and persistence uses `zoon-admin`.

The saved database connection/catalog/query routes were separately secured in A15-I2.

## 2. Remaining privileged API surface

The following route families still require individual authorization and client-isolation remediation before B0 can close:

### Legacy generic service-role imports

- `/api/admin/agent-builder/upload-avatar`
- `/api/admin/agent-config/upload-doc`
- `/api/admin/agent-store`
- `/api/admin/agents/[agentKey]/knowledge`
- `/api/admin/agents/[agentKey]/knowledge/upload`
- `/api/admin/agents/[agentKey]/test`
- `/api/admin/agents/[agentKey]/versions`
- `/api/admin/knowledge-vault/**`
- `/api/admin/swarm-templates/**`

These routes were observed importing `supabaseServiceRole` from the generic `@/lib/supabase` module. Their per-method authorization, object ownership, storage scope, and downstream service paths still need review. They were not changed in this inventory pass.

### Legacy generic Supabase admin client imports

Several Zoon route families still import `getSupabaseAdmin` from `@/lib/supabase/admin` rather than `@/lib/supabase/zoon-admin`, including parts of:

- `/api/zoon/functions/**`
- `/api/zoon/pipelines/**`
- `/api/zoon/plugins/**`
- `/api/zoon/skills/[id]`

Some functions and skills routes already invoke `resolveTrustedActorScope`; that does not remove the need to move their privileged client to the Zoon-only module. Other listed routes still need method-by-method identity, project ownership, and permission checks.

### Direct service-client construction / proxy / ingress

- `/api/memory/kg-graph` constructs a Supabase client directly; verified identity and tenant scope were not visible in the inspected handler.
- `/api/zoon/analyze` and `/api/zoon/hitl-approve` require follow-up review of JWT propagation and verified approver identity.
- `/api/zoon/[...slug]` remains a generic proxy surface; allow-listing, user scope, and mandatory internal authentication need verification.
- `/api/zoon` retains the previously documented client-controlled user/session ingress concerns in A15-I1.

## 3. SQL policy remainder inventory

A scan of the tracked SQL files found no further plaintext PostgreSQL DSNs after the connection-seed correction and adapter-test correction. Relevant policy findings remain:

- `src/core/phase2/supabase-bd-schema.sql` authorizes tenant scope using `user_metadata` as an alternative to `app_metadata`; user-editable metadata must not be an authorization source.
- `supabase/migrations/knowledge_vault_v2_1_migration.sql` contains authenticated read access with `USING (true)` for `knowledge_vault`; tenant/resource scoping is not expressed by that policy.
- `supabase-file-upload-patch.sql` and `supabase-knowledge-sources-migration.sql` include authenticated Storage policies scoped to a bucket ID but not visibly to a verified tenant/project path.
- The saved database connections and database catalog metadata policies were tightened in A15-I2.

## 4. Credential exposure correction

The repository scan found a second committed PostgreSQL DSN in the adapter integration test, separate from the two connection seed entries previously identified. The literal fallback was removed. Live adapter integration tests now run only when `TEST_DATABASE_URL` is explicitly supplied from an untracked environment file; otherwise that live integration suite is skipped.

All PostgreSQL credentials present in Git history must be treated as exposed and rotated. No credential was tested, rotated, revoked, or reviewed against provider audit logs in this work.

## 5. B0 exit blockers

1. Complete the remaining API authorization and privileged-client migration listed above.
2. Replace user-editable tenant metadata policies with canonical membership-backed RLS helper functions.
3. Scope Knowledge Vault and Storage access to verified tenant/project resources.
4. Complete the generic service-role inventory across the remaining service/core modules, not just API route files.
5. Finish SSRF/network egress controls and dedicated read-only DB role + SQL parser policy.
6. Rotate all exposed Supabase/Neon/test database credentials and inspect provider audit logs.
7. Run unit, integration, real-JWT, two-tenant, RLS, and negative authorization tests after the independent Zoon project is provisioned.

**Decision:** B0 is not closed. B1 remains pending explicit user approval. No database was changed and no migration was executed.
