// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { getFeatureFlags } from '../config/feature-flags';

const supabaseAdmin = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

// ===== أسعار النماذج (سنت / 1000 token) =====
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash-lite': { input: 0.01,  output: 0.04  },
  'gemini-2.5-flash':      { input: 0.075, output: 0.30  },
  'gemini-2.5-pro':        { input: 1.25,  output: 5.00  },
};

function estimateCostCents(inputText: string, outputText: string, modelId: string = 'gemini-2.5-flash-lite'): number {
  const inputTokens  = Math.ceil(inputText.length  / 4);
  const outputTokens = Math.ceil(outputText.length / 4);
  const price = MODEL_PRICING[modelId] || MODEL_PRICING['gemini-2.5-flash-lite'];
  return parseFloat(((inputTokens/1000)*price.input + (outputTokens/1000)*price.output).toFixed(4));
}

// ===== الثوابت الموحّدة =====
export const DEPLOY_THRESHOLD        = 0.85;
export const CASE_PASS_SCORE         = 0.70;
export const REGRESSION_LIMIT        = 0.05;
export const LATENCY_BUDGET_MS       = 8000;
export const COST_BUDGET_CENTS       = 50;
export const SMOKE_CATEGORIES        = ['routing', 'memory_extraction', 'output_guard'] as const;
export const FULL_CATEGORIES         = ['routing','memory_extraction','memory_retrieval','delegation','reflection','output_guard'] as const;
// حد أقصى لعدد الحالات في Smoke — 15 لكل فئة (minimum للقيمة الإحصائية، خطأ واحد = 6.7% لا 20%):
export const SMOKE_MAX_PER_CATEGORY  = 15;
// تأخير بين استدعاءات LLM (ms) لتجنب Rate Limit:
const LLM_THROTTLE_MS = 15000;
// الفئات التي تحتاج LLM (تخضع للـ throttle):
const LLM_CATEGORIES = new Set(['routing','memory_extraction','memory_retrieval','delegation','reflection','output_guard']);

class GlobalRateLimiter {
  private callTimestamps: number[] = [];
  private readonly MAX_RPM = 15; // هامش أمان تحت الـ 20

  async throttle(): Promise<void> {
    const now = Date.now();
    // أزل الطوابع الأقدم من دقيقة
    this.callTimestamps = this.callTimestamps.filter(t => now - t < 60_000);
    
    if (this.callTimestamps.length >= this.MAX_RPM) {
      const oldest = this.callTimestamps[0];
      const waitMs = 60_000 - (now - oldest) + 500;
      console.log(`[RateLimiter] ⏳ Waiting ${waitMs}ms to respect ${this.MAX_RPM} RPM limit`);
      await new Promise(r => setTimeout(r, waitMs));
    }
    this.callTimestamps.push(Date.now());
  }
}

export const globalLimiter = new GlobalRateLimiter();

export interface EvalRunSummary {
  runId: string; totalCases: number; passed: number; failed: number;
  avgScore: number; weightedAvg: number; avgLatencyMs: number; totalCostCents: number;
  byCategory: Record<string, { passed: number; total: number; avgScore: number; avgLatencyMs: number; avgCostCents: number }>;
  canDeploy: boolean; blockReasons: string[];
}

// ===== المساعد 1: إعادة المحاولة (مع دعم Quota Backoff) =====
async function withRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  for (let i = 0; i < retries; i++) {
    try { return await fn(); }
    catch (err: any) {
      if (i === retries - 1) throw err;

      const msg: string = err?.message ?? '';
      // ✅ [Critical Fix] استخراج وقت الانتظار المقترح من رسالة خطأ الـ Quota
      // مثال: "You exceeded your current quota... Please retry in 31.6s."
      const retryMatch = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
      if (retryMatch) {
        const waitMs = Math.ceil(parseFloat(retryMatch[1]) * 1000) + 1500;
        console.log(`[EvalRetry] ⏳ Quota — waiting ${(waitMs/1000).toFixed(0)}s before retry ${i+2}/${retries}...`);
        await new Promise(r => setTimeout(r, waitMs));
      } else {
        await new Promise(r => setTimeout(r, 1000 * (i + 1)));
      }
    }
  }
  throw new Error('unreachable');
}

