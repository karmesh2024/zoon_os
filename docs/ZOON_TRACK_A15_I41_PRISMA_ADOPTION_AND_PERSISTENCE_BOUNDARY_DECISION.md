# ZOON Track A15-I41 — Prisma Adoption Decision and Persistence Boundary

**Status:** Architecture decision record; no dependency or runtime implementation change  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline HEAD:** `001505ac57c721254fef7648a7e9dde25b5b091c`

## 1. Decision

**Adopt Prisma selectively for server-side relational data access, but do not make Prisma the identity provider, authorization engine, or sole Supabase integration layer.**

Recommended responsibilities:

- **PostgreSQL:** canonical source of truth for relational data, constraints, transactions, indexes, and RLS.
- **Supabase Auth / `@supabase/supabase-js`:** user authentication, JWT/session verification, Storage, Realtime, Edge Functions, and explicitly scoped Data API use.
- **Prisma Client:** typed server-side ORM for relational domain repositories where generated types, relations, and transactions improve correctness and maintainability.
- **Canonical Zoon Authorization Service:** verifies membership, scope, permission, entitlement, resource ownership, and policy before repository mutations.
- **Supabase CLI SQL migrations:** sole schema-change history and deployment mechanism in the initial independent backend.

Do not run Prisma Migrate and Supabase CLI migrations as competing schema authorities. Prisma schema is a generated/maintained ORM model of the database, not a second independent migration history.

## 2. Why Prisma is appropriate for Zoon

Zoon has relational entities and lifecycle operations across organizations, projects, tenants, memberships, role assignments, entitlements, agent artifacts, workflow definitions/runs, tasks, leases, and audit references. Prisma can provide:

- typed query inputs and outputs;
- explicit relational models and generated enums/types where appropriate;
- safer refactoring of repository code;
- transaction APIs for multi-row lifecycle operations;
- a clear repository abstraction for the Developer Platform and Mother Core.

It is especially useful for relational control-plane operations. It is not automatically the best interface for Supabase Auth, Storage, Realtime, vector search/RPC, or Postgres-specific features.

## 3. Why Prisma must not become the security boundary

Prisma queries issued through a direct PostgreSQL connection do not automatically inherit the end-user's Supabase JWT context. A server-side Prisma connection commonly executes with a database role whose privileges are broader than an end user's privileges. Therefore:

- never treat possession of a Prisma client as authorization;
- never accept user, organization, project, tenant, role, or entitlement IDs as proof of authority;
- every repository method that reads or mutates tenant-owned data must receive a server-issued, non-forgeable authority context or be called only from a narrowly scoped server service that already verified it;
- every query must include explicit ownership/scope predicates, even when RLS is also enabled;
- do not expose Prisma Client or direct database URLs to browser or desktop clients;
- do not use service-role or database-owner credentials in client bundles, logs, or user-controlled execution environments;
- sensitive mutations must revalidate membership/assignment versions immediately before side effects.

For any future direct user-scoped PostgREST access, RLS policies must be independently designed and tested. Do not assume Prisma's privileged connection will exercise those policies.

## 4. Schema and migration ownership

For the first independent Zoon backend, use **Supabase CLI SQL migrations as the only authoritative schema history**.

Reasons:

- Supabase Auth integration, RLS, grants, policies, triggers, functions, extensions, and Storage policies are first-class SQL concerns.
- The I39 design deliberately relies on restrictive grants plus RLS defense in depth.
- SQL migrations make policies and PostgreSQL-specific constraints explicit and reviewable.
- A single migration history avoids drift between Prisma Migrate and Supabase migration history.

Workflow after B1 approval:

1. Create reviewed SQL migration with Supabase CLI on a local development stack or approved Zoon target workflow.
2. Apply only to the independent Zoon project after target project-ref preflight.
3. Run migration checks, RLS/grant tests, and Supabase advisors.
4. Introspect/update `schema.prisma` from the resulting schema (or carefully maintain it to match the reviewed SQL).
5. Run Prisma Client generation and compile-time checks.
6. CI verifies that Prisma schema has no unintended drift from the SQL-managed database.
7. Production changes use the same ordered SQL migration artifacts; no ad-hoc Prisma schema push.

**Prohibited for production:** `prisma db push` as an unreviewed schema deployment path, and independent `prisma migrate deploy` history alongside Supabase migrations.

## 5. Supabase SDK vs Prisma usage matrix

