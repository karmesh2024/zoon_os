/**
 * Zoon Enterprise AI OS — M1 Entitlement Enforcement Boundary Test Suite
 *
 * الاختبارات الدستورية الصارمة للمرحلة M1:
 *  - M1-01: License ACTIVE & AGENT_ENGINE ENABLED -> ALLOW
 *  - M1-02: License ACTIVE & AGENT_ENGINE DISABLED -> DENY (execution_started = false)
 *  - M1-03: License SUSPENDED -> DENY
 *  - M1-04: UI Bypass Attempt (Direct API/Service assertion) -> Throws EntitlementEnforcementError
 *  - M1-05: Entitlement Scope Granularity (Fine-grained per-capability scope checks)
 *
 * File Path: src/tests/mother-core/m1-entitlement-enforcement-boundary.test.ts
 */

import {
  EntitlementEnforcementBoundary,
  EntitlementEnforcementError,
} from '@/core/mother-core/entitlement-enforcement-boundary';
import { developerService } from '@/services/mother-core';

describe('M1 — Entitlement Enforcement Boundary Test Suite', () => {
  const TEST_DEV_ID = 'dev_alpha_101';
  const TEST_LIC_ID = 'lic-alpha-2026-001';

  const restoreActiveState = async () => {
    const dev = await developerService.getById(TEST_DEV_ID);
    if (!dev) return;
    if (dev.status !== 'ACTIVE') {
      await developerService.updateStatus(TEST_DEV_ID, 'ACTIVE', 'Re-activating for M1 test suite');
    }
    for (const lic of dev.mc_developer_licenses || []) {
      if (lic.status !== 'ACTIVE') {
        await developerService.updateLicenseStatus(lic.license_id, TEST_DEV_ID, 'ACTIVE', 'Re-activating license for M1 tests');
      }
      for (const grant of lic.mc_entitlement_grants || []) {
        if (!grant.is_enabled) {
          await developerService.toggleEntitlement(grant.entitlement_id, lic.license_id, grant.feature_key, true);
        }
      }
    }
  };

  beforeAll(async () => {
    await restoreActiveState();
  });

  afterEach(async () => {
    await restoreActiveState();
  });

  test('M1-01: License ACTIVE & AGENT_ENGINE ENABLED -> ALLOW (execution_started = true)', async () => {
    const result = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'AGENT_ENGINE',
      action_name: 'createAgent',
    });

    expect(result.decision).toBe('ALLOW');
    expect(result.authority).toBe('ZOON_MOTHER_CORE');
    expect(result.execution_started).toBe(true);
    expect(result.developer_id).toBe(TEST_DEV_ID);
    expect(result.scope_key).toBe('AGENT_ENGINE');
  });

  test('M1-02: License ACTIVE & AGENT_ENGINE DISABLED -> DENY (execution_started = false)', async () => {
    const dev = await developerService.getById(TEST_DEV_ID);
    expect(dev).toBeDefined();

    // 1. تعطيل الاستحقاق في جميع تراخيص المطور
    for (const lic of dev?.mc_developer_licenses || []) {
      const agentEnt = lic.mc_entitlement_grants?.find((g) => g.feature_key === 'AGENT_ENGINE');
      if (agentEnt) {
        await developerService.toggleEntitlement(agentEnt.entitlement_id, lic.license_id, 'AGENT_ENGINE', false);
      }
    }

    // 2. محاولة التقييم
    const result = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'AGENT_ENGINE',
      action_name: 'createAgent',
    });

    expect(result.decision).toBe('DENY');
    expect(result.authority).toBe('ZOON_MOTHER_CORE');
    expect(result.execution_started).toBe(false);
    expect(result.reason).toContain('ENTITLEMENT_NOT_GRANTED');
  });

  test('M1-03: License SUSPENDED -> DENY (execution_started = false)', async () => {
    const dev = await developerService.getById(TEST_DEV_ID);

    // 1. تعليق كافة تراخيص المطور في Supabase
    for (const lic of dev?.mc_developer_licenses || []) {
      await developerService.updateLicenseStatus(lic.license_id, TEST_DEV_ID, 'SUSPENDED', 'Testing M1-03 license suspension');
    }
    // احتياطياً: تعليق أي ترخيص بـ TEST_LIC_ID
    await developerService.updateLicenseStatus(TEST_LIC_ID, TEST_DEV_ID, 'SUSPENDED', 'Testing M1-03 fallback suspension');

    // 2. محاولة التقييم
    const result = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'AGENT_ENGINE',
      action_name: 'createAgent',
    });

    expect(result.decision).toBe('DENY');
    expect(result.authority).toBe('ZOON_MOTHER_CORE');
    expect(result.execution_started).toBe(false);
    expect(result.reason).toBe('LICENSE_SUSPENDED_OR_MISSING');
  });

  test('M1-04: UI Bypass Attempt (Direct API assertion) when AGENT_ENGINE is DISABLED -> Throws EntitlementEnforcementError', async () => {
    const dev = await developerService.getById(TEST_DEV_ID);

    // 1. تعطيل الاستحقاق في كافة التراخيص
    for (const lic of dev?.mc_developer_licenses || []) {
      const agentEnt = lic.mc_entitlement_grants?.find((g) => g.feature_key === 'AGENT_ENGINE');
      if (agentEnt) {
        await developerService.toggleEntitlement(agentEnt.entitlement_id, lic.license_id, 'AGENT_ENGINE', false);
      }
    }

    // 2. الاستدلال بالـ Direct Assertion الخدمي
    await expect(
      EntitlementEnforcementBoundary.assertDeveloperEntitlement({
        developer_id: TEST_DEV_ID,
        scope_key: 'AGENT_ENGINE',
        action_name: 'saveAgentBypassDirectApiCall',
      })
    ).rejects.toThrow(EntitlementEnforcementError);
  });

  test('M1-05: Entitlement Scope Granularity (Fine-grained per-capability checks)', async () => {
    // جلب التقييم لمختلف النطاقات المحددة
    const resAgent = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'AGENT_ENGINE',
      action_name: 'buildAgent',
    });

    const resWorkflow = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'WORKFLOW_ENGINE',
      action_name: 'buildWorkflow',
    });

    const resSwarm = await EntitlementEnforcementBoundary.evaluateDeveloperEntitlement({
      developer_id: TEST_DEV_ID,
      scope_key: 'SWARM_ENGINE',
      action_name: 'buildSwarm',
    });

    expect(resAgent.decision).toBe('ALLOW');
    expect(resWorkflow.decision).toBe('ALLOW');
    expect(resSwarm.decision).toBe('ALLOW');
  });
});
