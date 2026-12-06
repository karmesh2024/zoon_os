# Zoon Track A15 — D73 Enterprise Runtime Architecture

**Status:** DOCUMENTED — target runtime topology and deployment boundaries  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Where Zoon components run, how they communicate, and how trust and data boundaries are enforced  
**Depends on:** ZTOE v1.1, I53–I68, D70, D71 and D72

> This is a target architecture record, not evidence that the current repository has implemented or deployed these components. No runtime code, database, SQL, migration, RLS, grants, credentials, provider settings, tests, build, merge or deployment were changed by this documentation task.

## 1. Executive decision

Zoon should begin with a **modular server-side control plane and a separately deployable execution worker/gateway boundary**, not a fleet of premature microservices. Logical modules must have explicit interfaces, ownership and authorization rules even when several modules initially run in one server application.

The target separates three trust and operating environments:

1. **Zoon Control Plane:** Mother Core, identity, organizations/projects, entitlements, policy, artifact registry, deployment/install management and administrative control.
2. **Execution Plane:** durable run/task orchestration, queue/lease/worker runtime, Model Gateway, approval coordination, audit/trace/metering and connector dispatch.
3. **Customer Data Plane:** customer-owned ERP/CRM/HR/databases and optional customer-side Runtime Gateway, inside the customer's network or hosting boundary.

Developer Desktop and Business Desktop are client applications, not database hosts, privileged backends, or sources of authorization. They call authenticated Zoon APIs and display server-confirmed state. They may keep bounded encrypted local state under policy, but cannot turn offline state into server authority.

**Initial persistence decision:** one independent Zoon PostgreSQL project/database topology after B0 closure and explicit B1 approval. Do not create one database per customer by default. Customer operational records remain in their source systems under D70. Do not introduce a separate queue database, vector database, graph database or microservice fleet until measured requirements justify them.

## 2. Logical topology

```text
                 +--------------------------------------+
                 |            ZOON CLIENTS              |
                 | Developer Desktop | Business Desktop |
                 | Mother Core Web Console              |
                 +-------------------+------------------+
                                     |
                       HTTPS / authenticated APIs
                                     |
+------------------------------------v-----------------------------------+
|                         ZOON CONTROL PLANE                              |
|                                                                        |
| Mother Core / API Edge                                                 |
|  - Identity & Membership       - Organization / Project                |
|  - License / Entitlement       - Policy & Capability                   |
|  - Artifact Registry           - Distribution / Installation           |
|  - Admin & Tenant Governance   - Customer Deployment Registry           |
|                                                                        |
|              Trusted server context and policy decisions              |
+------------------------------------+-----------------------------------+
                                     |
                       durable commands / outbox
                                     |
+------------------------------------v-----------------------------------+
|                          ZOON EXECUTION PLANE                           |
|                                                                        |
| Execution Coordinator / Workflow Engine                               |
|  - Run / Task / Attempt       - Queue / Lease / Fencing                |
|  - Approval Coordinator       - Checkpoint / Resume                    |
|                                                                        |
| Worker Runtime                 Model Gateway                            |
|  - Agent Runtime               - Provider routing                       |
|  - Skill / Tool adapters       - Payer / budget / usage                 |
|  - Policy re-check             - Egress / residency checks              |
|                                                                        |
| Memory Access Layer            Credential Broker                       |
| Audit / Action History / Trace / Metering / Reconciliation             |
+------------------------------------+-----------------------------------+
                                     |
                       outbound authenticated channel
                                     |
+------------------------------------v-----------------------------------+
|                       CUSTOMER DATA PLANE                               |
|                                                                        |
| Customer Runtime Gateway (optional deployment component)              |
|  - Workload identity / mTLS     - Connector adapters                   |
|  - Local policy enforcement    - Secret references / OS vault          |
|                                                                        |
| Oracle / SAP / SQL Server / PostgreSQL / CRM / HR / Files / APIs       |
| Customer source of truth; data remains under customer ownership        |
+------------------------------------------------------------------------+
```

This diagram is logical. It does not require each box to be a separate network service or process on day one.

## 3. Runtime components and ownership

