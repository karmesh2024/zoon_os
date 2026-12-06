# ZOON Track A15-I45 — First Vertical Slice Implementation Blueprint

**Status:** Sequenced implementation blueprint; no runtime changes  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline:** `2b87fe0d95c87b69f9c7e18a92df9623912a8103`

## 1. Decision

Implement the first vertical slice in small, independently reviewable layers. Do not enable organization/project endpoints until independent Zoon Auth and canonical identity tables exist. Do not let legacy `TrustedActorScope` or admin-record checks substitute for canonical membership authority.

The first end-to-end success criterion is deliberately small: an authenticated user lists only their organizations, lists only projects in an authorized organization, and updates a project's display name/description only with exact permission and optimistic concurrency.

## 2. Proposed file ownership

### A. Infrastructure and identity

| Proposed path | Responsibility | Depends on |
|---|---|---|
| `src/lib/auth/zoon-auth-verifier.ts` | Verify Zoon Auth token; return minimal verified subject + Auth project reference | Independent Zoon Auth config |
| `src/core/identity/identity-repository.ts` | Canonical profile lookup contract | Identity schema |
| `src/core/identity/membership-repository.ts` | Organization/project/tenant membership contracts | Membership schema |
| `src/core/identity/role-permission-repository.ts` | Effective scoped role/permission evidence | Role schema |
| `src/core/identity/entitlement-repository.ts` | Product entitlement evidence | Entitlement schema |
| `src/core/authorization/authorization-policy.ts` | Exact capability/policy evaluation | Evidence contracts |
| `src/core/authorization/execution-context-factory.ts` | Sole server issuer of opaque ExecutionContext | All above |
| `src/core/authorization/authorization-audit-repository.ts` | Append-only decision audit | Audit schema |

Do not move existing `getCurrentUserId` semantics into a generic helper that returns an authorization context. Authentication and authorization must remain distinct. The existing helper may be retained as a compatibility adapter until all callers are classified.

### B. Persistence adapters

| Proposed path | Responsibility | Preferred implementation |
|---|---|---|
| `src/infrastructure/persistence/prisma/client.ts` | One server-only Prisma singleton | Prisma after P1 |
| `src/infrastructure/persistence/prisma/identity-repository.ts` | Identity adapter | Prisma |
| `src/infrastructure/persistence/prisma/membership-repository.ts` | Exact membership queries | Prisma |
| `src/infrastructure/persistence/prisma/role-permission-repository.ts` | Scoped permission evidence | Prisma |
| `src/infrastructure/persistence/prisma/organization-repository.ts` | Organization list | Prisma |
| `src/infrastructure/persistence/prisma/project-repository.ts` | Project list/update transaction | Prisma + reviewed SQL only if required |
| `src/infrastructure/persistence/sql/authorization-audit-repository.ts` | Append-only audit | Prisma transaction or parameterized SQL |

The Prisma factory must not be added before the independent database exists and the SQL-managed identity schema has been applied and reviewed. Keep adapter interfaces independent of Prisma so integration tests can use a real Postgres/Supabase test target.

### C. API and DTO layer

| Proposed path | Responsibility |
|---|---|
| `src/app/api/zoon/organizations/route.ts` | GET organization list |
| `src/app/api/zoon/organizations/[organizationId]/projects/route.ts` | GET scoped project list |
| `src/app/api/zoon/organizations/[organizationId]/projects/[projectId]/route.ts` | PATCH safe project metadata |
| `src/core/organization/organization-service.ts` | Use-case orchestration |
| `src/core/project/project-service.ts` | Use-case orchestration and version conflict mapping |
| `src/core/api/api-error-contract.ts` | Stable error code/status mapping |
| `src/core/api/dto/organization-dto.ts` | Minimal output projection |
| `src/core/api/dto/project-dto.ts` | Minimal output projection |

All DTOs must be explicit allowlists. Never serialize Prisma records or Supabase rows directly.

## 3. Dependency direction

Allowed dependency direction:

```text
Route handlers
  -> use-case services
      -> ExecutionContextFactory / policy
      -> repository interfaces
          <- infrastructure adapters (Prisma / SQL)
  -> response DTO mappers
```

Forbidden:
- Route handler importing Prisma Client directly.
- Browser or Desktop code importing database clients.
- Repository importing NextRequest or parsing cookies/JWT.
- Repository deciding that an untrusted userId is authorized.
- Domain service importing a service-role singleton directly.
- Generic `updateById` methods for tenant-owned entities.
- Legacy `TrustedActorScope` being cast to ExecutionContext.

## 4. Stable API error contract

Use a stable machine-readable envelope:

