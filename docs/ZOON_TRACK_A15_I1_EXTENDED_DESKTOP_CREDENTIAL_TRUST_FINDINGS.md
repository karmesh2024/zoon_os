# ZOON TRACK A15-I1 — Extended Desktop, Credential and Trust Call-Site Findings

**Status:** Audit-only evidence note  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Targeted source review of Desktop signing/storage, credential grants, artifact trust and revocation paths. This is not an exhaustive repository scan.

## 1. Executive findings

The A15 crypto-provider migration must cover more than the central `RealCryptoEngine`. Several consumers currently combine product logic with signing authority, and some verification contracts do not match the bytes that were signed.

No application code, database, environment variable, secret, key, production resource, test, or build was changed or executed for this audit.

## 2. Confirmed call-site findings

### 2.1 Desktop artifact compiler accepts developer private-key material

File: `src/core/desktop/desktop-artifact-compiler.ts`

- `compileAndSignPackage` accepts `developerKeyPair: Ed25519KeyPair`.
- It passes `developerKeyPair.private_key_pem` directly to `RealCryptoEngine.signEd25519`.
- It embeds the supplied public key in the artifact manifest and self-verifies using that same supplied key.

**Risk:** Desktop compilation owns private-key handling and self-verification only proves consistency with the caller-supplied key; it does not establish that the key belongs to an independently trusted developer identity.

**Target:** Replace private-key parameters with an opaque developer signing-key reference and a provider operation. Verify against a separately established developer trust record. Keep signing unavailable in untrusted/browser contexts.

### 2.2 Desktop Mother Core bridge creates a platform signing identity locally

File: `src/core/desktop/mother-core-auth-bridge.ts`

- `MotherCoreSovereignServiceMock` generates a static Mother Core Ed25519 key pair at module/class initialization.
- Mock license issuance and trust-state operations sign payloads using the local private key.
- Licenses, revoked-device state, policies and related state are held in process-local collections.

**Risk:** A Desktop mock can appear to issue platform-authoritative licenses or trust decisions. A locally generated key cannot represent the production Mother Core authority.

**Target:** Keep this implementation explicitly demo/test-only. Production platform-issued entitlements and device trust statements must be signed by a server-side authority. Desktop receives public trust anchors and verifies signatures; it never receives the platform private key.

### 2.3 Installer packaging accepts a raw Mother Core private key

File: `src/core/desktop/desktop-installer-packaging.ts`

- `compileInstallerManifest` accepts `privateKeyPem: string` and signs an installer manifest.
- Device migration acknowledgement signing also accepts `motherCorePrivateKeyPem`.
- Verification uses a configured sovereign public key.

**Risk:** The packaging API exposes raw platform private-key material to a caller and does not enforce a provider-owned key boundary.

**Target:** Replace raw PEM parameters with a platform signing operation addressed by an opaque key reference. The private key must remain in the server-side provider/KMS boundary. Desktop and installer verification use a pinned, independently trusted public-key set.

### 2.4 Desktop workspace encryption key is derived from device identifier

File: `src/core/desktop/desktop-workspace-storage.ts`

- The workspace store is a process-local `Map`, despite comments describing encrypted local disk persistence.
- `getLocalMasterKey` derives its AES key by hashing a fixed prefix and `device_id_hash`.
- The derived value is passed to the legacy AES-GCM engine.

**Risk:** A device identifier/hash is not a secret. Anyone who can reproduce it can reproduce this key. In addition, the Map does not establish durable disk persistence.

**Target:** Use an OS-backed secure-storage adapter for a random device-local key, and a real encrypted file/database persistence adapter. Until native secure storage exists, classify this as simulation and never claim it protects production secrets.

### 2.5 Credential broker uses implicit global signing authority

File: `src/core/security/credential-broker-service.ts`

- Scoped capability grants and authorization decision records are signed through `RealCryptoEngine.signEd25519` without an explicit provider or key reference at the call site.
- The corresponding verification resolves by token key identifier through the legacy engine.
- Active grants, connectors, revocations and audit records are held in process-local Maps/arrays.

**Risk:** The caller cannot clearly state which authority/key purpose signs each object. In-memory grant state is not durable and cannot by itself support distributed workers, restart recovery, or consistent revocation.

**Target:** Inject a purpose-scoped signer/verifier interface and explicit key reference for capability grants and audit records. Move authoritative grant state, invocation counters and revocation checks to a durable server-side store with atomic consumption semantics.

### 2.6 Artifact trust signing and verification payloads do not match

File: `src/core/mother-core/artifact-trust-engine.ts`

- `signArtifactDigest` signs the string `contentDigest:certificationId`.
- `verifyArtifactSignature` verifies only `contentDigest` while using the signature generated over the longer string.

**Risk:** The signing and verification payload contracts are inconsistent. A valid signature produced by this method will not verify against the payload currently supplied to the verifier, assuming the crypto primitive behaves correctly.

**Target:** Define one canonical, versioned signing envelope that includes the digest, certification ID, signer purpose, algorithm and schema version. Both signer and verifier must serialize exactly the same envelope. Add a regression test proving positive and negative cases before migration.

### 2.7 CRL revocation state is browser-local and seeded with demo data

File: `src/core/mother-core/crl-revocation-service.ts`

- Revocation entries are stored in a Map and mirrored to browser `localStorage`.
- Initialization seeds a demo revocation entry.
- Local storage parsing silently accepts locally supplied records.

**Risk:** Browser storage is user-modifiable and cannot be the authoritative revocation source. Demo seed data can also contaminate product behavior or tests if the mock boundary is not explicit.

**Target:** Keep local revocation data as an untrusted cache only. Use a durable server-issued, signed, versioned revocation feed with expiry, anti-rollback protection and a pinned trust anchor. Separate demo fixtures from production initialization.

## 3. Updated component transition matrix

| Component | Current observed boundary | Required target |
|---|---|---|
| Desktop artifact compiler | Caller supplies private key pair | Developer Signing Adapter using opaque key reference |
| Desktop Mother Core bridge | Local mock creates platform key pair | Demo-only mock; production server-issued signed statements |
| Installer packaging | Raw platform private PEM parameter | Server-side platform signing provider |
| Desktop workspace storage | Identifier-derived key + Map | OS secure storage + durable encrypted local store |
| Credential broker | Implicit global signing key + in-memory grants | Purpose-scoped signer and durable atomic grant state |
| Artifact trust engine | Sign/verify payload mismatch | Canonical versioned signed envelope |
| CRL service | Browser Map/localStorage + demo seed | Signed durable revocation feed; local cache untrusted |

## 4. Required A15 implementation order update

1. Freeze the signing-envelope format and add tests for exact sign/verify payload equality.
2. Define provider-neutral interfaces for platform signing, developer signing, public verification, hashing and authenticated encryption.
3. Remove raw private-key parameters from Desktop and installer-facing APIs.
4. Quarantine all local Mother Core key generation and simulated license issuance behind explicit test/demo configuration.
5. Replace identifier-derived Desktop encryption keys with OS secure-storage-backed random keys when native Desktop infrastructure is available.
6. Move credential grants and CRL authority to durable server-side services in their respective execution tracks.
7. Preserve Ed25519 only as an explicit legacy compatibility profile; never silently reinterpret old signatures as another algorithm.

## 5. Evidence limits and verification status

- This note is based on targeted reads of the listed source files on the stated branch.
- It does not claim that every source file, test, fixture, dynamic import, generated file or indirect call path has been inspected.
- No local build, unit test, integration test, CI run, cryptographic interoperability test or production verification was performed.
- No code or runtime behavior was changed.
