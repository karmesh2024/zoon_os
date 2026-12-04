# ZOON TRACK A15-I1 — Artifact Trust to Runtime Enforcement Gap Audit

**Status:** Targeted source audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Mother Core PDP/PEP, offline runtime gate, artifact trust engine, distribution publishing, Developer artifact lifecycle, and Desktop customer installation/execution.

## 1. Executive finding

The repository contains multiple trust and lifecycle components, but the inspected paths do not yet form one consistent, production-enforceable chain from signed bytes to authorized execution.

The highest-priority confirmed defect is in `SovereignDistributionService.publishRelease()`: it calculates whether the signature is valid, but does not use that result to block publication. The release is stored and success is returned regardless of signature validity (provided the developer/product are not revoked).

A second critical gap is in `SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP()`: the API receives `targetArtifactSha256`, but the inspected evaluator never compares it with a trusted artifact digest. It binds the entitlement to artifact ID and checks requested capability, but not the actual package digest.

The Desktop path also mixes installation checks and execution checks that are not yet sufficient to prove production enforcement.

No source code, database, secrets, environment, keys or production state were changed. No tests/build/CI were run.

## 2. Confirmed findings

### 2.1 P0 — Distribution publication ignores failed signature verification

File: `src/core/mother-core/sovereign-distribution-service.ts`, `publishRelease()`

Observed sequence:
1. Checks developer revocation.
2. Checks product revocation.
3. Calls `RealCryptoEngine.verifyEd25519(...)` and stores the result in `isValidSignature`.
4. Does not branch on `isValidSignature`.
5. Stores the release and returns `success: true`.

**Impact:** An invalid or unverifiable release signature does not prevent the inspected publication method from registering the release.

**Required behavior:** Fail closed before persistence. A failed signature, missing trusted key, unsupported algorithm, digest mismatch, revoked signer, or unavailable crypto provider must return a typed denial and leave no published record. The publishing service must verify against an independently trusted issuer/developer key registry, not an implicit active key.

### 2.2 P0 — PDP/PEP accepts a target digest but does not bind it to the entitlement/artifact

File: `src/core/mother-core/sovereign-authority-engine.ts`, `evaluateRuntimeAccessPDPPEP()`

The method accepts `targetArtifactSha256`, but the inspected method never reads it. The entitlement payload is checked for artifact ID and capability membership, but no trusted artifact record/digest comparison occurs in this evaluator.

**Impact:** This decision function cannot, by itself, prove that the bytes being executed are the exact bytes authorized by the entitlement. An artifact ID match is not a substitute for content integrity.

**Required behavior:** Resolve a trusted artifact/certification record by immutable artifact ID + version + digest; recompute the digest from exact package bytes at the enforcement boundary; bind the entitlement to that digest (or to an immutable certification ID whose trusted record binds the digest); reject missing or mismatched values.

### 2.3 P0 — Artifact signing and verification payload mismatch

File: `src/core/mother-core/artifact-trust-engine.ts`, `ZoonMotherCoreSigningService`

- Signing uses `contentDigest:certificationId`.
- The verification method passes only `contentDigest` to the crypto verifier.

**Impact:** Sign and verify are not using the same signed message. This can cause valid signatures to fail verification, or create pressure for unsafe fallback logic.

**Required behavior:** Define one canonical, versioned signed envelope. Both signing and verification must serialize and verify the exact same fields, including certification ID, digest, algorithm, issuer, and format version.

