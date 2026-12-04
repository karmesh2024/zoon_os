# ZOON TRACK A13 — Mother Core Component Lineage & Missing API Contract Register

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Read-only component/security findings and proposed contract register — no implementation authorized  
**Depends on:** A5 containment, A6–A12 design and source-trace reports

## 1. Executive findings

A13 follows the Console into its nested field-pilot component and the local engines/stores it invokes. It confirms that the Field Pilot Harness is a browser-side demonstration chain, not a production Mother Core → customer runtime transaction.

Critical findings from source inspection:

1. `FieldPilotHarness.tsx` keeps all execution progress, IDs, token, decision, and audit logs in React component state; uses fixed sample IDs and payload strings; and calls local static services.
2. `ConnectIntegrationStore`, `MotherCoreSovereignStore`, `DeveloperWorkspaceStore`, and `BusinessDomainStore` use process-memory Maps/arrays. They do not implement durable storage or cross-process consistency.
3. `RealCryptoEngine` has browser fallback paths that are not Ed25519/SHA-256/AES-GCM cryptography. The signature verifier fallback accepts any 64- or 128-character signature length as valid after its deterministic comparison fails. The AES browser fallback is Base64 encoding with fixed IV/tag placeholders, not authenticated encryption.
4. `SovereignDistributionService.publishRelease()` computes a signature-verification result but does not reject a release when that result is false; the release is still inserted into the in-memory registry and returns success.
5. `SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP()` receives `targetArtifactSha256` but does not compare it to a trusted digest in the signed token or artifact registry. The current token schema has no artifact content digest field.
6. `SignedEntitlementTokenService.verifySignedTokenLocally()` verifies against the public key carried by the token unless a trusted key is independently resolved. No production trust-anchor distribution/rotation/revocation API is established by this component path.
7. A12 says 32 sub-tabs; direct recount of the current `SUB_TABS` object yields **33**. The count should be corrected in the canonical matrix. The 11 center count is correct.

**Decision:** Do not expose the Field Pilot Harness as a production certification, signing, customer-consent, secret-vault, or runtime-authorization flow. Keep it isolated as a visibly labeled demo/test harness until a server-issued trust chain and real customer/runtime integration exist.

## 2. Scope and evidence

Read-only source inspection on this branch:

- `src/domains/mother-core/MotherCoreConsole.tsx`
- `src/domains/mother-core/FieldPilotHarness.tsx`
- `src/core/security/real-crypto-engine.ts`
- `src/core/mother-core/signed-entitlement-token-service.ts`
- `src/core/mother-core/sovereign-authority-engine.ts`
- `src/core/mother-core/sovereign-repository-service.ts`
- `src/core/mother-core/sovereign-distribution-service.ts`
- `src/core/mother-core/sovereign-data-ownership-contract.ts`
- `src/core/mother-core/sovereign-store-schema.ts`
- `src/tests/mother-core/sovereign-field-pipeline-certification.test.ts`

This report records code-level findings only. No test suite was executed as part of this inspection. A passing unit test, where one exists in the repository, would not by itself establish production key custody, real customer consent, durable persistence, secure runtime enforcement, or deployed API behavior.

## 3. Component lineage — Field Pilot Harness

### 3.1 Entry point and state ownership

`MotherCoreConsole.tsx` renders `<FieldPilotHarness />` under the Runtime → Pilot surface. The child component is a client component and owns:

- step number and busy state;
- fixed developer, product, version, artifact, customer organization, tenant, connection, and vault-reference IDs;
- locally generated artifact hash and signature strings;
- locally issued entitlement token;
- locally calculated PDP/PEP decision;
- local audit-log array.

These are React `useState` values. They are not fetched from a Mother Core server API and are not durable records.

### 3.2 Seven-step demonstration flow (actual code path)

