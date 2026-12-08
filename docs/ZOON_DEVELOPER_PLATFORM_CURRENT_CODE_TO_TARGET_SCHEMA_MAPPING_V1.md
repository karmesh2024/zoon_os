# ZOON Developer Platform — Current Code to Target Schema Mapping v1

**Status:** Architecture/code reconciliation baseline  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Reviewed commit:** `a82c46adaa007a4ac7027d5307b7eaf6ccaaade6`  
**Scope:** Developer workspace, capability contracts, workflow/swarm studios, artifact publication, registries and marketplace installation.  
**Database impact:** Design only. No SQL migration or live schema change is authorized or performed by this document.

## 1. Executive decision

The existing Developer Platform contains valuable engineering concepts and user journeys, but it does not yet provide one durable, authoritative product lifecycle.

The target lifecycle remains:

`Developer Artifact → Immutable Release → Validation & Signing → Mother Core Certification/Registry → Customer Installation → Connect Grants → Runtime Re-authorization`

Adopt these rules:

1. **Artifact** is the stable identity and ownership boundary of a developer-authored unit.
2. **Release** is an immutable, content-addressed snapshot with exact dependency pins and provenance.
3. **Certification** is a ZOON decision over a specific release; a developer signature is not certification.
4. **Registry listing** is a distribution/visibility decision over a certified release; it is not an installation.
5. **Installation** is customer-owned, tenant-scoped and pinned to one exact release. Upgrade requires explicit customer acceptance.
6. Customer tenant, configuration, connection grants and operational data belong to the Customer Organization. They do not belong to the developer or integrator.
7. Developer definitions may declare required connector operations and data scopes, but may not contain customer tenant IDs, customer credentials or live customer connection references.
8. An Agent, Skill, Tool, Workflow or Swarm may be a reusable artifact where appropriate. A Digital Employee is a product composition that references exact releases of those artifacts; it is not merely an Agent row.
9. Runtime authority is evaluated at invocation time. A published manifest, UI consent or installed package is not execution authorization.

## 2. Code-to-target mapping

