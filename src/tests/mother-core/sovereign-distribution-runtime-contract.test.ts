/**
 * Zoon Enterprise AI OS v3.2 — Phase H Test Suite
 * Sovereign Distribution, Signed Entitlements & Offline Client Runtime Contracts Unit & Adversarial Tests
 *
 * File Path: src/tests/mother-core/sovereign-distribution-runtime-contract.test.ts
 */

import {
  ArtifactRegistryContract,
  SignedClientEntitlementContract,
  OfflineClientRuntimeEnforcementContract,
  RevocationGraceContract,
  ZeroCustomerDataBoundaryContract,
  ZeroCustomerDataBoundaryViolationError,
  TrustAnchorKeyLifecycleContract,
  ProductDistributionDeploymentContract,
  CONSTITUTIONAL_SOVEREIGNTY_MANDATE,
  DATA_OWNERSHIP_MATRIX,
  RegisterArtifactRequest,
  IssueEntitlementRequest,
  ClientRuntimeExecutionRequest,
  LocalIntegrityAttestation,
} from '../../core/mother-core/sovereign-distribution-runtime-contract';

import { RealCryptoEngine, Ed25519KeyPair } from '../../core/security/real-crypto-engine';

describe('Zoon Enterprise AI OS v3.2 — Phase H Sovereign Distribution & Runtime Contracts (H1 ➔ H7)', () => {
  let motherCoreKeyPair: Ed25519KeyPair;
  let developerKeyPair: Ed25519KeyPair;
  const samplePackageBuffer = Buffer.from('console.log("Zoon Verified Agent Package Body v1.0");', 'utf8');

  beforeAll(() => {
    motherCoreKeyPair = RealCryptoEngine.generateEd25519KeyPair('mother_core_test_key');
    developerKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_acme_test_key');
  });

  beforeEach(() => {
    ArtifactRegistryContract.clearRegistry();
    RevocationGraceContract.clearCache();
    TrustAnchorKeyLifecycleContract.resetTrustKeys();
    ProductDistributionDeploymentContract.clearBindings();
  });

  // ==========================================================================
  // CONSTITUTIONAL MANDATE & DATA OWNERSHIP TESTS
  // ==========================================================================
  test('00 — Constitutional Sovereignty Mandate & Data Ownership Matrix verification', () => {
    expect(CONSTITUTIONAL_SOVEREIGNTY_MANDATE).toContain('Mother Core owns authority, not customer data');

    expect(DATA_OWNERSHIP_MATRIX.ZOON_SOVEREIGN_METADATA.owner).toBe('MOTHER_CORE');
    expect(DATA_OWNERSHIP_MATRIX.DEVELOPER_INTELLECTUAL_PROPERTY.owner).toBe('DEVELOPER');
    expect(DATA_OWNERSHIP_MATRIX.CUSTOMER_OPERATIONAL_DATA.owner).toBe('CUSTOMER');
  });

  // ==========================================================================
  // CONTRACT H1 TESTS — ARTIFACT REGISTRY CONTRACT
  // ==========================================================================
  test('H1 — Registers signed artifact package and verifies SHA-256 & Ed25519 signature', () => {
    const req: RegisterArtifactRequest = {
      artifactId: 'art_procurement_analyzer',
      developerId: 'dev_acme_corp',
      version: '1.0.0',
      packageBuffer: samplePackageBuffer,
      manifestCapabilities: ['network.http_read', 'data.canonical_transform'],
      requiredRuntimeVersion: '3.2.0',
      compatibleConnectors: ['conn-sap-s4hana'],
      requiredEntitlements: ['ent_procurement_suite'],
      distributionChannel: 'STABLE',
      developerKeyPair,
    };

    const record = ArtifactRegistryContract.registerArtifact(req);
    expect(record).toBeDefined();
    expect(record.status).toBe('PUBLISHED');

    const retrieved = ArtifactRegistryContract.getArtifact('art_procurement_analyzer', '1.0.0');
    expect(retrieved).toBeDefined();

    const isValidIntegrity = ArtifactRegistryContract.verifyArtifactIntegrity(retrieved!, samplePackageBuffer);
    expect(isValidIntegrity).toBe(true);

    // Negative Test: Tamper with package buffer
    const tamperedBuffer = Buffer.from('console.log("MALICIOUS INJECTED CODE");', 'utf8');
    const isTamperedValid = ArtifactRegistryContract.verifyArtifactIntegrity(retrieved!, tamperedBuffer);
    expect(isTamperedValid).toBe(false);
  });

  // ==========================================================================
  // CONTRACT H2 TESTS — SIGNED CLIENT ENTITLEMENT CONTRACT
  // ==========================================================================
  test('H2 — Issues and verifies Ed25519 signed client entitlement token', () => {
    const issueReq: IssueEntitlementRequest = {
      tenantId: 'tenant_alnoor_hospital',
      productId: 'prod_hr_procurement_suite',
      grantedCapabilities: ['network.http_read', 'data.canonical_transform'],
      maxConcurrentSwarms: 10,
      offlineGracePeriodHours: 168, // Enterprise 168h
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 30,
      motherCoreKeyPair,
    };

    const token = SignedClientEntitlementContract.issueEntitlementToken(issueReq);
    expect(token).toBeDefined();
    expect(token.tenantId).toBe('tenant_alnoor_hospital');

    const isValidToken = SignedClientEntitlementContract.verifyEntitlementToken(token);
    expect(isValidToken).toBe(true);

    // Negative Test: Tamper with entitlement granted capabilities
    const tamperedToken = { ...token, grantedCapabilities: ['system.raw_shell_exec'] };
    const isTamperedValid = SignedClientEntitlementContract.verifyEntitlementToken(tamperedToken);
    expect(isTamperedValid).toBe(false);
  });

  // ==========================================================================
  // CONTRACT H3 TESTS — OFFLINE CLIENT RUNTIME ENFORCEMENT CONTRACT
  // ==========================================================================
  test('H3 — Evaluates 10-Factor Local Runtime Allow equation and independent developer license rule', () => {
    // 1. Register artifact
    const artifactReq: RegisterArtifactRequest = {
      artifactId: 'art_hr_attendance',
      developerId: 'dev_acme_corp',
      version: '1.2.0',
      packageBuffer: samplePackageBuffer,
      manifestCapabilities: ['data.hr_read'],
      requiredRuntimeVersion: '3.2.0',
      compatibleConnectors: ['conn-sap-hr'],
      requiredEntitlements: ['ent_hr_suite'],
      distributionChannel: 'STABLE',
      developerKeyPair,
    };
    ArtifactRegistryContract.registerArtifact(artifactReq);

    // 2. Issue Entitlement
    const entitlement = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_alrahma_clinic',
      productId: 'prod_hr_suite',
      grantedCapabilities: ['data.hr_read'],
      maxConcurrentSwarms: 5,
      offlineGracePeriodHours: 72,
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays: 14,
      motherCoreKeyPair,
    });

    const localIntegrity: LocalIntegrityAttestation = {
      runtimeBuildHash: 'hash_runtime_v3.2_official_build',
      secureConfigurationHash: 'hash_sec_cfg_locked',
      artifactIntegrity: true,
      trustedRuntimeVersion: '3.2.0',
    };

    const execReq: ClientRuntimeExecutionRequest = {
      tenantId: 'tenant_alrahma_clinic',
      artifactId: 'art_hr_attendance',
      artifactVersion: '1.2.0',
      packageBuffer: samplePackageBuffer,
      entitlementToken: entitlement,
      requestedCapabilities: ['data.hr_read'],
      localIntegrity,
      currentClientTime: new Date().toISOString(),
      isOnlineConnected: false, // OFFLINE RUNTIME RUN
      developerLicenseStatus: 'SUSPENDED', // Developer license suspended!
    };

    const decision = OfflineClientRuntimeEnforcementContract.evaluateExecution(execReq);
    expect(decision.allowed).toBe(true);
    expect(decision.decisionCode).toBe('EXECUTION_ALLOWED');

    // CONSTITUTIONAL PROOF: Developer License Suspension DOES NOT block active Customer Runtime!
    expect(decision.evaluatedFactors.commercialStateActive).toBe(true);
  });

  test('H3 Negative Test — Denies execution on capability escalation or security revocation', () => {
    ArtifactRegistryContract.registerArtifact({
      artifactId: 'art_finance_fetcher',
      developerId: 'dev_acme_corp',
      version: '1.0.0',
      packageBuffer: samplePackageBuffer,
      manifestCapabilities: ['system.raw_shell_exec'],
      requiredRuntimeVersion: '3.2.0',
      compatibleConnectors: [],
      requiredEntitlements: [],
      distributionChannel: 'STABLE',
      developerKeyPair,
    });

    // Entitlement with revoked security state
    const revokedEntitlement = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId: 'tenant_bad_actor',
      productId: 'prod_finance',
      grantedCapabilities: ['data.read_only'],
      maxConcurrentSwarms: 1,
      offlineGracePeriodHours: 24,
      commercialState: 'ACTIVE',
      securityState: 'REVOKED', // REVOKED!
      validDays: 10,
      motherCoreKeyPair,
    });

    const localIntegrity: LocalIntegrityAttestation = {
      runtimeBuildHash: 'hash_runtime_build',
      secureConfigurationHash: 'hash_sec_cfg',
      artifactIntegrity: true,
      trustedRuntimeVersion: '3.2.0',
    };

    const decision = OfflineClientRuntimeEnforcementContract.evaluateExecution({
      tenantId: 'tenant_bad_actor',
      artifactId: 'art_finance_fetcher',
      artifactVersion: '1.0.0',
      packageBuffer: samplePackageBuffer,
      entitlementToken: revokedEntitlement,
      requestedCapabilities: ['system.raw_shell_exec'],
      localIntegrity,
      currentClientTime: new Date().toISOString(),
      isOnlineConnected: false,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.decisionCode).toBe('CAPABILITY_NOT_GRANTED');
  });

  // ==========================================================================
  // CONTRACT H4 TESTS — REVOCATION & OFFLINE GRACE CONTRACT
  // ==========================================================================
  test('H4 — Issues signed CRL and verifies local revocation cache lookup', () => {
    const crl = RevocationGraceContract.issueRevocationList(
      ['ent_token_revoked_999'],
      ['art_compromised_v0.1'],
      motherCoreKeyPair
    );

    expect(crl).toBeDefined();

    const isCacheUpdated = RevocationGraceContract.updateLocalRevocationCache(crl);
    expect(isCacheUpdated).toBe(true);

    const isRevoked = RevocationGraceContract.isTokenRevokedLocally('ent_token_revoked_999');
    expect(isRevoked).toBe(true);

    const isSafeTokenRevoked = RevocationGraceContract.isTokenRevokedLocally('ent_token_safe_123');
    expect(isSafeTokenRevoked).toBe(false);
  });

  // ==========================================================================
  // CONTRACT H5 TESTS — ZERO CUSTOMER OPERATIONAL DATA BOUNDARY CONTRACT
  // ==========================================================================
  test('H5 — Allows clean operational telemetry and throws error on customer operational data leakage', () => {
    const validTelemetry = ZeroCustomerDataBoundaryContract.buildTelemetryPayload(
      'tenant_hospital_01',
      'dep_node_01',
      'rt_inst_99',
      'ent_token_valid',
      'art_procurement',
      '1.0.0',
      'SUCCESS',
      120,
      { 'network.http_read': 3 }
    );

    expect(validTelemetry).toBeDefined();
    expect(validTelemetry.tenantIdHash).not.toBe('tenant_hospital_01'); // Pseudonymous hash!

    // Negative Test: Attempt to leak customer operational fields (prompts / ERP / documentContent)
    const leakingPayload = {
      tenantIdHash: 'hash_123',
      rawPrompt: 'Select * from customer_invoices where amount > 10000',
      executionStatus: 'SUCCESS',
    };

    expect(() => {
      ZeroCustomerDataBoundaryContract.assertZeroCustomerOperationalData(leakingPayload);
    }).toThrow(ZeroCustomerDataBoundaryViolationError);
  });

  // ==========================================================================
  // CONTRACT H6 TESTS — TRUST ANCHOR & KEY LIFECYCLE CONTRACT
  // ==========================================================================
  test('H6 — Exports Public-Keys-ONLY runtime key set without leaking private keys', () => {
    TrustAnchorKeyLifecycleContract.initializeTrustHierarchy();
    TrustAnchorKeyLifecycleContract.registerDeveloperPublicKey('dev_acme', developerKeyPair.public_key_pem);

    const keySet = TrustAnchorKeyLifecycleContract.exportPublicKeysOnlyKeySet();

    expect(keySet.motherCorePublicKeyPem).toBeDefined();
    expect(keySet.developerPublicKeysMap['dev_acme']).toBe(developerKeyPair.public_key_pem);

    // Assert NO private keys in keySet
    expect((keySet as any).private_key_pem).toBeUndefined();
    expect(JSON.stringify(keySet)).not.toContain('PRIVATE KEY');
  });

  // ==========================================================================
  // CONTRACT H7 TESTS — PRODUCT DISTRIBUTION & DEPLOYMENT CONTRACT
  // ==========================================================================
  test('H7 — Binds product deployment to tenant node and channel', () => {
    const binding = ProductDistributionDeploymentContract.bindProductDeployment(
      'prod_procurement_suite',
      'art_procurement_analyzer',
      '1.0.0',
      'tenant_hospital_01',
      'node_saudi_east_01',
      ['STABLE', 'ENTERPRISE_PRIVATE']
    );

    expect(binding).toBeDefined();
    expect(binding.status).toBe('ACTIVE');

    const retrieved = ProductDistributionDeploymentContract.getDeploymentBinding(binding.bindingId);
    expect(retrieved).toEqual(binding);
  });
});
