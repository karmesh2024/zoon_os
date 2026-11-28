/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Execution Evidence Interface
 * 📁 src/core/phase2/execution-evidence.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * يوفر إثباتاً تشغيلياً حتمياً لكل طبقة في مسار التنفيذ.
 */

export interface ExecutionEvidence {
  // Agent Layer
  agent_invoked: boolean;
  agent_key?: string;

  // Skill Layer
  skill_resolved: boolean;
  skill_key?: string;

  // Tool Layer
  tool_resolved: boolean;
  tool_id?: string;
  tool_authorized: boolean;
  tool_invoked: boolean;
  tool_call_count: number;

  // MTS Layer — الدليل الأقوى
  mts_invoked: boolean;
  mts_execution_count: number;

  // Execution Result
  execution_completed: boolean;
  row_count?: number;
  execution_status: 'SUCCEEDED' | 'FAILED' | 'BLOCKED' | 'DENIED' | 'TIMEOUT';
  failure_code?: string;
}

export function createInitialEvidence(agentKey?: string): ExecutionEvidence {
  return {
    agent_invoked: Boolean(agentKey),
    agent_key: agentKey,
    skill_resolved: false,
    tool_resolved: false,
    tool_authorized: false,
    tool_invoked: false,
    tool_call_count: 0,
    mts_invoked: false,
    mts_execution_count: 0,
    execution_completed: false,
    execution_status: 'BLOCKED',
  };
}
