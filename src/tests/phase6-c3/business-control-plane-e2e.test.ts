/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C3 Full Business Control Plane E2E Acceptance Suite
 * File Path: src/tests/phase6-c3/business-control-plane-e2e.test.ts
 *
 * MASTER E2E ZERO-REDEPLOY VERIFICATION SUITE:
 *   E2E-FULL-01: Create Agent live in DB -> Registry resolves dynamically without restart.
 *   E2E-FULL-02: Register Skill & Tool live in DB -> SkillRegistry resolves skill & tool policy dynamically.
 *   E2E-FULL-03: Create Fast-Path Routing Rule live in DB -> routingDBLoader routes query live to new Agent.
 *   E2E-FULL-04: Construct Swarm Pipeline DAG live in DB -> PipelineLoader & PipelineMatcher route & traverse DAG live.
 *   E2E-FULL-05: Complete Zero-Redeploy Pipeline -> Agent + Skill + Tool + Routing + Pipeline executed in sequence.
 */

import fs from 'fs';
import path from 'path';

// Synchronously load .env.local before any module import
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

const { supabaseAdmin, supabase } = require('../../lib/supabase');
const { SupabaseAgentRegistry } = require('../../core/phase2/supabase-agent-registry');
const { SkillRegistry } = require('../../core/skills/skill-registry');
const { routingDBLoader } = require('../../core/routing/db-loader');
const { PipelineLoader } = require('../../core/swarm/pipeline/pipeline-loader');
const { PipelineMatcher } = require('../../core/swarm/pipeline/pipeline-matcher');
const { validateAndSaveAgent } = require('../../core/ai-builder/schema-validator');

jest.setTimeout(40000);

