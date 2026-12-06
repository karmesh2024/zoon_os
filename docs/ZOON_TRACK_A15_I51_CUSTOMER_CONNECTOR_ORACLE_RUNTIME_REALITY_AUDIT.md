# Zoon Track A15 — I51 Customer Connector and Oracle Runtime Reality Audit

**Status:** Targeted source inspection; documentation only  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Inspected baseline:** `fc5fa49dd3e4bfd7e8d354bc0f659cadda565a73`  
**Scope:** Customer connection types/service/UI, connector runtime validator, and the Business Domain validation evidence path.

## 1. Executive decision

The repository currently contains **connector contracts and demo validation behavior, not a verified production Oracle/SAP/Workday integration runtime**.

Oracle support is represented in type definitions and sample connector metadata, and the UI contains an Oracle ERP read-validation path. However, the inspected `ConnectorRuntimeValidator` does not make an HTTP request to Oracle, perform OAuth/basic authentication, retrieve a purchase order, or verify a real customer endpoint. It checks whether a connector ID exists in a hard-coded in-memory credential map and then constructs a synthetic HEALTHY result and sample payload. It records this synthetic result as production validation evidence.

Consequently:
- The current Oracle path must be classified as DEMO / SIMULATED / UNVERIFIED, not a real connector.
- A displayed HEALTHY/PASSED result is not evidence that the customer's Oracle system was contacted.
- No Oracle production connector should be advertised as operational until a server-side connector runtime and independently verifiable integration tests exist.
- The independent Zoon PostgreSQL decision remains unchanged; Oracle remains a customer system reached through a governed connector boundary.

## 2. Critical findings

### I51-01 — Credential-like literals embedded in source

`src/services/connector-runtime-validator.ts` contains a static in-memory credential map with credential-shaped literal values for SAP, Workday, and Oracle connector IDs.

Even if these values are placeholders or synthetic test strings, embedding credential-shaped material in application source is an unsafe pattern and creates ambiguity about whether any value is live. The map is not a secure credential broker: it has no vault integration, tenant ownership, rotation, expiry, provider binding, or access audit.

**Required action:** remove all credential-like literals from runtime source. Use an injected server-only credential-provider interface. The provider should return credentials only to an authorized server-side connector execution, scoped to a tenant, connector instance, environment, and operation. Use local development secrets only through untracked environment/configuration and synthetic fixtures in tests. Treat any value that could be real as exposed and rotate it at its owner/provider; do not paste secrets into tickets, chat, or source.

### I51-02 — Connector validation manufactures HEALTHY/PASSED without network I/O

The SAP, Workday, and Oracle validation methods:
- check only whether a connector ID exists in the static map;
- construct a result with a fixed endpoint identity and synthetic canonical sample;
- use a fallback latency constant when measured local execution time is effectively zero;
- register a Track 3 evidence record as `PASSED`;
- do not call fetch/HTTP, an Oracle SDK, a customer-side agent, or a database adapter.

This makes the validation status untrustworthy for production readiness and can mislead operators into believing customer connectivity and authorization have been proven.

**Required action:** until real network validation exists, label results SIMULATED and prevent them from satisfying production gates. A real validator must perform an authenticated, bounded, least-privilege operation against the exact registered customer connection, record the real response/error/latency, and persist evidence through a trusted server/CI path. A test should prove that no outbound request means no HEALTHY/PASSED result.

### I51-03 — Production validation evidence is client-influenced

The validator imports `ProductionValidationEvidenceRegistry`, which stores entries in a process Map and browser localStorage. The Business Domain UI also directly registers a Track 2 production PASS record. This means the current client-visible evidence mechanism is not an authoritative audit ledger.

**Required action:** browser clients may request a validation and display results, but may not create authoritative evidence. Persist evidence server-side with verified service/operator identity, immutable run IDs, source build/schema/connector versions, tenant scope, and an artifact reference that can be independently verified. Separate simulated/demo evidence from production evidence at the type and storage level.

### I51-04 — Customer connection state remains browser/local demo state

`CustomerConnectionService` uses in-memory Maps and localStorage for connection metadata and approval requests. It seeds demo connection/request records. Tenant filtering is application-level and depends on the tenant ID supplied by the caller; it is not proof of authorization.

The connection record contains endpoint and authorization metadata but no safe, server-owned secret reference contract that is enforced by the runtime. The UI also persists the active connection ID locally, which is acceptable only as a selection preference and never as an authorization credential.

**Required action:** move connection metadata, grants, versions, revocations, and audit events behind authenticated server APIs and canonical PostgreSQL repositories. Derive tenant/project scope from verified identity. Store only secret references in ordinary metadata; actual secrets belong in a provider-neutral secret store or customer-managed secret service.

