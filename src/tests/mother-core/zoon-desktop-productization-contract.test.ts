/**
 * Zoon Enterprise AI OS v3.2 — Phase I-B Test Suite
 * Zoon Desktop Productization & The 10 Frozen Desktop Contracts Tests
 *
 * File Path: src/tests/mother-core/zoon-desktop-productization-contract.test.ts
 */

import {
  DeveloperDesktopContract,
  BusinessDesktopContract,
  DesktopRuntimeHostContract,
  MotherCoreDistributionContract,
  UpdateManagerContract,
  DeviceRegistrationContract,
  DesktopEntitlementContract,
  DesktopRevocationContract,
  DesktopTelemetryContract,
  ArtifactInstallationContract,
  DESKTOP_NON_AUTHORITY_MANDATE,
  SyncDistributionPackage,
  DesktopUpdateRelease,
} from '../../core/mother-core/zoon-desktop-productization-contract';

import {
  ArtifactRegistryContract,
  SignedClientEntitlementContract,
  ZeroCustomerDataBoundaryContract,
} from '../../core/mother-core/sovereign-distribution-runtime-contract';

import { RealCryptoEngine, Ed25519KeyPair } from '../../core/security/real-crypto-engine';

describe('Zoon Enterprise AI OS v3.2 — Phase I-B Zoon Desktop Productization Contracts (10 Frozen Contracts)', () => {
  let motherCoreKeyPair: Ed25519KeyPair;
  let developerKeyPair: Ed25519KeyPair;
  const samplePackageBuffer = Buffer.from('console.log("Desktop Verified Package Body v1.0");', 'utf8');

  beforeAll(() => {
    motherCoreKeyPair = RealCryptoEngine.generateEd25519KeyPair('mother_core_desktop_key');
    developerKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_acme_desktop_key');
  });

  beforeEach(() => {
    DeveloperDesktopContract.clearSessions();
    BusinessDesktopContract.clearSessions();
    DesktopRuntimeHostContract.clearKeys();
    DeviceRegistrationContract.clearDevices();
    DesktopEntitlementContract.clearTokens();
    ArtifactInstallationContract.clearInstallations();
    ArtifactRegistryContract.clearRegistry();
  });

  // ==========================================================================
  // CONSTITUTIONAL MANDATE TEST
  // ==========================================================================
  test('00 — Desktop Non-Authority Mandate verification', () => {
    expect(DESKTOP_NON_AUTHORITY_MANDATE).toContain('Desktop Application is NOT the Authority');
  });

  // ==========================================================================
  // CONTRACT 1 & 2 TESTS — DEVELOPER & BUSINESS DESKTOP SESSIONS
  // ==========================================================================
  test('01 & 02 — Creates and manages Developer and Business Desktop Sessions', () => {
    const devSession = DeveloperDesktopContract.createSession('dev_acme', 'macbook_pro_m3_123', developerKeyPair);
    expect(devSession).toBeDefined();
    expect(devSession.status).toBe('ACTIVE');

    const retrievedDev = DeveloperDesktopContract.getSession(devSession.sessionId);
    expect(retrievedDev).toEqual(devSession);

    const bizSession = BusinessDesktopContract.createSession(
      'tenant_hospital_01',
      'user_cfo_doctor',
      'windows_workstation_456',
      'ent_token_999',
      'BUSINESS_OWNER'
    );
    expect(bizSession).toBeDefined();
    expect(bizSession.activeProfile).toBe('BUSINESS_OWNER');
  });

  // ==========================================================================
  // CONTRACT 3 TEST — DESKTOP RUNTIME HOST CONTRACT (PUBLIC KEYS ONLY)
  // ==========================================================================
  test('03 — Bootstraps Public Keys ONLY and rejects private keys in Desktop Runtime Host', () => {
    DesktopRuntimeHostContract.setPublicKeysOnly({
      motherCorePublicKeyPem: motherCoreKeyPair.public_key_pem,
      developerPublicKeys: { dev_acme: developerKeyPair.public_key_pem },
    });

    const keys = DesktopRuntimeHostContract.getPublicKeys();
    expect(keys.motherCorePublicKeyPem).toBe(motherCoreKeyPair.public_key_pem);

    // Negative Test: Attempt to inject private key into Desktop Runtime Host
    expect(() => {
      DesktopRuntimeHostContract.setPublicKeysOnly({
        motherCorePublicKeyPem: motherCoreKeyPair.private_key_pem, // INJECTED PRIVATE KEY!
        developerPublicKeys: {},
      });
    }).toThrow('CONSTITUTIONAL_VIOLATION: Desktop Runtime Host cannot hold Private Keys!');
  });

  // ==========================================================================
  // CONTRACT 4 & 5 TESTS — DISTRIBUTION & UPDATE MANAGER CONTRACTS
  // ==========================================================================
  test('04 & 05 — Validates Distribution Sync Packages and Signed Desktop Updates', () => {
    const token = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_aramco',
      productId: 'prod_procurement',
      grantedCapabilities: ['data.read'],
      maxConcurrentSwarms: 10,
      offlineGracePeriodHours: 72,
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 30,
      motherCoreKeyPair,
    });

    const syncPkg: SyncDistributionPackage = {
      packageId: 'sync_pkg_01',
      tenantId: 'tenant_aramco',
      artifacts: [],
      entitlementToken: token,
      syncedAt: new Date().toISOString(),
    };

    const isPkgValid = MotherCoreDistributionContract.validateDistributionPackage(syncPkg);
    expect(isPkgValid).toBe(true);

    // Update Manager Verification
    const updateRelease: DesktopUpdateRelease = {
      version: '3.2.1',
      sha256Checksum: RealCryptoEngine.hashSha256('desktop_app_binary_v3.2.1'),
      minSupportedOSVersion: '11.0',
      downloadUrl: 'https://updates.zoon.ai/desktop/v3.2.1.exe',
      releasedAt: new Date().toISOString(),
      ed25519Signature: '',
    };

    const payloadToSign = `${updateRelease.version}:${updateRelease.sha256Checksum}:${updateRelease.minSupportedOSVersion}`;
    updateRelease.ed25519Signature = RealCryptoEngine.signEd25519(payloadToSign, motherCoreKeyPair.private_key_pem).signatureHex;

    const isUpdateValid = UpdateManagerContract.verifyUpdateRelease(updateRelease, motherCoreKeyPair.public_key_pem);
    expect(isUpdateValid).toBe(true);
  });

  // ==========================================================================
  // CONTRACT 6 & 7 TESTS — DEVICE REGISTRATION & ENCRYPTED LOCAL ENTITLEMENT
  // ==========================================================================
  test('06 & 07 — Registers Device and stores AES-256-GCM Encrypted Entitlement locally', () => {
    const device = DeviceRegistrationContract.registerDevice(
      'unique_hw_guid_8899',
      'tenant_hospital',
      'BUSINESS_DESKTOP',
      'Windows 11 Enterprise'
    );
    expect(device).toBeDefined();

    const retrievedDevice = DeviceRegistrationContract.getDevice('unique_hw_guid_8899');
    expect(retrievedDevice?.deviceIdHash).toBe(device.deviceIdHash);

    const token = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_hospital',
      productId: 'prod_hr',
      grantedCapabilities: ['data.hr_read'],
      maxConcurrentSwarms: 5,
      offlineGracePeriodHours: 168,
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 60,
      motherCoreKeyPair,
    });

    DesktopEntitlementContract.saveEncryptedToken(token);

    const decryptedToken = DesktopEntitlementContract.loadDecryptedToken(token.entitlementTokenId);
    expect(decryptedToken).toEqual(token);
  });

  // ==========================================================================
  // CONTRACT 8, 9 & 10 TESTS — REVOCATION, TELEMETRY & ARTIFACT INSTALLATION
  // ==========================================================================
  test('08, 09 & 10 — Evaluates Revocation, Telemetry Boundary and Artifact Installation', () => {
    // Revocation Test
    const isRevoked = DesktopRevocationContract.evaluateLocalRevocation('token_123', undefined);
    expect(isRevoked).toBe(false);

    // Telemetry Boundary Test
    const telemetry = ZeroCustomerDataBoundaryContract.buildTelemetryPayload(
      'tenant_clinic',
      'dep_01',
      'rt_01',
      'token_valid',
      'art_01',
      '1.0.0',
      'SUCCESS',
      100,
      { 'data.read': 1 }
    );
    const isRelayed = DesktopTelemetryContract.relayTelemetry(telemetry);
    expect(isRelayed).toBe(true);

    // Artifact Installation Test
    const record = ArtifactRegistryContract.registerArtifact({
      artifactId: 'art_procurement_helper',
      developerId: 'dev_acme',
      version: '1.0.0',
      packageBuffer: samplePackageBuffer,
      manifestCapabilities: ['data.read'],
      requiredRuntimeVersion: '3.2.0',
      compatibleConnectors: [],
      requiredEntitlements: [],
      distributionChannel: 'STABLE',
      developerKeyPair,
    });

    const installed = ArtifactInstallationContract.installArtifact(record, samplePackageBuffer);
    expect(installed).toBeDefined();
    expect(installed.status).toBe('INSTALLED');

    // Negative Test: Install tampered artifact package
    const tamperedBuffer = Buffer.from('console.log("TAMPERED PACKAGE");', 'utf8');
    expect(() => {
      ArtifactInstallationContract.installArtifact(record, tamperedBuffer);
    }).toThrow('ARTIFACT_INSTALLATION_DENIED');
  });
});
