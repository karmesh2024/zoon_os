# ZOON TRACK A15-I14 — Cryptographic Fail-Closed, Artifact Trust & Revocation Audit

**Date:** 2026-12-05  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline reviewed:** `558dc9f667de56c4970eb83e870aa8ce3c6be489`  
**Scope:** Node/browser crypto adapters, key lifecycle, artifact certification and verification, signed entitlements, runtime enforcement, revocation/CRL, secret vault, credential broker, and current security tests.  
**Change class:** Audit/documentation only. No runtime code, schema, SQL, secrets, database, or production changes.

## 1. Executive decision

**A15-I14 is BLOCKED — current cryptographic trust code cannot be treated as production-grade or used to certify artifacts, entitlements, connector grants, or runtime execution.**

The source contains real Node crypto paths, but also explicit fallbacks that manufacture PEM-shaped keys, placeholder signatures, non-SHA-256 digests, and unauthenticated Base64 encryption. Some verification paths accept a signature solely because its hex string has a plausible length. Several trust services also keep their roots, grants, secrets, or revocation state in process-local Maps/localStorage, or trust a public key carried by the token being verified.

Do not solve this by only deleting one fallback branch. The callsites, browser/server boundary, trust-anchor model, persistence, artifact-signing payload, and tests must be migrated as one controlled change. Until then, cryptographic certification and runtime execution must remain fail-closed.

## 2. Critical findings

### I14-01 — RealCryptoEngine silently manufactures fake key pairs
**File:** `src/core/security/real-crypto-engine.ts`

- `generateEd25519KeyPair()` generates real Ed25519 keys only when native Node crypto is available and succeeds.
- If generation throws, or when running in a browser, it manufactures PEM-shaped strings from the key ID and marks them ACTIVE.
- `getActiveKeyPair()` silently creates an in-memory root key when no key is loaded. It is not a persisted or pinned trust root.
- Key pairs and active key ID are held only in process-local Maps. Restarting or running another process changes the trust state.
- The `keyId` fallback generation uses Date/Math.random rather than a cryptographic random source.

**Risk:** Consumers can receive objects that look like Ed25519 key pairs but have no corresponding cryptographic key material. A process restart can silently replace the root of trust.

**Required action:** Make this module server-only and provider-backed. Real key generation/signing must either succeed through the configured crypto provider or throw a typed error. Never synthesize PEM or root keys. Key creation, activation, rotation, revocation, and public-key distribution must be durable and auditable.

### I14-02 — Signing and verification have permissive fake fallbacks
**File:** `src/core/security/real-crypto-engine.ts`

- `signEd25519()` falls back to SHA-256(data + privateKey + marker), duplicated to 128 hex characters. This is not Ed25519.
- `verifyEd25519()` falls back to the same predictable hash and then accepts any signature whose string length is 64 or 128 characters.
- If a supplied public key cannot be parsed by native crypto, verification can still return true based on signature length.
- A caller-supplied private key can be passed to signing while the key status check is performed against the active key pair, not necessarily the supplied key's actual identity/status.

**Risk:** Invalid signatures can be accepted as valid. Key revocation and key identity checks do not reliably bind the actual signing key.

**Required action:** Remove all signing/verification fallback acceptance. Require strict hex decoding and exact Ed25519 signature length, validate key type and algorithm, resolve key ID from a pinned trusted key registry, and return false/throw on every parse/provider/key lookup failure. Signing must accept a key handle/provider reference, not caller-supplied arbitrary private PEM.

### I14-03 — SHA-256 fallback is not SHA-256
**File:** `src/core/security/real-crypto-engine.ts`

- `hashSha256()` falls back to a custom pair of 32-bit rolling hashes repeated to 64 hex characters.
- The output length resembles SHA-256 but is not cryptographically collision resistant and is not SHA-256.

**Risk:** Artifact integrity, token grant hashes, and other trust decisions may rely on a digest that only looks like SHA-256.

**Required action:** Use Node `createHash('sha256')` on server and WebCrypto `subtle.digest('SHA-256')` only in explicitly non-authoritative browser integrity previews. Any unavailable crypto provider must fail closed. Define whether the digest is over canonical UTF-8 bytes or exact package bytes and use that same byte contract at every stage.

### I14-04 — AES-256-GCM fallback is Base64 with fixed zero IV/tag
**File:** `src/core/security/real-crypto-engine.ts`

- `encryptAes256Gcm()` falls back to Base64 encoding and returns it as `cipher_text_hex`.
- The fallback uses a fixed all-zero IV and all-zero authentication tag while still labelling the payload AES-256-GCM.
- `decryptAes256Gcm()` falls back to Base64 decoding when native decryption is unavailable or fails; this bypasses authenticated decryption and does not verify an AEAD tag.

