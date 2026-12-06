# I60 — Customer-Side Runtime, On-Premises, and Hybrid Deployment Boundary Audit

**Track:** A — Independent Zoon Identity and Persistence  
**Status:** Targeted source and repository-topology audit completed; B0 remains OPEN  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Execution class:** Documentation-only audit; no runtime or infrastructure changes.

## 1. Executive decision

Adopt a **Customer-Side Runtime Gateway (CSRG)** for Business Domain deployments that must reach systems inside a customer's private network.

The gateway is a separately managed, customer-controlled workload (Windows/Linux service or container, depending on customer environment), not a browser tab and not merely the Desktop UI process. It initiates outbound mutually authenticated connections to the Zoon control plane or a customer-approved relay. Zoon cloud services never initiate inbound connections to the customer's Oracle/SQL Server network, and customer databases are not exposed publicly.

The gateway:
- authenticates as a workload/device principal distinct from any human user;
- obtains short-lived, narrowly scoped task grants;
- connects to customer systems using customer-approved network routes and least-privilege credentials;
- executes only signed/approved connector operations and policy-bounded tasks;
- returns minimal results/evidence, not unrestricted database contents;
- maintains a durable local queue/checkpoint only where the deployment profile requires offline continuity;
- verifies revocation, grant expiry, artifact signature/version, connector mapping and policy version before execution;
- emits minimized operational telemetry without customer payloads by default.

**Desktop remains a user interface and local authoring client. It must not be the production database gateway, the durable worker, or the owner of shared customer secrets.** The Developer Desktop and Business Desktop remain distinct products; neither is a substitute for the customer-side runtime service.

## 2. What the repository currently proves

### 2.1 Desktop security and persistence classes are prototypes, not packaged native runtime evidence

The inspected `src/core/desktop` modules define device identity, encrypted workspace, local sandbox, artifact lifecycle, entitlement and IPC concepts. However:
- `DeviceIdentityEngine` keeps device records, hash lookup and Ed25519 key pairs in static in-process Maps.
- `DesktopWorkspaceStorageEngine` describes encrypted local workspace storage but stores blobs in a process-local Map.
- `DesktopFilePersistenceEngine` calls itself disk persistence, but its inspected implementation stores its “disk” payload in a process-local Map; its derived key is a deterministic hash of a device identifier hash, not a hardware-backed key.
- `DesktopShellBridge` calls mock Mother Core registration/authentication services and maintains active device/license/identity in static process memory.
- The desktop sandbox is a controlled execution abstraction, not proof of an OS-enforced hostile-code sandbox.
- Repository tree/package inspection did not find a Tauri/Electron native shell manifest, Rust host, Electron main/preload entrypoint, or desktop packaging configuration in the inspected tracked tree. Therefore native IPC allowlists, OS keychain integration, installer hardening and packaged update verification are not established by the current evidence.

Do not represent these classes as production-ready device trust, durable encrypted disk storage, or native desktop isolation.

### 2.2 Customer runtime deployment node is simulation, not a customer-side service

`src/core/mother-core/client-runtime-deployment-node.ts` and `client-runtime-host-engine.ts` describe local deployment/host contracts and entitlement checks. The host engine parses a package and constructs a synthetic completion summary; it does not execute the customer's real connector workload or establish an OS/container isolation boundary. Its telemetry path writes to a Mother Core in-process store. This is not proof of a production on-premises worker, remote command channel, or customer network gateway.

### 2.3 Credential broker contains seeded in-memory demo material

`CredentialBrokerService` uses static Maps for grants/connectors/audit/revocation, seeds a default connector and sample secret through the local vault. This is useful only as a prototype. A process restart loses its state; it does not prove a durable, tenant-authorized secret broker, rotation, hardware-backed protection, or customer-side credential custody. The separate connector validator inspected in I51 also synthesizes healthy results from an in-memory credential map rather than contacting SAP/Workday/Oracle. Never use its green status as evidence of live connectivity.

### 2.4 Existing agent runtime adapter is not the customer network gateway

`src/core/phase2/agent-runtime-adapter.ts` has useful lifecycle concepts (binding state, pre-execution revalidation, AbortSignal, execution record) but imports generic legacy Supabase clients and uses an in-process execution-record Map. It does not establish a customer workload identity, outbound-only channel, customer network placement, durable task lease, or connector-specific allowlist. It is not safe to extend directly into an on-premises connector worker before its persistence and authority boundaries are replaced.

### 2.5 Existing connector and queue audits remain relevant

