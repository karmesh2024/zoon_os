/**
 * Zoon Enterprise AI OS v3.1.4 — C2.2 Agent Runtime Adapter
 * File Path: src/core/phase2/agent-runtime-adapter.ts
 *
 * 🔒 Runtime Execution Adapter — Bridge between C2.1 Binding and Universal Agent Engine
 *
 * CONCEPTUAL SEPARATION:
 *   Selection ≠ Binding ≠ Execution
 *
 * RULES & INVARIANTS:
 *   I-1: Status MUST be 'ACTIVE' before execution
 *   I-2: Absolutely NO Agent Selection or Rebinding logic in Adapter
 *   I-3: No silent fallback — Handle not found yields AGENT_RUNTIME_HANDLE_NOT_FOUND
 *   I-5: Atomic ACTIVE -> EXECUTING state transition (0 rows yields EXECUTION_LIFECYCLE_CONFLICT)
 *   I-6: Pre-Execution Live Revalidation mandatory
 *   I-7: Timeout triggers AbortSignal + hard DB status update to FAILED
 *   I-8: Execution Idempotency Key is independent of Binding Idempotency Key
 *   I-9: Audit Execution Record required for every execution
 */

import { AgentRuntimeBinding } from './agent-runtime-binding';
import { AgentBindingStore } from './supabase-binding-store';
import { AgentRegistry } from './agent-registry-contracts';
import { revalidateBindingBeforeExecution } from './agent-runtime-revalidation';
import { resolveAgentHandle } from './agent-handle-resolver';
import { ZoonState } from '../types/state';
import {
  AgentExecutionRequest,
  AgentExecutionResult,
  AgentExecutionRecord,
  AgentExecutionError,
  AgentExecutionErrorCode,
} from './agent-runtime-adapter-contracts';

export type AgentRunnerFn = (
  agentKey: string,
  state: ZoonState,
  options?: { signal?: AbortSignal }
) => Promise<Partial<ZoonState>>;

export class AgentRuntimeAdapter {
  private client;
  private executionRecords = new Map<string, AgentExecutionRecord>();
  private runnerFn?: AgentRunnerFn;

  constructor(options?: { customClient?: unknown; runnerFn?: AgentRunnerFn }) {
    // Runtime registry access must be injected from a trusted server boundary.
    // The default singleton intentionally has no database authority and fails closed.
    this.client = options?.customClient ?? null;
    this.runnerFn = options?.runnerFn;
  }

