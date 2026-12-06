# Zoon Track A15-I49 — Business Domain Persistence Reality and Production Readiness Audit

Date: 2026-12-06
Branch: security/track-a-zoon-independent-identity-2026-12-04
Base audited HEAD: 0ee63c57e8f5ab50a9e4d2116b799b691954ea8a

## Executive decision

The current Business Domain persistence path is a development/demo persistence adapter, not a production multi-user business service. It must not be represented as durable, tenant-safe, transactionally reliable Business Domain storage. The existing Supabase-named repository is not a database adapter: it stores one process-global in-memory payload. The HTTP persistence endpoint is intentionally fail-closed (503), so the browser's localStorage write is not synchronized to a shared durable backend.

Do not connect this feature to Remony. The production destination remains a new, independent Zoon backend and database, after B0 closure and explicit owner approval for B1.

## Evidence reviewed

- src/services/business-domain-service.ts
- src/services/business-domain-repository.ts
- src/services/supabase-business-domain-repository.ts
- src/app/api/business-domains/route.ts
- src/services/__tests__/business-domain-repository.test.ts
- src/core/phase2/supabase-agent-registry.ts
- src/lib/supabase.ts
- src/lib/supabase/admin.ts
- src/lib/supabaseAdmin.ts

This is a targeted file review, not a complete AST/import-graph census. The local persistence scanner and full test/build/typecheck suite have not been run.

## Findings

### I49-01 — BusinessDomainService boots with JSON persistence by default

BusinessDomainService statically initializes its repository as JsonBusinessDomainRepository, loads a StorePayload into process-local Maps, and persists mutations back through that repository. This makes the default behavior dependent on runtime context:
- Browser: localStorage key zoon_business_canonical_store.
- Server: JSON file at ZOON_STORE_PATH or data/business-canonical-store.json.

The browser and server therefore do not inherently share one canonical store. A user's browser-local copy is not a company-wide source of truth.

### I49-02 — Browser-to-server persistence is currently disconnected

JsonBusinessDomainRepository.save writes localStorage and then issues POST /api/business-domains asynchronously. The API route currently returns 503 ZOON_CANONICAL_AUTHORITY_REQUIRED for both GET and POST. The fetch failure is swallowed. Consequently, the browser can display a successful local mutation even though no server-side shared durable write occurred.

### I49-03 — Server JSON persistence has no safe multi-writer protocol

The server adapter reads and writes a whole JSON document using synchronous filesystem operations. It does not use a database transaction, row-level locking, compare-and-swap/version check, append-only event log, or atomic temp-file-and-rename protocol. Concurrent writers can overwrite one another. The save method catches and logs failures rather than returning a durable-write result to the caller; callers may continue as though persistence succeeded.

The repository's executeTransaction deep-clones a payload and saves after the callback, but that is not an ACID database transaction and does not provide cross-process concurrency control. Its rollback guarantee is limited to not calling save when the callback throws.

### I49-04 — SupabaseBusinessDomainRepository is not backed by Supabase

The class stores data in static globalStorage in process memory. Its default tenant is cmp-alnoor-hospital, and setTenantContext mutates a repository instance's tenant selector. The comments describe RLS simulation, but no Supabase client, SQL query, Postgres transaction, or database RLS policy is invoked. Process restart loses this data. Different server instances have different in-memory copies.

The class must not be treated as a production Supabase adapter or as proof of tenant isolation.

### I49-05 — Seed/demo state can look like live customer data

BusinessDomainService seeds fixed sample company/domain/actor identifiers and demo HR/procurement content when the store is empty or incomplete. This can make a UI appear populated and functional without representing a persisted, authenticated customer's actual data. The UI must clearly distinguish DEMO/SAMPLE from customer-owned live records.

### I49-06 — Generic Supabase imports remain an unsafe ambiguity for Zoon