**Risk:** Data may be stored as plaintext-equivalent Base64 while being labelled encrypted. Tampered ciphertext may be accepted by the fallback.

**Required action:** Remove the fallback. Encryption/decryption must throw unless an approved AES-256-GCM provider is available and authentication succeeds. Validate key length (32 bytes), nonce length, tag length, version, and key reference. Never decrypt a payload after authentication failure.

### I14-05 — Browser artifact signing is an explicit placeholder but can flow through trust-shaped interfaces
**File:** `src/core/security/browser-crypto-adapter.ts`

- `signArtifactDeveloperMode()` explicitly simulates Ed25519 and returns a digest-derived 128-character value.
- In Node it catches RealCryptoEngine errors and falls through to the same developer-mode placeholder.
- Browser UUID fallback uses Math.random if WebCrypto random APIs are unavailable.
- The result type labels the placeholder algorithm as `Ed25519`.

**Risk:** A development placeholder can be mistaken for a real signature by code that consumes the shared return type or checks only algorithm/length.

**Required action:** Rename and type any local integrity preview as a non-signature (e.g. `DeveloperIntegrityPreview`) and make it impossible to satisfy artifact certification APIs. Artifact signing must be a Mother Core server-side signing operation. Remove Math.random from security identifiers; throw if secure randomness is unavailable.

### I14-06 — Artifact certification signs one payload but verifies another
**File:** `src/core/mother-core/artifact-trust-engine.ts`

- `ZoonMotherCoreSigningService.signArtifactDigest()` signs `${contentDigest}:${certificationId}`.
- `verifyArtifactSignature()` verifies only `contentDigest`, omitting `certificationId`.
- The artifact trust evaluator verifies the signature over `signed_digest`, not the full certification-bound payload.
- The signer obtains a private key pair from the process-local RealCryptoEngine and can fall back to the active key if a requested key ID is missing.

**Risk:** Signature semantics differ between issuance and verification; certification identity is not cryptographically bound as designed. A missing key ID may silently select another key.

**Required action:** Define one versioned canonical signing payload that binds artifact ID, version, exact content digest, certification ID, signer authority, and algorithm. Sign and verify exactly those bytes. Missing or revoked key IDs must deny; never substitute the active key. Certification publication must fail closed if any digest/signature check fails.

### I14-07 — Entitlement token trusts a public key embedded in the token
**File:** `src/core/mother-core/signed-entitlement-token-service.ts`

- `SignedEntitlementToken` includes `mother_core_public_key_pem`.
- Local verification passes that token-supplied public key to RealCryptoEngine.
- The token does not require the public key to match an independently pinned Mother Core trust bundle in the verification contract.
- It uses JSON.stringify(payload) rather than a versioned canonical serialization contract.

**Risk:** A token can carry a self-declared verification key. Signature validity is not equivalent to Mother Core issuer authenticity. Payload serialization compatibility is also underspecified.

**Required action:** Verify `key_id` against a pinned, signed Mother Core trust bundle with issuer, key purpose, validity window, and revocation state. Do not trust a token-supplied public key as an anchor. Use a versioned canonical payload format and bind issuer/audience/product/tenant/artifact/capabilities/policy version/issued-at/expiry.

### I14-08 — CRL/revocation state is localStorage and process-local Map
**File:** `src/core/mother-core/crl-revocation-service.ts`

- Revocation entries are held in a Map and persisted through localStorage.
- A demo revocation record is seeded locally.
- Revocation actor defaults to a literal platform authority label.
- Revocation IDs use Date/Math.random.
- There is no signed, durable, monotonic, independently verifiable revocation feed in this service.

**Risk:** Revocation is device/browser/process-local and can be lost, edited, stale, or inconsistent across runtimes. It is not a platform-authoritative kill switch.

**Required action:** Replace with durable Mother Core revocation records and a signed, versioned, monotonic CRL/trust feed. Verify feed signature against pinned issuer keys, enforce freshness/rollback protection, and define online/offline behavior for stale feeds. A local cache may be a verified cache only, never the source of authority.

### I14-09 — SecretVault stores encrypted data and key material together in memory
**File:** `src/core/security/secret-vault-engine.ts`

- Vault storage is a process-local Map.
- The record stores `payload` and `key_hex` adjacent to each other.
- Secret retrieval decrypts directly from this Map.
- The encryption engine currently has the unsafe Base64 fallback described above.

