/**
 * Adaptive Executor v1.0 — DAG-Based Execution Engine
 * ══════════════════════════════════════════════════════
 * يستبدل executeWithSharding ببنية مستويات ذكية:
 *   - المستوى 0: الوكلاء المستقلون → تنفيذ متوازٍ
 *   - المستوى 1: الوكلاء التابعون لنتائج المستوى 0 → تنفيذ متوازٍ بعد الانتهاء
 *   - ...وهكذا حتى آخر مستوى
 */

import { ZoonState } from '../../types/state';
import { analyzeAgentDependencies } from './dag-analyzer';
import { LRUCache } from './lru-cache';
import { logger } from '../../utils/logger';
import { SWARM_LIMITS } from '../../config/routing-config';

// ══════════════════════════════════════════════════════
// ★ Singleton Lazy Import — يكسر الدورة الثلاثية:
//   task-decomposer ← adaptive-executor ← universal-agent ← task-decomposer
// الحل: لا نستورد universal-agent وقت البناء (build time)،
// بل نُحمّله مرة واحدة عند أول استدعاء فعلي (Lazy Load).
// في Serverless: الـ module يُعاد تهيئته مع كل Cold Start، وهذا مقبول
// لأن import() يُعيد نفس الـ cached module من Node.js module registry.
// ══════════════════════════════════════════════════════
let _universalAgentFn: typeof import('../universal-agent').universalAgent | null = null;

async function getUniversalAgent(): Promise<typeof import('../universal-agent').universalAgent> {
  if (!_universalAgentFn) {
    const mod = await import('../universal-agent');
    _universalAgentFn = mod.universalAgent;
    logger.info('[Adaptive] ✅ universalAgent loaded (Singleton Lazy Import)');
  }
  return _universalAgentFn;
}

// ══════════════════════════════════════════════════════
// LRU Cache للوكلاء الفرعيين (1000 عنصر / 5 دقائق TTL)
// ══════════════════════════════════════════════════════
const subagentLRU = new LRUCache<string, Partial<ZoonState>>(1000, 5 * 60 * 1000);

function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  ms: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  return fn(controller.signal)
    .then((result) => { clearTimeout(timer); return result; })
    .catch((err) => {
      clearTimeout(timer);
      if (controller.signal.aborted) {
        throw new Error(`⏱ انتهت مهلة الوكيل (${ms / 1000}s)`);
      }
      throw err;
    });
}

async function executeCachedAgent(
  agentKey: string,
  shardState: ZoonState,
  timeoutMs: number
): Promise<Partial<ZoonState>> {
  // ★ P0-13 Fix: مفتاح آمن يشمل tenantId و userId والمستوى الأمني لمنع تداخل الكاش بين المستأجرين
  const tenantId = (shardState as any).tenantId || (shardState as any).context?.tenant_id || 'default_tenant';
  const userId = (shardState as any).userId || (shardState as any).context?.actor_id || 'default_user';
  const secLevel = (shardState as any).masterConfig?.securityLevel || 'standard';
  const cacheKey = [tenantId, userId, secLevel, agentKey, shardState.userInput.slice(0, 100)].join('::');

  const cached = subagentLRU.get(cacheKey);
  if (cached) {
    logger.info(`[Adaptive] ⚡ LRU Cache Hit for: ${agentKey}`);
    return JSON.parse(JSON.stringify(cached)); // deep copy
  }

  const result = await withTimeout(
    async (signal) => {
      const ua = await getUniversalAgent();
      return ua(agentKey as any, shardState, { signal });
    },
    timeoutMs
  );

  if (result && !result.errorState?.lastError) {
    subagentLRU.set(cacheKey, JSON.parse(JSON.stringify(result)));
  }

  return result;
}

/**
 * بناء حالة shard لوكيل معين مع حقن نتائج الوكلاء السابقين
 */
