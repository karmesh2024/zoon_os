# ZOON TRACK A15-I1 — Trust Anchor Rotation, Legacy Compatibility and Revocation Findings

**Status:** Audit-only evidence note  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Targeted reads of trust hierarchy, developer trust, legacy crypto engine, artifact contracts and CRL service.

## 1. Executive assessment

The current code contains rotation-shaped APIs, but they do not yet constitute a safe, durable key lifecycle. Trust roots and developer keys are process-local, revocation state is browser-local in one path, and the developer trust verifier uses HMAC with a public key despite Ed25519 naming/comments. The legacy crypto engine also manufactures PEM-shaped keys and fake signatures when native crypto fails.

A15 must therefore specify trust-bundle distribution and key rotation as a protocol, not merely add a `rotateKey()` method.

No application code, database, secrets, environment values, keys, production resources, tests or builds were changed or executed.

## 2. Confirmed findings

### 2.1 Developer key rotation is in-memory and not transactionally safe

File: `src/core/extension/developer-trust.ts`

- Developer profiles and public keys are stored in static Maps.
- `rotatePublicKey` revokes the old key first, then registers the new key.
- The new key is not fully validated before the old key is revoked; if registration fails (for example, unknown developer), the old key remains revoked and the new key is absent.
- The implementation's comment claims atomic rotation, but the two operations are sequential in-memory mutations.
- Key status/expiry is checked locally, but there is no durable audit or distributed propagation contract.

**Target:** Validate the new key, ownership, proof-of-possession and intended activation window before committing a rotation. Persist the transition atomically in an authoritative server store and publish a versioned signed trust update. Preserve the old key's verification eligibility for an explicit overlap window where policy allows; compromise revocation is a separate immediate-deny event.

### 2.2 Developer trust verifier uses HMAC keyed by a public key

File: `src/core/extension/developer-trust.ts`

- The verification function computes `HMAC-SHA256(public_key_hex, payload + timestamp)`.
- The source comments and interface describe Ed25519/RSA public keys and Ed25519 artifact provenance.

**Risk:** HMAC is a symmetric MAC, not Ed25519 verification. A public key is not a secret; anyone who knows it can compute the same HMAC. This does not provide asymmetric developer-signature authenticity.

**Target:** Use a real public-key verification operation with an explicitly declared algorithm and canonical signed envelope. Reject HMAC signatures in the asymmetric artifact-signature profile. If HMAC is needed for a separate internal service protocol, give it a distinct type, key purpose and trust model.

### 2.3 Trust hierarchy creates root and CA private keys during runtime

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

- `initializeTrustHierarchy` generates root and Mother Core CA Ed25519 pairs at runtime.
- It returns both pairs, including private PEM values, to the caller.
- `exportPublicKeysOnlyKeySet` can implicitly initialize this hierarchy when no CA key exists.
- Developer public keys and installed Mother Core key are process-local Maps/fields.

**Target:** Root generation belongs to an offline or tightly controlled bootstrap ceremony. The online platform must never return root private material to application callers. Runtime receives only a signed, versioned public trust bundle. Missing trust configuration must fail closed rather than silently generate a new identity.

### 2.4 Legacy RealCryptoEngine is not a safe key lifecycle provider

File: `src/core/security/real-crypto-engine.ts`

- Key pairs and active key ID are held in process-local Maps.
- If native key generation fails or is unavailable, it creates PEM-shaped placeholder strings.
- Default key IDs use `Math.random()`.
- Signing can fall back to a deterministic hash-shaped value.
- Verification fallback accepts signatures by expected hash or by 64/128-character length.
- `getActiveKeyPair` silently generates a new root-like key when no active key exists.

**Risk:** Process restart loses key state; fallback output may be mistaken for real keys/signatures; a missing identity silently becomes a new identity. This is incompatible with durable trust, auditability and safe rotation.

**Target:** Native/provider failures throw. No fake key, signature, hash or encryption fallback is allowed. Key generation and activation are explicit provider lifecycle operations with durable metadata and controlled recovery.

### 2.5 CRL service is a mutable local list with demo seed data

File: `src/core/mother-core/crl-revocation-service.ts`

- The service seeds a hard-coded demo revocation.
- It reads and writes unsigned JSON in browser `localStorage`.
- Parsed local records are trusted as current state.
- Revoke/unrevoke mutations are local and not represented as signed, versioned authority events.

**Target:** Authoritative revocation is server-side and append-only/audited. Distribute signed, versioned snapshots or feeds with monotonic sequence numbers, issue/expiry times, signer key IDs and anti-rollback checks. Desktop may cache a verified snapshot, but local storage remains untrusted until signature, version and expiry are checked.

### 2.6 Artifact contract schema has a narrow signature profile but no complete chain contract

File: `src/core/mother-core/artifact-trust-contracts.ts`

