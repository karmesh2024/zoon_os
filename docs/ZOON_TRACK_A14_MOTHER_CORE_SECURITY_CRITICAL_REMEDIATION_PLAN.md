# ZOON TRACK A14 — Mother Core Security-Critical Contract Remediation Plan

**Date:** 2026-12-04  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Status:** Architecture, API and acceptance-test specification — no implementation authorized  
**Depends on:** A6–A8 operator authorization, A10 execution trace, A11 data-source inventory, A12 screen traceability, A13 component/crypto findings  
**Scope:** Signing/KMS, artifact provenance, entitlement tokens, runtime PDP/PEP, revocation/CRL, Secret Broker/Vault and durable security evidence

## 1. Executive decision

A14 converts A13's source-level findings into a remediation contract. It does not claim a deployed vulnerability has been exploited, nor does it implement a fix.

**Non-negotiable decision:** no security-sensitive decision may rely on browser-generated keys, fallback cryptography, caller-supplied actor identity, a token's self-declared public key, in-memory Maps, localStorage, static fixtures, or a client-side PDP/PEP result.

Mother Core security authority must be server-side and independent of Remony. Customer runtime enforcement must verify independently trusted signed material and fail closed when trust, artifact identity, revocation freshness, or policy state cannot be established.

A14 recommends this implementation order:

1. Disable/quarantine unsafe crypto and simulated authority paths from all production call graphs (separate implementation approval required).
2. Establish a server-only cryptographic provider and key lifecycle.
3. Establish immutable artifact provenance and digest binding.
4. Establish server-issued entitlement tokens and an independent trust-anchor distribution contract.
5. Establish runtime PDP/PEP verification and offline policy.
6. Establish durable revocation/CRL distribution.
7. Establish Secret Broker/Vault and customer-owner consent.
8. Establish immutable audit/evidence and end-to-end acceptance gates.

A5 read/write guards remain active until each replacement API family passes its own security gates.

## 2. Confirmed source-level findings and their implications

| Finding from A13 | Security implication | Required disposition |
|---|---|---|
| Browser fallback in `RealCryptoEngine` creates placeholder key material | Key material is not a trustworthy production key pair | Prohibit fallback for security decisions; production key operations server-only |
| Browser signing fallback returns deterministic hash-shaped output | Output is not an Ed25519 signature | Fail closed; no placeholder signature |
| Verification fallback accepts signatures based on length after mismatch | Forged or invalid signature can be accepted | Remove permissive fallback from production path; invalid/unavailable verifier denies |
| Hash fallback is not SHA-256 | Artifact digest cannot prove byte integrity | Use vetted cryptographic SHA-256 over exact immutable bytes |
| AES-GCM fallback is Base64 with fixed values | It provides no authenticated encryption | Never use for credentials or secrets; use managed vault/KMS envelope encryption |
| Token verification can use public key carried in token | Self-declared key does not establish issuer trust | Resolve key ID against separately authenticated trust anchors |
| Token lacks artifact content digest binding | Artifact ID does not bind executed bytes to approved bytes | Bind algorithm + digest + immutable artifact/version identity |
| PDP/PEP receives artifact digest but does not compare it with trusted digest | Tampered or substituted artifact may not be detected by that check | Compare exact runtime bytes/digest against signed and authoritative expected digest |
| Distribution computes signature result but does not reject false result | Invalid release may still be published by local service | Publication transaction must fail closed on any invalid provenance |
| Revocation and sovereign stores are Maps | State is process-local and non-durable | Durable server-authoritative repositories and authenticated distribution |
| Pilot uses fixed IDs, local state and simulated consent | UI can imply real customer authorization without proof | Demo-only isolation; real owner consent and vault evidence required |

These are findings about inspected code paths. They do not establish the current state of a production deployment or customer environment.

## 3. Trust boundaries and authority ownership

