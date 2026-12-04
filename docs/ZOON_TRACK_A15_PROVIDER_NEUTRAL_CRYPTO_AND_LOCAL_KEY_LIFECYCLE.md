# ZOON TRACK A15 — Provider-Neutral Cryptographic Foundation & Local Key Lifecycle

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Architecture and implementation contract — design only; no implementation authorized  
**Depends on:** A13 cryptographic findings and A14 security-critical remediation plan  
**Decision driver:** Zoon is in development; avoid recurring managed-KMS/HSM cost while preserving a migration path to managed KMS/HSM without rebuilding Zoon Core.

## 1. Executive decision

Adopt a provider-neutral cryptographic boundary and a **Local Development Crypto Provider** for the current development phase.

This is a cost-conscious development arrangement, not a production-grade substitute for KMS/HSM. It must not be described as equivalent to HSM-backed key custody.

The architecture shall separate:
- cryptographic operations and policy from provider-specific SDKs;
- private-key custody from application business logic;
- signing keys from encryption keys;
- development, test, staging and production environments;
- public-key verification from private-key signing;
- artifact signing, entitlement signing, revocation signing and data encryption purposes.

The same internal contracts must support a future AWS KMS, Google Cloud KMS, Azure Key Vault/Managed HSM, or another compatible provider through adapters. Provider changes must not require rewriting Mother Core, Artifact Registry, Licensing, Runtime, Developer Desktop or Business Desktop.

**No KMS/HSM subscription, key creation, code change, database change, migration, secret change or production operation is authorized by this document.**

## 2. Current source findings carried forward

A13 reported these code-level defects in the inspected legacy path:
- placeholder key material may be constructed when native key generation fails;
- a browser signing fallback is not a real Ed25519 signature;
- a verification fallback may accept a signature based on its length;
- a SHA-256 fallback is not SHA-256;
- an AES-GCM fallback is Base64 encoding with fixed placeholder values;
- token verification may trust a public key carried by the token;
- release publication does not fail closed on a false signature result.

A15 does not claim those defects have been fixed. They remain quarantined/remediation requirements until a separately approved implementation removes or makes them unreachable from every security-sensitive call graph.

## 3. Target architecture

### 3.1 Provider-neutral service boundary

Proposed internal boundary: `CryptoProvider`, implemented only in server-side modules.

Conceptual operations:
- `generateKey(keyPurpose, algorithm, environment)`
- `sign(canonicalPayload, keyReference)`
- `verify(canonicalPayload, signature, trustedPublicKeyReference)`
- `hash(bytes, algorithm)`
- `encryptDataKey(dataKey, keyEncryptionKeyReference, context)`
- `decryptDataKey(envelope, keyEncryptionKeyReference, context)`
- `getPublicKey(keyReference)`
- `getKeyMetadata(keyReference)`

Lifecycle operations are deliberately separate from ordinary signing:
- `activateKey`
- `deprecateKey`
- `revokeKey`
- `rotateKey`
- `recoverKeyReference` (provider-specific and policy-controlled)

The contract must not expose a generic public API that lets callers sign arbitrary bytes. Domain services submit typed, canonical statements, and the crypto boundary enforces the key purpose and permitted algorithm.

### 3.2 Adapters

Initial adapter:
- `LocalDevelopmentCryptoProvider` — development only.

Future adapters:
- `AwsKmsCryptoProvider`
- `GoogleCloudKmsCryptoProvider`
- `AzureKeyVaultCryptoProvider` / `AzureManagedHsmCryptoProvider`
- optional self-hosted provider adapter where a separately operated Vault/HSM design is justified.

Provider-specific SDKs, key resource names and error formats must remain inside adapters. Domain services may store an opaque provider reference but must not branch on vendor names.

### 3.3 Key reference model

A provider-neutral key reference should include:
- `key_ref_id`: stable Zoon-owned logical identifier;
- `provider_id`: adapter identifier, not a business-domain dependency;
- `provider_key_locator`: provider-specific locator, stored server-side only;
- `environment`: development, test, staging or production;
- `purpose`: artifact-signing, entitlement-signing, revocation-signing, or key-encryption;
- `algorithm` and `signature_encoding`;
- `key_version`;
- `public_key_fingerprint`;
- `status`, `created_at`, `activated_at`, `deprecated_at`, `revoked_at`;
- `recovery_profile_id` and audit correlation references where applicable.

