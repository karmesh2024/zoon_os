# ZOON TRACK A15-I1 ADDENDUM 2 — Desktop Signing Authority & Runtime Crypto Inventory

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only source inspection; implementation not authorized  
**Parent:** A15 provider-neutral crypto design and A15-I1 call-site inventory

## 1. Scope

This report records additional direct cryptographic call sites found in a focused inspection of 60 selected source/test paths from the 708 TypeScript/JavaScript files enumerated in the exact branch tree at commit `7c0900652f1509548b1a20c2878a394a3d122bb0`.

This is not an exhaustive scan of all 708 files. It covers the high-risk crypto, Mother Core, Desktop, developer artifact, runtime and related test paths selected by filename and known imports. A reproducible full-blob scan remains outstanding.

No code, tests, database, secrets, environment variables, branch merges or deployments were changed.

## 2. Additional high-risk findings

### A15-I1-F05 — Desktop shell bridge accepts a private developer key pair

File: `src/core/desktop/desktop-shell-bridge.ts`

Observed:
- imports `RealCryptoEngine` and `Ed25519KeyPair`;
- the bridge contract contains `developerKeyPair: Ed25519KeyPair`.

Impact:
- the Desktop shell boundary transports a structure containing private-key PEM;
- this expands the number of modules that can receive or retain developer signing authority.

Required redesign:
- Desktop may request a signing operation through an authenticated developer-owned signing workflow, or use a developer key held by an OS-backed local signing adapter when explicitly intended;
- never pass Mother Core issuer private keys through this bridge;
- the bridge must use typed key references and explicit signer identity, not serialize private-key-bearing key-pair objects.

### A15-I1-F06 — Desktop artifact compiler accepts private key material

File: `src/core/desktop/desktop-artifact-compiler.ts`

Observed:
- `CompileArtifactParams` includes `developerKeyPair: Ed25519KeyPair`;
- compiler signs a manifest using `params.developerKeyPair.private_key_pem`;
- it self-verifies using the same legacy engine.

Impact:
- compilation and signing are coupled;
- the compiler requires access to private key bytes;
- a build/packaging component can become a signing authority.

Required redesign:
- separate artifact compilation from artifact signing;
- compiler outputs exact immutable bytes and a canonical manifest;
- signing occurs via a separate developer signing provider with an explicit identity and authorization policy;
- Mother Core certification is a separate, server-only signing purpose.

### A15-I1-F07 — Desktop auth bridge creates and uses a Mother Core master signing key locally

File: `src/core/desktop/mother-core-auth-bridge.ts`

Observed:
- static `motherCoreKeyPair` is initialized with `RealCryptoEngine.generateEd25519KeyPair('mother_core_master_key_v1')`;
- methods sign payloads with `motherCoreKeyPair.private_key_pem`.

Impact:
- a Desktop-side bridge holds a key named as a Mother Core master key;
- if this code is bundled or executed in an untrusted Desktop context, it cannot represent the authoritative Mother Core issuer;
- local static process state is neither durable key custody nor a controlled issuer key ceremony.

Required redesign:
- Mother Core issuer keys must exist only in a server-side crypto provider;
- Desktop must verify server-issued signatures using independently provisioned public trust anchors;
- device-specific signing, if needed, must use a distinct device identity key and must never impersonate Mother Core.

### A15-I1-F08 — Installer packaging accepts raw private-key PEM strings

File: `src/core/desktop/desktop-installer-packaging.ts`

Observed:
- signing method accepts `privateKeyPem: string`;
- acknowledgement signing accepts `motherCorePrivateKeyPem: string`;
- Node crypto `sign('sha256', ...)` and `verify(...)` are used in the inspected lines.

Impact:
- raw private-key PEM is passed through packaging method parameters;
- the acknowledgement method explicitly accepts a Mother Core private key;
- packaging and platform authority are not cleanly separated.

Required redesign:
- installer packaging may create unsigned manifests and checksums;
- signing must occur behind a typed provider operation, and Mother Core signing must remain server-only;
- installer verification should use public certificates/trust anchors;
- avoid generic methods accepting arbitrary PEM strings.

### A15-I1-F09 — Desktop workspace key is derived from a device identifier hash

File: `src/core/desktop/desktop-workspace-storage.ts`

Observed:
- the local encryption key is derived from a string containing `device.device_id_hash` and a fixed version label;
- the derivation uses `RealCryptoEngine.hashSha256`;
- the result is used as an AES-256-GCM key.