| Current source | Observed current behavior | Decision | Target concept / destination | Main gap |
|---|---|---|---|---|
| `src/components/marketplace/DeveloperPortalDashboard.tsx` | Developer portal and capability type model for Connector, Agent, Tool, Skill, Workflow and Swarm Team | PRESERVE / ADAPT | Developer project and artifact navigation | Existing capability item mixes artifact, version, certification and publication flags |
| `src/components/marketplace/workspace/DeveloperProductWorkspace.tsx` | Useful project workspace sections: build, test, evaluation, versions, export, certification, marketplace | PRESERVE / ADAPT | Developer Engineering workspace | Sections do not yet represent authoritative release lifecycle states |
| `src/components/marketplace/workspace/WorkspaceBuild.tsx` | Agent list fetched from API; Skill/Tool data has mock examples; Agent relationships are string ID arrays | ADAPT | Artifact definitions and explicit versioned bindings | IDs are not immutable release references; mock data can appear beside live data |
| `src/components/zoon-os/admin/AgentBuilderWizardModal.tsx` | Agent creation mixes role, model, tools, knowledge sources, saved database connections and table access | ADAPT / SPLIT | Agent artifact definition + capability bindings + developer-side test connection references | Definition must not carry customer connection credentials or deployment grants |
| `src/components/zoon-os/admin/AgentSystemConfig.tsx` | Role policy, tool allowlist, data access, connectors, knowledge docs and approval settings in one configuration surface | SPLIT | Agent behavior; Governance policy; Knowledge references; declared capability requirements | Developer-authored defaults are not customer effective permissions |
| `src/components/marketplace/workspace/FirstCapabilityWizard.tsx` | Good business-gap guided flow; uses sample catalog rows, timers and hard-coded signing/registration result in publish handler | PRESERVE JOURNEY / REBUILD PUBLISH ACTION | Capability demand → artifact draft → test → release request | Current success path is demonstrative, not durable certification or real publication |
| `src/core/orchestration/capability-contract.ts` | Strong business/technical boundary, data scope, operation, risk, evidence, approval and result contract | PRESERVE / EVOLVE | Canonical Capability contract versioned inside a release | Uses string implementation refs and SemVer fields rather than immutable release IDs/digests |
| `src/components/marketplace/workspace/WorkspaceWorkflowStudio.tsx` | React graph editor and graph validator; seeded default workflow; edits in component state; simulated execution logs and delays | PRESERVE EDITOR + VALIDATOR / REBUILD PERSISTENCE & RUNTIME ADAPTER | Workflow artifact release with graph schema and pinned node dependencies | UI simulation and local state are not execution or durable release evidence |
| `src/components/marketplace/workspace/WorkspaceSwarmStudio.tsx` | React Flow editor with Coordinator, Agent Slot, Fan-Out/Fan-In, Approval and Sub-Swarm concepts; validator | PRESERVE EDITOR + VALIDATOR / ADAPT CONTRACTS | Swarm artifact release with exact Agent/Skill/Tool release bindings | Need canonical binding, authority and dependency pinning; editor state is not persisted release |
| `src/core/extension/extension-registry.ts` | In-memory Map registry; immutable same-version/different-digest rejection; exact SemVer dependency check; manifest pre-binding checks | PRESERVE RULES / REBUILD STORAGE ADAPTER | Release admission and immutable dependency validation | Registry is process-memory only; dependency validation is not a complete signed dependency graph |
| `src/core/developer-platform/developer-artifact-publisher.ts` | Bundles workspace JSON, signs/registers artifact, writes record to Mother Core store | ADAPT / REBUILD SERVICE BOUNDARY | Trusted release builder and publisher service | Caller supplies developer ID and keypair; no demonstrated trusted org authorization, durable release transaction or certification separation |
| `src/core/mother-core/sovereign-distribution-runtime-contract.ts` | Signing, checksum and artifact registry contract with in-memory registry | PRESERVE CRYPTO CONTRACT / UNIFY REGISTRY | Mother Core trust, certification and distribution metadata | Duplicate registry implementation and process-local state |
| `src/core/mother-core/sovereign-repository-service.ts` | Mother Core records, releases, licenses and bindings stored in static Maps | RETIRE AS PERSISTENCE / PRESERVE DOMAIN IDEAS | Mother Core-owned certification, registry, licensing and entitlement repositories | Not durable, not transactional, and mixes platform and customer/developer record families |
| `src/services/marketplace-service.ts` | In-memory tenant extension bindings; installation accepts tenant/user IDs in request object | PRESERVE MARKETPLACE DOMAIN / REBUILD AUTHORITY & STORAGE | Customer-owned installation service and acceptance record | Caller-provided tenant/user cannot establish authority; extension install is not Digital Employee product installation |
| `src/core/orchestration/capability-contract.ts` + Business Domain gap model | Business requirement and developer implementation are conceptually separated | PRESERVE BOUNDARY | Capability demand references a capability contract/release without disclosing raw customer intent | Need privacy-filtered developer demand and explicit customer ownership |

## 3. Reuse decisions by subsystem

### 3.1 Keep and standardize

- Capability input/output, operation, risk, data-scope, evidence and approval contracts.
- Workflow and Swarm visual editors and graph validators.
- Exact version pinning and same-version/different-digest rejection.
- SHA-256 content digest and Ed25519 signature concepts.
- Manifest rule prohibiting customer-bound tenant identifiers and embedded customer credentials.
- Separation of developer system connections from customer system connections.
- Developer guided onboarding from business gap to implementation and test.

### 3.2 Rebuild or adapt before production use

