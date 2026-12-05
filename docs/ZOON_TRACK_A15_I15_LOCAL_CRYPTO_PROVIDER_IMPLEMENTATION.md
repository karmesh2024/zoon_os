# ZOON TRACK A15-I15 — Provider-Neutral Crypto Contract & Local Development Provider

**Date:** 2026-12-05  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline:** A15-I14 crypto/artifact trust audit  
**Implementation commits:**  
- `276cd6fe4fc73e96292d65a1ba806841c7010cd9` — provider-neutral contract  
- `cfc165a58a5e3b432a69c07dfdbd8b13272c4fb7` — local development provider  
- `0b2cd1a991d74d9cc1721ecda2777b13ad5b0fb7` — provider tests  
- `7eaeed052dce83bb1d332b07096aaf901a670c0f` — authenticate local key metadata before returning it  

## 1. Delivered

Added the initial provider-neutral cryptographic boundary:

- `src/core/security/crypto-provider-contract.ts`
- `src/core/security/local-development-crypto-provider.ts`
- `src/core/security/local-development-crypto-provider.test.ts`

The contract defines key purposes, environment labels, opaque key references, signature envelopes, authenticated ciphertext envelopes, and provider operations. It does not expose private key bytes.

The local provider uses real Node.js cryptography:
- ECDSA P-256 with SHA-256 for signing and verification;
- SHA-256 over exact byte input;
- AES-256-GCM with a fresh 12-byte nonce and authenticated context;
- encrypted PKCS#8 private-key material and encrypted symmetric key material on disk;
- scrypt-derived wrapping key from a local passphrase;
- restrictive directory/file modes (0700/0600 where supported);
- no implicit key creation when a referenced key is missing;
- key-purpose and environment checks;
- key metadata authenticated as AES-GCM additional authenticated data before it is returned.

## 2. Explicit local-only configuration

The provider is selected only when all required configuration is explicit:

```env
ZOON_CRYPTO_PROVIDER=local-development
ZOON_ENVIRONMENT=development
ZOON_LOCAL_CRYPTO_PASSPHRASE=<local-only passphrase, at least 16 characters>
# Optional absolute path; default is ~/.zoon/crypto
ZOON_LOCAL_CRYPTO_KEY_DIR=<absolute local directory>
```

The provider rejects:
- `NODE_ENV=production`;
- any provider other than `local-development`;
- missing/unsupported `ZOON_ENVIRONMENT`;
- missing or short passphrase;
- relative custom key-directory paths;
- missing, unreadable, mismatched, or unauthenticatable key records;
- wrong key purpose, wrong environment, unsupported algorithm, inactive key, invalid signature encoding, or invalid GCM authentication.

**No key was generated. No passphrase was created or stored. No `.env.local` or environment setting was changed.** The configuration above is documentation only; the user must create and protect the passphrase locally when ready.

## 3. Security boundaries and non-goals

- The provider is marked server-only and imports Node crypto/filesystem APIs.
- It is a development convenience, not an HSM/KMS equivalent. A developer controlling the machine and passphrase can access the local key material.
- The public key returned in the descriptor is verification material only. The private key is never returned by the provider API.
- Trust-anchor selection, issuer validation, artifact certification policy, entitlement authorization, revocation, and canonical payload construction remain domain-service responsibilities.
- The provider does not yet implement managed KMS/HSM adapters, trust-bundle distribution, durable key lifecycle metadata, key deprecation/revocation operations, backup/recovery automation, or provider migration.
- Existing `RealCryptoEngine`, browser placeholder signing, artifact trust, entitlement, CRL, vault, credential broker, and desktop callsites have **not** been migrated. The new provider is not wired into those legacy consumers yet; this is intentional until their callsites and data contracts are migrated together.

## 4. Tests authored

The new Jest suite covers:
1. real P-256 key generation and signature verification;
2. signature rejection after data tampering;
3. signing across a new provider instance using the persisted encrypted key;
4. wrong-purpose denial;
5. SHA-256 known-answer vector for `abc`;
6. AES-256-GCM round trip;
7. context mismatch denial;
8. ciphertext tampering denial;
9. missing key reference denial without implicit key replacement;
10. production environment denial;
11. confirmation that private PEM material is not stored in plaintext in the key record.

**Execution status:** tests were authored and committed but have not been run. No typecheck, lint, build, or full repository test suite was run. Do not treat these tests as passing.

## 5. Repository verification

- The three new source/test files were fetched back from the branch after commit and their contents were verified.
- Latest verified branch HEAD at this checkpoint: `7eaeed052dce83bb1d332b07096aaf901a670c0f`.
- Compared with `security/phase-1-identity-admin-isolation-2026-12-02`: **176 commits ahead, 0 behind**.
- GitHub Actions returned no workflow runs for the latest commit.
- No merge, deploy, SQL, migration, database, production, credential, or secret changes occurred.

## 6. Next required work

1. Perform a complete reference scan for every import/call of `RealCryptoEngine`, browser signing adapter, and all token/artifact/CRL consumers.
2. Build typed signing statements and trust-anchor resolution before wiring the provider into domain services.
3. Migrate artifact signing/verification to bind artifact ID, version, digest, and certification ID identically.
4. Migrate entitlement verification to an independently provisioned trust bundle; never trust a token-carried key.
5. Replace localStorage/Map revocation authority and pseudo execution tokens.
6. Add adversarial tests and run the targeted Jest suite, typecheck, lint, and build in the repository checkout.
7. Only then migrate or disable legacy consumers one bounded slice at a time.

**Gate status:** the first fail-closed provider foundation is now present on the Track A branch, but A15-I14 remediation is not complete and B0 remains OPEN. No production crypto or trust path should be considered fixed until the legacy callsites are migrated and tested.