| Step | UI claim | Actual implementation | Authority/persistence status |
|---|---|---|---|
| 1 — Build/sign artifact | Build artifact and Ed25519 sign | Hashes a fixed code string and calls `RealCryptoEngine.hashSha256/signEd25519` in the client component | No actual build artifact/package bytes; browser crypto fallback may be non-cryptographic; no developer identity proof |
| 2 — Issue entitlement | Mother Core issues signed token | Constructs a fixed payload in the browser and calls `SignedEntitlementTokenService.issueSignedToken` | No authenticated Mother Core API, operator authorization, server-issued token, or production key custody |
| 3 — Approve connection | Customer authorizes SAP and secrets remain in Vault | Constructs a fixed connection record and calls `ConnectIntegrationStore.saveConnection` | In-memory Map only; no customer owner authentication, approval workflow, vault API, or secret storage proof |
| 4 — Runtime PDP/PEP | Customer runtime authorizes execution | Calls `SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP` locally | In-process decision; not a deployed customer PEP or server-authoritative revocation check |
| 5 — Audit evidence | Field pilot evidence | Appends formatted strings to React state | Not a durable audit event, immutable ledger, signed evidence block, or server correlation ID |
| Reset | Reset pilot | Clears selected React state | No persistent test-run lifecycle or server record |

The source describes a 7-step chain in its comments and badges, but the rendered progress list and inspected interactive flow expose five visible stages. The implementation should not claim seven completed production stages.

### 3.3 Fixed demo identifiers

The component includes fixed sample values such as:

- `dev_zoon_pilot_99`
- `prod_procurement_auditor`
- `33333333-4444-4555-a666-777777777777`
- `cust_org_acme_corp`
- `tenant_main`
- `55555555-6666-4777-a888-999999999999`
- `cred_ref_vault_9901`

These are demo constants, not verified database identities, a real customer organization, an approved connection, or a secret-vault record. The displayed SAP endpoint and owner identities are also hardcoded sample content.

## 4. Component → engine → store lineage

| Component / engine | Current state or dependency | Actual boundary | Required future replacement |
|---|---|---|---|
| `FieldPilotHarness` | React state and fixed constants | Browser-local simulation | Separate Demo Mode; production flow calls authenticated APIs |
| `RealCryptoEngine` | Static in-memory key-pair Map and active key ID | Process-local key state; fallback cryptography | Server-only signing service backed by KMS/HSM, explicit key lifecycle, public trust-anchor distribution |
| `SignedEntitlementTokenService` | Calls local `RealCryptoEngine` | Token can be created locally; no server issuance authority | Server-issued signed token API with canonical resource, entitlement, expiry, key ID, issuer, audience, and revocation contract |
| `SovereignAuthorityEngine` | Local token verification and policy logic | In-process PDP/PEP decision | Versioned policy contract plus independently trusted key, artifact digest and revocation data |
| `MotherCoreSovereignStore` | Maps for companies, identities, licenses, entitlements, products, releases, artifacts, CRLs, telemetry and deployment bindings | Process-memory only | Durable server repository with transaction boundaries and scoped access |
| `DeveloperWorkspaceStore` | Drafts Map | Process-memory only | Developer-owned local workspace persistence or authorized workspace API, not Mother Core authority |
| `BusinessDomainStore` | Domain intent Map with zero-PII validation | Process-memory only | Business Domain repository; customer operational records remain in customer system |
| `ConnectIntegrationStore` | Connection Map with schema validation | Process-memory only; validates reference shape only | Server-side connection metadata API + secret broker/vault; customer owner consent separately recorded |
| `ScopedRevocationService` | Revocation Map | Process-memory only | Server-authoritative revocation ledger and signed distribution to runtime |
| `SovereignDistributionService` | Release Map | Process-memory only | Artifact/release registry, signature verification and publication transaction |

Schema validation and zero-PII checks are useful domain guardrails, but they do not create durable persistence, authenticated actors, tenant isolation, key custody, or API authorization.

## 5. Critical cryptographic findings

### 5.1 Ed25519 key generation and signing

In `real-crypto-engine.ts`:

- Key pairs are held in a static in-memory Map.
- If Node crypto key generation is unavailable or fails, the code constructs placeholder PEM strings from the key ID.
- If native signing is unavailable or fails, the code returns a deterministic hash-derived string doubled to 128 hex characters.
- The class is imported by a client-side component, so browser fallback behavior is part of the reachable code path.