- I51 found Odoo's real server-side connector path deliberately fail-closed; connector types/demo definitions are not live Oracle integration.
- I56 found no durable production queue/worker lease protocol; some execution paths are simulations or in-memory.
- I33 disabled an unsafe legacy queue consumer; tracked producer/scheduler evidence was absent.
- I25 found desktop persistence/device identity are Map-backed and no native IPC command allowlist was verified.
- I59 found customer connection records partly local/demo state and the SQL query route is a platform-admin diagnostic tool, not the Business Domain connector runtime.

These audits collectively mean the on-premises capability is an architectural target, not a verified feature in the current repository.

## 3. Deployment profiles — one product contract, different placement

| Profile | Zoon control plane | Customer-side runtime | Customer data |
|---|---|---|---|
| Cloud SaaS | Zoon-hosted independent Zoon backend | Optional customer gateway when source systems are private | Remains in customer source systems; selected evidence may be stored per contract |
| Hybrid | Zoon-hosted independent control plane | Required gateway inside customer network for private sources | Operational records stay local; only scoped results/events traverse approved channel |
| Fully on-premises / sovereign | Customer-hosted Zoon control plane or approved sovereign installation | Runtime and connectors inside same customer-controlled environment | Customer-controlled storage and systems; outbound internet may be disabled by policy |

The same artifact, connector, policy, authorization and audit contracts should work across these profiles. Avoid separate product code paths with different security semantics. Deployment adapters differ; authorization invariants do not.

**Recommendation for first commercial release:** support Cloud and Hybrid as deployment profiles in the architecture, but implement one narrowly scoped read-only Hybrid connector vertical slice before claiming full on-premises capability. Fully on-premises control-plane installation requires a separate packaging, upgrade, backup, identity and supportability project.

## 4. Target topology

```text
Human User
   |
   v
Business Desktop / Web UI
   |  HTTPS: user session, UI requests only
   v
Zoon Control Plane (independent project)
   |  durable task + signed, short-lived task grant
   |  outbound delivery / relay channel
   v
Customer-Side Runtime Gateway  <---- outbound mTLS session ----> Zoon Relay
   |
   | private network, least-privilege service account
   v
Oracle / SQL Server / SAP / Workday / Customer APIs
```

The customer gateway should initiate the persistent outbound session (or poll a signed task endpoint if persistent WebSocket/gRPC is not allowed). Inbound firewall openings to the database are not required. The relay must not become a generic reverse tunnel or arbitrary shell. Its protocol should carry typed task envelopes, not arbitrary commands.

## 5. Identity and authorization boundaries

Keep these principals distinct:
- **Human user:** verified through Zoon Auth and customer identity federation where configured.
- **Device identity:** identifies a registered Desktop or gateway installation.
- **Workload identity:** identifies the running gateway service/process and its environment.
- **Connector identity:** identifies one configured customer source connection.
- **Worker identity:** identifies a particular worker instance/lease owner.
- **Task capability:** short-lived authority for one task, connector, operation, resource scope and action.

Before execution, the gateway must validate:
1. signed artifact digest, version, publisher and certification status;
2. task signature, tenant/project/deployment binding and expiry;
3. workload identity and gateway registration status;
4. exact connector and operation allowlist;
5. entity/resource filters and allowed fields;
6. grant version, approval state, entitlement and revocation freshness;
7. policy version and customer-side local policy constraints;
8. idempotency key and task lease/fencing token.

A task payload containing `tenantId`, `userId`, `connectionId` or `approved=true` is not authority. The gateway resolves these references against locally verified signed grants or a server-authorized task envelope. If control-plane authorization cannot be verified, only explicitly permitted offline tasks may continue.

## 6. Network and transport requirements

- Gateway-to-control-plane is outbound-only over TLS 1.2+ (prefer TLS 1.3 where available), with mutual TLS or equivalent device/workload proof.
- Use certificate pinning or a managed trust-anchor rotation protocol with overlapping keys and expiry.
- Do not expose customer DB ports, RDP, SSH, generic TCP forwarding or arbitrary host access to the public internet.
- Use explicit egress destinations, DNS policy, proxy support and customer firewall documentation.
- Protect against SSRF: connector endpoints must be admin-provisioned and validated; block link-local/metadata addresses, unexpected private ranges, DNS rebinding and redirects outside allowlists as appropriate to the customer network topology.
- Keep connector-specific protocols separate: Oracle Fusion REST, Oracle EBS APIs, Oracle Database, SQL Server, SAP and Workday are different connector contracts.
- Prefer outbound HTTPS/gRPC/WebSocket task transport. If customer policy forbids long-lived connections, use short polling with signed cursors and bounded response sizes.
- Gateway must not expose a local unauthenticated HTTP control port. Local admin operations require OS-level identity and explicit authorization.
- No generic shell execution, arbitrary SQL, file browsing or unrestricted network access through the gateway.

