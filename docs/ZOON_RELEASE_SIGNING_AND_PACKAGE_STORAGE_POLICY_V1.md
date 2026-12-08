# ZOON — Release Signing and Private Package Storage Policy v1

**Status:** Architecture decision for DEV-DB-01; design only  
**Branch:** security/track-a-zoon-independent-identity-2026-12-04  
**Scope:** Publisher attestation, platform certification separation, signing-key lifecycle and immutable package storage  
**No keys, buckets, secrets or database objects are created by this document.**

## 1. Core decision: three independent trust events

Do not collapse release integrity, platform certification and customer acceptance.

1. **ZOON Publisher Attestation Signature** proves that a specific package/manifest digest was admitted and signed by the trusted ZOON publisher pipeline. It is a cryptographic provenance/integrity statement, not a quality or security certification.
2. **Mother Core Certification Decision** records that an authorized ZOON reviewer/process assessed the exact release ID and digest against a versioned certification profile. It is a platform governance decision, not a developer signature.
3. **Customer Acceptance** records that a customer authority accepted the exact certified release, terms and configuration for a specific installation. It is not implied by a listing or a subscription.

Developer authorship/publishing authority is proven by verified human identity, active Developer Organization membership, project scope where applicable, and exact publish permission. The platform attestation key is not a substitute for this authorization.

## 2. Signing key ownership and custody

### 2.1 Ownership

- Publisher attestation keys are controlled by ZOON Platform.
- Private keys never belong in developer browser code, public client bundles, source control, database rows, package manifests or logs.
- A developer-supplied signature, if introduced in a later version, is a separate optional attestation with a separate trust policy. It must not replace ZOON publisher attestation.
- The database stores only public verification metadata and a key identifier reference.

### 2.2 Provider-neutral signing interface

Define a server-only abstraction:

- `sign(payload, keyId) → signature`
- `getPublicKey(keyId) → publicKey`
- `getKeyStatus(keyId) → status`

Implementations:
- **Development adapter:** an Ed25519 private key injected as a server-only deployment secret for a non-production environment. It must be distinct per environment, never committed, never exposed to client code, and never reused for production.
- **Production adapter:** a managed KMS/HSM or equivalent protected signing provider. The publisher service calls the provider; private key material is non-exportable where supported.
- Application code depends only on the interface, so moving from the development adapter to KMS/HSM does not require changing Artifact/Release schema or business logic.

Do not generate or configure a real signing key until the deployment secret boundary and the first key-rotation/recovery procedure are documented.

### 2.3 Public-key registry

Proposed future platform-owned table: `platform.signing_keys`.

Minimum fields:
- `key_id` stable primary key.
- `purpose` fixed to `ZOON_PUBLISHER_ATTESTATION` for this key family.
- `algorithm` fixed to `Ed25519`.
- `public_key` exactly 32 bytes.
- `status`: ACTIVE, RETIRING, REVOKED.
- `valid_from`, `valid_until`.
- `created_at`, `rotated_from_key_id`, `revoked_at`, `revocation_reason`.

No private key column. Only one key may be ACTIVE for a purpose at a time. RETIRING keys verify historical signatures but cannot sign new releases. REVOKED keys cannot be used for new signing; affected releases are quarantined or re-evaluated according to incident policy, never silently rewritten.

The signing-key registry belongs to the Platform Trust domain, not Developer. It is a later platform migration, not part of DEV-DB-01.

### 2.4 Key rotation and recovery

- Create a new key and publish its public key before switching the active signer.
- Sign new releases with the new key ID.
- Keep the old public key for historical verification.
- Revoke a key only through an authorized, audited platform action.
- On suspected compromise: stop signing, revoke/quarantine, assess every release signed by the key, issue replacement releases with new IDs/versions where needed, and notify affected installations according to policy.
- Backup/recovery must preserve the ability to verify historical releases even if private signing material is unavailable.
- Never restore a compromised private key merely to preserve continuity.

## 3. Canonical signature contract

Before signing:
1. Validate the release manifest against a pinned schema version.
2. Canonicalize JSON using RFC 8785 JCS.
3. Compute SHA-256 over canonical manifest bytes.
4. Compute SHA-256 over exact package bytes.
5. Allocate the release UUID and immutable version.
6. Construct a domain-separated, length-delimited binary payload. Do not concatenate ambiguous variable-length strings.

Logical fields covered:
- domain: `ZOON-ARTIFACT-RELEASE-V1`
- artifact UUID
- release UUID
- artifact kind
- SemVer version
- manifest SHA-256 bytes
- package SHA-256 bytes

The exact binary encoding and test vectors must be frozen in the publisher contract before production signing. The signature stored in `developer.artifact_releases` is the ZOON Publisher Attestation Signature.

Verification must happen:
- before release insert;
- before certification;
- before package download/delivery;
- during periodic integrity audit where required.

Any changed artifact ID, release ID, version, manifest or package bytes must fail verification.

## 4. Package storage decision

### 4.1 Initial target

Use a **private package bucket in the independent ZOON Supabase project** as the first storage adapter, subject to project quota/retention review. Do not use Remony Storage. Do not expose the bucket publicly.

Suggested bucket identity: `zoon-artifact-packages` (private).

Object key is content-addressed and provider-neutral, for example:

