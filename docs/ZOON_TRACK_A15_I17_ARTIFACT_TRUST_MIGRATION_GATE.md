# ZOON Track A15-I17 — Artifact Trust Migration Gate

Date: 2026-12-05  
Branch: `security/track-a-zoon-independent-identity-2026-12-04`  
Inspected HEAD: `7c639fd9b926f8c24d46e945274a9c572ff0796b`  
Status: **AUDIT COMPLETE / IMPLEMENTATION NOT STARTED**

## 1. Scope inspected

The following files were read from the Track A branch:

- `src/core/mother-core/artifact-trust-engine.ts`
- `src/core/mother-core/artifact-trust-contracts.ts`
- `src/core/security/real-crypto-engine.ts`
- `src/core/security/crypto-provider-contract.ts`
- `src/core/security/local-development-crypto-provider.ts`
- `src/core/security/local-development-crypto-provider.test.ts`
- `src/services/mother-core/mc-artifact-service.ts`
- `src/services/mother-core/mc-release-service.ts`
- `src/core/mother-core/sovereign-distribution-service.ts`
- `src/core/mother-core/sovereign-authority-engine.ts`
- `src/core/developer-platform/artifact-lifecycle-governance.ts`
- `src/tests/mother-core/m3-trust-engine.test.ts`

The branch ref was independently resolved immediately before inspection and matched the HEAD above. The inspected tree contains 933 files.

## 2. Confirmed critical findings

### 2.1 Legacy cryptographic engine remains unsafe

`RealCryptoEngine` still contains:
- fabricated PEM-shaped Ed25519 keys after key-generation failure or when unavailable;
- deterministic placeholder signatures when native signing fails;
- verification fallback that accepts signatures based on length (64 or 128 characters);
- non-SHA-256 fallback hashing;
- Base64-only AES fallback with fixed IV/tag values;
- implicit generation of an active key when no key exists;
- a process-local Map as key registry and trust lookup.

This engine must not be used for new certification or release authorization. Replacing only one callsite does not retire the unsafe behavior from other consumers.

### 2.2 ArtifactTrustEngine signs and verifies different statements

The current `ZoonMotherCoreSigningService.signArtifactDigest` signs:

`contentDigest:certificationId`

but `verifyArtifactSignature` verifies only:

`contentDigest`

The service also silently falls back to the active key when a requested key ID is unknown. The `certifyArtifact` path separately signs only the digest, so certification metadata and the top-level signature do not have one consistent signed statement.

### 2.3 Certification does not bind the complete identity

The existing signature statement does not cryptographically bind all of:
- manifest format/version;
- artifact ID;
- artifact semantic version;
- exact content digest;
- certification ID;
- certification purpose;
- issuer/key reference and key version.

The current manifest schema permits a signature string described as Hex or Base64, while the new provider emits strict Base64. An explicit versioned compatibility adapter is required; existing values must not be guessed or reinterpreted.

### 2.4 There are multiple independent issuance/publication paths

- `src/services/mother-core/mc-artifact-service.ts` writes a timestamp/UUID-shaped `mc_sovereign_sig` value and marks the row `ACTIVE`; this value is not a cryptographic signature.
- `src/core/mother-core/sovereign-distribution-service.ts` calculates `isValidSignature` in `publishRelease` but does not branch on it before storing the release.
- `src/services/mother-core/mc-release-service.ts` inserts releases with `governance_state: 'ACTIVE'` without a verified artifact certification prerequisite.
- `src/core/developer-platform/artifact-lifecycle-governance.ts` uses `RealCryptoEngine` for developer signatures and creates a Mother Core certificate using an implicit active key. Its verification path treats the existence of a Mother Core certificate as sufficient rather than cryptographically verifying the certificate.

These are separate bypasses. A successful migration of ArtifactTrustEngine alone would not close the publication boundary.

### 2.5 New provider is a usable primitive, not yet a trust authority

The new `CryptoProvider`:
- uses real Ed25519 and SHA-256;
- uses encrypted local key material for development/test;
- accepts explicit key references and signing purposes;
- does not implicitly create missing keys;
- is intentionally forbidden in production.

