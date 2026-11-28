/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Phase 3 DB-Backed Agent Registry Test Suite
 * File Path: src/tests/phase3/c21-db-agent-registry.test.ts
 *
 * Verifies Phase 3 DB-backed Registry functionality:
 *   1. SupabaseAgentRegistry resolves candidates directly from DB table `zoon_agents`.
 *   2. Enforces Constitutional Invariant 5: agent_registration_id === row.id (UUID).
 *   3. Evaluates DB eligibility filters (is_active, capability, tenant scope).
 *   4. Connects DB candidate resolution -> selectWinner() -> AgentRuntimeBinding creation.
 *   5. Keeps DB Registry Tests strictly separated from Pure Logic Suite.
 */

import { SupabaseAgentRegistry } from '../../core/phase2/supabase-agent-registry';
import { EligibleAgentQuery } from '../../core/phase2/agent-registry-contracts';
import { selectWinner } from '../../core/phase2/deterministic-selector';
import { AgentRuntimeBinding } from '../../core/phase2/agent-runtime-binding';
import { makeAgentIdentity } from '../../core/security/canonical-agent-identity-registry';

describe('C2.1 PHASE 3 DB-BACKED AGENT REGISTRY SUITE', () => {

  const mockDbRows = [
    {
      id: 'uuid-db-001',
      agent_key: 'accounting',
      display_name: 'Accounting Agent',
      is_active: true,
      role: 'executor',
      priority: 15,
      version: '2.1.0',
      capabilities: ['market.analysis', 'attendance.read'],
      allowed_tenant_scopes: ['tenant-A', 'default_tenant'],
    },
    {
      id: 'uuid-db-002',
      agent_key: 'reports',
      display_name: 'Reports Agent',
      is_active: true,
      role: 'synthesizer',
      priority: 10,
      version: '2.0.0',
      capabilities: ['market.analysis'],
      allowed_tenant_scopes: ['tenant-A'],
    },
    {
      id: 'uuid-db-003',
      agent_key: 'disabled_agent',
      display_name: 'Disabled Agent',
      is_active: false,
      role: 'executor',
      priority: 20,
      version: '3.0.0',
      capabilities: ['market.analysis'],
      allowed_tenant_scopes: ['tenant-A'],
    },
    {
      id: 'uuid-db-004',
      agent_key: 'restricted_tenant_agent',
      display_name: 'Restricted Tenant Agent',
      is_active: true,
      role: 'executor',
      priority: 25,
      version: '1.0.0',
      capabilities: ['market.analysis'],
      allowed_tenant_scopes: ['tenant-OTHER-ONLY'],
    },
  ];

  // Mock Supabase client returning data
  const mockSupabaseClient = {
    from: (tableName: string) => {
      expect(tableName).toBe('zoon_agents');
      return {
        select: () => ({
          eq: (field: string, val: any) => ({
            data: mockDbRows.filter(r => (r as any)[field] === val),
            error: null,
          }),
        }),
      };
    },
  };

  const dbRegistry = new SupabaseAgentRegistry(mockSupabaseClient);

  const sampleQuery: EligibleAgentQuery = {
    capabilityId: 'market.analysis',
    capabilityVersion: '1.0.0',
    tenantContext: {
      tenant_id: 'tenant-A',
      company_id: 'comp-1',
      actor_id: 'usr-1',
      actor_role: 'EMPLOYEE',
    },
    securityContext: {
      securityLevel: 'standard',
      userAuthorization: {
        userId: 'usr-1',
        tenantId: 'tenant-A',
        roles: ['EMPLOYEE'],
        permissions: ['read'],
        authSource: 'JWT',
      },
    },
  };

  it('C2.1-DB-01: SupabaseAgentRegistry resolves active DB candidates correctly', async () => {
    const candidates = await dbRegistry.resolveEligibleAgents(sampleQuery);

    // Then: Returns 2 candidates (accounting & reports). Disabled agent and restricted tenant agent are excluded.
    expect(candidates.length).toBe(2);
    expect(candidates.map(c => c.agentKey)).toContain('accounting');
    expect(candidates.map(c => c.agentKey)).toContain('reports');
    expect(candidates.map(c => c.agentKey)).not.toContain('disabled_agent');
    expect(candidates.map(c => c.agentKey)).not.toContain('restricted_tenant_agent');
  });

  it('C2.1-DB-02: Enforces Constitutional Invariant 5: agent_registration_id === row.id (UUID)', async () => {
    const candidates = await dbRegistry.resolveEligibleAgents(sampleQuery);

    const accountingCandidate = candidates.find(c => c.agentKey === 'accounting');
    expect(accountingCandidate).toBeDefined();
    // Verify exact alignment with DB primary key UUID
    expect(accountingCandidate?.agent_registration_id).toBe('uuid-db-001');

    const reportsCandidate = candidates.find(c => c.agentKey === 'reports');
    expect(reportsCandidate?.agent_registration_id).toBe('uuid-db-002');
  });

  it('C2.1-DB-03: Integrates DB Candidate Resolution -> selectWinner() -> AgentRuntimeBinding without calling Agent Runtime', async () => {
    // 1. Resolve candidates from DB
    const candidates = await dbRegistry.resolveEligibleAgents(sampleQuery);

    // 2. Select Winner via Pure Deterministic Selector
    const selection = selectWinner(candidates, '1.0.0');

    expect(selection.winnerCandidate.agentKey).toBe('accounting');
    expect(selection.evidence.winning_registration_id).toBe('uuid-db-001');

    // 3. Formulate AgentRuntimeBinding (Stops cleanly at Binding creation - NO runtime adapter call)
    const binding: AgentRuntimeBinding = {
      binding_id: 'bind-db-100',
      idempotency_key: 'idem-db-100',
      capability_id: sampleQuery.capabilityId,
      capability_version: sampleQuery.capabilityVersion,
      execution_mode: 'AGENT_EXECUTED',
      agent_identity: selection.winnerCandidate.identity,
      agent_role: selection.winnerCandidate.role,
      agent_key: selection.winnerCandidate.agentKey,
      agent_registration_id: selection.winnerCandidate.agent_registration_id,
      tenant_id: sampleQuery.tenantContext.tenant_id,
      selection_reason: selection.evidence.winningReason,
      selection_evidence: selection.evidence,
      security_context_snapshot: {
        securityLevel: sampleQuery.securityContext.securityLevel,
        userAuthorization: sampleQuery.securityContext.userAuthorization,
        permissionSnapshot: sampleQuery.securityContext.userAuthorization.permissions,
      },
      registry_version: '1.0.0',
      policy_version: '1.0.0',
      status: 'ACTIVE',
      created_by: 'AGENT_REGISTRY',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    expect(binding.status).toBe('ACTIVE');
    expect(binding.agent_identity).toBe(makeAgentIdentity('accounting'));
    expect(binding.agent_registration_id).toBe('uuid-db-001');
    expect(binding.execution_mode).toBe('AGENT_EXECUTED');
  });

  it('C2.1-DB-04: Changing DB priority dynamically changes the selected winner', async () => {
    // Modify DB rows dynamically: boost reports priority to 50
    const dynamicDbRows = mockDbRows.map(r => r.agent_key === 'reports' ? { ...r, priority: 50 } : r);

    const dynamicClient = {
      from: () => ({
        select: () => ({
          eq: (field: string, val: any) => ({
            data: dynamicDbRows.filter(r => (r as any)[field] === val),
            error: null,
          }),
        }),
      }),
    };

    const dynamicRegistry = new SupabaseAgentRegistry(dynamicClient);
    const candidates = await dynamicRegistry.resolveEligibleAgents(sampleQuery);
    const selection = selectWinner(candidates);

    // Reports agent now wins because DB priority was changed from 10 to 50
    expect(selection.winnerCandidate.agentKey).toBe('reports');
    expect(selection.evidence.winning_registration_id).toBe('uuid-db-002');
  });

});