supabase-agent-registry imports the generic src/lib/supabase module and defaults to supabaseAdmin || supabase. It queries all active zoon_agents without a database tenant predicate and filters in application memory using caller-provided TenantContext. Empty allowed_tenant_scopes become default_tenant, and default_tenant is accepted as a match for any requested tenant. This is not a trustworthy authorization boundary.

src/lib/supabase.ts exports supabaseAdmin = supabaseServiceRole || supabase and also exports a misleading prisma alias pointing to the Supabase client. src/lib/supabase/admin.ts and src/lib/supabaseAdmin.ts retain generic environment fallbacks/legacy privileged-client construction. Do not reuse these generic clients for the independent Zoon Business Domain backend without a separately reviewed Zoon-only client boundary.

### I49-07 — Existing repository tests do not establish production persistence

The JSON repository unit tests exercise file-backed behavior and callback rollback semantics. They do not prove cross-user browser/server synchronization, multi-process concurrency, database ACID transactions, RLS, independent tenant isolation, crash recovery, backup/restore, or real Supabase persistence. No claim is made that these tests were executed during this audit.

## Real-world operational impact

For a company with multiple staff and devices:
- A change made in one browser may exist only in that browser's localStorage.
- Another staff member or desktop installation may see stale or entirely different state.
- A server restart clears the in-memory "Supabase" repository.
- Two concurrent JSON writers can lose one writer's update.
- A failed persistence request can be invisible to the user because the request failure is swallowed.
- Audit, approvals, policy versions, evidence provenance, and automation history cannot be trusted as durable business records.

These are blockers for production use, not merely performance limitations.

## Required target behavior

1. Business Domain UI must read and write through authenticated server APIs only; browser localStorage may hold disposable UI preferences/cache, never canonical business records.
2. The server must derive immutable organization/project/tenant scope from verified Zoon identity and canonical membership, not caller-supplied tenant/company IDs.
3. Use a real PostgreSQL-backed repository on the independent Zoon database. Keep business entities, approvals, evidence, policies, process definitions/versions, automation definitions, run records, and audit events durable and scoped.
4. Use database transactions for multi-record business operations; enforce unique constraints, foreign keys, optimistic version checks where appropriate, and idempotency keys for retried commands.
5. Enforce tenant scope in every repository query and database policy. Do not rely on in-memory filtering or a mutable tenant selector.
6. Separate business configuration from execution state: definitions/policies/process versions belong to Business Domain control data; workflow runs/tasks/leases/events belong to the execution data plane.
7. Keep external customer-system records in customer systems where appropriate; Zoon stores connector metadata, mappings, references, execution state, and authorized evidence rather than copying all customer data by default.
8. Make UI states explicit: DEMO, LOCAL_DRAFT, SAVING, SAVED, SAVE_FAILED, and LIVE. Never show a successful save until the server confirms commit.
9. Add acceptance tests for two organizations/two projects, two concurrent updates, retry/idempotency, server restart, two app instances, denied cross-tenant reads/writes, audit history, and backup/restore.

## Recommended implementation sequence

- Keep JSON/localStorage only as an explicitly labeled local demo adapter; do not silently use it as the default production service.
- During B0, finish the identity/authorization and repository dependency contracts; keep the Business Domain API fail-closed.
- After B0 evidence is complete and the owner explicitly approves B1, create the independent Zoon Supabase/Postgres project.
- In B2, add reviewed SQL migrations for the canonical Business Domain schema, indexes, constraints, grants, and RLS; validate with real two-tenant tests.
- In B3, implement a server-only Postgres repository and API routes; switch production composition to it. Retain JSON only for demo/test use behind an explicit environment mode.
- Do not apply migrations to Remony, and do not reuse Remony connection details.

## Scope and verification status

This commit is documentation-only. No runtime source, package dependency, SQL migration, database, Supabase project, environment variable, credential, saved connection, Neon test setup, or deployment was changed. No local scanner, test suite, typecheck, lint, build, or CI workflow was executed. B0 remains OPEN.
