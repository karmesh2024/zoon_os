# ZOON OS — Master Architecture

**Document status:** Approved architectural baseline  
**Last reviewed:** 2027-01-02  
**Authority:** Strategic product and architecture reference. The execution roadmap controls sequencing; this document does not independently authorize code, database, deployment, or security changes.

## 1. Product identity

Zoon is an **Enterprise Agent Execution OS** for creating, releasing, installing, and operating specialized digital employees across professional domains and industries.

Zoon is not merely a developer copilot, code-generation product, workflow editor, or component marketplace. Developer Domain is the first proving domain, not the boundary of the platform.

The product outcome is a digital employee that can be defined, evaluated, released, installed into an organization, authorized to act within explicit limits, execute durable work, and produce verifiable outcomes and evidence.

## 2. Strategic principles

1. **Machine First, Governance Around It.** Prove a real execution machine and useful digital employee early. Retain the minimum identity, tenant isolation, authorization, approval, audit, and connector safety needed to operate safely. Defer administrative expansion that does not protect or enable the first real employee.
2. **Domain Agnostic Core, Domain Specialized Employees.** The core provides reusable execution capabilities. Domain expertise belongs in employee composition, knowledge, tools, workflows, and policies.
3. **Modular Monolith.** Keep a cohesive deployable architecture with explicit module and domain boundaries. Do not split into microservices without demonstrated operational need.
4. **Durable execution outside the model.** Runs, tasks, leases, checkpoints, approvals, retries, and outcomes must survive model/session interruption.
5. **Authorization at effect time.** Every external action is authorized against the acting identity, tenant, resource, policy, and current context at the time of execution.
6. **Deterministic first.** Use ordinary code and deterministic workflows where they are reliable; use agent reasoning where ambiguity or adaptation is genuinely needed.
7. **Evidence-linked outcomes.** Connect intent, authorization, idempotency, external result, and evidence for consequential actions.
8. **Tenant isolation by default.** Customer data, memory, evaluation cases, traces, and knowledge remain tenant-scoped unless an explicit, governed sharing path is approved.
9. **Fail closed for trust.** Unknown, unavailable, revoked, mismatched, or unverifiable trust material must not be treated as valid.

## 3. Logical architecture

### 3.1 Mother Core — governance and control plane

Mother Core governs platform identity, platform-level permissions, trust, policy, lifecycle oversight, and platform administration. It is a control plane, not an autonomous business actor. Platform Owner is the highest platform approval authority. Default deny applies.

### 3.2 Developer Domain — employee creation and release

Developer Domain provides the capabilities to define and compose digital employees, select compatible components, validate composition, manage employee release packages, and publish/issue releases.

It owns the Employee Release Package as a distinct domain object. An Employee Release Package is **not** a sixth Component Registry type.

### 3.3 Component Registry — reusable component integrity

The Registry manages exactly five component types: Agent, Tool, Skill, Workflow, and Swarm.

A release identity is pinned by reference, version, and digest. The legal payload, manifest, capability contract, dependency closure, executable material/provenance, rights scope, and publisher identity are part of the release integrity model. Signatures authenticate digests; a digest alone is not a signature.

Registry lifecycle and employee installation/runtime lifecycle remain separate.

### 3.4 Employee Release Package

The package is an immutable, versioned, reproducible composition owned by Developer Domain (`ADR-019`). It pins exact component identities (including at least one `Agent`, required `Workflow`/`Skill`/`Tool` composition where applicable, capability ceiling, knowledge requirements/descriptors, default policy constraints, and evaluation-suite reference or explicit `not-configured` state) and dependency-closure evidence. Evaluation is risk-bound—when mandatory for the declared risk level and release/installation policy, operational installation must not proceed without it. `PLATFORM_INTERNAL` components are excluded from tenant employee packages.

Customer installation configuration—actual organization knowledge and data, granted permissions within the package capability ceiling, approval rules, connector credentials, and more restrictive policies—remains strictly separate from the package. **The package defines what the employee is; installation defines what the employee may do inside the customer organization.**

Its release lifecycle targets `DRAFT → VERIFIED → ISSUED`. Issuance must revalidate current component and trust state atomically; a previously successful verification is not a permanent authorization to issue.

**Revocation:** revoking an issued package is recorded in a separate, immutable revocation event/record. Revocation must never mutate the issued package record or delete issuance evidence, and must be revalidated at installation, at execution resume, and before external effects.

Non-production end-to-end proof uses an explicitly configured, isolated non-production trust profile (`ADR-020`) independent of `NODE_ENV` alone, while keeping `TRUSTED_PRODUCTION_PROVIDER_IDS` empty (`ADR-015`).

### 3.5 Execution Core (Runtime V1 — Distinct Future Phase)

Runtime V1 is a distinct lifecycle and architectural phase after `Installation V1`—never conflated with Component Registry or Employee Release Package. Execution Core turns approved work on an installed employee into durable operations. The accepted execution hierarchy is:

