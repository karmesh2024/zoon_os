# ZOON DEVELOPER EXPERIENCE — MASTER UX & INFORMATION ARCHITECTURE V1
**Document ID:** `ZOON-DEVEX-IA-001`  
**Version:** 1.0 — Proposed Baseline  
**Status:** Approved Engineering Baseline & Master Reference  
**Date:** 2026-11-15  
**Scope:** Developer Portal information architecture, project context, interaction/state model, code traceability, and human acceptance.  

---

## 0. Document Control and Evidence Discipline

### 0.1 Purpose
This document defines the target experience and information architecture for the Zoon OS Developer Platform. It reorganizes the portal around developers' goals and project work rather than exposing internal platform modules as a flat collection of tabs.

It is a UX and presentation-layer architecture baseline. It does not authorize changes to Core, security policy, runtime contracts, credential handling, or customer authorization semantics.

### 0.2 Evidence Labels
All claims about the current implementation must be classified as:
- **Observed:** directly visible in the supplied `localhost:3000/developer` screenshot or explicitly present in supplied material.
- **Reported:** stated in the preceding review or proposed code map, but not independently checked against repository contents in this work session.
- **Verified:** confirmed by direct inspection of current source code, tests, runtime behavior, or authoritative project documentation.
- **Target:** desired future behavior, not a claim about the current implementation.
- **Open:** requires repository inspection, product decision, or human validation.

### 0.3 Non-Goals
This document does not:
1. Redesign or replace Zoon Core.
2. Change capability contracts, policy evaluation, sandbox isolation, signing, revocation, or runtime authorization.
3. Claim every listed module already exists or is production-ready.
4. Turn Zoon into a general-purpose ERP/CRM builder or replacement for a conventional IDE.
5. Force every project through one linear wizard.
6. Treat developer-side testing as customer authorization or production approval.

### 0.4 Governing Principle
> **"Do not make developers learn Zoon's internal architecture before they can use Zoon. Present the capabilities and controls they need in the context of the task they are trying to complete."**

---

## 1. Product Positioning and Mental Model

### 1.1 Product Identity
Zoon Developer Platform is positioned as an **Enterprise AI Agent Engineering Platform**. It enables software teams to connect business systems and data sources, define reusable capabilities, compose agents and workflows, validate them, certify releases, and run them under explicit governance and authorization.

Zoon is not represented here as a full ERP/CRM application builder or a substitute for a software IDE. A developer may create a new agent project without an existing business system, and connect services or data sources as needed.

### 1.2 Primary Developer Intents
The portal must recognize these intents:
1. **Integrate an Existing System:** connect an existing ERP, CRM, database, API, SaaS product, or custom business application.
2. **Create a New Agent Project:** start an agent-focused project without assuming an existing business application.
3. **Build a Capability:** create or extend a Tool, Agent, Workflow, or Swarm in an existing project.
4. **Discover and Reuse:** find an existing capability or connector and import/use it where permitted.
5. **Operate an Existing Project:** inspect runs, versions, authorization, incidents, and project health.

These are entry intents, not mutually exclusive project types. A project may combine them over time.

### 1.3 Core Conceptual Hierarchy
**Target mental model:**
$$\text{Organization} \longrightarrow \text{Project} \longrightarrow (\text{Integrations}, \text{Capabilities}, \text{Environments}) \longrightarrow \text{Evaluation/Certification} \longrightarrow \text{Release/Runtime}$$

Customer authorization is a separate, scoped governance relationship. It is not a universal final step or a synonym for developer connection.

---

## 2. Information Architecture (IA)

### 2.1 Primary Navigation: Five Pillars
The desktop portal exposes five stable top-level destinations, without horizontal scrolling at supported desktop breakpoints:

| Pillar | Purpose | Main Destinations |
|---|---|---|
| **01 — Home & Projects** | Orient the developer and manage work | Overview, Projects, My Workspace, Activity |
| **02 — Integration** | Connect systems and understand interfaces/data | Connections, Integration Setup, Connector Builder, Data Sources, Schema Discovery |
| **03 — Build Studio** | Create and compose agent capabilities | Tools, Agents, Workflows, Swarms, Knowledge |
| **04 — Test & Release** | Validate, certify, version, release and deploy | Sandbox, Evaluation, Certification, Registry, Deployment |
| **05 — Settings & Advanced** | Configure developer-level and advanced controls | BYOK, API Keys, SDK, signing/export tools, audit/security, tenant settings |