## 7. Runtime isolation and local secret custody

The gateway is a privileged bridge to customer data and must be treated as a high-value security boundary.

Required controls:
- Run under a dedicated low-privilege OS service account, not an interactive administrator.
- Separate the gateway service from Desktop UI processes and browser renderer processes.
- Use OS keychain/DPAPI, Windows Credential Manager, macOS Keychain, Linux Secret Service or a customer-managed vault for secrets; never hardcode or derive a reusable master key from a public device hash.
- Keep secrets out of task payloads, logs, crash reports, telemetry, browser storage and Desktop IPC responses.
- Prefer secret references and short-lived OAuth credentials; support rotation and revocation without reinstalling the product.
- Use signed, version-pinned connector packages and dependency locks; deny unsigned plugins.
- Apply OS/container sandboxing and filesystem/network allowlists to connector subprocesses. A TypeScript class named Sandbox is not a security boundary.
- Separate customer data buffers from telemetry and control-plane message serialization.
- Encrypt local queues/checkpoints and backups; define disk-full, power-loss, restore and key-loss behavior.
- Patch gateway runtime through signed staged updates with rollback protection and compatibility checks.

For the initial release, do not promise secure execution of arbitrary third-party developer code inside the gateway. Allow only Zoon-certified connector operations and a restricted capability model. Expand to untrusted plugin isolation only after a real OS/container sandbox and security testing exist.

## 8. Durable task protocol and offline behavior

The gateway should receive a durable task envelope containing:
- task ID and idempotency key;
- tenant/project/deployment and gateway registration references;
- exact artifact digest/version and connector/mapping version;
- operation and resource scope;
- purpose, policy version and approval/action envelope hash;
- issued/expiry times, grant/revocation version and signature;
- retry classification and expected result contract.

Execution lifecycle:
`RECEIVED → VERIFIED → CLAIMED → RUNNING → RESULT_PENDING_ACK → ACKNOWLEDGED`
with terminal alternatives `DENIED`, `EXPIRED`, `REVOKED`, `FAILED`, `UNKNOWN_OUTCOME`.

- Claim tasks with lease owner, lease expiry and monotonically increasing fencing token.
- Persist state transitions and checkpoints durably; commit result/outbox before acknowledging.
- Use idempotency keys for repeatable reads and source-supported idempotency/reconciliation for writes.
- On reconnect, reconcile pending task IDs, result acknowledgements, grant versions and cursors before fetching new work.
- A disconnected gateway cannot assume revocation state is current. Define bounded offline grace by task risk and capability; high-risk writes require online revalidation.
- Offline mode should default to local drafting, cached approved artifacts and low-risk read-only work over previously authorized local data. It must not permit new grants, new connector secrets, high-risk approvals or unbounded writes.
- If revocation freshness exceeds the permitted window, fail closed for affected capabilities.
- Do not promise “exactly once” execution against arbitrary ERPs. Provide at-least-once delivery with idempotency and reconciliation, and document where source systems cannot guarantee deduplication.

## 9. Data residency and telemetry

Default data flow:
- Customer operational payloads remain inside the customer's network and source systems.
- Only task status, minimal metrics, redacted error categories and non-reversible identifiers/hashes leave the gateway by default.
- Results required by an authorized user may be returned to the control plane transiently or stored in the independent Zoon DB under tenant-specific retention policy.
- Large files and customer documents use explicit customer-approved storage location and retention, not automatic memory ingestion.
- Do not send prompts, SQL rows, HR records, invoice details, secrets, or full stack traces to Mother Core telemetry.
- Make data residency, retention, support access, backup and disaster recovery explicit deployment settings and customer contract terms.

A hash is not automatically anonymous: stable hashes may still be linkable. Telemetry minimization must be based on data classification and threat model, not merely hashing identifiers.

## 10. Desktop product responsibilities

**Developer Desktop**
- local agent/workflow/skill authoring and testing against mocks or explicitly configured development endpoints;
- signed artifact build, validation and export;
- no production customer secrets or unrestricted production network access by default.

**Business Desktop**
- user sign-in, workspace, approvals and status/results display;
- submits authorized business requests to the control plane;
- never stores shared connector credentials or directly opens database connections from the renderer;
- may support offline viewing of explicitly cached/authorized records with freshness labels.

**Customer-Side Runtime Gateway**
- independent install/service lifecycle, health, identity, connector credentials, task execution and durable local checkpoints;
- managed by customer IT/security and registered to one customer deployment;
- not bundled as an invisible always-on Desktop subprocess. It may be delivered by the same installer only if it remains a separately managed OS service with distinct permissions and upgrade controls.