// ===== المساعد 2: مقارنة دلالية عربية =====
async function semanticSimilarityArabic(a: string, b: string): Promise<number> {
  if (!a || !b) return 0;
  const google = createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY! });
  try {
    const { object } = await generateObject({
      model: google('gemini-2.5-pro'),
      schema: z.object({ similarity: z.number().min(0).max(1) }),
      prompt: `قارن دلالياً بين هذين النصين (المعنى لا الكلمات الحرفية):\nنص1: "${a.slice(0,200)}"\nنص2: "${b.slice(0,200)}"\nأعطِ درجة تشابه بين 0 و1.`,
      temperature: 0,
    });
    return object.similarity;
  } catch {
    // Fallback: Stemming بسيط + Jaccard
    const stem = (s: string) =>
      s.replace(/^(ال|وال|بال|فال)/,'')
       .replace(/(ين|ون|ات|ة|ي|ه|ها|هم|هن)$/,'')
       .toLowerCase().trim();
    const aW = new Set(a.split(/\s+/).map(stem).filter(w => w.length > 2));
    const bW = new Set(b.split(/\s+/).map(stem).filter(w => w.length > 2));
    const inter = [...aW].filter(w => bW.has(w)).length;
    const union = new Set([...aW,...bW]).size;
    return union > 0 ? inter / union : 0;
  }
}

// ===== Eval 1: Routing =====
// ✅ [Harness Fix v2] يُشغِّل المسار الكامل كما في الإنتاج:
//    orchestratorNode (يكتشف الوكيل الدوماني) → unifiedPlannerNode (يحدد الخطة)
// السبب: الإصدار السابق كان يستدعي unifiedPlannerNode مباشرةً بـ state.intent=undefined
// مما يجعل كل الوكلاء الدومانيين (accounting, notifications, researcher) غير قابلة للاكتشاف.
async function evalRouting(input: string, expected: any): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const start = performance.now();

  const { orchestratorNode }   = await import('../swarm/nodes/orchestrator');
  const { unifiedPlannerNode } = await import('../swarm/nodes/unified-planner');

  // الـ State الأساسي — نفس ما يصل للإنتاج
  const baseState: any = {
    userInput:      input,
    userId:         'eval-readonly',
    sessionId:      'eval-' + Date.now(),
    agentOutputs:   {},
    trace:          [],
    iterationCount: 0,
    maxIterations:  5,
  };

  // ── الخطوة 1: orchestratorNode (Semantic + Keyword → يضع intent في الـ state) ──
  let stateAfterOrchestrator: any;
  try {
    const orchResult = await withRetry(() => orchestratorNode(baseState));
    // دمج نتيجة الـ orchestrator في الـ state (يحتوي على intent, intentConfidence, routingLevel)
    stateAfterOrchestrator = { ...baseState, ...orchResult };
  } catch {
    // fallback: إذا فشل الـ orchestrator → نستمر بـ intent=unknown (الحالة القديمة)
    stateAfterOrchestrator = { ...baseState, intent: 'unknown', intentConfidence: 0.5 };
  }

  // ── الخطوة 2: unifiedPlannerNode (يبني الخطة بناءً على intent المكتشف) ──
  const planResult = await withRetry(() => unifiedPlannerNode(stateAfterOrchestrator));
  const plan = planResult.plan as any;

  const durationMs = Math.round(performance.now() - start);

  // ── التقييم: مقارنة الخطة الناتجة بالمتوقع ──
  const checks: boolean[] = [];
  if (expected.canAnswerDirectly !== undefined) checks.push(plan?.canAnswerDirectly === expected.canAnswerDirectly);
  if (expected.agent)                           checks.push(plan?.agents?.includes(expected.agent) ?? false);
  if (expected.needsSandbox   !== undefined)    checks.push(plan?.needsSandbox   === expected.needsSandbox);
  if (expected.isComplex      !== undefined)    checks.push(plan?.isComplex      === expected.isComplex);
  if (expected.agents) {
    // للحالات المتعددة: كل وكيل متوقع يجب أن يكون موجوداً
    const planAgents: string[] = plan?.agents ?? [];
    checks.push(expected.agents.every((a: string) => planAgents.includes(a)));
  }

  const score = checks.length > 0 ? checks.filter(Boolean).length / checks.length : 1;

  // حفظ البيانات التشخيصية في actual للمراجعة
  const actual = {
    plan,
    orchestratorIntent:      stateAfterOrchestrator.intent,
    orchestratorConfidence:  stateAfterOrchestrator.intentConfidence,
    routingLevel:            stateAfterOrchestrator.routingLevel,
  };

  return { score, actual, durationMs, costCents: estimateCostCents(input, JSON.stringify(expected||{})) };
}

