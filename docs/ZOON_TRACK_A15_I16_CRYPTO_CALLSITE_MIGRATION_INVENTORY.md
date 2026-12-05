# ZOON TRACK A15-I16 — Cryptographic Callsite Migration Inventory

**Date:** 2026-12-05  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inventory baseline:** `e800c1ed202d022825bcd3caf72c5c465ed54a6c`  
**Follow-up compatibility commits:** `587d5c4b2e98fc081763f9a5625c933f0cd77e30`, `2213470a0d77efec7c9ca4703eb95a90eebe19fc`, `aefd72580fe47f268b9892e540ba532a3d503c36`, `11a978a5350d4f2c765a6a8cedf5aa10b5f73755`  
**Change class:** Inventory and crypto-contract compatibility correction. No legacy consumer was migrated in this pass.

## 1. Executive result

The new local development provider must speak the algorithm already used by the legacy artifact and entitlement ecosystem. The initial provider draft used ECDSA P-256, while the existing consumers and package contracts declare Ed25519. Wiring those together would have caused algorithm incompatibility or encouraged unsafe adapter/fallback behavior.

The provider contract and local provider were therefore corrected to use **real Node.js Ed25519** for signing and verification. AES-256-GCM and SHA-256 remain unchanged. The provider still exposes opaque key references and never returns private key material.

This correction only aligns the algorithm. It does **not** make legacy artifacts, tokens, trust roots, revocation, or execution authorization safe. Legacy callsites remain unmigrated.

## 2. Current cryptographic callsite map

### A. Core primitive and local secret storage

| File | Current dependency/use | Migration requirement |
|---|---|---|
| `src/core/security/real-crypto-engine.ts` | Legacy Ed25519, SHA-256, AES-GCM and key-pair API; contains permissive fallback behavior identified in A15-I14 | Replace as the single legacy primitive boundary only after every consumer has moved; remove fake fallback behavior and caller-supplied private PEM |
| `src/core/security/browser-crypto-adapter.ts` | Browser developer-mode signature placeholder; dynamically imports server engine in Node and falls back to simulated signature | Browser must never create a certification signature; keep only a distinctly typed non-authoritative preview or remove |
| `src/core/security/secret-vault-engine.ts` | Calls legacy AES encrypt/decrypt; process-local Map stores payload and key material together | Move to provider envelope and separate key reference; durable secret metadata belongs in independent Zoon backend |
| `src/core/security/credential-broker-service.ts` | Hash/sign/verify grant payloads; uses SecretVault; seeded connector, caller-asserted approval, local Map grant state | Rebuild around verified ExecutionContext, customer consent, provider-backed signing, durable atomic grant use and real allowlisted connector adapters |
| `src/core/security/credential-proxy-integration.ts` | Creates session ID using Math.random | Replace security-sensitive identifiers with cryptographic random IDs; ensure session ownership and scoped grant checks |

### B. Mother Core artifact and license trust

| File | Current dependency/use | Migration requirement |
|---|---|---|
| `src/core/mother-core/artifact-trust-engine.ts` | Signs/verifies certification digest using RealCryptoEngine; signing/verification payload mismatch | Canonical versioned statement; bind artifact ID/version/digest/certification ID/issuer/key purpose; sign and verify identical bytes |
| `src/core/mother-core/signed-entitlement-token-service.ts` | Signs and verifies entitlement token; currently token includes a public-key field | Resolve issuer key from independently pinned Mother Core trust bundle; never trust a key embedded in token |
| `src/core/mother-core/crl-revocation-service.ts` | Local Map/localStorage revocation authority | Replace with signed durable monotonic revocation feed and rollback/freshness policy |
| `src/core/mother-core/runtime-enforcement-gate.ts` | Calls local CRL and issues pseudo execution token | Bind decision/token to verified subject, tenant/project, artifact digest, entitlement, capability, policy version and revocation snapshot |
| `src/core/mother-core/client-runtime-deployment-node.ts` | Uses legacy hash for package check; does not verify certification signature before install | Verify exact package bytes against pinned certification chain and require entitlement/revocation evidence |
| `src/core/mother-core/entitlement-enforcement-boundary.ts` | Entitlement evaluation boundary; must be connected to signed authoritative entitlement data | Do not treat plain contract objects as issuer proof; bind server-verified identity and scope |

### C. Desktop and developer artifact lifecycle

| File | Current dependency/use | Migration requirement |
|---|---|---|
| `src/core/desktop/desktop-artifact-compiler.ts` | Uses RealCryptoEngine Ed25519 to sign package manifest and self-verify | Sign exact canonical manifest bytes through server-side Mother Core; local desktop key must not impersonate platform issuer |
| `src/core/desktop/desktop-artifact-lifecycle.ts` | Verifies package signature and keeps local CRL Set | Use pinned trust bundle and verified revocation snapshot; local Set is cache only |
| `src/core/desktop/desktop-entitlement-cache.ts` | Verifies Ed25519 token; derives cache encryption key from hard-coded source literal; Map cache | Use pinned trust bundle; encrypt local cache with OS-protected local key/provider; persist and bind cache to device/user/product |
| `src/core/developer-platform/artifact-lifecycle-governance.ts` | Hashes artifacts, accepts caller-provided developer key pair or active local key, signs developer and certification payloads | Developer signature and Mother Core certification must be distinct issuer roles; use opaque key refs; no caller-supplied private key or process-local active root |
| `src/core/developer-platform/developer-artifact-validator.ts` | Validates content hash and Ed25519 signature through legacy engine | Verify exact bytes and trusted developer key ID from signed registry; digest must match package bytes |
| `src/core/developer-platform/developer-entitlement-gate.ts` | Contains DEV_MODE unsigned placeholder signature | Placeholder must never pass a production publication/install/runtime boundary; model explicit non-production state |
| `src/core/developer-platform/developer-artifact-publisher.ts` | Publishes registry record; imports legacy crypto types | Audit and remove unused or indirect private-key dependencies; publishing requires Mother Core certification |
| `src/core/extension/developer-trust.ts` | Separate HMAC-based provenance verification and process-local public-key Map | Reconcile with the central trust bundle and key lifecycle; avoid a second independent trust root |

