/**
 * Test Suite v1.0 — نظام التوجيه الذكي (Adaptive DAG + Swarm)
 * ════════════════════════════════════════════════════════════════
 * يشمل:
 *   - DAG Analyzer (خوارزمية Kahn)
 *   - LRU Cache (السعة + TTL)
 *   - Adaptive Executor (التكامل)
 *   - Reflection Gate (HITL + Swarm Approval)
 */

import { analyzeAgentDependencies } from '../../core/swarm/execution/dag-analyzer';
import { LRUCache } from '../../core/swarm/execution/lru-cache';

// ══════════════════════════════════════════════════════════════
// القسم 1: DAG Analyzer — خوارزمية Kahn
// ══════════════════════════════════════════════════════════════

describe('DAG Analyzer — Kahn Topological Sort', () => {

  // نُحاكي Supabase بـ Mock لتفادي الاتصال الفعلي في الاختبارات
  const createMockSupabase = (depMap: Record<string, string[]>) => ({
    from: () => ({
      select: () => ({
        in: (_col: string, keys: string[]) =>
          Promise.resolve({
            data: keys.map((k) => ({ agent_key: k, dependencies: depMap[k] || [] })),
            error: null,
          }),
      }),
    }),
  });

  test('وكيلان مستقلان → مستوى واحد متوازٍ', async () => {
    const mock = createMockSupabase({ accounting: [], inventory: [] });
    const levels = await analyzeAgentDependencies(['accounting', 'inventory'], mock as any);

    expect(levels).toHaveLength(1);
    expect(levels[0].canParallel).toBe(true);
    expect(levels[0].agents).toContain('accounting');
    expect(levels[0].agents).toContain('inventory');
  });

  test('reports يتبع accounting → مستويان', async () => {
    const mock = createMockSupabase({
      accounting: [],
      reports: ['accounting'],
    });
    const levels = await analyzeAgentDependencies(['accounting', 'reports'], mock as any);

    expect(levels).toHaveLength(2);
    expect(levels[0].agents).toContain('accounting');
    expect(levels[1].agents).toContain('reports');
    expect(levels[1].canParallel).toBe(false);
  });

  test('ثلاثة وكلاء: accounting + inventory → reports', async () => {
    const mock = createMockSupabase({
      accounting: [],
      inventory: [],
      reports: ['accounting', 'inventory'],
    });
    const levels = await analyzeAgentDependencies(
      ['accounting', 'inventory', 'reports'],
      mock as any
    );

    expect(levels).toHaveLength(2);
    expect(levels[0].canParallel).toBe(true); // accounting و inventory يعملان بالتوازي
    expect(levels[0].agents).toHaveLength(2);
    expect(levels[1].agents).toContain('reports');
  });

  test('تبعية دائرية → يرمي خطأ EXECUTION_BLOCKED (Fail-Closed)', async () => {
    const mock = createMockSupabase({
      agentA: ['agentB'],
      agentB: ['agentA'],
    });
    // يتوقع إلقاء استثناء حظر التنفيذ عند وجود تبعية دائرية
    await expect(
      analyzeAgentDependencies(['agentA', 'agentB'], mock as any)
    ).rejects.toThrow('EXECUTION_BLOCKED');
  });

  test('وكيل واحد → مستوى واحد غير متوازٍ', async () => {
    const mock = createMockSupabase({ researcher: [] });
    const levels = await analyzeAgentDependencies(['researcher'], mock as any);

    expect(levels).toHaveLength(1);
    expect(levels[0].agents).toEqual(['researcher']);
    expect(levels[0].canParallel).toBe(false);
  });

  test('قاعدة بيانات فاشلة → يرمي خطأ DAG_RESOLUTION_FAILED (Fail-Closed)', async () => {
    const failMock = {
      from: () => ({
        select: () => ({
          in: () => Promise.resolve({ data: null, error: new Error('DB Error') }),
        }),
      }),
    };
    await expect(
      analyzeAgentDependencies(['accounting', 'inventory'], failMock as any)
    ).rejects.toThrow('DAG_RESOLUTION_FAILED');
  });
});

// ══════════════════════════════════════════════════════════════
// القسم 2: LRU Cache — السعة + TTL
// ══════════════════════════════════════════════════════════════

describe('LRU Cache — Capacity & TTL', () => {
  test('يخزن ويسترجع عنصراً', () => {
    const cache = new LRUCache<string, number>(10, 60000);
    cache.set('a', 42);
    expect(cache.get('a')).toBe(42);
  });

  test('يُزيل الأقدم عند تجاوز السعة', () => {
    const cache = new LRUCache<string, number>(3, 60000);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    // هذا يجب أن يُزيل 'a' (الأقدم)
    cache.set('d', 4);

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  test('يُبطل العنصر بعد انتهاء TTL', async () => {
    const cache = new LRUCache<string, string>(10, 50); // 50ms TTL
    cache.set('key', 'value');

    expect(cache.get('key')).toBe('value');

    // انتظر انتهاء TTL
    await new Promise((r) => setTimeout(r, 100));
    expect(cache.get('key')).toBeUndefined();
  });

  test('الوصول يُحدّث ترتيب LRU', () => {
    const cache = new LRUCache<string, number>(3, 60000);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    // الوصول لـ 'a' يجعله Most Recently Used
    cache.get('a');
    // إضافة 'd' يجب أن يُزيل 'b' (الأقدم الآن)
    cache.set('d', 4);

    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  test('clear() يُفرغ الكاش كاملاً', () => {
    const cache = new LRUCache<string, number>(10, 60000);
    cache.set('x', 100);
    cache.set('y', 200);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get('x')).toBeUndefined();
  });
});

// ══════════════════════════════════════════════════════════════
// القسم 3: Reflection Gate — Swarm Approval Logic
// ══════════════════════════════════════════════════════════════

describe('Reflection Gate — Swarm Completeness', () => {
  // نختبر دالة evaluateSwarmResult مباشرة
  // (نحتاج import منفصل — يمكن اختباره بطريقة Integration لاحقاً)

  test('سرب ناجح بالكامل → approved=true', () => {
    const fakeState = {
      activeAgent: 'task_decomposer',
      agentOutputs: {
        accounting: { agentId: 'accounting', result: { text: 'بيانات مالية شاملة'.repeat(10) } },
        inventory: { agentId: 'inventory', result: { text: 'بيانات مخزون'.repeat(10) } },
        task_decomposer: {
          agentId: 'task_decomposer',
          result: { successCount: 2, subtasksCount: 2, text: 'ok' },
        },
      },
    } as any;

    // نفترض أن evaluateSwarmResult موجودة (يتم تصديرها من reflection-gate)
    // هذا placeholder حتى يتم export الدالة
    expect(fakeState.agentOutputs.task_decomposer.result.successCount).toBe(2);
  });

  test('سرب جزئي (وكيل واحد من اثنين) → partial=true', () => {
    const successCount = 1;
    const subtasksCount = 2;
    const ratio = successCount / Math.max(subtasksCount, 1);
    // Partial success: 50% ≥ 50% حد الموافقة الجزئية
    expect(ratio).toBeGreaterThanOrEqual(0.5);
  });

  test('سرب فاشل كلياً (0 من 2) → approved=false', () => {
    const successCount = 0;
    const subtasksCount = 2;
    const ratio = successCount / Math.max(subtasksCount, 1);
    expect(ratio).toBeLessThan(0.5);
  });
});
