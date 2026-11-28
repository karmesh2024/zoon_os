import {
  RefinedRevocationContract,
  MotherCoreClientRuntimeProtocol,
  DeploymentArtifactPackage,
  ProductManifestSpec,
} from '../runtime-deployment-contract';
import { ClientRuntimeDeploymentNode } from '../client-runtime-deployment-node';
import { CredentialProxyIntegration } from '../../security/credential-proxy-integration';
import { RealCryptoEngine } from '../../security/real-crypto-engine';
import { SignedClientEntitlementContract } from '../sovereign-distribution-runtime-contract';
import { MotherCoreSovereignStore } from '../sovereign-repository-service';

describe('Phase L — Real Customer Pilot Readiness Certification', () => {
  beforeEach(() => {
    RefinedRevocationContract.clearAll();
    MotherCoreClientRuntimeProtocol.clearTelemetry();
    CredentialProxyIntegration.clearAll();
    MotherCoreSovereignStore.clearAll();
  });

  // ============================================================================
  // L0: RUNTIME DEPLOYMENT CONTRACT FREEZE & REFINED REVOCATION
  // ============================================================================
  describe('L0 — Runtime Deployment Contract Freeze & Refined Revocation', () => {
    test('L0.1: Mode A (Developer Suspension) blocks new deployments but preserves existing customer runtimes', () => {
      RefinedRevocationContract.suspendDeveloper('dev_susp_101', 'تأخر سداد الاشتراك التجاري للمطور');

      // 1. New Deployment/Activation -> BLOCKED
      const outcomeNew = RefinedRevocationContract.evaluateRuntimeRevocation({
        developerId: 'dev_susp_101',
        productId: 'prod_hr_01',
        sha256Hash: 'hash_abc_123',
        isNewDeploymentOrActivation: true,
      });

      expect(outcomeNew.allowed).toBe(false);
      expect(outcomeNew.decisionCode).toBe('BLOCKED_DEVELOPER_SUSPENDED');

      // 2. Existing Customer Runtime Execution -> ALLOWED
      const outcomeExisting = RefinedRevocationContract.evaluateRuntimeRevocation({
        developerId: 'dev_susp_101',
        productId: 'prod_hr_01',
        sha256Hash: 'hash_abc_123',
        isNewDeploymentOrActivation: false,
      });

      expect(outcomeExisting.allowed).toBe(true);
      expect(outcomeExisting.decisionCode).toBe('EXECUTION_ALLOWED');
    });

    test('L0.2: Mode B (Product Entitlement Revocation) blocks activation and new deployments', () => {
      RefinedRevocationContract.revokeProductEntitlement(
        'prod_procurement_v1',
        'إلغاء الترخيص الخاص بهذا المنتج للمؤسسة',
        true // allow existing runtime
      );

      const outcomeNew = RefinedRevocationContract.evaluateRuntimeRevocation({
        developerId: 'dev_alpha',
        productId: 'prod_procurement_v1',
        sha256Hash: 'hash_proc_888',
        isNewDeploymentOrActivation: true,
      });

      expect(outcomeNew.allowed).toBe(false);
      expect(outcomeNew.decisionCode).toBe('BLOCKED_PRODUCT_REVOKED');
    });

    test('L0.3: Mode C (Security Emergency) triggers instant kill switch with valid incident evidence', () => {
      const incident = {
        incidentId: 'INC_SEC_9901',
        reportedAt: new Date().toISOString(),
        severity: 'CRITICAL' as const,
        description: 'اكتشاف ثغرة أمنية حرجة في حزمة الفواتير',
        affectedArtifactHash: 'hash_compromised_9999999999999999999999999999999999999999999999999999999999999999',
        auditSignature: 'sig_audit_sec_team_official',
      };

      RefinedRevocationContract.registerSecurityEmergencyIncident(incident);

      const outcome = RefinedRevocationContract.evaluateRuntimeRevocation({
        developerId: 'dev_alpha',
        productId: 'prod_any',
        sha256Hash: incident.affectedArtifactHash,
        isNewDeploymentOrActivation: false,
      });

      expect(outcome.allowed).toBe(false);
      expect(outcome.decisionCode).toBe('BLOCKED_SECURITY_EMERGENCY');
      expect(outcome.evidence?.incidentId).toBe('INC_SEC_9901');
    });

    test('L0.4: Rejects Zero-PII telemetry payload if rawPrompt or customerData is attached', () => {
      expect(() => {
        MotherCoreClientRuntimeProtocol.pushTelemetry({
          nodeId: 'node-01',
          tenantIdHash: 'hash_tenant_1',
          artifactId: 'art-1',
          executionId: 'exec-1',
          totalTokensUsed: 100,
          executionDurationMs: 50,
          status: 'SUCCESS',
          auditedAt: new Date().toISOString(),
          rawPrompt: 'LEAKED_PII_PROMPT',
        } as any);
      }).toThrow('ZERO_PII_VIOLATION');
    });
  });

  // ============================================================================
  // L1: CLIENT RUNTIME DEPLOYMENT NODE
  // ============================================================================
  describe('L1 — Client Runtime Deployment Node Tests', () => {
    let node: ClientRuntimeDeploymentNode;
    let samplePkg: DeploymentArtifactPackage;

    beforeEach(() => {
      node = new ClientRuntimeDeploymentNode({
        nodeId: 'node_enterprise_riyadh_01',
        tenantId: 'tenant_hospital_org',
        environment: 'ON_PREMISE',
        trustedRuntimeVersion: '3.2.0',
        installedAt: new Date().toISOString(),
        status: 'ONLINE_CONNECTED',
        localIntegrityHash: 'hash_local_rt_locked',
      });

      const manifest: ProductManifestSpec = {
        packageId: 'pkg_test_101',
        productId: 'prod_hospital_po',
        packageName: 'حزمة أوامر شراء المستشفيات',
        version: '1.0.0',
        developerId: 'dev_medical_solutions',
        exportedAt: new Date().toISOString(),
        targetRuntimeVersion: '>=3.2.0',
        modelPolicy: { mode: 'gateway', allowedProviders: ['openai', 'anthropic'], maxCostMicroUsd: 500 },
        requiredCapabilities: ['po_approval', 'budget_check'],
        requiredConnections: ['conn_sap_erp'],
        requiredEntitlements: ['BASIC_EXECUTION'],
      };

      const bufferHex = Buffer.from(JSON.stringify(manifest)).toString('hex');
      const sha256Hash = RealCryptoEngine.hashSha256(bufferHex);

      samplePkg = {
        artifactId: 'art_hospital_po_v1',
        productId: manifest.productId,
        developerId: manifest.developerId,
        version: manifest.version,
        manifest,
        sha256Hash,
        ed25519Signature: 'sig_ed25519_verified_mock',
        packageBufferHex: bufferHex,
        compiledAt: new Date().toISOString(),
      };
    });

    test('L1.1: Installs package and verifies SHA256 integrity cleanly', () => {
      const res = node.installPackage(samplePkg);
      expect(res.installed).toBe(true);
      expect(res.sha256Verified).toBe(true);

      const installed = node.getInstalledPackage(samplePkg.artifactId);
      expect(installed).toBeDefined();
      expect(installed?.productId).toBe('prod_hospital_po');
    });

    test('L1.2: Rejects tampered package buffer with SHA256 mismatch', () => {
      const tamperedPkg = {
        ...samplePkg,
        packageBufferHex: Buffer.from('TAMPERED_CONTENT').toString('hex'),
      };

      expect(() => node.installPackage(tamperedPkg)).toThrow('INTEGRITY_FAIL');
    });

    test('L1.3: Evaluates local execution gate requiring Dual Approval', () => {
      node.installPackage(samplePkg);

      // Without Dual Approval -> BLOCKED
      const evalNoApproval = node.evaluateLocalExecutionGate({
        artifactId: samplePkg.artifactId,
        businessApproved: true,
        connectionApproved: false,
      });
      expect(evalNoApproval.allowed).toBe(false);
      expect(evalNoApproval.decisionCode).toBe('BLOCKED_DUAL_APPROVAL_MISSING');

      // With Dual Approval -> ALLOWED
      const evalApproved = node.evaluateLocalExecutionGate({
        artifactId: samplePkg.artifactId,
        businessApproved: true,
        connectionApproved: true,
      });
      expect(evalApproved.allowed).toBe(true);
      expect(evalApproved.decisionCode).toBe('EXECUTION_ALLOWED');
    });
  });

  // ============================================================================
  // L2: REAL INTEGRATION ENDPOINT & CREDENTIAL PROXY
  // ============================================================================
  describe('L2 — Real Integration Endpoint & Credential Proxy', () => {
    beforeEach(() => {
      CredentialProxyIntegration.registerEndpoint(
        'conn_sap_finance_prod',
        'https://sap-erp.hospital.local/api/v1/finance',
        'vault_ref_sap_sec_key_99',
        ['po_approval', 'budget_check']
      );
    });

    test('L2.1: Rejects raw API keys or passwords in registerEndpoint', () => {
      expect(() => {
        CredentialProxyIntegration.registerEndpoint(
          'conn_insecure',
          'https://api.test.com',
          'sk-proj-raw-secret-key-12345',
          ['read']
        );
      }).toThrow('SECURITY_VIOLATION');
    });

    test('L2.2: Issues scoped proxy session when Connection Owner Approval is granted', () => {
      const session = CredentialProxyIntegration.requestCapabilityProxySession({
        tenantId: 'tenant_hospital_org',
        connectionId: 'conn_sap_finance_prod',
        capabilityName: 'po_approval',
        connectionOwnerApproved: true,
        agentId: 'ag_auditor_01',
      });

      expect(session.sessionId).toBeDefined();
      expect(session.targetEndpoint).toBe('https://sap-erp.hospital.local/api/v1/finance');
      expect(session.maskedHeader).toContain('Bearer proxy_ref_');
      expect(session.vaultRef).toBe('vault_ref_sap_sec_key_99');
    });

    test('L2.3: Rejects proxy session request when Connection Owner Approval is false', () => {
      expect(() => {
        CredentialProxyIntegration.requestCapabilityProxySession({
          tenantId: 'tenant_hospital_org',
          connectionId: 'conn_sap_finance_prod',
          capabilityName: 'po_approval',
          connectionOwnerApproved: false,
          agentId: 'ag_auditor_01',
        });
      }).toThrow('CONNECTION_ACCESS_DENIED');
    });
  });

  // ============================================================================
  // L3: PILOT OPERATIONS END-TO-END EXECUTION LOOP
  // ============================================================================
  describe('L3 — Pilot Operations End-to-End Verification', () => {
    test('L3.1: Executes complete closed loop from node installation to capability execution & Zero-PII telemetry', () => {
      // 1. Initialize Client Runtime Node
      const node = new ClientRuntimeDeploymentNode({
        nodeId: 'node_pilot_e2e_01',
        tenantId: 'tenant_enterprise_pilot_org',
        environment: 'ON_PREMISE',
        trustedRuntimeVersion: '3.2.0',
        installedAt: new Date().toISOString(),
        status: 'ONLINE_CONNECTED',
        localIntegrityHash: 'hash_rt_secured',
      });

      // 2. Build & Install Deployment Package
      const manifest: ProductManifestSpec = {
        packageId: 'pkg_e2e_pilot_01',
        productId: 'prod_procurement_pilot',
        packageName: 'منتج اعتماد المشتريات التجريبي',
        version: '1.0.0',
        developerId: 'dev_zoon_certified',
        exportedAt: new Date().toISOString(),
        targetRuntimeVersion: '>=3.2.0',
        modelPolicy: { mode: 'gateway', allowedProviders: ['openai'], maxCostMicroUsd: 1000 },
        requiredCapabilities: ['read_po'],
        requiredConnections: ['conn_sap_e2e'],
        requiredEntitlements: ['BASIC_EXECUTION'],
      };

      const bufferHex = Buffer.from(JSON.stringify(manifest)).toString('hex');
      const sha256Hash = RealCryptoEngine.hashSha256(bufferHex);

      const pkg: DeploymentArtifactPackage = {
        artifactId: 'art_procurement_e2e',
        productId: manifest.productId,
        developerId: manifest.developerId,
        version: manifest.version,
        manifest,
        sha256Hash,
        ed25519Signature: 'sig_ed25519_pilot_pass',
        packageBufferHex: bufferHex,
        compiledAt: new Date().toISOString(),
      };

      node.installPackage(pkg);

      // 3. Register Credential Proxy Endpoint
      CredentialProxyIntegration.registerEndpoint(
        'conn_sap_e2e',
        'https://erp-pilot.enterprise.com/api',
        'vault_ref_sap_pilot_cred',
        ['read_po']
      );

      // 4. Request Credential Proxy Session (Connection Owner Approval = True)
      const proxySession = CredentialProxyIntegration.requestCapabilityProxySession({
        tenantId: 'tenant_enterprise_pilot_org',
        connectionId: 'conn_sap_e2e',
        capabilityName: 'read_po',
        connectionOwnerApproved: true,
        agentId: 'ag_procurement_e2e',
      });

      expect(proxySession).toBeDefined();

      // 5. Execute Capability on Client Runtime Node with Dual Approval
      const execResult = node.executeCapability({
        artifactId: pkg.artifactId,
        capabilityName: 'read_po',
        businessApproved: true,
        connectionApproved: true,
        executionPayload: { poNumber: 'PO-2026-9988', requestedAmount: 50000 },
      });

      expect(execResult.success).toBe(true);
      expect(execResult.resultData?.status).toBe('COMPLETED_SUCCESSFULLY');

      // 6. Verify Zero-PII Telemetry Emission
      const telemetry = MotherCoreClientRuntimeProtocol.getTelemetryBuffer();
      expect(telemetry.length).toBeGreaterThan(0);
      expect(telemetry[0].nodeId).toBe('node_pilot_e2e_01');
      expect((telemetry[0] as any).rawPrompt).toBeUndefined();
    });
  });
});