### D. Other signed entitlement paths

| File | Current dependency/use | Migration requirement |
|---|---|---|
| `src/core/security/entitlement-resource-engine.ts` | Issues/verifies Ed25519 entitlement snapshots; process-local revocation version Map | Provider-backed signing, pinned issuer key, durable revocation version and canonical payload |
| `src/services/mother-core/mc-artifact-service.ts` | Creates a `sovereign_sig_...` UUID-shaped value, not a cryptographic signature | Must not label generated IDs as signatures; publish only after actual certification service returns a signature envelope |
| `src/services/mother-core/mc-revocation-service.ts` | Creates `actor_signature` as UUID-shaped text | Must be a real signed event bound to verified actor and revocation payload |
| `src/services/mother-core/mc-runtime-service.ts` | Creates `sovereign_ticket_signature` as UUID-shaped text | Replace with actual server-issued, audience-bound runtime authorization or leave null/deny |
| `src/services/mother-core/mc-release-service.ts` | Generates release IDs; no cryptographic signing found in inspected source | Ensure release activation is gated by the canonical artifact certification and entitlement boundary |

## 3. Algorithm and data-contract compatibility correction

Updated:
- `src/core/security/crypto-provider-contract.ts`
- `src/core/security/local-development-crypto-provider.ts`
- `src/core/security/local-development-crypto-provider.test.ts`

The signature algorithm identifier is now `ED25519_BASE64`. The local provider now uses:
- `generateKeyPairSync("ed25519")`;
- `cryptoSign(null, data, privateKey)`;
- `cryptoVerify(null, data, publicKey, signatureBytes)`.

The previous ECDSA P-256 implementation has been replaced. The contract test now asserts the Ed25519 algorithm identifier. The provider continues to use AES-256-GCM for encryption and SHA-256 for digesting exact bytes.

**Important:** This is not a migration of the legacy `RealCryptoEngine` API. The envelope format is new and must be adapted deliberately by each domain service. Do not reinterpret existing hex signatures as Base64 or vice versa.

## 4. Required migration order

1. **Freeze legacy trust-sensitive writes:** keep artifact publication, entitlement issuance, customer runtime and connector execution unavailable wherever the current fail-closed routes already contain them. Do not create new signatures with the legacy fallback engine.
2. **Define canonical statements:** one byte-level versioned format for developer artifact signatures, Mother Core certification, entitlement tokens, revocation events, and runtime authorization.
3. **Build trust-bundle resolver:** independently pinned issuer keys, purpose, key ID, validity, status, issuer, audience and revocation version.
4. **Migrate Mother Core artifact certification:** sign/verify identical canonical payload; invalid or unknown key denies; publication branches on verification result.
5. **Migrate entitlement and revocation:** issuer-pinned token verification; signed monotonic revocation feed; no localStorage/Map authority.
6. **Migrate Desktop:** install-time signature and digest verification; local entitlement cache uses OS-protected key storage or explicit local provider; no hard-coded key derivation.
7. **Migrate developer package signing:** developer key identity is distinct from Mother Core issuer; no caller-supplied private PEM.
8. **Migrate credential broker and secret vault:** verified execution context, consent and durable atomic grants; no fixture credentials or mock dispatch.
9. **Retire RealCryptoEngine:** only after a repository-wide import/callsite scan proves there are no remaining authoritative consumers.
10. **Run adversarial validation:** targeted tests, full typecheck/build, two-tenant integration and offline/rotation/revocation cases.

## 5. Acceptance gates

- No fake signature, fake hash, Base64-as-encryption, or length-only signature acceptance.
- No private key PEM passed through application/domain APIs.
- No token-supplied key accepted as a trust anchor.
- No local Map/localStorage as authoritative revocation, entitlement, key registry, or grant-consumption state.
- No UUID-shaped strings labelled as signatures.
- No desktop install based only on a hash supplied by the package.
- No developer key used as Mother Core issuer key.
- Exact canonical bytes are identical at signing and verification.
- Unknown, revoked, expired, wrong-purpose or wrong-audience keys deny.
- All relevant routes remain fail-closed until tests pass.

## 6. Verification and limits

- Inventory was built from direct source reads at baseline `e800c1ed202d022825bcd3caf72c5c465ed54a6c`, focusing on security, Mother Core, desktop, developer-platform, extension and Mother Core service paths.
- The algorithm compatibility correction was committed after that baseline in the three implementation commits listed above.
- No legacy consumer was wired to the new provider.
- No tests, typecheck, lint, or build were run.
- No SQL/migration, database, environment variable, secret, credential, production resource, merge, or deployment was changed.
- This is a bounded inventory of identified paths, not proof that every callsite in the entire repository has been found. A final retirement gate must repeat a repository-wide search from a local checkout.

**Gate result:** A15-I16 inventory is documented. The new local provider is now algorithm-compatible with the Ed25519 trust ecosystem at the primitive level, but the new envelope and legacy APIs remain separate. A15-I14 remediation is still incomplete and B0 remains OPEN.