  /**
   * تنفيذ عقد الربط النشط عبر الموائم التشغيلي (Adapter Execution Core)
   */
  async executeBinding(
    binding: AgentRuntimeBinding,
    request: AgentExecutionRequest,
    bindingStore: AgentBindingStore,
    registry: AgentRegistry
  ): Promise<AgentExecutionResult> {
    const startTime = Date.now();
    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    // 1. Guard [I-1]: فحص أن عقد الربط نشط بحالة ACTIVE صريحة
    if (binding.status !== 'ACTIVE') {
      throw new AgentExecutionError(
        'EXECUTION_REJECTED_INVALID_BINDING',
        `Binding '${binding.binding_id}' has status '${binding.status}', expected 'ACTIVE'.`
      );
    }

    // 2. Pre-Execution Revalidation [I-6]: الفحص الحي الفوري قبل التنفيذ مباشرة (TOCTOU Defense)
    const revalidation = await revalidateBindingBeforeExecution(
      binding,
      registry,
      binding.security_context_snapshot.userAuthorization
    );

    if (!revalidation.isValid) {
      throw new AgentExecutionError(
        'EXECUTION_REJECTED_REVALIDATION_FAILED',
        `Pre-execution revalidation failed: ${revalidation.failureCode} — ${revalidation.reason}`
      );
    }

    // 3. Atomic State Transition [I-5]: تحويل الحالة ذرياً من ACTIVE إلى EXECUTING
    const atomicTransition = await bindingStore.updateBindingStatusAtomic(
      binding.binding_id,
      binding.tenant_id,
      'EXECUTING',
      'ACTIVE'
    );

    if (!atomicTransition.affected) {
      throw new AgentExecutionError(
        'EXECUTION_LIFECYCLE_CONFLICT',
        `Binding '${binding.binding_id}' was claimed by another concurrent request or state is not ACTIVE.`
      );
    }

    // 4. إنشاء سجل التنفيذ الأولي (Execution Record Audit Trail [I-9])
    const executionRecord: AgentExecutionRecord = {
      execution_id: executionId,
      execution_idempotency_key: request.execution_idempotency_key,
      binding_id: binding.binding_id,
      tenant_id: binding.tenant_id,
      agent_key: binding.agent_key,
      agent_registration_id: binding.agent_registration_id,
      trace_id: request.trace_id,
      correlation_id: request.correlation_id,
      status: 'STARTED',
      started_at: new Date().toISOString(),
    };

    this.executionRecords.set(request.execution_idempotency_key, executionRecord);

    let handle;
    try {
      // 5. حل مقبض الوكيل الحتمي [I-3, I-4]: المطابقة الدقيقة بـ agent_registration_id دون اختيار أو fallback
      handle = await resolveAgentHandle(binding, request.timeout_ms, this.client);
    } catch (err) {
      // في حالة فشل حل المقبض التشغيلي، يتم تحويل حالة العقد إلى FAILED والتوقف الفوري
      await bindingStore.updateBindingStatus(binding.binding_id, binding.tenant_id, 'FAILED');
      const errCode = err instanceof AgentExecutionError ? err.code : 'AGENT_RUNTIME_HANDLE_NOT_FOUND';
      const errMsg = err instanceof Error ? err.message : String(err);

      executionRecord.status = 'FAILED';
      executionRecord.completed_at = new Date().toISOString();
      executionRecord.duration_ms = Date.now() - startTime;
      executionRecord.error_code = errCode;
      executionRecord.error_message = errMsg;

      throw err;
    }

    let output: Partial<ZoonState> | undefined;
    let finalStatus: 'SUCCESS' | 'FAILED' | 'TIMEOUT' = 'SUCCESS';
    let errorCode: AgentExecutionErrorCode | undefined;
    let errorMessage: string | undefined;

    // 6. تجهيز AbortController والمهلة الزمنية الحتمية [I-7]
    const timeoutId = setTimeout(() => {
      handle.abortController.abort('TIMEOUT');
    }, request.timeout_ms);

    try {
      // الحصول على دالة التنفيذ (إما المحقونة للاختبار أو universalAgent الديناميكية)
      let runner: AgentRunnerFn;
      if (this.runnerFn) {
        runner = this.runnerFn;
      } else {
        const { universalAgent } = await import('../swarm/universal-agent');
        runner = universalAgent;
      }

      // 7. استدعاء universalAgent الفعلي المربوط بالإشارة الزمنية Signal
      output = await runner(
        handle.agentKey,
        request.input as ZoonState,
        { signal: handle.abortController.signal }
      );
    } catch (err) {
      const isTimeout = handle.abortController.signal.aborted;
      finalStatus = isTimeout ? 'TIMEOUT' : 'FAILED';
      errorCode = isTimeout ? 'EXECUTION_TIMEOUT' : 'EXECUTION_AGENT_ERROR';
      errorMessage = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timeoutId);
    }

    // 8. تحديث حالة العقد النهائية في دورة الحياة (EXECUTING -> COMPLETED | FAILED)
    const targetBindingStatus = finalStatus === 'SUCCESS' ? 'COMPLETED' : 'FAILED';
    await bindingStore.updateBindingStatus(binding.binding_id, binding.tenant_id, targetBindingStatus);

    // 9. إكمال وتحديث سجل التنفيذ الدائم
    executionRecord.status = finalStatus === 'SUCCESS' ? 'COMPLETED' : (finalStatus === 'TIMEOUT' ? 'TIMEOUT' : 'FAILED');
    executionRecord.completed_at = new Date().toISOString();
    executionRecord.duration_ms = Date.now() - startTime;
    executionRecord.error_code = errorCode;
    executionRecord.error_message = errorMessage;
    executionRecord.output_snapshot = output;

    return {
      execution_id: executionId,
      binding_id: binding.binding_id,
      tenant_id: binding.tenant_id,
      status: finalStatus,
      output,
      error: errorCode ? { code: errorCode, message: errorMessage || 'Execution failed' } : undefined,
      execution_record: executionRecord,
    };
  }

  /**
   * استرجاع سجل تنفيذ بواسطة مفتاح منع التكرار (Execution Idempotency Key)
   */
  getExecutionRecord(executionIdempotencyKey: string): AgentExecutionRecord | null {
    return this.executionRecords.get(executionIdempotencyKey) || null;
  }
}

export const agentRuntimeAdapter = new AgentRuntimeAdapter();
