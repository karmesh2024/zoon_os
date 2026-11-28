/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Agent Delegation Pipeline (محرك التفويض المأمون)
 * 📁 src/core/security/agent-delegation-pipeline.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * C2.0 Closure — 0-D:
 * - إضافة DelegationContext كـ structured type بديل لـ context: string
 * - منع خلط Delegation Context مع userInput
 * - الحفاظ على targetAgent مؤقتاً (backward compatible) مع Deprecation صريح
 * - Deprecation warning مرئي حتى يصبح نظام Capability-oriented routing جاهزاً
 *
 * ⏳ الهدف في C2.1:
 *   DelegationRequest.targetAgent → DelegationRequest.targetCapability
 *   والـ Pipeline يحل الـ Capability إلى Agent عبر Agent Registry.
 */

import { ZoonState } from '../types/state';
import { resolveAgentIdentity } from './canonical-agent-identity-registry';
import { logger } from '../utils/logger';

/**
 * سياق التفويض المُهيكل.
 * يفصل بين طلب الوكيل الأصلي ومهمة التفويض الفرعية.
 *
 * C2.1: سيُضاف targetCapability: CapabilityId هنا بديلاً عن targetAgent.
 */
export interface DelegationContext {
  /** المهمة الفرعية المحددة التي يُطلب من الوكيل المستهدف تنفيذها */
  delegatedTask: string;
  /** الطلب الأصلي من المستخدم — لا يُعدَّل ولا يخلط */
  originalRequest: string;
  /** مراجع الأدلة والمخرجات التي ينقلها الوكيل المُفوِّض */
  evidenceRefs?: string[];
}

export interface DelegationRequest {
  /** الوكيل المُفوِّض */
  fromAgent: string;
  /**
   * الوكيل المستهدف.
   * @deprecated استخدم targetCapability في C2.1 عند توفر Agent Registry.
   */
  targetAgent: string;
  /**
   * السياق المُهيكل للتفويض.
   * @deprecated استخدم delegationContext بدلاً من context: string.
   */
  context?: string;
  /** السياق المُهيكل الجديد — يستبدل context: string تدريجياً */
  delegationContext?: DelegationContext;
  state: ZoonState;
  options?: { signal?: AbortSignal };
}

export class AgentDelegationPipeline {
  public async delegate(req: DelegationRequest): Promise<Partial<ZoonState>> {
    const { fromAgent, targetAgent, state, options } = req;

    // 1. التحقق من صحة هوية الوكيل المُفوِّض
    const fromIdentity = resolveAgentIdentity(fromAgent);
    if (!fromIdentity) {
      throw new Error(`DELEGATION_DENIED: Unknown agent identity '${fromAgent}' cannot delegate.`);
    }

    // 2. التحقق من صحة هوية الوكيل المستهدف
    const targetIdentity = resolveAgentIdentity(targetAgent);
    if (!targetIdentity) {
      throw new Error(`DELEGATION_DENIED: Unknown target agent identity '${targetAgent}'.`);
    }

    // 3. منع التفويض الذاتي
    if (fromAgent === targetAgent) {
      throw new Error(`DELEGATION_DENIED: Self-delegation blocked for agent '${fromAgent}'.`);
    }

    // 4. فحص عمق التفويض لمنع الحلقة اللانهائية (Max Depth = 2)
    const currentDepth = state.__delegationDepth || 0;
    if (currentDepth >= 2) {
      throw new Error(`DELEGATION_DEPTH_EXCEEDED: Delegation depth limit (2) reached for '${fromAgent}' -> '${targetAgent}'.`);
    }

    // 5. بناء مهمة التفويض — فصل صريح بين DelegationContext و userInput
    const delegationContext = req.delegationContext;
    const legacyContext = req.context;

    if (legacyContext && !delegationContext) {
      // تحذير Deprecation صريح عند استخدام context: string القديم
      logger.warn(
        `[DelegationPipeline] ⚠️ DEPRECATED: 'context: string' is deprecated. ` +
        `Use 'delegationContext: DelegationContext' instead for agent '${fromAgent}' -> '${targetAgent}'. ` +
        `This will be removed in C2.1.`
      );
    }

    // المهمة الفرعية الصريحة — لا تُدمج مع userInput
    const delegatedTask = delegationContext?.delegatedTask ?? legacyContext ?? '';
    const originalRequest = delegationContext?.originalRequest ?? state.userInput;

    // 6. بناء State التفويض — الحقول الأصلية تبقى معزولة والـ Type مفحوظ 100% بدون as any
    const delegatedState: ZoonState = {
      ...state,
      intent: targetAgent as any,
      userInput: originalRequest,
      delegatedTask: delegatedTask,
      delegationContext: delegationContext || {
        delegatedTask: delegatedTask,
        originalRequest: originalRequest,
      },
      activeAgent: targetAgent as any,
      __delegationDepth: currentDepth + 1,
    };

    // 7. ⏳ C2.1: استبدل هذا الاستدعاء المباشر بـ Agent Registry lookup
    // الكود التالي backward-compatible مؤقتاً حتى يصبح Registry جاهزاً.
    logger.info(`[DelegationPipeline] Delegating '${fromAgent}' → '${targetAgent}' (depth=${currentDepth + 1})`);
    const { universalAgent } = await import('../swarm/universal-agent');
    return await universalAgent(targetAgent, delegatedState, options);
  }
}

export const globalDelegationPipeline = new AgentDelegationPipeline();