function buildShardState(
  agentKey: string,
  parentState: ZoonState,
  completedResults: Map<string, Partial<ZoonState>>,
  taskId: string
): ZoonState {
  let userInput = parentState.userInput;

  // حقن نتائج الوكلاء المنتهية كـ context
  if (completedResults.size > 0) {
    const contextParts: string[] = [];
    for (const [prevKey, prevResult] of completedResults) {

      // ★ دعم جميع الهياكل الممكنة للنتيجة:
      //   هيكل 1: prevResult.agentOutputs[prevKey].result.text
      //   هيكل 2: prevResult.agentOutputs[prevKey].result.searchResults (Tavily)
      //   هيكل 3: prevResult.agentOutputs[prevKey].result.summary
      //   هيكل 4: prevResult directly has text/summary (flat structure)
      //   هيكل 5: prevResult.agentOutputs[prevKey].toolResults[0].output
      const agentOut = (prevResult.agentOutputs as any)?.[prevKey] || (prevResult as any);
      const result = agentOut?.result || agentOut;

      let usefulText: string = '';

      // الأولوية 1: نص LLM المولّد من الوكيل
      usefulText = result?.text || result?.summary || agentOut?.text || agentOut?.summary || '';

      // الأولوية 2: نتائج بحث Tavily (searchResults ك**string** أو مصفوفة)
      // ★ [Fix] رفع الحد من 50 إلى 500 لـ researcher: Groq ينتج 126 حرفاً فقط لكن Tavily أنتجت 10,000+ حرف
      //   إذا كان النص أقل من 500 حرف لوكيل researcher → استخدم نتائج البحث الخام بدلاً من النص المُلخَّص الناقص
      const isResearchAgent = prevKey === 'researcher';
      const textThreshold = isResearchAgent ? 500 : 50;
      if (!usefulText || usefulText.length < textThreshold) {
        const sr = result?.searchResults || agentOut?.searchResults || result?.content;
        if (sr) {
          usefulText = typeof sr === 'string' ? sr : JSON.stringify(sr);
        }
      }

      // الأولوية 3: toolResults[0].output (مباشرة من Vercel AI SDK steps)
      if (!usefulText || usefulText.length < textThreshold) {
        const tr0 = agentOut?.toolResults?.[0] || (prevResult as any)?.toolResults?.[0];
        if (tr0) {
          const trOut = tr0.output || tr0.result || tr0;
          const trText = trOut?.text || trOut?.summary || trOut?.content || trOut?.message;
          if (typeof trText === 'string' && trText.length > 50) {
            usefulText = trText;
          } else if (trOut?.results && Array.isArray(trOut.results)) {
            // نتائج SearXNG/Tavily الخام
            usefulText = trOut.results
              .slice(0, 6)
              .map((r: any, i: number) =>
                `${i + 1}. **${r.title || ''}**\n${r.url || ''}\n${r.snippet || r.content || r.description || ''}`
              )
              .join('\n\n');
          }
        }
      }

      // تسجيل تشخيصي لمساعدة التتبع
      if (usefulText && usefulText.length >= 50 && !usefulText.includes('تمت المعالجة')) {
        // ★ [Step 3: Deduplication] تنظيف النص ومنع تكرار الأسطر الجداول المزدوجة (Deduplicate lines)
        const lines = usefulText.split('\n');
        const uniqueLines = Array.from(new Set(lines));
        const cleanUsefulText = uniqueLines.join('\n');

        logger.info(`[Adaptive] ✅ buildShardState: agent "${prevKey}" → ${cleanUsefulText.length} chars (deduplicated) لـ "${agentKey}"`);
        contextParts.push(`### 📥 مخرجات وكيل "${prevKey}":\n${cleanUsefulText.slice(0, 6000)}`);
      } else {
        logger.warn(`[Adaptive] ⚠️ buildShardState: agent "${prevKey}" → لا يوجد نص مفيد (طول: ${usefulText.length})`);
      }
    }

    if (contextParts.length > 0) {
      userInput = `${userInput}\n\n========================================\n📋 [نتائج الوكلاء السابقين المتاحة لك للتجميع]:\n${contextParts.join('\n\n')}\n========================================\n\n⚠️ **تعليمات إضافية:** استخدم البيانات والنتائج الواردة أعلاه مباشرة لصياغة التقرير النهائي باللغة العربية.`;
    }
  }

  return {
    ...parentState,
    userInput,
    intent: agentKey as any,
    activeAgent: agentKey as any,
    agentOutputs: parentState.agentOutputs || {},
    trace: [],
    sessionId: `${parentState.sessionId}_dag_${taskId}`,
    iterationCount: 0,
    maxIterations: 3,
  } as ZoonState;
}

// ══════════════════════════════════════════════════════
// الدالة الرئيسية: adaptiveExecute
// ══════════════════════════════════════════════════════

export interface AdaptiveExecuteResult {
  results: Map<string, Partial<ZoonState>>;
  executionLog: Array<{ level: number; agents: string[]; mode: 'parallel' | 'sequential'; durationMs: number }>;
  totalDurationMs: number;
  criticalSteps: number;
  totalSteps: number;
}

function createAgentFallbackState(agentKey: string, errorReason: string): Partial<ZoonState> {
  const fallbackText = `⚠️ تعذر إكمال تحليل الوكيل "${agentKey}" بسبب انقطاع الاتصال أو تجاوز مهلة الذكاء الاصطناعي (${errorReason}).`;
  return {
    agentOutputs: {
      [agentKey]: {
        agentId: agentKey as any,
        result: {
          status: 'failed',
          summary: fallbackText,
          text: fallbackText,
        } as any,
        confidence: 0,
        tokensUsed: 0,
        duration: 0,
        timestamp: new Date().toISOString()
      }
    }
  };
}

