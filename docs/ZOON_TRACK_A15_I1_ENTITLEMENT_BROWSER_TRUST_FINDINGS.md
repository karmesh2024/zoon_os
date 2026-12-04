# ZOON TRACK A15-I1 — Entitlement, Browser Adapter and Distribution Trust Findings

**Status:** Audit-only evidence note  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Targeted review of entitlement token issuance/verification, browser crypto adapter, developer publishing, distribution contracts and trust-anchor lifecycle.

## 1. Executive decision

The current token and distribution contracts do not yet establish a complete trust chain. In multiple places, the verifier accepts a public key supplied by the same token or record it is verifying. The code also exposes platform private-key pairs through request parameters and can generate local trust roots inside runtime code.

The A15 target must distinguish:
- **Signing authority:** private-key operations inside an authorized server-side provider.
- **Trust configuration:** independently provisioned and versioned public trust anchors.
- **Verification:** public-key-only operation in Desktop and Customer Runtime.
- **Developer identity:** public key registration and certification bound to a verified developer identity, not self-declared in an artifact.
- **Legacy compatibility:** explicitly versioned and time-bounded; never silently accepted as current trust.

No source code, database, secrets, environment variables, keys, production resource, tests or builds were changed or executed.

## 2. Confirmed findings

### 2.1 Entitlement token carries its own issuer public key

File: `src/core/mother-core/signed-entitlement-token-service.ts`

- `SignedEntitlementToken` contains `mother_core_public_key_pem`.
- `issueSignedToken` accepts an optional raw `Ed25519KeyPair`, signs with its private PEM and embeds its public PEM.
- `verifySignedTokenLocally` verifies using the public PEM taken directly from the token.

**Risk:** A verifier that trusts the key supplied by the token has no independent proof that the key belongs to Mother Core. An attacker able to create a key pair and token may create a self-consistent signature unless another layer independently constrains the key.

**Target:** Token carries `issuer_key_id`, algorithm and format version, not an authority-defining public key. Runtime resolves that ID only against a pre-provisioned, signed trust-anchor set with validity windows, purpose constraints and revocation state. The signing API accepts an opaque key reference, never a private-key object.

### 2.2 Browser crypto adapter can silently produce a fake Ed25519-shaped signature

File: `src/core/security/browser-crypto-adapter.ts`

- In Node, `signArtifactDeveloperMode` dynamically imports the legacy `RealCryptoEngine`.
- If signing fails, the catch silently falls through.
- Browser mode creates a SHA-256-derived placeholder with a 128-hex-character length and labels its algorithm `Ed25519`.
- `generateSecureUUID` has a `Math.random()` fallback when secure random APIs are unavailable.

**Risk:** A placeholder may be mistaken for a real signature by downstream code. Catch-and-fallback hides real cryptographic failures. Math.random is not suitable for security-sensitive identifiers or nonces.

**Target:** Remove signing from the browser adapter. It may expose browser-safe hashing and secure randomness only, and must throw when cryptographically secure randomness is unavailable. Signing must go through the authorized developer signing service/provider. Never return placeholder signatures with a production algorithm label.

### 2.3 Developer publisher passes private key pair through application contracts