**Discover & Marketplace** is a cross-cutting discovery destination. It is directly discoverable and contextually accessible from Build Studio through actions such as *Import a Capability*. Publish to Marketplace is an action in the release flow, not the same feature as marketplace discovery.

### 2.2 Navigation Behavior
- Keep active organization and project visible in a persistent Project Context Bar.
- Show the current environment clearly, using actual environment data.
- Show security-relevant state in context: connection type, granted scope, authorization status, and whether an operation is simulated or live.
- Preserve project context when moving between pillars.
- Do not show every advanced module as a peer of the five primary destinations.
- Do not duplicate business logic across routes. Contextual links must reach the canonical screen/action.
- Distinguish global notifications from project-specific blockers and next actions.

### 2.3 Overview Requirements
Overview is the project command center, not a dashboard of unexplained counters. It answers:
1. Which organization and project am I working in?
2. Which environment is active?
3. What is the current project state?
4. Which integrations are connected, disconnected, or awaiting setup?
5. Which capabilities exist, and are they draft, tested, certified, or released?
6. What requires attention next?
7. What recent runs, failures, approvals, or releases occurred?

The primary action must be contextual:
- No project selected: Create or select a project.
- Project exists, no integration needed: Create your first capability.
- Integration configured but unvalidated: Test connection.
- Capability draft exists: Run in Sandbox.
- Certification passed: Review release.
- Customer authorization missing: Request customer authorization; never imply the developer can grant it.
- Production release exists: View runtime health.

### 2.4 Project Context Bar
The persistent bar contains:
- Organization selector, where applicable.
- Project selector.
- Environment selector or indicator.
- Project status.
- Relevant security/authorization indicator.
- Breadcrumb for nested resources where useful.

Changing project updates all project-scoped screens and queries. Stale data from the previous project must not remain visible.

---

## 3. Project Context Model (PCM)

### 3.1 Logical Entities
- **Organization:** ownership boundary for teams, projects, and organization settings.
- **Developer identity/membership:** human or service identity and developer-side permissions.
- **Project:** main unit of work and portal context.
- **Environment:** isolated execution/configuration context.
- **Integration:** configured relationship to an external system, database, API, or SaaS service.
- **Connection profile:** endpoint and non-secret configuration.
- **Credential reference:** secure reference managed by the credential/security subsystem; raw secrets must not be exposed in ordinary UI state.
- **Capability:** reusable unit such as connector, tool, agent, workflow, or swarm, according to supported domain contracts.
- **Dependency:** relationship from a capability to integrations or other capabilities.
- **Evaluation/run:** execution and quality evidence under a defined environment and input.
- **Certification:** evidence-backed assessment of a specific artifact/version.
- **Release/deployment:** versioned distribution or activation event.
- **Customer authorization grant:** independently granted permission scoped to customer connection, environment, resource, operation, and/or capability as supported by policy.
- **Revocation:** explicit invalidation of a grant or credential reference.

### 3.2 Relationship Principles
- One Project may have many Integrations.
- One Project may have many Capabilities.
- One Capability may depend on multiple Integrations.
- One Integration may be used by multiple Capabilities, subject to policy and project boundaries.
- One Capability may depend on other Capabilities.
- A project may contain multiple environments and versions.
- Certification and release evidence must refer to an identifiable artifact/version.
- Authorization must be scoped and independently evaluated; do not infer it from connection setup, test success, certification, or publication.

### 3.3 Developer Connection vs Customer Authorization
- **Developer-side connection / test access:** Enables setup and validation in an authorized development context with synthetic, seeded, masked, or approved test data. Must not silently inherit customer production credentials.
- **Customer authorization:** Granted by an authorized customer-side actor through designated governance (`BD-CONNECT`). Explicit, auditable, scoped, and revocable. Must identify customer connection, environment, allowed operations, and capability.
- The UI must never display “Connected” in a way that could be mistaken for “Customer authorized for production.”

---

## 4. Interaction & State Model (ISM)

### 4.1 Flexible Journeys, Not One Mandatory Wizard
Guide users with contextual next actions and dependency-aware progress. Do not force all projects through a single linear wizard.

