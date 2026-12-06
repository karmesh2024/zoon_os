# I54 — Developer Artifact Ownership, Versioning, Licensing, and Customer Installation Audit

**Track:** A15 / independent Zoon identity and persistence  
**Status:** Targeted source audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Developer-created Agents, Skills, Tools, Workflows, Swarms, artifact publication, Mother Core licensing/entitlements, Desktop distribution, customer installation, update and revocation semantics.

## Executive decision

Adopt a **single immutable artifact-release model** across Developer Platform, Mother Core, Business Domain, and both Desktop applications:

1. A developer owns a mutable workspace and its drafts.
2. Publishing creates an immutable, content-addressed artifact release with a pinned manifest, dependency graph, capability declaration, runtime compatibility, and certification envelope.
3. Mother Core owns publisher verification, commercial licensing, entitlement issuance, catalog/distribution authority, and revocation state. It does not own the developer's editable source workspace or customer operational data.
4. A customer organization installs an exact artifact release into an organization/project scope. The installation record pins the release digest and policy/compatibility metadata.
5. Updating creates a new release and a separate customer rollout decision. It never mutates an installed release or rewrites an existing WorkflowRun.
6. Existing WorkflowRuns remain pinned to the exact workflow/artifact versions and action/configuration digests they started with. A revoked release blocks new admissions/executions; active runs follow an explicit emergency-stop policy and must not silently switch versions.
7. The Desktop applications are clients of authenticated Zoon APIs. They must not be the authority for publishing, entitlement decisions, customer installation, or revocation.

This is a target architecture decision, not a claim that the current repository already implements the complete lifecycle.

## Ownership boundaries

| Object | Canonical owner | Mutable? | Notes |
|---|---|---:|---|
| Developer workspace/project and drafts | Developer Platform | Yes | Scoped to verified developer organization/project membership |
| Agent/Skill/Tool/Workflow/Swarm draft | Developer Platform | Yes | Draft revisions remain separate from published releases |
| Published artifact release and manifest | Developer intellectual property; registry stores certified release metadata/package | No | Immutable digest and version identity |
| Certification and publisher trust decision | Mother Core | No per certification | Certification key/version and trust-anchor evidence must be pinned |
| Product, plan, license, entitlement, subscription | Mother Core | Lifecycle state only | License and entitlement are distinct; both must be checked |
| Marketplace listing and distribution channel | Mother Core | Listing state only | Listing changes must not mutate artifact bytes |
| Customer installation and rollout assignment | Customer organization / Business Domain control plane | Yes, by new events/versions | Each installation pins exact release |
| WorkflowRun and execution snapshot | Execution plane | State transitions only | Preserve artifact/workflow version and digest used at start |
| ERP/HR/procurement records, customer credentials | Customer systems / customer data plane | Customer-owned | Never bundled into developer artifacts or Mother Core registry |

A developer may distribute a product to multiple customer organizations, but the developer must not gain access to their operational data by virtue of publication or installation. Customer-specific configuration, connector references, secrets, and approval policies are separate installation/runtime records and are never embedded into the reusable developer artifact.

## Repository evidence and findings

### Positive controls already present

- `ArtifactCertificationServiceV1` is marked `server-only`, checks an active signing-key descriptor against an independently resolved trust anchor, validates the key fingerprint, signs a versioned statement, and self-verifies the signature against the anchored public key.
- `ArtifactTrustEngine.certifyArtifactV1` validates manifest structure, computes a canonical content digest, rejects prohibited customer credential fields, and delegates certification to the V1 service.
- The legacy digest-only signer and legacy package verification path are deliberately disabled. The legacy distribution service returns `ARTIFACT_CERTIFICATION_V1_REQUIRED`; this is a good fail-closed direction.
- `SignedEntitlementTokenService` refuses to issue or verify entitlement tokens until a pinned Mother Core trust provider/bundle is supplied. It explicitly rejects an embedded public key as an independent trust anchor.
- Tests exist that assert rejection of legacy distribution without V1 certification and pinned trust.

### Blocking findings

1. **The V1 package path is not connected to a V1 registry/admission path.** `ArtifactDistributionPackageEngine.createCertifiedDistributionPackageV1` returns `ZoonCertifiedDistributionPackageV1`, but `MotherCoreArtifactRegistryService.publishPackage` accepts the legacy `ZoonDistributionPackage` type and calls `verifyDistributionPackage`, which always returns false. The registry therefore cannot publish the new V1 package through this method. The customer installation engine also accepts the legacy package shape, not the certified V1 envelope. This is a fail-closed gap, not a reason to re-enable legacy verification.

2. **Multiple competing publishing authorities exist.** `DeveloperArtifactPublisher`, `DesktopMarketplacePublisher`, `SovereignDistributionService`, and `MotherCoreArtifactRegistryService` expose overlapping publication/catalog/release flows. They use different package types, signature rules, and stores. Consolidate behind one server-side Mother Core publication command and one certified release contract.