Do not store private key bytes in this registry. Do not store passphrases, plaintext data-encryption keys, or provider credentials in ordinary metadata rows.

## 4. Cryptographic profiles

### 4.1 Signing profile baseline

Proposed first cross-provider baseline:
- ECDSA over NIST P-256;
- SHA-256;
- explicit signature encoding at the Zoon boundary.

Reason: prioritize broad KMS/HSM provider interoperability for the first implementation. Provider SDKs may return different ECDSA signature encodings (for example, ASN.1 DER versus fixed-width IEEE P1363). The adapter must normalize to one documented wire representation and test round-trip interoperability.

Ed25519 may be supported as a separately named profile where all selected providers and target runtimes support it. Do not silently substitute one algorithm for another.

Before implementation, validate:
- each chosen provider's algorithm and region support;
- Node.js runtime support;
- Desktop/runtime verifier support;
- deterministic manifest serialization;
- signature encoding conversion and test vectors.

### 4.2 Hashing

Use real SHA-256 over the exact immutable artifact bytes. The digest is not calculated over a filename, client-supplied hash, UI preview, UUID, or mutable metadata representation.

A digest string that merely has 64 hexadecimal characters is not proof that SHA-256 was executed.

### 4.3 Data encryption

For local development, use authenticated encryption such as AES-256-GCM through a vetted Node.js cryptographic implementation.

Rules:
- unique nonce/IV for every encryption under a given key;
- authentication tag must be verified before plaintext is released;
- bind relevant record/context identifiers as authenticated additional data where appropriate;
- never use a fixed IV, placeholder tag, Base64, custom home-grown cipher, or silent fallback;
- separate data-encryption keys from signing keys.

For envelope encryption, encrypt data with a random data-encryption key (DEK), then wrap that DEK using a key-encryption key (KEK). The KEK is the part intended to move behind a future KMS/HSM adapter. Never use an artifact-signing key as a KEK.

## 5. Local Development Crypto Provider

### 5.1 Purpose and limits

The local provider exists to unblock development and automated tests without a recurring KMS/HSM bill. It is not a production key custody solution and does not protect against compromise of the development host or an administrator who can access both encrypted key files and their unlock secret.

The provider must be explicitly selected by environment configuration. It must never be selected through an implicit fallback when a production provider is unavailable.

### 5.2 Private-key storage

Proposed baseline:
- generate real cryptographic key pairs using the vetted Node.js crypto implementation;
- store encrypted PKCS#8 private-key material outside the repository and outside the web-served directory;
- unlock encrypted private-key material using a development-only passphrase supplied by the developer's local secret mechanism;
- apply restrictive filesystem permissions/ACLs to the key directory and files;
- keep the passphrase out of source control, logs, browser bundles, test fixtures and ordinary database rows;
- store public keys separately and permit their distribution only as public verification material;
- document a manual backup and restore process for development keys.

The encrypted key file and its passphrase must not be stored together in the same repository, archive or backup location. A local passphrase is still a secret and must be treated accordingly.

If a developer cannot supply the unlock secret, signing must fail closed. The system must not generate a replacement key silently, because that would change the issuer identity and invalidate signatures already created with the prior key.

### 5.3 Environment guard

Proposed configuration semantics:
- `ZOON_CRYPTO_PROVIDER=local-development` — allowed only in explicitly non-production environments;
- production must require an explicitly configured approved provider and approved key references;
- unknown provider, missing provider, missing key, invalid passphrase, unsupported algorithm or provider failure → startup or operation failure for security-sensitive features;
- production startup must reject `local-development` even if a developer accidentally sets it;
- test provider/fake keys must be isolated to test execution and must never be accepted by production verification trust stores.

Do not use a generic `NODE_ENV !== 'production'` check as the only safeguard. Require an explicit environment classification and a fail-closed production policy.

### 5.4 Development key lifecycle

Suggested states:
`CREATED` → `ACTIVE` → `DEPRECATED` → `REVOKED` / `DESTROYED`.