However, its descriptor/public key returned at key creation is not, by itself, an independent trust anchor. Certification verification still needs a separately pinned trust bundle/registry that is not supplied by the artifact, certificate, token, or caller. Provider key metadata must be checked against that trust source, including key ID, provider, algorithm, purpose, key version, status, and fingerprint.

## 3. Required target contract

Introduce a versioned certification statement (v1) serialized to canonical UTF-8 bytes. The exact same byte sequence must be used by both signing and verification.

Required fields:
- `statementType = "ZOON_ARTIFACT_CERTIFICATION"`
- `statementVersion = 1`
- `manifestVersion`
- `artifactId`
- `artifactVersion`
- `contentSha256`
- `certificationId`
- `issuer = "ZOON_CERTIFICATION_AUTHORITY"`
- `keyRefId`
- `keyVersion`
- `purpose = "artifact-signing"`

The signing envelope must explicitly identify `ED25519_BASE64`, key reference, key version, and signed time. The trust bundle—not the envelope—determines whether the public key is trusted and authorized for artifact certification.

### Signer requirements

- Server-only certification service.
- Dependency-injected `CryptoProvider`.
- Explicit key reference; no active-key fallback.
- Key descriptor must be ACTIVE, correct environment, correct purpose, correct algorithm, and match the independently pinned trust bundle.
- No caller-supplied private key or caller-selected trust anchor.
- No browser/desktop issuer private keys.
- Fail closed if the provider, key, trust bundle, or canonical statement is unavailable.

### Verifier requirements

- Recompute the canonical content digest from exact canonical bytes.
- Reconstruct the exact versioned certification statement from manifest + certification metadata.
- Resolve key only from an independent pinned trust bundle.
- Verify issuer, purpose, key ID/version, status, algorithm, digest, artifact ID, version, certification ID, signature encoding, and cryptographic signature.
- Reject unknown keys, revoked/deprecated keys according to explicit policy, malformed Base64, wrong key purpose, tampering, and unsupported statement versions.
- Never accept a public key embedded in the artifact/certificate as its own trust anchor.

### Publication requirements

All publication paths must call the same server-side certification verifier before any state transition or persistence to an ACTIVE/PUBLISHED state:
- `artifactService.publishArtifact`
- `SovereignDistributionService.publishRelease`
- `releaseService.createRelease` / release activation
- artifact lifecycle transition to PUBLISHED.

A verification failure must prevent persistence/state transition. A mock ID, placeholder signature, boolean supplied by a caller, or certificate-presence check is not evidence of certification.

## 4. Migration strategy

1. Build a typed versioned statement contract and canonical byte serializer.
2. Build an independent pinned trust-bundle interface and strict resolver.
3. Build server-only ArtifactCertificationService using `CryptoProvider`.
4. Build verifier and adversarial tests before switching publication paths.
5. Adapt existing manifest contract through a new explicit signature version; do not silently change legacy Hex/Base64 interpretation.
6. Migrate all publication paths to the single verifier and fail closed.
7. Keep legacy verification isolated behind an explicitly named compatibility adapter that accepts only already-pinned legacy keys; no new legacy signatures.
8. Remove `RealCryptoEngine` from migrated artifact-certification paths. Retire remaining uses separately only after repository-wide callsite inventory.

## 5. Required tests

- Valid statement signs and verifies across provider instances.
- Changing artifact ID, artifact version, manifest version, digest, certification ID, issuer, purpose, key ID, or key version invalidates verification.
- Wrong key, unknown key, revoked key, deprecated key, wrong purpose, wrong environment, and fingerprint mismatch are rejected.
- Malformed, non-canonical, truncated, or non-Base64 signatures are rejected.
- Missing trust bundle/provider/key fails closed.
- Key reference lookup never silently selects another key or creates a replacement.
- Publication is not persisted when signature verification fails.
- Legacy signature formats are accepted only through explicit pinned-key compatibility rules.
- Existing callsites and UI contracts remain type-safe after migration.

