// @ts-nocheck
import { ZoonState } from "../../types/state";
import { logger } from "../../utils/logger";

/**
 * تقييم مدى اكتمال نتائج الوكلاء
 */
export function evaluateCompleteness(state: ZoonState): { approved: boolean; partial?: boolean; reason?: string } {
  const outputs = state.agentOutputs || {};
  const realAgents = Object.keys(outputs).filter(k => k !== 'orchestrator' && k !== 'reflection');
  
  if (realAgents.length === 0) {
    return { approved: false, reason: "لم يتم تشغيل أي وكيل تنفيذي حتى الآن." };
  }

  let totalOutputLength = 0;
  let hasData = false;

  for (const agent of realAgents) {
    const out = outputs[agent];
    if (out) {
      const res = out.result || out;
      const text = typeof res === 'string'
        ? res
        : (res.summary || res.text || res.content || out.text || out.summary || '');

      const cleanText = (typeof text === 'string' ? text : '')
        .replace(/تمت المعالجة\.?/g, '')
        .trim();

      totalOutputLength += cleanText.length;

      if (out.toolResults && out.toolResults.length > 0) {
        hasData = true;
      }
    }
  }

  const plannedCount = state.plan?.agents?.length || 1;
  const completeness = realAgents.length / plannedCount;

  // ★ [P0 FIX] التقييم الصارم: يجب أن يكون المحتوى النصي الفعلي من الوكلاء 120 حرفاً على الأقل أو بيانات حقيقية
  const hasMinimumContent = totalOutputLength >= 120 || hasData;

  if (completeness >= 0.8 && hasMinimumContent) {
    return { approved: true };
  }

  if (completeness >= 0.8 && !hasMinimumContent) {
    logger.warn(`[Reflection Gate] ⛔ Swarm failed minimum content test: totalOutputLength=${totalOutputLength} < 120 chars.`);
    return { approved: false, reason: 'مخرجات السرب فارغة أو غير مكتملة (أقل من 120 حرفاً).' };
  }


  return {
    approved: false,
    partial: true,
    reason: `اكتملت ${(completeness * 100).toFixed(0)}% من المهام ولكن لم تستوف معايير الجودة الكافية.`
  };
}

/**
 * Node الرئيسي لـ Reflection Gate في LangGraph
 */
export async function reflectionGateNode(state: ZoonState): Promise<Partial<ZoonState>> {
  logger.info("[Reflection Gate] 🔍 Evaluating swarm execution results...");

  const evalResult = evaluateCompleteness(state);

  if (evalResult.approved) {
    logger.info("[Reflection Gate] ✅ Execution approved!");
    return {
      status: 'completed',
      trace: [
        ...(state.trace || []),
        {
          timestamp: new Date().toISOString(),
          agent: 'reflection' as any,
          action: 'approve',
          output: { approved: true }
        }
      ]
    };
  }

  logger.warn(`[Reflection Gate] ⚠️ Execution not fully approved: ${evalResult.reason}`);
  return {
    status: 'needs_reflection',
    trace: [
      ...(state.trace || []),
      {
        timestamp: new Date().toISOString(),
        agent: 'reflection' as any,
        action: 'reject',
        output: { approved: false, reason: evalResult.reason }
      }
    ]
  };
}