- Artifact signature schema fixes algorithm to Ed25519 and signer authority to `ZOON_CERTIFICATION_AUTHORITY`.
- It records a key ID and signed digest, but the inspected schema does not itself establish how the key ID resolves to a trusted certificate chain, how key purpose is constrained, or how historical signatures are evaluated after rotation.

**Target:** Keep algorithm agility explicit and versioned, but do not silently downgrade. Define a signed trust bundle/certificate chain contract and a historical validation policy that records signing time, key validity at signing time, revocation reason/effective time and artifact certification status.

## 3. Recommended key lifecycle protocol

### 3.1 Trust hierarchy

- Offline Root Trust Authority: signs intermediate trust-bundle/certificate authorities; private key is not present in ordinary application runtime.
- Mother Core Issuer keys: separate keys per purpose (entitlement, artifact certification, revocation, update metadata).
- Developer keys: bound to a verified developer identity and approved key purpose.
- Device identity keys: generated and stored per device using native secure storage; never reused as platform or developer signing keys.

### 3.2 Trust bundle format

Every bundle should be signed by a currently trusted root/intermediate and contain:

- `bundle_format_version`
- monotonic `bundle_sequence`
- `bundle_id`
- `issued_at`, `not_before`, `expires_at`
- issuer ID and issuer key ID
- key entries: key ID, algorithm, public key, purpose, subject/owner, status, validity interval
- parent certificate/chain reference
- revocation references and policy version
- signature over a canonical serialization of the complete bundle

Clients persist the highest accepted sequence and reject older bundles. A recovery/reset procedure must be explicit; local storage deletion must not silently reset the trusted sequence.

### 3.3 Planned rotation (routine)

1. Create a new purpose-scoped key through the configured provider.
2. Verify public-key possession and key metadata.
3. Publish a signed trust bundle containing both old and new keys, with activation/retirement times.
4. Distribute and confirm bundle acceptance before switching issuance, where operationally possible.
5. Start signing with the new key after activation.
6. Continue verifying old signatures according to the historical validation policy.
7. Retire the old key from new signing; retain public verification material while valid historical artifacts require it.
8. Record each transition in durable audit evidence.

### 3.4 Emergency compromise

1. Revoke the compromised key with a signed, monotonic emergency update.
2. Deny new signatures immediately and quarantine artifacts/tokens signed after the suspected compromise time according to incident policy.
3. Issue replacement key under a trusted parent authority.
4. Distribute updated trust/revocation bundles through a recovery path independent of the compromised key.
5. Re-certify or re-sign affected artifacts where required.
6. Preserve forensic records; never rewrite history to make compromised signatures appear trusted.

### 3.5 Legacy compatibility

- Identify legacy formats and algorithms by explicit `format_version` and `algorithm`.
- Accept legacy signatures only when their verification key comes from an independent trusted legacy key set.
- Apply bounded compatibility windows and explicit sunset dates.
- Never treat a self-declared public key as a trusted legacy anchor.
- Never interpret HMAC as Ed25519 or accept length-only signature fallbacks.
- After sunset, reject unsupported legacy signatures with an observable error and migration guidance.

## 4. Updated transition matrix

| Concern | Current observed state | Required target |
|---|---|---|
| Developer key rotation | Map mutation; old key revoked before new key registration | Prevalidated atomic durable transition |
| Developer signature verification | HMAC keyed by public key under Ed25519 naming | Real asymmetric verifier |
| Root/CA lifecycle | Runtime-generated private key pairs returned to callers | Offline bootstrap; public-only runtime bundle |
| Missing trust config | Generates a fresh active key | Fail closed |
| Crypto failure | Placeholder keys/signatures and permissive verifier fallback | Throw; no fake cryptography |
| CRL | Demo seed + mutable localStorage | Signed durable feed/snapshot |
| Historical artifact trust | No complete chain/time/retirement policy in inspected schema | Explicit historical verification policy |

## 5. A15 architecture decisions to lock before implementation

1. Root key is offline and never loaded into ordinary Mother Core application runtime.
2. Issuer keys are purpose-scoped and provider-managed; no raw private PEM in business-layer contracts.
3. Trust bundles are signed, canonical, versioned and monotonic.
4. Routine rotation has an overlap window; compromise revocation is immediate and separate.
5. Historical verification uses signing-time and revocation-effective-time evidence, not current key status alone.
6. Offline clients use bounded trust-bundle freshness and explicit fail-closed behavior after expiry.
7. Legacy verification is explicit, isolated, measurable and time-bounded.
8. Developer key rotation requires verified identity, proof-of-possession, durable atomic update and signed distribution.
9. Device keys are device-scoped and stored by native secure storage; they never become Mother Core signing keys.
10. No silent regeneration of root/issuer identity after restart, missing configuration or provider outage.

## 6. Evidence and verification limits

- Findings are based on targeted reads of the files named above on the stated branch.
- This is not an exhaustive scan of every source file, test, fixture, generated file or indirect call path.
- No tests, build, CI, interoperability test, database inspection or production validation was run.
- No code, database, key, secret, environment or production state was changed.