**Risk:** The vault is neither durable nor a meaningful key-separation boundary. Process memory contains both ciphertext and its decryption key; restart loses secrets.

**Required action:** Retain the provider-neutral interface but store ciphertext and key references separately. Local development may use an explicit local-only key file/environment key protected by OS permissions; production must reject the local provider. Production key wrapping and lifecycle must be delegated to an approved KMS/HSM/Vault provider. Never store raw DEK adjacent to ciphertext.

### I14-10 — Credential Broker uses seeded secrets, caller-supplied approvals, and mock dispatch
**File:** `src/core/security/credential-broker-service.ts`

- Default connector and a literal dummy SAP-like credential are seeded in source.
- `evaluatePDPAndIssueGrant()` defaults `businessApproved` and `connectionApproved` to true; caller supplies subject, tenant, deployment, capability, connector, scope, action, and license status.
- Grants, connectors, revocation sets, and ADR audit logs are process-local Maps/arrays.
- Nonces and some IDs use Math.random.
- Grant consumption is a Map mutation, not a durable atomic one-time operation.
- Dispatch returns hard-coded purchase-order fixtures and does not make a real connector call; the decrypted secret is not used to authenticate an actual outbound request.
- The method returns success despite being a simulated egress path.

**Risk:** A caller can self-assert approval and identity inputs; grant state is not durable/atomic; mock output can be mistaken for a real customer connector execution. The literal credential-like seed is also unacceptable even if labelled dummy.

**Required action:** Delete source-seeded credentials and connector fixtures. PDP inputs must be produced by trusted server-side membership, entitlement, customer-owner consent, and connection ownership checks. Persist grants and consume them atomically. Connector execution must use an allowlisted adapter with exact operation/resource scope, SSRF controls, bounded timeouts, signed audit evidence, and no credential return to callers. Mock connectors must be test-only.

### I14-11 — Runtime enforcement gate issues a pseudo execution token
**File:** `src/core/mother-core/runtime-enforcement-gate.ts`

- The gate accepts plain license/tenant/developer/data-policy objects as inputs.
- Revocation is checked against the local CRL service.
- On success, it issues an execution token constructed from Date/Math.random rather than a signed, durable, audience-bound grant.

**Risk:** The returned value is an identifier-like string, not a cryptographically verifiable authorization token. The gate does not independently prove the provenance of the license and policy objects it receives.

**Required action:** Return a structured decision bound to trusted principal, tenant/project, artifact digest, capability, entitlement, policy version, and revocation snapshot. If a token is needed, issue it through the server-side crypto provider and persist/replay-protect it.

### I14-12 — Desktop package install checks hash but does not verify package signature
**File:** `src/core/mother-core/client-runtime-deployment-node.ts`

- `installPackage()` checks artifact fields and compares a computed hash, then stores the package.
- It does not verify the Ed25519 signature or a pinned certification chain before installation.
- Installed packages live in a process-local Map.
- Execution IDs use Date/Math.random.
- The local execution path allows an optional entitlement token and verifies it only if one is provided (as previously recorded in A15-I1).

**Risk:** A hash proves consistency against a supplied hash, not publisher authenticity. An attacker controlling both package and supplied hash can pass the current integrity check.

**Required action:** Verify exact package bytes against a Mother Core certification chain and pinned trust bundle before installation; require valid entitlement and revocation evidence; persist installation state securely; revalidate the exact digest before execution.

## 3. Test-suite quality findings

Reviewed:
- `src/tests/security/credential-broker.test.ts`
- `src/tests/mother-core/m3-trust-engine.test.ts`
- `src/tests/mother-core/sovereign-distribution-runtime-contract.test.ts`
- `src/tests/mother-core/v31-constitutional-contracts.test.ts`

The current tests exercise happy-path APIs but do not establish production trust:

1. Credential broker tests rely on the broker's seeded connector/secret and expect a simulated dispatch to return SUCCESS.
2. Signature tests verify one Node happy path; they do not force native crypto unavailability, malformed PEM, invalid key type, unknown key ID, revoked signing key, or the 64/128-character permissive fallback.
3. AES tests verify a successful round trip but do not assert failure on provider absence, tampered ciphertext, wrong key, wrong tag, invalid key length, or the Base64 fallback.
4. Artifact tests do not catch the signing payload mismatch because certification and verification are tested through the permissive engine path.
5. Entitlement tests do not test a token carrying an attacker-controlled public key or a key ID absent from the pinned trust store.
6. CRL tests exercise local cache behavior, not signed feed authenticity, rollback, stale-feed policy, or cross-device consistency.
7. Runtime tests pass plain in-memory contract objects and do not prove issuer authenticity or a durable execution token.