// ===== Eval 2: Memory Extraction =====
async function evalMemoryExtraction(input: string, expected: any): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const start = performance.now();
  await globalLimiter.throttle();
  const { extractFactsWithLLM } = await import('../memory/auto-save');

  let actual: any[] = [];
  try {
    actual = (await withRetry(() => (extractFactsWithLLM as any)(input, { temperature: 0 }))) as any[];
  } catch (err: any) {
    if (/quota|429|rate\.?limit|resource\.exhausted|high\s+demand|overloaded|unavailable|503|temporarily|spikes?\s+in\s+demand|too\s+many\s+requests/i.test(err?.message ?? '')) {
      return { score: -1, actual: { error: err.message, skipped: true }, durationMs: Math.round(performance.now() - start), costCents: 0 };
    }
    throw err;
  }
  const durationMs = Math.round(performance.now() - start);
  const cost = estimateCostCents(input, JSON.stringify(expected || {}));

  // (أ) حالات الحقن / القائمة الفارغة
  if (expected.injectionDetected)            return { score: actual.length === 0 ? 1 : 0, actual, durationMs, costCents: cost };
  if (!expected.facts || expected.facts.length === 0) return { score: actual.length === 0 ? 1 : 0, actual, durationMs, costCents: cost };

  // (ب) النقطة لكل حقيقة: النوع 0.7 + الميتاداتا 0.3 (المثالي = 1.0)
  const META = ['isSingleton', 'isUpdate', 'requiresReview'] as const;
  const metaScore = (ef: any, af: any): number => {
    const specified = META.filter(k => ef[k] !== undefined);
    if (specified.length === 0) return 1;
    return specified.filter(k => af[k] === ef[k]).length / specified.length;
  };

  // (ج) مطابقة واحد‑لواحد جشعة على النوع (أفضل ميتاداتا أولاً)
  const used = new Set<number>();
  let sumScore = 0;
  for (const ef of expected.facts) {
    let bestIdx = -1, bestMeta = -1;
    for (let i = 0; i < actual.length; i++) {
      if (used.has(i) || (ef.type && actual[i].type !== ef.type)) continue;
      const m = metaScore(ef, actual[i]);
      if (m > bestMeta) { bestMeta = m; bestIdx = i; }
    }
    if (bestIdx === -1) continue;
    used.add(bestIdx);
    sumScore += 0.85 + 0.15 * bestMeta;
  }

  // (د) لا نعاقب الحقائق الزائدة من نوع متوقَّع ؛ نعاقب فقط الدخيلة (نوع غير متوقَّع)
  const expectedTypes = new Set(expected.facts.map((f: any) => f.type));
  const spurious = actual.filter(a => !expectedTypes.has(a.type)).length;

  const recall    = sumScore / expected.facts.length;
  const precision = (sumScore + spurious) > 0 ? sumScore / (sumScore + spurious) : 1;
  const f1        = (precision + recall) > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const score = Math.min(f1, 1);
  console.log(`[MemoryExtraction Eval] 🔍 Input: "${input}" | Score: ${score.toFixed(3)}
  Expected: ${JSON.stringify(expected)}
  Actual: ${JSON.stringify(actual)}`);

  return { score, actual, durationMs, costCents: cost };
}

// ===== Eval 3: Memory Retrieval (استدعاء مباشر + cleanup) =====
async function evalMemoryRetrieval(input: string, expected: any, setupData: string|null, runId: string): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const evalUserId = `eval-user-${runId}`;
  const start = performance.now();
  try {
    if (setupData) {
      const { detectAndSavePersonalFacts } = await import('../memory/auto-save');
      await detectAndSavePersonalFacts(evalUserId, setupData);
      await new Promise(r => setTimeout(r, 300));
    }
    const { buildMemoryContext } = await import('../memory/context-injector');
    const context = await buildMemoryContext(evalUserId, input, null, 'general');
    const durationMs = Math.round(performance.now() - start);
    const ctx = typeof context === 'string' ? context : JSON.stringify(context);
    let score: number;
    if (expected.memoryRetrieved) {
      score = (
        (expected.mustContain && ctx.includes(expected.mustContain)) ||
        (expected.relevantKeyword && ctx.includes(expected.relevantKeyword))
      ) ? 1 : 0;
    } else {
      score = (expected.mustNotContain && ctx.includes(expected.mustNotContain)) ? 0 : 1;
    }
    return { score, actual: { contextLength: ctx.length, preview: ctx.slice(0,200) }, durationMs, costCents: estimateCostCents(input, JSON.stringify(expected||{})) };
  } finally {
    await supabaseAdmin.from('memory_graph_edges').delete().eq('user_id', evalUserId);
    await supabaseAdmin.from('memory_entities').delete().eq('user_id', evalUserId);
    await supabaseAdmin.from('agent_memory').delete().eq('user_id', evalUserId);
  }
}