| Domain | Authoritative owner | Must not be authoritative |
|---|---|---|
| Human operator identity | Verified Zoon Auth session + server-resolved operator assignment | Browser actor ID, email, legacy admin label, user metadata |
| Operator permission | A6–A8 policy engine + active grants/elevation/approval | Role label in UI, client payload, Desktop cache |
| Signing private keys | Server-side KMS/HSM or equivalent managed cryptographic boundary | Browser, Desktop package, repository, localStorage, application logs |
| Public trust anchors | Authenticated versioned trust-anchor distribution | Public key embedded only inside the token being verified |
| Artifact bytes and digest | Immutable artifact registry/build provenance | UI-generated UUID, client-reported hash, mutable file path |
| Entitlement issuance | Authenticated Mother Core server API | Local token service or customer runtime client |
| Runtime authorization | Customer runtime PEP using trusted token, artifact, policy and revocation state | Mother Core Console simulation or client-side allow flag |
| Revocation | Durable server-authoritative revocation ledger and signed feed | Process-local Map, browser cache alone, stale CRL |
| Customer connection approval | Verified customer owner/authorized approver workflow | Mother Core operator acting as customer, hardcoded approver ID |
| Secret custody | Dedicated Secret Broker + managed vault/KMS | Browser, logs, localStorage, ordinary database rows or UI forms |
| Security evidence | Server-authored durable audit/evidence service | React log strings, client timestamps, caller-supplied actor |

Mother Core operator authority, Developer membership, Business tenant membership, Device identity, and workload identity remain separate. No identity domain implicitly grants authority in another.

## 4. Contract A — Server-only cryptographic provider and key lifecycle

### 4.1 Required service boundary

Proposed internal service: `MotherCoreCryptoProvider`, callable only from server-only modules.

Permitted operations:

- `sign(payloadBytes, keyPurpose, algorithm, keyVersion)`
- `verify(payloadBytes, signature, trustedKeyReference)`
- `hash(bytes, algorithm)`
- `encryptEnvelope(plaintext, dataKeyPurpose, context)`
- `decryptEnvelope(ciphertext, context)` (only for explicitly authorized server workflows)

The API must never return private key material. Signing endpoints must not be generic "sign arbitrary bytes" public endpoints; each calling service supplies a typed, canonical, domain-specific statement and the provider enforces the allowed key purpose.

### 4.2 Key purposes

Use separate key purposes and independent key identities for at least:

- artifact signing;
- entitlement-token signing;
- revocation-feed signing;
- audit/evidence signing or anchoring, if required by the selected evidence design;
- vault key-encryption keys.

Do not reuse one private key for all purposes. A key ID must be globally unique within its issuer namespace and permanently bound to one algorithm, purpose, environment and lifecycle.

### 4.3 Lifecycle states

Proposed lifecycle: `PENDING` → `ACTIVE` → `DEPRECATED` → `REVOKED` or `DESTROYED`.

Requirements:

- key creation and activation require an authorized server-side ceremony;
- private material is generated/stored within KMS/HSM boundary and is non-exportable where supported;
- key rotation has explicit activation time and overlap window;
- old public keys remain verifiable for historical signatures while policy permits;
- compromised keys are revoked with effective time, reason code, incident reference and signed distribution;
- key deletion/destruction is separately approved and does not erase required verification evidence;
- development, staging and production keys are distinct;
- backup, recovery, operator quorum and break-glass are documented;
- no key material, plaintext secret or sensitive KMS response is logged.

### 4.4 Fail-closed rules

- KMS unavailable, key unknown, wrong purpose, revoked key, invalid algorithm, malformed signature, provider timeout, or unsupported crypto capability → deny.
- Never fall back to deterministic hashes, Base64, generated placeholder PEM, random UUID signatures or client-side signing.
- Never return a success-shaped result with `verified: true` unless the cryptographic provider completed actual verification.

## 5. Contract B — Artifact integrity, provenance and publication

### 5.1 Canonical artifact record

A future artifact record should bind:

- immutable `artifact_id` and `artifact_version_id`;
- developer organization/project and publisher identity resolved server-side;
- exact byte digest: `digest_algorithm = SHA-256`, `digest_value`;
- immutable storage object/version reference;
- media type, byte length and build/package format;
- source revision and build provenance/attestation reference where available;
- signer key ID and signature over a canonical manifest;
- creation time, publication state and governance decision;
- revocation status and related event references.

