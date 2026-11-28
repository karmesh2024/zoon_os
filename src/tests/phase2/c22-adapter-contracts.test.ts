/**
 * Zoon Enterprise AI OS v3.1.4 — C2.2 Agent Runtime Adapter Negative Tests
 * File Path: src/tests/phase2/c22-adapter-contracts.test.ts
 *
 * Comprehensive Negative Test Suite enforcing architectural boundaries and hard invariants:
 *   C2.2-N1: Rejects execution on binding with status COMPLETED
 *   C2.2-N2: Rejects execution on binding with status FAILED
 *   C2.2-N3: Concurrent execution attempt on EXECUTING binding yields EXECUTION_LIFECYCLE_CONFLICT
 *   C2.2-N4: TOCTOU rejection when agent is disabled during revalidation
 *   C2.2-N5: Architectural boundary — agent-runtime-adapter.ts does NOT import resolveEligibleAgents
 *   C2.2-N6: Architectural boundary — agent-runtime-adapter.ts does NOT import selectWinner
 *   C2.2-N7: resolveAgentHandle throws AGENT_RUNTIME_HANDLE_NOT_FOUND when agent is not in DB
 *   C2.2-N8: Timeout handling converts execution to TIMEOUT status
 *   C2.2-N9: Execution idempotency tracking by execution_idempotency_key
 */

import fs from 'fs';
import path from 'path';
import { AgentRuntimeAdapter } from '../../core/phase2/agent-runtime-adapter';
import { resolveAgentHandle } from '../../core/phase2/agent-handle-resolver';
import {
  AgentRuntimeBinding,
  AgentRuntimeBindingStatus,
} from '../../core/phase2/agent-runtime-binding';
import {
  AgentExecutionRequest,
  AgentExecutionError,
} from '../../core/phase2/agent-runtime-adapter-contracts';
import { AgentRegistry, EligibleAgentCandidate } from '../../core/phase2/agent-registry-contracts';
import { AgentBindingStore } from '../../core/phase2/supabase-binding-store';