- One canonical artifact and release registry; eliminate parallel authoritative Maps.
- Publisher must derive developer organization/project and publishing permission from trusted server identity, never from request fields.
- Release creation must be atomic and durable. Once created, a release manifest, digest, signature and dependency lock cannot be edited.
- Certification must be a distinct Mother Core decision tied to exact release ID and digest.
- Customer installation must reference a Digital Employee product release (or separately installable capability release), not only an Extension ID.
- Installation must persist customer acceptance, configuration version, release pin, connection grant references and status under customer organization/tenant scope.
- Workflow/Swarm editor saves must use canonical artifact draft APIs; test runs must use a controlled sandbox service and produce durable test evidence.
- Remove demonstrative success claims from paths that use timers, seeded records, fake signatures or simulated logs.

### 3.3 Retire only after migration

- Static in-memory Maps as authoritative registries or tenant installation storage.
- Mock Skills/Tools/Handlers as implicit fallback data in production views.
- SemVer-only implementation references where exact release identity is required.
- Duplicate registry ownership across Extension Registry and Mother Core Registry.
- Any publication/install API that trusts caller-supplied developer, tenant or user identity.

## 4. Canonical target ERD — Developer and distribution slice

This is the logical schema target for the first database build. Names are proposed under the existing `developer` schema unless another owner is stated.

```text
identity.organizations
        |
        | owner_organization_id
        v
developer.artifacts 1 ------ N developer.artifact_releases
        |                           |
        |                           +---- 1:1 typed release specification
        |                           |       - component_release_specs
        |                           |       - capability_release_specs
        |                           |       - digital_employee_release_specs
        |                           |
        |                           +---- N developer.release_dependencies N ---- 1
        |                           |             (exact release_id + digest)
        |                           |
        |                           +---- N developer.release_capability_bindings
        |                                         |
        |                                         +---- exact target artifact_release
        |
        +---- N developer.artifact_collaborators (optional later)

Mother Core / Platform-owned:
platform.release_certification_cases
platform.release_certification_decisions
platform.registry_listings

Customer-owned, separate schema and migration:
customer.digital_employee_installations
customer.installation_acceptances
customer.installation_configurations
connect.customer_connection_grants
```

### 4.1 `developer.artifacts` — stable identity

Minimum fields:
- `id` UUID primary key.
- `owner_organization_id` FK to `identity.organizations`.
- `owner_project_id` FK to `identity.projects`, subject to confirmed project ownership semantics.
- `artifact_kind`: `COMPONENT`, `CAPABILITY`, `DIGITAL_EMPLOYEE`.
- `slug`, `display_name`, `description`.
- `lifecycle_status`: `DRAFT`, `ACTIVE`, `DEPRECATED`, `ARCHIVED`.
- `created_by_user_id`, timestamps.
- Unique owner + artifact kind + slug.

Artifact identity does not change when new releases are published.

### 4.2 `developer.artifact_releases` — immutable release

Minimum fields:
- `id` UUID primary key.
- `artifact_id` FK.
- `version` (normalized SemVer for display and human selection).
- `release_sequence` or equivalent owner-scoped monotonic ordering.
- `manifest_json` canonicalized manifest.
- `manifest_digest` SHA-256.
- `package_digest` SHA-256.
- `signature_algorithm`, `signature`, `signing_key_id`.
- `source_revision`, `build_provenance_json`.
- `runtime_compatibility`, `created_by_user_id`, `created_at`.
- Unique `(artifact_id, version)`; unique `(artifact_id, package_digest)` where appropriate.

The release row and its typed specification/dependency rows are immutable after admission. Mutable lifecycle decisions (revocation, certification, listing) belong in separate append-oriented records, not by editing release content.

### 4.3 Typed release specifications

Use separate one-to-one tables keyed by `artifact_release_id`:

- `developer.component_release_specs`: component subtype and its public contract.
- `developer.capability_release_specs`: business purpose, input/output schema refs, operation declarations, risk classification, evidence contract, approval declaration, data-scope requirements.
- `developer.digital_employee_release_specs`: job identity, responsibilities, KPIs, role behavior, declared capability set, workflow/swarm composition, knowledge/memory policy declarations, governance requirements and integration requirements.