### I51-05 — Database DSN testing is deliberately blocked in the UI

`CustomerConnectionStudio` contains a fail-closed guard that stops database DSN testing until a tenant-authorized server API and secret-storage boundary exist. This is the correct security posture and must not be bypassed by restoring browser-side direct connection testing.

The UI contains remnants of the former flow after the explicit throw. That unreachable code should be cleaned up during a later implementation change, but the guard should remain until the secure API is delivered.

## 3. Oracle integration target

Oracle should be integrated as a customer-system adapter, not as a replacement for Zoon's own database.

Recommended architecture:

```text
Business Domain Web/Desktop
        |
        v
Authenticated Zoon API
        |
        v
Canonical identity + organization/project authorization
        |
        v
Business policy + capability authorization
        |
        v
Connector Gateway / Customer-side Connector Agent
        |
        v
Oracle Fusion REST / Oracle EBS APIs / approved Oracle DB adapter
```

### Oracle variants to support

Do not treat “Oracle” as one connection protocol. Model the customer's actual Oracle product and supported interface:
- Oracle Fusion Cloud ERP: supported REST resources and OAuth/client credentials or the customer's approved identity mechanism.
- Oracle E-Business Suite (EBS): supported integration APIs/services for that installed release; authentication and network topology depend on the customer's deployment.
- Oracle Database: only when explicitly needed, through a server-side driver/connector with a dedicated least-privilege database account, schema/table allowlists, TLS, query timeouts, parameterized statements, and read-only default.

A generic Oracle connector should not assume that an Oracle Fusion REST endpoint and an Oracle Database DSN are interchangeable.

### Connector security contract

Every customer connection must include:
- immutable organization/project ownership;
- connector product/protocol and version;
- endpoint identity validated against SSRF/private-network policy;
- secret reference, never plaintext secret;
- permitted entities and operations;
- read/write mode and per-operation capability;
- authorization grant, verified issuer, expiry and revocation;
- connection and mapping contract versions;
- timeout/rate-limit/retry policy;
- audit correlation ID and idempotency key for side effects.

For on-premises environments, prefer a customer-side connector agent that initiates outbound mutually authenticated communication to Zoon, rather than requiring inbound access into the customer's network. The agent should be updateable, signed, tenant-bound, and restricted to explicitly authorized connector operations.

## 4. Required validation stages

1. **CONFIGURATION_VALID:** connector type, endpoint, secret reference, and allowed scope are structurally valid. No claim of reachability.
2. **AUTHENTICATION_VALID:** real authentication against the configured endpoint succeeded.
3. **READ_CONTRACT_VALID:** a bounded read of an explicitly authorized test entity succeeded and its schema maps to the expected canonical contract.
4. **AUTHORIZATION_NEGATIVE_TESTS:** forbidden entities/operations and cross-tenant access are rejected.
5. **WRITE_CONTRACT_VALID (opt-in only):** only after explicit customer authorization, approval workflow, idempotency, rollback/compensation, and audit are tested.
6. **PRODUCTION_CERTIFIED:** all required tests run in the target environment and produce trusted evidence tied to the exact connector build, customer connection, and policy versions.

A local synthetic fixture may validate mapping code but cannot promote a connection to production-certified.

## 5. Remediation sequence

### Immediate containment
- Remove credential-shaped literals from source and inspect repository history for any real credentials; rotate any real values at the provider.
- Change synthetic connector statuses and Track 2/Track 3 evidence to SIMULATED / UNVERIFIED.
- Prevent local evidence registries and client code from satisfying production gates.
- Preserve the fail-closed DSN testing guard.
- Ensure demo tenants, seeded connection records, and sample company data cannot appear as a live customer tenant.

### Before B1/B2
- Finalize canonical connection, grant, secret-reference, mapping, and audit contracts.
- Add organization/project ownership and server-derived authorization.
- Specify deployment placement for cloud, on-premises, and hybrid connector agents.
- Decide which metadata/evidence may leave a customer network.

### After independent Zoon PostgreSQL exists
- Implement server-side repositories and APIs for connection lifecycle.
- Implement provider-neutral secret resolution.
- Implement Oracle Fusion REST and/or EBS adapter based on the first real customer's actual product/version.
- Add contract, negative authorization, timeout, retry, revocation, and audit tests.
- Only then permit production validation evidence.

## 6. Verification limits

This report is based on source inspection through GitHub at the stated branch. No code was changed by this report. No Oracle endpoint was contacted; no real credentials were tested; no database, secret provider, customer network, migration, test suite, typecheck, lint, build, or CI workflow was executed. The existence of source code or a synthetic test result is not evidence of live connectivity. B0 remains OPEN; this report does not authorize B1, SQL execution, merge, or deployment.
