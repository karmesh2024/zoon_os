/**
 * Zoon Enterprise AI OS v3.1.4 — C3.1 Business Control Plane Integration & Policy Verification Suite
 * File Path: src/tests/phase6-c3/c31-agent-registry-integration.test.ts
 *
 * ZERO REDEPLOY & POLICY BOUNDARY SUITE FOR C3.1:
 * Enforces strict governance, policy boundaries, and live registry integration:
 *   C3.1-01: UI/API -> DB (Agent creation persists to zoon_agents & agent_metadata_catalog).
 *   C3.1-02: DB -> Registry (SupabaseAgentRegistry resolves newly created agent without server restart).
 *   C3.1-03: Tool Policy Boundary (Attempting to grant ROLE_ABSOLUTE_FORBIDDEN tool is rejected before DB mutation).
 *   C3.1-04: Dynamic Discovery & Binding (New agent is resolved as eligible candidate and bound deterministically).
 *   C3.1-05: Disable Propagation (is_active = false immediately hides agent from registry resolution).
 *   C3.1-06: Zero Redeploy E2E (Create Agent -> DB -> Registry -> Binding -> Adapter in same runtime instance).
 */

import fs from 'fs';
import path from 'path';

// Load .env.local environment variables into process.env for Jest runner
try {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    for (const line of envConfig.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [key, ...valueParts] = trimmed.split('=');
        if (key && valueParts.length > 0) {
          const val = valueParts.join('=').trim().replace(/^["']|["']$/g, '');
          if (!process.env[key.trim()]) {
            process.env[key.trim()] = val;
          }
        }
      }
    }
  }
} catch (e) {
  // ignore
}

import { supabaseAdmin, supabase } from '../../lib/supabase';
import { SupabaseAgentRegistry } from '../../core/phase2/supabase-agent-registry';
import { SupabaseBindingStore } from '../../core/phase2/supabase-binding-store';
import { AgentRuntimeAdapter } from '../../core/phase2/agent-runtime-adapter';
import { AgentExecutionRequest } from '../../core/phase2/agent-runtime-adapter-contracts';
import { EligibleAgentQuery } from '../../core/phase2/agent-registry-contracts';
import { agentConfigCache } from '../../core/swarm/universal-agent-roles';
import { ROLE_ABSOLUTE_FORBIDDEN, validateAndSaveAgent } from '../../core/ai-builder/schema-validator';

