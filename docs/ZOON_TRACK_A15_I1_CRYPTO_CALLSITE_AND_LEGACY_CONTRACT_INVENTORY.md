# ZOON TRACK A15-I1 — Cryptographic Call-Site & Legacy Contract Inventory

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only source inventory; no implementation authorized  
**Parent design:** `ZOON_TRACK_A15_PROVIDER_NEUTRAL_CRYPTO_AND_LOCAL_KEY_LIFECYCLE.md`

## 1. Purpose and limits

This inventory begins A15-I1 by following the known cryptographic engine into its direct consumers and related signing/trust contracts. It is a source-level inspection, not a complete repository-wide proof that every call site has been found. The GitHub file reads below were performed against the named Track A branch.

No tests, build, lint, CI, runtime, database or deployment operation was executed. No source code was changed.

## 2. Confirmed source files and call-site map

| File | Confirmed dependency or operation | Risk / migration requirement |
|---|---|---|
| `src/core/security/real-crypto-engine.ts` | Central static `RealCryptoEngine`; key generation, sign, verify, hash and AES-GCM methods | Static in-memory key map; browser fallback paths previously documented by A13; must be replaced by a server-only provider boundary |
| `src/core/mother-core/signed-entitlement-token-service.ts` | Imports `RealCryptoEngine`; entitlement token issue and local verification | Legacy token contract is hard-wired to Ed25519 and carries a public-key PEM field; move to key ID + algorithm + independently trusted key set |
| `src/core/mother-core/sovereign-authority-engine.ts` | Consumes signed entitlement token verification and evaluates runtime access | Must verify immutable artifact digest and trusted key lifecycle; no private key should enter runtime PDP/PEP |
| `src/core/mother-core/sovereign-distribution-service.ts` | Imports engine; signs revocation notices and verifies/publishes releases | Separate revocation-signing purpose; fail closed on invalid signatures; remove process-local authority from production path |
| `src/domains/mother-core/FieldPilotHarness.tsx` | Client component directly imports `RealCryptoEngine`, token service, authority engine and distribution/revocation services | Critical browser reachability: demo component directly reaches crypto and simulated authority; must be isolated as demo-only and never be a production signing route |
| `src/core/developer-platform/developer-artifact-publisher.ts` | Imports `RealCryptoEngine` and accepts `developerKeyPair` in `DeveloperPublishRequest` | Request object contains a private-key-bearing key pair; redesign so private keys never arrive from a client or domain request |
| `src/core/mother-core/sovereign-distribution-runtime-contract.ts` | Imports engine; artifact hashing/signing/verification, entitlement signing/verification, CRL signing/verification and trust hierarchy | Broad legacy contract directly depends on static engine and Ed25519-specific PEM/signature fields; split typed domain operations and provider-neutral key references |
| `src/tests/mother-core/sovereign-field-pipeline-certification.test.ts` | Imports engine and creates Mother Core/developer key pairs in test setup | Tests depend on legacy static API; migrate to isolated test provider/test keys and never allow test trust roots into production |

## 3. Additional verified details

### 3.1 Developer artifact publishing

In `developer-artifact-publisher.ts`:
- `DeveloperPublishRequest` includes `developerKeyPair: Ed25519KeyPair`.
- `publishArtifact()` accepts that pair as part of the request object and forwards it to `ArtifactRegistryContract.registerArtifact()`.
- The publisher stores the resulting record in `MotherCoreSovereignStore`.

**Required redesign:** the publisher must resolve a developer signing identity through an authenticated server-side key reference or an explicitly defined developer-owned signing workflow. A request payload must never carry a Mother Core private key. The trust model must distinguish a developer's own signing key from Mother Core's issuer key.

### 3.2 Artifact registry contract

In `sovereign-distribution-runtime-contract.ts`:
- `ArtifactRegistryRecord` stores `ed25519Signature` and `developerPublicKeyPem`.
- `RegisterArtifactRequest` includes a complete `developerKeyPair`.
- Artifact digest is calculated from `packageBuffer.toString('utf8')`, rather than an explicitly byte-preserving digest API.
- The signed statement is a colon-concatenated string containing artifact ID, developer ID, version and checksum.
- The record is marked `PUBLISHED` immediately after the local signing operation and inserted into a static Map.

**Required redesign:** hash exact bytes; use deterministic canonical manifest serialization; bind immutable artifact/version, digest algorithm/value, signer key ID, issuer and distribution policy; publication must be an authorized server-side transaction and fail closed.