| Component | Responsibility | Must not do |
|---|---|---|
| Mother Core | Platform governance, organizations, projects, licenses, entitlements, artifact publication/distribution and global policy | Execute arbitrary customer business operations with broad customer credentials |
| API Edge / Ingress | Authenticate requests, validate schemas, rate-limit, establish correlation and route to trusted modules | Trust client tenant/role/approval/capability claims |
| Identity & Authorization | Resolve user, membership, project, workload, device, role, grant and policy epoch | Treat login or user metadata as sufficient authorization |
| Artifact Registry | Publish and resolve immutable agent/workflow/skill/tool releases and revocation | Let mutable aliases alter an already pinned run |
| Execution Coordinator | Create runs/tasks/attempts, manage dependencies, checkpoints, state transitions and idempotency | Store canonical state in process-local Maps or promises |
| Workflow Engine | Interpret pinned workflow definition and create zero/one/many tasks per node | Execute unrestricted model-generated code |
| Agent Runtime | Run an agent turn under a task envelope; assemble bounded context and produce typed proposals | Grant its own authority or access customer secrets |
| Worker Runtime | Claim leased tasks, execute bounded steps, heartbeat and persist results with fencing | Continue writing after losing its lease or impersonate the human user |
| Model Gateway | Select permitted provider/model, enforce egress, payer, budget, usage and fallback policy | Silently route restricted data to a fallback provider |
| Memory Access Layer | Authorize memory reads/writes, apply scope/provenance/freshness/lifecycle rules | Become a source of authorization or truth |
| Credential Broker | Resolve narrowly scoped, short-lived credential material or references | Return reusable broad secrets to clients, prompts or general logs |
| Approval Coordinator | Bind approvals to exact action hashes, approver, policy and expiry | Accept reusable approval booleans or approve changed actions |
| Customer Runtime Gateway | Authenticate Zoon workloads and enforce local connector permissions near customer systems | Trust arbitrary inbound commands or expose customer network broadly |
| Connector Adapter | Speak a specific source-system protocol and map typed operations | Assume all products from one vendor use the same protocol |
| Audit / Metering | Persist security decisions, business outcomes, execution evidence and usage ledgers | Treat logs or model claims as proof of completed customer action |
| Desktop clients | Present UI, collect intent, hold bounded encrypted local state and reconnect | Connect directly to privileged DB or become an authorization server |

## 4. Physical deployment model: logical modules versus deployables

Start with a small number of independently understandable deployables:

### Deployable A — Zoon Server Application
A modular server application containing API Edge, Mother Core modules, identity/authorization, policy, artifact management, approval APIs, Memory Access Layer and administrative APIs. Modules have separate interfaces and repository ownership even if they share one process initially.

### Deployable B — Execution Worker
A separately runnable worker process that claims durable tasks, loads pinned releases, calls Model Gateway and approved tools, and writes results under lease/fencing controls. It has no broad database or customer credentials. Scale workers independently from interactive APIs.

### Deployable C — Customer Runtime Gateway (when needed)
A customer-side service/agent installed in the customer's environment for private source-system connectivity. It uses outbound authenticated communication where feasible, has a customer-controlled service identity and local OS/network restrictions, and can be deployed independently of Desktop.

### Deployable D — Desktop clients
Two separately packaged products: Developer Desktop and Business Desktop. They may share UI libraries and secure client foundations, but product capabilities, APIs, configuration, release channels and authorization remain distinct.

### Shared managed dependencies
- Independent Zoon PostgreSQL as canonical control-plane and execution persistence.
- Object storage only for approved artifacts/evidence/content that should not live in relational rows.
- Queue delivery initially via PostgreSQL transactional outbox and durable task claiming; add a broker only when measured throughput/fan-out justifies it.
- Telemetry/export integrations behind provider-neutral interfaces; vendor choice is deferred.
- Auth/session infrastructure as selected for the independent Zoon project after B0/B1.

Do not add Redis as the source of truth for tasks, runs, approvals or revocations. A cache may accelerate reads but must be disposable and invalidated by authoritative version changes.

## 5. Runtime placement by product

| Product / surface | Runs where | Owns | Does not own |
|---|---|---|---|
| Mother Core Console | Browser, served by Zoon | Platform administration UI | Platform secrets or DB authority |
| Developer Desktop | Developer workstation | Agent/workflow authoring UI, local drafts, signed package workflows | Production execution authority or customer data plane |
| Business Desktop | Customer workstation | Business-domain UI, user interaction and approved local cache | Customer ERP database or Zoon server identity |
| Mother Core backend | Zoon-controlled hosting | Platform control plane | Customer's entire operational database |
| Execution workers | Zoon-controlled worker environment initially; customer-local execution only as a later explicit profile | Durable task execution within granted envelope | Global unrestricted access |
| Customer Gateway | Customer network / approved customer hosting | Local connector and private network access | Zoon platform governance |
| Customer ERP/CRM/HR | Customer-selected environment | Business records and transaction source of truth | Zoon licensing and platform identity |

