# Zoon Track A15 — I67 AI Model Cost Governance and Provider Routing Audit

**Status:** DOCUMENTED — read-only source audit  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit date:** 2026-12-06  
**Program gate:** B0 OPEN; B1 BLOCKED pending B0 closure and explicit user approval.

## 1. Executive decision

The repository contains multiple overlapping AI provider paths: a Gemini/Groq router, a legacy model-provider wrapper, a Desktop multi-provider gateway, a pinned MTS model config and a separate LLM telemetry/pricing adapter. They are not yet one canonical, tenant-aware, policy-governed provider routing and cost-control plane.

The most important risk is not simply model price. It is that the selected provider/model, privacy permission, customer budget, credential owner, and fallback behavior are not proven to be bound together by one trusted server-side policy decision.

**Decision:** build a provider-neutral Model Gateway controlled by Mother Core policy. It selects only from an approved, versioned model catalog using task capability, data classification/residency, customer policy, availability, quality and cost ceilings. Every dispatch is authorized and budget-reserved before egress; actual provider usage is ingested and reconciled with I66. BYOK, Zoon-managed credentials and customer-side/local inference remain distinct credential and cost domains.

## 2. Evidence inspected

Read on Track A branch:
- `src/core/ai/model-provider.ts`
- `src/core/ai/gemini-router.ts`
- `src/core/ai/cost-tracker.ts`
- `src/core/desktop/desktop-model-gateway.ts`
- `src/core/desktop/desktop-workspace-storage.ts`
- `src/core/mts/model-config.ts`
- `src/core/governance/llm-telemetry-adapter.ts`
- `src/core/phase2/providers/capability-provider.ts`
- `src/core/security/secret-vault-engine.ts` was not fully reviewed in this audit; BYOK storage callsites were inspected only.

No runtime, code, dependency, secret, provider account, DB, configuration or deployment was changed. No external model request or live provider credential was used. Tests/typecheck/build were not executed.

## 3. Findings

### I67-F01 — Multiple competing model routing paths
`model-provider.ts` wraps `generateWithGeminiFallback`; `gemini-router.ts` routes Gemini/Groq; Desktop has a separate registry/gateway for OpenAI, Anthropic, Google, Groq and local Ollama; MTS pins a separate Google model. No single canonical Model Gateway contract is shown to govern every execution surface.

### I67-F02 — Model routing is largely hard-coded and not tenant-policy-derived
Gemini tier routing, provider order, model lists, fallback models and the Desktop supported-model registry are source constants. The inspected route does not prove server-derived tenant policy, data classification, residency, customer allowlist, per-tenant budget or approved model catalog version.

### I67-F03 — Fallback can change provider/model without a verified policy re-check
Gemini quota/unavailability/overload errors route to Groq; a Groq failure can attempt Gemini safety fallback. Desktop accepts a caller-supplied fallback model ID. No proof was found that every fallback re-evaluates customer data egress permission, region, capability, rate card, budget reservation, tool compatibility, retention terms and customer consent before sending the same prompt to another provider.

### I67-F04 — Cost calculations are inconsistent and can silently use default prices
`cost-tracker.ts` has a small static Gemini/default price table. `llm-telemetry-adapter.ts` has another static table and defaults unknown model IDs to the gpt-4o-mini price. This can misstate costs for unknown/new models and cannot represent immutable effective-dated provider rate cards, provider contract tiers, currency, regional prices, discounts or tool charges. I66 must own authoritative price snapshots.

### I67-F05 — Telemetry may be estimated, simulated or incomplete
Desktop gateway simulates model completion and token counts in the inspected path. Cost tracker estimates cost from static prices. LLM telemetry adapter can parse actual provider usage but the inspected evidence does not prove it is wired to every model execution path, durably persisted, signed/provenanced, deduplicated or reconciled to provider invoices. Missing usage must be UNKNOWN, not silently zero or guessed.

### I67-F06 — BYOK ownership boundary is not yet proven end-to-end
Desktop workspace code stores/retrieves provider secrets through a local SecretVaultEngine and states that keys remain on the developer desktop. This is a useful privacy intent for Developer BYOK, but the reviewed callsites do not prove OS-backed custody, cross-device policy, tenant ownership semantics, key rotation/revocation, zeroization, audit, or a separate customer-owned BYOK model for Business Domain and customer-side runtime. A developer's API key must never automatically become the customer's credential.

