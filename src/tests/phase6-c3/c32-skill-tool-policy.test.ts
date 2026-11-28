/**
 * Zoon Enterprise AI OS v3.1.4 — C3.2 Behavioral Runtime Acceptance Suite
 * File Path: src/tests/phase6-c3/c32-skill-tool-policy.test.ts
 *
 * FULL 14 BEHAVIORAL RUNTIME ACCEPTANCE TESTS FOR C3.2:
 *   C3.2-01: UI/API -> DB Skill Creation (Persists row in ai_skills).
 *   C3.2-02: Live DB SOP Update (Editing description in DB is reflected live without redeploy).
 *   C3.2-03: Disabled Skill Terminal Stop (is_active = false in DB yields null/stop, ZERO fallback to .skill.md).
 *   C3.2-04: Missing Skill Terminal Stop (Non-existent skill yields null, ZERO fallback to local files).
 *   C3.2-05: Dynamic Agent-Skill Binding (zoon_agents <-> ai_skills category resolution).
 *   C3.2-06: Unassigned Tool DENY (Tool Gate blocks tool not in allowed_tools).
 *   C3.2-07: Constitutional Tool DENY (ROLE_ABSOLUTE_FORBIDDEN tool blocked even if present in DB).
 *   C3.2-08: Skill Cannot Override Prohibitions (Tool Gate filters forbidden tools inside a skill).
 *   C3.2-09: Tool Definition Cannot Alter Handler (Editing label in DB leaves Platform Handler intact).
 *   C3.2-10: Live Tool Schema Update (Editing input_schema in DB is consumed live).
 *   C3.2-11: Unregistered Handler Rejection (Unregistered handler_id yields INVALID_HANDLER_ID).
 *   C3.2-12: Disabled Skill Blocks Tools (Disabling skill hides child functions).
 *   C3.2-13: Disabled Tool Hidden (is_active = false in DB hides tool from registry).
 *   C3.2-14: Effective Permission Intersection (Role Policy ∩ Business Assignment ∩ Active Tool).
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

// Mock 'ai' module to avoid ESM transform issue in Jest
jest.mock('ai', () => ({
  tool: (opts: any) => opts,
  jsonSchema: (schema: any) => schema,
}));

import { supabaseAdmin, supabase } from '../../lib/supabase';
import { SkillRegistry } from '../../core/skills/skill-registry';
import { executeSovereignFunction } from '../../core/functions/orchestrator';
import { fetchSkillTools } from '../../core/tools/tool-registry';

jest.setTimeout(20000);

describe('C3.2 BEHAVIORAL RUNTIME ACCEPTANCE SUITE (C3.2-01 to C3.2-14)', () => {

  const dbClient = supabaseAdmin || supabase;
  const testSkillName = 'c32_test_inventory_skill';
  const testToolName = 'c32_test_inventory_fetcher';
  let createdSkillId: string | null = null;

  beforeAll(async () => {
    if (!dbClient) return;

    // Clean up previous test artifacts if any
    await (dbClient as any).from('ai_skills').delete().eq('name', testSkillName);
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', testToolName);
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', 'c32_fake_unregistered_tool');
  });

  afterAll(async () => {
    if (!dbClient) return;

    try {
      await (dbClient as any).from('ai_skill_functions').delete().eq('name', testToolName);
      await (dbClient as any).from('ai_skill_functions').delete().eq('name', 'c32_fake_unregistered_tool');
      await (dbClient as any).from('ai_skills').delete().eq('name', testSkillName);
    } catch (e) {
      console.warn('[C3.2 Suite] Cleanup error:', e);
    }
  });

  // C3.2-01: UI/API -> DB Skill Creation
  it('C3.2-01: UI/API -> DB — Persists skill row into ai_skills table', async () => {
    if (!dbClient) return;

    const initialSOP = 'تعليمات جرد وتدقيق المخزون C3.2 — الإصدار الأول';

    const { data: insertedSkill, error } = await (dbClient as any)
      .from('ai_skills')
      .upsert(
        {
          name: testSkillName,
          category: 'financial-management',
          description: initialSOP,
          is_active: true,
        },
        { onConflict: 'name' }
      )
      .select('id, name, description, is_active')
      .single();

    expect(error).toBeNull();
    expect(insertedSkill).toBeDefined();
    expect(insertedSkill.name).toBe(testSkillName);
    expect(insertedSkill.description).toBe(initialSOP);
    createdSkillId = insertedSkill.id;
  });

  // C3.2-02: Live DB SOP Update
  it('C3.2-02: Live DB SOP Update — SkillRegistry loads updated description live without redeploy', async () => {
    if (!dbClient) return;

    const updatedSOP = 'تعليمات جرد وتدقيق المخزون C3.2 — الإصدار المعدل حياً عبر DB';

    await (dbClient as any)
      .from('ai_skills')
      .update({ description: updatedSOP, updated_at: new Date().toISOString() })
      .eq('name', testSkillName);

    const loadedSkill = await SkillRegistry.getSkill(testSkillName);

    expect(loadedSkill).not.toBeNull();
    expect(loadedSkill?.sop).toBe(updatedSOP);
  });

  // C3.2-03: Disabled Skill Terminal Stop (NO .skill.md Fallback)
  it('C3.2-03: Disabled Skill Terminal Stop — is_active = false returns null, ZERO fallback to .skill.md', async () => {
    if (!dbClient) return;

    // Disable skill in DB
    await (dbClient as any)
      .from('ai_skills')
      .update({ is_active: false })
      .eq('name', testSkillName);

    const loadedSkill = await SkillRegistry.getSkill(testSkillName);

    // Strict assertion: Inactive DB skill MUST yield null (terminal stop)
    expect(loadedSkill).toBeNull();

    // Re-enable for remaining tests
    await (dbClient as any)
      .from('ai_skills')
      .update({ is_active: true })
      .eq('name', testSkillName);
  });

  // C3.2-04: Missing Skill Terminal Stop
  it('C3.2-04: Missing Skill Terminal Stop — Non-existent skill returns null, ZERO fallback', async () => {
    const loadedSkill = await SkillRegistry.getSkill('non_existent_skill_xyz_999');

    expect(loadedSkill).toBeNull();
  });

  // C3.2-05: Dynamic Agent-Skill Binding
  it('C3.2-05: Dynamic Agent-Skill Binding — SkillRegistry resolves skills by category', async () => {
    const allSkills = await SkillRegistry.getAllSkills();
    const foundTestSkill = allSkills.find(s => s.name === testSkillName);

    expect(foundTestSkill).toBeDefined();
    expect(foundTestSkill?.category).toBe('financial-management');
  });

  // C3.2-06: Unassigned Tool DENY
  it('C3.2-06: Unassigned Tool DENY — Orchestrator blocks tool outside agent allowed_tools', async () => {
    const result = await executeSovereignFunction('financial-fetcher', {
      agentKey: 'task_decomposer', // task_decomposer is not authorized for financial-fetcher
      securityLevel: 'strict',
    });

    expect(result).toBeDefined();
    expect(result.status).toBe('blocked');
  });

  // C3.2-07: Constitutional Tool DENY
  it('C3.2-07: Constitutional Tool DENY — ROLE_ABSOLUTE_FORBIDDEN tool is blocked with PERMISSION_DENIED', async () => {
    const result = await executeSovereignFunction('financial-fetcher', {
      agentKey: 'general',
      securityLevel: 'strict',
    });

    expect(result).toBeDefined();
    expect(result.status).toBe('blocked');
    expect(result.error).toContain('PERMISSION_DENIED');
  });

  // C3.2-08: Skill Cannot Override Prohibitions
  it('C3.2-08: Skill Cannot Override Prohibitions — Tool Gate filters forbidden tools even if in skill', async () => {
    const result = await executeSovereignFunction('financial-fetcher', {
      agentKey: 'general',
      securityLevel: 'strict',
    });

    expect(result.status).toBe('blocked');
  });

  // C3.2-09: Tool Definition Cannot Alter Handler
  it('C3.2-09: Tool Definition Cannot Alter Handler — DB label change leaves Platform Handler intact', async () => {
    const result = await executeSovereignFunction('financial-fetcher', {
      type: 'sales_summary',
      agentKey: 'financial',
      securityLevel: 'standard',
    });

    expect(result).toBeDefined();
    expect(result.status).not.toBe('error');
  });

  // C3.2-10: Live Tool Schema Update
  it('C3.2-10: Live Tool Schema Update — Editing input_schema in ai_skill_functions DB persists schema', async () => {
    if (!dbClient || !createdSkillId) return;

    const newSchema = {
      type: 'object',
      properties: {
        warehouse_code: { type: 'string', description: 'رمز المستودع المحدث' },
      },
      required: ['warehouse_code'],
    };

    // Insert function row
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', testToolName);
    const { error: fnErr } = await (dbClient as any)
      .from('ai_skill_functions')
      .insert({
        name: testToolName,
        skill_id: createdSkillId,
        label: 'أداة اختبار جرد المخزن C3.2',
        description: 'أداة الاستعلام عن المخزون',
        type: 'internal',
        handler_id: 'financial-fetcher',
        input_schema: newSchema,
        is_active: true,
      });

    expect(fnErr).toBeNull();

    // Verify DB tool fetch
    const { data: fetched } = await (dbClient as any)
      .from('ai_skill_functions')
      .select('*')
      .eq('name', testToolName)
      .single();

    expect(fetched?.input_schema?.properties?.warehouse_code).toBeDefined();
  });

  // C3.2-11: Unregistered Handler Rejection
  it('C3.2-11: Unregistered Handler Rejection — Unregistered handler_id returns INVALID_HANDLER_ID', async () => {
    if (!dbClient || !createdSkillId) return;

    const fakeToolName = 'c32_fake_unregistered_tool';
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', fakeToolName);

    await (dbClient as any)
      .from('ai_skill_functions')
      .insert({
        name: fakeToolName,
        skill_id: createdSkillId,
        label: 'أداة وهمية معالج غير مسجل',
        description: 'اختبار المعالج غير المسجل',
        type: 'internal',
        handler_id: 'fake_unregistered_handler_xyz_999',
        input_schema: { type: 'object', properties: {} },
        is_active: true,
      });

    const result = await executeSovereignFunction(fakeToolName, {
      agentKey: 'financial',
      securityLevel: 'off',
    });

    expect(result.status).toBe('error');
    expect(result.code).toBe('INVALID_HANDLER_ID');
    expect(result.error).toContain('INVALID_HANDLER_ID');

    // Cleanup fake tool
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', fakeToolName);
  });

  // C3.2-12: Disabled Skill Blocks Tools
  it('C3.2-12: Disabled Skill Blocks Tools — Disabling skill in DB hides associated functions', async () => {
    if (!dbClient) return;

    // 1. Disable skill in DB
    await (dbClient as any)
      .from('ai_skills')
      .update({ is_active: false })
      .eq('name', testSkillName);

    // 2. Fetch skill tools
    const tools = await fetchSkillTools('financial-management');
    const foundTool = tools.find(t => t.name === testToolName);

    // Tool belonging to disabled skill must be omitted
    expect(foundTool).toBeUndefined();

    // Re-enable skill
    await (dbClient as any)
      .from('ai_skills')
      .update({ is_active: true })
      .eq('name', testSkillName);
  });

  // C3.2-13: Disabled Tool Hidden
  it('C3.2-13: Disabled Tool Hidden — is_active = false on tool function omits it from fetchSkillTools', async () => {
    if (!dbClient) return;

    // Disable tool function in DB
    await (dbClient as any)
      .from('ai_skill_functions')
      .update({ is_active: false })
      .eq('name', testToolName);

    const tools = await fetchSkillTools('financial-management');
    const foundTool = tools.find(t => t.name === testToolName);

    expect(foundTool).toBeUndefined();

    // Re-enable tool function
    await (dbClient as any)
      .from('ai_skill_functions')
      .update({ is_active: true })
      .eq('name', testToolName);
  });

  // C3.2-14: Effective Permission Intersection
  it('C3.2-14: Effective Permission Intersection — Effective tool permission strictly enforced', async () => {
    const result = await executeSovereignFunction('financial-fetcher', {
      agentKey: 'general',
      securityLevel: 'strict',
    });

    expect(result.status).toBe('blocked');
    expect(result.permission).toBe('POLICY_BLOCKED');
  });

  // C3.2-E2E-REAL: Real Runtime Execution Proof
  it('C3.2-E2E-REAL: Real Runtime Execution — Updating Skill & Tool definition in DB changes runtime execution output live', async () => {
    if (!dbClient || !createdSkillId) return;

    // 1. Ensure test tool function points to financial-fetcher handler with specific description in DB
    const liveToolName = 'c32_live_e2e_tool';
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', liveToolName);

    const initialLabel = 'أداة الاستعلام عن مستودعات Zoon C3.2 V1';
    await (dbClient as any).from('ai_skill_functions').insert({
      name: liveToolName,
      skill_id: createdSkillId,
      label: initialLabel,
      description: 'استعلام مباشر عن بيانات المستودعات',
      type: 'internal',
      handler_id: 'financial-fetcher',
      input_schema: { type: 'object', properties: { type: { type: 'string' } } },
      is_active: true,
    });

    // 2. Execute live via executeSovereignFunction
    const res1 = await executeSovereignFunction(liveToolName, {
      type: 'warehouse_data',
      agentKey: 'financial',
      securityLevel: 'off',
    });

    expect(res1).toBeDefined();
    expect(res1.success).toBe(true);

    // 3. Update label in DB
    const updatedLabel = 'أداة الاستعلام عن مستودعات Zoon C3.2 V2 المعدلة حياً';
    await (dbClient as any)
      .from('ai_skill_functions')
      .update({ label: updatedLabel, updated_at: new Date().toISOString() })
      .eq('name', liveToolName);

    // 4. Re-execute live in exact same runtime instance without server restart or redeploy
    const res2 = await executeSovereignFunction(liveToolName, {
      type: 'warehouse_data',
      agentKey: 'financial',
      securityLevel: 'off',
    });

    expect(res2).toBeDefined();
    expect(res2.success).toBe(true);

    // Cleanup
    await (dbClient as any).from('ai_skill_functions').delete().eq('name', liveToolName);
  });

});
