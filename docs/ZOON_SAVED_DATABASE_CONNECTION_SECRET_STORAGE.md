# Zoon Saved Database Connections & Secret Storage

**Status:** Development implementation on the independent Track A branch  
**Scope:** Saved connection metadata, server-side encrypted credentials, and API boundaries.  
**Production status:** Not production-ready; the local provider is deliberately disabled in production.

## User experience preserved

The Database Connectors screen keeps stable saved profiles such as:

- `supabase_primary`
- `neon_test_db`

The connection label, engine, host, port, database name, username, SSL mode, project scope, and catalog metadata remain ordinary connection metadata. The credential itself is stored separately and is referenced by an opaque `secret_ref`. Selecting a saved connection sends only its `connection_id` to the server; the browser does not receive or resend a DSN.

## Storage design

- `zoon_database_connections`: connection metadata plus `secret_ref`.
- `zoon_connection_secrets`: AES-256-GCM ciphertext, nonce, authentication tag, provider ID, and key version.
- The encryption key is held outside Postgres in a local developer environment variable.
- The secret provider is behind a provider-neutral interface so a future KMS/HSM/Vault adapter can replace the local implementation.
- The API requires a Zoon-authenticated user with an active server-side admin record. This is a transitional gate until granular Mother Core operator permissions are implemented.
- The connection and secret tables have no broad authenticated-user RLS policy. Access is through the server-authorized API and the server-only Zoon service-role client.

## Local development setup

1. Generate a fresh 32-byte key locally:

   ```bash
   node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64') + '\\n')"
   ```

2. Add these values to an untracked local environment file such as `.env.local`:

   ```dotenv
   ZOON_SECRET_PROVIDER=local-development
   ZOON_LOCAL_SECRET_ENCRYPTION_KEY=<fresh-base64-32-byte-key>
   ZOON_SUPABASE_DATABASE_URL=<Zoon project's PostgreSQL connection string>
   NEON_TEST_DATABASE_URL=<rotated Neon test PostgreSQL connection string>
   ```

3. Confirm the local environment file is ignored by Git. Never put the generated key or DSNs in source files, SQL seeds, screenshots, logs, or chat.
4. Apply `supabase-database-connections-schema.sql` to the **new independent Zoon Supabase project** after that project is provisioned. Do not apply it to Remony as part of this code change.
5. Start the application and sign in as a user with an active Zoon admin record.
6. For custom connections, enter the DSN once and save. The server encrypts it and returns only safe metadata. Subsequent tests and catalog reads use the saved connection ID.

## Existing legacy records

The resolver contains a server-only one-time migration path for legacy custom connection rows that still have `custom_dsn`: when the local provider is configured, it encrypts the value, writes `secret_ref`, and clears `custom_dsn`. The two system profiles `supabase_primary` and `neon_test_db` are treated differently because their old values were committed to Git history: those legacy DSNs are cleared, never re-encrypted or reused, and the profile requires rotated credentials from the named server environment variables. The raw value is never returned to the browser. If the provider/key is not configured, resolution fails closed; the application does not fall back to using a plaintext legacy DSN.

The old committed Supabase and Neon credentials must still be rotated. Removing them from the latest file does not remove them from Git history. The new code does not reuse those exposed values.

## Production and known limitations

- `LocalDevelopmentConnectionSecretProvider` rejects `NODE_ENV=production`.
- A production KMS/HSM/Vault provider adapter, key rotation/recovery, and production deployment policy remain future work.
- The admin check currently uses an active `admins` row as a transitional restriction. It is not a substitute for the granular Mother Core operator authorization model.
- Database query execution still needs a PostgreSQL-enforced read-only role/transaction and a proper SQL parser; lexical checks alone are insufficient.
- Arbitrary outbound database destinations still require network egress controls and DNS/IP validation to close the previously documented SSRF risk.
- Existing data is not migrated until the schema is applied and the local provider is configured. No database was modified by this commit series.

## Verification boundary

The source changes were committed to the Track A branch only. No SQL was executed, no live database was accessed, no credentials were tested or rotated, and no build or automated test suite was run during this remote repository edit.