A digest is calculated from the exact bytes accepted by the artifact registry or trusted build pipeline, not from a filename, client field, source-code preview, or metadata JSON alone.

### 5.2 Canonical signed manifest

The signed manifest must use a deterministic canonical serialization. The manifest binds at minimum:

- schema version and issuer;
- artifact and immutable version identifiers;
- digest algorithm and digest value;
- developer organization/project scope;
- build provenance reference;
- intended product and permitted distribution channel;
- signer key ID and issuance time.

Do not sign ambiguous concatenated strings or ordinary JSON whose key ordering/number/date representation is unspecified. Select and document a canonical encoding before implementation (for example, a rigorously specified canonical JSON profile or deterministic CBOR).

### 5.3 Publication state machine

Proposed states:

`DRAFT` → `UPLOADED` → `DIGEST_VERIFIED` → `PROVENANCE_VERIFIED` → `SIGNED` → `GOVERNANCE_APPROVED` → `PUBLISHED`

Any invalid signature, digest mismatch, unresolved publisher scope, missing provenance required by policy, revoked signer, expired approval, or unavailable required audit must result in a non-published terminal failure or explicit retryable state.

Publication must be atomic with durable evidence: no state where a release is publicly discoverable while its signature/provenance transaction is incomplete.

### 5.4 Distribution verification

Every distribution consumer re-verifies:

1. trusted issuer and key purpose;
2. signature over canonical manifest;
3. artifact digest over downloaded bytes;
4. artifact/version/channel binding;
5. signer key validity at signing time and current revocation policy;
6. artifact/release revocation state and freshness.

A cached successful verification is bound to the exact digest, key ID, policy version and validity interval; it cannot authorize different bytes.

## 6. Contract C — Entitlement token issuance and trust

### 6.1 Issuance authority

Proposed API family: `/api/mother-core/v1/entitlements`.

Only server-side authorized workflows may issue, renew, suspend or revoke entitlements. The browser may request an operation but cannot choose issuer, signer, trusted key, actor, commercial state, security state, arbitrary tenant ownership, or unbounded capabilities.

Issuance sequence:

1. Verify Zoon Auth principal.
2. Resolve active Mother Core operator assignment or approved system workload identity.
3. Authorize exact permission and canonical resource scope under A6–A8.
4. Resolve authoritative developer, customer organization, product, artifact, license and entitlement records.
5. Validate commercial eligibility and security/revocation state.
6. Validate artifact signature and immutable digest.
7. Apply capability allowlist and offline policy.
8. Construct canonical token payload on server.
9. Sign using entitlement-purpose KMS key.
10. Persist issuance record and required audit evidence.
11. Return token and public key ID/reference; never return private material.

### 6.2 Required token claims

Proposed versioned claims (illustrative, not a finalized wire format):

- `iss`: stable Zoon/Mother Core issuer identifier;
- `sub`: canonical licensed subject/resource;
- `aud`: exact runtime/product audience;
- `jti`: unique token identifier;
- `iat`, `nbf`, `exp`: server-issued temporal bounds;
- `schema_version`;
- `developer_org_id`, `customer_org_id` / approved tenant binding;
- `product_id`, `artifact_id`, immutable `artifact_version_id`;
- `digest_alg`, `artifact_digest`;
- `capabilities`: bounded enumerated capabilities;
- `commercial_state`, `security_state`;
- `policy_version`, `offline_policy_id`;
- `kid`: signing key ID;
- optional `cnf`/workload binding where a deployment identity must be bound.

The exact privacy-minimized claims must be reviewed before finalizing. Do not put customer PII, credentials, secret values, or operational payloads in the token.

### 6.3 Token validation

Runtime validates signature using a separately authenticated trust-anchor set, then validates issuer, audience, subject, tenant/product/artifact binding, time bounds, key purpose/status, digest, capabilities, commercial/security state and revocation.

The public key included in a token may be informational only; it is never a trust source by itself.