Development operations:
- create a key only through an explicit administrative/developer command or setup ceremony;
- record key ID, purpose, algorithm, fingerprint and creation time;
- rotate deliberately, with an overlap period for verification;
- retain old public keys for verification of historical development artifacts;
- never copy development private keys into staging or production;
- on suspected compromise, revoke the key and create a new one; do not pretend that restoring the compromised key makes it trustworthy.

## 6. Key purposes and isolation

At minimum, define separate logical keys for:
1. artifact/release signing;
2. entitlement-token signing;
3. revocation-feed signing;
4. key encryption (KEK) for envelope encryption.

Audit/evidence signing may be added after the evidence architecture is finalized. Do not reuse one key across these purposes.

A key is bound permanently to one environment, purpose, algorithm and issuer namespace. A key cannot be repurposed by changing a metadata field.

## 7. Rotation, trust anchors and migration

### 7.1 Rotation without downtime

- create a new key version;
- publish its public key through an authenticated, versioned trust-anchor mechanism;
- activate it at a defined time;
- sign new statements with the new key;
- continue verifying old signatures under the historical key according to policy;
- deprecate the old key;
- revoke immediately if compromised;
- destroy private material only after retention and recovery requirements are satisfied.

### 7.2 Provider migration

Do not assume private key export/import is available or desirable. For a non-exportable KMS/HSM key, migrate by **trust transition**, not by copying secret material:
1. provision a new key with the destination provider;
2. verify its public key and fingerprint through an authenticated administrative ceremony;
3. publish a signed/versioned trust-anchor update;
4. activate the new key for new signatures;
5. retain old public keys for historical verification;
6. re-sign or re-issue only those artifacts/tokens whose policy requires a new issuer signature;
7. monitor old-key usage and retire the old provider after the overlap and retention period.

For encrypted data, use envelope encryption so data can be rewrapped under a new KEK without decrypting and re-encrypting every large payload, where the chosen format and policy permit. Validate the actual rewrap support of the source and destination providers before promising zero-downtime migration.

### 7.3 Trust-anchor requirements

- trust anchors are provisioned independently of the token or artifact being verified;
- trust-anchor updates are authenticated, versioned, auditable and rollback-resistant;
- public key metadata includes key ID, algorithm, purpose, validity and status;
- runtime rejects unknown key IDs, wrong purpose, revoked keys and unsupported algorithms;
- old public keys may remain available for historical verification but must not authorize new signing after deprecation/revocation policy takes effect.

## 8. Recovery and backup policy

Local development recovery:
- encrypted private-key file backup is optional and controlled by the project owner;
- backup is stored separately from the unlock passphrase;
- restore is tested on a clean development machine;
- the key fingerprint is checked after restore;
- if the passphrase or key file is lost, the key is not recoverable by design; create a new development key and preserve old public verification material as needed.

Production recovery (future KMS/HSM design):
- provider-native backup/replication and recovery guarantees must be evaluated per key type and region;
- define operator quorum, dual control and break-glass;
- test regional/provider outage and key loss scenarios;
- document whether recovery restores the same key, restores an encrypted backup, or requires a trust transition to a new key;
- do not claim that non-exportable keys are portable across providers.

## 9. Security boundaries and prohibited patterns

Prohibited in all security-sensitive paths:
- browser or Desktop access to Mother Core private signing keys;
- private keys in Git, client bundles, localStorage, ordinary database rows or logs;
- fake PEM, placeholder keys, UUID-based signatures or hash-shaped signature fallbacks;
- accepting signatures based on length or format without cryptographic verification;
- Base64 presented as encryption;
- fixed AES-GCM IVs/nonces or placeholder authentication tags;
- silent fallback to local keys when a remote provider fails;
- accepting a token's self-declared public key as a trust anchor;
- sharing signing keys across environments or key purposes;
- allowing a client to choose key ID, algorithm, issuer or signer authority;
- using a local-development key to sign production artifacts, entitlements or revocation feeds.

Failure of crypto, key lookup, policy, provider availability or trust-anchor resolution must fail closed for publication, licensing and runtime authorization. Availability fallback must never become an authorization fallback.

## 10. Impact on Zoon components

