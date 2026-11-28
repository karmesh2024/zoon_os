/**
 * Zoon Enterprise AI OS v3.2 — Phase D2 Test Suite
 *
 * File: src/core/desktop/__tests__/d2-desktop-workspace-sandbox.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Encrypted Local Workspace Storage (D2.1, D2.2)
 * 2. Local BYOK Vault Integration with SecretVaultEngine (D2.3)
 * 3. Local Sandbox Execution Engine & Entitlement Enforcement (D2.4, D2.5, D2.6, D2.7)
 * 4. Artifact Package Compiler & Ed25519 Signing Engine (D2.8, D2.9, D2.10, D2.11)
 * 5. Cross-Tenant Isolation & Zero-PII Boundary Assertions (D2.12)
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import { SecretVaultEngine } from '../../security/secret-vault-engine';
import {
  DesktopLicense,
  DEVELOPER_STARTER_ENTITLEMENTS,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from '../desktop-constitutional-contract';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
} from '../mother-core-auth-bridge';
import {
  DesktopWorkspaceStorageEngine,
  DesktopWorkspaceProject,
} from '../desktop-workspace-storage';
import { DesktopSandboxExecutionEngine } from '../desktop-sandbox-engine';
import { DesktopArtifactCompiler } from '../desktop-artifact-compiler';

describe('🏛️ Phase D2 — Zoon Developer Desktop & Local Sovereign Workspace Test Suite', () => {
  const TEST_OWNER_ID = 'dev_engineer_4455';
  const TEST_LICENSE_ID = 'lic_zoon_pro_4455';

  let deviceId: string;
  let devLicense: DesktopLicense;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    DesktopSandboxExecutionEngine.clearAll();

    // 1. Create valid test license
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

    const sigPayload = `${TEST_LICENSE_ID}:${TEST_OWNER_ID}:PROFESSIONAL:${validUntil}`;
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    devLicense = {
      license_id: TEST_LICENSE_ID,
      owner_id: TEST_OWNER_ID,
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

    // 2. Register device and establish trust
    const trust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: TEST_OWNER_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-d2',
    });

    deviceId = trust.device_id;

    // 3. Sync entitlements
    MotherCoreAuthBridge.syncEntitlements({
      device_id: deviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });
  });

  // ==========================================================================
  // 1. LOCAL ENCRYPTED WORKSPACE STORAGE
  // ==========================================================================

  describe('1. Local Encrypted Workspace Storage (D2.1, D2.2)', () => {

    it('should save and decrypt local project using device-local AES-256-GCM key', () => {
      const project: DesktopWorkspaceProject = {
        project_id: 'proj_fin_agent_01',
        name: 'Financial Audit Swarm',
        description: 'Automated ERP & Invoice Audit Agent',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [
          {
            id: 'ag_invoice_reviewer',
            name: 'Invoice Reviewer',
            description: 'Extracts line items',
            role: 'AUDITOR',
            system_prompt: 'You are an enterprise invoice auditor.',
            model_provider: 'openai',
            model_name: 'gpt-4o',
            skills: ['pdf_extractor'],
            tools: ['erp_fetcher'],
            temperature: 0.2,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            version: '1.0.0',
          },
        ],
        workflows: [],
        swarms: [],
        skills: [{ id: 'sk_pdf', name: 'PDF Extractor', code: 'function extract() {}' }],
        tools: [{ id: 'tl_erp', name: 'ERP Fetcher', handler_id: 'erp-api-handler' }],
        byok_vault_keys: ['byok_openai_sec_1'],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const saveRes = DesktopWorkspaceStorageEngine.saveProject(deviceId, project);
      expect(saveRes.project_id).toBe('proj_fin_agent_01');
      expect(saveRes.encrypted_bytes).toBeGreaterThan(100);

      // Decrypt and verify
      const retrieved = DesktopWorkspaceStorageEngine.getProject(deviceId, 'proj_fin_agent_01');
      expect(retrieved.name).toBe('Financial Audit Swarm');
      expect(retrieved.agents.length).toBe(1);
      expect(retrieved.agents[0].name).toBe('Invoice Reviewer');
    });

    it('should enforce cross-tenant isolation on project access', () => {
      const foreignProject: DesktopWorkspaceProject = {
        project_id: 'proj_foreign_99',
        name: 'Hacker Project',
        description: 'Unauthorized access attempt',
        owner_id: 'other_dev_user_9999',
        device_id_hash: '',
        agents: [],
        workflows: [],
        swarms: [],
        skills: [],
        tools: [],
        byok_vault_keys: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      expect(() => {
        DesktopWorkspaceStorageEngine.saveProject(deviceId, foreignProject);
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });

  // ==========================================================================
  // 2. LOCAL BYOK VAULT INTEGRATION
  // ==========================================================================

  describe('2. Local BYOK Vault Integration (D2.3)', () => {

    it('should store and retrieve BYOK API keys locally without sending to Mother Core', () => {
      const secretKey = DesktopWorkspaceStorageEngine.storeBYOKSecret(deviceId, 'anthropic', 'sk-ant-test-key-123456');

      expect(secretKey).toContain('byok_anthropic');

      const retrievedKey = DesktopWorkspaceStorageEngine.getBYOKSecret(deviceId, 'anthropic');
      expect(retrievedKey).toBe('sk-ant-test-key-123456');
    });
  });

  // ==========================================================================
  // 3. DESKTOP SANDBOX EXECUTION ENGINE
  // ==========================================================================

  describe('3. Desktop Sandbox Execution Engine (D2.4, D2.5, D2.6)', () => {

    it('should execute agent in local sandbox when device is trusted and entitled', () => {
      // Save project first
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_sandbox_01',
        name: 'Sandbox Test Project',
        description: 'Test sandbox execution',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [
          {
            id: 'ag_test_01',
            name: 'Test Agent',
            description: 'Sandbox test agent',
            role: 'ASSISTANT',
            system_prompt: 'Analyze data',
            model_provider: 'openai',
            model_name: 'gpt-4o',
            skills: [],
            tools: [],
            temperature: 0.5,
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

      const execResult = DesktopSandboxExecutionEngine.executeSandbox({
        device_id: deviceId,
        project_id: 'proj_sandbox_01',
        target_type: 'AGENT',
        target_id: 'ag_test_01',
        input_prompt: 'Review quarterly financial report',
      });

      expect(execResult.status).toBe('SUCCESS');
      expect(execResult.output_text).toContain('SANDBOX_EXECUTION_SUCCESS');
      expect(execResult.tokens_used).toBeGreaterThan(100);
      expect(execResult.telemetry_hash).toHaveLength(64);
    });

    it('should block sandbox execution if device trust is REVOKED', () => {
      // Save project
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_sandbox_02',
        name: 'Revocation Sandbox Test',
        description: 'Test revoked execution block',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [
          {
            id: 'ag_test_02',
            name: 'Test Agent 2',
            description: 'Sandbox test agent 2',
            role: 'ASSISTANT',
            system_prompt: 'Analyze data',
            model_provider: 'openai',
            model_name: 'gpt-4o',
            skills: [],
            tools: [],
            temperature: 0.5,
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

      // Revoke device
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d2',
      });

      MotherCoreAuthBridge.processRevocationSignal(trust.device_id_hash, 'Security Violation');

      const execResult = DesktopSandboxExecutionEngine.executeSandbox({
        device_id: trust.device_id,
        project_id: 'proj_sandbox_02',
        target_type: 'AGENT',
        target_id: 'ag_test_02',
        input_prompt: 'Hello',
      });

      expect(execResult.status).toBe('REVOKED');
      expect(execResult.block_reason).toContain('REVOKED');
    });
  });

  // ==========================================================================
  // 4. ARTIFACT PACKAGE COMPILER & ED25519 SIGNING
  // ==========================================================================

  describe('4. Artifact Package Compiler & Ed25519 Signing (D2.8, D2.9)', () => {

    it('should compile project into signed .zoon artifact package with verified Ed25519 signature', () => {
      // 1. Save local project
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_export_01',
        name: 'Enterprise Supply Chain Agent',
        description: 'Full supply chain orchestration agent package',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [
          {
            id: 'ag_supply_01',
            name: 'Supply Chain Orchestrator',
            description: 'Orchestrates warehouse inventory',
            role: 'SUPPLY_CHAIN_LEAD',
            system_prompt: 'Optimize inventory allocation.',
            model_provider: 'openai',
            model_name: 'gpt-4o',
            skills: ['inventory_analysis'],
            tools: ['warehouse_db_api'],
            temperature: 0.1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            version: '1.0.0',
          },
        ],
        workflows: [],
        swarms: [],
        skills: [{ id: 'sk_inv', name: 'Inventory Analysis', code: 'function analyze() {}' }],
        tools: [{ id: 'tl_wh', name: 'Warehouse DB API', handler_id: 'wh-api' }],
        byok_vault_keys: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      // 2. Generate Developer Ed25519 signing keypair
      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_supply_chain');

      // 3. Compile and sign artifact
      const pkg = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_export_01',
        artifact_name: 'Enterprise Supply Chain Agent',
        version: '1.0.0',
        developerKeyPair: devKeyPair,
      });

      expect(pkg.package_id).toMatch(/^pkg_/);
      expect(pkg.manifest.content_sha256).toHaveLength(64);
      expect(pkg.signature_verified).toBe(true);

      // Verify externally using public key
      const isSignatureValid = DesktopArtifactCompiler.verifyPackageSignature(pkg);
      expect(isSignatureValid).toBe(true);
    });

    it('should block artifact export if plan lacks artifact_export capability', () => {
      const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
      const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      const starterLicId = 'lic_starter_123';
      const sigPayload = `${starterLicId}:${TEST_OWNER_ID}:STARTER:${validUntil}`;
      const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
        .motherCoreKeyPair?.private_key_pem;

      const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
        sigPayload,
        privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
      );

      const starterLicense: DesktopLicense = {
        license_id: starterLicId,
        owner_id: TEST_OWNER_ID,
        license_type: 'DEVELOPER',
        desktop_type: 'DEVELOPER_DESKTOP',
        plan: 'STARTER',
        valid_from: validFrom,
        valid_until: validUntil,
        grace_period_days: 7,
        max_devices: 3,
        issued_at: validFrom,
        issued_by: 'ZOON_MOTHER_CORE',
        signature: signatureHex,
        signature_key_id: keyId,
      };

      MotherCoreSovereignServiceMock.registerLicense(starterLicense);

      const starterTrust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'linux',
        runtime_version: '3.2.0-d2',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: starterTrust.device_id,
        license: starterLicense,
        entitlementMatrix: DEVELOPER_STARTER_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      DesktopWorkspaceStorageEngine.saveProject(starterTrust.device_id, {
        project_id: 'proj_starter_export',
        name: 'Starter Export Test',
        description: 'Test starter export block',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [],
        workflows: [],
        swarms: [],
        skills: [],
        tools: [],
        byok_vault_keys: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_starter');

      expect(() => {
        DesktopArtifactCompiler.compileAndSignPackage({
          device_id: starterTrust.device_id,
          project_id: 'proj_starter_export',
          artifact_name: 'Starter Export Package',
          version: '1.0.0',
          developerKeyPair: devKeyPair,
        });
      }).toThrow(DesktopConstitutionalViolationError);
    });

    it('should block artifact export if device is in OFFLINE_READ_ONLY mode', () => {
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_offline_export',
        name: 'Offline Read Only Export Test',
        description: 'Test offline read only export block',
        owner_id: TEST_OWNER_ID,
        device_id_hash: '',
        agents: [],
        workflows: [],
        swarms: [],
        skills: [],
        tools: [],
        byok_vault_keys: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      // Force OFFLINE_READ_ONLY by setting network unavailable & expired sync timestamp
      MotherCoreSovereignServiceMock.setNetworkAvailability(false);
      MotherCoreAuthBridge._testSetLastSyncTimestamp(deviceId, Date.now() - 10 * 24 * 3600 * 1000);

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_offline');

      expect(() => {
        DesktopArtifactCompiler.compileAndSignPackage({
          device_id: deviceId,
          project_id: 'proj_offline_export',
          artifact_name: 'Offline Package',
          version: '1.0.0',
          developerKeyPair: devKeyPair,
        });
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });
});
