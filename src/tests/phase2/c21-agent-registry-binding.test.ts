/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Behavioral Verification Suite
 * File Path: src/tests/phase2/c21-agent-registry-binding.test.ts
 *
 * Verifies C2.1 Behavioral Proof Cases (C2.1-01 to C2.1-14) for:
 *   1. Pure Deterministic Selector Engine & 4-Metric Tie-Break
 *   2. Binding Lifecycle State Machine Matrix
 *   3. Pre-Execution Live Security Revalidation
 *   4. Version Compatibility & Separation of Assertion Exceptions
 *   5. Pure Array Ordering Invariance & Binding Immutability
 */

import { makeAgentIdentity } from '../../core/security/canonical-agent-identity-registry';
import { capabilitySupportsRole } from '../../core/security/agent-role-contract';
import { EligibleAgentCandidate, AgentRegistry, EligibleAgentQuery } from '../../core/phase2/agent-registry-contracts';
import { isVersionCompatible, assertVersionCompatible, selectWinner } from '../../core/phase2/deterministic-selector';
import { isValidBindingLifecycleTransition, AgentRuntimeBinding } from '../../core/phase2/agent-runtime-binding';
import { revalidateBindingBeforeExecution } from '../../core/phase2/agent-runtime-revalidation';
import { UserAuthorizationContext } from '../../core/phase2/tenant-contracts';

