# Track A15-I2 — Saved Connection Secret Storage & API Boundary Implementation

**Status:** Source changes committed to the Track A branch; not yet applied to any database.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Security posture:** Local development implementation only; production remains fail-closed until a KMS/HSM/Vault provider is added.

## 1. User requirement preserved

The saved-connection experience remains in place. Stable profile IDs include `supabase_primary` and `neon_test_db`. Users select a saved profile and the server resolves its credential; the browser does not need to ask for the password on every selection.

## 2. Implemented source changes

- Added `zoon_connection_secrets` to store AES-256-GCM ciphertext, nonce, authentication tag, provider ID, and key version.
- Added `secret_ref` to `zoon_database_connections`; retained `custom_dsn` only as a nullable legacy migration field. New writes set it to NULL.
- Added a foreign key from `secret_ref` to the secret record.
- Removed the broad authenticated-user policy from the saved connections table and revoked direct `anon` / `authenticated` table grants.
- Removed the broad authenticated-user policy from database catalog metadata and restricted table grants to the server role.
- Added a provider-neutral `ConnectionSecretProvider` contract and a local development AES-256-GCM provider. The local provider reads a 32-byte base64 key from the developer environment, never from Postgres.
- The local provider rejects production execution. No fake encryption or plaintext fallback exists.
- Added a transitional database-admin API gate requiring a Zoon-verified user and an active server-side admin record.
- Saved-connection CRUD encrypts credentials before persistence and returns safe metadata only.
- Test, catalog, and database-query APIs accept an opaque `connectionId`, not a browser-supplied DSN.
- Removed DSNs from browser query strings. The connection form masks the DSN field and clears the entered value from UI state after a successful save.
- Added server-side one-time migration for legacy `custom_dsn` records. Migration uses an optimistic conditional update to avoid duplicate concurrent migrations.
- Added tests for AES-GCM round-trip, metadata redaction, production fail-closed behavior, and PostgreSQL read-only enforcement.
- Enabled PostgreSQL TLS certificate verification and wrapped read queries in a `BEGIN READ ONLY` transaction with a statement timeout; multiple SQL statements are rejected.

## 3. Files changed

- `supabase-database-connections-schema.sql`
- `supabase-database-catalog-schema.sql`
- `src/lib/database/connection-secret-provider.ts`
- `src/lib/database/connection-secret-provider.test.ts`
- `src/lib/database/require-database-admin.ts`
- `src/lib/database/resolve-server-dsn.ts`
- `src/app/api/admin/database/connections/route.ts`
- `src/app/api/admin/database/connectors/test/route.ts`
- `src/app/api/admin/database/catalog/route.ts`
- `src/app/api/admin/database/query/route.ts`
- `src/components/zoon-os/admin/DatabaseConnectorsTab.tsx`
- `src/components/zoon-os/admin/DatabaseCatalogModal.tsx`

## 4. Local development configuration

Generate a fresh key locally:

```bash
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64') + '\\n')"
```

Store it only in an untracked local environment file:

```dotenv
ZOON_SECRET_PROVIDER=local-development
ZOON_LOCAL_SECRET_ENCRYPTION_KEY=<fresh-base64-32-byte-key>
ZOON_SUPABASE_DATABASE_URL=<Zoon project's PostgreSQL connection string>
NEON_TEST_DATABASE_URL=<rotated Neon test PostgreSQL connection string>
```

The local key must be backed up securely by the developer. Losing or changing it makes locally encrypted connection secrets undecryptable; those credentials must then be entered again. Never commit the key or DSNs.

The schema file must be applied only to the future independent Zoon Supabase project after explicit approval. It has not been run against Remony or any other database.

## 5. Connection resolution policy

- `supabase_primary` uses `ZOON_SUPABASE_DATABASE_URL` when no secret reference exists.
- `neon_test_db` uses `NEON_TEST_DATABASE_URL`, with `NEON_DATABASE_URL` as a legacy development alias.
- Custom saved profiles use `secret_ref`.
- Generic `DATABASE_URL` fallback has been removed to prevent accidental cross-environment connection selection.
- Legacy `custom_dsn` is encrypted and nulled on first server-side resolution when the local provider is configured. It is never returned to the browser.

## 6. Additional API surface inventory

A read-only inventory of all 56 current `src/app/api/**/route.ts` files found further work before the independent backend can pass B0:

- Several legacy `/api/admin/...` handlers still import `supabaseServiceRole` from the generic `@/lib/supabase` module, including agent builder/config/store, agent knowledge, knowledge vault, and swarm-template handlers.
- Some Zoon APIs still import `getSupabaseAdmin` from the legacy `@/lib/supabase/admin` module instead of `@/lib/supabase/zoon-admin`.
- Prompt routes construct Supabase clients directly and retain generic environment-variable fallbacks.
- `/api/memory/kg-graph` constructs a service client directly.
- The main `/api/zoon` route still contains the previously reported user/session ingress concerns; those are documented in A15-I1.
- The saved database query route is now admin-gated and resolves a saved connection, but its SQL execution layer still needs a PostgreSQL-enforced read-only transaction/role and a real parser. Lexical keyword checks alone are not a security boundary.
- Arbitrary outbound database targets still need DNS/IP validation and network egress restrictions to close the documented SSRF risk.

This was a route-level import/identity inventory, not a complete proof of every downstream authorization path. It does not certify those remaining handlers.

## 7. Remaining B0 blockers

1. Rotate the previously committed Supabase and Neon credentials and review provider audit logs. Removing the latest file contents does not erase Git history. No credential has been tested, rotated, or revoked by this work.
2. Complete the generic service-role and direct Supabase client callsite inventory across services and core modules, then replace or contain legacy aliases.
3. Add server-side authentication and resource authorization to remaining privileged API routes; migrate from the transitional `admins` record to the granular Mother Core operator permission model.
4. Replace Business Domain RLS reliance on user-editable `user_metadata` with canonical organization/project membership functions.
5. Review Knowledge Vault and Storage bucket policies; current SQL includes broad authenticated access patterns that need tenant/resource scope.
6. Complete database administration SSRF controls, provision a dedicated least-privilege read-only database role, and replace lexical-only SQL classification with a reviewed parser/AST policy. TLS certificate verification and read-only transaction enforcement are now implemented in source.
7. Apply schema and run real-JWT, two-tenant, secret-storage, and negative authorization tests only after the independent Zoon project is approved and provisioned.

## 8. Verification boundary

The changed files were fetched again from GitHub after commits and checked for removal of browser-supplied `customUrl` paths and direct secret returns in the modified flow. A further source scan found a second committed PostgreSQL test DSN in the adapter integration test; it was removed and the live test suite now requires an explicit `TEST_DATABASE_URL` environment variable. That test credential must also be treated as exposed and rotated. A focused Jest test file was added but **not run**. No build, typecheck, CI run, SQL execution, database mutation, secret generation, credential test, credential rotation, production change, or deployment was performed.

**B0 remains OPEN. B1 (creating the independent Supabase project) has not been started or authorized.**