Impact:
- a device identifier hash is not a secret or a hardware-protected key;
- source-visible deterministic derivation does not provide meaningful device-bound confidentiality;
- this code must not be treated as secure local secret storage.

Required redesign:
- use a native OS credential/keystore facility or a generated random device secret protected by such a facility;
- keep desktop local encryption separate from Mother Core signing and server KEKs;
- if the platform cannot protect a secret, classify local storage as untrusted and require revalidation.

### A15-I1-F10 — Desktop business runtime and client runtime use legacy crypto engine

Files:
- `src/core/desktop/desktop-business-runtime.ts`
- `src/core/mother-core/client-runtime-deployment-node.ts`
- `src/core/desktop/desktop-model-gateway.ts`

Observed:
- Desktop business runtime imports the engine for artifact signature verification and telemetry/evidence hashes;
- client runtime deployment node imports the engine for package checksum and tenant hash;
- Desktop model gateway imports the engine for telemetry hashing.

Impact:
- a single server-oriented static engine is used for both private signing and public verification/hash utility needs across Desktop and runtime modules;
- these components become coupled to the legacy implementation and its fallback behavior even when they need only public verification or a standard hash.

Required redesign:
- split portable `Sha256Hasher` and `PublicSignatureVerifier` from server-only `CryptoProvider`;
- do not bundle server key-management code into Desktop;
- ensure runtime verifies against trusted public keys and exact immutable artifact bytes.

### A15-I1-F11 — Constitutional runtime contains a signature-shaped placeholder

File: `src/core/mother-core/zoon-os-constitutional-runtime-contract.ts`

Observed:
- a value is assembled as `SOVEREIGN_ED25519_SIG_<hash-prefix>`.

Impact:
- this value is not demonstrated to be a cryptographic signature;
- a signature-shaped string may be mistaken for proof of issuer authority if it flows into a verification or evidence path.

Required redesign:
- represent unsigned/simulated evidence with an explicit simulation type that cannot satisfy production verification;
- production signed evidence must be generated only by the approved provider and verifiable from a trusted key reference.

## 3. Updated architectural separation

A15 must define four independent surfaces:

| Surface | Permitted operations | Must never receive |
|---|---|---|
| Server Crypto Provider | private-key sign, key lifecycle, envelope encryption/decryption | untrusted client authority claims |
| Public Signature Verifier | verify signature, resolve trusted public key, verify signed envelope | private keys, KMS credentials |
| Developer Signing Adapter | sign developer-owned artifacts under developer identity and policy | Mother Core issuer key |
| Desktop Secure Storage Adapter | protect per-device local secrets using native OS facility | Mother Core master/CA signing keys |

Device identity is not Mother Core identity. Developer identity is not platform issuer identity. Artifact signing is not entitlement signing. These purposes must have distinct keys and authorization policies.

## 4. Revised migration order

1. Remove Mother Core private-key generation and signing from Desktop modules.
2. Remove raw private-key PEM and `Ed25519KeyPair` from Desktop bridge/compiler/installer contracts.
3. Separate artifact compilation, developer signing and Mother Core certification.
4. Replace Desktop imports of `RealCryptoEngine` with public verifier and standard hash interfaces.
5. Rework Desktop local encryption around OS-backed secure storage, or classify it as untrusted cache.
6. Replace signature-shaped placeholders with explicit simulation-only types.
7. Keep device signing keys distinct from platform issuer keys and protect them using a separate device-key lifecycle.

## 5. Remaining scan gap

The 708-file tree was enumerated, and 60 selected source/test paths were inspected in focused batches. The following are still required before declaring A15-I1 complete:
- full repository-wide text scan of all source blobs at the exact branch commit;
- scan of JSON/JSONC/YAML configuration, scripts and documentation for embedded key material, provider SDK imports and signing commands;
- inspect all direct and indirect callers of Desktop bridge/compiler/installer signing methods;
- inspect all uses of the placeholder `SOVEREIGN_ED25519_SIG_` and `DEV_MODE_UNSIGNED_LOCAL_PLACEHOLDER`;
- inspect tests that intentionally depend on fake crypto fallbacks and separate them from production acceptance tests;
- record a reproducible complete scan with exact commit, commands and results.

## 6. Explicit non-goals

No source edits, key generation, tests/build, database operations, environment changes, KMS/HSM provisioning, production changes, merge or deployment were performed.

**Conclusion:** Desktop is a separate signing-authority boundary, not a trusted extension of Mother Core. Mother Core private keys must never live in Desktop. Artifact compilation, developer signing, platform certification, runtime verification and device-local encryption must become separate components with separate identities and key purposes.
