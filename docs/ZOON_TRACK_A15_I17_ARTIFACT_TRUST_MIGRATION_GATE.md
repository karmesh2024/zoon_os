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