A Digital Employee release may describe a single Agent or a multi-agent Supervisor/team. It must not contain customer tenant IDs, customer secrets, customer connection IDs or customer-specific grants.

### 4.4 Exact dependency lock

`developer.release_dependencies`:
- `parent_release_id`
- `dependency_release_id`
- `dependency_role` / relationship type
- `dependency_digest`
- `required_contract_version`
- `created_at`

Unique parent + dependency + role. Both ends reference immutable releases. Reject self-reference, cycles, digest mismatch and dependencies not admitted for the intended distribution policy. Never resolve a published release's dependency using a moving SemVer range.

### 4.5 Capability bindings

`developer.release_capability_bindings` represents composition and declared execution needs:
- `source_release_id`
- `target_release_id` (exact release)
- `binding_kind`: Agent-to-Skill, Skill-to-Tool, Agent-to-Tool, Workflow-to-Agent/Capability, Swarm-to-Agent/Sub-Swarm, Digital Employee-to-Capability.
- `binding_role`, `input_mapping_json`, `output_mapping_json`.
- `declared_operations`, `declared_data_scope_json`, `delegation_constraints_json`.
- `origin`: direct, via-skill, delegated, workflow-node.
- `created_at`.

The binding declares composition, not effective authorization. Runtime computes and rechecks effective authority from caller, installation, customer grants, policy and platform ceilings.

## 5. Ownership and boundary decisions

| Record family | Owner | Schema |
|---|---|---|
| Developer artifact and release | Developer Organization | `developer` |
| Developer project membership | ZOON identity model | `identity` |
| Release certification decision | ZOON Platform / Mother Core | `platform` |
| Public/private registry listing and distribution policy | ZOON Platform | `platform` |
| Digital Employee installation and local configuration | Customer Organization / Tenant | `customer` |
| Customer connection credentials and grants | Customer, mediated by Connect | `connect` |
| Runtime execution authority and evidence | ZOON Execution/Governance, scoped to customer data owner | `execution` / `governance` |

A developer is a publisher, not the owner of a customer's tenant. An integrator may configure Connect mappings under customer-granted authority but does not become the owner of the Digital Employee product or customer data.

## 6. API/service boundary required

Proposed server-side services (names are logical; implementation not yet claimed):

1. `ArtifactDefinitionService` — create/update draft identity and definition, enforce developer org/project membership.
2. `ReleaseBuildService` — canonicalize manifest, resolve dependencies, produce immutable package and provenance.
3. `ReleaseAdmissionService` — validate schemas, contracts, dependency graph, security manifest and digest.
4. `ReleaseSigningService` — sign approved build payload with protected signing key; never accept private key material from browser payload.
5. `ReleaseCertificationService` — platform-controlled certification decision, separate from developer signature.
6. `RegistryDistributionService` — list/unlist/revoke exact certified release for distribution channels.
7. `CustomerInstallationService` — customer-side acceptance, installation and upgrade pinning; calls Connect grant workflow.
8. `RuntimeCapabilityResolver` — resolve exact installed release dependencies and recheck authorization at each operation.

## 7. First migration sequence and dependencies

| Task | Scope | Depends on | Gate |
|---|---|---|---|
| DEV-DB-01 | `developer.artifacts`, `developer.artifact_releases` | Confirm FK ownership and immutable constraints | Artifact identity and release rows have correct org/project isolation |
| DEV-DB-02 | Typed component/capability/digital employee release specs | DEV-DB-01 | One valid typed spec per release kind |
| DEV-DB-03 | Exact release dependencies and capability bindings | DEV-DB-01/02 | Dependency DAG and exact digest lock tests |
| DEV-DB-04 | Platform certification cases/decisions | Release admission contract | Only platform authority can certify; decision bound to exact digest |
| DEV-DB-05 | Platform registry listings | DEV-DB-04 | Only eligible certified releases discoverable by policy |
| CUST-DB-01 | Customer installation, acceptance, configuration | DEV-DB-05 | Tenant-owned install pinned to immutable release |
| CONNECT-DB-01 | Customer connection grants and mappings | CUST-DB-01 | Install cannot access customer systems without scoped Connect grant |