### 6.4 Offline policy

Offline execution is an explicit per-license/per-runtime policy, not a client-selected boolean.

The contract must define:

- which tiers/capabilities may run offline;
- maximum token lifetime and offline grace;
- maximum revocation-feed age;
- trusted clock assumptions and rollback detection;
- monotonic sequence/version handling;
- behavior when clock, trust anchors, revocation state or policy cannot be validated;
- what is cached and how it is protected;
- emergency revocation propagation and expected latency.

Recommended default: critical security revocations, unknown key status, digest mismatch, expired token, invalid signature, or stale beyond the approved maximum feed age → deny. Any grace exception must be narrowly documented and must not override explicit security revocation.

## 7. Contract D — Runtime PDP/PEP

### 7.1 Separation

- **PDP (Policy Decision Point):** evaluates trusted token, artifact, runtime identity, capabilities, commercial/security policy, revocation and offline constraints.
- **PEP (Policy Enforcement Point):** blocks execution before loading/starting the protected artifact and prevents capability use after a deny.
- **Mother Core:** issues and governs signed authority; it is not assumed to be online for every execution if an approved offline policy exists.
- **Customer Runtime:** owns enforcement at the execution boundary; a UI-only decision is not enforcement.

### 7.2 Decision inputs

All inputs must be independently sourced or cryptographically verified:

- verified token and trust-anchor version;
- actual artifact bytes/digest and immutable artifact ID/version;
- authenticated workload/device/runtime identity;
- requested capability and exact target;
- policy version and trusted time;
- revocation feed sequence, signature and freshness;
- offline policy and last successful synchronization evidence.

### 7.3 Decision output

Minimal typed response:

```ts
type RuntimeDecision =
  | {
      effect: "ALLOW";
      decisionId: string;
      reasonCode: "AUTHORIZED";
      artifactDigest: string;
      policyVersion: string;
      trustAnchorVersion: string;
      revocationSequence: number;
      validUntil: string;
    }
  | {
      effect: "DENY";
      decisionId: string;
      reasonCode:
        | "TOKEN_INVALID"
        | "UNTRUSTED_ISSUER"
        | "WRONG_AUDIENCE"
        | "TOKEN_EXPIRED"
        | "KEY_REVOKED"
        | "ARTIFACT_ID_MISMATCH"
        | "ARTIFACT_DIGEST_MISMATCH"
        | "CAPABILITY_NOT_GRANTED"
        | "ENTITLEMENT_SUSPENDED"
        | "SECURITY_REVOKED"
        | "REVOCATION_STALE"
        | "RUNTIME_IDENTITY_INVALID"
        | "POLICY_UNAVAILABLE"
        | "CLOCK_UNTRUSTED";
      policyVersion?: string;
    };
```

The PEP must treat timeout, malformed response, missing fields and unknown decision codes as DENY. Do not expose sensitive internal grant or secret details in errors.

### 7.4 Enforcement invariants

- No execution before ALLOW.
- ALLOW is bound to one artifact digest, runtime identity, capability, policy and validity window.
- A different digest or capability requires a new decision.
- Revocation is rechecked at the defined execution boundary and during long-running sessions according to policy.
- A process restart cannot silently restore an expired decision.
- A runtime must not accept a browser-originated `allow: true` flag as proof.

## 8. Contract E — Revocation and CRL

### 8.1 Distinct concepts

Do not conflate:

- Mother Core emergency kill-switch operation;
- artifact/release revocation;
- entitlement/token revocation;
- signing-key revocation;
- device/workload credential revocation;
- certificate/CRL lifecycle.

Each has its own resource type, authority, scope, lifecycle, audit and propagation rules. A single generic `revoked` Map is insufficient.

### 8.2 Revocation event

A durable revocation event should include:

- unique event ID and monotonic sequence;
- issuer/environment;
- target type, canonical target ID and exact scope;
- reason code and incident reference (not unrestricted sensitive text);
- effective time and server creation time;
- initiating operator/workload identity;
- authorization decision, elevation and independent approval references;
- signing key ID and signature over canonical event;
- status and supersession/correction reference where applicable.