| Concern | Preferred tool | Reason |
|---|---|---|
| Login, refresh, JWT, user lifecycle | Supabase Auth / SSR SDK | Auth authority |
| Verify JWT subject/session | Zoon Auth server verifier | Authentication proof |
| Organization/project/tenant membership reads | Prisma repository after verified actor scope; SQL/RLS tests | Relational and transaction-aware |
| Role/permission/entitlement evaluation | Canonical authorization service + scoped repositories | Policy, not ORM |
| Relational CRUD for agents, projects, workflow definitions | Prisma server repositories | Typed relations |
| Atomic task claims, leases, fencing, queue transitions | Reviewed SQL or Prisma transaction/raw SQL with exact predicates | Concurrency semantics and SKIP LOCKED/CAS |
| RLS, grants, indexes, triggers, functions | Supabase SQL migrations | PostgreSQL security features |
| Storage upload/download | Supabase Storage SDK with server-authorized paths | Storage API and policies |
| Realtime subscriptions | Supabase Realtime SDK | Realtime service |
| Vector similarity / pgvector / specialized RPC | Supabase/Postgres SQL/RPC adapter | Database-specific capability |
| Customer external database connectors | Dedicated connector service + secret provider | Separate tenant-owned credential boundary |
| Desktop app | Zoon API only | No direct DB credentials |

## 6. Findings in the current repository

At the I41 baseline:

- Root `package.json` imports neither `prisma` nor `@prisma/client` in its dependency lists, despite source imports from `@prisma/client`.
- `src/lib/prisma.ts` constructs a global PrismaClient singleton and suppresses type checking with `@ts-nocheck`.
- `src/lib/db.ts` constructs another PrismaClient singleton, also with `@ts-nocheck`, and attempts a development connection at module load.
- `src/core/memory/memory-manager.ts` imports PrismaClient but also imports `prisma` from `@/lib/supabase`; that imported `prisma` is actually an alias for a Supabase client, not a PrismaClient. The file then uses Prisma-shaped model calls via `as any`. This is a misleading abstraction and must not be treated as working Prisma integration.
- `src/lib/supabase.ts` exports `prisma = supabaseServiceRole || supabase`, which is not Prisma. This alias is a source of naming and type confusion and should be removed only through a controlled callsite migration, not a blanket rename.
- The tracked tree contains no `schema.prisma` and no root lockfile at the inspected commit. The tree contains legacy SQL migration files, including Knowledge Vault migrations.
- Prior repository audits identified remaining Prisma import consumers such as memory-manager and system-context, but the present targeted pass did not establish a complete import census.

These facts indicate legacy/incomplete Prisma scaffolding, not an operational ORM deployment.

## 7. Recommended rollout

### Stage P0 — Inventory and cleanup design (now, no DB required)

- Produce complete AST/search census of Prisma imports, `prisma.*` callsites, raw SQL, and Supabase alias consumers.
- Separate actual PrismaClient consumers from Supabase SDK consumers incorrectly named `prisma`.
- Identify all model names and query shapes currently expected by legacy services.
- Decide whether each callsite becomes Prisma repository, Supabase SDK, or SQL/RPC adapter.
- Do not install packages or alter runtime until repository and Node environment can run checks.

### Stage P1 — Bootstrap Prisma tooling (after B1/B2 schema baseline)

- Pin compatible `prisma` and `@prisma/client` versions.
- Add lockfile using the repository's chosen package manager.
- Add `prisma/schema.prisma` with explicit PostgreSQL datasource and generator.
- Use separate server-only connection configuration; never prefix database credentials with `NEXT_PUBLIC_`.
- Define one PrismaClient singleton with safe lifecycle, no eager module-load connection, and explicit pool/timeouts.
- Add `server-only` boundary or equivalent import guard.
- Generate client in CI and fail build if schema/client drift exists.

### Stage P2 — First vertical slice

- Implement Prisma-backed organization/project repositories only after canonical identity tables exist.
- Inputs are opaque server-issued actor/context values, not raw caller-supplied tenant IDs as authority.
- Add transaction tests for membership activation/revocation and project membership consistency.
- Add two-organization and two-project integration tests against independent Zoon Auth/Postgres.
- Keep service-role and privileged DB access on server only.

### Stage P3 — Domain expansion

Migrate agent catalogue and bindings, then workflow definitions/runs/tasks, then session state and memory, then customer connection metadata. Keep vector, Storage, Realtime, and connector-specific features behind purpose-built adapters.

## 8. Explicit non-actions

- No Prisma or @prisma/client dependency was added.
- No `schema.prisma` was created.
- No database URL, secret, environment file, or connection was changed.
- No SQL migration or live schema change was made.
- No existing Prisma or Supabase alias was modified.
- No tests, typecheck, lint, build, or workflow was run.
- No merge or deployment occurred.

## 9. Next step

A15-I42 should perform a complete Prisma/Supabase persistence callsite census and propose the exact migration map. Only after that should we remove the misleading `prisma` alias and introduce Prisma dependencies, with a verified local package-manager environment and the independent Zoon schema available.
