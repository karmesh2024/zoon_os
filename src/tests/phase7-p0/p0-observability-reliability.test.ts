/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.8 Observability & Phase P0.9 Operational Reliability Suite
 * File Path: src/tests/phase7-p0/p0-observability-reliability.test.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.8: Observability Contract — Unified Correlation Chain across 9 layers
 *   P0.9: Operational Reliability — Failure Injection Drills, Rollback & Idempotency Invariants
 */

import {
  createCorrelationChain,
  validateCorrelationChain,
  runWithFailureInjection
} from '../../core/governance/observability-engine';

describe('PHASE P0.8 OBSERVABILITY & PHASE P0.9 OPERATIONAL RELIABILITY TEST SUITE', () => {

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.8: OBSERVABILITY & CORRELATION CHAIN TESTS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.8-01: Correlation Chain Completeness — Validates presence of all 9 correlation fields across execution layers', () => {
    const chain = createCorrelationChain({
      tenant_id: 'tenant-alpha-101',
      capability_id: 'procurement.supplier_delay_analysis',
      agent_id: 'agent-procure-1',
      binding_id: 'binding-202',
      tool_id: 'financial-fetcher',
    });

    const validation = validateCorrelationChain(chain);
    expect(validation.valid).toBe(true);
    expect(validation.errors.length).toBe(0);
    expect(chain.request_id).toContain('req_');
    expect(chain.trace_id).toContain('tr_');
    expect(chain.execution_id).toContain('exec_');
    expect(chain.tenant_id).toBe('tenant-alpha-101');
    expect(chain.capability_id).toBe('procurement.supplier_delay_analysis');
  });

  it('P0.8-02: Correlation Isolation — Concurrent execution calls produce unique execution_ids preventing context mixing', () => {
    const chain1 = createCorrelationChain({ tenant_id: 'tenant-a', capability_id: 'cap.a', agent_id: 'ag.a', binding_id: 'b.a', tool_id: 't.a' });
    const chain2 = createCorrelationChain({ tenant_id: 'tenant-b', capability_id: 'cap.b', agent_id: 'ag.b', binding_id: 'b.b', tool_id: 't.b' });

    expect(chain1.execution_id).not.toBe(chain2.execution_id);
    expect(chain1.tenant_id).not.toBe(chain2.tenant_id);
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.9: OPERATIONAL RELIABILITY & FAILURE INJECTION TESTS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.9-01: DB Down Failure Injection — Simulated database outage fails closed cleanly with DB_UNAVAILABLE and rollback_executed', async () => {
    const chain = createCorrelationChain({ tenant_id: 't-db', capability_id: 'cap.db', agent_id: 'ag.db', binding_id: 'b.db', tool_id: 't.db' });
    const result = await runWithFailureInjection('DB_DOWN', chain, async () => {
      return { data: 'some_data' };
    });

    expect(result.status).toBe('BLOCKED');
    expect(result.code).toBe('DB_UNAVAILABLE');
    expect(result.error).toContain('FAIL_CLOSED');
    expect(result.rollback_executed).toBe(true);
  });

  it('P0.9-02: Connector Timeout Injection — Connector timeout fails closed without retry duplication', async () => {
    const timeoutChain = createCorrelationChain({ tenant_id: 'tenant-alpha', capability_id: 'procure.test', agent_id: 'ag.1', binding_id: 'b.1', tool_id: 't.1' });
    const result = await runWithFailureInjection('CONNECTOR_TIMEOUT', timeoutChain, async () => {
      return { data: 'connector_payload' };
    });

    expect(result.status).toBe('FAILED');
    expect(result.code).toBe('CONNECTOR_TIMEOUT');
    expect(result.error).toContain('FAIL_CLOSED');
    expect(result.rollback_executed).toBe(true);
  });

  it('P0.9-03: Binding Invalidated Mid-Flight Injection — Mid-pipeline binding invalidation halts process instantly with BINDING_INVALIDATED', async () => {
    const invalidatedChain = createCorrelationChain({ tenant_id: 'tenant-alpha', capability_id: 'procure.test', agent_id: 'ag.1', binding_id: 'b.1', tool_id: 't.1' });
    const result = await runWithFailureInjection('BINDING_INVALIDATED_MID_FLIGHT', invalidatedChain, async () => {
      return { data: 'pipeline_data' };
    });

    expect(result.status).toBe('BLOCKED');
    expect(result.code).toBe('BINDING_INVALIDATED');
    expect(result.error).toContain('FAIL_CLOSED');
    expect(result.rollback_executed).toBe(true);
  });

  it('P0.9-04: Idempotency Protocol — Identical execution_id yields cached idempotent result preventing duplicate side-effects', async () => {
    const idempotencyChain = createCorrelationChain({ tenant_id: 'tenant-idem', capability_id: 'procure.idem', agent_id: 'ag.idem', binding_id: 'b.idem', tool_id: 't.idem' });
    const taskFn = jest.fn().mockResolvedValue({ processed: true });

    // First execution
    const firstResult = await runWithFailureInjection('NONE', idempotencyChain, taskFn);
    expect(firstResult.status).toBe('SUCCESS');

    // Second execution with identical execution_id (Idempotency Retry)
    const secondResult = await runWithFailureInjection('NONE', idempotencyChain, taskFn);
    expect(secondResult.status).toBe('SUCCESS');
    expect(secondResult.is_idempotent_hit).toBe(true);

    // Task function should ONLY have been executed ONCE!
    expect(taskFn).toHaveBeenCalledTimes(1);
  });

  it('P0.9-05: Failure Invariants Enforcement — Unhandled exception in execution task fails closed with rollback_executed', async () => {
    const errorChain = createCorrelationChain({ tenant_id: 'tenant-alpha', capability_id: 'procure.err', agent_id: 'ag.2', binding_id: 'b.2', tool_id: 't.2' });
    const result = await runWithFailureInjection('NONE', errorChain, async () => {
      throw new Error('Unexpected network failure');
    });

    expect(result.status).toBe('FAILED');
    expect(result.code).toBe('EXECUTION_ERROR');
    expect(result.error).toContain('Unexpected network failure');
    expect(result.rollback_executed).toBe(true);
  });

});
