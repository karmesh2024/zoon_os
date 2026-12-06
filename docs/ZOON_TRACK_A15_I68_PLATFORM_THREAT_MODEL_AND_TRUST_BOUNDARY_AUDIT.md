# Zoon Track A15 — I68 Platform Threat Model and Trust Boundary Audit

**Status:** DOCUMENTED — read-only threat-model audit  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Date:** 2026-12-06  
**Program gate:** B0 OPEN; B1 BLOCKED pending B0 closure and explicit user approval.

## 1. Executive decision

Zoon has several useful security contracts and fail-closed modules, but the inspected repository also contains legacy/demo security paths that are not production trust anchors. The highest-risk theme is **authority confusion**: code may accept caller-provided tenant/approval/device/connector values, process-local Maps may act as policy or revocation state, and test/demo credentials or default webhook behavior exist in source.

The canonical `ExecutionContext` contract explicitly states that its TypeScript brand is not runtime authentication and that only a future server-side authority factory may issue it. This is the correct direction, but it also documents a critical remaining dependency: production identity/membership/policy authority must be implemented and proven before enabling privileged execution.

**Decision:** establish a single server-side trust architecture: canonical identity -> membership -> entitlement -> capability policy -> scoped workload grant -> isolated execution -> customer-side connector gateway -> durable audit/usage. Every boundary must authenticate the caller, authorize the exact resource/action, constrain egress, and record evidence. UI, Desktop, Agent, Worker, connector and webhook payloads are untrusted inputs, never authority sources.

## 2. Scope and inspected evidence

Read-only inspection on Track A:
- `src/core/security/execution-context-contract.ts`
- `src/core/security/credential-broker-service.ts`
- `src/core/security/credential-proxy-integration.ts`
- `src/core/desktop/desktop-sandbox-engine.ts`
- `src/core/developer-platform/sandbox-isolation-engine.ts`
- `src/core/security/agent-delegation-pipeline.ts`
- `src/core/evals/eval-worker.ts`
- `src/core/mother-core/sovereign-authority-engine.ts`
- `src/core/memory/context-injector.ts`
- `src/core/phase2/tenant-guard.ts`
- `src/core/webhooks/security.ts`
- `src/services/connector-runtime-validator.ts`
- Prior I46-I67 reports and central task register for cross-domain dependencies.

No code, DB, secret, environment, external system, provider, CI, deployment or runtime was changed. No tests/typecheck/build or penetration test was executed. The audit does not assert exploitability of every legacy module; it records concrete source-level trust-boundary weaknesses and required proof.

## 3. Crown jewels and security objectives

1. Customer business records, ERP data, files, memory, embeddings and knowledge graph.
2. Identity sessions, membership records, authorization decisions and service-role credentials.
3. Customer connector credentials, API tokens, certificates and signing keys.
4. Agent/Workflow/Swarm definitions, immutable releases, prompts, tool schemas and artifacts.
5. Execution authority, approvals, queue tasks, worker leases, results and side-effect evidence.
6. Tenant budgets, credit ledger, provider credentials, model prompts and usage records.
7. Audit trails, provenance, backup sets, recovery keys and deletion evidence.
8. Desktop workspace, local caches, device identity and customer-side Gateway.

Security goals: confidentiality, integrity, availability, tenant isolation, least privilege, non-repudiation where appropriate, data sovereignty, recoverability, safe revocation and financial integrity.

## 4. Trust zones and boundaries

- **Z0 External/untrusted:** browser, public internet, customer ERP, third-party AI/payment providers, webhooks, uploaded files and user prompts.
- **Z1 Client devices:** Developer Desktop, Business Desktop, browsers, local agent tooling. Device possession is not user identity or tenant authorization.
- **Z2 Public API ingress:** validates session/token, schema, rate limits, request size, origin/CSRF where applicable; derives identity and correlation.
- **Z3 Mother Core Control Plane:** canonical identity, organization/project membership, subscription, entitlements, approvals, policy, release trust and revocation.
- **Z4 Execution Plane:** queue, workers, runtime, sandbox, model gateway and tool execution. Workload identity is separate from human identity.
- **Z5 Customer Data Plane:** customer-side gateway and ERP/CRM/HR/finance systems. Customer credentials remain in customer-controlled custody where feasible.
- **Z6 Data stores:** independent Zoon PostgreSQL, Storage, vector/search, caches, logs and backups. Each store needs tenant scope, retention and restore controls.
- **Z7 Third-party services:** AI models, payment, telemetry, email and artifact distribution. Every egress is a separate disclosure and authorization decision.

