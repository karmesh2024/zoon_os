# MC-01A — Runtime Principal Evidence Snapshot

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** READ-ONLY FOLLOW-UP — runtime principal remains unproven  
**Parent:** `docs/MC-01A_INDEPENDENT_FIRST_PLATFORM_OWNER_LIVE_VERIFICATION_2026-12-09.md`

## 1. Scope

This follow-up continues MC-01A/A2 using the current branch source and read-only inspection of the independent Zoon PostgreSQL project. It does not change database state, credentials, deployment configuration, or application code.

## 2. Source contract re-confirmed

The current branch implementation confirms:

- `src/lib/auth/zoon-identity-repository.ts` is server-only and requires `ZOON_IDENTITY_DATABASE_URL`.
- The connection string must use PostgreSQL protocol and explicit TLS mode (`require`, `verify-ca`, or `verify-full`).
- The pool advertises `application_name=zoon-identity-reader`, has a maximum of three connections, and uses bounded connection/query/statement timeouts.
- The repository runs a transaction, sets `request.jwt.claim.sub` transaction-locally from the already verified Auth subject, and executes fixed parameterized identity SQL.
- `resolve-current-platform-principal.ts` verifies Auth before repository resolution.
- `require-platform-permission.ts` checks one exact PLATFORM permission and fails closed with 503 when authority/configuration is unavailable.

This is a coherent narrow source-level design. It does not prove that the deployed runtime has the secret or that the deployed process actually uses this repository.

## 3. Independent database read-only observations

### 3.1 Runtime activity snapshot

A grouped read-only snapshot of `pg_stat_activity` showed these active/idle client and background service identities at the time of inspection:

- `authenticator` / PostgREST
- `pgbouncer`
- `postgres` / management API and pg_net worker
- `supabase_admin` / platform maintenance and exporter

No session with `application_name=zoon-identity-reader` and no clearly identifiable Zoon Next.js application session appeared in this snapshot.

**Interpretation:** this is a point-in-time observation only. It does not prove the application never connects; an idle timeout, no recent request, serverless connection lifecycle, or a different configured application name may explain the absence. It is not sufficient to identify the real application principal.

### 3.2 Reader role membership

The live catalog query returned:

| Field | Observed value |
|---|---|
| Role | `zoon_identity_reader` |
| LOGIN | false |
| INHERIT | true |
| SUPERUSER | false |
| BYPASSRLS | false |
| Member | `postgres` |
| Grantor | `supabase_admin` |
| admin_option | true |
| inherit_option | false |
| set_option | false |

This confirms the previously observed unexpected membership remains present. The current audit session itself is administrative; it is not evidence of the application connection.

### 3.3 Migration ledger

The live migration ledger still contains:

1. `20261208105748` — `20261207142700_006_identity_runtime_reader_role`
2. `20261208105924` — `20261208110000_revoke_temporary_identity_reader_membership`

The repository source files are:

- `20261207142700_006_identity_runtime_reader_role.sql`
- `20261208105924_remove_temporary_identity_reader_membership.sql`

The source for 007 is `REVOKE zoon_identity_reader FROM postgres;`, while the live membership catalog still reports `postgres` as a member with `admin_option=true`. The ledger names and versions do not prove that the live SQL effects match the current source file.

## 4. Decision

A2 remains **OPEN / BLOCKING**. Do not enable platform operator APIs or treat the identity runtime boundary as verified yet.

No repeated REVOKE, GRANT, ALTER ROLE, DDL, DML, migration, or provider setting change is authorized or performed by this audit.

## 5. Exact evidence required to proceed

1. Identify the actual deployment provider/environment for the running Next.js application.
2. Confirm the presence (boolean only) of `ZOON_IDENTITY_DATABASE_URL` in that runtime; never reveal or retrieve its value.
3. Through a controlled server-side diagnostic executed by the actual application runtime, report only the database role identifiers (`current_user`, `session_user`), safe application/release identity, and a non-secret correlation ID.
4. Capture the actual runtime role memberships and effective grants, proving a dedicated LOGIN principal with no admin delegation and no unintended memberships.
5. Exercise the repository's subject-bound RLS using the actual runtime connection for two distinct Auth subjects and prove cross-subject isolation.
6. Reconcile migration 006/007 source, live migration ledger, actual grantor, and role membership before any separately approved corrective SQL.

## 6. Explicit non-actions

- SELECT/catalog inspection only.
- No credential values, PII, Auth identifiers, or connection strings were retrieved or recorded.
- No database or provider mutations.
- No Remony or Neon access.
- No tests, typecheck, lint, build, merge, or deployment are claimed.

**Conclusion:** the repository-side identity resolver is a useful reusable foundation, and the first Platform Owner remains verified by the prior evidence record. The current live snapshot still does not prove the application's database principal; this is the blocking control-plane prerequisite.
