# B3-01A — Runtime Identity Source Audit Addendum

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** SOURCE REVIEW COMPLETE FOR INSPECTED FILES / RUNTIME PRINCIPAL STILL UNPROVEN

## Scope

Read-only review of the identity repository, platform principal resolver, platform permission guard, public Zoon Supabase configuration, legacy admin client, and migrations 006/007. No database operation, secret read, environment dump, deployment change, or Remony access was performed.

## Confirmed implementation strengths

1. `getCurrentUserId(request)` is called before the canonical identity repository; the request does not nominate its own Auth subject.
2. `zoon-identity-repository.ts` is marked `server-only`, accepts only a verified Auth UUID, and maps `auth_identities.auth_user_id → users.id`.
3. Identity reads run in a transaction and set `request.jwt.claim.sub` transaction-locally; rollback is attempted on failure and the client is released.
4. The dedicated pool reads only `ZOON_IDENTITY_DATABASE_URL`, requires PostgreSQL protocol plus explicit TLS mode (`require`, `verify-ca`, or `verify-full`), and applies bounded pool/query timeouts.
5. Platform permission evaluation is explicitly PLATFORM-scoped and fails closed with 503 when canonical authority is unavailable. It does not infer platform authority from legacy admin records or organization roles.
6. The public Zoon Supabase configuration uses dedicated `NEXT_PUBLIC_ZOON_*` variables and rejects generic Supabase URL/key fallback.

## Newly identified source risk — legacy admin client

Inspected file: `src/lib/supabase/admin.ts`.

The helper currently:
- has no visible `server-only` import;
- accepts generic `NEXT_PUBLIC_SUPABASE_URL` as a fallback to `ZOON_SUPABASE_URL`;
- accepts generic `SUPABASE_SERVICE_ROLE_KEY` as a fallback to `ZOON_SUPABASE_SERVICE_ROLE_KEY`;
- does not enforce that the resolved URL belongs to the independent Zoon project.

This is inconsistent with the intended independent-project boundary and creates a risk that a caller could instantiate an administrative client against a legacy/other Supabase project when generic environment variables are present.

**No immediate edit was made.** Before changing or removing this helper, perform a complete call-site census across the repository and distinguish Zoon-owned operations from legacy/remnant integrations. Then migrate each legitimate Zoon caller to a server-only, explicit-project client and remove generic fallback only after regression coverage proves no valid path depends on it. Never print or retrieve secret values during that census.

## Migration 007 reconciliation

Repository source 007 contains `REVOKE zoon_identity_reader FROM postgres;`. The previously captured live role inventory still showed a membership row with `admin_option=true`, granted by `supabase_admin`. Therefore the migration ledger entry alone is not evidence that the intended membership state was achieved.

Do not rerun, rewrite, or add another REVOKE blindly. First establish the live grantor/role semantics and exact intended membership state, then prepare a reviewed corrective migration for separate database approval. No SQL was executed in this review.

## B3-01A exit evidence still required

- Identify the actual deployed application process/runtime and the database principal it uses, without revealing connection strings or secrets.
- Confirm that runtime uses the dedicated Zoon identity credential, not a generic Supabase service-role client or Remony credential.
- Reconcile live migration source bodies and ledger naming/history.
- Resolve the unexpected postgres membership with the correct grantor context and least privilege.
- Verify effective privileges and subject-bound RLS under the actual non-privileged runtime principal.
- Add/execute integration tests for valid subject, unmapped subject, forged subject, cross-subject reads, missing DB configuration, and connection failure.

## Architecture decision

Keep the current modular-monolith identity repository and platform resolver. Do not create a second identity service or microservice. The next safe implementation slice is the legacy admin-client call-site census and explicit Zoon client boundary, while the runtime principal/database gate remains open. Organization/project authorization remains a separate subsequent layer; platform permissions must not be reused as tenant permissions.
