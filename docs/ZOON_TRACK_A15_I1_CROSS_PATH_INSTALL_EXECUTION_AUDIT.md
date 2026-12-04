# ZOON TRACK A15-I1 — Cross-Path Installation and Execution Enforcement Audit

**Status:** Targeted audit; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Scope:** Client Runtime Deployment Node, Runtime Enforcement Gate, entitlement boundary, artifact distribution vertical slice, Desktop compiler/installer, and phase-2 agent pre-execution revalidation.

## 1. Executive assessment

The repository contains several independent installation and execution gates with materially different security requirements. Some are useful simulation contracts, but the inspected paths do not yet establish one mandatory, server-authoritative enforcement boundary.

The most important additional finding is in `ClientRuntimeDeploymentNode`:
- `installPackage()` checks package identifiers and a SHA-256 value, but does not verify the declared Ed25519 signature before storing the package.
- `evaluateLocalExecutionGate()` checks the entitlement token only when one is supplied; the token is optional.
- Business and connection approvals are supplied as booleans by the caller, rather than being resolved as independently verified approval records in this method.
- The gate does not receive the requested capability.
- `executeCapability()` calls this gate, then simulates execution.

These conditions mean this local node path is not equivalent to the stricter artifact admission path described elsewhere.

No code, database, secrets, environment, keys, production resources, tests or builds were changed or executed.

## 2. Confirmed findings

### 2.1 P0 — Client Runtime install stores packages without verifying the signature

File: `src/core/mother-core/client-runtime-deployment-node.ts`, `installPackage()`

Observed:
1. Requires artifact ID, SHA-256 hash and signature string to be present.
2. Computes SHA-256 from `packageBufferHex` and compares it with the supplied hash.
3. Stores the package in `installedPackages`.
4. Does not cryptographically verify `ed25519Signature` in the inspected install method.

**Impact:** A non-empty signature-shaped field plus a matching self-supplied checksum is not proof of trusted developer or Mother Core provenance.

**Required behavior:** Validate exact package bytes, canonical manifest, signer identity, trusted key chain, algorithm and signature before installation. A checksum supplied by the package is only a comparison value, not an authority.

### 2.2 P0 — Local execution gate allows missing entitlement token

File: `src/core/mother-core/client-runtime-deployment-node.ts`, `evaluateLocalExecutionGate()`

Observed:
- `entitlementToken` is optional.
- Signature verification runs only inside `if (params.entitlementToken)`.
- If no token is supplied, the method can continue to an allow decision when the other checks pass.

**Impact:** The inspected local gate does not enforce mandatory customer entitlement presence.

**Required behavior:** For customer production execution, missing entitlement must always deny. Any development-only bypass must be an explicit non-production mode, separately compiled/configured and impossible to activate in production.

### 2.3 P0 — Approval booleans are caller assertions, not verified approval evidence

File: `src/core/mother-core/client-runtime-deployment-node.ts`

The gate accepts `businessApproved` and `connectionApproved` booleans and trusts them as true/false inputs. The method does not resolve approval IDs, verify approver identity, check tenant/artifact/connection scope, validate signatures, or enforce approval expiry.

**Impact:** The method checks that a caller supplied two true values, not that authorized business and connection owners actually approved this artifact and deployment.

**Required behavior:** Accept approval references only. Resolve them server-side and verify approver identity, organization/tenant, artifact digest, deployment target, connection scope, status, expiry and revocation. Persist approval evidence.

### 2.4 P0 — Requested capability is not part of the local gate decision

File: `src/core/mother-core/client-runtime-deployment-node.ts`

- `executeCapability()` receives `capabilityName`.
- `evaluateLocalExecutionGate()` does not receive or evaluate it.
- The execution result reports the requested capability after the gate has passed.

**Impact:** The local gate does not prove that the exact capability being executed is granted by the entitlement and allowed by policy.

**Required behavior:** Pass the exact capability URN and resource scope into the canonical decision. Require both artifact-declared capability and customer entitlement/policy grant. Reject wildcard or alias expansion unless explicitly defined by policy.

### 2.5 P1 — Desktop compiler verifies a package using a public key embedded in the package

File: `src/core/desktop/desktop-artifact-compiler.ts`

- Compilation accepts a caller-provided private/public key pair.
- The manifest embeds `developer_public_key_pem`.
- `verifyPackageSignature()` verifies against that same embedded public key.

**Impact:** This proves internal consistency between a package and its embedded key, but not that the key belongs to an approved developer identity or is currently trusted.

**Required behavior:** Resolve `key_id` through a trusted developer key registry and verify certificate/identity binding, key purpose, validity and revocation. The package's embedded public key must never become its own trust anchor.

### 2.6 P1 — Desktop package signature does not visibly bind the exact package payload

File: `src/core/desktop/desktop-artifact-compiler.ts`

- The signing payload includes artifact ID, name, version, owner ID, content hash and creation time.
- The package contains a separate serialized workspace payload.
- The verifier reconstructs the manifest string but does not visibly recompute `content_sha256` from `workspace_payload_json` or validate `package_checksum` in the inspected method.

**Impact:** The inspected signature-verification method alone does not prove the bytes of the included workspace payload match the signed content digest.

**Required behavior:** At installation and again at execution, hash the exact payload bytes and compare them with the digest in the canonical signed manifest. Also verify the package envelope checksum and immutable package identity.

### 2.7 P1 — Phase-2 agent revalidation is useful but does not cover the full execution authority

File: `src/core/phase2/agent-runtime-revalidation.ts`

The function checks binding expiry, tenant equality and whether the bound agent remains active in the registry. Registry errors fail closed.