## 6. Safety boundaries and execution status

- This pass was read-only source inspection plus this design/audit document.
- No application source code changed.
- No tests, typecheck, lint, or build were run.
- No SQL/migrations were applied.
- No Supabase, Neon, environment variables, local secrets, credentials, or production systems were changed.
- No branch merge or deployment occurred.
- B0 remains OPEN.

## 7. Next implementation slice

Implement the canonical statement contract, independent trust-bundle interface, and server-only certification service first. Do not migrate the three publication paths until the new service has adversarial tests proving exact statement binding and trust-anchor enforcement.


---

# 8. Implementation update — 2026-12-05

The initial trust contract and containment implementation has now been committed on the same Track A branch.

## 8.1 New implementation files

- `src/core/mother-core/artifact-certification-v1-contract.ts`
  - Strict V1 statement structure and deterministic fixed-order UTF-8 JSON serialization.
  - Rejects unsupported statement version, wrong issuer/purpose, invalid digest/key version, and unexpected extra fields.
- `src/core/mother-core/artifact-certification-v1-service.ts`
  - Server-only service using injected `CryptoProvider` and `ArtifactTrustAnchorResolver`.
  - Signing requires an explicitly selected key reference and exact descriptor-to-pin match.
  - Recomputes public-key fingerprint from SPKI DER bytes before signing and verification.
  - Verification checks exact manifest/artifact/version/digest/certification identity, issuer, purpose, key reference/version, active key status, environment, fingerprint, and Ed25519 signature.
  - Resolver or crypto verification exceptions return DENY/false; signing errors throw.
- `src/core/mother-core/environment-pinned-artifact-trust-bundle.ts`
  - Reads only `ZOON_ARTIFACT_TRUST_BUNDLE_JSON`.
  - Requires explicit format/version/issuer/environment and non-empty anchors.
  - Rejects duplicate key/version entries, unsupported algorithm/purpose, malformed fingerprint, and environment mismatch.
  - No key generation, implicit active-key fallback, dynamic remote trust lookup, or automatic trust replacement.
- Tests:
  - `artifact-certification-v1-service.test.ts`: 6 cases.
  - `environment-pinned-artifact-trust-bundle.test.ts`: 4 cases.

## 8.2 ArtifactTrustEngine containment

Updated `src/core/mother-core/artifact-trust-engine.ts`:
- Removed `RealCryptoEngine` dependency from this engine.
- Canonical content digest now uses Node's real SHA-256 implementation directly.
- Added `certifyArtifactV1`, which returns the updated manifest and a separate V1 certification envelope.
- Added asynchronous `evaluateArtifactTrustV1`, which checks the V1 envelope through the certification service and fails closed on any verification error.
- Disabled the old digest-only `certifyArtifact` and `ZoonMotherCoreSigningService.signArtifactDigest` entrypoints.
- Legacy `verifyArtifactSignature` returns false; synchronous legacy `evaluateArtifactTrust` is deny-only and cannot issue ALLOW.

Updated `src/tests/mother-core/m3-trust-engine.test.ts` to assert this legacy fail-closed boundary. The prior tests that expected implicit legacy signing/verification were replaced.

## 8.3 Trust bundle configuration contract

Deployment must explicitly provide `ZOON_ARTIFACT_TRUST_BUNDLE_JSON`. Expected top-level shape:

```json
{
  "format": "ZOON_ARTIFACT_TRUST_BUNDLE_V1",
  "bundleVersion": 1,
  "issuer": "ZOON_CERTIFICATION_AUTHORITY",
  "environment": "development",
  "anchors": [
    {
      "issuer": "ZOON_CERTIFICATION_AUTHORITY",
      "keyRefId": "<exact-key-reference>",
      "keyVersion": 1,
      "algorithm": "ED25519_BASE64",
      "purpose": "artifact-signing",
      "status": "ACTIVE",
      "environment": "development",
      "publicKeyPem": "<pinned-public-key-only>",
      "publicKeyFingerprint": "<64-character-lowercase-sha256-of-SPKI-DER>"
    }
  ]
}
```

