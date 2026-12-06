# Zoon Track A15 — I66 Usage Metering, Billing, Quotas and Credit Ledger Audit

**Status:** DOCUMENTED — read-only source audit  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Audit date:** 2026-12-06  
**Program gate:** B0 OPEN; B1 BLOCKED pending B0 closure and explicit user approval.

## 1. Executive decision

Zoon contains several usage/entitlement prototypes and schemas, but the inspected source does not establish a unified, durable, auditable billing and credit-accounting system. Desktop metering and plan assignment are process-local Maps; the resource engine's usage ledger is also process-local. Commercial prices are hard-coded in a Desktop plan registry. Credit fields in contracts are data shapes, not proof of a transactional ledger, payment integration, invoice lifecycle or settlement.

**Decision:** PostgreSQL-backed, server-authoritative, append-only double-entry credit ledger is the financial source of truth after B1/B2. Usage events, quota reservations, commercial entitlements, credits, invoices, payments, refunds and developer revenue share must remain separate but reconciled domains. Desktop is a metering client/telemetry producer, never the authority that creates or spends credits.

## 2. Scope and evidence inspected

Reviewed on the Track A branch:
- `src/core/desktop/desktop-usage-metering-engine.ts`
- `src/core/desktop/desktop-commercial-plan-controller.ts`
- `src/core/desktop/desktop-entitlement-cache.ts`
- `src/core/mother-core/entitlement-enforcement-boundary.ts`
- `src/core/mother-core/signed-entitlement-token-service.ts`
- `src/core/developer-platform/developer-entitlement-gate.ts`
- `src/core/security/entitlement-resource-engine.ts`
- `src/core/mother-core/constitutional-contracts.ts`
- Central task register through I65.

This was a source inspection only. No code, schema, dependency, DB, provider, environment, billing account or runtime was changed. No tests, typecheck, build or live financial transaction were executed.

## 3. Findings

### I66-F01 — Desktop metering is process-local
`DesktopUsageMeteringEngine` stores per-device monthly usage in a static `Map`. Process restart loses counters; multiple devices/processes cannot coordinate atomic limits. `resetMonthlyUsage` zeroes counters without preserving a durable period-close record.

### I66-F02 — Commercial plan and price catalog is hard-coded
`DesktopCommercialPlanController` defines plan tiers, USD monthly prices and entitlements in source code and assigns plans to device IDs in a static `Map`. Missing device plan defaults to FREE_TRIAL. This is not a canonical subscription catalog or server-side tenant subscription authority.

### I66-F03 — Resource usage ledger is not durable or atomic
`EntitlementResourceEngine` keeps usage ledgers and revocation versions in Maps. The ledger schema has aggregate counts/totals but no persisted event-level provenance, billing-period identity, reservation state, idempotency key, currency/price, or settlement status.

### I66-F04 — Usage may be counted before external dispatch succeeds
The inspected execution path increments executions/CPU/token counters after PDP approval and before connector egress dispatch. If dispatch fails, the method returns DENY after the counters were already incremented. This may overstate completed executions and demonstrates missing reservation/commit/reversal semantics. It does not prove that a financial charge is currently made.

### I66-F05 — No proven append-only credit ledger
`DeveloperPlatformContractSchema` contains integer micro-credit balances (`ai_credits_micro`, `execution_credits`, `deployment_credits`), and entitlement contracts contain optional quota_limit/quota_used fields. The inspected sources do not show a canonical append-only debit/credit ledger, double-entry accounting, atomic balance projection, reconciliation or immutable transaction history.

### I66-F06 — No demonstrated idempotent usage ingestion or settlement
No durable event ID/idempotency key, deduplication constraint, outbox/inbox contract, reservation lifecycle or reconciliation worker was established in the inspected path. Retries and duplicate telemetry therefore cannot be assumed safe for accounting.

### I66-F07 — Entitlement trust and financial authority are not ready
The signed entitlement token service deliberately throws `PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED` for key issuance and token issue; local verification fails closed without pinned trust. This is a correct security stop, but prevents treating the existing offline token path as production-ready. Entitlement checks and billing settlement must remain distinct: an entitlement grants permission, not proof of payment or a ledger balance.

### I66-F08 — Commercial pricing and marketplace revenue split are incomplete as a platform accounting model
The contracts include a marketplace pricing model, integer smallest-unit price and developer/platform percentage split. These are schemas only in the inspected evidence. No complete immutable price-version, tax, invoice, payment, refund, chargeback, payout, FX or revenue-share settlement lifecycle was proven. Existing currency enum (SAR/USD/EUR) does not cover an approved Egypt/EGP pricing decision.

### I66-F09 — Usage dimensions and cost attribution are incomplete
Existing usage fields cover tokens, executions, CPU and memory, but do not establish provider/model rate snapshots, input/output token distinctions, retries, cache hits, connector charges, storage/egress, per-run attribution, cost center or source-system cost evidence. Customer ERP data and Zoon platform consumption must not be conflated.

### I66-F10 — No verified reconciliation, period close or finance controls
No source evidence established immutable invoice snapshots, payment-provider webhook signature/replay checks, refund/chargeback state machine, ledger reconciliation, accounting-period close, credit expiry policy or operator adjustment approval workflow.

## 4. Required domain separation