Desktop products are not the same thing as runtime placement. A customer may use Business Desktop while the actual agent execution occurs on Zoon workers and a customer-side gateway. Conversely, a regulated customer may later require selected execution components to run within its own boundary. That is a deployment profile, not an assumption that every Desktop installation is a server.

## 6. Deployment profiles

### Profile 1 — Zoon-hosted control plane + customer-side gateway (recommended initial enterprise path)
- Zoon hosts control plane, independent PostgreSQL and execution coordination.
- Customer installs a small gateway near private ERP/CRM/database systems.
- Gateway initiates outbound authenticated connectivity to Zoon; inbound firewall openings are avoided where feasible.
- Customer source data stays at source; only approved, minimized request/response data crosses the boundary.
- This is the default target for hybrid customers, subject to customer policy and legal/residency requirements.

### Profile 2 — Zoon-hosted only / public API integrations
- Zoon control plane and workers call customer-approved public SaaS APIs.
- No gateway is required if the integration does not need private network access.
- OAuth/secret handling remains server-side through the approved credential boundary.
- This profile is not permission for broad customer data replication.

### Profile 3 — Customer-hosted execution plane (future, conditional)
- Selected worker runtime, gateway, or execution services run in the customer's cloud/on-prem environment.
- Zoon may retain platform control plane or use a separately approved customer-hosted control plane model.
- Requires a defined trust federation, offline/revocation behavior, upgrades, telemetry, support, backup, licensing and key custody.
- Do not promise full air-gapped operation until control-plane dependencies, license checks, model endpoints and update mechanisms are designed and tested.

### Profile 4 — Fully customer-hosted Zoon (future product option, not initial assumption)
- Control plane, persistence and execution all run under customer ownership.
- Requires separate release, licensing, support, backup/DR, identity federation, upgrade and security operating model.
- It is not achieved merely by installing Business Desktop or the Runtime Gateway.

**Decision:** implement Profile 1 architecture first. Keep Profile 2 supported through adapters. Treat Profiles 3 and 4 as explicit future deployment products, not accidental side effects.

## 7. Communication contracts and trust boundaries

| From → To | Channel | Required controls |
|---|---|---|
| Desktop → Zoon API | HTTPS API | User session, device posture/identity where required, CSRF/origin controls for browser flows, rate limits, server-derived scope |
| API → internal modules | In-process typed interfaces initially | No client context object accepted as authority; explicit validated command/query contracts |
| Coordinator → worker queue | Transactional outbox + durable task claim | Idempotent delivery, lease, fencing token, expiry and bounded capability |
| Worker → Model Gateway | Authenticated internal API/interface | Task envelope, model/data policy, payer, budget reservation and egress checks |
| Worker → Credential Broker | Authenticated scoped request | Task audience, connector grant, short-lived secret material, audit |
| Worker → Customer Gateway | Outbound authenticated channel / approved transport | Workload identity, mTLS or equivalent, signed task envelope, expiry, replay protection |
| Gateway → customer source | Local protocol adapter | Customer service account, least privilege, network allowlist, typed operations and timeouts |
| Components → telemetry | Structured event/trace export | Redaction, classification, correlation and no secrets/raw unrestricted payloads |

Internal HTTP is not automatically trusted because it is “inside the network.” Each service boundary must authenticate workload identity and validate the task capability. If modules run in one process initially, they still use narrow interfaces and must not share mutable privileged state arbitrarily.

## 8. Data and persistence boundaries

Independent Zoon PostgreSQL stores Zoon-owned canonical records such as:
- users and identity linkage, organizations, memberships, projects and grants;
- licenses, entitlements, policies, capability definitions and revocation epochs;
- agent/workflow/tool/skill release metadata and installation/deployment state;
- WorkflowRun, WorkflowNode, Task, Attempt, lease, checkpoint and outbox state;
- approval decisions and references to immutable action envelopes;
- memory metadata, provenance, lifecycle and authorized content references per D71;
- connector registrations, scoped grants and credential references (not plaintext secrets);
- audit/action history/trace metadata and metering ledger as separately governed event families.

Customer ERP/CRM/HR records remain in their source systems by default. The gateway returns only data required for the authorized task. No automatic full database replication or customer-per-customer Zoon database is implied.

Object storage may hold signed artifacts, large approved documents or evidence blobs, with database metadata, digest, access policy and deletion lineage. It is not an ungoverned alternate database.