This is an explicit deployment-pinned public trust configuration, not yet a signed/remote trust-bundle distribution protocol. Production rollout still requires controlled configuration ownership, review, audit, rollback, and key-rotation procedures. Never put private key material in this bundle.

## 8.4 Important remaining integration blockers

This pass does **not** yet wire the V1 service into:
- `artifactService.publishArtifact`;
- `SovereignDistributionService.publishRelease`;
- `releaseService.createRelease` or release activation;
- developer artifact lifecycle/publisher flows;
- desktop install/runtime verification.

These paths must remain blocked or explicitly fail closed until they accept and verify the V1 envelope. The source audit previously found fake sovereign signature IDs and a release publication path that ignores a false signature-validation result. Those bypasses are not yet repaired in this implementation slice.

The current V1 envelope is returned separately from the legacy manifest schema. A persistence/API contract migration is still required before any caller can safely store or distribute it.

## 8.5 Execution and safety status

- Commits added after the initial audit: V1 statement contract, certification service, pinned trust-bundle resolver, adversarial tests, and legacy engine containment.
- Latest verified branch HEAD at this update: `6818f2b487c45c955958eb90447603ed25ba7368`.
- Branch comparison: 197 commits ahead, 0 behind the protected Phase 1 branch.
- No GitHub workflow runs were returned for the latest commit.
- Tests are authored but **not executed**; no local checkout/test runner was available in this pass.
- No TypeScript typecheck, lint, or build was run.
- No trust bundle or signing key was generated or configured.
- No SQL/migrations, Supabase/Neon, environment files, credentials, production systems, merge, or deployment were changed.
- B0 remains OPEN.


## 8.6 Additional publication-path containment

The follow-up callsite scan found additional legacy distribution paths. They have now been explicitly contained:

- `SovereignDistributionService.publishRelease` no longer invokes the legacy `RealCryptoEngine` verifier or stores the release. It returns `ARTIFACT_CERTIFICATION_V1_REQUIRED` after existing developer/product revocation checks.
- `ArtifactDistributionPackageEngine.createDistributionPackage` throws `LEGACY_DISTRIBUTION_PACKAGING_DISABLED_USE_CERTIFICATION_V1`.
- `ArtifactDistributionPackageEngine.verifyDistributionPackage` always returns false for the legacy package contract.
- `SovereignDistributionVerticalSliceEngine.executeVerticalSlice` throws `V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED`; the previous path is not allowed to certify, package, register, or install.
- Existing M3 distribution tests were replaced with regression tests asserting these fail-closed boundaries.
- The E2E release test now expects the legacy release to be blocked and verifies that no stable release is stored.

The V1 package persistence contract and V1 asynchronous registry/admission integration are still pending. This is intentional: no repository SQL definition for `mc_signed_artifacts` or `mc_product_releases` was found in the inspected SQL files, so no schema change or invented column mapping was made. The V1 envelope currently remains a separate value returned by the certification API; durable storage and API/UI migration must be designed against authoritative schema evidence.

Latest source updates include:
- `src/core/mother-core/sovereign-distribution-service.ts`
- `src/core/mother-core/artifact-distribution-package.ts`
- `src/core/mother-core/sovereign-distribution-vertical-slice.ts`
- `src/tests/mother-core/sovereign-distribution-revocation.test.ts`
- `src/tests/mother-core/constitutional-e2e-certification.test.ts`
- `src/tests/mother-core/m3-distribution-registry.test.ts`
- `src/tests/mother-core/m3-3-distribution-vertical-slice.test.ts`

These are containment changes, not a completed V1 distribution integration. Existing distribution functionality is intentionally unavailable until the V1 envelope is persisted and verified end-to-end.


## 8.7 Final checkpoint for this continuation