Execution Core turns approved work into durable operations. The accepted execution hierarchy is:

**WorkflowDefinition → WorkflowRun → WorkflowNode → Task**

Execution responsibilities include orchestration, task scheduling, leases, retries, checkpoints, structured handoff, bounded budgets, human waiting/resume, tool invocation, and outcome recording. Worker/session lifetime must not be the source of truth for workflow state.

The previously accepted execution model uses version-pinned workflow definitions and database-backed task leasing (including SKIP LOCKED where appropriate). Agent Substrate R&D remains deferred.

### 3.6 Business Domain and Tool Gateway

Business Domain represents the customer organization, departments, policies, business context, and employee deployment context. Tool Gateway provides narrowly scoped access to external systems such as ERP, CRM, finance, HR, messaging, and customer-specific services.

A Zoon database is the source of truth for Zoon platform state; it does not prohibit authorized connectors to customer systems such as Oracle, SAP, or Odoo.

### 3.7 Cross-cutting capabilities

- **Authorization and governance:** identity propagation, tenant/resource scope, approvals, policy decisions, audit.
- **Evidence and observability:** traces across run/node/task/tool/model/result, freshness, provenance, and cost attribution.
- **Evaluation:** version-bound suites, positive and negative cases, regression gates, risk-based evaluation, and tenant-local acceptance.
- **Learning and improvement:** analyze execution evidence, classify failures, propose versioned changes, validate/evaluate, then approve promotion. No silent self-modification of production behavior.
- **Memory and knowledge:** distinct user, employee, organization, and platform scopes with different ownership and permissions; just-in-time retrieval with source/version/freshness metadata.

## 4. Employee composition model

A digital employee is a governed composition, not a single prompt or model:

**Role Definition + Agent + Skills + Tools + Knowledge Scope + Workflow(s) + Policy + Evaluation**

Planning, reasoning, orchestration, and execution are separate responsibilities:

- **Planning** determines objectives, constraints, and a proposed work structure.
- **Reasoning** resolves ambiguity and chooses among permitted alternatives.
- **Orchestration** manages dependencies, state, scheduling, and handoffs.
- **Execution** performs authorized actions and records their outcomes.

A Swarm is an optional collaboration composition, not a requirement for every employee. Multi-agent use must justify its coordination and operational cost.

## 5. Safe external effects

For consequential external actions, preserve a correlated record of:
1. intended effect and business purpose;
2. acting user/employee identity and tenant;
3. authorization and applicable policy decision;
4. idempotency identity;
5. external request and outcome (including uncertainty/failure);
6. evidence and trace correlation.

Do not confuse internal execution traces with the External Effect Ledger. Internal reasoning and batch improvement activity belong in execution evidence; external effects belong in the effect ledger; approvals and lifecycle decisions belong in governance/audit records.

## 6. Evaluation and improvement

Evaluation is separate from Component Registry but binds to the exact employee/component release identity. It includes legitimate positive tasks and negative tests such as refusal, abstention, privilege escalation, and unsafe external effects. Evaluation should test the evaluator and suite quality as well as the employee.

Improvement follows:

**Execution → Evidence → Failure Analysis → Improvement Proposal → Validation/Evaluation → Approval → New Version**

A proposal may change knowledge, a skill, tool, workflow, policy, employee composition, or produce **No Change**. No raw customer data is shared across tenants by default.

## 7. Isolated customer deployments

The architecture must support tenant isolation and deployments that may have restricted or no external connectivity. Identity, authorization, evaluation, observability, learning, and trust verification must have explicit local behavior. Distinguish “no data” from “source unavailable” and “incomplete evidence.” Do not make continuous platform telemetry a prerequisite for safe local operation.

## 8. Explicit non-goals

- No microservices by default.
- No sixth Component Registry type for Employee or Planning Strategy.
- No conflation of Registry, installation, and runtime.
- No automatic production mutation from conversations or unreviewed learning proposals.
- No broad platform authority inherited by agents or coordinators.
- No use of localStorage/Map as durable Business Domain or production release persistence.
- No premature Planning Studio/Reasoning Studio implementation before contracts and execution needs justify them.
- No broad multi-agent/A2A/MCP expansion for its own sake.

## 9. Governing documents

- [Execution Roadmap](ZOON_EXECUTION_ROADMAP.md) — authoritative phase order and gates.
- [Architecture Decisions](ZOON_ARCHITECTURE_DECISIONS.md) — accepted decisions and change control.
- [Independent Review Charter](ZOON_INDEPENDENT_REVIEW_CHARTER.md) — continuous architecture and implementation review.
- [Implementation Status](ZOON_IMPLEMENTATION_STATUS.md) — current evidence-backed status.

If documents conflict: explicit accepted architecture decisions (`ADR-001` through `ADR-020`) govern architectural questions; the execution roadmap governs sequencing; current implementation status records facts but cannot silently change either. A proposed change must be raised as a decision, impact-assessed, and approved before implementation.
