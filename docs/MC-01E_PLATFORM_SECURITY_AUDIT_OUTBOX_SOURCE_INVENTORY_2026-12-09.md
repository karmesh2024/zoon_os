# MC-01E — Platform Security Audit, Transaction and Outbox Asset Inventory

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** SCOPED SOURCE INVENTORY / DESIGN DECISIONS — no schema or runtime mutation  
**Depends on:** MC-01A/A2 runtime identity evidence; MC-01B operator authority model; MC-01D assignment lifecycle

## 1. Scope and evidence boundary

This review inspected the current branch's:
- `src/lib/auditLogger.ts` and `src/lib/logger-safe.ts`;
- `src/core/observability/audit-service.ts`;
- `src/core/governance/field-audit-ledger.ts`;
- `src/lib/transactionWrapper.ts`;
- `src/core/security/execution-context-contract.ts`, `policy-evaluator.ts`, `secret-vault-engine.ts`;
- the complete checked-in `supabase/migrations` directory listing available on this branch;
- source paths under `src/app`, `src/core`, `src/lib`, `src/services`, and `src/tests` whose names indicate audit, event, transaction, command, session, MFA/assurance, outbox or idempotency concerns.

This is a scoped source inventory, not proof that no additional implementation exists in uninspected packages, deployment configuration, external identity-provider settings, or the live database. The checked-in migration directory currently lists the seven identity/platform migrations plus two knowledge-vault scripts; none of the listed files is an operator audit/outbox migration.

## 2. Existing assets — useful ideas, not accepted authority

### 2.1 `src/lib/auditLogger.ts`

**Reusable ideas:** event/action vocabulary, entity categories, severity levels, timestamps, success/failure distinction, and an explicit sanitization concern.

**Not suitable as the platform security ledger:**
- keeps a process-local batch and uses a timer for flushing;
- the database persistence method only logs a message and does not persist records;
- file persistence also only logs a message;
- remote delivery is optional and uses a configured endpoint/token pattern unrelated to canonical platform authority;
- query returns an empty array and statistics cover only the in-memory batch;
- no append-only guarantee, transactional coupling, actor provenance contract, or tamper-evidence.

Disposition: retain vocabulary selectively; do not connect this class to Platform Operator mutations.

### 2.2 `src/lib/logger-safe.ts`

**Reusable ideas:** centralized structured log levels, a single logger facade, and an explicit redaction intent.

**Not an audit authority:**
- storage is browser `localStorage`, bounded to the latest 1,000 records and user-clearable;
- remote delivery is best-effort and swallows failures;
- no durable server-side write, immutable history, transactional coupling, or canonical actor/scope resolution;
- recursive redaction is key-name based and cannot guarantee removal of secrets or PII embedded in arbitrary strings/arrays.

Disposition: keep as diagnostic/application logging only after separate hardening; never use it as proof that a privileged action was durably audited.

### 2.3 `src/core/observability/audit-service.ts`

The legacy `ZoonAuditService` writes to `zoon_audit_logs` through the generic `supabase` client and catches/logs persistence failures without propagating them. It accepts caller-provided `userId`, agent name and arbitrary details.

Disposition: useful historical event categories only. It is not suitable for platform operator authority, and must not be pointed at the independent identity database as-is. It has no demonstrated subject binding, immutable event contract, append-only enforcement, or fail-closed mutation integration.

### 2.4 `src/core/governance/field-audit-ledger.ts`

**Potentially valuable ideas:** explicit evidence records, trace/binding correlation, read-back verification, and an acknowledgement that returned objects are not persisted evidence.

**Critical mismatches for platform security:**
- records include `raw_prompt` and broad telemetry; this is not a safe default for operator audit;
- identity fields can encode tenant/org/role claims from historical metadata paths, including fallback sources that are not canonical authority;
- storage combines process memory, a local JSONL file and a generic `supabaseAdmin || supabase` client;
- disk/database failures are swallowed and `persistAuditRecord` still returns `true`;
- database read-back uses `select('*')`;
- tenant read-back only scans the process-local map and is not a durable tenant-scoped database query;
- the file path is process-local and does not provide shared multi-instance durability.

