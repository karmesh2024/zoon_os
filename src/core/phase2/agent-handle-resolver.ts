/**
 * Zoon Enterprise AI OS v3.1.4 — C2.2 Agent Handle Resolver
 * File Path: src/core/phase2/agent-handle-resolver.ts
 *
 * 🔒 Resolution ONLY — NO Selection — NO Fallback — NO Alternative Agent Search
 *
 * CONCEPTUAL SEPARATION:
 *   Selection happened strictly in C2.1 (Deterministic Selection Engine).
 *   AgentHandleResolver converts an immutable binding snapshot into a runtime execution handle
 *   by doing an EXACT database match on `agent_registration_id` (zoon_agents.id).
 *
 * INVARIANTS:
 *   I-3: Agent registration ID not found or inactive -> throws AGENT_RUNTIME_HANDLE_NOT_FOUND
 *   I-4: Match strictly on binding.agent_registration_id (zoon_agents.id)
 */

import {
  ImmutableBindingSnapshot,
  AgentExecutionError,
} from './agent-runtime-adapter-contracts';

export interface AgentHandle {
  agentKey: string;
  agentRegistrationId: string;
  abortController: AbortController;
  timeout_ms: number;
}

/**
 * دالة تحويل لقطة العقد المبرمة إلى مقبض تشغيلي قابل للتنفيذ (Exact Resolution Only)
 * تُجري مطابقة حتمية دقيقة بـ agent_registration_id فقط — يمنع تماماً أي إعادة اختيار أو Fallback.
 */
export async function resolveAgentHandle(
  binding: ImmutableBindingSnapshot,
  timeout_ms: number,
  customDbClient?: unknown
): Promise<AgentHandle> {
  // A trusted server-derived ZOON registry client must be injected explicitly.
  // Never fall back to a generic Supabase client or skip live registration checks.
  const client = customDbClient;

  if (!binding.agent_registration_id) {
    throw new AgentExecutionError(
      'AGENT_RUNTIME_HANDLE_NOT_FOUND',
      `Binding snapshot lacks a valid agent_registration_id.`
    );
  }

  // 1. Require an explicitly injected, trusted registry client.
  if (!client) {
    throw new AgentExecutionError(
      'AGENT_RUNTIME_HANDLE_NOT_FOUND',
      'Trusted ZOON agent-registry client is not configured; refusing execution.'
    );
  }

  // 2. الاستعلام المباشر والدقيق باستخدام agent_registration_id (UUID)
  {
    try {
      const { data, error } = await (client as any)
        .from('zoon_agents')
        .select('id, agent_key, is_active')
        .eq('id', binding.agent_registration_id)
        .eq('is_active', true)
        .maybeSingle();

      if (error || !data) {
        throw new AgentExecutionError(
          'AGENT_RUNTIME_HANDLE_NOT_FOUND',
          `Bound agent with registration ID '${binding.agent_registration_id}' (key: '${binding.agent_key}') was not found or is inactive in DB.`
        );
      }
    } catch (err) {
      if (err instanceof AgentExecutionError) {
        throw err;
      }
      // في حالة وجود خطأ استعلام، يرمي AGENT_RUNTIME_HANDLE_NOT_FOUND
      throw new AgentExecutionError(
        'AGENT_RUNTIME_HANDLE_NOT_FOUND',
        `Failed to resolve runtime handle for agent registration ID '${binding.agent_registration_id}': ${String(err)}`
      );
    }
  }

  // 2. إرجاع المقبض التشغيلي الصارم المربوط بالـ AbortController و timeout_ms
  return {
    agentKey: binding.agent_key,
    agentRegistrationId: binding.agent_registration_id,
    abortController: new AbortController(),
    timeout_ms,
  };
}
