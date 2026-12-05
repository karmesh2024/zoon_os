# ZOON Track A15-I18 — Signed Publication & Registry Authority Gate

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Inspected HEAD: `ecd911a850f8f85dea6f20ebd8e978c686666391`
Status: **BOUNDARY AUDIT COMPLETE / PERSISTENT PUBLICATION IMPLEMENTATION BLOCKED**

## 1. Purpose

Determine whether the new Artifact Certification V1 foundation can safely authorize publication into Mother Core registries and release channels. This pass deliberately distinguishes:
- cryptographic certification of artifact content;
- authorization of a publisher and target channel;
- durable publication and registry state;
- customer installation/runtime admission.

A valid signature proves only that a trusted issuer signed the exact statement. It does not prove that the requesting user is allowed to publish, that the publisher owns the artifact, or that a release transition is authorized.

## 2. Current implementation evidence

### 2.1 Certification foundation

The branch contains:
- `artifact-certification-v1-contract.ts`: fixed-order V1 statement serialization;
- `artifact-certification-v1-service.ts`: server-only signing and verification via injected CryptoProvider and trust resolver;
- `environment-pinned-artifact-trust-bundle.ts`: environment-bound trust pins supplied by deployment configuration;
- `artifact-distribution-package.ts`: V1 package construction and verification helpers;
- adversarial tests for certification and trust-bundle behavior.

The V1 certification service is a cryptographic primitive. It does not create a publisher authorization decision or a durable publication record.

### 2.2 Registry remains process-local and legacy-shaped

`MotherCoreArtifactRegistryService` currently:
- stores packages and revocations in process-local Maps;
- accepts the legacy `ZoonDistributionPackage` type;
- calls the legacy `verifyDistributionPackage`, which is deny-only;
- writes a secondary record through `MotherCoreSovereignStore`, but does not establish that the in-memory registry and secondary store form one atomic durable transaction;
- exposes read/list/revoke operations without an immutable verified principal in their method contracts.

The V1 package helper is not yet a persistent registry. It returns a package object only.

### 2.3 Publisher identity is not authoritative

`createCertifiedDistributionPackageV1` accepts `publisherId` and `channel` as ordinary caller-provided strings/untrusted values. A valid artifact certification envelope does not bind an authenticated publisher membership, organization, project, publisher entitlement, or channel permission.

Therefore the current helper must not be promoted directly into an API publication path.

### 2.4 Other release and artifact paths are contained but not migrated

- `SovereignDistributionService.publishRelease` denies legacy release records with `ARTIFACT_CERTIFICATION_V1_REQUIRED`.
- `SovereignDistributionVerticalSliceEngine.executeVerticalSlice` throws `V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED`.
- `ArtifactTrustEngine` legacy certification/signing entrypoints are deny-only.
- `artifactService.publishArtifact` still has a legacy persistence contract that must not be re-enabled as a certification path without an authority gate.
- `releaseService.createRelease` has a legacy contract that inserts a release directly as `ACTIVE`; it must remain unavailable for production publication until changed to create only a non-published draft or require a verified publication authorization.
- `RealCryptoEngine` remains in other legacy modules, including revocation and offline entitlement contracts. This is not evidence that those modules are safe; they remain separate containment/remediation work.

## 3. Critical distinction: no immutable execution authority factory exists yet

The inspected branch tree does not contain a canonical immutable ExecutionContext factory implementation. The prior A15-I12 document is a design, not a runtime authority primitive.

Until the following chain is implemented and independently tested, no user-controlled publisher ID, organization ID, project ID, tenant ID, role, permission, or boolean may authorize publication:

1. Verify Zoon Auth access token using the isolated Zoon Auth configuration.
2. Resolve canonical organization membership from Zoon-owned tables.
3. Resolve project membership and ownership using canonical Zoon records.
4. Resolve publisher identity and the exact artifact ownership relation.
5. Evaluate publisher entitlement and target-channel permission.
6. Create a short-lived immutable server-side ExecutionContext with membership/version/policy provenance.
7. Revalidate the context and membership at the publication transaction boundary.

The context must be server-created and opaque to callers. A plain object supplied by an API request is not authority.

## 4. Required target design

### 4.1 Publication authorization decision

Introduce a server-only `ArtifactPublicationAuthorizationService` that accepts:
- a verified immutable ExecutionContext (not userId/tenantId/role strings);
- a V1 certified package;
- an explicitly requested channel;
- a server-resolved artifact ownership record.