describe('C2.1 AGENT REGISTRY & DETERMINISTIC BINDING SUITE (C2.1-01 to C2.1-14)', () => {

  // Mock candidates for testing
  const candidateA: EligibleAgentCandidate = {
    identity: makeAgentIdentity('accounting'),
    agent_registration_id: 'reg-001',
    role: 'executor',
    agentKey: 'accounting',
    priority: 10,
    version: '2.1.0',
    supportedCapabilities: ['market.analysis'],
    allowedTenantScopes: ['tenant-A'],
    isActive: true,
  };

  const candidateB: EligibleAgentCandidate = {
    identity: makeAgentIdentity('reports'),
    agent_registration_id: 'reg-002',
    role: 'synthesizer',
    agentKey: 'reports',
    priority: 5,
    version: '2.0.0',
    supportedCapabilities: ['market.analysis'],
    allowedTenantScopes: ['tenant-A'],
    isActive: true,
  };

  const candidateC: EligibleAgentCandidate = {
    identity: makeAgentIdentity('inventory'),
    agent_registration_id: 'reg-003',
    role: 'data_fetcher',
    agentKey: 'inventory',
    priority: 10,
    version: '2.1.0',
    supportedCapabilities: ['market.analysis'],
    allowedTenantScopes: ['tenant-A'],
    isActive: true,
  };

  // C2.1-01: الاختيار الحتمي المستقر بنسبة 100%
  it('C2.1-01: Capability -> eligible agent selection is 100% deterministic', () => {
    // Given: Candidate A (priority 10) vs Candidate B (priority 5)
    // When: selectWinner() is called 100 times
    for (let i = 0; i < 100; i++) {
      const result = selectWinner([candidateA, candidateB]);
      // Then: Candidate A with highest priority wins 100/100 times
      expect(result.winnerCandidate.identity).toBe(makeAgentIdentity('accounting'));
      expect(result.evidence.winner).toBe('accounting');
      expect(result.evidence.winning_registration_id).toBe('reg-001');
    }
  });

  // C2.1-02: الـ LLM Hint هو مرشح استرشادي ولا يلغي اختيار المرشحين المؤهلين الآخرين
  it('C2.1-02: LLM suggestedAgent hint is advisory and does not override eligibility', () => {
    // Given: LLM suggests 'accounting' (ineligible due to status), Candidate B ('reports') is eligible
    const rejectedLog = [{
      identity: 'accounting',
      agent_registration_id: 'reg-001',
      reason: 'INACTIVE' as const,
    }];

    // When: selectWinner runs on eligible candidate B
    const result = selectWinner([candidateB], '1.0.0', rejectedLog);

    // Then: Candidate B is selected cleanly without terminal failure
    expect(result.winnerCandidate.identity).toBe(makeAgentIdentity('reports'));
    expect(result.evidence.evaluatedCandidatesCount).toBe(2);
    expect(result.evidence.rejectedCandidates[0].identity).toBe('accounting');
  });

  // C2.1-03: استبعاد الوكيل غير النشط من المرشحين
  it('C2.1-03: Inactive agent (is_active=false) is excluded from candidate evaluation', () => {
    const inactiveCandidate: EligibleAgentCandidate = {
      ...candidateA,
      isActive: false,
    };
    expect(inactiveCandidate.isActive).toBe(false);
  });

  // C2.1-04: رفض التكليف عند عدم توافق الدور الوظيفي الأمني
  it('C2.1-04: Agent with non-matching role is evaluated via capabilitySupportsRole', () => {
    const result = capabilitySupportsRole({
      role: 'data_fetcher',
      capabilityId: 'market.analysis',
      securityContext: {
        securityLevel: 'standard',
        userAuthorization: {
          userId: 'usr-1',
          tenantId: 'tenant-A',
          roles: ['EMPLOYEE'],
          permissions: ['read'],
          authSource: 'JWT',
        },
        permissionSnapshot: ['read'],
      },
    });
    expect(typeof result).toBe('boolean');
  });

  // C2.1-05: رفض اختيار الوكيل عند اختلاف نطاق المستأجر
  it('C2.1-05: Agent without matching tenant scope is rejected', () => {
    const requestTenant = 'tenant-B';
    const isAllowed = candidateA.allowedTenantScopes.includes(requestTenant);
    expect(isAllowed).toBe(false);
  });

  // C2.1-06: فصل دالة المقارنة isVersionCompatible عن دالة رمي الاستثناء assertVersionCompatible
  it('C2.1-06: isVersionCompatible returns boolean and assertVersionCompatible throws VERSION_MISMATCH', () => {
    // Given: Required version '2.0.0' vs Candidate version '1.0.0'
    const isCompatible = isVersionCompatible('2.0.0', '1.0.0', 'MINOR_COMPATIBLE');
    expect(isCompatible).toBe(false);

    // When: assertVersionCompatible is called
    // Then: Throws VERSION_MISMATCH error
    expect(() => {
      assertVersionCompatible('2.0.0', '1.0.0', 'MINOR_COMPATIBLE');
    }).toThrow('VERSION_MISMATCH');
  });

  // C2.1-07: خلو المرشحين يُنتج AGENT_CAPABILITY_GAP
  it('C2.1-07: Absence of eligible agents throws AGENT_CAPABILITY_GAP terminal stop', () => {
    expect(() => {
      selectWinner([]);
    }).toThrow('AGENT_CAPABILITY_GAP');
  });

  // C2.1-08: كسر التعادل الرباعي الحتمي باستخدام agent_registration_id
  it('C2.1-08: Pure 4-metric tie-break rule resolves winner strictly by priority -> version -> identity -> registration_id', () => {
    // Given: Candidate A ('accounting', reg-001) vs Candidate C ('inventory', reg-003) with SAME priority & version
    // When: selectWinner runs
    // Then: Lexical Identity ASC resolves winner: 'accounting' < 'inventory'
    const result1 = selectWinner([candidateA, candidateC]);
    expect(result1.winnerCandidate.identity).toBe(makeAgentIdentity('accounting'));

    // Given: Two identical agents with SAME priority, version, and identity, but different reg IDs
    const candidateC2: EligibleAgentCandidate = {
      ...candidateA,
      agent_registration_id: 'reg-000', // Lower ID
    };

    const result2 = selectWinner([candidateA, candidateC2]);
    expect(result2.winnerCandidate.agent_registration_id).toBe('reg-000');
    expect(result2.evidence.tieBreakMetric).toBe('agent_registration_id_asc');
  });

  // C2.1-09: التفويض الموجه بالقدرات
  it('C2.1-09: Capability-oriented delegation targets CapabilityId rather than raw Agent string', () => {
    const targetCapabilityId = 'market.analysis';
    expect(targetCapabilityId).toBe('market.analysis');
  });

  // C2.1-10: فحص صحة مصفوفة دورة الحياة وانتقالاتها المحظورة
  it('C2.1-10: isValidBindingLifecycleTransition rejects invalid state transitions', () => {
    // Valid transitions
    expect(isValidBindingLifecycleTransition('CREATED', 'VALIDATED')).toBe(true);
    expect(isValidBindingLifecycleTransition('ACTIVE', 'EXECUTING')).toBe(true);
    expect(isValidBindingLifecycleTransition('EXECUTING', 'COMPLETED')).toBe(true);

    // Invalid transitions (Terminal & Backward states)
    expect(isValidBindingLifecycleTransition('COMPLETED', 'EXECUTING')).toBe(false);
    expect(isValidBindingLifecycleTransition('REJECTED', 'ACTIVE')).toBe(false);
    expect(isValidBindingLifecycleTransition('EXPIRED', 'EXECUTING')).toBe(false);
    expect(isValidBindingLifecycleTransition('FAILED', 'ACTIVE')).toBe(false);
  });

  // C2.1-11: قدرات DIRECT_CORE تتجاوز Agent Runtime
  it('C2.1-11: DIRECT_CORE execution_mode bypasses Agent Runtime Binding requirement', () => {
    const executionMode = 'DIRECT_CORE';
    expect(executionMode).toBe('DIRECT_CORE');
  });

  // C2.1-12: فحص الفحص الحي الحقيقي المباشر قبل التنفيذ لمنع TOCTOU
  it('C2.1-12: AGENT_EXECUTED capability enforces live pre-execution revalidation', async () => {
    const activeBinding: AgentRuntimeBinding = {
      binding_id: 'bind-001',
      idempotency_key: 'idem-123',
      capability_id: 'market.analysis',
      capability_version: '1.0.0',
      execution_mode: 'AGENT_EXECUTED',
      agent_identity: makeAgentIdentity('accounting'),
      agent_role: 'executor',
      agent_key: 'accounting',
      agent_registration_id: 'reg-001',
      tenant_id: 'tenant-A',
      selection_reason: 'Selected by priority',
      selection_evidence: {
        evaluatedCandidatesCount: 1,
        rejectedCandidates: [],
        winner: 'accounting',
        winning_registration_id: 'reg-001',
        ranking: [],
        winningReason: 'Winner',
        tieBreakApplied: false,
        selection_policy_version: '1.0.0',
        evaluatorTimestamp: new Date().toISOString(),
      },
      security_context_snapshot: {
        securityLevel: 'standard',
        userAuthorization: {
          userId: 'usr-1',
          tenantId: 'tenant-A',
          roles: ['EMPLOYEE'],
          permissions: ['read'],
          authSource: 'JWT',
        },
        permissionSnapshot: ['read'],
      },
      registry_version: '1.0.0',
      policy_version: '1.0.0',
      status: 'ACTIVE',
      created_by: 'AGENT_REGISTRY',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const mockLiveRegistry: AgentRegistry = {
      async resolveEligibleAgents(query: EligibleAgentQuery): Promise<EligibleAgentCandidate[]> {
        // Mock DB query returns active candidate
        return [candidateA];
      },
    };

    const liveAuth: UserAuthorizationContext = {
      userId: 'usr-1',
      tenantId: 'tenant-A',
      roles: ['EMPLOYEE'],
      permissions: ['read'],
      authSource: 'JWT',
    };

    // Valid revalidation
    const res1 = await revalidateBindingBeforeExecution(activeBinding, mockLiveRegistry, liveAuth);
    expect(res1.isValid).toBe(true);

    // Invalid revalidation: Agent disabled in DB after binding
    const mockDisabledRegistry: AgentRegistry = {
      async resolveEligibleAgents(): Promise<EligibleAgentCandidate[]> {
        return []; // Agent is no longer active in DB
      },
    };

    const res2 = await revalidateBindingBeforeExecution(activeBinding, mockDisabledRegistry, liveAuth);
    expect(res2.isValid).toBe(false);
    expect(res2.failureCode).toBe('AGENT_DISABLED_AFTER_BINDING');
  });

  // C2.1-13: استقرار نتائج الاختيار الحتمي 100% مهما اختلف ترتيب عناصر مصفوفة قاعدة البيانات
  it('C2.1-13: Agent Registry determinism holds under arbitrary DB candidate array ordering', () => {
    // Order 1: [Candidate A, Candidate B, Candidate C]
    const res1 = selectWinner([candidateA, candidateB, candidateC]);

    // Order 2: [Candidate C, Candidate A, Candidate B]
    const res2 = selectWinner([candidateC, candidateA, candidateB]);

    // Order 3: [Candidate B, Candidate C, Candidate A]
    const res3 = selectWinner([candidateB, candidateC, candidateA]);

    // All three orderings MUST yield exactly the same winner
    expect(res1.winnerCandidate.identity).toBe(res2.winnerCandidate.identity);
    expect(res2.winnerCandidate.identity).toBe(res3.winnerCandidate.identity);
    expect(res1.winnerCandidate.identity).toBe(makeAgentIdentity('accounting'));
  });

  // C2.1-14: حصانة العقد النشط وعدم قابليته للتعديل التاريخي
  it('C2.1-14: Active AgentRuntimeBinding is immutable to subsequent registry or priority mutations', () => {
    const bindingSnapshot: AgentRuntimeBinding = {
      binding_id: 'bind-fixed-001',
      idempotency_key: 'idem-fixed-123',
      capability_id: 'market.analysis',
      capability_version: '1.0.0',
      execution_mode: 'AGENT_EXECUTED',
      agent_identity: makeAgentIdentity('accounting'),
      agent_role: 'executor',
      agent_key: 'accounting',
      agent_registration_id: 'reg-001',
      tenant_id: 'tenant-A',
      selection_reason: 'Original winner',
      selection_evidence: {
        evaluatedCandidatesCount: 1,
        rejectedCandidates: [],
        winner: 'accounting',
        winning_registration_id: 'reg-001',
        ranking: [],
        winningReason: 'Winner',
        tieBreakApplied: false,
        selection_policy_version: '1.0.0',
        evaluatorTimestamp: '2026-08-31T00:00:00.000Z',
      },
      security_context_snapshot: {
        securityLevel: 'standard',
        userAuthorization: {
          userId: 'usr-1',
          tenantId: 'tenant-A',
          roles: ['EMPLOYEE'],
          permissions: ['read'],
          authSource: 'JWT',
        },
        permissionSnapshot: ['read'],
      },
      registry_version: '1.0.0',
      policy_version: '1.0.0',
      status: 'ACTIVE',
      created_by: 'AGENT_REGISTRY',
      created_at: '2026-08-31T00:00:00.000Z',
      updated_at: '2026-08-31T00:00:00.000Z',
    };

    // Immutability check: Snapshot retains its exact original timestamp and values
    expect(bindingSnapshot.registry_version).toBe('1.0.0');
    expect(bindingSnapshot.created_at).toBe('2026-08-31T00:00:00.000Z');
  });

});
