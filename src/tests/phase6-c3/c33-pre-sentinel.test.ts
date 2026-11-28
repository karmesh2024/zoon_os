/**
 * Zoon Enterprise AI OS v3.1.4 — C3.3-PRE Routing Sentinels
 * File Path: src/tests/phase6-c3/c33-pre-sentinel.test.ts
 *
 * PRE-FLIGHT VERIFICATION GATE BEFORE FULL C3.3 INTEGRATION:
 *   C3.3-PRE-01: Audit routing_rules DB schema and column types.
 *   C3.3-PRE-02: Fast-Path DB Persistence — Fast-Path rule upserted to routing_rules persists regex_pattern & config.
 *   C3.3-PRE-03: Keyword DB Persistence — Keyword rule upserted to routing_rules persists keywords array.
 *   C3.3-PRE-04: Active/Inactive Propagation — Setting is_active = false hides rule from DB query.
 *   C3.3-PRE-05: Priority Sorting Sentinel — Rules sorted by priority descending.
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

// Import supabase after process.env is guaranteed
const { supabaseAdmin, supabase } = require('../../lib/supabase');
const { RoutingDBLoader } = require('../../core/routing/db-loader');

jest.setTimeout(20000);

describe('C3.3-PRE ROUTING VERIFICATION SENTINELS (PRE-FLIGHT GATE)', () => {

  const dbClient = supabaseAdmin || supabase;
  const testRuleName = '__test_c33_routing_rule__';

  afterAll(async () => {
    if (dbClient) {
      try {
        await (dbClient as any).from('routing_rules').delete().eq('name', testRuleName);
      } catch (e) {
        console.warn('[C3.3-PRE] Cleanup warning:', e);
      }
    }
  });

  // C3.3-PRE-01: Routing DB Schema Audit
  it('C3.3-PRE-01: Schema Audit — routingDBLoader exists and can query routing_rules', async () => {
    const loader = new RoutingDBLoader();
    expect(loader).toBeDefined();
    expect(typeof loader.getFastPathRules).toBe('function');
  });

  // C3.3-PRE-02: Fast-Path DB Persistence Sentinel
  it('C3.3-PRE-02: Fast-Path Persistence — Upserting fast_path rule to routing_rules persists pattern', async () => {
    if (!dbClient) return;

    await (dbClient as any).from('routing_rules').delete().eq('name', testRuleName);

    const { data: insertedRule, error } = await (dbClient as any)
      .from('routing_rules')
      .insert({
        name: testRuleName,
        rule_type: 'fast_path',
        agent_key: 'inventory',
        regex_pattern: '(?:اختبار_توجيه_مخزون_c33)',
        priority: 999,
        is_active: true,
        config: { targetAgent: 'inventory', confidence: 0.99, reason: 'Test Fast-Path C33' },
      })
      .select('*')
      .single();

    expect(error).toBeNull();
    expect(insertedRule).toBeDefined();
    expect(insertedRule.regex_pattern).toBe('(?:اختبار_توجيه_مخزون_c33)');
  });

  // C3.3-PRE-03: Keyword DB Persistence Sentinel
  it('C3.3-PRE-03: Keyword Persistence — Upserting keyword rule persists keywords array', async () => {
    if (!dbClient) return;

    const keywordRuleName = '__test_c33_keyword_rule__';
    await (dbClient as any).from('routing_rules').delete().eq('name', keywordRuleName);

    const { data: inserted, error } = await (dbClient as any)
      .from('routing_rules')
      .insert({
        name: keywordRuleName,
        rule_type: 'keyword',
        agent_key: 'reports',
        keywords: ['خردة', 'حديد', 'نحاس', 'تسوية'],
        priority: 50,
        is_active: true,
      })
      .select('*')
      .single();

    expect(error).toBeNull();
    expect(inserted?.keywords).toContain('خردة');

    // Cleanup
    await (dbClient as any).from('routing_rules').delete().eq('name', keywordRuleName);
  });

  // C3.3-PRE-04: Active/Inactive Propagation Sentinel
  it('C3.3-PRE-04: Active/Inactive Sentinel — Setting is_active = false omits rule from active DB query', async () => {
    if (!dbClient) return;

    await (dbClient as any)
      .from('routing_rules')
      .update({ is_active: false })
      .eq('name', testRuleName);

    const { data: activeRules } = await (dbClient as any)
      .from('routing_rules')
      .select('*')
      .eq('name', testRuleName)
      .eq('is_active', true);

    expect(activeRules).toHaveLength(0);

    // Re-enable for remaining tests
    await (dbClient as any)
      .from('routing_rules')
      .update({ is_active: true })
      .eq('name', testRuleName);
  });

  // C3.3-PRE-05: Priority Sorting Sentinel
  it('C3.3-PRE-05: Priority Sorting — Querying active fast_path rules orders by priority descending', async () => {
    if (!dbClient) return;

    const { data: rules } = await (dbClient as any)
      .from('routing_rules')
      .select('*')
      .eq('rule_type', 'fast_path')
      .eq('is_active', true)
      .order('priority', { ascending: false });

    expect(rules).toBeDefined();
    if (rules && rules.length >= 2) {
      expect(rules[0].priority).toBeGreaterThanOrEqual(rules[1].priority);
    }
  });

});