No trust zone inherits authority merely because traffic originated inside another zone. Desktop UI is not a privileged backend. Worker payload is not proof of workload identity. A connector's registered URL is not proof that its destination is safe.

## 5. Findings

### I68-F01 — Canonical ExecutionContext is a contract, not an issuer
The type explicitly says its unique-symbol brand is compile-time only and does not authenticate or authorize. The server-only authority factory remains a prerequisite. Any path that casts request JSON, headers, cookies, worker payloads or legacy TenantContext into this type would bypass the intended boundary.

### I68-F02 — Legacy credential broker contains demo trust state and embedded sample credential material
The inspected broker seeds a default certified connector and demo secret into a process-local vault, stores grants/connectors/revocations/audit in Maps, and accepts caller-supplied subject, tenant, deployment, approval and license status in its PDP input. These are not production authority sources. Treat all such fixtures as non-production and remove/replace before production enablement; rotate any real credential if one was ever substituted.

### I68-F03 — Credential proxy trusts caller-supplied approval and identity selectors
The proxy receives tenantId, agentId and connectionOwnerApproved as method parameters, then uses them in the broker decision. No canonical ExecutionContext or durable approval lookup is visible in this path. A boolean supplied by caller must never constitute owner approval.

### I68-F04 — Connector registration lacks demonstrated destination/SSRF enforcement
The proxy stores endpointUrl and later returns it as targetEndpoint. The inspected registration path only screens the vault reference for a few credential-like patterns; it does not prove URL canonicalization, scheme/host allowlisting, DNS/IP rebinding defenses, private/link-local/metadata address blocking, redirect control, TLS identity pinning or per-operation egress constraints. Customer connector traffic must be mediated by a controlled gateway with egress policy.

### I68-F05 — Webhook verification has a default secret and development bypass
Webhook security falls back to a source-defined default secret and returns true in development without validating a signature. The production path uses HMAC/timingSafeEqual but does not show timestamp tolerance, replay/idempotency protection, secret rotation/versioning, per-endpoint secret lookup or raw-body canonicalization. A dev bypass must not be reachable in any deployed environment.

### I68-F06 — Tenant guard validates shape, not provenance
`withTenantGuard` checks tenant_id and company_id presence; `assertTenantOwnership` compares IDs. This is useful defense-in-depth but cannot prove who issued TenantContext or whether membership is current. Only a canonical server-created context may reach repositories.

### I68-F07 — Desktop sandbox is an application-level gate, not demonstrated OS isolation
Desktop sandbox checks a device entitlement bridge and loads a local workspace, but the inspected contract alone does not prove OS process/container isolation, filesystem/network syscall restrictions, secret isolation, resource limits, tamper resistance or remote revocation during offline execution. It must be treated as a development simulation until native isolation evidence exists.

### I68-F08 — Process-local state undermines revocation and multi-instance consistency
Credential grants, connector registry, revocations, proxy endpoints and several other security states are stored in Maps/Sets. Restart or horizontal scaling can lose or diverge state. Production grants, approval, revocation and audit must be durable and atomically checked, with bounded token lifetime and revocation propagation.

### I68-F09 — Service-role memory access increases blast radius
The memory context injector creates a service-role Supabase client and performs direct graph reads with user_id filters alongside scoped clients. Even when filters exist, service-role bypasses RLS and correctness depends on every query retaining correct provenance and scope. The canonical memory access layer must derive scope from server authority, expose only tenant-scoped repositories/RPCs and have cross-tenant adversarial tests.

### I68-F10 — Connector runtime validator contains hard-coded sample credentials and synthetic health evidence
The inspected validator has source-defined connector credential fixtures and returns HEALTHY/sample metadata based on fixture presence rather than demonstrated live endpoint authentication. Such fixtures/evidence must never be confused with real customer connector health. All demo credential material must be removed from production bundles and any exposed real secrets rotated.

