/**
 * Zoon Enterprise AI OS v3.2 — Phase I4 Certification Test Suite
 * End-to-End Field Pipeline & Complete Closed Loop Milestone I-Alpha Certification
 *
 * File Path: src/tests/mother-core/sovereign-field-pipeline-certification.test.ts
 */

import {
  DeveloperArtifactPublisher,
  DeveloperPublishRequest,
} from '../../core/developer-platform/developer-artifact-publisher';
import {
  SignedClientEntitlementContract,
  RevocationGraceContract,
  TrustAnchorKeyLifecycleContract,
  ProductDistributionDeploymentContract,
  LocalIntegrityAttestation,
  ClientRuntimeExecutionRequest,
} from '../../core/mother-core/sovereign-distribution-runtime-contract';
import { MotherCoreSovereignStore } from '../../core/mother-core/sovereign-repository-service';
import { ClientRuntimeHostEngine } from '../../core/mother-core/client-runtime-host-engine';
import { RealCryptoEngine, Ed25519KeyPair } from '../../core/security/real-crypto-engine';

describe('Zoon Enterprise AI OS v3.2 — Phase I Milestone I-Alpha Complete Closed Loop Certification', () => {
  let motherCoreKeyPair: Ed25519KeyPair;
  let developerKeyPair: Ed25519KeyPair;

  beforeAll(() => {
    motherCoreKeyPair = RealCryptoEngine.generateEd25519KeyPair('mother_core_field_key');
    developerKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_acme_field_key');
  });

  beforeEach(() => {
    RevocationGraceContract.clearCache();
    TrustAnchorKeyLifecycleContract.resetTrustKeys();
    ProductDistributionDeploymentContract.clearBindings();
  });

  test('Milestone I-Alpha — Complete Closed Loop Execution (Developer Build ➔ Sign ➔ Register ➔ Entitle ➔ Client Offline Run ➔ Telemetry Sync)', () => {
    // 1. DEVELOPER STUDIO: Build & Sign Artifact
    const publishReq: DeveloperPublishRequest = {
      developerId: 'dev_acme_corp',
      artifactId: 'art_procurement_delay_swarm',
      version: '2.1.0',
      manifestCapabilities: ['network.http_read', 'data.canonical_transform'],
      requiredRuntimeVersion: '3.2.0',
      compatibleConnectors: ['conn-sap-s4hana'],
      requiredEntitlements: ['ent_procurement_suite'],
      distributionChannel: 'STABLE',
      workspacePayload: {
        agents: [{ id: 'ag-delay-01', name: 'Delay Analyzer Agent' }],
        workflows: [{ id: 'wf-proc-01', name: 'PO Procurement Workflow' }],
        swarms: [{ id: 'sw-delay-team', name: 'Procurement Delay Swarm' }],
        skills: [{ id: 'sk-sap-read', name: 'SAP Reader Skill' }],
        tools: [{ id: 'tl-calc-delay', name: 'Delay Calculator Tool' }],
      },
      developerKeyPair,
    };

    const publishResult = DeveloperArtifactPublisher.publishArtifact(publishReq);
    expect(publishResult.success).toBe(true);
    expect(publishResult.artifactRecord.status).toBe('PUBLISHED');

    // VERIFY PERSISTENCE: Check record in MotherCoreSovereignStore
    const storedArtifact = MotherCoreSovereignStore.getArtifactRegistryRecord('art_procurement_delay_swarm', '2.1.0');
    expect(storedArtifact).toBeDefined();
    expect(storedArtifact.sha256Checksum).toBe(publishResult.sha256Checksum);

    // 2. MOTHER CORE CONTROL PLANE: Issue Signed Client Entitlement & Bind Deployment
    const entitlementToken = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_saudi_aramco_01',
      productId: 'prod_procurement_ai_os',
      grantedCapabilities: ['network.http_read', 'data.canonical_transform'],
      maxConcurrentSwarms: 20,
      offlineGracePeriodHours: 168, // Enterprise 168h
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 60,
      motherCoreKeyPair,
    });

    MotherCoreSovereignStore.saveClientEntitlementToken(entitlementToken);
    expect(MotherCoreSovereignStore.getClientEntitlementToken(entitlementToken.entitlementTokenId)).toEqual(entitlementToken);

    // Bind Product Deployment
    const binding = ProductDistributionDeploymentContract.bindProductDeployment(
      'prod_procurement_ai_os',
      'art_procurement_delay_swarm',
      '2.1.0',
      'tenant_saudi_aramco_01',
      'node_dhahran_primary_01',
      ['STABLE']
    );
    MotherCoreSovereignStore.saveProductDeploymentBinding(binding);

    // 3. CLIENT RUNTIME NODE: Offline Execution & 10-Factor Allow Matrix Verification
    const packageBuffer = Buffer.from(JSON.stringify(publishReq.workspacePayload), 'utf8');

    const localIntegrity: LocalIntegrityAttestation = {
      runtimeBuildHash: 'hash_runtime_v3.2_official',
      secureConfigurationHash: 'hash_sec_cfg_dhahran_node',
      artifactIntegrity: true,
      trustedRuntimeVersion: '3.2.0',
    };

    const execReq: ClientRuntimeExecutionRequest = {
      tenantId: 'tenant_saudi_aramco_01',
      artifactId: 'art_procurement_delay_swarm',
      artifactVersion: '2.1.0',
      packageBuffer,
      entitlementToken,
      requestedCapabilities: ['network.http_read'],
      localIntegrity,
      currentClientTime: new Date().toISOString(),
      isOnlineConnected: false, // 100% OFFLINE EXECUTION
      developerLicenseStatus: 'SUSPENDED', // CONSTITUTIONAL RULE: Developer suspension does NOT stop active customer entitlement!
    };

    const outcome = ClientRuntimeHostEngine.executeClientTask(execReq);
    expect(outcome.allowed).toBe(true);
    expect(outcome.decisionResult.decisionCode).toBe('EXECUTION_ALLOWED');
    expect(outcome.executionOutput).toBeDefined();
    expect(outcome.executionOutput.agentsCount).toBe(1);
    expect(outcome.executionOutput.swarmsCount).toBe(1);

    // 4. ZERO CUSTOMER OPERATIONAL DATA TELEMETRY SYNC
    const telemetryEvents = MotherCoreSovereignStore.getOperationalTelemetryEvents();
    expect(telemetryEvents.length).toBeGreaterThan(0);
    const lastTelemetry = telemetryEvents[telemetryEvents.length - 1];
    expect(lastTelemetry.executionStatus).toBe('SUCCESS');
    expect(lastTelemetry.tenantIdHash).not.toBe('tenant_saudi_aramco_01'); // Pseudonymous hash!

    // Assert NO customer operational fields in telemetry
    expect((lastTelemetry as any).rawPrompt).toBeUndefined();
    expect((lastTelemetry as any).documentContent).toBeUndefined();
  });

  test('Milestone I-Alpha — Signed CRL Revocation Enforcement (Immediate Local Deny)', () => {
    // Issue Entitlement
    const entitlementToken = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_hospital_east',
      productId: 'prod_hr',
      grantedCapabilities: ['data.read'],
      maxConcurrentSwarms: 2,
      offlineGracePeriodHours: 24,
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 30,
      motherCoreKeyPair,
    });

    // Issue Signed CRL revoking token
    const crl = RevocationGraceContract.issueRevocationList(
      [entitlementToken.entitlementTokenId],
      [],
      motherCoreKeyPair
    );
    RevocationGraceContract.updateLocalRevocationCache(crl);

    const packageBuffer = Buffer.from(JSON.stringify({ agents: [] }), 'utf8');
    const localIntegrity: LocalIntegrityAttestation = {
      runtimeBuildHash: 'hash_runtime',
      secureConfigurationHash: 'hash_cfg',
      artifactIntegrity: true,
      trustedRuntimeVersion: '3.2.0',
    };

    const execReq: ClientRuntimeExecutionRequest = {
      tenantId: 'tenant_hospital_east',
      artifactId: 'art_hr',
      artifactVersion: '1.0.0',
      packageBuffer,
      entitlementToken,
      requestedCapabilities: ['data.read'],
      localIntegrity,
      currentClientTime: new Date().toISOString(),
      isOnlineConnected: false,
    };

    const outcome = ClientRuntimeHostEngine.executeClientTask(execReq);
    expect(outcome.allowed).toBe(false);
    expect(outcome.decisionResult.decisionCode).toBe('SECURITY_REVOKED');
  });
});
