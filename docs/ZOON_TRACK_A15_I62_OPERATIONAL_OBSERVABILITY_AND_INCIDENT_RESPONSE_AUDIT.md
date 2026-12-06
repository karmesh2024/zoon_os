# Zoon Track A15 — I62 Operational Observability and Incident Response Audit

**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit class:** Read-only source and architecture audit  
**Status:** DOCUMENTED — runtime observability is not certified  
**Scope:** Correlation, execution traces, security audit, business history, metrics, alerting, health, failure outcomes, privacy and incident operations.

## 1. Executive decision

Zoon contains several observability contracts and implementation fragments, but they do not constitute one trustworthy, durable, tenant-isolated operational observability system. Existing code must be treated as legacy/prototype until it is reconciled with the independent Zoon identity, persistence and execution boundaries.

**Decision:** Define one provider-neutral observability contract, but do not introduce a new telemetry vendor, database schema migration, runtime dependency or live monitoring endpoint in this audit. Implement durable storage only after B1/B2, using the independent Zoon PostgreSQL project and server-derived ExecutionContext. Preserve fail-closed behavior for trace endpoints until ownership and authorization are implemented.

## 2. Evidence reviewed

Source files inspected on the Track A branch:

- `docs/P0_OBSERVABILITY_CONTRACT.md`
- `docs/P0_TRACE_PRIVACY_POLICY.md`
- `src/core/observability/trace-context.ts`
- `src/core/observability/trace-service.ts`
- `src/core/observability/audit-service.ts`
- `src/core/governance/observability-engine.ts`
- `src/core/monitoring/metrics.ts`
- `src/core/utils/logger.ts`
- `src/core/functions/tracing/logger.ts`
- `src/lib/auditLogger.ts`
- `src/app/api/zoon/trace/stream/route.ts`
- `src/app/api/admin/traces/route.ts`
- `package.json`

This was a source inspection through the repository connector. No local command, test, CI workflow, database query, runtime request or production monitor was executed.

## 3. Findings

### I62-F01 — Correlation contracts are duplicated and do not establish trusted provenance

- `trace-context.ts` defines request, trace, session, tenant and correlation IDs; its factory uses `Date.now()` and `Math.random()`.
- `observability-engine.ts` independently defines a nine-field correlation chain and another time/random ID generator.
- These IDs are useful correlation labels, not authentication, authorization, tenant proof, idempotency keys or cryptographic evidence.
- The legacy context accepts `tenantId` as a factory argument; that value must not be treated as an authorized tenant merely because it is present in a trace.
- The nine-layer contract is an architectural statement; no evidence in this review proves every ingress, queue, worker, connector and database operation carries and validates the same immutable context.

**Required:** one canonical server-created correlation context, with verified actor/workload identity and scope references; propagate trace IDs across boundaries but never derive authority from them. Use cryptographically strong random IDs where unpredictability is required; keep authorization and idempotency separate.

### I62-F02 — Trace persistence uses legacy persistence and can silently lose evidence

- `trace-service.ts` is marked `@ts-nocheck`, imports the generic `supabase` client, writes to `zoon_traces`, and catches/logs failures without returning a durable failure signal to the caller.
- It includes user/session identifiers, intent, model, cost and raw trace steps. The reviewed code does not establish tenant ownership, field-level minimization or a validated redaction boundary before persistence.
- `PipelineLogger` buffers logs in process memory and flushes them through the misleading `prisma` alias imported from `@/lib/supabase`; earlier I41/I47 findings establish that this alias is not a trustworthy Prisma persistence boundary.
- A process crash before flush loses buffered logs; a partial `Promise.all` failure can leave uncertain persistence.

**Required:** a server-only TraceRepository on the independent DB, explicit write result/health semantics, bounded buffering with durable outbox where appropriate, and no claim of complete trace when persistence is partial or unavailable.

### I62-F03 — Security audit and business activity are mixed with operational logging

- `audit-service.ts` writes generic details through the legacy Supabase client and swallows persistence failures.
- `src/lib/auditLogger.ts` has a broad audit taxonomy and recursive key-name redaction, but uses process-local batching and a timer; its batch is not a durable queue.
- Key-name redaction is insufficient for secrets or personal data embedded in arbitrary strings, nested arrays, encoded blobs or free-form error messages.
- Console logging may emit the entire audit entry object. The reviewed path does not prove a uniform redaction boundary for every sink.
- Business actions (e.g. order/payment changes) must not be conflated with security audit events or developer diagnostics.

**Required:** four separate event families:
1. Security audit: authentication, authorization, policy changes, privileged operations, key/credential lifecycle and revocation.
2. Business action history: approved business mutations and their evidence/actor/outcome.
3. Execution trace: workflow/node/task/agent/tool/connector lifecycle and causal links.
4. Metrics/telemetry: numeric aggregates, latency, counts, saturation and service health.

Each family needs distinct access policy, retention and integrity expectations.