### I68-F11 — Agent/Worker delegated authority requires stronger end-to-end binding
Existing delegated capability contracts are positive, but the audit set does not establish that every worker/task execution binds an authenticated workload identity, immutable task envelope, tenant/run/release, capability/resource/action, expiry, nonce, lease/fencing version and revocation check at use time. A signed token alone does not stop replay or stale workers without durable single-use/lease controls.

### I68-F12 — Approval, authorization and external side effect must be one auditable lifecycle
Prior I52/I55/I56 findings show approval/audit separation, process-local revocation, retry ambiguity and external side effects continuing after timeout. This creates risks of replay, duplicate execution and inability to prove what happened. Require atomic approval consumption + outbox/task creation, idempotency, fencing, side-effect receipts and UNKNOWN outcome reconciliation.

### I68-F13 — AI/provider egress is a separate trust boundary
I67 found multiple provider paths and fallback behavior without platform-wide proof that data classification, customer egress permission, region, payer and budget are rechecked before each provider dispatch/fallback. Model output is untrusted; it must never directly authorize tools or privileged operations.

### I68-F14 — Supply-chain and artifact trust are part of the attack surface
I54/I61 show positive certification concepts but incomplete registry/install/update/revocation lifecycle. The threat model must include compromised publisher, malicious dependency, downgrade, unsigned update, compromised signing key, stale entitlement, rollback and artifact substitution. Install admission must bind publisher, immutable digest, manifest, tenant policy and runtime compatibility.

### I68-F15 — Backup, recovery and observability are security controls, not only operations
I62/I63 identified incomplete event-family separation, unknown side-effect outcomes, missing restore drills and unproven key/artifact recovery. Attack detection, incident containment and recovery require independent audit, immutable backups, key recovery, restore validation and evidence retention.

## 6. Priority attack scenarios

| ID | Attack scenario | Primary impact | Required control |
|---|---|---|---|
| TH-01 | Stolen browser session or Desktop token | Tenant takeover | Short-lived sessions, MFA/step-up for sensitive actions, device/session revocation, server-side membership checks |
| TH-02 | Malicious tenant/project IDs in API or Worker payload | Cross-tenant access | Canonical scope derivation, resource predicates, RLS/grants, negative tests |
| TH-03 | Compromised developer account publishes malicious Agent/tool | Supply-chain and customer data compromise | Publisher certification, immutable releases, approval, scoped capabilities, customer admission |
| TH-04 | Prompt injection asks Agent to export data or call unauthorized tool | Data exfiltration/side effect | Treat model output as untrusted; tool PDP, allowlisted schemas, approvals, output validation |
| TH-05 | Compromised Worker replays task or continues after revocation | Duplicate/stale side effects | Workload identity, short leases, fencing, idempotency, revocation-at-use |
| TH-06 | Connector URL points to metadata/private network or redirects | SSRF/internal network compromise | Egress gateway, strict URL/IP policy, DNS rebinding and redirect controls |
| TH-07 | Connector secret leaked through logs/UI/agent prompt | ERP compromise | Vault reference only, brokered operation, redaction, rotation, secret scanning |
| TH-08 | Webhook replay or forged callback | False payment/execution state | Per-endpoint HMAC, raw-body signature, timestamp, replay store, idempotency |
| TH-09 | Malicious provider fallback receives restricted prompt | Customer data disclosure | Re-evaluate classification, consent, region and budget for every egress |
| TH-10 | Malicious Desktop plugin or compromised local process | Workspace/key theft | OS-backed storage, code signing, sandbox, least privilege, secure update |
| TH-11 | Compromised CI/dependency/signing key | Malicious release | Protected branch, provenance, pinned dependencies, key separation/rotation, reproducible build |
| TH-12 | Ransomware/operator error destroys DB and keys | Prolonged outage/data loss | Independent immutable backups, tested restore, key escrow/recovery, incident runbook |
| TH-13 | Insider with service-role credential reads all tenants | Mass exfiltration | Narrow service roles, brokered access, JIT elevation, query scope, immutable audit, rotation |
| TH-14 | Duplicate retries or forged usage events alter balances | Financial loss | Signed usage provenance, idempotency, double-entry ledger, reconciliation |
| TH-15 | Customer offboards but device/gateway/worker remains active | Persistent access | Lifecycle revocation, device/workload cert revocation, queue cancellation/fencing, proof of disablement |