```ts
interface ApiError {
  error: {
    code: string;
    message: string;
    correlationId: string;
    retryable: boolean;
  };
}
```

Initial codes:

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid/unknown request fields |
| 401 | `AUTH_REQUIRED` | Missing or invalid Zoon Auth session |
| 403 | `AUTHORIZATION_DENIED` | Authenticated but capability denied |
| 404 | `RESOURCE_NOT_FOUND` | Missing or intentionally concealed resource |
| 409 | `VERSION_CONFLICT` | Expected metadata version is stale |
| 503 | `CANONICAL_AUTHORITY_UNAVAILABLE` | Membership/policy repository unavailable |
| 503 | `PERSISTENCE_UNAVAILABLE` | Required persistence dependency unavailable |

Do not return internal SQL, table names, stack traces, service-role state, token claims, or whether an unrelated organization's resource exists.

## 5. Mutation transaction specification

For PATCH project metadata:

1. Validate route IDs and strict request body.
2. Verify Zoon Auth identity.
3. Issue a short-lived context for `project.metadata.update` and the exact project resource.
4. Revalidate membership and role-assignment versions immediately before mutation.
5. Begin short database transaction.
6. Update `zoon_projects` where `id = projectId AND organization_id = organizationId AND metadata_version = expectedVersion AND status = 'active'`.
7. Increment `metadata_version`.
8. Insert append-only authorization/business audit record or transactional outbox event.
9. Commit.
10. Return minimal DTO with new version.

If the scoped update affects zero rows, distinguish stale version from concealed/nonexistent resource using a second authorized exact-scope lookup; never retry with ID-only update. If audit/outbox insertion fails, roll back the mutation.

## 6. Test strategy

### Unit tests (no live DB)
- policy exact permission matching;
- audience mismatch;
- context expiry;
- missing membership/permission/entitlement;
- strict DTO allowlist and unknown-field rejection;
- error mapping and non-enumerating response behavior;
- repository contract tests using deterministic fakes.

### Integration tests (independent Zoon only)
- local Supabase stack or dedicated isolated Zoon test project;
- independent Auth users and real Postgres schema;
- two organizations and at least three projects;
- read-only and update roles;
- suspended/revoked membership;
- metadata optimistic concurrency;
- atomic audit rollback;
- service-role server repository behavior and direct client grants/RLS posture.

### Build and security gates
- `npm run check:zoon-boundary`
- `npm run audit:zoon-persistence`
- targeted Jest tests;
- TypeScript no-emit;
- production build;
- import graph check proving Prisma absent from client bundles;
- SQL grant/RLS tests;
- two-tenant negative authorization suite.

None of these checks is claimed to have run as part of this blueprint.

## 7. Sequencing relative to B0/B1/B2/B3

**Phase-name correction (2026-12-06):** B2.3 is reserved for licensing and entitlement schema expansion in I39A Section 14. The first runtime vertical slice is B3, as defined by D76. This section's former B2.3 label was a phase-name collision, not a change to the intended dependency order.

### Before B1 (current)
- Complete repository and route/worker/server-action/desktop census.
- Execute local Node scanner and boundary guard.
- Run tests/typecheck/build in local approved environment.
- Confirm exposed credentials rotated/revoked and provider audit review complete.
- Review I39 schema and I44/I45 contracts.
- No live database creation or SQL application yet.

### B1 — independent Zoon project
After explicit user approval:
- create a separate Supabase project owned by the chosen Zoon organization;
- record exact project ref and region;
- configure independent Auth, database, Storage, and secrets;
- establish backups, access roles, MFA, and recovery process;
- verify no operation targets Remony.

### B2 — canonical identity schema
- apply reviewed SQL migrations only to the new Zoon project;
- test grants, RLS, composite constraints, and membership lifecycle;
- bootstrap the first platform operator out-of-band with audited procedure;
- generate Prisma Client model from SQL-managed schema.

### B3 — first runtime vertical slice
- implement repositories and server-only factory;
- implement the three APIs;
- run two-org/two-project integration tests;
- enable only after all tests and security checks pass.

## 8. Explicit non-actions

- No code files, API routes, runtime repositories, or tests were changed.
- No Prisma dependency, lockfile, or `schema.prisma` was added.
- No SQL or migration was executed.
- No Supabase project was created or modified.
- No environment variables, secrets, keys, or saved connections were changed.
- No tests, typecheck, lint, build, or workflow was run.
- No merge or deployment occurred.

## 9. Next step

A15-I46 should reconcile the B0 closure checklist into a single evidence ledger with status, evidence source, owner action, and pass/fail criteria. It must distinguish items that can be completed in the repository from items that require the user's local machine or provider account. B1 approval must be requested only when that ledger demonstrates the preconditions are met.
