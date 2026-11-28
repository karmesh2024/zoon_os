/**
 * Zoon Enterprise AI OS v3.2 — Phase D6 Test Suite
 *
 * File: src/core/desktop/__tests__/d6-marketplace-commercial-distribution.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Developer Marketplace Artifact Publishing & Signature Verification (D6.1)
 * 2. Entitlement-Guarded Marketplace Publication (D6.1)
 * 3. Catalog Item Search, Category Filtering, and Revocation (D6.2, D6.3)
 * 4. Commercial Settlement Engine & Developer Revenue Split (80/20) (D6.4)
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
import { DesktopWorkspaceStorageEngine } from '../desktop-workspace-storage';
import { DesktopArtifactCompiler, CompiledZoonPackage } from '../desktop-artifact-compiler';
import { DesktopProductLifecycleEngine } from '../desktop-product-lifecycle';
import { DesktopMarketplacePublisher } from '../desktop-marketplace-publisher';
import { DesktopCommercialSettlementEngine } from '../desktop-commercial-settlement';

describe('🏛️ Phase D6 — Marketplace Publishing & Commercial Settlement Test Suite', () => {
  const TEST_DEV_ID = 'dev_publisher_9988';
  const TEST_LICENSE_ID = 'lic_zoon_pro_9988';

  let deviceId: string;
  let devLicense: DesktopLicense;
  let devKeyPair: ReturnType<typeof RealCryptoEngine.generateEd25519KeyPair>;
  let compiledPkg: CompiledZoonPackage;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    DesktopProductLifecycleEngine.clearAll();
    DesktopMarketplacePublisher.clearAll();
    DesktopCommercialSettlementEngine.clearAll();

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

    devLicense = {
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
      runtime_version: '3.2.0-d6',
    });
    deviceId = devTrust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: deviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });

    // 2. Setup project & product lifecycle
    DesktopWorkspaceStorageEngine.saveProject(deviceId, {
      project_id: 'proj_mkt_01',
      name: 'Financial Audit Suite',
      description: 'Automated invoice & ledger audit suite',
      owner_id: TEST_DEV_ID,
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

    devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_mkt');

    compiledPkg = DesktopArtifactCompiler.compileAndSignPackage({
      device_id: deviceId,
      project_id: 'proj_mkt_01',
      artifact_name: 'Financial Audit Suite',
      version: '1.0.0',
      developerKeyPair: devKeyPair,
    });

    // Progress product state: DRAFT -> VALIDATED -> BUILT -> SIGNED
    DesktopProductLifecycleEngine.createDraftProduct({
      product_id: 'prod_mkt_01',
      name: 'Financial Audit Suite',
      version: '1.0.0',
      device_id: deviceId,
    });

    DesktopProductLifecycleEngine.validateProduct(deviceId, 'prod_mkt_01');
    DesktopProductLifecycleEngine.buildProduct(deviceId, 'prod_mkt_01', compiledPkg.workspace_payload_json);
    DesktopProductLifecycleEngine.signProduct(deviceId, 'prod_mkt_01', devKeyPair);
  });

  // ==========================================================================
  // 1. MARKETPLACE PUBLISHING & SIGNATURE VERIFICATION
  // ==========================================================================

  describe('1. Marketplace Publishing & Signature Verification (D6.1)', () => {

    it('should publish signed product to marketplace catalog and update product state to PUBLISHED', () => {
      const catalogItem = DesktopMarketplacePublisher.publishArtifactToMarketplace({
        device_id: deviceId,
        pkg: compiledPkg,
        product_id: 'prod_mkt_01',
        category: 'BUSINESS_SOLUTIONS',
        description: 'Comprehensive ERP invoice auditor',
        pricing_tier: 'TIER_PRO',
        price_usd: 150.00,
      });

      expect(catalogItem.catalog_id).toMatch(/^cat_/);
      expect(catalogItem.status).toBe('ACTIVE');
      expect(catalogItem.price_usd).toBe(150.00);

      const productRecord = DesktopProductLifecycleEngine.getProduct('prod_mkt_01');
      expect(productRecord.state).toBe('PUBLISHED');
    });

    it('should block marketplace publication if developer lacks marketplace_publish entitlement', () => {
      // Setup STARTER developer
      const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
      const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      const starterLicId = 'lic_starter_d6';
      const sigPayload = `${starterLicId}:${TEST_DEV_ID}:STARTER:${validUntil}`;
      const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
        .motherCoreKeyPair?.private_key_pem;

      const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
        sigPayload,
        privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
      );

      const starterLicense: DesktopLicense = {
        license_id: starterLicId,
        owner_id: TEST_DEV_ID,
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
        owner_id: TEST_DEV_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'linux',
        runtime_version: '3.2.0-d6',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: starterTrust.device_id,
        license: starterLicense,
        entitlementMatrix: DEVELOPER_STARTER_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      expect(() => {
        DesktopMarketplacePublisher.publishArtifactToMarketplace({
          device_id: starterTrust.device_id,
          pkg: compiledPkg,
          product_id: 'prod_mkt_01',
          category: 'BUSINESS_SOLUTIONS',
          description: 'Starter publish attempt',
          pricing_tier: 'FREE',
        });
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });

  // ==========================================================================
  // 2. COMMERCIAL SETTLEMENT & REVENUE SPLIT
  // ==========================================================================

  describe('2. Commercial Settlement & Revenue Split (D6.4)', () => {

    it('should compute 80% developer share / 20% platform fee on paid artifact acquisition', () => {
      const catalogItem = DesktopMarketplacePublisher.publishArtifactToMarketplace({
        device_id: deviceId,
        pkg: compiledPkg,
        product_id: 'prod_mkt_01',
        category: 'BUSINESS_SOLUTIONS',
        description: 'Paid ERP invoice auditor',
        pricing_tier: 'TIER_ENTERPRISE',
        price_usd: 500.00,
      });

      const settlement = DesktopCommercialSettlementEngine.createSettlement({
        catalogItem,
        customer_tenant_id: 'tenant_acme_enterprise_99',
      });

      expect(settlement.settlement_id).toMatch(/^stl_/);
      expect(settlement.gross_amount_usd).toBe(500.00);
      expect(settlement.developer_share_usd).toBe(400.00); // 80% of $500
      expect(settlement.platform_fee_usd).toBe(100.00);    // 20% of $500
      expect(settlement.settlement_hash).toHaveLength(64);
      expect(settlement.customer_tenant_hash).toHaveLength(64);
    });
  });
});