Desktop local storage is limited to encrypted drafts, device registration material protected by the OS, bounded caches and pending intents. It must not store service-role credentials, broad customer passwords, canonical approvals, durable task leases or authoritative entitlements.

## 9. Security architecture and blast-radius controls

- **Tenant isolation:** server-derived tenant/org/project scope; explicit repository predicates and RLS defense in depth after B1/B2.
- **Workload isolation:** workers receive task-specific short-lived capabilities; use process/container/OS isolation according to actual threat model, not a TypeScript “sandbox” claim.
- **Network isolation:** worker egress allowlists; customer gateway only reaches configured source hosts/ports; deny arbitrary SSRF and arbitrary URL fetch.
- **Credential isolation:** secret broker and customer OS/vault boundary; credentials are never placed in prompts, Desktop bundles, source files or ordinary logs.
- **Artifact supply chain:** immutable digests, publisher trust, signature verification, dependency lock and revocation.
- **Policy freshness:** every consequential dispatch rechecks relevant grant/policy/revocation epochs.
- **Database blast radius:** separate least-privilege DB roles by workload; service-role access isolated and audited; no browser or Desktop direct DB access.
- **Control/data plane separation:** customer source credentials and records are not treated as platform-wide Mother Core data.
- **No fail-open:** unavailable authorization, grant, approval or policy state blocks consequential execution unless a narrowly defined, reviewed degraded mode explicitly permits it.
- **No false sandboxing:** enforce filesystem, process, network and CPU/memory limits at OS/container/VM boundary where untrusted code is executed.

## 10. Scaling and capacity strategy

Scale by measured bottleneck, not by architecture fashion:
1. Scale stateless API instances horizontally behind a load balancer.
2. Scale worker pools independently by task class, tenant fairness, concurrency and resource profile.
3. Use database indexes, bounded transactions, partitioning only when measured volume requires it, and connection pooling.
4. Apply per-tenant quotas, queue fairness and backpressure so one tenant cannot starve others.
5. Separate long-running tasks from interactive API request lifetimes.
6. Use object storage for large immutable artifacts rather than oversized relational rows.
7. Add a dedicated message broker only when queue volume, fan-out, latency or operational isolation demonstrates the need.
8. Add separate services only when independent scaling, security isolation, deployment cadence or failure isolation produces a measurable benefit.

Do not put a long-running agent execution inside a browser/API request. API returns accepted/queued status and run reference; durable worker execution continues independently.

## 11. Failure and degraded operation

| Failure | Required behavior |
|---|---|
| API instance restarts | Durable run/task state remains; client polls/subscribes through authorized API |
| Worker crashes before dispatch | Lease expires; new attempt only after fencing and retry classification |
| Worker disconnects after external dispatch | Mark UNKNOWN and reconcile; do not blindly repeat |
| PostgreSQL unavailable | Stop new durable admissions/claims; do not pretend a task was persisted |
| Queue delivery duplicated | Idempotent consumer and unique task/attempt constraints |
| Model provider unavailable | Approved fallback reauthorization or explicit degraded/failure state |
| Customer gateway offline | Pause affected tasks; preserve safe state; report source unavailable/stale |
| Customer source unavailable | Do not invent records or claim successful write |
| Policy/identity provider unavailable | Fail closed for consequential actions; use only explicitly approved bounded session behavior |
| Telemetry exporter unavailable | Buffer/retry according to event class; critical audit persistence cannot silently disappear |
| Desktop offline | Permit only bounded local drafts/cache; no offline authorization or consequential execution |
| Credential revoked | Deny new dispatch; stop/reconcile active work according to D72 risk semantics |

Availability targets and recovery objectives are not invented here. Define RTO/RPO, SLOs and queue retention after workload measurement and a recovery test (I62/I63).

## 12. Technology choices: decided versus deferred

### Decisions now
- Independent Zoon PostgreSQL as canonical persistence after B1/B2.
- Modular server application for control-plane modules initially.
- Separately runnable execution workers.
- Customer-side gateway for private network access.
- Transactional outbox and PostgreSQL durable task claiming as the initial queue design, subject to load testing.
- Provider-neutral interfaces for model, crypto/key management, telemetry, object storage and connector protocols.
- Separate Developer Desktop and Business Desktop products, with shared foundations only where safe.

