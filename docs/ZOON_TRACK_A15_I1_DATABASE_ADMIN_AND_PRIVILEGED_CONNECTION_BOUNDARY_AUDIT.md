# ZOON Track A15-I1 — Database Administration API and Privileged Connection Boundary Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inspected commit:** `3e02d9067069b65941048a3da4c8308b9482a27d`  
**Status:** Read-only source audit; design/remediation evidence only  
**Scope:** Database query, catalog, saved connections, connector test, DSN resolver, PostgreSQL adapter, generic Supabase client exports.

## Executive summary

The inspected database-administration routes do not show a mandatory verified-user / organization-membership / project-membership authorization boundary before using privileged database access or opening a caller-influenced database connection. Several routes accept project, organization, connection, or DSN values from the request and then use server-side credentials. This is a high-impact trust-boundary defect in the inspected code paths. It is not a live exploit finding: no endpoint was invoked, no network target was probed, and no database query was executed during this audit.

## Findings

### DBAPI-01 — Query endpoint has no visible authentication or authorization gate
**Severity:** Critical  
**Evidence:** `src/app/api/admin/database/query/route.ts`, `POST`  
The handler parses caller-supplied `customUrl`, `sql`, parameters and limit, then creates a database adapter and calls `executeReadOnly`. No verified principal, organization membership, project membership, connection ownership, permission check, or tenant-scope enforcement is visible in this handler. The header comment mentions `allowed_entity_scopes`, but the inspected implementation does not read or enforce it.

### DBAPI-02 — Read-only SQL enforcement is lexical and incomplete
**Severity:** High  
**Evidence:** `src/core/database/adapters/postgres-adapter.ts`, `executeReadOnly`  
The adapter checks that normalized SQL starts with `select` and rejects a list of forbidden substrings. This is not a SQL parser and does not establish a read-only transaction or a database role restricted to reads. PostgreSQL `SELECT ... INTO` can create a table while beginning with SELECT and is not rejected by the current forbidden-word list. Other side-effecting functions may also be callable depending on the target database role and grants. Therefore the implementation does not prove the advertised read-only guarantee. No exploit was executed.

### DBAPI-03 — Caller-controlled DSN creates an SSRF / internal-service reachability risk
**Severity:** Critical  
**Evidence:** `src/app/api/admin/database/query/route.ts`; `src/lib/database/resolve-server-dsn.ts`; `src/app/api/admin/database/connectors/test/route.ts`; `src/core/database/adapters/connection-factory.ts`  
The query endpoint accepts `customUrl` directly. The resolver returns a non-empty explicit `customUrl` without destination validation. The connector-test and catalog paths also pass the resolved DSN to a server-side PostgreSQL client. No hostname/IP allowlist, DNS-rebinding defense, private/link-local/loopback address rejection, or egress policy is visible in the inspected application code. If infrastructure egress controls do not block such destinations, this can be abused to make the server initiate connections to internal or unintended PostgreSQL services. This is a code-evidence risk, not a proven reachable exploit; infrastructure controls were not inspected.

### DBAPI-04 — Connector test reveals metadata from arbitrary caller-selected connection
**Severity:** High  
**Evidence:** `src/app/api/admin/database/connectors/test/route.ts`, `POST`  
The handler accepts `connectionId` and `customUrl`, resolves a DSN, connects, reads the PostgreSQL catalog and approximate row counts, and returns table names and fields. No visible authentication, connection ownership, tenant scope, or permission check precedes this operation.

### DBAPI-05 — Saved connection list relies on caller-provided project scope
**Severity:** High  
**Evidence:** `src/app/api/admin/database/connections/route.ts`, `GET`  
The route reads all connection records using `supabaseServiceRole`, then optionally filters using query/header `projectId`. The inspected route does not verify that the authenticated actor belongs to that project. When no project is supplied, the initial service-role query is unscoped. Sanitizing DSN/password fields from the response is positive but does not replace authorization.

### DBAPI-06 — Saved connection create/update trusts caller project and organization identifiers
**Severity:** Critical  
**Evidence:** `src/app/api/admin/database/connections/route.ts`, `POST`  
The route derives project and organization IDs from request body or headers, performs a limited cross-project comparison against the existing row, then uses service-role `upsert`. No verified actor or canonical membership proof is visible. The project ownership helper used here is not a substitute for verified request identity and server-derived membership. The uniqueness/conflict target is `connection_id`, so a globally colliding connection ID also deserves explicit scope design and review.

### DBAPI-07 — Delete saved connection has no visible owner or permission check
**Severity:** Critical  
**Evidence:** `src/app/api/admin/database/connections/route.ts`, `DELETE`  
The handler deletes by caller-supplied `connectionId` using service-role access. No authenticated actor, project/organization scope, ownership check, or delete permission check is visible.

### DBAPI-08 — Catalog metadata mutation has no visible authorization boundary
**Severity:** High  
**Evidence:** `src/app/api/admin/database/catalog/route.ts`, `POST`  
The route upserts metadata into `zoon_database_catalog_metadata` using service-role access. The inspected handler validates shape but does not verify actor identity, project membership, connection scope, or metadata-edit permission.

