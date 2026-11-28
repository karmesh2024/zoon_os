/**
 * Zoon Enterprise AI OS v3.1.4 — Mother Core Architecture Lifecycle Verification Test
 */

import { MotherCoreService } from '@/core/mother-core/mother-core-service';

describe('Zoon Mother Core Sovereign Architecture Test Suite', () => {
  beforeEach(() => {
    MotherCoreService.init();
  });

  test('1. Should register a Developer Company and issue an initial license with Entitlements', () => {
    const { company, license } = MotherCoreService.registerDeveloperCompany({
      companyName: 'شركة التقنيات الذكية الاختيارية (Test Dev Corp)',
      contactEmail: 'test@smartdev.sa',
      planType: 'DEVELOPER_ENTERPRISE',
    });

    expect(company).toBeDefined();
    expect(company.developer_id).toMatch(/^dev_/);
    expect(company.company_name).toBe('شركة التقنيات الذكية الاختيارية (Test Dev Corp)');

    expect(license).toBeDefined();
    expect(license.plan_type).toBe('DEVELOPER_ENTERPRISE');
    expect(license.status).toBe('ACTIVE');
    expect(license.max_customer_deployments).toBe(50);

    // Verify Entitlements
    const agentEnt = license.entitlements.find((e) => e.feature_key === 'AGENT_ENGINE');
    expect(agentEnt).toBeDefined();
    expect(agentEnt?.is_enabled).toBe(true);

    const swarmEnt = license.entitlements.find((e) => e.feature_key === 'SWARM_GOVERNANCE');
    expect(swarmEnt?.is_enabled).toBe(true);
  });

  test('2. Should validate active license tokens and reject invalid tokens', () => {
    const licenses = MotherCoreService.listLicenses();
    expect(licenses.length).toBeGreaterThan(0);

    const activeLic = licenses[0];
    if (activeLic.license_token) {
      const validResult = MotherCoreService.validateLicenseToken(activeLic.license_token);
      expect(validResult.isValid).toBe(true);
      expect(validResult.license?.license_id).toBe(activeLic.license_id);
    }

    const invalidResult = MotherCoreService.validateLicenseToken('invalid_token_9999');
    expect(invalidResult.isValid).toBe(false);
    expect(invalidResult.reason).toBe('INVALID_TOKEN');
  });

  test('3. Should register Core Product Releases and maintain LTS flags', () => {
    const release = MotherCoreService.registerProductRelease({
      productName: 'Zoon Sovereign Enterprise AI OS',
      version: 'v3.3.0-LTS',
      releaseType: 'LTS',
      releaseNotes: 'إصدار الدعم الدستوري الشامل لـ Mother Core',
    });

    expect(release).toBeDefined();
    expect(release.version).toBe('v3.3.0-LTS');
    expect(release.is_current_lts).toBe(true);

    const releases = MotherCoreService.listProductReleases();
    expect(releases.some((r) => r.version === 'v3.3.0-LTS')).toBe(true);
  });

  test('4. Should register Fleet Deployment Nodes and update active deployment counts', () => {
    const devList = MotherCoreService.listDeveloperCompanies();
    const devId = devList[0].developer_id;

    const initialLic = MotherCoreService.getLicenseByDeveloperId(devId);
    const initialDeploymentsCount = initialLic?.active_deployments_count || 0;

    const node = MotherCoreService.registerDeploymentNode({
      customerName: 'مستشفى السلام التخصصي (Test Fleet Customer)',
      developerId: devId,
      environment: 'PRODUCTION',
      zoonVersion: 'v3.1.4',
    });

    expect(node).toBeDefined();
    expect(node.customer_name).toBe('مستشفى السلام التخصصي (Test Fleet Customer)');
    expect(node.status).toBe('ONLINE');

    const updatedLic = MotherCoreService.getLicenseByDeveloperId(devId);
    expect(updatedLic?.active_deployments_count).toBe(initialDeploymentsCount + 1);
  });

  test('5. Should calculate commercial revenue settlements accurately (80/20 split)', () => {
    const devList = MotherCoreService.listDeveloperCompanies();
    const devId = devList[0].developer_id;

    const grossRevenue = 100000; // 100,000 SAR
    const settlement = MotherCoreService.generateCommercialSettlement({
      developerId: devId,
      billingPeriod: '2026-09',
      grossRevenueSar: grossRevenue,
      zoonSharePct: 20,
    });

    expect(settlement).toBeDefined();
    expect(settlement.gross_revenue_sar).toBe(100000);
    expect(settlement.zoon_share_amount_sar).toBe(20000); // 20%
    expect(settlement.developer_share_amount_sar).toBe(80000); // 80%
    expect(settlement.payment_status).toBe('PENDING');

    const updated = MotherCoreService.updateSettlementPaymentStatus(settlement.settlement_id, 'SETTLED');
    expect(updated.payment_status).toBe('SETTLED');
  });

  test('6. Should provide complete Mother Core summary stats', () => {
    const stats = MotherCoreService.getMotherCoreStats();
    expect(stats.total_registered_developers).toBeGreaterThan(0);
    expect(stats.total_active_licenses).toBeGreaterThan(0);
    expect(stats.total_fleet_deployments).toBeGreaterThan(0);
    expect(stats.total_gross_revenue_sar).toBeGreaterThan(0);
    expect(stats.total_zoon_platform_revenue_sar).toBeGreaterThan(0);
  });
});
