# MC-01A — Authentication Test Coverage and Deployment Evidence Gap

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** SOURCE REVIEW — runtime integration still BLOCKED  
**Parent:** `docs/MC-01A_RUNTIME_PRINCIPAL_EVIDENCE_SNAPSHOT_2026-12-09.md`

## 1. Additional source review

The following branch files were inspected:

- `src/lib/auth/get-current-user.ts`
- `src/lib/supabase/zoon-config.ts`
- `src/lib/auth/zoon-identity-repository.ts`
- `src/lib/auth/resolve-current-platform-principal.ts`
- `src/lib/auth/require-platform-permission.ts`
- Their focused identity/principal/permission Jest test files.
- `next.config.ts`, `package.json`, and the Mother Core task/architecture records.

## 2. Positive source findings worth preserving

1. Authentication is verified against the dedicated Zoon Supabase URL and anon key, not generic Supabase variables.
2. Browser cookie lookup is scoped to the configured Zoon project reference; generic legacy cookie names are deliberately rejected.
3. An explicit malformed Authorization header does not fall back to a browser cookie identity.
4. The canonical platform principal is resolved only after the Auth verifier returns a subject.
5. The platform permission guard checks an exact PLATFORM permission and returns a controlled 503 when the identity authority is unavailable.
6. Repository tests cover subject parameterization, invalid subject rejection before DB access, canonical mapping ambiguity, transaction-local subject claim, rollback/release behavior, Auth-before-repository sequencing, missing canonical identity, exact permission matching, scope mismatch, and unavailable authority.

These are meaningful foundations and should not be discarded or rewritten without evidence.

## 3. Important test boundary

The inspected Jest suites use mocked Auth/repository/permission dependencies and mocked PostgreSQL clients. They validate local control flow and failure behavior, but they do not prove:

- the deployed application has `ZOON_IDENTITY_DATABASE_URL`;
- the application process actually opens a connection using this repository;
- the actual PostgreSQL `current_user` / `session_user`;
- the real LOGIN role's effective grants and membership options;
- live RLS behavior for two distinct Auth subjects;
- a complete sign-in → principal resolution → permission-guard request through the deployed application.

Do not report these unit tests as end-to-end or live database acceptance.

## 4. Deployment evidence not established from repository configuration

The inspected `next.config.ts` is a default Next.js configuration and does not identify a deployment provider. The checked common deployment/configuration paths did not establish a provider-specific deployment manifest or runtime secret inventory. This is not proof that no deployment exists; provider configuration may live entirely outside the repository.

No environment variable values were requested, fetched, printed, or logged.

## 5. Decision and next gate

MC-01A/A2 remains **OPEN / BLOCKING**. The next required input is the identity of the hosting provider/environment that currently runs the Next.js application, plus authorized read-only access to confirm the presence (boolean only) of `ZOON_IDENTITY_DATABASE_URL`.

After provider/runtime identification, use a narrowly scoped server-side diagnostic executed by the actual application process. It must expose only database role names, deployment/release identity and a correlation ID—never a DSN, secret, Auth token, user PII, or request-supplied subject. Then test the real RLS boundary using two distinct verified subjects.

Do not create a public diagnostic endpoint, expose raw connection metadata, run a migration, repeat REVOKE/GRANT, or alter role memberships to work around the missing evidence.

## 6. Explicit non-actions

- No code, database, secret, provider, or Auth changes.
- No Remony or Neon access.
- No test/build/typecheck/lint execution is claimed; this was remote source inspection only.
- No merge or deployment.

**Conclusion:** the Auth and permission source/tests are a solid unit-level foundation. The remaining gap is operational proof, not another mock test or another UI component.