**Required disposition:** browser code must never hold or generate Mother Core private signing keys. Production signing must be server-only, use a managed KMS/HSM boundary, reject fallback keys, and publish independently verifiable public trust anchors.

### 5.2 Signature verification fallback

The browser fallback first compares a deterministic value, but if that comparison fails it returns true for any signature whose length is 64 or 128 characters. This is not signature verification and can convert malformed/untrusted input into a successful verification result.

**Severity:** Critical. Do not use this fallback to authorize artifact publication, entitlement tokens, customer runtime execution, or revocation notices.

### 5.3 Hashing fallback

The browser fallback in `hashSha256()` is a repeated two-state integer hash, not SHA-256, despite returning a 64-character hexadecimal string. Length/format resemblance does not establish a cryptographic digest.

**Required disposition:** use a real cryptographic implementation over the exact artifact bytes, with algorithm and digest verified on the server or trusted build pipeline. Never label the fallback as SHA-256.

### 5.4 AES-GCM fallback

The browser fallback for `encryptAes256Gcm()` Base64-encodes plaintext, uses a fixed all-zero IV and authentication tag, and labels the output as AES-256-GCM. The fallback decryption path reverses the Base64 encoding.

**Severity:** Critical if treated as vault encryption. It is encoding, not encryption, and provides no authenticated confidentiality or integrity. Do not store secrets or credentials through this fallback.

### 5.5 Token trust-anchor gap

`verifySignedTokenLocally()` passes the token's own `mother_core_public_key_pem` into verification. The component does not establish an independent trust-anchor check in this flow. A public key embedded beside a signature is not, by itself, proof that the key belongs to Mother Core.

**Required disposition:** runtime must resolve `key_id` against a separately provisioned, authenticated trust-anchor set, validate key status/validity and rotation, and enforce revocation/expiry policy. Token issuer, audience, tenant, product, artifact digest and capability scope must be bound and verified.

## 6. Runtime authorization and artifact integrity gaps

### 6.1 Artifact digest is passed but not enforced

`SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP()` accepts `targetArtifactSha256`, but the inspected implementation does not compare it against a digest bound into the signed token or an authoritative artifact registry record. The token schema does not include a content digest field.

A matching artifact ID alone does not prove that the bytes being executed are the artifact that was approved and signed.

### 6.2 Revocation state is not authoritative

The local PDP/PEP path relies on local code and local data. The legacy CRL, scoped revocation ledger and sovereign stores are Maps. No authenticated, durable, freshness-bounded revocation API is established by the harness.

### 6.3 Customer consent is simulated

The connection record sets `created_by` and `approved_by` to fixed strings and immediately stores the record locally. There is no authenticated customer connection-owner action, verified consent event, or external vault confirmation.

### 6.4 Evidence is not audit

The audit log is an array of display strings held in React state. It can be reset and disappears with the component. It has no server actor, durable event ID, immutable append guarantee, signature, hash chain, or correlation with a real execution.

## 7. Additional distribution/revocation defect

`SovereignDistributionService.publishRelease()` calculates `isValidSignature` using `RealCryptoEngine.verifyEd25519()`, but the inspected method does not branch on that result before saving the release and returning success. A failed signature check therefore does not block publication in this implementation.

Also, `ScopedRevocationService.isRevoked()` iterates all stored notices without an active/revoked status field. The local ledger has no durable lifecycle, expiry, or server-authoritative status model.

**Required disposition:** publication must fail closed on failed signature verification and missing provenance; revocation records need explicit lifecycle, signer identity, scope validation, key trust and durable audit.

## 8. A12 navigation count correction

Directly counting the entries in `SUB_TABS` in `MotherCoreConsole.tsx`:

- 01 Identity: 2
- 02 Distribution: 4
- 03 Entitlements: 2
- 04 Artifacts: 3
- 05 Intelligence: 5
- 06 Runtime: 4
- 07 Data Governance: 4
- 08 Audit Evidence: 2
- 09 Security Emergency: 2
- 10 Commercial: 4
- 11 Timeline: 1