Files:
- `src/core/developer-platform/developer-artifact-publisher.ts`
- `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

- `DeveloperPublishRequest` exposes `developerKeyPair`.
- `RegisterArtifactRequest` also exposes `developerKeyPair`.
- Registry signs with `private_key_pem`, stores the caller-supplied public key in the record, and later verifies using that same record key.

**Risk:** Private-key material crosses business/application boundaries. The record's public key is not itself proof of the developer identity.

**Target:** Developer signing operation uses an opaque developer key reference. The platform verifies the signature against a public key previously registered and certified for that developer, with key status and purpose. Artifact registry stores the certified key identifier and immutable provenance evidence, not an arbitrary caller-provided public key as its trust root.

### 2.4 Package digest hashes a UTF-8 string conversion rather than exact bytes

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

- Artifact registry hashes `packageBuffer.toString('utf8')`.
- Verification repeats the same conversion.

**Risk:** Arbitrary binary package bytes are not necessarily preserved by UTF-8 decoding. Invalid sequences can be replaced or normalized, so this is not a safe byte-exact digest contract.

**Target:** Hash the exact Buffer/byte array. The digest input must be the exact immutable package bytes that are stored, distributed and installed.

### 2.5 Mother Core private key is passed into entitlement and CRL request objects

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

- `IssueEntitlementRequest` includes `motherCoreKeyPair`.
- `issueEntitlementToken` signs with the supplied private PEM and embeds the corresponding public key.
- `issueRevocationList` similarly accepts a raw Mother Core key pair and embeds its public key.
- Local revocation cache verifies against the public key contained in the CRL.

**Risk:** Callers can supply platform signing identity. A signed revocation list can be self-signed by a key that is not independently trusted by the verifier.

**Target:** Server-side issuer service selects a purpose-specific key reference from controlled configuration. Entitlement and CRL formats identify issuer key IDs. Runtime validates them against separately installed trust anchors and checks version/expiry/anti-rollback metadata.

### 2.6 Trust hierarchy initializes private roots in ordinary application runtime

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

- `initializeTrustHierarchy` generates root and Mother Core CA key pairs through `RealCryptoEngine`.
- It returns both key pairs, including private key material, to its caller.
- `exportPublicKeysOnlyKeySet` may trigger this generation and exports the locally generated CA public key when no installed key is set.
- Developer public keys are held in an in-memory Map.

**Risk:** A trust root must not be created opportunistically during ordinary runtime initialization, and private root/CA key pairs must not be returned to general application code. An ephemeral process-local root cannot establish durable platform identity.

**Target:** Trust-root creation is a controlled offline/bootstrap ceremony. Private root material remains isolated from application runtime. CA and issuer keys are provisioned by authorized key lifecycle operations; runtime receives only signed public trust bundles with version, validity and revocation metadata.

### 2.7 Artifact lifecycle governance has fallback signing authority

File: `src/core/developer-platform/artifact-lifecycle-governance.ts`

- Developer signing uses `params.developer_key_pair || RealCryptoEngine.getActiveKeyPair()`.
- Mother Core certification signs through an implicit active key without an explicit purpose-scoped key reference.
- The artifact store is process-local.

**Risk:** Missing developer key input silently falls back to a global active key. This can sign an artifact with the wrong authority while the caller believes it was signed by the developer. Mother Core certification authority is also implicit.

**Target:** Fail closed when the required developer signing identity is absent or untrusted. Use separate explicit operations and key purposes for developer signature and Mother Core certification. Persist artifact lifecycle and provenance in durable server-side storage.

## 3. Updated transition matrix

| Surface | Observed issue | Target |
|---|---|---|
| Entitlement token | Self-contained issuer public key used for verification | Independent versioned trust-anchor resolution |
| Browser adapter | Fake Ed25519-shaped fallback and silent catch | Hash/randomness only; no browser signing; fail closed |
| Developer publisher | Raw private key pair passed through request | Opaque key reference + certified developer identity |
| Artifact registry | Trusts record's supplied public key | Resolve certified key by developer/key ID |
| Package hashing | UTF-8 conversion of arbitrary bytes | Exact-byte SHA-256 |
| Entitlement/CRL issuance | Caller supplies Mother Core key pair | Server-side purpose-scoped issuer |
| Trust hierarchy | Generates and returns private root/CA keys at runtime | Offline bootstrap and public-only runtime bundle |
| Artifact governance | Falls back to global active key | Explicit signer identity; no fallback authority |

## 4. Required token and trust-bundle contract

A future versioned contract should include, at minimum:

- `format_version`
- `issuer_id`
- `issuer_key_id`
- `algorithm`
- `purpose` (for example entitlement, artifact certification or revocation)
- canonical payload or canonical payload digest
- `issued_at`, `not_before`, `expires_at`
- unique token/record ID and anti-replay identifier where applicable
- trust-bundle version and key validity/revocation status

The public key must be resolved from an independently trusted bundle. A token-supplied public key may be retained only as non-authoritative diagnostic/legacy metadata and must never establish trust by itself.

## 5. A15 sequencing updates

1. Define canonical, versioned signed envelopes for artifacts, entitlements, certification and CRLs.
2. Define trust-bundle and key-ID resolution rules before implementing token verification.
3. Remove raw private-key pair fields from public/application request types.
4. Remove browser placeholder signing and global-key fallbacks; all cryptographic failures must fail closed.
5. Change package hashing to exact bytes and add binary fixture tests.
6. Design offline root bootstrap and public-only trust bundle installation/rotation.
7. Keep legacy token verification behind an explicit compatibility policy with an independent trusted legacy key set and sunset date.

## 6. Evidence and verification limits

- This report is based on targeted source reads of the files named above on the stated branch.
- It is not a complete scan of every source file, test, fixture, generated artifact or indirect/dynamic call path.
- No test, build, CI workflow, cryptographic interoperability test or production verification was run.
- No code, database, key, secret, environment or production state was changed.