## 7. Required architecture invariants

1. **Identity:** user identity, device identity, workload identity and connector identity are distinct.
2. **Authority:** only server-side Mother Core factory issues ExecutionContext after canonical authentication, membership, entitlement and policy checks.
3. **Scope:** all reads/writes include server-derived tenant/project/resource scope; caller IDs are selectors only.
4. **Least privilege:** workers and agents receive narrow, short-lived capability grants, not general user sessions or service-role keys.
5. **Revocation:** revocation is durable, versioned, propagated and checked at execution/side-effect boundaries.
6. **Credentials:** raw secrets never enter Agent context, prompts, logs, client bundles or tool outputs; use brokered operations and secret references.
7. **Egress:** every external destination (ERP, AI provider, webhook, telemetry) is policy-approved and constrained.
8. **Sandbox:** application-level policy is not a substitute for OS-enforced isolation.
9. **Execution:** approval consumption, task creation and audit are atomic; retries are idempotent; leases use fencing.
10. **Data:** memory, vector/search, caches, logs, exports and backups preserve tenant ownership and retention.
11. **Artifacts:** immutable digest, certified publisher, pinned dependencies, runtime compatibility and revocation are verified at install and execution.
12. **Finance:** usage events and ledger entries are trusted, deduplicated and reconciled; client-side counters are never authoritative.
13. **Observability:** security audit, business history, execution trace and metrics remain separate and privacy-minimized.
14. **Recovery:** backups, signing keys, encryption keys, provider credentials and artifact registry have tested recovery paths.
15. **Fail closed:** missing identity, policy, trust provider, approval, scope, egress rule or revocation state blocks privileged execution.

## 8. Risk treatment and sequencing

**P0 before any production/customer data:**
- Remove demo/default secrets and embedded credential fixtures; scan repository history and rotate any real exposed credentials.
- Disable development webhook bypass outside isolated test harness; remove default signing secret.
- Implement canonical ExecutionContext issuer and trusted identity/membership/tenant resolution.
- Replace caller booleans/IDs with durable approval and policy lookups.
- Enforce connector egress/SSRF policy and customer-side gateway.
- Establish workload identity, lease/fencing and revocation-at-use.
- Ensure service-role access is confined to narrow server-only repositories/RPCs.
- Prove OS-level sandbox and secret custody before claiming Desktop isolation.

**P1 before broad rollout:**
- Durable audit/incident and backup restore controls.
- Signed artifact supply chain and updater/revocation lifecycle.
- AI egress/model routing policy and financial usage settlement.
- Tenant offboarding propagation and export/deletion verification.
- Adversarial cross-tenant and multi-boundary penetration tests.

## 9. Task register additions

Added THREAT-01 through THREAT-15 and I68 finding-to-task closure map. Tasks are DOCUMENTED or OPEN; no security remediation is claimed by this audit.

## 10. B0/B1 gate and non-actions

B0 remains OPEN. B1 remains BLOCKED until B0 closure and explicit user approval for a separate Zoon project, region, plan and budget. No Remony DB was changed. No SQL, runtime code, secrets, CI, provider, test, build, penetration test, merge or deployment was executed.

## 11. Acceptance evidence required

- Canonical identity/ExecutionContext issuer tests and cross-tenant negative tests.
- API/Worker/connector/desktop trust-boundary tests for forged IDs, stale membership, wrong audience and expired contexts.
- SSRF tests covering IPv4/IPv6, private/link-local/metadata ranges, DNS rebinding, redirects and alternate schemes.
- Webhook tests for invalid signature, timestamp skew, replay, duplicate delivery, secret rotation and raw-body canonicalization.
- Workload tests for replay, lease expiry, fencing, revocation race and side-effect UNKNOWN outcomes.
- Secret scanning, dependency/SBOM/provenance and artifact signature/downgrade tests.
- OS sandbox, local secret custody, filesystem/network restriction and updater verification on supported Desktop platforms.
- Memory/RLS/service-role adversarial tenant isolation tests.
- AI fallback egress policy and finance budget/idempotency tests.
- Incident tabletop, backup restore drill and credential/key recovery exercise.