- Certification now self-verifies the newly generated signature against the pinned public key before returning an envelope. This catches a local key-record inconsistency where the stored private key does not correspond to the pinned public key.
- Latest verified HEAD: `f20209601a1097a45c75b7bc36f334dc9ae6993e`.
- Compare against protected Phase 1 branch: 210 ahead, 0 behind.
- No workflow runs were returned for the latest commit.
- No tests/typecheck/lint/build were executed.
- The V1 service and trust bundle are implementation foundations only. No key, trust bundle, production configuration, durable certification table, or V1 package persistence has been provisioned.


## 8.6 Additional legacy publication bypass containment — 2026-12-05

A second callsite pass found additional synchronous/local registration paths that could create product state using a non-empty signature string rather than V1 pinned trust. They are now contained:

- `DeveloperPlatformService.publishPackageToMotherCore` throws `MOTHER_CORE_V1_ARTIFACT_CERTIFICATION_REQUIRED`; it no longer creates an ACTIVE sovereign product or calls the legacy master lifecycle signer.
- `SovereignProductLifecycleContract.registerProduct` rejects all legacy direct registrations. A signature-shaped string is not treated as proof of trust.
- `ZoonMasterLifecycleEngine.signAndRegisterPackage` throws `MOTHER_CORE_V1_ARTIFACT_CERTIFICATION_REQUIRED`; its old caller-supplied developer key path cannot register artifacts.
- `SovereignDistributionService.publishRelease` rejects legacy digest-only release records with `ARTIFACT_CERTIFICATION_V1_REQUIRED`.
- `ArtifactDistributionPackageEngine.createDistributionPackage` throws `LEGACY_DISTRIBUTION_PACKAGING_DISABLED_USE_CERTIFICATION_V1`; legacy package verification always returns false.
- The old M3.3 vertical slice throws `V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED` until its inputs and persistence are migrated to V1 envelopes.

Regression coverage updated/added:
- `src/tests/mother-core/sovereign-distribution-revocation.test.ts`: forged direct product registration and legacy release publication are denied.
- `src/tests/mother-core/m3-distribution-registry.test.ts`: legacy package creation, registry publication, and customer installation are denied.
- `src/tests/mother-core/m3-3-distribution-vertical-slice.test.ts`: legacy vertical slice cannot mutate registry or installation state.
- `src/tests/mother-core/constitutional-e2e-certification.test.ts`: legacy release publication expectation updated to denial.
- `src/core/mother-core/__tests__/phase-k-product-lifecycle.test.ts`: K3-K5 now assert that local/browser-exported packages cannot become sovereign products or runtime products without V1 certification.

The synchronous legacy `ArtifactTrustEngine.evaluateArtifactTrust` explicitly sets `signature_valid=false` and returns DENY; only `evaluateArtifactTrustV1` can evaluate the new envelope asynchronously.

## 8.7 Remaining caution

The developer export flow still produces a local package record and legacy-shaped signature metadata for preview/backward compatibility. That metadata is **not** trusted and cannot pass any of the contained Mother Core publication, package verification, or runtime admission paths. A separate developer export schema cleanup is still required to stop representing this local placeholder as a signed artifact.

V1 certification is not yet wired to the package persistence schema or the product/release registry. This is intentional: no caller should receive a successful publish result until the envelope is persisted and verified at each admission boundary.

## 8.8 Updated execution status

- Latest source commit before this report update: `b1a0e496a283fd6094a4c8f55b12ae1d339b0e68`.
- Branch comparison before this report update: 217 ahead, 0 behind the protected Phase 1 branch.
- No tests, typecheck, lint, or build have been executed. Tests are authored/updated only.
- No GitHub workflow run was available for the latest source commits.
- No SQL, migrations, Supabase/Neon, secrets, environment files, production, merge, or deployment changes.
- B0 remains OPEN.


## 8.9 Legacy cryptography fallback retirement — 2026-12-05

A wider crypto consumer audit found that the legacy `RealCryptoEngine` still fabricated Ed25519-shaped keys/signatures, accepted signatures based on string length, used a non-SHA-256 fallback digest, and substituted Base64 encoding for AES-GCM in unsupported environments. These fallbacks are now removed.