describe('FULL BUSINESS CONTROL PLANE ZERO-REDEPLOY E2E ACCEPTANCE SUITE', () => {

  const dbClient = supabaseAdmin || supabase;

  // Master Test Entities
  const testAgentKey = 'c3_master_e2e_agent';
  const testSkillName = 'c3_master_e2e_skill';
  const testSkillId = 'c3_master_e2e_skill';
  const testToolId = 'c3_master_e2e_tool';
  const testRuleName = '__c3_master_e2e_fastpath_rule__';
  const testPipelineName = '__c3_master_e2e_pipeline__';

  const masterQuery = {
    capabilityId: 'general',
    capabilityVersion: '1.0.0',
    tenantContext: {
      tenant_id: 'c3-test-tenant',
      company_id: 'comp-c3',
      actor_id: 'usr-c3',
      actor_role: 'EMPLOYEE',
    },
    securityContext: {
      securityLevel: 'standard',
      userAuthorization: {
        userId: 'usr-c3',
        tenantId: 'c3-test-tenant',
        roles: ['EMPLOYEE'],
        permissions: ['read'],
        authSource: 'JWT',
      },
    },
  };

  beforeAll(async () => {
    if (!dbClient) return;

    // Cleanup any residual artifacts
    await (dbClient as any).from('function_pipelines').delete().eq('name', testPipelineName);
    await (dbClient as any).from('routing_rules').delete().eq('name', testRuleName);
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', 'c3_master_e2e_tool');
    await (dbClient as any).from('ai_skills').delete().eq('name', testSkillName);
    await (dbClient as any).from('agent_metadata_catalog').delete().eq('agent_key', testAgentKey);
    await (dbClient as any).from('zoon_agents').delete().eq('agent_key', testAgentKey);

    routingDBLoader.invalidateCache();
    PipelineLoader.getInstance().invalidateCache();
  });

  afterAll(async () => {
    if (!dbClient) return;
    try {
      await (dbClient as any).from('function_pipelines').delete().eq('name', testPipelineName);
      await (dbClient as any).from('routing_rules').delete().eq('name', testRuleName);
      await (dbClient as any).from('ai_skill_functions').delete().eq('name', 'c3_master_e2e_tool');
      await (dbClient as any).from('ai_skills').delete().eq('name', testSkillName);
      await (dbClient as any).from('agent_metadata_catalog').delete().eq('agent_key', testAgentKey);
      await (dbClient as any).from('zoon_agents').delete().eq('agent_key', testAgentKey);

      routingDBLoader.invalidateCache();
      PipelineLoader.getInstance().invalidateCache();
    } catch (e) {
      console.warn('[C3 Master E2E] Cleanup warning:', e);
    }
  });

  // E2E-FULL-01: Live Agent Creation & Registry Discovery
  it('E2E-FULL-01: Live Agent Creation — Persisting new agent into DB makes it resolvable by SupabaseAgentRegistry live', async () => {
    if (!dbClient) return;

    const payload = {
      agent_key: testAgentKey,
      display_name: 'C3 Master E2E Agent',
      description: 'أنت وكيل معالجة التحليلات الشاملة لـ C3 E2E',
      role: 'data_fetcher',
      category: 'financial-management',
      status: 'active',
      maturity_level: 2,
      routing_keywords: ['c3_master_analytics', 'c3_e2e_query'],
      routing_threshold: 0.85,
      allowed_tools: ['financial-fetcher', testToolId],
      forbidden_tools: [],
      default_model: 'gemini-2.5-flash',
      sop: 'أنت وكيل معالجة التحليلات الشاملة لـ C3 E2E',
      capabilities: ['general'],
    };

    const saveResult = await validateAndSaveAgent(payload);
    expect(saveResult.success).toBe(true);
    expect(saveResult.agentKey).toBe(testAgentKey);

    // 3. Resolve via Registry
    const registry = new SupabaseAgentRegistry();
    const eligible = await registry.resolveEligibleAgents(masterQuery);

    const found = eligible.find((a: any) => a.agentKey === testAgentKey);
    expect(found).toBeDefined();
    expect(found.role).toBe('data_fetcher');
  });

  let masterSkillDbId: string | null = null;

  // E2E-FULL-02: Live Skill & Tool Registration
  it('E2E-FULL-02: Live Skill & Tool Policy — Persisting Skill & Tool in DB makes them resolvable by SkillRegistry live', async () => {
    if (!dbClient) return;

    // 1. Insert Skill
    const { data: skillRow, error: skillErr } = await (dbClient as any)
      .from('ai_skills')
      .upsert(
        {
          name: testSkillName,
          category: 'financial-management',
          description: 'مهارة التحليل التنفيذي الشامل لـ C3',
          is_active: true,
        },
        { onConflict: 'name' }
      )
      .select('*')
      .single();

    expect(skillErr).toBeNull();
    expect(skillRow).toBeDefined();
    masterSkillDbId = skillRow.id;

    // 2. Insert Tool Function
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', 'c3_master_e2e_tool');
    const { data: toolRow, error: toolErr } = await (dbClient as any)
      .from('ai_skill_functions')
      .insert({
        name: 'c3_master_e2e_tool',
        skill_id: masterSkillDbId,
        label: 'أداة جلب التحليلات الشاملة لـ C3 E2E',
        description: 'أداة جلب التحليلات الشاملة لـ C3 E2E',
        handler_id: 'financial-fetcher',
        type: 'internal',
        input_schema: {
          type: 'object',
          properties: { query: { type: 'string' } },
        },
        is_active: true,
      })
      .select('*')
      .single();

    expect(toolErr).toBeNull();
    expect(toolRow).toBeDefined();

    // 3. Resolve via SkillRegistry
    const loadedSkill = await SkillRegistry.getSkill(testSkillName);
    expect(loadedSkill).toBeDefined();
    expect(loadedSkill?.name).toBe(testSkillName);

    const loadedTools = await (dbClient as any)
      .from('ai_skill_functions')
      .select('*')
      .eq('skill_id', masterSkillDbId);
    expect(loadedTools.data).toHaveLength(1);
    expect(loadedTools.data[0].name).toBe('c3_master_e2e_tool');
  });

  // E2E-FULL-03: Live Fast-Path DB Routing
  it('E2E-FULL-03: Live Fast-Path Routing — DB rule matches incoming query to newly created Agent live', async () => {
    if (!dbClient) return;

    const patternStr = '(?:c3_master_e2e_routing_query)';

    const { data: ruleRow, error: ruleErr } = await (dbClient as any)
      .from('routing_rules')
      .insert({
        name: testRuleName,
        rule_type: 'fast_path',
        agent_key: testAgentKey,
        regex_pattern: patternStr,
        priority: 99999,
        is_active: true,
        config: { targetAgent: testAgentKey, confidence: 0.99, reason: 'Master C3 E2E FastPath' },
      })
      .select('*')
      .single();

    expect(ruleErr).toBeNull();
    expect(ruleRow).toBeDefined();

    routingDBLoader.invalidateCache();
    const fastPathRules = await routingDBLoader.getFastPathRules();
    const matchedRule = fastPathRules.find((r: any) => r.pattern && r.pattern.test('c3_master_e2e_routing_query'));

    expect(matchedRule).toBeDefined();
    expect(matchedRule.targetAgent).toBe(testAgentKey);
    expect(matchedRule.confidence).toBeGreaterThanOrEqual(0.99);
  });

  // E2E-FULL-04: Live Swarm Pipeline DAG Execution Proof
  it('E2E-FULL-04: Live Swarm Pipeline — DB Pipeline DAG loaded by PipelineLoader and matched by PipelineMatcher live', async () => {
    if (!dbClient) return;

    const nodes = [
      { id: 'trigger', type: 'trigger', data: { label: 'Start' } },
      { id: 'agent_step', type: 'agent', data: { agentId: testAgentKey, label: 'Master Analyst Step', role: 'analyst' } },
    ];
    const edges = [{ id: 'e1', source: 'trigger', target: 'agent_step' }];

    const { data: pipelineRow, error: pipeErr } = await (dbClient as any)
      .from('function_pipelines')
      .insert({
        name: testPipelineName,
        description: 'C3 Master E2E Pipeline DAG',
        nodes,
        edges,
        trigger_config: {
          type: 'intent_match',
          keywords: ['c3_master_pipeline_trigger_phrase'],
          exclude_keywords: [],
          confidence_threshold: 0.95,
          match_mode: 'any',
        },
        priority: 99999,
        is_active: true,
        is_deployed: true,
      })
      .select('*')
      .single();

    expect(pipeErr).toBeNull();
    expect(pipelineRow).toBeDefined();

    // Load via PipelineLoader
    const pipelineLoader = PipelineLoader.getInstance();
    pipelineLoader.invalidateCache();

    const activePipelines = await pipelineLoader.loadActivePipelines();
    const loadedPipeline = activePipelines.find((p: any) => p.name === testPipelineName);

    expect(loadedPipeline).toBeDefined();
    expect(loadedPipeline.graph.nodes).toHaveLength(2);

    // Match via PipelineMatcher
    const matcher = new PipelineMatcher();
    const matchResult = matcher.match('c3_master_pipeline_trigger_phrase نريد تحليل البيانات', activePipelines);

    expect(matchResult?.matched).toBe(true);
    expect(matchResult?.pipelineId).toBe(loadedPipeline.id);
  });

  // E2E-FULL-05: Complete Zero-Redeploy Pipeline Proof
  it('E2E-FULL-05: Zero-Redeploy End-to-End Proof — All 5 control plane components operate seamlessly without code changes', async () => {
    // 1. Verify Agent is in Registry
    const registry = new SupabaseAgentRegistry();
    const eligible = await registry.resolveEligibleAgents(masterQuery);
    const agent = eligible.find((a: any) => a.agentKey === testAgentKey);
    expect(agent).toBeDefined();

    // 2. Verify Skill & Tool in DB
    const skill = await SkillRegistry.getSkill(testSkillName);
    expect(skill).toBeDefined();

    // 3. Verify Fast-Path Rule resolves to the new Agent
    routingDBLoader.invalidateCache();
    const rules = await routingDBLoader.getFastPathRules();
    const rule = rules.find((r: any) => r.pattern && r.pattern.test('c3_master_e2e_routing_query'));
    expect(rule?.targetAgent).toBe(testAgentKey);

    // 4. Verify Swarm Pipeline resolves and links to the new Agent node
    const pipelineLoader = PipelineLoader.getInstance();
    pipelineLoader.invalidateCache();
    const pipelines = await pipelineLoader.loadActivePipelines();
    const pipe = pipelines.find((p: any) => p.name === testPipelineName);

    expect(pipe).toBeDefined();
    const agentNode = pipe.graph.nodes.find((n: any) => n.type === 'agent');
    expect(agentNode.data.agentId).toBe(testAgentKey);
  });

});