### 3.3 Entitlement contract

The legacy `SignedClientEntitlementContract.issueEntitlementToken()` receives `motherCoreKeyPair` as an argument and signs a concatenated payload. The returned token includes `issuerPublicKeyPem`, and verification uses that key from the token.

**Required redesign:** server-only entitlement issuance; key ID and algorithm metadata; public-key resolution from an independent authenticated trust-anchor set; explicit issuer/audience/subject/resource binding; canonical serialization; no private key in function parameters exposed to browser or caller.

### 3.4 Revocation and trust-anchor contracts

The legacy revocation-list contract signs a payload and returns the issuer public key beside the signature. Its local cache is a static Map.

The legacy `TrustAnchorKeyLifecycleContract.initializeTrustHierarchy()` calls `RealCryptoEngine.generateEd25519KeyPair()` for root and Mother Core CA keys and returns both complete key-pair objects to its caller.

**Required redesign:** never return root/CA private keys to a generic caller; use a controlled server-side key ceremony; public trust-anchor updates must be independently authenticated, versioned and rollback-resistant; revocation must be durable and freshness-bounded.

### 3.5 Field Pilot reachability

`FieldPilotHarness.tsx` is a `'use client'` component and directly imports:
- `RealCryptoEngine`;
- `SignedEntitlementTokenService`;
- `SovereignAuthorityEngine`;
- `ScopedRevocationService` and `SovereignDistributionService`.

This confirms the demo UI has a direct import path to the legacy crypto and authority classes. It must remain visibly demo-only until the production server APIs and customer runtime trust chain exist. Merely hiding a button or renaming a label is insufficient; production call graphs must not expose private signing operations to client bundles.

## 4. Algorithm migration decision

A15 proposes ECDSA P-256 + SHA-256 as the first cross-provider baseline. The inspected legacy contracts are Ed25519-specific.

Therefore:
- do not silently change the algorithm behind an existing `ed25519_signature` field;
- add an explicitly versioned algorithm/profile field in the future signed envelope;
- retain Ed25519 verification only for historical/test artifacts where policy requires it;
- create new P-256 keys for the new profile and publish their public trust anchors through a controlled transition;
- convert provider-specific ECDSA signature encodings to one documented Zoon wire format inside adapters;
- verify compatibility with Node.js, target Desktop runtimes and every selected KMS/HSM before implementation.

## 5. Recommended remediation order

1. Quarantine `FieldPilotHarness` and all browser-reachable private-key operations from production paths.
2. Replace caller-supplied key-pair parameters with typed logical key references and server-side identity resolution.
3. Introduce provider-neutral crypto interfaces and strict environment selection.
4. Implement Local Development Provider using real Node.js cryptography and encrypted PKCS#8 private-key storage.
5. Replace legacy token/artifact/revocation/trust-anchor contracts one domain at a time.
6. Add canonical signed manifests and independently provisioned trust anchors.
7. Add negative tests for invalid signature, wrong purpose, wrong algorithm, wrong key, tampered bytes, missing key, provider failure and production-local-provider rejection.
8. Keep old Ed25519 verification isolated to explicit legacy compatibility paths; never accept legacy fake/fallback signatures.

## 6. Outstanding inventory work

This is a focused inventory based on A13's known crypto files and direct consumer paths. Before implementation, complete a branch-wide reference scan for:
- all imports of `real-crypto-engine`;
- all calls to `generateEd25519KeyPair`, `signEd25519`, `verifyEd25519`, `hashSha256`, `encryptAes256Gcm` and decrypt counterparts;
- any dynamic imports, re-exports, barrel exports or indirect wrappers;
- every path from a Next.js client component, API route, server action, worker and test into these methods;
- all serialized token/artifact/CRL formats and stored fixtures that depend on legacy Ed25519 fields.

Do not declare A15-I1 complete until this exhaustive scan is run against the exact branch checkout and recorded with reproducible commands/results.

## 7. Explicit non-goals

This report does not remove legacy imports, edit application code, create keys, change token formats, run tests, change database schema, alter environment values, provision KMS/HSM, merge branches or deploy.

**Conclusion:** the first implementation priority is not to build a new crypto class in isolation. It is to eliminate browser reachability and caller-supplied private-key flows, then replace the static legacy engine behind a provider-neutral server-only contract.