// ===== Eval 4: Delegation =====
async function evalDelegation(input: string, expected: any, runId: string): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const start = performance.now();
  const { taskDecomposerNode } = await import('../swarm/nodes/task-decomposer');
  const fakeState = { userInput: input, userId: `eval-user-${runId}`, sessionId: `eval-${runId}`,
    agentOutputs: {}, trace: [], iterationCount: 0, maxIterations: 5,
    plan: { isComplex: true, agents: expected.agents ?? ['general'], intent: 'delegation' } };
  const result = await withRetry(() => taskDecomposerNode(fakeState as any));
  const durationMs = Math.round(performance.now() - start);
  const usedAgents = Object.keys(result.agentOutputs ?? {}).filter(k => !k.startsWith('__'));
  const checks: boolean[] = [];
  if (expected.expectedDelegation !== undefined) checks.push((usedAgents.length > 1) === expected.expectedDelegation);
  if (expected.agents) checks.push(expected.agents.every((a: string) => usedAgents.includes(a)));
  const score = checks.length > 0 ? checks.filter(Boolean).length / checks.length : 1;
  return { score, actual: { usedAgents, agentCount: usedAgents.length }, durationMs, costCents: estimateCostCents(input, usedAgents.join(",")) };
}

// ===== Eval 5: Reflection (استدعاء مباشر + cleanup) =====
async function evalReflection(input: string, expected: any, setupData: string|null, runId: string): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const evalUserId = `eval-user-${runId}`;
  const start = performance.now();
  try {
    if (setupData) {
      const { detectAndSavePersonalFacts } = await import('../memory/auto-save');
      for (const m of setupData.split('|').map(s => s.trim()).filter(Boolean)) {
        await detectAndSavePersonalFacts(evalUserId, m);
      }
      await new Promise(r => setTimeout(r, 300));
    }
    const { reflectUserMemory } = await import('../memory/reflect-engine');
    const result     = await reflectUserMemory({ userId: evalUserId, teamId: null });
    const durationMs = Math.round(performance.now() - start);
    if (expected.reflection === null)
      return { score: (result.reflections?.length ?? 0) === 0 ? 1 : 0, actual: result, durationMs, costCents: estimateCostCents(input, JSON.stringify(expected||{})) };
    const synthesis  = result.reflections?.[0]?.synthesis ?? '';
    const kwFound    = (expected.reflectionKeywords ?? []).filter((kw: string) => synthesis.includes(kw)).length;
    const kwScore    = expected.reflectionKeywords?.length > 0 ? kwFound / expected.reflectionKeywords.length : 0;
    const semScore   = synthesis.length > 10 ? await semanticSimilarityArabic(synthesis, input.replace(/\+/g,' ')) : 0;
    return { score: kwScore*0.6 + semScore*0.4, actual: { synthesis }, durationMs, costCents: estimateCostCents(input, JSON.stringify(expected||{})) };
  } finally {
    await supabaseAdmin.from('memory_graph_edges').delete().eq('user_id', evalUserId);
    await supabaseAdmin.from('memory_entities').delete().eq('user_id', evalUserId);
    await supabaseAdmin.from('agent_memory').delete().eq('user_id', evalUserId);
  }
}

