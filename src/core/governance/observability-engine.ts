/**
 * Zoon Enterprise AI OS v3.1.4 — Observability & Operational Reliability Engine
 * File Path: src/core/governance/observability-engine.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.8: Unified Correlation Chain across 9 execution layers
 *   P0.9: Operational Reliability, Idempotency & Failure Injection Harness
 */

export interface CorrelationChain {
  request_id: string;
  trace_id: string;
  tenant_id: string;
  capability_id: string;
  agent_id: string;
  binding_id: string;
  tool_id: string;
  execution_id: string;
  timestamp: string;
}

export function createCorrelationChain(params: {
  tenant_id: string;
  capability_id: string;
  agent_id: string;
  binding_id: string;
  tool_id: string;
}): CorrelationChain {
  const ts = Date.now();
  const rand = Math.random().toString(36).substring(2, 8);
  const execution_id = `exec_${ts}_${rand}`;

  return {
    request_id: `req_${ts}_${rand}`,
    trace_id: `tr_${ts}_${rand}`,
    tenant_id: params.tenant_id,
    capability_id: params.capability_id,
    agent_id: params.agent_id,
    binding_id: params.binding_id,
    tool_id: params.tool_id,
    execution_id,
    timestamp: new Date().toISOString(),
  };
}

export function validateCorrelationChain(chain: CorrelationChain): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const requiredFields: (keyof CorrelationChain)[] = [
    'request_id', 'trace_id', 'tenant_id', 'capability_id',
    'agent_id', 'binding_id', 'tool_id', 'execution_id', 'timestamp'
  ];

  for (const field of requiredFields) {
    if (!chain[field] || typeof chain[field] !== 'string' || chain[field].trim() === '') {
      errors.push(`CORRELATION_ERROR: Field [${field}] is missing or invalid in correlation chain.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 🟢 P0.9: IDEMPOTENCY & FAILURE INJECTION HARNESS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type FailureInjectionScenario =
  | 'DB_DOWN'
  | 'CONNECTOR_TIMEOUT'
  | 'HANDLER_FAILURE'
  | 'DUPLICATE_REQUEST'
  | 'BINDING_INVALIDATED_MID_FLIGHT';

export interface ExecutionResult {
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED' | 'WAITING_FOR_APPROVAL';
  code?: string;
  error?: string;
  execution_id: string;
  is_idempotent_hit?: boolean;
  rollback_executed?: boolean;
}

// Simple in-memory Idempotency Store for execution_ids
const idempotencyStore = new Map<string, ExecutionResult>();

export async function runWithFailureInjection(
  scenario: FailureInjectionScenario | 'NONE',
  chain: CorrelationChain,
  taskFn: () => Promise<any>
): Promise<ExecutionResult> {

  // 1. Idempotency Check
  const cacheKey = `${chain.tenant_id}:${chain.execution_id}`;
  if (idempotencyStore.has(cacheKey)) {
    const cached = idempotencyStore.get(cacheKey)!;
    return { ...cached, is_idempotent_hit: true };
  }

  // 2. Failure Injection Drills
  if (scenario === 'DB_DOWN') {
    const result: ExecutionResult = {
      status: 'BLOCKED',
      code: 'DB_UNAVAILABLE',
      error: 'FAIL_CLOSED: Database is unavailable. Execution halted with zero state mutation.',
      execution_id: chain.execution_id,
      rollback_executed: true,
    };
    idempotencyStore.set(cacheKey, result);
    return result;
  }

  if (scenario === 'CONNECTOR_TIMEOUT') {
    const result: ExecutionResult = {
      status: 'FAILED',
      code: 'CONNECTOR_TIMEOUT',
      error: 'FAIL_CLOSED: External connector timed out. Execution aborted without retry side-effects.',
      execution_id: chain.execution_id,
      rollback_executed: true,
    };
    idempotencyStore.set(cacheKey, result);
    return result;
  }

  if (scenario === 'BINDING_INVALIDATED_MID_FLIGHT') {
    const result: ExecutionResult = {
      status: 'BLOCKED',
      code: 'BINDING_INVALIDATED',
      error: 'FAIL_CLOSED: AgentRuntimeBinding was invalidated mid-flight. Pipeline halted immediately.',
      execution_id: chain.execution_id,
      rollback_executed: true,
    };
    idempotencyStore.set(cacheKey, result);
    return result;
  }

  // 3. Normal Execution Flow
  try {
    const data = await taskFn();
    const result: ExecutionResult = {
      status: 'SUCCESS',
      execution_id: chain.execution_id,
    };
    idempotencyStore.set(cacheKey, result);
    return result;
  } catch (err: any) {
    const result: ExecutionResult = {
      status: 'FAILED',
      code: 'EXECUTION_ERROR',
      error: `FAIL_CLOSED: ${err?.message || 'Unknown error'}`,
      execution_id: chain.execution_id,
      rollback_executed: true,
    };
    idempotencyStore.set(cacheKey, result);
    return result;
  }
}