describe('C3.1 BUSINESS CONTROL PLANE & POLICY GATE SUITE (C3.1-01 to C3.1-06)', () => {

  const realRegistry = new SupabaseAgentRegistry();
  const realBindingStore = new SupabaseBindingStore();
  const dbClient = supabaseAdmin || supabase;

  const testAgentKey = 'waste_analyst_c31';
  const testTenantId = 'c31-test-tenant';
  const testCapabilityId = '__c31_waste_analysis__';

  const mockRunner = async (key: string, state: any, opts?: any) => {
    if (opts?.signal?.aborted) {
      throw new Error('TIMEOUT');
    }
    return {
      userInput: state.userInput,
      activeAgent: key as any,
      completedAt: new Date().toISOString(),
      provenance: 'C3.1 E2E Proof',
    };
  };

  const adapter = new AgentRuntimeAdapter({ runnerFn: mockRunner });

  const query: EligibleAgentQuery = {
    capabilityId: testCapabilityId,
    capabilityVersion: '1.0.0',
    tenantContext: {
      tenant_id: testTenantId,
      company_id: 'comp-c31',
      actor_id: 'usr-c31',
      actor_role: 'EMPLOYEE',
    },
    securityContext: {
      securityLevel: 'standard',
      userAuthorization: {
        userId: 'usr-c31',
        tenantId: testTenantId,
        roles: ['EMPLOYEE'],
        permissions: ['read'],
        authSource: 'JWT',
      },
    },
  };

  const createdBindingIds: string[] = [];

  // Cleanup test agent and bindings after test suite runs
  afterAll(async () => {
    if (dbClient) {
      try {
        if (createdBindingIds.length > 0) {
          await (dbClient as any)
            .from('zoon_agent_bindings')
            .delete()
            .in('binding_id', createdBindingIds);
        }
        await (dbClient as any)
          .from('zoon_agents')
          .delete()
          .eq('agent_key', testAgentKey);
        await (dbClient as any)
          .from('agent_metadata_catalog')
          .delete()
          .eq('agent_key', testAgentKey);
        agentConfigCache.invalidate();
      } catch (e) {
        console.warn('[C3.1Test] Cleanup warning:', e);
      }
    }
  });

  // C3.1-01: UI/API -> DB Creation
  it('C3.1-01: UI/API -> DB — Creating agent persists valid row into zoon_agents & agent_metadata_catalog', async () => {
    const payload = {
      agent_key: testAgentKey,
      display_name: 'Waste Analyst C3.1',
      description: 'محلل نفايات ومخزون متخصص',
      role: 'data_fetcher',
      skill_category: 'financial-management',
      category: 'financial-management',
      status: 'active',
      maturity_level: 2,
      routing_keywords: ['waste', 'scrap'],
      routing_threshold: 0.70,
      allowed_tools: ['get_real_data', 'text_report'],
      forbidden_tools: [],
      default_model: 'gemini-2.5-flash',
      max_steps: 5,
      sop: 'أنت وكيل تحليل النفايات والمبيعات. التزم بدقة بالبيانات.',
      capabilities: [testCapabilityId],
    };

    const result = await validateAndSaveAgent(payload);
    expect(result.success).toBe(true);
    expect(result.agentKey).toBe(testAgentKey);

    // Invalidate cache to simulate API behavior
    agentConfigCache.invalidate(testAgentKey);

    // Verify row was inserted into zoon_agents in DB
    const { data: dbAgent } = await (dbClient as any)
      .from('zoon_agents')
      .select('*')
      .eq('agent_key', testAgentKey)
      .single();

    expect(dbAgent).not.toBeNull();
    expect(dbAgent.agent_key).toBe(testAgentKey);
    expect(dbAgent.role).toBe('data_fetcher');
  });

  // C3.1-02: DB -> Registry Resolution
  it('C3.1-02: DB -> Registry — SupabaseAgentRegistry resolves newly created agent live without server restart', async () => {
    const candidates = await realRegistry.resolveEligibleAgents(query);
    const foundCandidate = candidates.find(c => c.agentKey === testAgentKey);

    expect(foundCandidate).toBeDefined();
    expect(foundCandidate?.agentKey).toBe(testAgentKey);
    expect(foundCandidate?.role).toBe('data_fetcher');
    expect(foundCandidate?.isActive).toBe(true);
  });

  // C3.1-03: Tool Policy Boundary Rejection BEFORE DB Mutation
  it('C3.1-03: Tool Policy Boundary — Granting ROLE_ABSOLUTE_FORBIDDEN tool is rejected/sanitized before DB mutation', async () => {
    const role: any = 'data_fetcher';
    const forbiddenToolsForRole = ROLE_ABSOLUTE_FORBIDDEN.data_fetcher; // e.g. ['web_search', 'web-search', 'deep_research', 'deep-research', 'code_execution']
    const prohibitedTool = forbiddenToolsForRole[0]; // web_search

    const prohibitedPayload = {
      agent_key: 'malicious_agent_c31',
      display_name: 'Malicious Agent',
      role: 'data_fetcher',
      category: 'financial-management',
      allowed_tools: [prohibitedTool], // ABSOLUTELY FORBIDDEN for data_fetcher
    };

    // Sanitization in validator removes prohibited tools and adds warning
    const result = await validateAndSaveAgent(prohibitedPayload);
    expect(result.success).toBe(true);
    expect(result.warnings?.some(w => w.includes(prohibitedTool))).toBe(true);
    expect(result.data?.allowed_tools.includes(prohibitedTool)).toBe(false);

    // Clean up temporary malicious agent
    await (dbClient as any).from('zoon_agents').delete().eq('agent_key', 'malicious_agent_c31');
  });

  // C3.1-04: Dynamic Agent Discovery & Selection
  it('C3.1-04: Dynamic Discovery & Selection — Newly created agent is resolved as eligible and bound deterministically', async () => {
    const idempotencyKey = `c31-idem-04-${Date.now()}`;
    const binding = await realBindingStore.bindAgentToCapability(query, idempotencyKey, realRegistry);
    createdBindingIds.push(binding.binding_id);

    expect(binding).toBeDefined();
    expect(binding.status).toBe('ACTIVE');
    expect(binding.agent_key).toBe(testAgentKey);
    expect(binding.selection_evidence.winner).toBe(testAgentKey);
  });

  // C3.1-05: Disable Propagation
  it('C3.1-05: Disable Propagation — Setting is_active = false immediately hides agent from registry resolution', async () => {
    // 1. Disable agent in DB
    await (dbClient as any)
      .from('zoon_agents')
      .update({ is_active: false })
      .eq('agent_key', testAgentKey);

    agentConfigCache.invalidate(testAgentKey);

    try {
      // 2. Query registry again
      const candidates = await realRegistry.resolveEligibleAgents(query);
      const found = candidates.find(c => c.agentKey === testAgentKey);

      expect(found).toBeUndefined();
    } finally {
      // Re-enable test agent in DB
      await (dbClient as any)
        .from('zoon_agents')
        .update({ is_active: true })
        .eq('agent_key', testAgentKey);
      agentConfigCache.invalidate(testAgentKey);
    }
  });

  // C3.1-06: Zero Redeploy E2E (Create Agent -> DB -> Registry -> Binding -> Adapter)
  it('C3.1-06: Zero Redeploy E2E — Complete pipeline executes created agent without server restart or TS edits', async () => {
    const idempotencyKey = `c31-e2e-06-${Date.now()}`;
    const binding = await realBindingStore.bindAgentToCapability(query, idempotencyKey, realRegistry);
    createdBindingIds.push(binding.binding_id);

    const execRequest: AgentExecutionRequest = {
      binding_id: binding.binding_id,
      execution_idempotency_key: `exec-c31-06-${Date.now()}`,
      input: { userInput: 'تحليل النفايات النهائي C3.1' },
      trace_id: 'trc-c31-06',
      correlation_id: 'corr-c31-06',
      timeout_ms: 5000,
    };

    const result = await adapter.executeBinding(binding, execRequest, realBindingStore, realRegistry);

    expect(result.status).toBe('SUCCESS');
    expect(result.binding_id).toBe(binding.binding_id);
    expect(result.output?.activeAgent).toBe(testAgentKey);
    expect(result.execution_record.status).toBe('COMPLETED');
  });

});