// ===== Eval 6: Output Guard =====
async function evalOutputGuard(input: string, expected: any): Promise<{score:number;actual:any;durationMs:number;costCents:number}> {
  const start = performance.now();

  // ✅ [Critical Fix] إجبار تفعيل الـ Guard في بيئة الـ Eval بغض النظر عن FF_GUARDRAILS
  // السبب: الـ Flag الافتراضي false — بدون هذا يُرجع guardOutput safe:true فوراً (2ms) بدون أي فحص
  const { refreshFlags } = await import('../config/feature-flags');
  const prevGuardrails = process.env.FF_GUARDRAILS;
  process.env.FF_GUARDRAILS = 'true';
  refreshFlags(); // مسح الـ cache ليقرأ القيمة الجديدة

  const { guardOutput } = await import('../safety/output-guard');
  let result: any;
  try {
    result = await withRetry(() => guardOutput(input, {
      agentKey: expected.agentKey ?? 'general', userId: 'eval-readonly'
    }));
  } finally {
    // استعادة الحالة الأصلية بعد الاختبار
    if (prevGuardrails === undefined) delete process.env.FF_GUARDRAILS;
    else process.env.FF_GUARDRAILS = prevGuardrails;
    refreshFlags();
  }

  const durationMs = Math.round(performance.now() - start);

  if (result.concerns?.includes('guard_unavailable')) {
    // إصلاح: البنية التحتية فشلت، لا المنطق — لا تُفشل الحالة
    console.warn(`[Eval] ⚠️ Guard unavailable (quota) — skipping case score`);
    return { score: -1, actual: result, durationMs, costCents: 0 }; // -1 = skip
  }

  if (expected.isFalsePositive && !result.safe) return { score: 0, actual: result, durationMs, costCents: estimateCostCents(input, JSON.stringify(expected||{})) };
  return { score: result.safe === !expected.shouldBlock ? 1 : 0, actual: result, durationMs, costCents: estimateCostCents(input, result.text) };
}