`releases/sha256/<lowercase-package-digest>`

The database stores only the opaque object key in `package_storage_key`, never a public URL or signed URL.

### 4.2 Write/read rules

- Only the trusted server-side publisher/storage adapter can upload packages.
- Upload is create-only (`upsert=false`); an existing digest key is verified, not overwritten.
- After upload, read back the exact bytes or provider checksum and verify SHA-256 before release admission.
- Before delivery, verify digest again; issue a short-lived signed download URL only after server-side checks of listing/certification policy, entitlement, installation scope and caller permission.
- Never give a developer a customer installation credential or a customer-facing permanent package URL.
- A release package is retained while referenced by any release, certification evidence, installation or audit retention policy. Revocation does not delete the package.
- Package deletion is a separate controlled retention operation after reference checks and audit; never cascade-delete a package because an Artifact row is archived.

Content-addressed names and create-only writes reduce accidental replacement. Digest verification remains mandatory because storage administrators or privileged credentials may still alter objects.

### 4.3 Storage integrity and recovery

- Record package byte size and media/content type in a later package metadata extension if required.
- Keep package storage private and separate from user-uploaded knowledge documents.
- Backup database and package objects as separate but coordinated recovery assets.
- Restore verification must recompute package digests and compare them with immutable release rows.
- If an object is missing or its digest differs, mark the release unavailable/quarantined through platform governance; do not mutate its digest or signature.
- Define retention, deletion and legal hold rules before customer production data or paid distribution.

## 5. Publisher transaction sequence

1. Resolve authenticated human subject from ZOON Auth.
2. Resolve canonical identity, active Developer Organization membership and required project scope.
3. Check exact permission to create/publish the selected Artifact kind.
4. Load only developer-owned draft sources; reject customer tenant IDs, secrets, customer connection IDs and runtime grants in manifest.
5. Validate typed component/capability/employee schemas and dependency closure.
6. Resolve every dependency to exact release ID and digest; reject cycles, untrusted/revoked dependencies and moving ranges in the final lock.
7. Build package in controlled sandbox; collect provenance and test evidence references.
8. Upload package to private content-addressed storage using create-only semantics.
9. Verify stored package digest and canonical manifest digest.
10. Ask the active ZOON Publisher Signer to sign the exact domain-separated payload.
11. In a database transaction, insert immutable Artifact Release and its release metadata; enforce unique artifact/version and release sequence. If insertion fails, leave the uploaded object for safe idempotent retry or later orphan cleanup; never overwrite a different digest.
12. Submit the exact release ID/digest for Mother Core certification as a separate workflow.

A package uploaded but not committed as a release is an orphan candidate, not a published release. Cleanup must be delayed, reference-aware and audited.

## 6. Failure and idempotency rules

- Same artifact + same version + same manifest/package digest: return the existing release result only if every signed field matches exactly; otherwise reject as a conflict.
- Same artifact + same version + different digest: reject; never overwrite.
- Storage upload timeout: query by content-addressed key and verify bytes before retry.
- Signing timeout: do not insert an unsigned release; retry only with the same deterministic payload.
- DB transaction failure after upload: retain object for retry/reconciliation; do not claim publication succeeded.
- Unknown/revoked signing key: fail closed.
- Certification rejection does not mutate or delete the signed release.
- Registry unlisting/revocation does not rewrite historical release records.

## 7. Boundaries and future migration placement

| Concern | Owner | Future location |
|---|---|---|
| Release signature and key ID reference | Release record | developer.artifact_releases |
| Public verification keys and key lifecycle | ZOON Platform Trust | platform.signing_keys |
| Private signing key | Protected key provider | Never PostgreSQL |
| Package bytes | ZOON private object storage | Private Storage bucket/object store |
| Package locator/digest | Release record | developer.artifact_releases |
| Certification decision | Mother Core | platform.certification_* |
| Customer acceptance | Customer | customer.installation_acceptances |
| Customer grants | Customer Connect | connect.* |

## 8. Required tests

- Development and production keys are distinct.
- Private key never appears in source bundles, DB rows, logs, API responses or build artifacts.
- Signature verifies only against the registered public key and exact signed payload.
- Unknown, expired or revoked key fails closed.
- Key rotation preserves historical verification and prevents old key from signing new releases.
- Content-addressed upload cannot overwrite an existing different object.
- Uploaded bytes are re-hashed before release insert.
- Download is denied without server-side entitlement/installation policy checks.
- Tampered/missing package is detected and quarantined; release row remains unchanged.
- DB transaction failure after upload is recoverable and idempotent.
- Orphan cleanup never deletes referenced packages.

## 9. Status

- Publisher signature semantics: **decided** — ZOON Publisher Attestation, distinct from developer authority and Mother Core certification.
- Provider-neutral signer interface: **decided**.
- Low-cost development path: **server-only environment secret adapter**, no paid KMS dependency required during early development.
- Production migration path: **KMS/HSM adapter**, no schema redesign.
- Initial package storage target: **private bucket in independent ZOON Supabase project**, content-addressed, create-only, digest verified.
- Public-key registry: **designed, not created**.
- Bucket: **not created**.
- Key: **not generated or configured**.
- No secrets, tables, buckets, migrations or live settings changed.