Disposition: preserve the evidence/correlation concept and selected non-sensitive telemetry fields only. Do not reuse this record shape or persistence adapter for platform operators.

### 2.5 `src/lib/transactionWrapper.ts`

The name suggests a transaction boundary, but the implementation wraps an arbitrary callback with retries and an audit-service call; it does not open or own a database transaction.

Observed hazards:
- audit start failure is swallowed and the protected operation continues;
- success/failure audit is outside the operation's database transaction;
- timeout uses `Promise.race` and does not cancel the underlying operation;
- retries can repeat a partially completed or non-idempotent operation;
- success logging serializes the operation result into audit metadata;
- `withParallelTransaction` uses `Promise.all`, not a database transaction.

Disposition: do not use for operator commands or describe it as transactional. A future transaction unit must own the database connection/transaction, command idempotency, authorization re-check, audit insert and outbox insert atomically.

## 3. Security primitives worth retaining

- `src/core/security/execution-context-contract.ts` explicitly says a TypeScript brand is not runtime authentication and that request/header/cookie/worker data must not be cast into trusted execution context. This is a strong boundary statement to preserve. It is not yet proof of an issuing runtime authority factory.
- `src/core/security/secret-vault-engine.ts` is deliberately disabled and directs callers to a provider-neutral secret provider. Keep this fail-closed behavior; do not reactivate the legacy in-memory vault.
- `src/core/security/policy-evaluator.ts` contains reusable deny/allow policy vocabulary for agent tool execution, but its role/tool allowlists and caller-supplied assignment arrays are not the platform operator permission catalogue. Do not reuse it as a substitute for exact `PLATFORM` permission checks.
- `src/core/mother-core/sovereign-authority-engine.ts` captures the useful separation of commercial state from security state, with security revocation overriding commercial activity. This is an entitlement/runtime decision model, not an operator identity, MFA, or audit implementation.

## 4. Missing or unproven platform controls

Within the inspected source and migration inventory, no complete implementation was established for:
1. append-only platform operator/security audit events;
2. a transactional outbox coupled to operator state changes;
3. idempotent operator commands with durable request keys and replay semantics;
4. provider-verified MFA/step-up assurance evidence consumed by a server-side command;
5. dual-control approval records with no self-approval and explicit second approver;
6. operator session enumeration and reliable session termination/revocation;
7. commit-time revalidation of actor status, permission, grant ceiling, approval and step-up;
8. immutable/versioned role-permission policy changes and deterministic impact on existing assignments.

This is an evidence gap in the inspected scope, not a claim about external provider configuration.

## 5. Target design decisions

### 5.1 Separate three telemetry classes

- **Application diagnostics:** logs, traces, metrics and redacted error context. Best effort is acceptable; never authoritative.
- **Operational/business evidence:** workflow, task, connector and customer-operation evidence, scoped to the owning organization/tenant and governed by customer data policies.
- **Platform security audit:** privileged operator and platform-governance actions. Server-authored, append-only, minimum necessary metadata, canonical actor, exact target/scope, outcome, reason, correlation and approval/step-up references. No raw prompt, token, secret, arbitrary request body or full operation result.

### 5.2 Atomic command boundary

A future privileged command should execute in one database transaction:
1. resolve the verified Auth subject and canonical active platform user;
2. re-check exact permission, actor status, role grant ceiling and target constraints at commit time;
3. validate required fresh provider assurance and independent approval;
4. claim a durable idempotency key scoped to actor + command;
5. apply the state transition;
6. append the immutable audit event;
7. append the outbox event;
8. commit all or none.