Do not combine platform certification tables into `developer` simply because they refer to developer releases. Cross-schema FKs may be used within the same independent ZOON PostgreSQL database, but owner and authorization boundaries remain separate.

## 8. Acceptance criteria before DEV-DB-01 migration

- [x] Confirmed live FK semantics for `identity.organizations`, `identity.projects`, `identity.organization_memberships` and `identity.project_memberships` using read-only schema inspection.
- [x] Ownership decision: organization owns artifact; `project_id` is optional project scope/provenance. When present, enforce composite FK `(project_id, owner_organization_id) → identity.projects(id, organization_id)` so an artifact cannot point to another organization's project.
- [x] Confirmed live `identity.projects` has `UNIQUE (id, organization_id)` and `UNIQUE (organization_id, slug)`; `identity.project_memberships` ties `(project_id, organization_id)` to the same project and `(membership_id, organization_id)` to the same organization membership.
- [ ] Define canonical JSON serialization for manifest and package digest.
- [ ] Define signing key custody and key rotation; never accept developer private key from client request.
- [ ] Define version uniqueness and release immutability constraints.
- [ ] Define typed specification validation and cross-release dependency DAG validation.
- [ ] Confirm whether connector adapter is a component, capability, or both (recommended: connector adapter as COMPONENT; business operation exposed through CAPABILITY).
- [ ] Keep customer installation and Connect grants out of DEV-DB-01.
- [ ] Create RLS policies and tests by organization/project membership before exposing APIs.
- [ ] Apply migration only after explicit user approval.

## 9. Current task status

- Code-to-target review: **completed for the bounded files listed in Section 2**.
- Canonical ownership decision: **confirmed** — developer owns artifact/release; ZOON owns certification/registry; customer owns installation/configuration/grants/data.
- Reuse vs rebuild decisions: **recorded**.
- Logical ERD: **defined and reconciled with the live identity schema**.
- DEV-DB-01 FK/ownership validation: **completed read-only against live ZOON identity schema**.
- DEV-DB-01 DDL design: **drafted** in `docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md`; it is a review proposal, not a migration.
- DEV-DB-01 RLS baseline: **inspected** — four identity membership/ownership tables have RLS enabled and no policies. The dedicated Developer runtime/RLS design and Developer role/permission matrix are now documented separately; implementation and negative tests remain open.
- DEV-DB-01 migration: **not created/applied**. The DDL proposal deliberately revokes access from browser roles and `service_role`, enables RLS without policies, and waits for implementation of the dedicated Developer runtime principal/actor-context boundary. Signing and package-storage design decisions are recorded separately; key registry, bucket/policies and credentials remain unimplemented.
- Existing code modified: **none**.
- CI/build/tests run for this documentation review: **none**.

## 10. Next execution slice

Signing and package storage design decisions are now recorded in `docs/ZOON_RELEASE_SIGNING_AND_PACKAGE_STORAGE_POLICY_V1.md`. The remaining critical design blocker is the dedicated Developer runtime principal and membership-bound RLS actor context. Organization/project visibility is now included in the DEV-DB-01 proposal. Next, implement and verify the runtime security boundary, then convert the reviewed DDL proposal into a versioned migration and negative tests. Do not apply it without explicit approval. Keep AUTH-02A SSR and credential-boundary work tracked separately.

### 10.1 Live identity schema evidence (read-only, 2026-12-08)