### I67-F07 — Provider credential path and fallback behavior need explicit fail-closed handling
Gemini/Groq provider constructors read environment variables. Groq fallback loops through several model names and may retry text-only after tool failure. The reviewed code does not establish one central secret broker, credential health/rotation, per-tenant credential selection, spend cap, or policy-approved fallback. Missing credentials and provider failures must not trigger an unapproved provider or shared platform key.

### I67-F08 — Data sovereignty and customer-side inference are not integrated with routing
Desktop gateway advertises local Ollama and a zero-PII telemetry intent, but its dispatch path is a simulation and its history is a process-local Map. Cloud router sends prompt/messages to provider SDKs. No single routing decision proves whether prompts, files, tool outputs, ERP records, embeddings or memory context may leave the customer's network. Sensitive Business Domain tasks need local/customer-side gateway or explicitly approved region/provider route.

### I67-F09 — Pinned model governance is isolated to one subsystem
MTS config uses manual pinning and requires golden/adversarial tests and approval for model changes. The inspected policy is positive but not demonstrated as a platform-wide release gate for all Agents, workflows, model aliases and fallback targets. Every model/version/prompt-policy change should be versioned and certified against task-specific evaluations.

### I67-F10 — Compatibility and safety constraints are not a first-class routing contract
Desktop descriptors include context window, function calling, vision and JSON support, but no evidence that all router paths enforce capabilities, tool schemas, structured output, context budget, refusal/safety behavior, streaming semantics or data retention requirements before fallback. A cheaper model that cannot safely execute the required tool contract is not a valid fallback.

### I67-F11 — No proven cost guardrail at the dispatch boundary
The legacy `QUOTA` wrapper returns success and a fixed remaining value. Desktop entitlement checks capability access but no authoritative monetary reservation is shown in the inspected dispatch. I66 ledger/quota work must precede production model dispatch so an Agent cannot spend beyond tenant, project, workflow or run budgets.

### I67-F12 — Developer, customer and platform cost ownership can be conflated
The product has distinct Developer and Business Domain distribution models. The inspected model gateway does not prove whether a call is paid by developer's BYOK, customer's BYOK, Zoon-managed provider account, or included platform allowance. The payer and credential owner must be explicit in each immutable dispatch envelope.

## 4. Target architecture

### 4.1 Mother Core Model Policy Service
Server-side authority for:
- approved provider/model/version catalog and region availability;
- task capability requirements (tools, vision, JSON, context, streaming);
- data classification and permitted egress destinations;
- tenant, project, Agent, workflow and run budget ceilings;
- allowed credential owner/source and BYOK policy;
- fallback allowlist and cross-provider data transfer policy;
- model/prompt/evaluation release certification;
- rate-card version reference and I66 reservation reference.

### 4.2 Provider-neutral Model Gateway
A common interface used by Developer Platform, Business Domain and customer-side runtime. Provider SDKs live behind adapters. Gateway receives a trusted ExecutionContext and a typed request envelope; it does not trust client-provided tenant, payer, rate, provider permission or budget.

### 4.3 Provider adapter contract
Each adapter reports:
- provider/model/version and region;
- request/response IDs where supplied;
- actual input/output/cached/reasoning token usage and modality units;
- provider latency and retry count;
- normalized error class and whether outcome is known/unknown;
- credential reference ID (never secret);
- provider cost evidence or UNKNOWN;
- data retention/processing policy version.

### 4.4 Routing decision order
1. Derive trusted tenant, project, actor, run, payer and credential scope.
2. Classify payload and required capabilities.
3. Enforce customer-approved providers, region, residency, retention and egress policy.
4. Filter models by task capability and certified release compatibility.
5. Apply budget/credit reservation and per-run/per-agent quotas via I66.
6. Rank remaining models by policy-approved quality, latency, availability and total cost.
7. Dispatch through the selected adapter.
8. If fallback is needed, repeat policy and budget checks before any prompt or context is sent to the fallback.
9. Persist usage evidence and settle through I66; reconcile provider invoices separately.

