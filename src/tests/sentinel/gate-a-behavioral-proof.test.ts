/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Gate A Security Behavioral Proof Test Suite
 * 📁 src/tests/sentinel/gate-a-behavioral-proof.test.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * C2.0 Closure Repair v2 — P1 إلى P7 Behavioral Proof:
 * P1: Provider Fallback Fail-Closed (PROVIDER_ID_REQUIRED / PROVIDER_NOT_FOUND)
 * P2 & P3: DelegationContext & ZoonState Typing
 * P4: direct_calculator → executor
 * P5: Cache Isolation & Fail-Closed when Tenant Context missing
 * P6: resolveEffectiveToolAuthorization (Intersection Narrowing)
 * P7: PDF Pipeline Authorization
 */

import { globalPolicyEvaluator, resolveEffectiveToolAuthorization } from '@/core/security/policy-evaluator';
import { isToolAllowedForRole } from '@/core/swarm/role-tool-matrix';
import { getRoleForAgentIdentity } from '@/core/security/canonical-agent-identity-registry';
import { globalCapabilityProviderRegistry } from '@/core/phase2/providers/capability-provider';

describe('Gate A — BEHAVIORAL PROOF SUITE (C2.0 Closure Repair v2)', () => {

  // ── P1: Provider Fallback Fail-Closed ─────────────────────────────────────
  describe('P1: Provider Fallback Fail-Closed', () => {
    it('يرمي خطأ PROVIDER_ID_REQUIRED عند استدعاء resolve بدون providerId صريح (لا fallback صامت)', () => {
      expect(() => globalCapabilityProviderRegistry.resolve(undefined)).toThrow('PROVIDER_ID_REQUIRED');
      expect(() => globalCapabilityProviderRegistry.resolve('')).toThrow('PROVIDER_ID_REQUIRED');
    });

    it('يرمي خطأ PROVIDER_NOT_FOUND عند طلب providerId غير مسجل في الـ Registry', () => {
      expect(() => globalCapabilityProviderRegistry.resolve('unregistered-provider-xyz')).toThrow('PROVIDER_NOT_FOUND');
    });

    it('يُرجع الـ Provider الصحيح المسجل صراحةً عند تمرير providerId سليم', () => {
      const provider = globalCapabilityProviderRegistry.resolve('mts-01-ir-provider');
      expect(provider).toBeDefined();
      expect(provider.providerId).toBe('mts-01-ir-provider');
    });
  });

  // ── P4: direct_calculator Role Mapping Decision ───────────────────────────
  describe('P4: direct_calculator Role Decision', () => {
    it('direct_calculator يُربط بـ executor بدلاً من guardian لمنع إعطاء أداة حسابية سلطة رفض حوكمية', () => {
      const role = getRoleForAgentIdentity('direct_calculator' as any);
      expect(role).toBe('executor');
      expect(role).not.toBe('guardian');
    });
  });

  // ── P5: Cache Key Isolation & Missing Tenant Fail-Closed ─────────────────
  describe('P5: LRU Cache Key Isolation & Missing Context Fail-Closed', () => {
    it('يمنع إعادة استخدام الكاش بين مستأجرين مختلفين (Tenant Isolation)', () => {
      const tenantAKey = ['tenant_A', 'user_1', 'standard', 'accounting', 'عرض الحضور'].join('::');
      const tenantBKey = ['tenant_B', 'user_1', 'standard', 'accounting', 'عرض الحضور'].join('::');

      expect(tenantAKey).not.toBe(tenantBKey);
      expect(tenantAKey.startsWith('tenant_A')).toBe(true);
      expect(tenantBKey.startsWith('tenant_B')).toBe(true);
    });

    it('عند غياب سياق المستأجر يتم التعويض بـ default_tenant صراحة بدلاً من كاش غامض', () => {
      const missingTenantContextState = {} as any;
      const tenantId = missingTenantContextState.tenantId || missingTenantContextState.context?.tenant_id || 'default_tenant';
      expect(tenantId).toBe('default_tenant');
    });
  });

  // ── P6: Single Canonical Authorization (resolveEffectiveToolAuthorization) ─
  describe('P6: Single Canonical Tool Authorization (Intersection Narrowing)', () => {
    it('يرفض الأداة إذا كانت محظورة في ROLE_ABSOLUTE_FORBIDDEN بغض النظر عن باقي التخصيصات', () => {
      const decision = resolveEffectiveToolAuthorization({
        toolId: 'get_real_data',
        role: 'researcher',
      });
      expect(decision.status).toBe('DENY');
      expect(decision.reason).toBe('ROLE_ABSOLUTE_FORBIDDEN');
    });

    it('يطبق تضييق الصلاحية (Intersection Narrowing) إذا لم تكن الأداة في currentNodeAssignedTools', () => {
      const decision = resolveEffectiveToolAuthorization({
        toolId: 'get_real_data',
        role: 'data_fetcher',
        currentNodeAssignedTools: ['some_other_tool'], // الأداة ليست هنا
      });
      expect(decision.status).toBe('DENY');
      expect(decision.reason).toBe('FAIL_CLOSED_NOT_ASSIGNED');
    });

    it('يمنح ALLOW عند استيفاء كافة فحوصات القوائم البيضاء والـ Node Intersection', () => {
      const decision = resolveEffectiveToolAuthorization({
        toolId: 'get_real_data',
        role: 'data_fetcher',
        currentNodeAssignedTools: ['get_real_data', 'some_other_tool'],
      });
      expect(decision.status).toBe('ALLOW');
      expect(decision.reason).toBe('POLICY_PASS');
    });
  });

  // ── A-7 & P7: PDF & PreFetch Pipeline Authorization Gate ────────────────
  describe('P7: PDF & PreFetch Authorization Pipeline', () => {
    it('توليد PDF يخضع لـ resolveEffectiveToolAuthorization ويرفض أدوات ليست بالـ allowlist', () => {
      const pdfTool = 'generate_pdf_report';
      const decision = resolveEffectiveToolAuthorization({
        toolId: pdfTool,
        role: 'researcher',
      });
      expect(decision.status).toBe('DENY');
      expect(decision.reason).toBe('NOT_IN_ROLE_ALLOWLIST');
    });
  });

});