- `identity.organizations`: primary key `id`; `organization_type` check permits `FREELANCER`, `DEVELOPER_COMPANY`, `CUSTOMER`, `PLATFORM`.
- `identity.projects`: primary key `id`; FK `organization_id → identity.organizations(id)`; unique `(id, organization_id)` and `(organization_id, slug)`.
- `identity.organization_memberships`: unique `(id, organization_id)`.
- `identity.project_memberships`: composite FK `(project_id, organization_id) → identity.projects(id, organization_id)` and `(membership_id, organization_id) → identity.organization_memberships(id, organization_id)`.
- This supports the same-organization composite FK from `developer.artifacts(origin_project_id, owner_organization_id)` to `identity.projects(id, organization_id)`.
- RLS is enabled on `organizations`, `projects`, `organization_memberships` and `project_memberships`, but the live `pg_policies` inspection returned no policies for those four tables. This is default-deny behavior, not a ready-made membership authorization layer.
- Therefore DEV-DB-01 must not assume browser `authenticated` can query identity membership tables. Keep identity schemas private and add narrowly scoped backend runtime access/policies only after the trusted actor resolver and DB role model are specified. A transaction-local actor context may support RLS defense-in-depth, but it is not a substitute for a trusted server-only database credential and server-derived subject.
- The live database currently has zero organizations and zero projects; the schema is present, but no Developer organizations/projects have been provisioned. No data was inserted or modified during this inspection.
- The DDL proposal adds `owner_organization_type` and a composite FK to `(identity.organizations.id, organization_type)` so only FREELANCER/DEVELOPER_COMPANY organizations can own developer artifacts, and changing an owning organization's type is restricted while artifacts exist.


### 10.2 Release integrity design decision

- ZOON Publisher Attestation is distinct from developer publishing authority, Mother Core certification and customer acceptance.
- Development signing uses a server-only environment-secret adapter; production can move to KMS/HSM through a provider-neutral interface.
- Private release packages target a private bucket in the independent ZOON Supabase project, with content-addressed create-only uploads and mandatory digest verification.
- No signing key or bucket has been created. No storage policies or credentials have been changed.


### 10.3 Organization vs project visibility

DEV-DB-01 now distinguishes ownership from visibility:
- Artifact owner is always a Developer Organization.
- visibility_scope=ORGANIZATION requires active organization membership and an exact organization-scoped permission.
- visibility_scope=PROJECT requires an origin project in the same organization, active project membership and an exact project-scoped permission.
- Project-private artifacts are not implicitly shared with other projects. A future explicit project-artifact binding is required for controlled reuse.
- RLS context is transaction-local and server-derived; owner organization must match active organization, and project-private access must match active project.

Design references: docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md and docs/ZOON_DEVELOPER_RUNTIME_DB_ACCESS_AND_RLS_DESIGN_V1.md.


### 10.4 Runtime access design

The dedicated server-side access design is documented in docs/ZOON_DEVELOPER_RUNTIME_DB_ACCESS_AND_RLS_DESIGN_V1.md. It separates the Identity Reader and Developer Runtime roles/credentials, uses transaction-local verified actor and active organization/project context, and applies exact organization/project permissions through narrowly scoped RLS helper functions in the non-exposed internal schema. No roles, helper functions, policies, credentials or grants have been created yet.


### 10.5 Developer organization authorization model

The role/permission matrix is now defined in docs/ZOON_DEVELOPER_ORGANIZATION_ROLES_AND_PERMISSION_MATRIX_V1.md:
- Freelancer uses an explicit organization membership and FREELANCER_OWNER role; no implicit bypass.
- Developer Enterprise uses DEVELOPER_OWNER, DEVELOPER_ADMIN, PROJECT_ADMIN, DEVELOPER_ENGINEER, DEVELOPER_PUBLISHER and DEVELOPER_AUDITOR templates.
- Project-scoped permissions are effective only when the member also has active project membership.
- Developer Publisher can submit releases but cannot certify them; Mother Core certification remains a platform authority.
- Developer roles never grant Customer data or Connect access.

No permission keys or roles have been seeded in the live database.