### Deferred pending evidence
- Supabase versus another managed Postgres/Auth hosting arrangement for the independent project: constrained by B0, region, cost, support and user approval.
- Tauri 2 versus Electron: requires prototype and security review; no final shell decision here.
- Kubernetes versus managed containers/VMs: do not adopt Kubernetes before operational need.
- Redis or external broker: only after measured queue/cache requirements.
- Dedicated vector or graph service: D71 requires measured need and isolation/deletion evidence.
- Separate microservices per module: only when operationally justified.
- Customer-hosted/air-gapped control plane: separate product/deployment decision.
- Specific telemetry, secrets vault, object storage and model providers: cost, residency, portability and threat-model review first.

Prisma remains selective and server-only after the independent schema and B1/B2. SQL migrations remain the single schema history. No Prisma Migrate or production `db push` is introduced by this document.

## 13. Operational deployment and release model

- Control-plane and worker releases are versioned and independently deployable where compatibility permits.
- Worker compatibility is explicit: a task pins artifact/runtime contract; incompatible workers do not claim it.
- Database migrations use expand/contract sequencing and are applied only to the independent Zoon project after review.
- Gateway releases are customer-scoped, signed, versioned and support controlled rollout/rollback; revocation and minimum supported version are enforced.
- Desktop release channels are separate from server release channels; clients handle API compatibility and update verification.
- Secrets/configuration are injected through deployment secret facilities, never committed to repository.
- Rollback must not silently downgrade schema or revive revoked grants, artifacts or credentials.
- Deployment evidence includes commit, artifact digest, environment, migration version, health checks and rollback plan.

No production release or deployment is authorized by D73.

## 14. End-to-end placement scenarios

### Scenario A — Developer publishes an agent
Developer Desktop submits a package to Mother Core APIs. Mother Core verifies publisher authority, validates and signs the immutable release, stores registry metadata and artifact content, and updates distribution eligibility. Desktop does not publish directly to production runtime or set its own certification state.

### Scenario B — Business user asks a digital employee to read an order
Business Desktop calls the Zoon API. Control Plane authenticates and authorizes the user and tenant. Execution Plane creates a durable run/task. Worker obtains a task-scoped capability, calls the customer gateway, and reads the customer source. The response includes freshness/provenance and is returned through the authorized API. Customer records remain in the source system.

### Scenario C — Customer system is private/on-prem
Zoon worker cannot directly reach the private database. It dispatches a scoped task through an authenticated outbound gateway channel. The gateway checks customer deployment identity, task signature/expiry, connector grant and typed operation, then calls the local Oracle/SAP/SQL adapter. No broad inbound network tunnel or arbitrary SQL is exposed.

### Scenario D — Regulated customer requires local execution
This is not solved by installing Desktop. A separately deployed customer execution profile is designed, including local workers, model endpoint/data egress, identity federation, licensing, revocation, support, updates, backup and telemetry. Until those are tested, the product must not claim fully local or air-gapped execution.

## 15. Acceptance and architecture validation

Before runtime implementation is declared production-capable, prove:
1. API and Desktop cannot bypass server authorization or access privileged DB roles.
2. Tenant/project isolation holds across API, worker, memory, artifact and connector paths.
3. Worker identity is distinct from user/device identity and capabilities expire/revoke.
4. A worker with a stale lease/fencing token cannot commit.
5. Worker restart and duplicate outbox delivery do not duplicate tasks or side effects.
6. Customer gateway rejects forged tenant/deployment/approval claims and replayed/expired envelopes.
7. Network policy blocks arbitrary SSRF, shell, filesystem and unapproved egress.
8. Credentials do not appear in Desktop bundle, model prompt, logs, trace or errors.
9. Customer source data remains in source unless a separately authorized storage purpose exists.
10. Customer gateway outage and customer source outage are reported honestly.
11. Model fallback is reauthorized against payer, data class, residency and budget.
12. Restore preserves revocation/deletion and reconciles pending tasks safely.
13. Each deployable has a tested health/readiness contract and operational owner.
14. Upgrade/rollback compatibility is tested across server, worker, gateway and Desktop versions.

## 16. Implementation sequence