It does not, in the inspected function, validate artifact digest, entitlement, requested capability, device posture, approvals, trust bundle freshness or revocation of the artifact signing key.

**Impact:** This is a useful agent-binding freshness check, but it is not a substitute for artifact and customer runtime authorization.

**Required behavior:** Keep agent-binding revalidation as one input to the canonical execution decision, not as the complete gate.

### 2.8 P1 — Runtime Enforcement Gate returns a timestamp-based pseudo execution token

File: `src/core/mother-core/runtime-enforcement-gate.ts`

The gate starts with DENY and checks CRL, license, feature entitlement and production data policy. On success it returns a string assembled from the current timestamp and `Math.random()` as `execution_token`.

**Impact:** This value is not a cryptographically signed, audience-bound, short-lived execution authorization and should not be treated as a bearer credential.

**Required behavior:** If a downstream execution authorization token is needed, issue it server-side with a cryptographic issuer, unique identifier, audience, subject, tenant, artifact digest, capability/resource scope, policy version, issued/expiry times and key ID. Otherwise return a decision reference, not something named token.

### 2.9 P1 — The M3.3 vertical slice is an orchestrated demonstration, not proof of a production chain

File: `src/core/mother-core/sovereign-distribution-vertical-slice.ts`

The flow creates a canonical content digest, certifies a manifest, packages it, publishes to an in-memory registry, optionally revokes it, and attempts customer admission/installation. The customer license and entitlement are passed as caller-provided data; the default installer identity is a fixed demo user ID.

**Impact:** The vertical slice is useful for contract testing, but does not prove verified customer identity, authoritative license lookup, signed owner approvals, durable registry, or production signing-key custody.

**Required behavior:** Preserve it as an integration simulation. Production admission must resolve verified server-side customer, tenant, entitlement and approval evidence and use durable repositories.

### 2.10 P1 — Multiple gates have different meanings and trust inputs

Files:
- `runtime-enforcement-gate.ts`
- `sovereign-authority-engine.ts`
- `sovereign-distribution-runtime-contract.ts`
- `client-runtime-deployment-node.ts`
- `desktop-business-runtime.ts`
- `sovereign-distribution-vertical-slice.ts`
- `phase2/agent-runtime-revalidation.ts`

**Impact:** There is no evidence in this targeted audit that all execution paths are forced through one canonical server-authoritative policy boundary. Similar decisions are calculated in several places with different token, approval, digest, revocation and persistence assumptions.

**Required behavior:** Establish one canonical decision contract and server-side policy engine. Other modules become adapters or local preflight checks; none may independently grant production execution authority.

## 3. Positive controls worth preserving

- `RuntimeEnforcementGate` defaults to DENY and stops on a detected revocation.
- `ArtifactDistributionPackageEngine.verifyDistributionPackage()` recomputes a canonical package hash and evaluates manifest trust.
- `MotherCoreArtifactRegistryService.publishPackage()` rejects failed package verification and revoked artifact versions.
- `CustomerArtifactInstallationEngine` is designed around an explicit admission decision and denial evidence.
- `agent-runtime-revalidation.ts` denies expired bindings, tenant mismatch and registry failures.
- `DesktopMarketplacePublisher` rejects invalid package signatures and locally revoked content in the inspected method.
- The architecture correctly distinguishes distribution, admission, installation and execution as separate lifecycle states.

These controls should be consolidated and strengthened rather than discarded.

## 4. Canonical architecture decision

Adopt one production authorization sequence:

1. **Verified principal:** user, organization, tenant and device identity from server-verified context.
2. **Artifact trust:** exact package bytes, canonical manifest, developer signature, Mother Core certification and trusted key chain.
3. **Artifact status:** version, publication status, compatibility and revocation.
4. **Customer authorization:** current entitlement, product/tenant binding and license state.
5. **Approval evidence:** owner and connection approvals resolved by IDs and verified for scope, signatures and expiry.
6. **Requested operation:** exact capability URN, resource scope and data class.
7. **Runtime posture:** trusted runtime build, device status and security configuration.
8. **Freshness:** trust bundle and revocation sequence, trusted-time policy and offline grace.
9. **Decision:** deny by default; signed/opaque short-lived authorization or decision reference.
10. **Enforcement:** runtime checks the decision immediately before loading/executing the exact digest.
11. **Evidence:** durable append-only decision and execution evidence with correlation ID.

## 5. Remediation order

1. P0: Make Client Runtime package installation verify signature and trusted signer before storing.
2. P0: Require entitlement token for production customer execution.
3. P0: Replace approval booleans with server-verified approval references.
4. P0: Pass and evaluate exact requested capability and resource scope.
5. P0: Bind signed manifest digest to exact package bytes.
6. P1: Replace embedded-public-key self-trust with trusted developer key resolution.
7. P1: Replace pseudo execution token with a server-issued cryptographic authorization or a non-authorizing decision reference.
8. P1: Separate simulation/vertical-slice adapters from production authority.
9. P1: Consolidate duplicated gates behind one canonical policy contract.
10. P2: Add adversarial end-to-end tests for every route: tampered bytes, missing token, false approvals, wrong capability, revoked key, stale CRL, expired bundle, wrong tenant, offline grace, and restart/recovery.

## 6. Audit limits

- This is a targeted source-method audit, not a complete repository-wide call graph or dynamic runtime trace.
- It does not establish that no upstream caller adds checks; it documents the guarantees absent from the inspected methods themselves.
- No tests, build, CI, database query, local runtime, cryptographic interoperability or production verification was performed.
- No source code or production state was changed.