| Zoon component | Required integration |
|---|---|
| Mother Core | Owns key-purpose policy, operator authorization for lifecycle operations and audit evidence; never exposes private material |
| Artifact Registry | Requests typed artifact-manifest signatures and verifies exact immutable bytes/digests |
| Licensing / Entitlements | Requests entitlement-purpose signatures; does not implement vendor-specific signing |
| Revocation / CRL | Uses a distinct revocation-signing key and authenticated trust-anchor updates |
| Runtime PDP/PEP | Verifies using public trust anchors and exact artifact digest; must not need private-key access |
| Developer Desktop | May verify public signatures; never receives Mother Core private signing keys |
| Business Desktop | May verify signed artifacts/tokens offline within explicit freshness and entitlement policy |
| Secret Broker (future A20) | Uses envelope-encryption interfaces and separate KEK references; customer secrets remain outside browser/UI state |

## 11. Acceptance criteria for a future implementation

A15 implementation must not be declared complete until all applicable tests pass in the target environment:

1. local provider creates real asymmetric keys using the selected crypto library;
2. valid signature verifies; modified payload fails;
3. wrong key, wrong purpose, wrong algorithm and malformed signature fail;
4. signature encoding round-trips between local implementation and each selected provider adapter;
5. exact artifact bytes produce a SHA-256 digest that matches independent known test vectors;
6. AES-256-GCM ciphertext decrypts only with the correct key/nonce/tag/context; tampering fails;
7. nonce uniqueness is enforced/validated by the encryption design;
8. encrypted private key cannot be opened without the correct passphrase;
9. missing key or passphrase fails closed and does not silently regenerate identity;
10. production mode rejects the local provider at startup and at the operation boundary;
11. browser/desktop bundles and network responses contain no private key material;
12. old public keys verify historical signatures after rotation while old keys cannot sign new content after deprecation;
13. revoked keys are rejected according to effective-time policy;
14. trust-anchor update tampering and rollback are rejected;
15. provider outage does not trigger a local-key or fake-signature fallback;
16. provider migration test verifies old signatures and new signatures across the trust transition;
17. no security-sensitive path can reach the A13 legacy fallback behavior.

Tests must run in CI and on the target runtime; documentation alone does not satisfy acceptance.

## 12. Proposed implementation sequence after separate approval

- **A15-I1:** Inventory and map all current crypto call sites, imports, browser reachability and security-sensitive consumers.
- **A15-I2:** Define TypeScript contracts, typed key purposes, provider errors and environment policy.
- **A15-I3:** Implement Local Development Provider using vetted Node.js crypto; encrypted PKCS#8 private-key storage and public-key export.
- **A15-I4:** Add key registry/lifecycle metadata and explicit key setup/rotation commands, without storing private bytes in database.
- **A15-I5:** Replace/quarantine legacy `RealCryptoEngine` paths and ensure no browser fallback remains reachable.
- **A15-I6:** Add acceptance tests, negative tests, test vectors and CI gates.
- **A15-I7:** Implement authenticated trust-anchor distribution contract and provider-migration simulation.
- **A15-I8:** Security review and explicit production-provider gate.

Each implementation sub-phase requires its own approval. No implementation is authorized merely by approving this design document.

## 13. Open decisions before implementation

1. Which Node.js runtime and deployment targets must the local provider support?
2. Which exact canonical serialization will be used for signed manifests (canonical JSON profile or deterministic CBOR)?
3. What is the final ECDSA signature wire encoding at the Zoon boundary?
4. Which local secret-unlock mechanism is acceptable for developer machines and CI?
5. Where will the durable key metadata registry live after Zoon's independent database is established?
6. Which public trust-anchor delivery channel will Desktop and customer runtimes trust?
7. What are the retention and offline-verification periods for historical signatures?
8. Which provider/region will be selected for the first production pilot after cost, residency, latency and algorithm validation?

## 14. Explicit non-goals

This A15 design does not:
- create or rotate real keys;
- implement a crypto provider or change application code;
- provision AWS, Google, Azure, Vault or HSM resources;
- create Supabase projects, tables, policies or migrations;
- store secrets or change environment files;
- enable production signing, licensing or runtime authorization;
- declare the existing A13 crypto findings remediated;
- authorize merge, deployment or changes to other branches.

**Final decision:** use a local, encrypted-key development provider behind a stable provider-neutral interface. Keep production cryptographic authority explicitly unavailable until a separately approved KMS/HSM-backed provider and its trust/recovery controls are implemented and tested.