### 2.4 P1 — Offline runtime policy can treat suspended commercial state as grace-eligible

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`, `OfflineClientRuntimeEnforcementContract.evaluateExecution()`

- Computes grace using `currentClientTime <= validUntil + gracePeriod`.
- Denies non-active commercial state only when outside grace.
- The inspected condition does not distinguish EXPIRED from SUSPENDED.

**Impact:** A suspended token may pass the same grace branch intended for offline expiry, depending on token values. Suspension and expiry are different commercial/security events and should not share implicit grace semantics.

**Required behavior:** Define a state-specific policy. Offline grace may be considered for an otherwise valid entitlement whose renewal check is unavailable, but explicit suspension, cancellation, fraud hold, or security revocation must deny immediately unless a separately approved policy explicitly says otherwise.

### 2.5 P1 — Runtime version comparison uses string ordering

File: `src/core/mother-core/sovereign-distribution-runtime-contract.ts`

The inspected compatibility expression compares version strings with `>=`.

**Impact:** Lexicographic string ordering is not semantic-version ordering (for example, versions with multi-digit components can compare incorrectly).

**Required behavior:** Parse and validate a defined version scheme and use a tested semantic-version comparator. Reject malformed or unsupported version strings.

### 2.6 P1 — Desktop installation does not establish a durable, server-authoritative install record

File: `src/core/desktop/desktop-business-runtime.ts`, `CustomerArtifactInstaller.installArtifact()`

- Verifies package signature through `DesktopArtifactCompiler`.
- Checks a local CRL set.
- Writes installation state to a process-local Map.
- Does not, in this method, establish customer entitlement, tenant binding, deployment approval, or durable installation evidence.

**Impact:** The method proves only the local checks visible in this function. It does not establish a complete authorized customer installation lifecycle.

**Required behavior:** Installation must consume a verified certification/trust result, customer-owner approval where required, tenant/product binding, deployment entitlement, and a durable server-authoritative install record. Local cache may mirror but cannot be the sole authority.

### 2.7 P1 — Desktop execution uses a hard-coded capability for the Mother Core gate

File: `src/core/desktop/desktop-business-runtime.ts`, `CustomerRuntimeEnforcementPipeline.executeRuntimePipeline()`

- Calls `MotherCoreAuthBridge.evaluateCapabilityAccess()` with `capability: 'business_chat'`.
- The request separately carries `requested_capability`.
- The inspected flow later checks user allowed domains, but does not visibly pass the actual requested capability to the Mother Core gate.

**Impact:** The authorization gate may evaluate a generic base capability rather than the capability the operation is actually requesting.

**Required behavior:** The exact requested capability must flow end-to-end through policy evaluation, entitlement checks, domain policy, connection authorization and audit evidence. No hard-coded substitute may authorize a different operation.

### 2.8 P1 — Desktop runtime success path records evidence without visible artifact digest revalidation

File: `src/core/desktop/desktop-business-runtime.ts`

The inspected execution pipeline checks device entitlement gate, installation status and user domain membership, then records `EXECUTED_SUCCESS`. It does not visibly re-hash the installed artifact or re-check its certification/revocation snapshot at execution time.

**Impact:** A successful install-time check and mutable local installation record are not sufficient proof that the bytes currently loaded are still the authorized bytes or that trust has not since been revoked.

**Required behavior:** Before execution, bind the installation to an immutable package digest and verify the loaded package against that digest; evaluate current signed revocation/trust state subject to a documented offline freshness policy.

### 2.9 P1 — Artifact lifecycle state machine issues a Mother Core signature but does not visibly validate developer signature cryptographically before publication

File: `src/core/developer-platform/artifact-lifecycle-governance.ts`

At transition from SIGNED to PUBLISHED, the inspected code checks that a developer signature object exists, then signs a certification payload. The shown transition does not verify that developer signature against a trusted developer key, nor bind the certification to a full canonical manifest/digest envelope.

**Impact:** Presence of a signature-shaped object is not proof of valid developer provenance.

**Required behavior:** Validate developer identity, key ownership, key status, algorithm, signature, canonical payload and digest before certification. Mother Core certification must bind the exact developer signature and artifact digest.

## 3. What is already directionally useful

- `SovereignAuthorityEngine` separates customer runtime entitlement from developer license expiry.
- The inspected PDP/PEP denies invalid entitlement, security revocation, commercial suspension/expiry, artifact ID mismatch and missing capability.
- `CustomerArtifactInstaller` does reject invalid package signatures and locally revoked content.
- The artifact trust engine checks canonical content digest, certification state, revocation flag, and customer credential leakage.
- The Developer artifact lifecycle state machine prevents a Developer caller from directly setting PUBLISHED and requires a Mother Core caller for that transition.

These are useful design components, but their trust inputs, cryptographic contracts and enforcement coverage must be made consistent before they can be treated as production controls.

## 4. Required canonical execution decision

The future server-authoritative decision should evaluate, at minimum:

1. Verified user identity and organization/project/tenant scope.
2. Verified device identity and device posture.
3. Artifact ID, version, exact package digest and certification ID.
4. Developer signature validity against a trusted developer key and valid key purpose.
5. Mother Core certification validity against an independent trust anchor.
6. Entitlement validity, tenant/product binding, requested capability and resource scope.
7. Customer-owner approval and deployment binding where required.
8. Signed revocation state and trust-bundle freshness/anti-rollback.
9. Runtime compatibility using semantic version comparison.
10. Offline policy and trusted-time limits, if offline.
11. Durable decision evidence with policy version, key IDs, bundle sequence, artifact digest and denial/allow reason.

No single signature, token, local Map state or UI lifecycle state may substitute for this complete decision.

## 5. Remediation order

1. **P0:** Fix fail-open release publication and ensure invalid signature cannot be stored as published.
2. **P0:** Unify canonical signed envelope and correct sign/verify payload mismatch.
3. **P0:** Bind PDP/PEP to exact artifact digest and trusted certification.
4. **P0:** Remove fake crypto fallbacks and implicit active-key trust (tracked by earlier A15 findings).
5. **P1:** Correct commercial state/offline grace semantics.
6. **P1:** Replace string version ordering with semantic version parsing.
7. **P1:** Pass exact requested capability through Desktop enforcement.
8. **P1:** Establish server-authoritative install/deployment records and execution-time digest/revocation checks.
9. **P1:** Verify developer signature cryptographically before Mother Core certification.
10. **P2:** Add end-to-end negative tests across publish → certify → install → execute → revoke → offline recovery.

## 6. Evidence limits

- This is a targeted read of the listed source methods on the stated branch, not a complete repository-wide call-graph audit.
- The audit does not prove that no other layer adds checks; it records what the inspected methods themselves do and do not enforce.
- No tests, build, CI, runtime simulation, cryptographic interoperability checks, database queries or production validation were run.
- No application code or production state was changed.