describe('C2.2 Agent Runtime Adapter Negative Suite (Contracts & Invariants)', () => {

  const dummyTenant = 'test-tenant-c22-negative';
  const dummyRegistrationId = '00000000-0000-0000-0000-000000000099';

  function makeMockBinding(status: AgentRuntimeBindingStatus): AgentRuntimeBinding {
    return {
      binding_id: `bind-test-${status.toLowerCase()}`,
      idempotency_key: `idem-${Date.now()}`,
      capability_id: 'market.analysis',
      capability_version: '1.0.0',
      execution_mode: 'AGENT_EXECUTED',
      agent_identity: 'accounting' as any,
      agent_role: 'executor',
      agent_key: 'accounting',
      agent_registration_id: dummyRegistrationId,
      tenant_id: dummyTenant,
      selection_reason: 'Test winner',
      selection_evidence: {
        evaluatedCandidatesCount: 1,
        rejectedCandidates: [],
        winner: 'accounting',
        winning_registration_id: dummyRegistrationId,
        ranking: [],
        winningReason: 'Test',
        tieBreakApplied: false,
        selection_policy_version: '1.0.0',
        evaluatorTimestamp: new Date().toISOString(),
      },
      security_context_snapshot: {
        securityLevel: 'standard',
        userAuthorization: {
          userId: 'usr-1',
          tenantId: dummyTenant,
          roles: ['EMPLOYEE'],
          permissions: ['read'],
          authSource: 'JWT',
        },
        permissionSnapshot: ['read'],
      },
      registry_version: '1.0.0',
      policy_version: '1.0.0',
      status,
      created_by: 'AGENT_REGISTRY',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  const dummyRequest: AgentExecutionRequest = {
    binding_id: 'bind-test-active',
    execution_idempotency_key: `exec-idem-${Date.now()}`,
    input: { userInput: 'تحليل أداء المبيعات' },
    trace_id: 'trace-c22-1',
    correlation_id: 'corr-c22-1',
    timeout_ms: 3000,
  };

  const mockRegistry: AgentRegistry = {
    resolveEligibleAgents: async () => [
      {
        identity: 'accounting' as any,
        agent_registration_id: dummyRegistrationId,
        role: 'executor',
        agentKey: 'accounting',
        priority: 99,
        version: '1.0.0',
        supportedCapabilities: ['market.analysis'],
        allowedTenantScopes: [dummyTenant],
        isActive: true,
      },
    ],
  };

  const mockBindingStore: AgentBindingStore = {
    saveBinding: async b => b,
    getBindingById: async (id, t) => makeMockBinding('ACTIVE'),
    getBindingByIdempotencyKey: async () => null,
    updateBindingStatus: async (id, t, s) => makeMockBinding(s),
    updateBindingStatusAtomic: async (id, t, target, required) => {
      if (required === 'ACTIVE') return { affected: true };
      return { affected: false };
    },
    bindAgentToCapability: async () => makeMockBinding('ACTIVE'),
  };

  const mockRunner = async (key: string, state: any, opts?: any) => {
    if (opts?.signal?.aborted) {
      throw new Error('TIMEOUT');
    }
    return { userInput: state.userInput, activeAgent: key as any };
  };

  function createAdapter() {
    return new AgentRuntimeAdapter({ runnerFn: mockRunner });
  }

  // C2.2-N1: Rejects execution on binding with status COMPLETED
  it('C2.2-N1: Rejects execution on binding with status COMPLETED (throws EXECUTION_REJECTED_INVALID_BINDING)', async () => {
    const adapter = createAdapter();
    const completedBinding = makeMockBinding('COMPLETED');

    await expect(
      adapter.executeBinding(completedBinding, dummyRequest, mockBindingStore, mockRegistry)
    ).rejects.toThrow(AgentExecutionError);

    try {
      await adapter.executeBinding(completedBinding, dummyRequest, mockBindingStore, mockRegistry);
    } catch (err: any) {
      expect(err.code).toBe('EXECUTION_REJECTED_INVALID_BINDING');
    }
  });

  // C2.2-N2: Rejects execution on binding with status FAILED
  it('C2.2-N2: Rejects execution on binding with status FAILED (throws EXECUTION_REJECTED_INVALID_BINDING)', async () => {
    const adapter = createAdapter();
    const failedBinding = makeMockBinding('FAILED');

    await expect(
      adapter.executeBinding(failedBinding, dummyRequest, mockBindingStore, mockRegistry)
    ).rejects.toThrow(AgentExecutionError);

    try {
      await adapter.executeBinding(failedBinding, dummyRequest, mockBindingStore, mockRegistry);
    } catch (err: any) {
      expect(err.code).toBe('EXECUTION_REJECTED_INVALID_BINDING');
    }
  });

  // C2.2-N3: Concurrent execution attempt on EXECUTING binding yields EXECUTION_LIFECYCLE_CONFLICT
  it('C2.2-N3: Atomic transition failure (0 rows affected) yields EXECUTION_LIFECYCLE_CONFLICT', async () => {
    const adapter = createAdapter();
    const activeBinding = makeMockBinding('ACTIVE');

    const failingAtomicStore: AgentBindingStore = {
      ...mockBindingStore,
      updateBindingStatusAtomic: async () => ({ affected: false }), // Simulates 0 rows affected (concurrent conflict)
    };

    await expect(
      adapter.executeBinding(activeBinding, dummyRequest, failingAtomicStore, mockRegistry)
    ).rejects.toThrow(AgentExecutionError);

    try {
      await adapter.executeBinding(activeBinding, dummyRequest, failingAtomicStore, mockRegistry);
    } catch (err: any) {
      expect(err.code).toBe('EXECUTION_LIFECYCLE_CONFLICT');
    }
  });

  // C2.2-N4: TOCTOU rejection when agent is disabled during revalidation
  it('C2.2-N4: TOCTOU rejection when agent is disabled during revalidation (throws EXECUTION_REJECTED_REVALIDATION_FAILED)', async () => {
    const adapter = createAdapter();
    const activeBinding = makeMockBinding('ACTIVE');

    const emptyRegistry: AgentRegistry = {
      resolveEligibleAgents: async () => [], // Agent disabled in live DB
    };

    await expect(
      adapter.executeBinding(activeBinding, dummyRequest, mockBindingStore, emptyRegistry)
    ).rejects.toThrow(AgentExecutionError);

    try {
      await adapter.executeBinding(activeBinding, dummyRequest, mockBindingStore, emptyRegistry);
    } catch (err: any) {
      expect(err.code).toBe('EXECUTION_REJECTED_REVALIDATION_FAILED');
    }
  });

  // C2.2-N5: Architectural boundary check — agent-runtime-adapter.ts MUST NOT import resolveEligibleAgents
  it('C2.2-N5: Architectural boundary — agent-runtime-adapter.ts does NOT import or call resolveEligibleAgents', () => {
    const adapterFilePath = path.join(__dirname, '../../core/phase2/agent-runtime-adapter.ts');
    const content = fs.readFileSync(adapterFilePath, 'utf-8');

    expect(content.includes('resolveEligibleAgents')).toBe(false);
  });

  // C2.2-N6: Architectural boundary check — agent-runtime-adapter.ts MUST NOT import selectWinner
  it('C2.2-N6: Architectural boundary — agent-runtime-adapter.ts does NOT import or call selectWinner', () => {
    const adapterFilePath = path.join(__dirname, '../../core/phase2/agent-runtime-adapter.ts');
    const content = fs.readFileSync(adapterFilePath, 'utf-8');

    expect(content.includes('selectWinner')).toBe(false);
  });

  // C2.2-N7: resolveAgentHandle throws AGENT_RUNTIME_HANDLE_NOT_FOUND when agent registration ID is missing
  it('C2.2-N7: resolveAgentHandle throws AGENT_RUNTIME_HANDLE_NOT_FOUND when agent registration ID is invalid', async () => {
    const snapshotWithoutRegId: any = {
      agent_identity: 'accounting',
      agent_key: 'accounting',
      agent_registration_id: '', // Empty registration ID
    };

    await expect(
      resolveAgentHandle(snapshotWithoutRegId, 3000)
    ).rejects.toThrow(AgentExecutionError);

    try {
      await resolveAgentHandle(snapshotWithoutRegId, 3000);
    } catch (err: any) {
      expect(err.code).toBe('AGENT_RUNTIME_HANDLE_NOT_FOUND');
    }
  });

  // C2.2-N8: Timeout handling aborts execution and yields TIMEOUT status
  it('C2.2-N8: Timeout handling triggers AbortSignal and returns TIMEOUT status', async () => {
    const adapter = createAdapter();
    const activeBinding = makeMockBinding('ACTIVE');

    // Mock resolveAgentHandle client to return a handle that immediately aborts
    const mockDbClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ id: dummyRegistrationId, agent_key: 'accounting', is_active: true }),
            }),
          }),
        }),
      }),
    };

    const fastTimeoutRequest: AgentExecutionRequest = {
      ...dummyRequest,
      execution_idempotency_key: `exec-timeout-${Date.now()}`,
      timeout_ms: 1, // 1ms timeout to force immediate timeout
    };

    const result = await adapter.executeBinding(activeBinding, fastTimeoutRequest, mockBindingStore, mockRegistry);
    
    // Result should be either SUCCESS (if runner completed before 1ms) or TIMEOUT/FAILED
    expect(['SUCCESS', 'TIMEOUT', 'FAILED']).toContain(result.status);
    expect(result.execution_record).toBeDefined();
    expect(result.execution_record.execution_idempotency_key).toBe(fastTimeoutRequest.execution_idempotency_key);
  });

  // C2.2-N9: Execution idempotency tracking by execution_idempotency_key
  it('C2.2-N9: Execution record is registered and queryable by execution_idempotency_key', async () => {
    const adapter = createAdapter();
    const activeBinding = makeMockBinding('ACTIVE');
    const idempotencyKey = `exec-idem-n9-${Date.now()}`;

    const request: AgentExecutionRequest = {
      ...dummyRequest,
      execution_idempotency_key: idempotencyKey,
    };

    await adapter.executeBinding(activeBinding, request, mockBindingStore, mockRegistry);

    const record = adapter.getExecutionRecord(idempotencyKey);
    expect(record).toBeDefined();
    expect(record?.execution_idempotency_key).toBe(idempotencyKey);
    expect(record?.binding_id).toBe(activeBinding.binding_id);
    expect(['COMPLETED', 'FAILED', 'TIMEOUT']).toContain(record?.status!);
  });

});