It must verify:
- context issuer/provenance and expiry;
- active canonical membership and current membership version;
- artifact ownership by the authenticated publisher organization;
- project/domain scope;
- entitlement and capability for publication;
- channel-specific policy;
- artifact certification against the independently pinned trust bundle;
- digest equality between package, manifest, and certification;
- revocation and policy state.

It returns a typed, short-lived authorization decision with decision ID, subject, artifact/version/digest, channel, policy version, membership version, and expiry. It does not itself persist publication.

### 4.2 Signed publication receipt

After authorization, the server creates a canonical V1 publication statement binding:
- publication ID;
- artifact ID and semantic version;
- exact package SHA-256;
- certification ID and certification key reference/version;
- publisher organization and project IDs;
- distribution channel and registry audience;
- authorization decision ID and policy version;
- issued-at and optional expiry;
- publication format/version.

A dedicated Mother Core publication key/purpose must sign this statement. Do not reuse the artifact certification key for publication authorization unless a reviewed key-separation policy explicitly permits it. The publication receipt must be independently verifiable from a pinned publication trust anchor.

### 4.3 Durable registry transaction

The future Zoon database should persist, transactionally:
- immutable artifact version record;
- package object reference and content digest;
- certification envelope;
- publication receipt;
- publisher organization/project ownership;
- channel and registry audience;
- authorization decision/audit reference;
- monotonic publication sequence or immutable event ID;
- revocation/supersession state.

Unique constraints should prevent duplicate publication IDs and conflicting artifact/version/channel records. Revocation must append an immutable event or transition through a controlled state machine; it must not mutate a signed package body in place.

Storage object upload and database commit require an explicit two-phase/orphan-cleanup strategy. Do not claim atomicity across object storage and PostgreSQL without a protocol.

### 4.4 Registry API boundary

No direct database access from browser or desktop clients. The server API must:
- accept package bytes or an approved upload reference, not caller-supplied trusted metadata;
- derive principal and publisher scope from ExecutionContext;
- compute package and content digests server-side;
- verify certification and publication receipt;
- enforce idempotency and optimistic concurrency;
- persist only after all checks;
- return a read-only publication receipt and registry locator;
- emit durable audit evidence.

### 4.5 Runtime admission remains separate

A published artifact is not automatically installable or executable. Customer installation must separately verify:
- package and publication receipt;
- revocation state;
- customer tenant entitlement;
- runtime compatibility;
- requested capability authorization;
- customer-side installation policy.

## 5. Required adversarial tests

- Caller changes publisher ID, organization, project, channel, or registry audience.
- Valid certification with unauthorized publisher membership.
- Membership revoked or version changed between authorization and commit.
- Artifact ownership mismatch and cross-project publication.
- Channel not granted by entitlement/policy.
- Package digest or certification envelope changed after authorization.
- Publication receipt changed, replayed, expired, or issued for another registry audience.
- Duplicate/idempotency collision and concurrent publication.
- Database commit failure after object upload and orphan cleanup.
- Revocation racing publication.
- Legacy release creation cannot set `ACTIVE` or bypass the publication service.
- Browser/desktop caller cannot submit a trusted ExecutionContext or signing key.

## 6. Safe implementation order

1. Implement canonical identity/membership tables and RLS on the future independent Zoon database (after B1 approval only).
2. Implement and test the immutable ExecutionContext factory against those canonical tables.
3. Implement publisher ownership and entitlement policy.
4. Implement publication statement/receipt contract and a distinct pinned publication key purpose.
5. Implement server-side publication authorization and registry repository interfaces.
6. Implement a PostgreSQL transaction adapter and object-storage saga only after the independent Zoon infrastructure exists.
7. Wire API and UI after integration tests cover two organizations/projects and adversarial cases.
8. Keep old Map registries and direct ACTIVE release creation disabled until retirement.

## 7. Safety and execution status

- This pass was read-only source/tree inspection and design documentation.
- No application source changed.
- No tests, typecheck, lint, or build were run.
- No SQL or migrations were applied.
- No Supabase/Neon, environment variables, credentials, or production systems were changed.
- No branch merge or deployment occurred.
- B0 remains OPEN. B1 has not been approved.

## 8. Next implementation slice

A15-I19 should implement the canonical immutable ExecutionContext factory contract and test harness without depending on the live database, while preserving the requirement that production authority can only be instantiated from canonical Zoon membership repositories. Do not implement a fake/default membership store or allow a caller-supplied context.
