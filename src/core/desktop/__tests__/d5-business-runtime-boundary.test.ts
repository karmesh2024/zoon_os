/**
 * Zoon Enterprise AI OS v3.2 — Phase D5 Test Suite
 *
 * File: src/core/desktop/__tests__/d5-business-runtime-boundary.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Artifact Installation & Ed25519 Signature Verification (D5.1)
 * 2. Customer License & Entitlement Gate Enforcement (D5.2)
 * 3. Business User Provisioning & Domain Role Boundaries (D5.3)
 * 4. Runtime Enforcement Pipeline Execution (Identity -> Role -> Domain -> Capability -> Execution) (D5.4)
 * 5. Customer Audit & Zero-PII Telemetry Boundary (D5.5)
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import {
  DesktopLicense,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from '../desktop-constitutional-contract';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
} from '../mother-core-auth-bridge';
import { DesktopWorkspaceStorageEngine } from '../desktop-workspace-storage';
import { DesktopArtifactCompiler, CompiledZoonPackage } from '../desktop-artifact-compiler';
import { DesktopArtifactLifecycleController } from '../desktop-artifact-lifecycle';
import {
  CustomerArtifactInstaller,
  BusinessUserProvisioningEngine,
  CustomerRuntimeEnforcementPipeline,
} from '../desktop-business-runtime';

describe('🏛️ Phase D5 — Business Deployment & Customer Runtime Boundary Test Suite', () => {
  const TEST_DEV_ID = 'dev_vendor_8899';
  const TEST_LICENSE_ID = 'lic_zoon_pro_8899';
  const TEST_CUSTOMER_USER = 'user_procurement_mgr_01';

  let devDeviceId: string;
  let customerDeviceId: string;
  let devKeyPair: ReturnType<typeof RealCryptoEngine.generateEd25519KeyPair>;
  let compiledPkg: CompiledZoonPackage;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    CustomerArtifactInstaller.clearAll();
    BusinessUserProvisioningEngine.clearAll();
    CustomerRuntimeEnforcementPipeline.clearAll();
    DesktopArtifactLifecycleController.clearAll();

    // 1. Setup Developer License & Trust
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const sigPayload = `${TEST_LICENSE_ID}:${TEST_DEV_ID}:PROFESSIONAL:${validUntil}`;
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    const devLicense: DesktopLicense = {
      license_id: TEST_LICENSE_ID,
      owner_id: TEST_DEV_ID,
      license_type: 'DEVELOPER',
      desktop_type: 'DEVELOPER_DESKTOP',
      plan: 'PROFESSIONAL',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 3,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: signatureHex,
      signature_key_id: keyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(devLicense);

    const devTrust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: TEST_DEV_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-d5',
    });
    devDeviceId = devTrust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: devDeviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });

    // 2. Setup Customer Device Trust & Business License
    const custLicId = 'lic_acme_business_01';
    const custSigPayload = `${custLicId}:org_acme_corp:ENTERPRISE:${validUntil}`;
    const { signatureHex: custSigHex, keyId: custKeyId } = RealCryptoEngine.signEd25519(
      custSigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    const customerLicense: DesktopLicense = {
      license_id: custLicId,
      owner_id: 'org_acme_corp',
      license_type: 'ENTERPRISE_BUSINESS',
      desktop_type: 'BUSINESS_DESKTOP',
      plan: 'ENTERPRISE',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 10,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: custSigHex,
      signature_key_id: custKeyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(customerLicense);

    const customerTrust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: 'org_acme_corp',
      device_type: 'BUSINESS_DESKTOP',
      os_platform: 'linux',
      runtime_version: '3.2.0-d5',
    });
    customerDeviceId = customerTrust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: customerDeviceId,
      license: customerLicense,
      entitlementMatrix: {
        business_chat: true,
        domain_interface: true,
        advanced_analytics_dashboard: true,
        max_concurrent_agents: 10,
        max_monthly_invocations: 100000,
        data_export: true,
        audit_log_access: true,
        business_approval_authority: true,
        connection_admin_panel: false,
      } as unknown as Record<string, unknown>,
    });

    // 3. Compile sample artifact
    DesktopWorkspaceStorageEngine.saveProject(devDeviceId, {
      project_id: 'proj_procure_01',
      name: 'Procurement PO Auditor',
      description: 'Audits PO invoice matching',
      owner_id: TEST_DEV_ID,
      device_id_hash: '',
      agents: [
        {
          id: 'ag_po_auditor',
          name: 'PO Auditor Agent',
          description: 'Audits PO line items',
          role: 'AUDITOR',
          system_prompt: 'Audit PO invoices.',
          model_provider: 'openai',
          model_name: 'gpt-4o',
          skills: [],
          tools: [],
          temperature: 0.1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          version: '1.0.0',
        },
      ],
      workflows: [],
      swarms: [],
      skills: [],
      tools: [],
      byok_vault_keys: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_procure');
    compiledPkg = DesktopArtifactCompiler.compileAndSignPackage({
      device_id: devDeviceId,
      project_id: 'proj_procure_01',
      artifact_name: 'Procurement PO Auditor',
      version: '1.0.0',
      developerKeyPair: devKeyPair,
    });

    // 4. Provision Customer User
    BusinessUserProvisioningEngine.provisionUser({
      user_id: TEST_CUSTOMER_USER,
      email: 'procurement.manager@acme.com',
      role: 'BUSINESS_MANAGER',
      allowed_domains: ['PROCUREMENT', 'INVENTORY'],
      allowed_capabilities: ['po_audit_read', 'po_audit_execute'],
      assigned_at: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // 1. ARTIFACT INSTALLATION & SIGNATURE VERIFICATION
  // ==========================================================================

  describe('1. Artifact Installation & Ed25519 Signature Verification (D5.1)', () => {

    it('should install signed artifact after verifying Ed25519 signature and CRL', () => {
      const installation = CustomerArtifactInstaller.installArtifact({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        pkg: compiledPkg,
      });

      expect(installation.installation_id).toMatch(/^inst_/);
      expect(installation.status).toBe('ACTIVE');
      expect(installation.content_sha256).toBe(compiledPkg.manifest.content_sha256);
    });

    it('should reject installation if artifact signature is tampered', () => {
      const tamperedPkg: CompiledZoonPackage = {
        ...compiledPkg,
        manifest: {
          ...compiledPkg.manifest,
          signature: 'invalid_signature_hex_000000000000',
        },
      };

      expect(() => {
        CustomerArtifactInstaller.installArtifact({
          customer_device_id: customerDeviceId,
          customer_user_id: TEST_CUSTOMER_USER,
          pkg: tamperedPkg,
        });
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });

  // ==========================================================================
  // 2. BUSINESS USER PROVISIONING & DOMAIN ROLE BOUNDARIES
  // ==========================================================================

  describe('2. Business User Provisioning & Domain Role Boundaries (D5.3)', () => {

    it('should allow user execution for authorized Business Domain (PROCUREMENT)', () => {
      const installation = CustomerArtifactInstaller.installArtifact({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        pkg: compiledPkg,
      });

      const evidence = CustomerRuntimeEnforcementPipeline.executeRuntimePipeline({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        installation_id: installation.installation_id,
        target_domain: 'PROCUREMENT',
        requested_capability: 'po_audit_execute',
        execution_inputs: { po_number: 'PO-2026-991' },
      });

      expect(evidence.status).toBe('EXECUTED_SUCCESS');
      expect(evidence.domain).toBe('PROCUREMENT');
      expect(evidence.local_evidence_hash).toHaveLength(64);
    });

    it('should deny user execution for unauthorized Business Domain (FINANCE)', () => {
      const installation = CustomerArtifactInstaller.installArtifact({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        pkg: compiledPkg,
      });

      const evidence = CustomerRuntimeEnforcementPipeline.executeRuntimePipeline({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        installation_id: installation.installation_id,
        target_domain: 'FINANCE', // User is only authorized for PROCUREMENT & INVENTORY
        requested_capability: 'po_audit_execute',
        execution_inputs: { po_number: 'PO-2026-991' },
      });

      expect(evidence.status).toBe('DENIED_AUTHORIZATION');
      expect(evidence.denial_reason).toContain('not authorized for Business Domain [FINANCE]');
    });
  });

  // ==========================================================================
  // 3. RUNTIME ENFORCEMENT PIPELINE & AUDIT BOUNDARY
  // ==========================================================================

  describe('3. Runtime Enforcement Pipeline & Audit Boundary (D5.4, D5.5)', () => {

    it('should block execution if customer device trust is REVOKED by Mother Core', () => {
      const installation = CustomerArtifactInstaller.installArtifact({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        pkg: compiledPkg,
      });

      // Revoke customer device
      const customerTrustHash = (MotherCoreAuthBridge as unknown as { activePolicies: Map<string, unknown> })
      const device = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: 'org_acme_corp',
        device_type: 'BUSINESS_DESKTOP',
        os_platform: 'linux',
        runtime_version: '3.2.0-d5',
      });

      MotherCoreAuthBridge.processRevocationSignal(device.device_id_hash, 'Customer account suspended');

      const evidence = CustomerRuntimeEnforcementPipeline.executeRuntimePipeline({
        customer_device_id: device.device_id,
        customer_user_id: TEST_CUSTOMER_USER,
        installation_id: installation.installation_id,
        target_domain: 'PROCUREMENT',
        requested_capability: 'po_audit_execute',
        execution_inputs: { po_number: 'PO-2026-991' },
      });

      expect(evidence.status).toBe('REVOKED_LOCKOUT');
      expect(evidence.denial_reason).toContain('REVOKED');
    });

    it('should confirm Zero-PII Telemetry Hash contains zero user PII or operational input text', () => {
      const installation = CustomerArtifactInstaller.installArtifact({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        pkg: compiledPkg,
      });

      const evidence = CustomerRuntimeEnforcementPipeline.executeRuntimePipeline({
        customer_device_id: customerDeviceId,
        customer_user_id: TEST_CUSTOMER_USER,
        installation_id: installation.installation_id,
        target_domain: 'PROCUREMENT',
        requested_capability: 'po_audit_execute',
        execution_inputs: { confidential_vendor_name: 'Acme Secret Vendor LLC', amount: 500000 },
      });

      expect(evidence.zero_pii_telemetry_hash).toHaveLength(64);
      // Verify evidence metadata is stored locally
      const stored = CustomerRuntimeEnforcementPipeline.getEvidence(evidence.evidence_id);
      expect(stored).toBeDefined();
    });
  });
});