Updated `src/core/security/real-crypto-engine.ts`:
- Ed25519 key generation uses Node's actual `generateKeyPairSync('ed25519')`; failures propagate.
- Duplicate key IDs are rejected rather than silently replacing an existing key.
- `getActiveKeyPair()` no longer silently creates an implicit root key.
- Signing requires an explicitly existing active key and checks that the supplied private key matches that active key's public key.
- Verification requires a real 128-hex-character Ed25519 signature and a supplied public key or known active key ID; unknown/revoked keys fail closed.
- SHA-256 uses Node's actual SHA-256 implementation only.
- AES-256-GCM requires a 32-byte key, uses a random 12-byte nonce, and authenticates ciphertext; decrypt has no Base64 fallback.

Updated `src/core/security/browser-crypto-adapter.ts`:
- Removed the deterministic browser placeholder signature.
- Browser signing now throws `SERVER_SIDE_ARTIFACT_SIGNING_REQUIRED`.
- Server-side legacy signing requires a configured real active key; no fake catch/fallback.

Updated Developer Platform:
- `DeveloperPlatformService.exportAgentPackage` now fails with `SERVER_SIDE_ARTIFACT_CERTIFICATION_REQUIRED` until the server-side V1 certification pipeline is integrated. This prevents local/browser export from manufacturing a signed artifact.
- `ArtifactLifecycleGovernanceEngine` blocks legacy transitions to SIGNED/PUBLISHED with `V1_CERTIFICATION_REQUIRED`; validation and revocation remain available.

Tests added/updated:
- `src/core/security/real-crypto-engine.test.ts`: 5 cases covering no implicit key, real Ed25519, tampering/malformed signature, unknown/revoked/mismatched keys, SHA-256, and AES-GCM key/authentication behavior.
- `src/tests/security/c47i-artifact-lifecycle.test.ts`: rewritten to assert the V1 signing/publication gate and preserve terminal revocation tests.
- `src/core/mother-core/__tests__/phase-k-product-lifecycle.test.ts`: export and publication expectations now fail closed.

Important compatibility consequence:
- Existing code that depended on implicit process-local signing keys, caller-provided unrelated private keys, or self-declared token public keys may now fail verification. This is intentional containment, not evidence that those old paths have been migrated.
- `RealCryptoEngine` remains a legacy compatibility utility with process-local key storage; it is not the approved durable key-management provider. New certification work must use the provider-neutral `CryptoProvider` and independently pinned trust anchors.
- The Desktop entitlement cache still derives a local AES key from a source literal; this remains a separate desktop key-custody issue.
- The legacy secret vault still keeps its encryption key adjacent to ciphertext in process-local state; this remains a separate vault persistence issue.

## 8.10 Updated verification status

- Latest verified source commit before this report update: `80a11ac9e11820c53c11c3411ac1aa83fda6e0a8`.
- Branch comparison before this report update: 227 ahead, 0 behind protected Phase 1.
- GitHub workflow runs for that commit: none returned.
- Tests have been authored/updated but **not executed**; no local test runner, typecheck, lint, or build was run.
- No SQL/migrations, Supabase/Neon, credentials, environment files, production, merge, or deployment changes.
- B0 remains OPEN.


## 8.9 Legacy cryptographic engine containment — 2026-12-05

The legacy `RealCryptoEngine` was rewritten to remove mock/fallback cryptography:

- Ed25519 signing uses Node.js `crypto.sign` with an Ed25519 private key; malformed signatures are rejected and verification uses `crypto.verify`.
- SHA-256 uses Node.js `createHash('sha256')` over UTF-8 input.
- AES encryption/decryption uses authenticated AES-256-GCM with a 32-byte key, random 12-byte nonce, and 16-byte authentication tag. Invalid keys/payloads throw; no Base64-as-encryption fallback remains.
- Key generation no longer activates or replaces the active signing key implicitly. Explicit `activateKey(keyId)` is required; duplicate IDs are rejected. Signing rejects caller-supplied private keys that do not match the explicitly active key. Revoked keys cannot sign or verify; rotated non-revoked keys remain verifiable.
- The legacy engine remains process-local and is not a durable production key store. New code must use the provider-neutral `CryptoProvider` and pinned trust bundle.