### 4.2 Journey A — Integrate an Existing System
1. Create/select Organization and Project.
2. Choose *Integrate an Existing System*.
3. Select a supported connector type or configure a custom integration.
4. Configure endpoint and non-secret connection parameters.
5. Attach credentials through the supported secure credential flow (no raw secrets in browser state).
6. Test developer-side connection in the selected environment.
7. Discover APIs, schemas, tables, or operations where supported.
8. Map discovered interfaces to reusable integration operations.
9. Build Tools and/or Agents using those operations.
10. Run evaluations and sandbox tests.
11. Complete certification requirements for the exact artifact/version.
12. Request customer authorization separately where customer data/actions require it.
13. Release/deploy only when relevant policy and release gates pass.
14. Monitor runs, errors, revocations, and resource usage.

### 4.3 Journey B — Create a New Agent Project
1. Create/select Organization and Project.
2. Choose *Create a New Agent Project*.
3. Define purpose and initial capability scope.
4. Create Tools, Agents, Workflows, or Swarms as supported.
5. Add knowledge/memory resources where supported and appropriate.
6. Add integrations only when required by the capability design.
7. Configure model/provider choices through permitted settings.
8. Run sandbox tests and evaluations.
9. Complete certification and release requirements.
10. Configure runtime exposure and customer authorization where applicable.
11. Monitor and iterate.

### 4.4 Journey C — Build a Standalone Capability
A developer can create a standalone Tool or Agent without being forced to create an integration first, provided declared dependencies do not require one.

---

## 5. Marketplace and Release Boundaries

### 5.1 Marketplace Discovery
Supports inbound reuse: browse/search packages, inspect compatibility/dependencies/publisher/version/trust evidence, and import into a project with explicit review.

### 5.2 Publish to Marketplace
Outbound distribution action starting from an identifiable release candidate, following certification criteria, recording version and provenance.

### 5.3 Registry, Certification, and Deployment
- **Registry:** records and resolves artifacts/versions according to platform contracts.
- **Certification:** assesses evidence and requirements for an artifact/version.
- **Deployment:** activates or distributes an eligible artifact into a target runtime/environment.
- **Marketplace:** discovers and distributes reusable artifacts under its own rules.

---

## 6. Implementation Plan & Traceability Disciplines

- **UX-00 — Discovery and Code Traceability:** Inspect routes, components, services, contracts, tests, and project context. Verify Section 8's provisional map against the actual repository.
- **UX-01 — Navigation and Overview:** Five-pillar navigation, persistent Project Context Bar, remove horizontal tab overflow, contextual Overview.
- **UX-02 — Integration Experience:** Group connections, setup, discovery, and connector configuration. Distinguish test connection from customer authorization.
- **UX-03 — Build Studio:** Consolidate capability creation (Tools, Agents, Workflows, Swarms) with dependency awareness.
- **UX-04 — Test & Release:** Connect Sandbox, Evaluation, Certification, Registry, and Deployment.
- **UX-05 — Advanced Settings and Hardening:** Relocate advanced tools without breaking functionality.

---

## 7. Human Acceptance Protocols

- **Protocol A:** First-time external developer ($\text{TTFSC} < 30 \text{ min}$, no coaching).
- **Protocol B:** Software company with an existing system (ERP/DB integration, schema discovery, customer authorization distinction).
- **Protocol C:** New Agent Project (standalone agent/tool creation without forced DB setup).

---

## 8. Definition of Done
The UX re-architecture is complete only when:
1. Five-pillar navigation is implemented without a horizontally scrolling top-level tab bar.
2. Overview provides clear project context and actionable next steps.
3. Project context is consistent across Integration, Build Studio, Test & Release, and Settings.
4. Existing-system and new-agent-project journeys are supported.
5. Standalone capability creation does not require irrelevant integration steps.
6. Developer connection and customer authorization are unambiguously distinct.
7. Marketplace discovery/import and publication are distinct.
8. Test, certification, registry, release, deployment, and authorization states are not conflated.
9. Current code-to-screen mapping is verified against the repository.
10. Regression and security tests pass.
11. All three human acceptance protocols have been run and recorded.
12. No production-readiness claim is made solely from UX acceptance.