## 5. Cost and payer separation

Every dispatch must explicitly declare one of:
- `ZOON_MANAGED_PROVIDER`: Zoon owns provider credential and external provider bill; Zoon charges the contracted platform usage.
- `DEVELOPER_BYOK`: developer owns the provider account/key and pays provider directly; Zoon measures its own platform execution units separately.
- `CUSTOMER_BYOK`: Business Domain customer owns the key/provider account and pays provider directly; developer must not read or reuse the key.
- `CUSTOMER_SIDE_LOCAL`: inference runs in customer-controlled environment; direct provider cost may be zero to Zoon but customer infrastructure cost is outside Zoon billing unless contracted.
- `CONTRACT_INCLUDED`: model usage included in a negotiated contract; still meter and report actual usage for cost and abuse controls.

Do not infer payer from which Desktop device happens to contain a secret. Payer and credential owner are server-authorized, explicit, immutable per dispatch.

## 6. Data governance and fallback rules

- Fallback across providers is a new data-egress decision, not a transparent retry.
- Never send a sensitive prompt, ERP record, memory or file to a fallback provider unless the same payload is permitted for that provider and region.
- If no approved fallback exists, fail closed or route to a customer-side/local model if certified and available.
- Do not silently strip tools, switch to text-only, or change model capability in a way that changes workflow semantics. Require an explicit policy-approved degraded mode.
- Provider outages and rate limits may trigger circuit breakers, but breaker state must not override tenant policy or budget.
- Store minimal telemetry; never log raw prompts, completions, credentials or customer records by default.
- Model output is untrusted input; provider selection does not replace tool authorization, approval gates or output validation.

## 7. Proposed logical records (not SQL)

- `ai.model_providers`, `ai.provider_regions`, `ai.model_catalog`, `ai.model_versions`
- `ai.model_capability_profiles`, `ai.model_policy_versions`, `ai.provider_health_events`
- `ai.credential_references` (metadata only; secret bytes held in the designated vault)
- `ai.routing_decisions`, `ai.model_dispatches`, `ai.fallback_decisions`
- `ai.model_evaluation_runs`, `ai.model_release_certifications`
- Usage/cost events and financial postings remain owned by I66's `usage` and `finance` domains, not duplicated in an AI-specific wallet.

These are logical boundaries only. No physical schema or migration is approved.

## 8. Product-specific guidance

### Developer Platform
Allow developers to test models and configure preferred models in a sandbox. Production releases must pin approved model/version policy and declare required capabilities, data classification, fallback policy and payer. Developer BYOK is isolated from customer credentials.

### Business Domain
Default to customer policy and customer data sovereignty. Provide local/customer-side inference when required. Cloud providers require explicit tenant-approved route and region. Each Digital Employee and workflow has bounded budgets, and a fallback cannot expand data access.

### Customer-side Gateway
Gateway receives signed, scoped dispatch envelopes; keeps customer secrets inside customer boundary where feasible; only sends approved telemetry outward. It must not be a generic reverse tunnel or expose arbitrary model credentials to Desktop UI.

## 9. Task register additions

Added MODEL-01 through MODEL-12 and I67 finding-to-task closure map. They are DOCUMENTED or OPEN; no model gateway implementation is claimed.

## 10. B0/B1 gate and non-actions

B0 remains OPEN. B1 remains BLOCKED pending B0 closure and explicit user approval of independent Zoon project, region, plan and budget. No external model request, provider credential, DB, SQL migration, payment, code change, test, build, merge or deployment was executed.

## 11. Acceptance evidence required

- Unit/integration tests for policy routing, region/data classification, model capability filtering and approved fallback.
- Tests proving fallback rechecks egress policy and reserves budget before sending payload.
- Tests for unknown/missing provider usage, model price versioning and cost reconciliation.
- BYOK ownership, isolation, rotation, revocation and secret non-disclosure tests.
- Per-tenant/per-project/per-Agent/per-run budget concurrency tests linked to I66.
- Golden/adversarial evaluation gates for every model/version/fallback/prompt policy change.
- Customer-side/local inference integration tests and network egress allowlist tests.
- Audit proving no prompt, completion, secret or customer record leaks into logs/telemetry.