3. **Publisher identity is caller-supplied in older flows.** `DeveloperPublishRequest.developerId`, `artifactId`, version, capability lists, and developer key pair are request fields. The older publisher signs and records these values without showing a verified actor-to-developer-organization membership check. The server must derive publisher organization and authorized project from the verified execution context; request fields may identify a target resource but never prove ownership.

4. **Commercial entitlement checks are not consistently authoritative.** `DeveloperEntitlementGate.checkDistributionRight` accepts a `DeveloperLicenseContext` supplied as a function argument. Schema validation and expiry/status checks are useful, but they do not establish that the license was issued by Mother Core, is the current persisted record, belongs to the authenticated developer organization, or has not been revoked since the caller obtained it. The DEV_MODE template is explicitly unsigned and permits local build/test only; production routes must fail closed if it is reachable.

5. **Desktop marketplace state is process-local and client-side.** `DesktopMarketplacePublisher` stores catalog items in a static Map and makes a capability decision through `MotherCoreAuthBridge`. This is suitable as a prototype/test harness, not as the authoritative marketplace. Catalog listing, publication, price, and revocation must be persisted and authorized on the server.

6. **Mother Core sovereign records are process-local Maps.** `MotherCoreSovereignStore` keeps licenses, entitlements, product releases, artifact licenses, registry records, client tokens, CRLs, and deployment bindings in static Maps. Restart/multiple-instance durability, transactions, uniqueness, audit history, and concurrency are therefore not guaranteed. This aligns with prior I47–I53 findings that the current repository has substantial simulation stores.

7. **Desktop entitlement cache has a critical verification fallback.** In `MotherCoreAuthBridge.evaluateCapabilityAccess`, if cache validation fails, the code falls back to `activeToken.entitlements` rather than denying. This can turn an invalid/expired/unverifiable cached token into an authorization input. The production behavior must be fail-closed: invalid token, missing pinned trust, expired token, stale revocation state, or cache integrity failure means deny and require online revalidation (subject only to a separately verified offline-grace policy).

8. **The current local cache encryption key is a deterministic source constant.** `DesktopEntitlementCacheEngine.LOCAL_CACHE_KEY_HEX` is derived from a hard-coded salt string, and the cache itself is a static in-memory Map. The encrypted snapshot is not the value used for retrieval; the plaintext token remains in the Map. This is not secure persistent device storage. Use OS-backed secure storage/device-bound key material and store only the encrypted serialized token.

9. **Entitlement tokens are not yet bound to enough runtime context in the inspected path.** The desktop mock token signature covers only token ID, owner ID, and expiry; the token contains license and entitlements but those fields are not covered by the shown signature payload. A production signed token must sign a canonical payload containing issuer, key ID/version, subject/organization, device binding where applicable, license ID, entitlement claims, audience, issued/not-before/expiry, policy version, and revocation epoch/version.

10. **Customer installation trusts caller-provided authorization fields.** `CustomerArtifactInstallationEngine.installArtifact` accepts `customerTenantId`, `customerEntitlement.isValid`, and `installedBy` as ordinary input. These values are not proof of authenticated organization membership or a current Mother Core entitlement. Installation must derive tenant/project/actor from server-verified identity and load current entitlement/revocation from authoritative repositories.

11. **Installation identity does not pin enough release/runtime state.** The current `CustomerInstallationRecord` stores package ID, artifact URN/version, tenant, timestamp, status, and actor, but not the certified content digest, manifest version, certification ID/key version, dependency lock, runtime compatibility decision, installed configuration version, rollout channel, or policy snapshot. The installation record should pin these values to make later audit and rollback deterministic.

12. **Revocation ledgers are in-memory and do not define update/active-run behavior.** The inspected scoped revocation and registry services use Maps. A durable revocation event must be append-only, versioned, signed by Mother Core, and propagated to Desktop/runtime with a freshness policy. Define separately: block new install, block new run, stop active run, and retain evidence. Never silently replace a running workflow's artifact version.

13. **Version uniqueness and immutability are not enforced by durable constraints.** The artifact registry uses a Map keyed by `artifactId@version` and can overwrite that key in memory. Production needs a unique key for artifact identity + semantic version and immutable content digest; republishing the same version with a different digest must be rejected. A corrected release gets a new version.

14. **Workflow compatibility and dependency pinning are not sufficiently represented by the current installation record.** Every published artifact must include a dependency lock (exact Agent/Skill/Tool/Workflow versions and digests), required runtime/connector contract versions, capability declarations, and migration compatibility. Existing runs must pin those dependencies at run creation.

## Required target lifecycle

