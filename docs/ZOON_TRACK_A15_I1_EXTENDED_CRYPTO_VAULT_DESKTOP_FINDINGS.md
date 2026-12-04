# ZOON TRACK A15-I1 ADDENDUM — Extended Crypto, Secret Vault & Desktop Call-Site Findings

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only source inspection; implementation not authorized  
**Parent:** `ZOON_TRACK_A15_I1_CRYPTO_CALLSITE_AND_LEGACY_CONTRACT_INVENTORY.md`

## 1. Scope

This addendum records additional direct consumers and cryptographic-adjacent modules found by enumerating the Track A branch Git tree and inspecting relevant source files. It extends, but does not claim to complete, the repository-wide reference scan. The tree contained 708 TypeScript/JavaScript source files at the inspected branch commit. A full text scan of every blob and every indirect/dynamic import has not yet been completed.

No code, tests, database, secrets, environment variables, branch merges or deployments were changed.

## 2. Critical findings

### A15-I1-F01 — Local vault stores the encryption key beside the ciphertext

File: `src/core/security/secret-vault-engine.ts`

Observed:
- `storeSecret()` generates a random 32-byte key using `node:crypto`.
- It encrypts the secret through `RealCryptoEngine.encryptAes256Gcm()`.
- It stores both the encrypted payload and `key_hex` in the same `VaultRecord`.
- The record is held in a process-local `Map`.
- `transientDecryptSecret()` retrieves the same record and decrypts using the adjacent `key_hex`.

Impact:
- This is not a durable or independently protected vault.
- Anyone who can read the in-memory record or its serialized equivalent gets both ciphertext and the decryption key.
- Process restart loses the Map; no durable recovery/rotation contract is established.
- The comment describing transient decryption does not itself enforce that plaintext cannot cross a process or service boundary.

Required action:
- Treat this as a development simulation, not a production Secret Broker/Vault.
- Move to envelope encryption with a separately protected KEK and separately stored encrypted DEK.
- Add tenant/owner authorization at the service boundary and explicit plaintext lifetime/zeroization constraints.
- Keep this remediation in A20 Secret Broker/Vault, while A15 defines the crypto provider and envelope-encryption contracts.

### A15-I1-F02 — Desktop entitlement cache uses a hard-coded derivation input

File: `src/core/desktop/desktop-entitlement-cache.ts`

Observed:
- `LOCAL_CACHE_KEY_HEX` is a static class constant.
- It is derived by hashing the literal string `desktop_entitlement_cache_salt_d0_v1_zoon`.
- The code comment says the key is derived from a device-local secret, but the inspected implementation derives it from a constant in source.
- The cache itself is a process-local Map, despite comments referring to future local encrypted file persistence.

Impact:
- The encryption key is reproducible by anyone who can inspect the application source/bundle.
- This does not provide device-bound confidentiality.
- The implementation does not demonstrate durable encrypted desktop storage.

Required action:
- Never represent this as secure device-local encryption.
- Use a native OS credential facility or a per-device secret provisioned/stored by a dedicated desktop secure-storage adapter, where available.
- If no protected device secret exists, treat the cache as untrusted convenience storage and revalidate signed entitlements and offline policy.
- Keep the desktop secure-storage adapter separate from Mother Core signing keys.

### A15-I1-F03 — Browser adapter explicitly generates placeholder Ed25519-shaped signatures

File: `src/core/security/browser-crypto-adapter.ts`

Observed:
- `signArtifactDeveloperMode()` is documented as a simulation.
- In Node mode it dynamically imports `RealCryptoEngine` and calls `signEd25519()`.
- On failure, it falls through to a browser placeholder based on a content hash.
- The placeholder returns a 128-hex-character string and declares algorithm `Ed25519`.

Impact:
- A caller may receive a value shaped like an Ed25519 signature that is not one.
- The catch-and-fallback behavior hides signing failure.
- Dynamic import of the legacy engine creates an additional call path that must be included in browser/server reachability analysis.

Required action:
- Replace with a typed request to an authenticated server-side signing API for developer-mode publishing, or return an explicit unsupported/error result.
- Never emit a fake signature under a real algorithm identifier.
- No browser path may receive a private Mother Core signing key.

### A15-I1-F04 — Core engine silently degrades real cryptography

File: `src/core/security/real-crypto-engine.ts`

Observed:
- Key generation catches native generation errors and manufactures PEM-shaped strings.
- If native crypto is unavailable, it manufactures PEM-shaped strings.
- Signing falls back to a deterministic hash construction and returns it as an Ed25519 signature.
- Verification falls back to a deterministic hash check, then accepts any signature whose length is 64 or 128 characters.
- SHA-256 falls back to a custom non-SHA digest construction.
- AES-256-GCM falls back to Base64 encoding, fixed IV and fixed tag values.
- Decryption can decode the fallback Base64 payload after the native decrypt path fails.

Impact:
- Cryptographic operation failures can be converted into apparently successful outputs.
- Hash-shaped values may be mistaken for SHA-256.
- Fake signatures may be mistaken for Ed25519.
- Base64 payloads may be mistaken for authenticated encryption.

