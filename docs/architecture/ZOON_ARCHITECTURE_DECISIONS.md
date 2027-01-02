# ZOON OS — Architecture Decisions

**Document status:** Accepted decision register  
**Last reviewed:** 2027-01-02  
**Rule:** This register records decisions, not brainstorming. New proposals must be clearly marked PROPOSED until explicitly accepted.

## ADR-001 — Product identity
**Status:** Accepted  
Zoon is an Enterprise Agent Execution OS for creating and operating specialized digital employees across industries. Developer Domain is the first proving domain, not the product boundary.

## ADR-002 — Core architecture
**Status:** Accepted  
Use a Domain Agnostic Core with Domain Specialized Employees. Keep a Modular Monolith with explicit domain boundaries. Do not adopt microservices without demonstrated need.

## ADR-003 — Machine First, Governance Around It
**Status:** Accepted  
Prioritize proof of a useful execution machine and first real digital employee. Retain minimum identity, tenant isolation, authorization, approvals, audit, and connector safety. Defer administrative expansion that does not protect or enable the operational proof.

## ADR-004 — Mother Core role
**Status:** Accepted  
Mother Core is the platform governance/control plane, not an autonomous business actor. Platform Owner is the highest platform approval authority. Default deny applies.

## ADR-005 — Registry type boundary
**Status:** Accepted  
Component Registry contains exactly five types: Agent, Tool, Skill, Workflow, Swarm. Employee Release Package is a separate immutable/versioned Developer Domain object, not a sixth Registry type.

## ADR-006 — Release identity and trust
**Status:** Accepted  
Component releases are pinned by reference, version, and digest. Canonical digest covers the complete legal payload. Signature authenticates the digest and is not part of the digest itself. A digest is not a signature. Dependencies are pinned transitively and closure integrity is explicit.

## ADR-007 — Registry, package, installation, and runtime separation
**Status:** Accepted  
Registry manages reusable component releases. Employee Release Package composes a versioned employee. Installation binds an issued package to an organization. Runtime executes assigned work. These are distinct lifecycles and responsibilities.

## ADR-008 — Durable execution hierarchy
**Status:** Accepted  
Execution hierarchy is WorkflowDefinition → WorkflowRun → WorkflowNode → Task. Execution state is durable and independent of model/session lifetime. Workflow versions are pinned; task leasing uses database coordination such as SKIP LOCKED where appropriate.

## ADR-009 — Authorization at effect time
**Status:** Accepted  
Every external tool action is checked at execution time against the verified acting identity, organization, resource, capability, and current policy. Agents and coordinators do not inherit broad platform privileges.

## ADR-010 — Deterministic-first execution
**Status:** Accepted  
Use deterministic code for deterministic work. Use agent reasoning for ambiguity, interpretation, and adaptive decisions. Do not turn every task into a multi-agent process.

## ADR-011 — Evidence and external effects
**Status:** Accepted  
Maintain execution evidence and observability from the beginning. Consequential external effects require a correlated intent, actor, authorization, idempotency key, outcome, and evidence record. Internal traces are not a substitute for an External Effect Ledger.

## ADR-012 — Evaluation is release-bound
**Status:** Accepted  
Evaluation is a cross-cutting capability outside Component Registry, bound to exact release identity. Include positive legitimate cases and negative safety cases. Tenant-local acceptance remains possible in isolated deployments. Do not export raw customer data by default.

## ADR-013 — Learning does not self-authorize production changes
**Status:** Accepted  
Learning/improvement analyzes evidence and produces versioned proposals. Promotion requires validation, proportionate evaluation, and authorized approval. No silent mutation of production memory, prompts, capabilities, or permissions.

## ADR-014 — Memory scopes and governance
**Status:** Accepted  
Separate User, Employee, Organization, and Platform memory/knowledge scopes. Each has explicit ownership, permissions, versioning, provenance, and lifecycle. Cross-tenant reuse requires an explicit governed path.

## ADR-015 — Trust and production provider posture
**Status:** Accepted  
Fail closed for unknown or untrusted providers. TRUSTED_PRODUCTION_PROVIDER_IDS remains empty until an explicit production trust-anchor/KMS/HSM decision and implementation. Do not weaken this allowlist to make tests pass.

## ADR-016 — Tenant and deployment isolation
**Status:** Accepted  
Tenant data and permissions remain isolated. Support customer environments with restricted/offline connectivity through local evidence, evaluation, and trust behavior. Distinguish no data, unavailable source, and incomplete evidence.

## ADR-017 — Phase closure by evidence
**Status:** Accepted  
A phase closes only against its stated acceptance criteria and recorded evidence. CI success is evidence only for checks actually run. Do not reopen a closed phase without reproducible material defect evidence.

## ADR-018 — External system connectivity
**Status:** Accepted  
Zoon's own database is the source of truth for Zoon platform state. This does not prohibit connectors to customer systems such as Oracle, SAP, Odoo, or other authorized systems.

## Decision change procedure

Any new or amended decision must include:
1. problem and evidence;
2. options considered;
3. impact on product identity, domains, data ownership, security, execution, and roadmap;
4. migration/compatibility consequences;
5. explicit approval and effective date.

Never silently replace an accepted decision. Keep superseded decisions and link the replacing decision.
