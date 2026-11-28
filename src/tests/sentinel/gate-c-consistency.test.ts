import {
  CANONICAL_AGENT_IDENTITIES,
  AGENT_ROLE_MAP,
  getRoleForAgentIdentity,
} from '@/core/security/canonical-agent-identity-registry';
import { CANONICAL_AGENT_ROLES } from '@/core/security/canonical-agent-role-registry';
import { globalPolicyEvaluator } from '@/core/security/policy-evaluator';
import { globalDelegationPipeline } from '@/core/security/agent-delegation-pipeline';

describe('Gate C — CONSISTENCY VALIDATION SUITE', () => {

  // ── C-1: Agent Identity vs Role Separation ──────────────────────────────
  describe('C-1: Agent Identity & Role Registries', () => {
    it('يجب تفكيك هويات الوكلاء عن أدوارهم الوظيفية بنجاح', () => {
      expect(CANONICAL_AGENT_IDENTITIES).toContain('accounting');
      expect(CANONICAL_AGENT_ROLES).toContain('data_fetcher');

      // فحص ربط هوية الوكيل بالدور الوظيفي
      expect(getRoleForAgentIdentity('accounting')).toBe('data_fetcher');
      expect(getRoleForAgentIdentity('reports')).toBe('synthesizer');
      expect(getRoleForAgentIdentity('researcher')).toBe('researcher');
    });
  });

  // ── C-2: Unified Policy Evaluator ──────────────────────────────────────
  describe('C-2: Unified Policy Evaluator', () => {
    it('يجب إرجاع DENY بحظر مطلق عند طلب أداة من ROLE_ABSOLUTE_FORBIDDEN', () => {
      const decision = globalPolicyEvaluator.evaluate({
        toolId: 'get_real_data',
        role: 'researcher',
      });
      expect(decision.status).toBe('DENY');
      expect(decision.reason).toBe('ROLE_ABSOLUTE_FORBIDDEN');
    });

    it('يجب إرجاع ALLOW عند طلب أداة مسندة ومسموحة لدور data_fetcher', () => {
      const decision = globalPolicyEvaluator.evaluate({
        toolId: 'get_real_data',
        role: 'data_fetcher',
      });
      expect(decision.status).toBe('ALLOW');
      expect(decision.reason).toBe('POLICY_PASS');
    });
  });

  // ── C-4: Agent Delegation Pipeline ─────────────────────────────────────
  describe('C-4: Agent Delegation Pipeline Guardrails', () => {
    it('يمنع التفويض الذاتي للوكيل نفسه (Self-Delegation Block)', async () => {
      await expect(
        globalDelegationPipeline.delegate({
          fromAgent: 'accounting',
          targetAgent: 'accounting',
          context: 'تفويض غير مجدٍ',
          state: {} as any,
        })
      ).rejects.toThrow('DELEGATION_DENIED');
    });

    it('يمنع تجاوز عمق التفويض الأقصى (Max Depth = 2)', async () => {
      const mockState = { __delegationDepth: 2 } as any;
      await expect(
        globalDelegationPipeline.delegate({
          fromAgent: 'accounting',
          targetAgent: 'reports',
          context: 'تجاوز العمق الأقصى',
          state: mockState,
        })
      ).rejects.toThrow('DELEGATION_DEPTH_EXCEEDED');
    });
  });
});