Required action:
- Every native crypto failure must throw a typed error.
- No cryptographic fallback may fabricate valid-looking output.
- Remove browser reachability to this server-only module.
- Keep legacy fake artifacts isolated for tests only, and ensure production verification rejects them.

## 3. Additional confirmed consumers

| File | Observed dependency | Required migration |
|---|---|---|
| `src/core/mother-core/artifact-trust-engine.ts` | Imports `RealCryptoEngine`; signs artifact certification and retrieves private PEM from static key-pair store | Server-only typed signing operation; key ID/purpose references; trusted public-key resolver |
| `src/core/security/credential-broker-service.ts` | Signs scoped capability grants and ADR records; verifies grants through static engine | Dedicated capability-token signing purpose; server-only issuance; independent trust anchors |
| `src/core/developer-platform/artifact-lifecycle-governance.ts` | Imports engine and accepts optional `developer_key_pair`; hashes manifests/content and signs developer/Mother Core certification | Remove caller-supplied private key pair; canonical bytes and typed signer identity |
| `src/core/desktop/desktop-marketplace-publisher.ts` | Imports engine to validate package Ed25519 signature and checksum | Desktop verification-only interface using trusted public keys; no private engine import |
| `src/core/desktop/desktop-artifact-lifecycle.ts` | Imports engine for upgrade/package integrity checks | Verification-only public crypto module, no server private-key code in Desktop bundle |
| `src/core/desktop/desktop-entitlement-cache.ts` | Imports engine for entitlement verification and cache encryption | Separate public-key verification from OS-backed local cache encryption |
| `src/core/extension/developer-trust.ts` | Process-local public key Map and trust evaluation with Ed25519/HMAC semantics | Explicit algorithm/profile and trust-anchor provenance; do not trust self-registered arbitrary keys |
| `src/core/mother-core/sovereign-distribution-service.ts` | Imports engine to sign revocation notices and verify signed release notices | Separate revocation signing key purpose; durable signed revocation feed; fail-closed verification |

## 4. Browser/server boundary

Confirmed browser-reachable or browser-adjacent crypto paths:
- `src/domains/mother-core/FieldPilotHarness.tsx` is a client component and imports legacy crypto and Mother Core services.
- `src/core/security/browser-crypto-adapter.ts` dynamically imports the legacy engine in Node mode and generates a placeholder signature in browser mode.
- `src/core/desktop/desktop-marketplace-publisher.ts` and `desktop-artifact-lifecycle.ts` import the same engine for verification, despite Desktop needing only public-key verification.
- `src/core/desktop/desktop-entitlement-cache.ts` imports the server-oriented engine for both verification and symmetric cache encryption.

Required architectural split:
1. `ServerCryptoProvider`: server-only; private key operations, key lifecycle and envelope encryption.
2. `PublicSignatureVerifier`: portable verification-only module; receives pinned/trusted public keys and signed envelopes.
3. `DesktopSecureStorageProvider`: native OS-backed local secret storage, distinct from Mother Core key custody.
4. `TestCryptoProvider`: test-only and impossible to configure in production.

The public verifier must not import or bundle server provider code.

## 5. Revised risk prioritization

| Priority | Finding | Reason |
|---|---|---|
| P0 | Fake signature/hash/AES fallbacks | Cryptographic success may be fabricated |
| P0 | Browser/client reachability to private-key engine | Secret key custody boundary violation |
| P0 | Caller-supplied private key pairs | Private signing authority can cross untrusted API boundaries |
| P1 | Self-declared public keys in signed tokens/artifacts | Signature verification may not establish trusted issuer identity |
| P1 | Vault stores DEK adjacent to ciphertext | No independent key protection |
| P1 | Desktop cache key derived from source constant | No meaningful device-bound confidentiality |
| P1 | Static Map stores for vault/key/trust state | Not durable, restart-safe or operationally recoverable |
| P2 | Ed25519-only serialized contracts | Migration requires versioned signed envelope and trust transition |

## 6. Next inspection actions before A15-I1 closure

Still required:
- inspect all 708 source blobs or run an equivalent exact-branch text scan for every import/call pattern;
- inspect all tests and fixtures that assert fake fallback behavior;
- map every caller of `SecretVaultEngine.storeSecret` and `transientDecryptSecret`;
- map every caller of `signArtifactDeveloperMode`;
- map all client component imports and dynamic imports that can transitively reach private crypto code;
- inspect package scripts/CI to identify reproducible test/build gates, without running them unless authorized;
- produce a complete path/line inventory and verify the scan against the exact branch SHA.

## 7. Explicit non-goals

No source edits, key generation, tests/build, database operations, environment changes, KMS/HSM provisioning, production changes, merge or deployment were performed.

**Conclusion:** A15 must separate server private-key operations, public verification, and Desktop secure storage. The existing vault and desktop cache are simulations, and fake cryptographic fallbacks must be removed or quarantined before any security-sensitive production path is enabled.