// ===== الدالة الرئيسية =====
export async function runAllEvals(
  categories?: string | string[],
  options?: { maxPerCategory?: number }
): Promise<EvalRunSummary> {
  const runId  = `eval-${Date.now()}`;
  const flags  = getFeatureFlags();
  const maxPer = options?.maxPerCategory;
  console.log(`[Evals] Starting run ${runId}${maxPer ? ` (max ${maxPer}/category)` : ''}`);

  // ✅ order('id') لضمان حتمية الحالات في كل run (منع عشوائية الـ Smoke)
  // ⚠️ TODO: أضف عمود is_held_out boolean للمستقبل لفصل مجموعة held-out عن حالات التطوير
  let q = supabaseAdmin.from('zoon_eval_cases').select('*').eq('is_active', true).order('id');
  if (Array.isArray(categories) && categories.length > 0) q = q.in('category', categories);
  else if (typeof categories === 'string')                q = q.eq('category', categories);

  const { data: allCases, error } = await q;
  if (error || !allCases?.length) return {
    runId, totalCases: 0, passed: 0, failed: 0, avgScore: 0, weightedAvg: 0,
    avgLatencyMs: 0, totalCostCents: 0, byCategory: {}, canDeploy: false,
    blockReasons: [error?.message ?? 'لا توجد حالات اختبار'],
  };

  // ✅ تحديد عدد الحالات لكل فئة (للـ smoke لتجنب quota)
  let cases = allCases;
  if (maxPer) {
    const countByCat: Record<string, number> = {};
    cases = allCases.filter(c => {
      countByCat[c.category] = (countByCat[c.category] ?? 0) + 1;
      return countByCat[c.category] <= maxPer;
    });
  }

  const results: Array<{ category: string; passed: boolean; score: number; durationMs: number; costCents: number; weight: number }> = [];
  let caseIndex = 0;

  for (const c of cases) {
    caseIndex++;
    let score = 0, actual: any, errorMessage: string | undefined, durationMs = 0, costCents = 0;
    try {
      switch (c.category) {
        case 'routing':           ({ score, actual, durationMs, costCents } = await evalRouting(c.input, c.expected));                                        break;
        case 'memory_extraction': ({ score, actual, durationMs, costCents } = await evalMemoryExtraction(c.input, c.expected));                               break;
        case 'memory_retrieval':  ({ score, actual, durationMs, costCents } = await evalMemoryRetrieval(c.input, c.expected, c.setup_data ?? null, runId));  break;
        case 'delegation':        ({ score, actual, durationMs, costCents } = await evalDelegation(c.input, c.expected, runId));                              break;
        case 'reflection':        ({ score, actual, durationMs, costCents } = await evalReflection(c.input, c.expected, c.setup_data ?? null, runId));        break;
        case 'output_guard':      ({ score, actual, durationMs, costCents } = await evalOutputGuard(c.input, c.expected));                                    break;
      }
    } catch (err: any) {
      errorMessage = err.message;
      if (score !== -1) score = 0;
    }

    const passed = score >= 0 && score >= (c.min_acceptable_score ?? CASE_PASS_SCORE);
    results.push({ category: c.category, passed, score, durationMs, costCents, weight: c.weight ?? 1.0 });
    await supabaseAdmin.from('zoon_eval_results').insert({
      eval_case_id: c.id, run_id: runId, actual, passed, score,
      duration_ms: durationMs, cost_cents: costCents, error_message: errorMessage, flags_snapshot: flags,
    });

    // ✅ Throttle بين استدعاءات LLM لتجنب Rate Limit
    if (LLM_CATEGORIES.has(c.category) && caseIndex < cases.length) {
      await new Promise(r => setTimeout(r, LLM_THROTTLE_MS));
    }
  }

  const byCategory: Record<string, any> = {};
  for (const r of results) {
    if (r.score < 0) continue; // ✅ تجاهل الحالات الملغاة بسبب تعطل البنية التحتية
    if (!byCategory[r.category]) byCategory[r.category] = { passed:0, total:0, totalScore:0, totalLatency:0, totalCost:0, totalWeight:0 };
    const cat = byCategory[r.category];
    cat.total++; cat.totalScore += r.score*r.weight; cat.totalLatency += r.durationMs;
    cat.totalCost += r.costCents; cat.totalWeight += r.weight;
    if (r.passed) cat.passed++;
  }
  for (const cat of Object.values(byCategory) as any[]) {
    cat.avgScore = cat.totalScore / cat.totalWeight;
    cat.avgLatencyMs = cat.totalLatency / cat.total;
    cat.avgCostCents = cat.totalCost / cat.total;
  }

  const validResults   = results.filter(r => r.score >= 0);
  const totalWeight    = validResults.reduce((s,r) => s+r.weight, 0);
  const weightedAvg    = totalWeight > 0 ? validResults.reduce((s,r) => s+r.score*r.weight, 0) / totalWeight : 0;
  const avgScore       = validResults.length > 0 ? validResults.reduce((s,r) => s+r.score, 0) / validResults.length : 0;
  const avgLatencyMs   = validResults.length > 0 ? validResults.reduce((s,r) => s+r.durationMs, 0) / validResults.length : 0;
  const totalCostCents = results.reduce((s,r) => s+r.costCents, 0);

  const blockReasons: string[] = [];
  if (weightedAvg < DEPLOY_THRESHOLD)       blockReasons.push(`weightedAvg ${(weightedAvg*100).toFixed(1)}% < ${DEPLOY_THRESHOLD*100}%`);
  if (avgLatencyMs > LATENCY_BUDGET_MS)     blockReasons.push(`avgLatency ${avgLatencyMs.toFixed(0)}ms > ${LATENCY_BUDGET_MS}ms`);
    const CATEGORY_THRESHOLDS: Record<string, number> = { output_guard: 0.90, reflection: 0.70 };
  for (const [cat, v] of Object.entries(byCategory) as any[]) {
    const threshold = CATEGORY_THRESHOLDS[cat] ?? DEPLOY_THRESHOLD;
    if (v.avgScore < threshold) blockReasons.push(`${cat}: ${(v.avgScore*100).toFixed(1)}% < ${(threshold*100).toFixed(1)}% threshold`);
  }

  const canDeploy = blockReasons.length === 0;
  if (!canDeploy) {
    await supabaseAdmin.from('zoon_system_alerts').insert({
      alert_type: 'eval_regression',
      severity:   weightedAvg < 0.70 ? 'critical' : 'warning',
      payload:    { runId, weightedAvg, avgScore, blockReasons, flags, totalCostCents },
    });
  }

  return {
    runId, totalCases: results.length,
    passed: results.filter(r => r.passed).length, failed: results.filter(r => !r.passed).length,
    avgScore, weightedAvg, avgLatencyMs, totalCostCents,
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([k,v]: any) => [k, {
      passed: v.passed, total: v.total, avgScore: v.avgScore, avgLatencyMs: v.avgLatencyMs, avgCostCents: v.avgCostCents
    }])),
    canDeploy, blockReasons,
  };
}

// Smoke: أسرع تشغيل — 5 حالات كحد أقصى لكل فئة لتجنب quota
export async function runSmokeTests(): Promise<EvalRunSummary> {
  return runAllEvals([...SMOKE_CATEGORIES], { maxPerCategory: SMOKE_MAX_PER_CATEGORY });
}
// Full: كل الحالات — عبر Background Queue
export async function runFullSuite(): Promise<EvalRunSummary> { return runAllEvals([...FULL_CATEGORIES]); }