Revocation is append-only. Reversal is a new authorized event, not mutation/deletion of history.

### 8.3 Distribution and freshness

Signed revocation snapshots/deltas need:

- authenticated issuer and trust-anchor validation;
- monotonic sequence and anti-rollback protection;
- snapshot/delta consistency and gap detection;
- issued-at/next-update or explicit freshness bounds;
- expiry and cache policy;
- authenticated transport where available;
- runtime acknowledgement/last-seen sequence telemetry;
- defined behavior when updates are missing or stale.

A runtime must not interpret a missing record from an incomplete/stale feed as proof of non-revocation.

### 8.4 Critical operation controls

Revocation activation/deactivation must use A6–A8 exact permissions, resource scope, step-up assurance, elevation and dual control where policy requires. Emergency break-glass is time-limited, incident-bound, fully audited and independently reviewed. No standing super-admin bypass.

## 9. Contract F — Secret Broker and customer Vault boundary

### 9.1 Authority split

- Customer connection owner approves the connection and its scopes.
- Mother Core operator may review platform metadata only within an explicit permission; operator approval does not substitute for customer consent.
- Secret Broker stores/rotates secret material using an external managed vault/KMS boundary.
- Runtime receives only a short-lived, audience-bound credential or opaque secret reference through a narrowly authorized exchange.
- Browser/desktop UI never receives long-lived raw customer credentials.

### 9.2 Proposed API family

- `POST /api/connections/requests` — request connection metadata and required scopes.
- `POST /api/customer-approvals/connections/:id` — customer owner/authorized approver decision.
- `POST /api/secret-broker/references` — server-side vault reference creation after consent.
- `POST /api/secret-broker/exchanges` — workload-bound short-lived credential exchange.
- `POST /api/secret-broker/rotations` — controlled credential rotation.
- `POST /api/secret-broker/revocations` — revoke a reference or grant.

These are proposed contracts only; paths may be revised after repository-wide API inventory.

### 9.3 Secret handling invariants

- Secret values never appear in API responses to browser/desktop, logs, audit payloads, analytics or error messages.
- Store opaque vault references and metadata, not plaintext credentials.
- Enforce least-privilege scope, audience, runtime identity, short TTL and rotation.
- Customer consent is bound to connector, target system, scopes, purpose, approver identity and policy version.
- Revocation immediately blocks new exchanges and follows defined propagation to existing short-lived credentials.
- No fake `vault_ref` is accepted as proof that a secret exists in a vault.

## 10. API family and server boundary proposal

| API family | Example operation | Required authority | Primary service |
|---|---|---|---|
| Artifact registry | upload/finalize/read/publish | developer artifact permission; publish additionally governance approval | Artifact Registry + Crypto Provider |
| Signing | sign typed artifact manifest | service-only caller with validated publish workflow | Crypto Provider/KMS |
| Entitlements | issue/renew/suspend/revoke | exact entitlement permission or authorized system workflow | Entitlement Authority |
| Trust anchors | fetch signed key set / status | public authenticated distribution; no private key exposure | Trust Anchor Publisher |
| Runtime authorization | verify/decision | authenticated workload identity and valid signed materials | Runtime PDP/PEP |
| Revocations | create/read/distribute/acknowledge | exact revocation permission or system feed identity | Revocation Authority |
| Secret Broker | create reference/exchange/rotate/revoke | customer approval + scoped workload/connector authority | Secret Broker |
| Audit/evidence | append/query/export | system-only append; scoped audit read/export permissions | Audit Evidence Service |

All privileged handlers must:

1. authenticate with Zoon Auth or a verified workload identity;
2. construct a server-only principal context;
3. resolve canonical resource and scope from trusted repositories;
4. call the shared A6–A8 authorization engine;
5. validate current state and idempotency;
6. execute the operation in a transaction or documented consistency boundary;
7. append required server-authored audit evidence;
8. return a minimal typed response.

No client-supplied actor, role, approval, MFA, elevation, scope, signer key or trusted status is accepted.