| Phase | Deliverable | Gate |
|---|---|---|
| R0 Architecture contract | D73 component boundaries, deployment profiles, trust and communication contracts | DOCUMENTED and reviewed |
| R1 B0 closure | Execute and evidence B0-01..10; owner credential actions | B0 fully closed |
| R2 Independent foundation | Create independent Zoon project and establish identity/base schema | Explicit B1 approval; B2 schema/RLS review |
| R3 Modular server foundation | API, identity, org/project, authorization and audit contracts backed by new DB | Cross-tenant tests pass |
| R4 Execution worker foundation | Durable run/task/attempt, outbox, leases, fencing and worker identity | Restart/concurrency/retry tests pass |
| R5 Gateway vertical slice | One customer-side gateway and one read-only connector | Real customer-authorized integration test |
| R6 Controlled write | One typed action with approval, idempotency and reconciliation | Exact-action and UNKNOWN-outcome tests pass |
| R7 Scale/deployment profiles | Capacity, HA/DR, customer-hosted profile if justified | Measured SLO/RTO/RPO and operational proof |

No phase permits changes to Remony. No DB is created in R0. B1 begins only after B0 closure and explicit user approval.

## 17. Traceability

| Prior decision / audit | D73 application |
|---|---|
| ZTOE v1.1 | Durable workflow/run/task semantics and pinned workflow version |
| I53 | Independent Zoon persistence topology |
| I54/I61 | Mother Core artifact registry, immutable releases and distribution |
| I55/I56 | Execution workers, leases, fencing and durable queue |
| I60 | Desktop client boundary and customer-side gateway |
| I62/I63 | Operational events, incident handling, backup and DR |
| I66/I67 | Metering and Model Gateway as execution-plane modules |
| I68 | Threat boundaries, workload identity, egress and credential isolation |
| D70 | Customer source systems remain source of truth |
| D71 | Memory Access Layer as governed server module |
| D72 | End-to-end execution lifecycle and exact action authorization |

## 18. Task register

| ID | Priority | Status | Acceptance evidence |
|---|---|---|---|
| RT-01 | P0 | DOCUMENTED | Control Plane / Execution Plane / Customer Data Plane boundaries |
| RT-02 | P0 | DOCUMENTED | Modular server-first architecture; no premature microservice fleet |
| RT-03 | P0 | DOCUMENTED | Runtime component ownership and forbidden responsibilities |
| RT-04 | P0 | DOCUMENTED | Separate deployable worker and task-scoped workload identity |
| RT-05 | P0 | DOCUMENTED | Desktop is client only; Developer and Business products remain distinct |
| RT-06 | P0 | DOCUMENTED | Customer Runtime Gateway and private network boundary |
| RT-07 | P0 | DOCUMENTED | Zoon-owned versus customer-owned data placement |
| RT-08 | P0 | DOCUMENTED | Communication channels and trust requirements |
| RT-09 | P0 | DOCUMENTED | Initial durable queue/outbox design and broker deferral criteria |
| RT-10 | P0 | DOCUMENTED | Secret, network, artifact and tenant blast-radius controls |
| RT-11 | P1 | DOCUMENTED | SaaS/hybrid/customer-hosted deployment profiles and restrictions |
| RT-12 | P1 | DOCUMENTED | Scaling, backpressure and service-separation criteria |
| RT-13 | P1 | DOCUMENTED | Failure/degraded behavior and truthful availability semantics |
| RT-14 | P1 | DOCUMENTED | Version compatibility, rollout, migration and rollback principles |
| RT-15 | P1 | DOCUMENTED | End-to-end placement scenarios and architecture acceptance tests |
| RT-16 | P1 | OPEN | Prototype and threat-review Tauri 2 versus Electron; no shell decision yet |
| RT-17 | P1 | OPEN | Measure workload and validate PostgreSQL queue/outbox before broker decision |
| RT-18 | P1 | OPEN | Define and test customer-hosted execution profile only when customer requirement exists |

DOCUMENTED means the target contract is written, not implemented. RT-16..18 remain OPEN because they require prototypes, workload evidence or a concrete deployment requirement.

## 19. Explicit non-actions and gate status

No code, database, schema, SQL, migration, RLS, grants, credential, provider, network configuration, Desktop package, customer gateway, tests, build, merge or deployment was changed or executed. No independent Zoon project was created. No production capability is claimed.

**B0 remains OPEN. B1 remains BLOCKED.** “استمر” authorizes continued planning/documentation only; it does not authorize creating the independent project, applying SQL, modifying Remony, rotating credentials or deploying.

## 20. Final decision

Zoon starts as a modular server-side control plane with separately runnable durable execution workers and an optional customer-side gateway for private data access. Desktop products remain clients. One independent Zoon PostgreSQL is the initial canonical platform store after B0/B1/B2 gates; customer operational records remain in customer systems. Deployment profiles are explicit, authority is server-owned, and service separation is driven by measured operational need rather than fashion.