**Total: 33 sub-tabs, not 32.** A11 and A12 contain a count typo. The canonical screen matrix must be corrected to 33. This count does not include cross-cutting modals or the Field Pilot's internal stages.

## 9. Missing API and infrastructure contract register

| Priority | Contract family | Minimum requirements | Depends on |
|---|---|---|---|
| P0 | Signing/KMS | Server-only signing, KMS/HSM custody, key rotation/revocation, trusted public-key distribution, no fallback | A6–A8 operator authorization and deployment security |
| P0 | Artifact integrity | Actual byte digest, immutable artifact/version, publisher identity, signature verification, provenance, atomic publish | Developer artifact model |
| P0 | Entitlement issuance | Verified operator/system actor, issuer/audience, tenant/product/artifact binding, capabilities, expiry, idempotency, audit | Canonical identity/membership + operator policy |
| P0 | Runtime PDP/PEP | Trusted token keys, digest enforcement, entitlement scope, revocation freshness, fail-closed decision and audit correlation | Execution Data Plane contract |
| P0 | Revocation/CRL | Durable ledger, lifecycle, exact scope, signed updates, freshness/rollback protection, runtime distribution | Security operator permissions |
| P0 | Secret broker / Vault | Server-only secret custody, opaque references, customer-owner consent, rotation and access audit | Connect integration contract |
| P1 | Pilot orchestration | Real environment, participants, customer approvals, deployment binding, evidence lifecycle | Customer Data Plane and Runtime APIs |
| P1 | Audit evidence | Server-generated immutable events, actor, policy, resource, digest, timestamp, correlation ID | Mother Core audit service |
| P1 | Sovereign stores | Durable repositories, transaction boundaries, RLS/server authorization, data-domain ownership | Independent Zoon schema |
| P1 | Desktop/device identity | Device enrollment, key lifecycle, revocation, offline cache constraints | Desktop productization plan |

## 10. Preserve / replace / isolate decisions

| Existing component | Decision |
|---|---|
| Field Pilot visual flow and explanatory UI | Preserve as explicitly labeled demo only; no production claims |
| Pure schemas and domain validation | Review and selectively preserve; validation is not authorization |
| Local Maps/stores | Keep isolated for unit tests/demo fixtures only; never as production authority |
| Browser crypto fallback | Prohibit for security decisions; remove from production call graph in a separately approved implementation |
| Node native crypto implementation | May be retained only behind a server-only boundary after security review and KMS/key-custody design |
| Local token/PDP/PEP logic | Preserve as testable pure policy only after cryptographic trust and authoritative inputs are separated |
| A5 guards | Keep active until replacement server APIs independently pass security tests |
| Static demo IDs and simulated consent | Retain only in clearly labeled Demo Mode; never seed real production screens |

## 11. Explicit non-actions

- No source code, tests, UI, or service implementation changed.
- No SQL/DDL, migration, Supabase query, project, or RLS change.
- No secrets, environment variables, signing keys, or production configuration changed.
- No A5 guard removed.
- No demo data or legacy store deleted.
- No merge, deployment, or changes to `main` or the previous security branch.
- No tests/build/CI executed in this inspection.

## 12. Acceptance status and next step

| Area | Status |
|---|---|
| Field Pilot component data lineage | Inspected |
| Local store lineage | Inspected for the four sovereign stores and scoped distribution/revocation stores |
| Cryptographic fallback behavior | Critical source-level defects identified |
| Artifact signature enforcement | Publication fail-open defect identified |
| Artifact digest binding | Missing from current token/PDP path |
| Customer connection consent and Vault | Local simulation only |
| Durable audit evidence | Not established |
| Sub-tab count | Corrected to 33 |
| Production API implementation | Not authorized or performed |
| Tests/build/CI | Not run |

**Conclusion:** the Field Pilot is useful as a product-flow prototype, but it must not be certified or promoted as a production security chain. The next safe step is **A14 — Mother Core Security-Critical Contract Remediation Plan**, to define exact server-only crypto, artifact provenance, token trust, runtime enforcement, revocation and secret-broker contracts, with testable acceptance gates before any implementation approval.
