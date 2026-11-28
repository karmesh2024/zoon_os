/**
 * Dynamic Agent Node v2.3 — C2.0 Closure 0-B
 * ═══════════════════════════════════════════════════════════════
 * العقدة الديناميكية الموحدة:
 * 1. للمسارات الجديدة (New Capability Invocation Path): تشترط agentRuntimeBinding typed.
 * 2. للمسارات القديمة (Swarm Backward Compatibility): تعتمد على state.intent مؤقتاً لحين C2.2.
 *
 * C2.0 Closure 0-B: إزالة `(state as any)` — agentRuntimeBinding موجود الآن في ZoonState.
 */

import { ZoonState } from "../../types/state";
import { universalAgent } from "../universal-agent";

export async function dynamicAgentNode(state: ZoonState): Promise<Partial<ZoonState>> {
  // فحص ما إذا كانت الجلسة مسار قدرة جديد (New Capability Execution Path)
  const binding = state.agentRuntimeBinding;
  const isNewCapabilityPath = Boolean((state as any).isCapabilityInvocation);

  if (isNewCapabilityPath) {
    if (!binding?.agent_key) {
      throw new Error('AGENT_BINDING_REQUIRED: New capability execution paths require explicit agentRuntimeBinding with a valid agent_key.');
    }
    if (binding.status !== 'ACTIVE' && binding.status !== 'VALIDATED') {
      throw new Error(`AGENT_BINDING_INVALID_STATUS: Binding '${binding.binding_id}' is in status '${binding.status}', expected ACTIVE or VALIDATED.`);
    }
    return await universalAgent(binding.agent_key, state);
  }

  // المسار المستقر الحالي (Swarm Backward Compatible Path)
  const agentKey = state.intent || "general";
  return await universalAgent(agentKey, state);
}