### I62-F04 — Metrics and alerts are partial, legacy-bound and weakly observable

- `src/core/monitoring/metrics.ts` writes to legacy `routing_decisions` using a service-role client.
- Insert errors are deliberately swallowed; alert webhook errors are logged but not durably queued or acknowledged.
- Latency threshold defaults to 15 seconds, but no measured SLO, baseline, percentile distribution, alert ownership or incident runbook was verified. A hard-coded threshold is not an SLO.
- Failure logs include `errorMessage`; the reviewed path does not prove safe redaction before console or external webhook delivery.
- No verified metrics backend, tracing exporter, alert manager, dashboard provisioning or on-call integration was established by this inspection.

**Required:** vendor-neutral metrics/trace interfaces; measure first, set SLOs only from observed workload and user impact; alert on actionable symptoms and preserve delivery/acknowledgement state.

### I62-F05 — Fail-closed trace routes are a positive containment, not completed observability

- `/api/zoon/trace/stream` and `/api/admin/traces` currently return HTTP 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`.
- This prevents exposing trace history or live subscriptions before canonical actor, tenant/project ownership and action authorization exist.
- Do not reopen either route by merely adding a session ID or hiding the UI. Both history reads and live stream subscriptions require server-derived scope, explicit permission checks, bounded queries and adversarial route tests.

### I62-F06 — Privacy policy is documented but not proven end-to-end

- `P0_TRACE_PRIVACY_POLICY.md` defines viewer roles and redaction expectations, including customer prompt/payload separation.
- `P0_OBSERVABILITY_CONTRACT.md` states correlation and failure invariants.
- The existence of these documents does not prove every logger, trace writer, metric event, webhook and UI viewer enforces them.
- Developers must not receive customer raw prompts, ERP records, secrets or unrestricted trace payloads by default. Security auditors should receive the minimum necessary, redacted evidence—not plaintext secrets.

**Required:** classify fields before serialization; structured allowlisted event schemas; redact at the collection boundary; separate privileged audit access from developer diagnostics; test nested objects, arrays, strings, stack traces, headers and connector errors.

### I62-F07 — Failure outcomes and incident lifecycle are not represented consistently

- The current failure-injection harness stores idempotency results in an in-memory `Map`; it is not durable and cannot guarantee cross-process idempotency.
- Its simulated timeout/rollback wording can imply rollback or no external side effect without evidence that a remote system stopped or reversed the operation.
- I55 already found that a timeout can race with an external callback that continues. Therefore external side-effect outcomes must support `UNKNOWN` / `RECONCILIATION_REQUIRED`, not a false claim of rollback.
- No complete incident lifecycle was verified for detection, triage, containment, recovery, customer communication, evidence preservation and post-incident review.

**Required:** common failure taxonomy and incident state machine; preserve the last known durable checkpoint; distinguish internal transaction rollback from external side-effect compensation; reconcile uncertain connector outcomes before retry.

## 4. Target architecture decision

### 4.1 Canonical event envelope

Every durable event should carry only the fields appropriate to its event family, with a shared envelope:

- `event_id`: unique event identifier; deduplication key where applicable.
- `event_type`, `event_version`, `occurred_at`, `recorded_at`.
- `environment`, `service`, `component`, `region` where known.
- `trace_id`, `request_id`, `workflow_run_id`, `task_id`, `execution_id` where applicable.
- `organization_id`, `project_id`, `business_domain_id` only when derived from trusted server context and needed for isolation.
- `actor_type` and immutable actor/workload reference; never a caller-supplied identity treated as authority.
- `release_digest`, `policy_version`, `connector_version`, `model/provider version` where relevant and known.
- `outcome`, normalized `failure_code`, retryability and external-outcome certainty.
- `data_classification`, redaction version and source/provenance references.
- A small allowlisted `attributes` object; no arbitrary customer payload by default.

Trace IDs are correlation metadata, not security credentials. Event IDs are not proof of authorization. Do not place tokens, passwords, private keys, full headers, raw prompts or full ERP payloads in events.

### 4.2 Four distinct stores/contracts

| Plane | Purpose | Default access |
|---|---|---|
| Security audit | Who attempted/changed/authorized/revoked what | Security roles, narrowly scoped |
| Business history | Business mutation, approval, evidence and outcome | Customer roles according to business permissions |
| Execution trace | Causal path through runs, nodes, tasks, workers and connectors | Business summary vs developer diagnostics separated |
| Metrics/telemetry | Aggregated operational health and performance | Operators; avoid customer payloads and direct identifiers |

These may share an event envelope and infrastructure interfaces, but must not collapse into one unrestricted log table.

### 4.3 Storage and delivery

- PostgreSQL in the independent Zoon project is the durable source for security audit, business history and operational records that require transactional linkage.
- Critical business/security records should be written in the same transaction as the protected mutation or via a transactional outbox. Never silently swallow failure for a mandatory audit event.
- High-volume traces and metrics may later use a dedicated telemetry backend, selected after data residency, cost, exportability, access controls and retention are evaluated. Do not force all spans into PostgreSQL.
- Queue delivery must be bounded, retryable, deduplicated and observable; never claim delivery merely because an in-memory buffer accepted an event.
- Customer-side gateway telemetry should be outbound-only, minimize payloads, and continue to function safely during temporary control-plane disconnection.

### 4.4 Health and alert semantics

Define distinct states instead of one generic green indicator:
- `HEALTHY`: required dependency checks succeeded within the defined observation window.
- `DEGRADED`: service is operating with reduced capability or elevated errors.
- `UNAVAILABLE`: required capability cannot serve requests.
- `UNKNOWN`: no recent trustworthy evidence.
- `STALE`: last evidence exists but is older than the permitted freshness window.

Health endpoints must not reveal secrets, tenant data or internal infrastructure details to unauthenticated callers. Liveness and readiness are different: liveness asks whether the process is alive; readiness asks whether it can safely accept work.

Do not define numeric SLOs or alert thresholds in this audit. Establish them after representative load and operational baselines are measured. Alert ownership, severity, deduplication, suppression, acknowledgement and escalation must be explicit.

### 4.5 Incident lifecycle

Minimum incident states:
`DETECTED → TRIAGED → CONTAINED → RECOVERING → RESOLVED → REVIEWED`

An incident record should link affected service/release/policy, time window, scope, evidence references, actions and approvals, customer impact classification, recovery checkpoints and post-incident actions. Avoid copying raw customer content into the incident record.

## 5. Required task register additions

- OPS-01 — Canonical event envelope, event versioning and trusted correlation propagation.
- OPS-02 — Separate security audit, business history, execution trace and metrics contracts/access policies.
- OPS-03 — Redaction/classification allowlist and adversarial privacy test suite across every sink.
- OPS-04 — Durable audit/outbox and trace repository with explicit partial-write/failure semantics on independent Zoon DB.
- OPS-05 — Vendor-neutral metrics/tracing/alert interfaces; select providers only after cost, residency and portability review.
- OPS-06 — Health/readiness/freshness semantics, measured SLOs and actionable alert ownership.
- OPS-07 — Failure taxonomy, UNKNOWN external outcome, reconciliation and incident lifecycle/runbooks.
- OPS-08 — Secure trace history/live stream APIs with tenant ownership, role filtering, bounded access and adversarial tests.
- OPS-09 — Customer-side gateway observability, offline/reconnect state, revocation freshness and privacy-preserving relay telemetry.
- OPS-10 — Retention, deletion, legal hold, export and backup/restore evidence for each event family.

All tasks remain OPEN or BLOCKED pending implementation prerequisites. This audit does not close them.

## 6. Dependencies and sequencing

1. B0-03/B0-06: complete persistence, privileged write and legacy-client census.
2. ID-01/ID-03 and B0-04: canonical identity, authorization and RLS/grants.
3. B1/B2: user-approved independent Zoon project and schema/policies.
4. OPS-01 through OPS-04: implement minimal canonical event envelope and transactional durable records.
5. EX-01/EX-02/EX-04: connect trace/audit to durable workflow/task/approval lifecycle.
6. OPS-05/OPS-06: select and wire metrics/tracing/alert providers after measured needs.
7. OPS-07/OPS-08/OPS-09/OPS-10: incident operations, secured viewers, gateway telemetry and lifecycle controls.

## 7. Acceptance evidence required before completion

- Cross-tenant and cross-project trace access tests, including guessed IDs and unauthorized live subscriptions.
- Tests proving correlation IDs do not grant authority and cannot override server-derived tenant context.
- Tests for secret/PII/customer payload redaction across console, DB, webhook, exporter, UI and error paths.
- Tests for audit write failure, transaction rollback/outbox behavior, process crash, duplicate delivery and partial flush.
- Tests for external timeout where remote work continues, including UNKNOWN outcome and safe reconciliation before retry.
- Tests for worker/gateway disconnect, reconnect, stale health, revoked capability and missing telemetry.
- Load/volume/retention measurements before SLO or provider selection.
- Incident drill with preserved evidence, controlled containment, recovery and review.
- CI results and commit-linked evidence on the isolated Track A branch.

## 8. Explicit non-actions

- No code/runtime changes, dependency additions, migrations, SQL, database/project creation or provider configuration.
- No changes to Remony, Neon, production, protected branch, main, secrets or deployments.
- No tests, typecheck, lint, build, incident drill or live telemetry checks were executed.
- No claim that any existing observability component is production-ready.

**Conclusion:** Observability is a platform safety capability, not a logging utility. The existing code and documents provide useful starting points, but durable, tenant-safe, privacy-enforced observability remains unimplemented. B0 remains OPEN; B1 remains BLOCKED pending B0 closure and explicit user approval.