- **Subscription:** commercial agreement, billing cadence, renewal/cancellation and payment status.
- **Entitlement:** capability permission and quota policy, derived server-side from valid subscription/contract state.
- **Quota:** hard limits for concurrency, agents, workflows, executions, tokens, CPU, memory, storage and connector calls.
- **Reservation:** pre-execution hold of estimated capacity/credits with expiry and idempotency.
- **Usage Event:** signed/trusted, deduplicated record of actual measured consumption and source provenance.
- **Credit Ledger:** append-only double-entry postings, integer smallest units, currency and immutable references.
- **Invoice/Payment:** customer receivable, payment attempts, provider webhook evidence, refund and chargeback lifecycle.
- **Settlement:** compare reservation vs actual usage, post final debit/credit and release unused reservation.
- **Developer Payout:** separate payable/revenue-share ledger after refunds, disputes, taxes and settlement policy.

## 5. Recommended transaction lifecycle

1. API derives tenant, project, actor, subscription and product scope from trusted ExecutionContext.
2. Policy checks entitlement and quota before dispatch.
3. Server creates idempotent reservation with estimated maximum cost and a short expiry.
4. Execution receives a reservation reference; it cannot set its own price or tenant identity.
5. Trusted runtime emits measured usage with run/task/release/provider/model references and event id.
6. Ingestion validates signature/provenance, deduplicates event ID and persists usage.
7. Settlement computes charge from an immutable price/rate version and posts balanced ledger entries atomically.
8. Unused reservation is released; unknown external outcomes remain pending reconciliation, not silently retried or charged twice.
9. Invoice snapshots are generated from settled ledger entries; payments and refunds are separate journaled events.
10. Reconciliation checks usage totals, ledger balances, invoices, provider bills and developer payable balances.

## 6. Accounting invariants

- Use integer minor units/micro-units; never floating-point money.
- Ledger postings are append-only; corrections use compensating entries, never destructive edits.
- Every posting is balanced (debits = credits) per currency and journal.
- Every operation has stable idempotency and external reference keys.
- Balance is a projection of ledger entries, not an independently editable field.
- Reserve, capture, release, refund and adjustment are distinct journal actions.
- No client, Desktop, Agent or Worker can choose its own rate, write balance, or assert successful payment.
- Usage event time and ingestion time are both preserved; late events trigger controlled adjustment, not silent period rewrite.
- Offline execution is bounded by signed policy and local safety caps; offline usage is provisional until trusted reconciliation.
- Tenant/customer funds and developer payouts are segregated; platform revenue is not customer credit.
- A developer's own platform credit, marketplace revenue, and downstream customer's execution budget are separate accounts.

## 7. Proposed Zoon data model (logical, not SQL)

- `commercial.plans`, `commercial.plan_versions`, `commercial.subscriptions`, `commercial.subscription_events`
- `commercial.entitlements`, `commercial.quota_policies`, `commercial.quota_reservations`
- `usage.usage_events`, `usage.usage_event_deduplication`, `usage.rate_cards`, `usage.rate_versions`, `usage.settlements`
- `finance.ledger_accounts`, `finance.journals`, `finance.ledger_entries`, `finance.balance_projections`
- `finance.invoices`, `finance.invoice_lines`, `finance.payment_attempts`, `finance.payment_events`, `finance.refunds`, `finance.chargebacks`
- `finance.developer_payables`, `finance.payouts`, `finance.adjustment_requests`
- `audit.financial_audit_events`

These are proposed logical ownership boundaries, not approved physical schemas or migration SQL. Physical table design, RLS, grants and constraints belong to B1/B2 after B0 closure.

## 8. Commercial model decision for Zoon

Do not force all commercial usage into one prepaid wallet:
- Developer Platform: subscription plus optional developer credits for build/test/model/tool consumption.
- Business Domain: customer subscription/contract plus execution budget or metered invoice, depending on contract.
- Customer-owned model/API keys (BYOK): record Zoon execution units separately from third-party provider charges; do not claim those provider charges as Zoon credits.
- Marketplace: record purchase, refund, platform commission and developer payable separately.
- Mother Core: owns plan/rate versions, entitlement issuance, credit policy and settlement authority.

The Developer company may license/distribute Business Domain, but must not silently own or pool the end-customer's execution budget. A customer may pay the developer under a commercial contract while Zoon separately measures platform consumption; the exact reseller/merchant-of-record and tax model remains a business/legal decision.

## 9. Egypt, currency and provider decisions deferred

Do not hard-code EGP, VAT/tax handling, payment gateway, settlement currency, FX source, or merchant-of-record assumptions before the business model and legal/accounting requirements are approved. Support currency as an explicit ISO currency code and immutable rate/currency snapshots. Provider selection must consider Egypt onboarding and settlement support, fees, refunds, webhooks, chargebacks, data residency and portability.

## 10. Task register additions

Added tasks BILL-01 through BILL-10 and audit-to-task closure map. They remain DOCUMENTED or OPEN; no runtime billing implementation is claimed.

## 11. B0/B1 gate and non-actions

B0 remains OPEN. B1 remains BLOCKED until B0 closure and explicit user approval of a separate Zoon project, region, plan and budget. No Remony DB is to be altered. No Supabase project, database, SQL migration, payment account, provider integration, live charge, merge or deployment was created or executed.

## 12. Acceptance evidence still required

- Unit/integration tests for idempotency, concurrent reservations, ledger balance invariant, duplicate/out-of-order usage, retries, partial failure, unknown external outcome, refund/chargeback and period close.
- Property-based and concurrency tests proving no overspend/double debit under parallel runs.
- RLS/grant tests proving cross-tenant financial isolation.
- Provider webhook signature, replay and reconciliation tests.
- Invoice-to-ledger and developer-payable reconciliation fixtures.
- Local typecheck/build/CI evidence on the branch and isolated DB acceptance after B1/B2.