A passing unit suite under the current implementation would not prove the crypto boundary is secure.

## 4. Required remediation sequence

### I14-R1 — Contain trust-sensitive consumers
Do not use current `RealCryptoEngine`, browser placeholder signing, local CRL, local vault, credential broker, or runtime pseudo tokens to certify/publish artifacts, issue customer entitlements, authorize production egress, or allow customer runtime execution. Fail closed at the relevant publication/installation/execution boundaries.

### I14-R2 — Finalize provider-neutral CryptoProvider contract
Separate interfaces for:
- secure random bytes / UUID;
- SHA-256 over exact bytes;
- Ed25519 key generation/import, sign, verify, public-key export;
- AES-256-GCM encrypt/decrypt;
- key metadata, purpose, status, validity, rotation, revocation.
The interface must not expose production private key material to callers. Provider selection is server-side and environment-locked. Local development provider is explicitly non-production and uses real Node crypto; no fake cryptography.

### I14-R3 — Repair key lifecycle and trust anchors
Use offline root → purpose-specific online issuer keys → signed trust bundle. Pin key IDs, purposes, validity windows, issuer, and revocation version. Support rotation overlap and legacy verification only for explicitly pinned historical keys. Unknown/missing keys deny.

### I14-R4 — Canonicalize and bind signatures
Define exact byte serialization for artifacts and entitlement payloads. Bind artifact ID/version/digest/certification ID/issuer and entitlement issuer/audience/tenant/product/capabilities/policy version/expiry. Sign and verify identical bytes. No fallback key selection.

### I14-R5 — Durable revocation and grant consumption
Move CRL, grant, credential, and audit state to durable server-side stores in the new independent Zoon backend. Use monotonic signed revocation feeds, freshness/rollback protection, and atomic single-use grant consumption. Do not apply schema to Remony.

### I14-R6 — Separate local development from production
Local provider and local secret storage may be used only in explicit development mode. Production startup must reject local providers, placeholder signatures, localStorage authority, in-memory trust roots, fixture connectors, and missing key configuration.

### I14-R7 — Acceptance tests
Add negative tests for every fallback and trust boundary:
- no Node crypto / no WebCrypto / provider exception;
- invalid/malformed PEM and wrong key types;
- wrong key ID, unknown issuer, unpinned public key, revoked/expired key;
- arbitrary 64/128-character signature rejection;
- hash known-answer vectors and exact byte-vs-string distinction;
- wrong AES key, modified ciphertext, nonce, tag, algorithm, version, and missing key;
- signature binds certification ID and artifact version;
- token cannot replace its own trust anchor;
- CRL tamper, rollback, stale feed, replay, and revocation propagation;
- concurrent one-time grant consumption;
- no seeded secrets, no mock dispatch in production, no caller-asserted approval;
- desktop install rejects modified package even when attacker recomputes its hash;
- production build refuses local development provider.

## 5. Files reviewed

- `src/core/security/real-crypto-engine.ts`
- `src/core/security/browser-crypto-adapter.ts`
- `src/core/security/secret-vault-engine.ts`
- `src/core/security/credential-broker-service.ts`
- `src/core/mother-core/artifact-trust-engine.ts`
- `src/core/mother-core/signed-entitlement-token-service.ts`
- `src/core/mother-core/crl-revocation-service.ts`
- `src/core/mother-core/runtime-enforcement-gate.ts`
- `src/core/mother-core/client-runtime-deployment-node.ts`
- `src/core/mother-core/entitlement-enforcement-boundary.ts`
- `src/tests/security/credential-broker.test.ts`
- `src/tests/mother-core/m3-trust-engine.test.ts`
- `src/tests/mother-core/sovereign-distribution-runtime-contract.test.ts`
- `src/tests/mother-core/v31-constitutional-contracts.test.ts`

## 6. Verification and limits

- Read-only source inspection on Track A baseline `558dc9f667de56c4970eb83e870aa8ce3c6be489`.
- No runtime code was changed in this pass.
- No tests, typecheck, or build were run.
- No SQL/migration was applied; no database, environment variable, secret, credential, or production resource was changed.
- The audit does not prove how every consumer behaves at runtime; callsite migration and adversarial tests are still required.

**Gate result:** A15-I14 is a critical blocker. B0 remains OPEN. The next implementation unit should be a fail-closed crypto provider and its callsite boundary, not a broad rewrite of the trust system. The provider-neutral design in A15 and the local-development approval already recorded should be used as the implementation baseline.