### DBAPI-09 — Generic Supabase client aliases can silently elevate callers to service role
**Severity:** Critical architectural risk  
**Evidence:** `src/lib/supabase/base.ts`; `src/lib/supabase.ts`  
The generic base client reads generic `NEXT_PUBLIC_SUPABASE_URL` and anon key, and its service-role key falls back from `SUPABASE_SERVICE_ROLE_KEY` to `ZOON_SUPABASE_SERVICE_ROLE_KEY`. The exported `supabaseAdmin` and `prisma` aliases resolve to `supabaseServiceRole || supabase`. `getTenantClient(jwt)` ignores its JWT argument and returns the shared anon client. This makes privilege intent ambiguous and risks accidental Remony/Zoon configuration coupling. The dedicated Zoon-specific client introduced in A1 does not neutralize these generic exports for code that still imports them.

### DBAPI-10 — TLS certificate validation is disabled for PostgreSQL connections
**Severity:** High  
**Evidence:** `src/core/database/adapters/postgres-adapter.ts`, constructor  
The PostgreSQL client is configured with `ssl: { rejectUnauthorized: false }`. This encrypts transport but disables server certificate validation, weakening protection against active interception or endpoint impersonation. Production connector policy should require certificate verification and explicit trusted CA configuration where needed.

### DBAPI-11 — Query route may not disconnect adapter on errors
**Severity:** Medium  
**Evidence:** `src/app/api/admin/database/query/route.ts`, `POST`  
The adapter is disconnected only after successful execution. An exception after connection may bypass cleanup. Use a `finally` block and bounded query/statement timeouts.

### DBAPI-12 — UI engine support overstates implemented database adapters
**Severity:** Low / product correctness  
**Evidence:** `src/core/database/adapters/connection-factory.ts`  
Only PostgreSQL is implemented. MySQL, MSSQL and Oracle explicitly throw “planned” errors. This is not itself an authorization vulnerability, but the UI must not present planned engines as operational.

## Required remediation before B0 can close

1. Put a shared server-only request guard at every admin/database route: verify Supabase JWT with the independent Zoon Auth project, derive actor from verified identity, load canonical organization/project membership, and authorize a named permission for the exact resource and operation.
2. Never accept actor, role, organization, project, tenant, or connection ownership as authority from body/query/header. Client IDs may be selectors only after server-side membership validation.
3. Remove arbitrary DSN input from general-purpose endpoints. Use an opaque connection ID resolved only after authorization; for initial onboarding, use a separate privileged connection-registration workflow with explicit operator approval.
4. Apply destination policy to any outbound connector: strict hostname allowlist, DNS resolution and IP-range checks at connect time, block loopback/private/link-local/metadata ranges unless explicitly approved, defend against DNS rebinding, and enforce network egress restrictions outside the app.
5. Enforce read-only at the database layer using a dedicated least-privilege role and read-only transactions; use a proper SQL parser/statement allowlist if arbitrary SQL remains a product requirement. Reject multi-statement input and side-effecting functions; do not rely on substring scanning.
6. Set PostgreSQL TLS certificate validation on; configure trusted CA rather than `rejectUnauthorized: false`.
7. Split generic Supabase clients into explicit anon/user-scoped and server-only service-role modules. Remove fallback aliases that can silently return a service-role client. A JWT parameter must actually be applied or the API removed.
8. Scope connection records by organization and project with composite keys/constraints and RLS; never globally upsert/delete on a user-chosen `connection_id`.
9. Ensure all adapter connections close in `finally`; set connection, statement, and result-size limits; redact errors that may reveal hostnames or connection details.
10. Add integration tests with real authenticated JWTs and two organizations/projects. Verify cross-tenant read/write denial, missing auth denial, forged header/body scope denial, unauthorized connection-ID denial, DSN destination rejection, SELECT INTO denial, side-effecting SQL denial, TLS validation, and cleanup after errors.

## B0 architecture consequences

- Treat the current database connector/admin routes as **untrusted legacy surfaces**. Do not connect the new independent Zoon database to these routes until their authorization and connection-broker redesign is complete.
- The new Zoon database must have its own Supabase project, Auth, schema, RLS and server-only service-role secret. No generic Remony fallback.
- Store connection metadata and secret references separately. Never persist raw DSNs in broadly readable tables; resolve credentials only in a server-side broker after permission checks.
- Use canonical organization/project membership tables and server-derived scope. Do not use `user_metadata` or caller-supplied role/scope as authorization evidence.
- The database onboarding UX should create a pending connection request; a trusted server operator or narrowly authorized project administrator validates and activates it.

## Confidence and limitations

- Findings above are based on source inspection at the stated commit.
- No endpoint was invoked, no SQL was run, no external host was contacted, and no live exploit was attempted.
- Supabase remote RLS, deployment firewall/egress controls, reverse-proxy authentication, and infrastructure network policy were not inspected. Their possible existence may mitigate reachability but cannot be assumed from this repository evidence.
- No source code, database, secrets, environment variables, branch merge, deployment, tests, or build were changed/run as part of this audit.