## 11. Recommended implementation sequence

1. **Contract first (before B1):** freeze deployment profile, gateway principal, typed task envelope, connector operation contract, data residency and offline policy. This can be documented and reviewed without creating a database.
2. **B1/B2:** create the independent Zoon control-plane database only after B0 closure and explicit owner approval; persist gateway registrations, connector metadata/grants, task queue/leases, revocation versions and audit/outbox.
3. **First runtime vertical slice:** one Linux or Windows customer-side service, one read-only connector, one entity, outbound mTLS, short-lived scoped grant, no arbitrary SQL, no writes, no local UI dependency.
4. **Durability:** leases/fencing/idempotency/checkpoint/result acknowledgement and crash recovery.
5. **Secret custody:** OS keychain or customer vault integration, rotation and revocation.
6. **Isolation:** service account, network allowlist, signed connector package and OS-enforced sandbox for connector subprocesses.
7. **Desktop integration:** Business Desktop requests a task; gateway status/results appear in UI. Desktop does not proxy raw DB credentials.
8. **Hybrid acceptance:** prove DB port is not internet reachable; gateway reaches source privately; revoke gateway/grant; disconnect/reconnect; test stale data and partial results; verify no customer payload in telemetry.
9. **Only later:** write-capable operations, CDC/sync, arbitrary developer plugin runtime and fully on-prem control-plane packaging.

## 12. Acceptance tests

- No inbound public connection to customer database is required.
- Gateway establishes outbound authenticated channel only to approved control-plane/relay destinations.
- A fake tenant/user/connection/approval field in task payload cannot grant authority.
- Revoked gateway, task grant, artifact or connector is denied.
- Expired or stale grant blocks high-risk execution while offline.
- A gateway cannot execute an operation outside its connector allowlist or resource scope.
- Desktop renderer cannot read connector secrets or invoke arbitrary native commands.
- Gateway service runs under least-privilege OS identity.
- Local secret material is protected by OS keychain/customer vault and is not derived from public identifiers.
- Crash/restart recovers tasks without duplicate side effects; stale fencing tokens cannot commit.
- Unknown write outcome triggers reconciliation, not blind retry.
- Customer payloads and secrets do not appear in telemetry/logs/crash reports.
- Connector package signature, digest, compatibility and rollback policy are enforced.
- Revocation and trust-anchor rotation work across connected and bounded-offline states.
- A compromised Desktop UI cannot issue raw SQL or arbitrary network commands through the gateway.
- Customer network segmentation and DNS/SSRF protections are tested.
- Cloud, Hybrid and On-prem deployment profiles preserve identical authorization semantics.

## 13. Files and prior evidence reviewed

- `src/core/desktop/desktop-business-runtime.ts`
- `src/core/desktop/desktop-shell-bridge.ts`
- `src/core/desktop/desktop-sandbox-engine.ts`
- `src/core/desktop/device-identity-engine.ts`
- `src/core/desktop/desktop-file-persistence.ts`
- `src/core/desktop/desktop-workspace-storage.ts`
- `src/core/security/credential-broker-service.ts`
- `src/core/security/credential-proxy-integration.ts`
- `src/core/mother-core/client-runtime-deployment-node.ts`
- `src/core/mother-core/client-runtime-host-engine.ts`
- `src/core/phase2/agent-runtime-adapter-contracts.ts`
- `src/core/phase2/agent-runtime-adapter.ts`
- `src/services/connector-runtime-validator.ts`
- `package.json` and recursive tracked tree search for Tauri/Electron/native packaging/service manifests
- `docs/ZOON_TRACK_A15_I25_DESKTOP_AND_WORKER_BOUNDARY_AUDIT.md`
- `docs/ZOON_TRACK_A15_I33_QUEUE_PRODUCER_SCHEDULER_AND_WORKER_CONTAINMENT.md`
- I51, I56 and I59 audit conclusions

## 14. Change and verification record

- I60 adds this documentation file only.
- No runtime source, package dependency, lockfile, SQL, migration, database, Supabase project, environment variable, credential, saved connection, customer endpoint, Remony resource, Neon configuration, deployment or desktop installer was changed.
- No tests, local scanner, typecheck, lint, build, native packaging or customer network test was executed.
- The audit establishes repository-source evidence only; it does not prove any customer's firewall, ERP, OS keychain, hypervisor, container runtime or network configuration.
- **B0 remains OPEN.** B1 creation remains blocked pending B0 closure and explicit owner approval.