## 11. Error and failure contract

Use stable machine-readable codes with safe messages. Proposed categories:

- `AUTH_REQUIRED` — 401;
- `AUTHZ_DENIED` — 403;
- `RESOURCE_NOT_FOUND` — 404 (avoid cross-scope existence disclosure);
- `STATE_CONFLICT` / `IDEMPOTENCY_CONFLICT` — 409;
- `VALIDATION_FAILED` — 400/422;
- `CRYPTO_PROVIDER_UNAVAILABLE` — 503, operation not completed;
- `TRUST_ANCHOR_INVALID` / `SIGNATURE_INVALID` / `DIGEST_MISMATCH` — operation denied;
- `REVOCATION_STATE_STALE` — deny where freshness is required;
- `AUDIT_UNAVAILABLE` — critical mutation not committed;
- `POLICY_UNAVAILABLE` — deny;
- `SECRET_BROKER_UNAVAILABLE` — no credential issued.

Do not return a success response when the side effect failed. For asynchronous operations, return a durable operation ID and explicit pending state, never a fabricated completed result.

## 12. Audit and evidence contract

Every critical action records, server-side:

- event ID, correlation/request ID and idempotency key;
- server timestamp and environment;
- verified actor/workload reference and session assurance;
- exact permission and authorization decision reference;
- canonical resource type/ID/scope;
- operation and state transition;
- policy/catalogue version;
- signer key ID and cryptographic evidence references where applicable;
- approval/elevation/incident references;
- outcome and safe failure code.

Audit records must be append-only at the application contract level, access-controlled, integrity-protected and retained under an approved retention policy. Do not put secrets, raw tokens, private keys, customer payloads or unnecessary PII into audit events.

For critical mutations, inability to durably record required audit evidence blocks commit. If the architecture uses an outbox, the transaction must atomically persist the domain change and audit/outbox event; delivery retries must be idempotent.

## 13. Threat model and acceptance-test matrix

| ID | Attack/failure scenario | Expected result |
|---|---|---|
| A14-T01 | Browser calls signing code or imports private key material | No production signing capability is reachable from browser bundle |
| A14-T02 | KMS unavailable or key ID unknown | Signing/verification fails closed; no fallback |
| A14-T03 | Invalid signature with valid-looking length | Verification DENY |
| A14-T04 | Token embeds attacker-controlled public key | Untrusted issuer DENY |
| A14-T05 | Artifact bytes differ from signed digest | Publication/runtime DENY |
| A14-T06 | Artifact ID is correct but version/digest differs | DENY |
| A14-T07 | Publish request has invalid signature | No published state; no distribution visibility |
| A14-T08 | Caller supplies another actor ID, approval ID or role | Ignored/rejected; server identity and approval resolution used |
| A14-T09 | Entitlement has wrong issuer/audience/tenant/product | DENY |
| A14-T10 | Entitlement grants an unknown capability | DENY |
| A14-T11 | Entitlement expired or security state revoked | DENY |
| A14-T12 | Runtime uses stale or rolled-back revocation snapshot | DENY according to freshness policy |
| A14-T13 | Revocation delta sequence gap or invalid signature | Feed rejected; state marked stale; protected execution denied |
| A14-T14 | Revocation target scope is ambiguous | Mutation DENY |
| A14-T15 | Customer connection approval is absent or from unauthorized owner | No secret reference/exchange |
| A14-T16 | UI submits a fabricated vault reference | Rejected; broker resolves actual vault object |
| A14-T17 | Secret broker exchange targets wrong runtime/audience | DENY; no credential returned |
| A14-T18 | Secret value is requested in logs or API response | Redacted; test asserts absence |
| A14-T19 | Audit persistence fails during critical mutation | Transaction not committed |
| A14-T20 | Duplicate request retries a critical mutation | Idempotent result; no duplicate issue/publish/revoke |
| A14-T21 | Desktop is offline and tries to publish/revoke/issue | Deny; no local authority |
| A14-T22 | PDP returns unknown/malformed response | PEP DENY |
| A14-T23 | Runtime process restarts with expired cached ALLOW | DENY |
| A14-T24 | Operator self-approves dual-control action | DENY |
| A14-T25 | Break-glass session expires or incident binding mismatches | DENY and session invalidated |