External effects are dispatched asynchronously from the outbox with at-least-once delivery and idempotent consumers. The outbox is not a replacement for the audit record; they have different retention and processing semantics.

### 5.3 Audit event minimum contract

Proposed event fields (final schema remains subject to migration review):
- immutable event ID and server timestamp;
- actor canonical user ID and verified Auth subject reference (avoid raw credentials);
- action/command key and schema version;
- target type + canonical target ID;
- authority scope and exact permission used;
- before/after state hashes or narrowly selected non-sensitive state summary;
- outcome and stable reason code;
- request/idempotency key and correlation/trace ID;
- step-up assurance reference/time and approval/second-approver reference when required;
- source channel (Mother Core UI/API/system) and controlled client metadata;
- policy/role-permission version.

Enforce append-only behavior with database privileges and/or trigger policy; application conventions alone are insufficient. Restrict reads by exact platform permission and record access to sensitive audit views.

### 5.4 Outbox minimum contract

- stable event ID, event type/version, aggregate type/ID, aggregate version;
- transactionally written payload containing references rather than secrets/PII;
- created/available timestamps, attempts, lease owner/expiry, processed timestamp;
- bounded retry and dead-letter/poison handling;
- idempotent consumer key and delivery history;
- no browser or worker can self-assert a trusted actor from outbox payload data.

Do not create a generic distributed event bus or microservices architecture for this. A PostgreSQL outbox within the existing modular monolith is the preferred initial design.

## 6. Implementation sequence and gates

1. **MC-01A/A2:** first prove the actual local application database principal, membership/grants and subject-bound RLS. Do not implement privileged reads/mutations while this is unresolved.
2. **MC-01E-1:** complete live/source inventory and decide the audit/outbox schema, retention, access permissions, privacy classification and role-permission versioning.
3. **MC-01E-2:** implement audit + outbox persistence and transaction tests in an isolated migration/test database; no production schema changes until separately approved.
4. **MC-01E-3:** implement command idempotency, step-up and dual-control verification; adversarial tests must prove failure is atomic.
5. **MC-01C follow-through:** implement the read-only operator roster and security/audit read views after A2 and the read-authority policy are accepted.
6. **MC-01D follow-through:** implement grant/revoke/suspend/reactivate only after the lifecycle schema and controls pass tests.
7. Connect the Mother Core UI only to the authorized APIs; never show demo fallbacks as live platform evidence.

## 7. Acceptance tests

- audit insert failure rolls back the protected state change;
- outbox insert failure rolls back the protected state change;
- repeated idempotency key returns the original command result without duplicate mutation/event;
- concurrent duplicate commands serialize safely;
- timeout/connection loss does not trigger unsafe blind replay;
- forged actor, subject, permission, MFA, approval, tenant or target scope is rejected;
- stale or insufficient assurance is rejected;
- self-approval and missing second approval are rejected;
- suspended/expired/revoked operator cannot mutate;
- role grant ceiling and `platform.users.manage` vs `platform.roles.manage` separation are enforced;
- audit records cannot be updated/deleted by the runtime principal;
- outbox consumers are safe under duplicate delivery;
- audit reads are permission-gated and do not leak secrets/PII;
- no legacy logger or Supabase fallback can satisfy the platform audit requirement.

## 8. Status and non-actions

- **DOCUMENTED:** scoped source inventory and target contract in this file.
- No database schema or migration was created/applied.
- No DDL, DML, GRANT, REVOKE, Auth mutation, or live database query was performed in this review.
- No secret values were read.
- No Remony or Neon access occurred.
- No local test, typecheck, lint or build was run.
- No merge or deployment occurred.

**Conclusion:** Zoon has historical logging, telemetry and evidence ideas worth retaining, but none of the inspected audit implementations is an acceptable platform security audit ledger. The correct decision is to preserve selected vocabulary/correlation concepts and replace the persistence and transaction boundary with a server-authored, append-only audit plus PostgreSQL transactional outbox inside the modular monolith.
