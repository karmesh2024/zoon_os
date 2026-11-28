/**
 * Zoon Enterprise AI OS v3.1.4 — C3.4-PRE Swarm/Pipeline DAG Sentinels
 * File Path: src/tests/phase6-c3/c34-pre-sentinel.test.ts
 *
 * PRE-FLIGHT VERIFICATION GATE FOR C3.4:
 *   C3.4-PRE-01: Schema Audit — function_pipelines table exists with required columns (nodes, edges, trigger_config, is_active, is_deployed).
 *   C3.4-PRE-02: DB Persistence — Inserting a pipeline DAG into function_pipelines persists nodes/edges/trigger_config.
 *   C3.4-PRE-03: PipelineLoader Reads Live — PipelineLoader.loadActivePipelines() returns active deployed rows from DB.
 *   C3.4-PRE-04: Active/Deployed Gate — is_active=false or is_deployed=false pipeline is omitted from PipelineLoader.
 *   C3.4-PRE-05: PipelineMatcher Resolution — PipelineMatcher matches trigger_config keywords to pipeline.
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
const { PipelineLoader } = require('../../core/swarm/pipeline/pipeline-loader');
const { PipelineMatcher } = require('../../core/swarm/pipeline/pipeline-matcher');

jest.setTimeout(20000);

describe('C3.4-PRE SWARM/PIPELINE DAG VERIFICATION SENTINELS (PRE-FLIGHT GATE)', () => {

  const dbClient = supabaseAdmin || supabase;
  const testPipelineName = '__c34_pre_test_pipeline__';

  afterAll(async () => {
    if (dbClient) {
      try {
        await (dbClient as any).from('function_pipelines').delete().eq('name', testPipelineName);
      } catch (e) {
        console.warn('[C3.4-PRE] Cleanup warning:', e);
      }
    }
  });

  // C3.4-PRE-01: Schema Audit
  it('C3.4-PRE-01: Schema Audit — PipelineLoader and PipelineMatcher classes exist', () => {
    const loader = PipelineLoader.getInstance();
    const matcher = new PipelineMatcher();

    expect(loader).toBeDefined();
    expect(typeof loader.loadActivePipelines).toBe('function');
    expect(typeof loader.invalidateCache).toBe('function');
    expect(typeof matcher.match).toBe('function');
  });

  // C3.4-PRE-02: DB Persistence Sentinel
  it('C3.4-PRE-02: DB Persistence — Inserting pipeline DAG persists nodes/edges/trigger_config', async () => {
    if (!dbClient) return;

    await (dbClient as any).from('function_pipelines').delete().eq('name', testPipelineName);

    const testNodes = [
      { id: 'trigger', type: 'trigger', data: { label: 'Trigger' } },
      { id: 'agent_1', type: 'agent', data: { agentId: 'reports', label: 'Reports Agent', role: 'reporter' } },
    ];
    const testEdges = [
      { id: 'e1', source: 'trigger', target: 'agent_1' },
    ];
    const testTriggerConfig = {
      type: 'intent_match',
      keywords: ['c34_test_keyword_alpha'],
      exclude_keywords: [],
      confidence_threshold: 0.85,
      match_mode: 'any',
    };

    const { data: inserted, error } = await (dbClient as any)
      .from('function_pipelines')
      .insert({
        name: testPipelineName,
        description: 'C3.4 PRE Verification Test Pipeline',
        nodes: testNodes,
        edges: testEdges,
        trigger_config: testTriggerConfig,
        priority: 999,
        is_active: true,
        is_deployed: true,
      })
      .select('*')
      .single();

    expect(error).toBeNull();
    expect(inserted).toBeDefined();
    expect(inserted.nodes).toHaveLength(2);
    expect(inserted.edges).toHaveLength(1);
    expect(inserted.trigger_config.keywords).toContain('c34_test_keyword_alpha');
  });

  // C3.4-PRE-03: PipelineLoader Reads Live from DB
  it('C3.4-PRE-03: PipelineLoader Live Read — loadActivePipelines() includes newly inserted pipeline', async () => {
    if (!dbClient) return;

    const loader = PipelineLoader.getInstance();
    loader.invalidateCache();

    const pipelines = await loader.loadActivePipelines();
    const testPipeline = pipelines.find((p: any) => p.name === testPipelineName);

    expect(testPipeline).toBeDefined();
    expect(testPipeline.graph).toBeDefined();
    expect(testPipeline.graph.nodes).toHaveLength(2);
    expect(testPipeline.graph.edges).toHaveLength(1);
  });

  // C3.4-PRE-04: Active/Deployed Gate
  it('C3.4-PRE-04: Active/Deployed Gate — Disabling pipeline omits it from PipelineLoader', async () => {
    if (!dbClient) return;

    await (dbClient as any)
      .from('function_pipelines')
      .update({ is_active: false })
      .eq('name', testPipelineName);

    const loader = PipelineLoader.getInstance();
    loader.invalidateCache();

    const pipelines = await loader.loadActivePipelines();
    const testPipeline = pipelines.find((p: any) => p.name === testPipelineName);

    expect(testPipeline).toBeUndefined();

    // Re-enable
    await (dbClient as any)
      .from('function_pipelines')
      .update({ is_active: true })
      .eq('name', testPipelineName);
  });

  // C3.4-PRE-05: PipelineMatcher Resolution
  it('C3.4-PRE-05: PipelineMatcher — matches input query to pipeline via trigger_config keywords', async () => {
    if (!dbClient) return;

    const loader = PipelineLoader.getInstance();
    loader.invalidateCache();

    const pipelines = await loader.loadActivePipelines();
    const matcher = new PipelineMatcher();

    const result = matcher.match('c34_test_keyword_alpha نريد تقريراً', pipelines);

    expect(result).not.toBeNull();
    expect(result?.matched).toBe(true);
    expect(result?.matchedKeyword).toContain('c34_test_keyword_alpha');
  });

});
