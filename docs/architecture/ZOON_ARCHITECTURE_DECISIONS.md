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
Fail closed for unknown or untrusted providers. `TRUSTED_PRODUCTION_PROVIDER_IDS` remains empty until an explicit production trust-anchor/KMS/HSM decision and implementation. Do not weaken this allowlist to make tests pass. Controlled non-production end-to-end verification is governed separately by [ADR-020](#adr-020--non-production-trust-profile), which never relaxes production fail-closed behavior or expands `TRUSTED_PRODUCTION_PROVIDER_IDS`.

## ADR-016 — Tenant and deployment isolation
**Status:** Accepted  
Tenant data and permissions remain isolated. Support customer environments with restricted/offline connectivity through local evidence, evaluation, and trust behavior. Distinguish no data, unavailable source, and incomplete evidence.

## ADR-017 — Phase closure by evidence
**Status:** Accepted  
A phase closes only against its stated acceptance criteria and recorded evidence. CI success is evidence only for checks actually run. Do not reopen a closed phase without reproducible material defect evidence.

## ADR-018 — External system connectivity
**Status:** Accepted  
Zoon's own database is the source of truth for Zoon platform state. This does not prohibit connectors to customer systems such as Oracle, SAP, Odoo, or other authorized systems.

## ADR-019 — Employee Release Package V1
**Status:** Accepted (2027-01-02)  
Employee Release Package V1 is an immutable, reproducible, developer-published definition of a digital employee release. It remains an independent Developer Domain entity—never a sixth Component Registry type and never a runtime entity.

The V1 package contract must explicitly represent:
- at least one pinned `Agent`;
- exact pinned component references, SemVer versions, SHA-256 digests, and transitive dependency closure (including preserving multiple slots referencing the same component, with the canonical legal payload as the single source of truth);
- required capability ceiling validated for compatibility against the actual pinned components;
- knowledge requirements and versioned references or scope descriptors—never customer knowledge contents;
- default policy constraints that never grant customer operational authority by themselves;
- a pinned evaluation-suite reference and version, or an explicit `not-configured` state—evaluation is not a formality: its mandate is bound to the declared risk level, release policy, and installation policy, and operational installation must not proceed when mandatory evaluation requirements are unmet;
- required `Workflow`, `Skill`, and `Tool` composition where applicable;
- strict tenant eligibility: `PLATFORM_INTERNAL` components must not enter tenant employee packages.

Customer installation configuration remains strictly separate from the package:
- actual organization knowledge and data;
- permissions granted by the customer strictly within the package capability ceiling;
- customer approval rules;
- connector credentials and external-system configuration;
- more restrictive customer policies.

**Constitutional invariant:** *The package defines what the employee is; installation defines what the employee may do inside the customer organization.*

**Revocation lifecycle (F7):** revoking an issued package must be recorded as a separate, immutable revocation event/record. Revocation must never mutate the issued package record or delete issuance evidence. Revocation state must be revalidated at installation, at run resume, and before external effects.

## ADR-020 — Non-Production Trust Profile
**Status:** Accepted (2027-01-02)  
An explicitly configured, isolated non-production trust profile is permitted for controlled development and the P5 end-to-end release proof (`F2`), and—only if `Installation V1` is separately authorized after P5 closure—any future controlled non-production installation proof. This ADR **does not authorize `Installation V1`**. It complements [ADR-015](#adr-015--trust-and-production-provider-posture) without modifying or weakening production posture.

Mandatory constraints:
- Explicit configuration independent of `NODE_ENV` alone.
- Must reject activation in any actual production deployment environment.
- Strictly separates non-production trust anchors and keys from production trust material.
- Never expands `TRUSTED_PRODUCTION_PROVIDER_IDS` (which remains empty until an approved KMS/HSM provider is integrated).
- Never weakens production fail-closed behavior and never claims production signing readiness.
- Records the active trust profile identity in verification evidence.
- Reuses the established P2 trust, canonicalization, and Ed25519 signature abstractions—no parallel cryptographic implementation.

If safe isolation between non-production and production trust cannot be guaranteed, verification must stop and fail closed.

## Decision change procedure

Any new or amended decision must include:
1. problem and evidence;
2. options considered;
3. impact on product identity, domains, data ownership, security, execution, and roadmap;
4. migration/compatibility consequences;
5. explicit approval and effective date.

Never silently replace an accepted decision. Keep superseded decisions and link the replacing decision.