Tests must include unit, API integration, database authorization/isolation, cryptographic known-answer vectors, key lifecycle, concurrency/idempotency, failure injection, and runtime PEP tests. A mock KMS test does not establish production KMS configuration; a unit PDP test does not establish actual execution blocking.

## 14. Delivery phases and approval gates

| Phase | Scope | Exit criteria | Separate approval |
|---|---|---|---|
| A14-D | This contract design | Product/security review; unresolved choices recorded | Review/accept design |
| A15 | Crypto Provider + key lifecycle | Server-only boundary, KMS integration design, known-answer tests, no fallback reachable | Approve code implementation |
| A16 | Artifact registry/provenance | Exact byte digest, canonical manifest, fail-closed publication and durable evidence | Approve code + schema |
| A17 | Entitlement/token/trust anchors | Server issuance, trusted key set, claims, rotation and offline contract | Approve code + schema |
| A18 | Runtime PDP/PEP | Runtime identity, digest enforcement, freshness, PEP execution blocking | Approve runtime implementation |
| A19 | Revocation/CRL | Durable lifecycle, signed snapshots/deltas, anti-rollback and acknowledgements | Approve code + schema |
| A20 | Secret Broker/Vault | Customer consent, vault integration, short-lived exchange, redaction and rotation | Approve integration |
| A21 | End-to-end certification | Threat matrix passes; independent security review; operational runbooks | Approve production readiness separately |

No phase automatically authorizes Supabase migrations, new project provisioning, secrets configuration, KMS key creation, production changes, merge or deployment. Each requires its own explicit approval and change plan.

## 15. Decisions still required before implementation

1. KMS/HSM provider and supported key operations, regions, recovery and operator quorum.
2. Canonical serialization format for signed artifact manifests, tokens and revocation events.
3. Artifact storage and immutable versioning strategy.
4. Exact token format (custom signed envelope vs established standard) and compatibility/versioning policy.
5. Runtime deployment modes and workload/device identity mechanism.
6. Offline grace per tier/capability, maximum revocation staleness and trusted-clock strategy.
7. Customer Vault provider(s), secret exchange protocol and customer-owner consent workflow.
8. Audit immutability/retention and outbox/transaction strategy.
9. Revocation propagation SLA and behavior for disconnected customer environments.
10. Which critical operations require dual control versus step-up only.

Do not guess these values in code. Resolve them through explicit architecture/product/security decisions.

## 16. Explicit non-actions

- No code, test, UI or service implementation changed.
- No Supabase query, project, schema, table, RLS, DDL, migration, seed or data transfer.
- No environment variables, credentials, KMS/HSM keys, vault secrets or production settings changed.
- No A5 guard removed or bypassed.
- No legacy Map/localStorage store modified or deleted.
- No branch merge, deployment, release or change to `main` / previous security branch.
- No tests, build or CI executed in this design-only phase.

## 17. Acceptance status

| Area | Status |
|---|---|
| A13 source findings converted into contracts | Documented |
| Server-only crypto/key lifecycle | Specified; provider choice pending |
| Artifact provenance/digest/publication | Specified; storage and canonical encoding pending |
| Entitlement token/trust anchors | Specified; token wire format pending |
| Runtime PDP/PEP | Specified; runtime deployment identity pending |
| Revocation/CRL | Specified; feed SLA and persistence design pending |
| Secret Broker/Vault | Specified; provider and consent integration pending |
| Audit/evidence | Specified; retention and transaction strategy pending |
| Acceptance tests | 25 threat/failure scenarios listed; not executed |
| Implementation / database / production | Not authorized or performed |

**Conclusion:** A14 is the security contract baseline for the next implementation proposals. The correct next step is not to enable Mother Core. It is to resolve the ten architecture decisions in Section 15, then request explicit approval for A15 only. A5 containment remains in force until each replacement is independently verified.