export async function adaptiveExecute(
  agentKeys: string[],
  parentState: ZoonState
): Promise<AdaptiveExecuteResult> {
  const globalStart = Date.now();
  const results = new Map<string, Partial<ZoonState>>();
  const executionLog: AdaptiveExecuteResult['executionLog'] = [];
  let totalSteps = 0;

  // 1. تحليل التبعيات وبناء المستويات
  logger.info(`[Adaptive] 🧠 Analyzing DAG dependencies for: [${agentKeys.join(', ')}]`);
  const levels = await analyzeAgentDependencies(agentKeys);

  logger.info(`[Adaptive] 📊 Generated ${levels.length} execution levels`);

  // 2. تنفيذ المستويات مرحلياً
  for (const level of levels) {
    const levelStart = Date.now();
    const mode = level.canParallel ? 'parallel' : 'sequential';

    logger.info(`[Adaptive] 🚀 Level ${level.level} [${mode}]: [${level.agents.join(', ')}]`);

    if (level.canParallel) {
      // ═══ تنفيذ متوازٍ لكل وكلاء المستوى ═══
      const execResults = await Promise.allSettled(
        level.agents.map((agentKey) => {
          const taskId = `L${level.level}_${agentKey}`;
          const shardState = buildShardState(agentKey, parentState, results, taskId);
          const timeoutMs = agentKey === 'smith' ? SWARM_LIMITS.SMITH_TIMEOUT_MS : SWARM_LIMITS.SUBAGENT_TIMEOUT_MS;
          return executeCachedAgent(agentKey, shardState, timeoutMs);
        })
      );

      execResults.forEach((res, i) => {
        const agentKey = level.agents[i];
        if (res.status === 'fulfilled') {
          results.set(agentKey, res.value);
          totalSteps += 1;
          // دمج agentOutputs في state الأب لاستخدامها في المستويات التالية
          if (res.value.agentOutputs) {
            parentState.agentOutputs = {
              ...parentState.agentOutputs,
              ...res.value.agentOutputs,
            };
          }
          logger.info(`[Adaptive] ✅ ${agentKey} completed (level ${level.level})`);
        } else {
          const reason = (res.reason as Error)?.message || 'انقطاع الاتصال';
          logger.warn(`[Adaptive] ❌ ${agentKey} failed: ${reason}`);
          const fallback = createAgentFallbackState(agentKey, reason);
          results.set(agentKey, fallback);
          if (fallback.agentOutputs) {
            parentState.agentOutputs = {
              ...parentState.agentOutputs,
              ...fallback.agentOutputs,
            };
          }
        }
      });
    } else {
      // ═══ تنفيذ تسلسلي ═══
      for (const agentKey of level.agents) {
        const taskId = `L${level.level}_${agentKey}`;
        const shardState = buildShardState(agentKey, parentState, results, taskId);
        const timeoutMs = agentKey === 'smith' ? SWARM_LIMITS.SMITH_TIMEOUT_MS : SWARM_LIMITS.SUBAGENT_TIMEOUT_MS;

        try {
          const result = await executeCachedAgent(agentKey, shardState, timeoutMs);
          results.set(agentKey, result);
          totalSteps += 1;
          if (result.agentOutputs) {
            parentState.agentOutputs = {
              ...parentState.agentOutputs,
              ...result.agentOutputs,
            };
          }
          logger.info(`[Adaptive] ✅ ${agentKey} completed (level ${level.level}, sequential)`);
        } catch (err) {
          const reason = (err as Error)?.message || 'انقطاع الاتصال';
          logger.warn(`[Adaptive] ⚠️ ${agentKey} failed (sequential), inserting fallback: ${reason}`);
          const fallback = createAgentFallbackState(agentKey, reason);
          results.set(agentKey, fallback);
          if (fallback.agentOutputs) {
            parentState.agentOutputs = {
              ...parentState.agentOutputs,
              ...fallback.agentOutputs,
            };
          }
        }
      }
    }

    const levelDuration = Date.now() - levelStart;
    executionLog.push({ level: level.level, agents: level.agents, mode, durationMs: levelDuration });
    logger.info(`[Adaptive] ⏱ Level ${level.level} done in ${levelDuration}ms`);
  }

  return {
    results,
    executionLog,
    totalDurationMs: Date.now() - globalStart,
    criticalSteps: levels.length,
    totalSteps: totalSteps || agentKeys.length,
  };
}
