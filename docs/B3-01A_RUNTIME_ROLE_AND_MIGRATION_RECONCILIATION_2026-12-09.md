# B3-01A Execution Record — Runtime Role & Migration Reconciliation

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Task:** B3-01A — Database readiness and application runtime identity  
**Status:** IN_PROGRESS / BLOCKED — read-only evidence collected; corrective database action not authorized or performed.

## 1. Scope and safety

This record captures read-only checks against the independent ZOON Supabase project. No DDL, DML, GRANT, REVOKE, migration application, secret retrieval, or configuration change was performed. No action was taken against Remony.

## 2. Live migration ledger

The live migration ledger returned these seven entries:

| Live version | Live name |
|---|---|
| 20261207103648 | 001_identity_organization_foundation |
| 20261207103659 | 002_internal_schema_default_privileges |
| 20261207104019 | 003_platform_authority_and_secure_invitations |
| 20261207104047 | 004_seed_platform_roles_and_permissions |
| 20261207104458 | 005_first_platform_owner_bootstrap |
| 20261208105748 | 20261207142700_006_identity_runtime_reader_role |
| 20261208105924 | 20261208110000_revoke_temporary_identity_reader_membership |

### Source/ledger discrepancies

- The repository's 006 source filename is `20261207142700_006_identity_runtime_reader_role.sql`, while the live ledger version is `20261208105748`. The live name retains the source timestamp in its name.
- The repository's 007 source filename is `20261208105924_remove_temporary_identity_reader_membership.sql`; the live version is `20261208105924`, but the live name is `20261208110000_revoke_temporary_identity_reader_membership`.
- A ledger row proves that a migration version/name was recorded; it does not prove the live SQL body is byte-for-byte identical to the repository source.
- Do not rename or rewrite either migration until the deployment history and exact SQL bodies are reconciled. A careless rename can cause a previously applied migration to be treated as pending by another migration runner.

## 3. Runtime role evidence

Read-only role inventory returned:

| Role | LOGIN | INHERIT | SUPERUSER | BYPASSRLS |
|---|---:|---:|---:|---:|
| `zoon_identity_reader` | false | true | false | false |
| `postgres` | true | true | false | true |
| `service_role` | false | true | false | true |
| `authenticated` | false | true | false | false |
| `anon` | false | true | false | false |

The membership check returned:

- Audit session user/login: `postgres`.
- `pg_has_role('postgres','zoon_identity_reader','MEMBER')`: true.
- Membership row: member `postgres`, granted role `zoon_identity_reader`.
- Grantor: `supabase_admin`.
- `admin_option = true`.
- `inherit_option = false`.
- `set_option = false`.

### Security interpretation

1. `zoon_identity_reader` is a NOLOGIN group role, not a dedicated application login principal.
2. The live database still records a membership from `postgres` to `zoon_identity_reader`, with admin option enabled. This conflicts with the intended outcome documented by migration 007.
3. Because inherit and set are false, this evidence does not show that postgres automatically inherits the reader's SELECT privileges or can SET ROLE to it. However, admin option still allows the membership to be administered and means the cleanup did not achieve its stated invariant.
4. The migration's `REVOKE zoon_identity_reader FROM postgres` did not produce the expected live membership state. The grantor shown is `supabase_admin`, while the audit session is `postgres`; the exact reason must be established from provider role semantics and migration execution context before remediation.
5. The audit session being `postgres` is not evidence that the application connects as `postgres`.
6. No dedicated application LOGIN principal or verified `ZOON_IDENTITY_DATABASE_URL` runtime identity has been demonstrated by these checks.

## 4. Required resolution before B3-01A can close

1. Identify the exact database principal used by the deployed/local ZOON server runtime without exposing connection strings or passwords.
2. Provision or confirm a dedicated LOGIN principal for the server-side identity resolver, separate from browser, desktop, worker, connector, customer, `postgres`, and `service_role` principals.
3. Grant only the intended NOLOGIN reader group membership to that dedicated principal, with no admin option.
4. Remove the unintended `postgres` membership through the correct grantor/administrator context after reviewing the provider's role ownership model.
5. Verify the effective privileges and subject-bound RLS behavior using the actual dedicated runtime principal, not an administrative SQL session.
6. Reconcile source migration bodies with live migration history. Do not rewrite migration history to conceal the mismatch.
7. Add a repeatable read-only role/migration verification query or script and retain the result as acceptance evidence.

## 5. Explicitly not done

- No `GRANT` or `REVOKE` was executed.
- No database role or login was created or changed.
- No migration was applied, renamed, or edited.
- No credentials, connection strings, or environment values were read or recorded.
- No runtime identity has been assumed from the administrative audit session.

## 6. Exit decision

**B3-01A remains BLOCKED.** Organization authorization, atomic organization creation, and UI persistence must not be implemented on an unverified runtime database principal. Work may continue on isolated code that does not depend on privileged database access, but the Organization Workspace vertical slice cannot be declared operational until this gate is closed.