1. **Draft:** mutable workspace revisions; server checks developer organization/project membership and BUILD entitlement.
2. **Validate:** static/schema/security checks, prohibited-secret scan, dependency resolution, compatibility checks, and reproducible package assembly.
3. **Certify:** Mother Core server-side certification signs the immutable manifest/content digest using a pinned key reference/version and trust bundle.
4. **Publish:** one server transaction persists artifact identity, immutable release, certification envelope reference, dependency lock, catalog listing, and audit/outbox event. Publishing requires current PUBLISH entitlement and publisher authorization.
5. **License/subscribe:** customer organization acquires product/license. License records product/plan/commercial terms; entitlement records concrete capabilities, limits, audience, scope, and validity.
6. **Install/admit:** authenticated customer admin selects an exact release. Server rechecks certification, revocation, customer entitlement, runtime compatibility, policy, and connector requirements; then writes installation + audit event atomically.
7. **Configure:** customer-specific settings, connector bindings, secret references, approvals, and mappings are created separately from the reusable artifact. No secrets enter artifact package.
8. **Execute:** runtime resolves the installed release and immutable dependency lock; authorization is rechecked immediately before execution; WorkflowRun stores exact versions/digests and approval/action envelope.
9. **Update:** a new immutable release is published. Customer rollout is a separate staged operation (canary/approval/rollback). Existing runs remain pinned.
10. **Revoke:** append a signed revocation event with scope and reason; deny future admissions/runs and apply explicit stop policy to active runs; record delivery acknowledgements and audit evidence.

## Proposed persistence ownership for B2

Use the single independent Zoon PostgreSQL topology approved in I53, with schema boundaries and server-only repositories. Suggested logical records (names are conceptual, not SQL yet):

- `developer.artifact`, `developer.artifact_release`, `developer.artifact_dependency_lock`, `developer.artifact_capability`
- `platform.publisher_authorization`, `platform.product`, `platform.product_release_listing`, `platform.license`, `platform.entitlement`, `platform.entitlement_grant`
- `platform.artifact_certification`, `platform.trust_key_version`, `platform.revocation_event`
- `business.installed_artifact`, `business.installation_configuration_version`, `business.rollout`, `business.rollout_target`
- `execution.workflow_run_artifact_pin`, `execution.run_dependency_pin`
- `audit.authorization_decision`, `audit.distribution_event`, `audit.installation_event`, `audit.revocation_delivery`

Use database uniqueness and immutable-release constraints, transactional outbox for external notifications, idempotency keys for publish/install/rollout commands, optimistic concurrency for mutable listing/configuration state, and append-only audit/revocation events. Keep the API as the only canonical write path. RLS remains defense in depth, not a substitute for server-side authorization.

## Acceptance tests required before claiming the lifecycle is production-ready

- A developer from organization A cannot publish an artifact under organization B, even if request body supplies B's IDs or a foreign key pair.
- A stale/suspended/revoked/expired license or entitlement cannot publish, install, or execute.
- Tampering with any signed token claim (entitlements, organization, license, device, audience, policy version, expiry) invalidates the signature.
- Invalid entitlement cache never falls back to unsigned/plain token claims.
- A certified V1 package can be published and installed only through the V1 contract; legacy package types remain denied.
- Same artifact + version + different digest is rejected; same exact publish command retried idempotently returns the original release.
- Customer A cannot install into or inspect Customer B's installation/configuration.
- Customer-specific secrets/configuration never appear in artifact package, catalog, or developer workspace export.
- Updating an artifact creates a new release; existing installations and WorkflowRuns remain pinned until an explicit rollout.
- Revocation blocks new install and new execution; active-run handling follows the declared stop policy and emits auditable evidence.
- Restarting/redeploying Mother Core preserves licenses, entitlements, catalog, installations, and revocations consistently across instances.
- Desktop offline grace is accepted only for a token verified against a pinned trust bundle, a valid policy, a fresh-enough revocation state, and the device binding; all other cases deny.

## Recommended implementation order

1. Do not add another publisher or licensing abstraction. Select the V1 certification envelope as the sole release trust contract.
2. Define one canonical `PublishArtifact` server command and one `InstallArtifact` server command using verified ExecutionContext.
3. Reconcile the V1 package/registry/install type mismatch; remove or quarantine legacy publishing surfaces rather than reopening them.
4. Fix entitlement fail-open fallback and token claim coverage before connecting Desktop to live licensing.
5. Implement persistent repositories and transaction boundaries only on the new independent Zoon database after B1/B2 approval.
6. Add immutable release/dependency pinning and explicit rollout/revocation semantics before enabling customer-facing updates.

## Evidence limitations and change boundary

This was a targeted source inspection of the files named above at the Track A branch. It is not a full repository AST/dataflow audit. Existing tests were inspected as source only; **no test, scanner, typecheck, lint, build, or CI workflow was executed** in this review. No live Mother Core endpoint, customer installation, signing key, entitlement, or production runtime was exercised.

This report is documentation only. It does not change runtime code, package dependencies, SQL, migrations, database projects, environment variables, saved connections, credentials, Supabase/Neon settings, or customer data. No merge or deployment was performed. B0 remains OPEN.
