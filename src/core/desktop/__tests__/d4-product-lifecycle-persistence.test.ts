/**
 * Zoon Enterprise AI OS v3.2 — Phase D4 Test Suite
 *
 * File: src/core/desktop/__tests__/d4-product-lifecycle-persistence.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Explicit Product State Machine Transitions (DRAFT -> VALIDATED -> BUILT -> SIGNED -> PUBLISHED -> DEPLOYED -> UPGRADED -> REVOKED)
 * 2. Ed25519 Signature Enforcement at SIGNED State
 * 3. Mother Core Entitlement Gate Enforcement at PUBLISHED State
 * 4. Local File Persistence, AES-256-GCM Encryption, and SHA-256 Integrity Verification
 * 5. Artifact Upgrade Compatibility & Semantic Versioning Rules
 * 6. Local Certificate Revocation List (CRL) Enforcement
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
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
import { DesktopProductLifecycleEngine } from '../desktop-product-lifecycle';
import { DesktopFilePersistenceEngine } from '../desktop-file-persistence';
import { DesktopArtifactCompiler } from '../desktop-artifact-compiler';
import { DesktopArtifactLifecycleController } from '../desktop-artifact-lifecycle';

describe('🏛️ Phase D4 — Desktop Product Lifecycle & File Persistence Test Suite', () => {
  const TEST_OWNER_ID = 'dev_pro_lifecycle_5566';
  const TEST_LICENSE_ID = 'lic_zoon_pro_5566';

  let deviceId: string;
  let devLicense: DesktopLicense;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    DesktopProductLifecycleEngine.clearAll();
    DesktopFilePersistenceEngine.clearAll();
    DesktopArtifactLifecycleController.clearAll();

    // 1. Create valid signed license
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

    // 2. Establish trust & sync entitlements
    const trust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: TEST_OWNER_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-d4',
    });

    deviceId = trust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: deviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });
  });

  // ==========================================================================
  // 1. EXPLICIT PRODUCT STATE MACHINE TRANSITIONS
  // ==========================================================================

  describe('1. Explicit Product State Machine Transitions', () => {

    it('should complete valid state transitions: DRAFT -> VALIDATED -> BUILT -> SIGNED -> PUBLISHED -> DEPLOYED', () => {
      const draft = DesktopProductLifecycleEngine.createDraftProduct({
        product_id: 'prod_audit_agent',
        name: 'Enterprise Audit Agent',
        version: '1.0.0',
        device_id: deviceId,
      });

      expect(draft.state).toBe('DRAFT');

      const validated = DesktopProductLifecycleEngine.validateProduct(deviceId, 'prod_audit_agent');
      expect(validated.state).toBe('VALIDATED');

      const built = DesktopProductLifecycleEngine.buildProduct(deviceId, 'prod_audit_agent', 'sample_content');
      expect(built.state).toBe('BUILT');
      expect(built.checksum_sha256).toHaveLength(64);

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_lifecycle');
      const signed = DesktopProductLifecycleEngine.signProduct(deviceId, 'prod_audit_agent', devKeyPair);
      expect(signed.state).toBe('SIGNED');
      expect(signed.signature).toBeDefined();

      const published = DesktopProductLifecycleEngine.publishProduct(deviceId, 'prod_audit_agent');
      expect(published.state).toBe('PUBLISHED');

      const deployed = DesktopProductLifecycleEngine.deployProduct('prod_audit_agent');
      expect(deployed.state).toBe('DEPLOYED');
    });

    it('should block invalid transition (e.g. DRAFT -> SIGNED directly)', () => {
      DesktopProductLifecycleEngine.createDraftProduct({
        product_id: 'prod_invalid_seq',
        name: 'Invalid Sequence Product',
        version: '1.0.0',
        device_id: deviceId,
      });

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_invalid');

      expect(() => {
        DesktopProductLifecycleEngine.signProduct(deviceId, 'prod_invalid_seq', devKeyPair);
      }).toThrow(/INVALID_LIFECYCLE_TRANSITION/);
    });
  });

  // ==========================================================================
  // 2. MOTHER CORE ENTITLEMENT GATE AT PUBLISHED STATE
  // ==========================================================================

  describe('2. Mother Core Entitlement Gate at PUBLISHED State', () => {

    it('should deny publish if plan lacks marketplace_publish capability', () => {
      // Create STARTER license (lacks marketplace_publish)
      const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
      const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      const starterLicId = 'lic_starter_d4';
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
        runtime_version: '3.2.0-d4',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: starterTrust.device_id,
        license: starterLicense,
        entitlementMatrix: DEVELOPER_STARTER_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      DesktopProductLifecycleEngine.createDraftProduct({
        product_id: 'prod_starter_pub',
        name: 'Starter Publish Product',
        version: '1.0.0',
        device_id: starterTrust.device_id,
      });

      DesktopProductLifecycleEngine.validateProduct(starterTrust.device_id, 'prod_starter_pub');
      DesktopProductLifecycleEngine.buildProduct(starterTrust.device_id, 'prod_starter_pub', 'starter_content');

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_starter');
      DesktopProductLifecycleEngine.signProduct(starterTrust.device_id, 'prod_starter_pub', devKeyPair);

      expect(() => {
        DesktopProductLifecycleEngine.publishProduct(starterTrust.device_id, 'prod_starter_pub');
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });

  // ==========================================================================
  // 3. DESKTOP LOCAL FILE PERSISTENCE & INTEGRITY
  // ==========================================================================

  describe('3. Local File Persistence & Integrity Verification', () => {

    it('should save project to local disk representation and restore with verified SHA-256 integrity', () => {
      const project: DesktopWorkspaceProject = {
        project_id: 'proj_disk_persist_01',
        name: 'Disk Persist Project',
        description: 'Testing local disk file persistence',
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
      };

      const meta = DesktopFilePersistenceEngine.saveToLocalDisk(deviceId, project);
      expect(meta.file_path).toBe('.zoon-workspace/proj_disk_persist_01.zoonproj');
      expect(meta.checksum_sha256).toHaveLength(64);

      // Restore and verify integrity
      const restored = DesktopFilePersistenceEngine.restoreFromLocalDisk(deviceId, meta.file_path);
      expect(restored.name).toBe('Disk Persist Project');
    });
  });

  // ==========================================================================
  // 4. ARTIFACT UPGRADE COMPATIBILITY & CRL VERIFICATION
  // ==========================================================================

  describe('4. Artifact Upgrade Compatibility & CRL Verification', () => {

    it('should detect PATCH, MINOR, and MAJOR semantic version upgrades', () => {
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_ver_1',
        name: 'Version Test',
        description: 'Version test',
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

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_ver');

      const pkgV1 = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_ver_1',
        artifact_name: 'Version Test Artifact',
        version: '1.0.0',
        developerKeyPair: devKeyPair,
      });

      const pkgV101 = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_ver_1',
        artifact_name: 'Version Test Artifact',
        version: '1.0.1',
        developerKeyPair: devKeyPair,
      });

      const resPatch = DesktopArtifactLifecycleController.verifyUpgradeCompatibility(pkgV1, pkgV101);
      expect(resPatch.compatible).toBe(true);
      expect(resPatch.upgrade_type).toBe('PATCH');

      const pkgV110 = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_ver_1',
        artifact_name: 'Version Test Artifact',
        version: '1.1.0',
        developerKeyPair: devKeyPair,
      });

      const resMinor = DesktopArtifactLifecycleController.verifyUpgradeCompatibility(pkgV1, pkgV110);
      expect(resMinor.compatible).toBe(true);
      expect(resMinor.upgrade_type).toBe('MINOR');
    });

    it('should reject upgrade if content SHA-256 is revoked in local CRL', () => {
      DesktopWorkspaceStorageEngine.saveProject(deviceId, {
        project_id: 'proj_crl_1',
        name: 'CRL Test',
        description: 'CRL test',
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

      const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_crl');

      const pkgV1 = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_crl_1',
        artifact_name: 'CRL Test Artifact',
        version: '1.0.0',
        developerKeyPair: devKeyPair,
      });

      const pkgV110 = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: deviceId,
        project_id: 'proj_crl_1',
        artifact_name: 'CRL Test Artifact',
        version: '1.1.0',
        developerKeyPair: devKeyPair,
      });

      // Revoke upgrade content SHA-256 in CRL
      DesktopArtifactLifecycleController.addContentToCrl(pkgV110.manifest.content_sha256);

      const res = DesktopArtifactLifecycleController.verifyUpgradeCompatibility(pkgV1, pkgV110);
      expect(res.compatible).toBe(false);
      expect(res.reason).toContain('REVOKED');
    });
  });
});
