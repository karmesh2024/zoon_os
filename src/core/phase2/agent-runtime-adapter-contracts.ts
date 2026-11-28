/**
 * Zoon Enterprise AI OS v3.1.4 — C2.2 Agent Runtime Adapter Contracts
 * File Path: src/core/phase2/agent-runtime-adapter-contracts.ts
 *
 * 🔒 FROZEN CONTRACT — Agent Runtime Execution Boundary
 *
 * CONCEPTUAL SEPARATION:
 *   Selection ≠ Binding ≠ Execution
 *
 * INVARIANTS:
 *   I-1: Execution requires status === 'ACTIVE'
 *   I-2: No rebinding or agent re-selection inside C2.2 Adapter
 *   I-3: No silent fallback — Handle not found yields AGENT_RUNTIME_HANDLE_NOT_FOUND
 *   I-4: AgentHandleResolver matches agent_registration_id (exact UUID match)
 *   I-5: Atomic ACTIVE -> EXECUTING (0 rows affected yields EXECUTION_LIFECYCLE_CONFLICT)
 *   I-6: Pre-Execution Revalidation mandatory before execution
 *   I-7: Timeout triggers AbortSignal + updates status to FAILED in DB
 *   I-8: Execution Idempotency is independent of Binding Idempotency
 *   I-9: Execution Record mandatory for every execution
 *   I-10: Snapshot fields are strictly Readonly
 */

import { AgentRuntimeBinding } from './agent-runtime-binding';
import { ZoonState } from '../types/state';

/**
 * طلب التنفيذ الموجه لـ Agent Runtime Adapter
 */
export interface AgentExecutionRequest {
  binding_id: string;
  /** مفتاح منع تكرار التنفيذ (Execution Idempotency Key) — مستقل عن binding.idempotency_key */
  execution_idempotency_key: string;
  /** المدخلات التشغيلية المُمررة للوكيل (ZoonState Partial) */
  input: Partial<ZoonState>;
  trace_id: string;
  correlation_id: string;
  timeout_ms: number;
}

/**
 * تصنيف أخطاء التشغيل الدقيقة والصرام المعمارية
 */
export type AgentExecutionErrorCode =
  | 'EXECUTION_REJECTED_INVALID_BINDING'       // I-1: العقد ليس بحالة ACTIVE
  | 'EXECUTION_REJECTED_REVALIDATION_FAILED'   // I-6: فشل إعادة الفحص الحي (TOCTOU)
  | 'EXECUTION_REJECTED_BINDING_EXPIRED'       // العقد منتهي الصلاحية
  | 'EXECUTION_LIFECYCLE_CONFLICT'             // I-5: تنافس متوازي على نفس العقد
  | 'AGENT_RUNTIME_HANDLE_NOT_FOUND'           // I-3: الوكيل غير موجود في DB أو معطل
  | 'EXECUTION_TIMEOUT'                        // I-7: انتهت المهلة الزمنية للتشغيل
  | 'EXECUTION_AGENT_ERROR';                   // خطأ أثناء تنفيذ universalAgent

/**
 * كلاس استثناء أخطاء تنفيذ الوكيل المنضبط
 */
export class AgentExecutionError extends Error {
  constructor(
    public readonly code: AgentExecutionErrorCode,
    message: string
  ) {
    super(`[${code}] ${message}`);
    this.name = 'AgentExecutionError';
  }
}

/**
 * سجل توثيق عملية التنفيذ الكاملة (Execution Record / Audit Trail)
 */
export interface AgentExecutionRecord {
  execution_id: string;
  execution_idempotency_key: string;
  binding_id: string;
  tenant_id: string;
  agent_key: string;
  agent_registration_id: string;
  trace_id: string;
  correlation_id: string;
  status: 'STARTED' | 'COMPLETED' | 'FAILED' | 'TIMEOUT';
  started_at: string;
  completed_at?: string;
  duration_ms?: number;
  error_code?: AgentExecutionErrorCode;
  error_message?: string;
  output_snapshot?: Partial<ZoonState>;
}

/**
 * لقطة العقد غير القابلة للتعديل أثناء التنفيذ (I-10: Readonly Snapshot Protection)
 */
export type ImmutableBindingSnapshot = Readonly<
  Pick<
    AgentRuntimeBinding,
    | 'agent_identity'
    | 'agent_registration_id'
    | 'agent_key'
    | 'selection_evidence'
    | 'security_context_snapshot'
    | 'capability_id'
    | 'tenant_id'
  >
>;

/**
 * النتيجة النهائية الصادرة عن Agent Runtime Adapter
 */
export interface AgentExecutionResult {
  execution_id: string;
  binding_id: string;
  tenant_id: string;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
  output?: Partial<ZoonState>;
  error?: {
    code: AgentExecutionErrorCode;
    message: string;
  };
  execution_record: AgentExecutionRecord;
}