Added `src/core/security/real-crypto-engine.test.ts` covering no implicit key activation, Ed25519 signing/verification, tampering, mismatched keys, duplicate/revoked keys, and AES-GCM authentication. Tests are authored but not executed.

## 8.10 Secret Vault and entitlement trust containment — 2026-12-05

- `SecretVaultEngine` is disabled. Its old process-local record stored `key_hex` beside ciphertext, so it was not an acceptable key-isolation boundary. Store/decrypt calls now throw `LEGACY_SECRET_VAULT_DISABLED_USE_SECRET_PROVIDER`; it must be migrated to the provider-neutral secret provider and durable secret references before re-enabling.
- `SignedEntitlementTokenService` no longer signs using implicit process-local keys or trusts a public key embedded in the token. Issuance throws `PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED`; local verification returns `TRUST_ANCHOR_REQUIRED` for otherwise valid, non-revoked tokens until a pinned independent trust bundle is available. Revoked tokens remain denied.
- Added `src/core/mother-core/signed-entitlement-token-service.test.ts` for the pinned trust requirement.
- These are intentional fail-closed behavior changes. Legacy desktop mock auth bridge, developer artifact signing, entitlement snapshot issuance, and other consumers may now throw because they rely on implicit keys or caller-supplied private keys. They must be migrated or explicitly marked as non-authoritative test fixtures; do not restore implicit key activation to preserve demo behavior.

## 8.11 Updated execution status

- Source head before this report append: `7a643837b176296a0e7ffb9cebea26f3927b1d6b`.
- Branch comparison before this report append: 235 ahead, 0 behind the protected Phase 1 branch.
- Tests added/updated only; no Jest, typecheck, lint, or build execution has been performed.
- No verified workflow run is available for this source head.
- No SQL, migrations, database, Supabase/Neon, environment file, credential, Production, merge, or deployment changes.
- B0 remains OPEN. V1 artifact certification is not yet wired to durable artifact/package/product/release persistence or all runtime admission paths.


## 8.12 V1 certified distribution package bridge — 2026-12-05

Added a new, separate V1 package contract and two asynchronous operations in `ArtifactDistributionPackageEngine`:

- `createCertifiedDistributionPackageV1` recomputes the canonical manifest content digest, verifies the exact artifact certification envelope through the injected `ArtifactCertificationServiceV1`, and only then builds a V1 package with a SHA-256 package-body digest.
- `verifyCertifiedDistributionPackageV1` rechecks package-body digest, canonical content digest, and the pinned V1 certification envelope. It fails closed on malformed input or verification errors.
- The legacy synchronous package creation remains disabled and legacy package verification remains false.
- Added `src/core/mother-core/artifact-distribution-package-v1.test.ts` for successful V1 package construction/verification, tampering, and certification denial.

Important boundary: this is a **package validation bridge only**. It does not publish to the registry, persist package metadata, or authorize customer installation. The `publisher_id` and `distribution_channel` fields in this package are descriptive inputs and are not independently signed by the current artifact certification statement; a future registry API must derive publisher identity from immutable server-side ExecutionContext and bind publication/channel metadata through a separate signed publication record before treating them as authority.

## 8.13 Updated execution status

- Source head before this report append: `37be93fd95efcf2ceae3d63ae0b13b2d1947eb5e`.
- Branch comparison before this report append: 239 ahead, 0 behind the protected Phase 1 branch.
- No tests, typecheck, lint, or build have been executed. All tests described above are authored only.
- No workflow run is available for the current branch head.
- No SQL, migrations, database, Supabase/Neon, environment file, credential, Production, merge, or deployment changes.
- B0 remains OPEN. Durable registry persistence, signed publication metadata, entitlement trust migration, and runtime admission integration remain incomplete.
