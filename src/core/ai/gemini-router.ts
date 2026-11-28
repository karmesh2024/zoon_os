// @ts-nocheck
/**
 * AI Router v4.1 — Groq Primary + Gemini Fallback (Quota-Optimized)
 * ══════════════════════════════════════════════════════════════════
 * الترتيب الجديد (بعد Quota Optimization):
 *   tier 'cheap'  → Groq مباشرة (لا يلمس Gemini أبداً) — LLM Router, Routing
 *   tier 'fast'   → Gemini Flash → Groq Fallback
 *   tier 'smart'  → Gemini Flash → Groq Fallback
 *   tier 'ultra'  → Gemini 2.5 Pro → Groq Fallback
 * هدف: الحفاظ على Gemini quota للمهام المهمة فقط
 */

import { generateText, streamText, stepCountIs, LanguageModel } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ Gemini Quota Circuit Breaker
// عند أول quota error، نتخطى كل محاولات Gemini لمدة 60 ثانية
// هذا يمنع 8+ محاولات فاشلة متتالية تستهلك الـ timeout
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
let _geminiQuotaTrippedAt: number = 0;
const CIRCUIT_BREAKER_COOLDOWN_MS = 20_000; // ★ تخفيض المهلة لـ 20 ثانية فقط للسماح برعايتها وسرعة التعافي

function isGeminiCircuitOpen(): boolean {
  if (_geminiQuotaTrippedAt === 0) return false;
  const elapsed = Date.now() - _geminiQuotaTrippedAt;
  if (elapsed > CIRCUIT_BREAKER_COOLDOWN_MS) {
    _geminiQuotaTrippedAt = 0; // Reset — حاول Gemini مرة أخرى
    return false;
  }
  return true; // لا تزال مفتوحة — تخطَّ Gemini
}

function tripGeminiCircuit() {
  if (_geminiQuotaTrippedAt === 0) {
    _geminiQuotaTrippedAt = Date.now();
    console.warn(`[Gemini Circuit Breaker] ⚡ TRIPPED — skipping all Gemini calls for ${CIRCUIT_BREAKER_COOLDOWN_MS / 1000}s`);
  }
}

// ── مزودو النماذج ────────────────────────────────────────────
function getGoogleProvider() {
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
}

function getGroqProvider() {
  return createGroq({
    apiKey: process.env.GROQ_API_KEY,
  });
}

export type ModelTier = 'ultra' | 'smart' | 'fast' | 'cheap';

// ── نماذج Gemini لكل Tier ────────────────────────────────────
const GEMINI_TIERS: Record<ModelTier, { model: string; priority: number }[]> = {
  ultra: [
    { model: 'gemini-2.5-pro', priority: 1 }, // الأقوى — للمهام التحليلية العميقة
    { model: 'gemini-2.5-flash', priority: 2 }, // احتياطي سريع
  ],
  smart: [
    { model: 'gemini-flash-latest', priority: 1 },
    { model: 'gemini-3.5-flash', priority: 2 },
  ],
  fast: [
    { model: 'gemini-2.5-flash', priority: 1 }, // الأسرع للمهام الخفيفة
    { model: 'gemini-2.0-flash', priority: 2 }, // احتياطي من الجيل 2.0
  ],
  cheap: [], // ★ Quota Saver: tier cheap لا يستخدم Gemini أبداً — يذهب مباشرة لـ Groq
};

// ★ الـ tiers التي تستخدم Groq مباشرة بدون محاولة Gemini
const GROQ_FIRST_TIERS = new Set<ModelTier>(['cheap']);

/**
 * نماذج Groq — الملاذ الأخير عند نفاد حصة Gemini
 * مجانية بالكامل مع حصة سخية (14,400 req/day)
 */
const GROQ_FALLBACK_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'mixtral-8x7b-32768',
  'deepseek-r1-distill-llama-70b',
  'llama-3.2-3b-preview',
  'llama-3.2-1b-preview',
];

const GROQ_TOOL_CALLING_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'deepseek-r1-distill-llama-70b',
];

/**
 * ★ تبسيط وتصفية schema الأدوات لـ Groq
 * Groq يقتصر على الأدوات الأساسية الفعالة تجنباً لأخطاء function calling
 */
function simplifyToolsForGroq(tools: any): any {
  if (!tools || typeof tools !== 'object') return tools;
  const simplified: any = {};
  const entries = Object.entries(tools);

  // احتفظ بالأدوات الفعالة الأساسية فقط لتقليل الحمل على Groq
  const prioritized = entries.filter(([name]) =>
    ['web-search', 'deep-research', 'get_real_data', 'native_chart', 'text_report'].includes(name)
  );
  const toolsToUse = prioritized.length > 0 ? prioritized : entries.slice(0, 3);

  for (const [toolName, toolDef] of toolsToUse) {
    const def = toolDef as any;
    simplified[toolName] = {
      ...def,
      description: (def.description || '').slice(0, 150),
      parameters: simplifyParameters(def.parameters),
    };
  }
  return simplified;
}

function simplifyParameters(params: any): any {
  if (!params) return { type: 'object', properties: {} };
  if (!params.properties) return params;
  const simplified: any = { type: 'object', properties: {} };
  for (const [key, val] of Object.entries(params.properties)) {
    const v = val as any;
    simplified.properties[key] = {
      type: v.type || 'string',
      description: (v.description || '').slice(0, 100),
      ...(v.enum ? { enum: v.enum } : {}),
    };
  }
  if (params.required) simplified.required = params.required;
  return simplified;
}

// ── كشف أنواع الأخطاء ───────────────────────────────────────
function isQuotaError(error: any): boolean {
  const msg = (error.message || '').toLowerCase();
  return (
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('429') ||
    msg.includes('resource exhausted') ||
    msg.includes('limit exceeded') ||
    msg.includes('denied') ||
    msg.includes('limit: 0') ||
    msg.includes('all models exhausted')
  );
}

function isModelUnavailable(error: any): boolean {
  const msg = (error.message || '').toLowerCase();
  const status = error.statusCode || error.status || 0;
  return (
    status === 404 ||
    msg.includes('no longer available') ||
    msg.includes('not found') ||
    msg.includes('deprecated') ||
    msg.includes('model_not_found') ||
    msg.includes('decommissioned') ||
    msg.includes('no longer supported')
  );
}

function isOverloadedError(error: any): boolean {
  const msg = (error.message || '').toLowerCase();
  const status = error.statusCode || error.status || 0;
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('try again later') ||
    msg.includes('temporarily')
  );
}

function shouldFallback(error: any): boolean {
  return isQuotaError(error) || isModelUnavailable(error) || isOverloadedError(error);
}

export function cleanGroqText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u4E00-\u9FFF\u3400-\u4DBF]/g, '')
    .replace(/[\u0400-\u04FF]/g, '')
    .replace(/[\u0E00-\u0E7F\u3040-\u30FF\uAC00-\uD7AF]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// ── مساعد: محاولة Groq ──────────────────────────────────────
async function tryGroqFallback(config: {
  system?: string;
  messages?: any[];
  prompt?: string;
  tools?: any;
  toolChoice?: 'auto' | 'required' | 'none';
  maxSteps?: number;
  abortSignal?: AbortSignal;
}, startTime: number) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('[Groq Fallback] GROQ_API_KEY not set');
  }

  const groq = getGroqProvider();
  let lastGroqError: Error | null = null;

  const messages = config.messages
    ? [...config.messages]
    : config.prompt
      ? [{ role: 'user' as const, content: config.prompt }]
      : [];

  for (const modelName of GROQ_FALLBACK_MODELS) {
    let options: any = null;
    try {
      console.log(`[Groq Fallback] 🔄 Trying ${modelName}...`);

      options = {
        model: groq(modelName),
        system: config.system,
        messages,
        abortSignal: config.abortSignal,
      };

      const result = await generateText({ ...options, maxRetries: 1 });
      const latency = Date.now() - startTime;
      console.log(`[Groq Fallback] ✅ ${modelName} success (${latency}ms)`);

      const cleanedText = cleanGroqText(result.text || '');
      return {
        ...result,
        text: cleanedText,
        __provider: `groq/${modelName}`,
        __fallbackFrom: 'gemini-quota-exhausted',
        __latencyMs: latency,
      };
    } catch (err: any) {
      lastGroqError = err;
      const errMsg = err.message || '';
      console.warn(`[Groq Fallback] ⚠️ ${modelName} failed: ${errMsg.slice(0, 80)}`);

      // إذا فشلت محاولة الأدوات في Groq، حاول توليد النص مباشرة بدون أدوات كمثال احترازي
      if (options?.tools) {
        try {
          console.log(`[Groq Fallback] 🔄 Retrying ${modelName} in text-only mode...`);
          const textOnlyOptions = {
            model: groq(modelName),
            system: (config.system || '') + '\n\n🚨 RULE: Must write strictly in Modern Standard Arabic. Do not output foreign characters.',
            messages,
            abortSignal: config.abortSignal,
          };
          const textResult = await generateText({ ...textOnlyOptions, maxRetries: 1 });
          const latency = Date.now() - startTime;
          return {
            ...textResult,
            text: cleanGroqText(textResult.text || ''),
            __provider: `groq/${modelName}`,
            __fallbackFrom: 'gemini-quota-exhausted-text-fallback',
            __latencyMs: latency,
          };
        } catch (textErr) {
          /* continue to next model */
        }
      }
      continue;
    }
  }

  throw new Error(`[Groq Fallback] All Groq models exhausted. Last: ${lastGroqError?.message}`);
}



function normalizeTier(tier?: string): ModelTier {
  if (!tier) return 'smart';
  if (tier === 'ultra' || tier === 'smart' || tier === 'fast' || tier === 'cheap') {
    return tier;
  }
  const lower = String(tier).toLowerCase();
  if (lower.includes('pro')) return 'ultra';
  if (lower.includes('flash') || lower.includes('lite') || lower.includes('fast')) return 'fast';
  return 'smart';
}

export async function selectModel(tier: ModelTier = 'fast') {
  const validTier = normalizeTier(tier);
  const models = GEMINI_TIERS[validTier] || GEMINI_TIERS['fast'];
  const config = models[0] || GEMINI_TIERS['fast'][0];
  return {
    model: getGoogleProvider()(config.model) as LanguageModel,
    modelName: config.model,
    provider: 'google',
  };
}

// ── الدالة الرئيسية: Gemini → Groq ──────────────────────────
export async function generateWithGeminiFallback(
  tier: ModelTier,
  config: {
    system?: string;
    prompt?: string;
    messages?: any[];
    tools?: any;
    toolChoice?: 'auto' | 'required' | 'none';
    maxSteps?: number;
    abortSignal?: AbortSignal;
  }
) {
  const validTier = normalizeTier(tier);
  const models = GEMINI_TIERS[validTier] || GEMINI_TIERS['smart'];
  let lastError: Error | null = null;
  let fallbackFrom: string | null = null;
  const startTime = Date.now();

  let accumulatedMessages = config.messages ? [...config.messages] : [];
  if (config.prompt && accumulatedMessages.length === 0) {
    accumulatedMessages.push({ role: 'user', content: config.prompt });
  }

  // ★ Groq-First Tiers: cheap يذهب مباشرة لـ Groq بدون محاولة Gemini
  const isGroqFirst = GROQ_FIRST_TIERS.has(tier);
  if (isGroqFirst) {
    console.log(`[Gemini Router] ⚡ Tier '${tier}' is Groq-first — skipping Gemini entirely`);
  }

  // ★ Circuit Breaker: لو Gemini quota منتهية مؤخراً، اقفز مباشرة لـ Groq
  if (isGroqFirst || isGeminiCircuitOpen()) {
    if (!isGroqFirst) console.log(`[Gemini Router] ⚡ Circuit breaker OPEN — skipping Gemini, going straight to Groq (tier: ${tier})`);
  } else {
    // المرحلة 1: محاولة Gemini
    for (const { model } of models) {
      try {
        console.log(`[Gemini Router] 🔄 Trying ${model} (tier: ${tier})...`);

        const options: any = {
          model: getGoogleProvider()(model) as LanguageModel,
          system: config.system,
          tools: config.tools,
          toolChoice: config.tools ? (config.toolChoice || 'auto') : undefined,
          stopWhen: stepCountIs(config.maxSteps || 5),
          abortSignal: config.abortSignal,
        };

        if (accumulatedMessages.length > 0) {
          options.messages = accumulatedMessages;
        } else if (config.prompt) {
          options.prompt = config.prompt;
        }

        const result = await generateText({ ...options, maxRetries: 1 });
        const latency = Date.now() - startTime;
        console.log(`[Gemini Router] ✅ ${model} success (${latency}ms)`);
        return {
          ...result,
          text: result.text || '',
          __provider: `google/${model}`,
          __fallbackFrom: fallbackFrom,
          __latencyMs: latency,
        };

      } catch (error: any) {
        lastError = error;
        if (shouldFallback(error)) {
          const reason = isModelUnavailable(error) ? 'deprecated/404' : 'quota';
          console.warn(`[Gemini Router] ⚠️ ${model} ${reason}: ${error.message?.slice(0, 80)}`);
          fallbackFrom = fallbackFrom ? `${fallbackFrom} → ${model}` : model;

          // ★ Circuit Breaker: لو quota error، فعّل الـ breaker واقفز فوراً لـ Groq
          if (isQuotaError(error)) {
            tripGeminiCircuit();
            break; // لا تحاول باقي الـ models — كلهم نفس الـ API key
          }
          continue;
        }
        throw error;
      }
    }
  }

  // المرحلة 2: Groq Fallback — عند نفاد حصة Gemini أو بالـ Groq-First
  console.log(`[Gemini Router] 🆘 Switching to Groq Fallback / Primary...`);
  try {
    return await tryGroqFallback(config, startTime);
  } catch (groqError: any) {
    console.warn(`[Gemini Router] ⚠️ Groq failed (${groqError.message?.slice(0, 80)}). Trying Gemini safety fallback...`);

    // إذا فشل Groq وكان الطلب Groq-first، نحاول Gemini كخطة إنقاذ أخيرة
    try {
      const fallbackModel = 'gemini-2.5-flash';
      console.log(`[Gemini Router] 🛡️ Emergency fallback to ${fallbackModel}...`);
      const options: any = {
        model: getGoogleProvider()(fallbackModel) as LanguageModel,
        system: config.system,
        tools: config.tools,
        toolChoice: config.tools ? (config.toolChoice || 'auto') : undefined,
        stopWhen: stepCountIs(config.maxSteps || 5),
        abortSignal: config.abortSignal,
      };
      if (accumulatedMessages.length > 0) {
        options.messages = accumulatedMessages;
      } else if (config.prompt) {
        options.prompt = config.prompt;
      }
      const result = await generateText({ ...options, maxRetries: 1 });
      const latency = Date.now() - startTime;
      console.log(`[Gemini Router] ✅ Emergency Gemini fallback success (${latency}ms)`);
      return {
        ...result,
        text: result.text || '',
        __provider: `google/${fallbackModel}`,
        __fallbackFrom: 'groq-failure-emergency-fallback',
        __latencyMs: latency,
      };
    } catch (geminiEmergencyErr: any) {
      throw new Error(
        `[AI Router] All providers exhausted.\n` +
        `  Gemini: ${lastError?.message || geminiEmergencyErr?.message?.slice(0, 120)}\n` +
        `  Groq:   ${groqError.message?.slice(0, 120)}`
      );
    }
  }
}

// ── Stream مع Groq Fallback ──────────────────────────────────
export async function streamWithGeminiFallback(
  tier: ModelTier,
  config: {
    system?: string;
    prompt?: string;
    messages?: any[];
    tools?: any;
    toolChoice?: 'auto' | 'required' | 'none';
    maxSteps?: number;
    abortSignal?: AbortSignal;
    onFinish?: (result: any) => Promise<void> | void;
  }
) {
  const validTier = normalizeTier(tier);
  const models = GEMINI_TIERS[validTier] || GEMINI_TIERS['smart'];
  let lastError: Error | null = null;

  let accumulatedMessages = config.messages ? [...config.messages] : [];
  if (config.prompt && accumulatedMessages.length === 0) {
    accumulatedMessages.push({ role: 'user', content: config.prompt });
  }

  // ★ Groq-First Tiers + Circuit Breaker
  const isGroqFirstStream = GROQ_FIRST_TIERS.has(tier);
  if (isGroqFirstStream || isGeminiCircuitOpen()) {
    if (!isGroqFirstStream) console.log(`[Gemini Stream Router] ⚡ Circuit breaker OPEN — skipping Gemini, going straight to Groq`);
    else console.log(`[Gemini Stream Router] ⚡ Tier '${tier}' is Groq-first — skipping Gemini`);
  } else {
    // المرحلة 1: Stream عبر Gemini
    for (const { model } of models) {
      try {
        console.log(`[Gemini Stream Router] 🔄 Trying ${model} (tier: ${tier})...`);

        const options: any = {
          model: getGoogleProvider()(model) as LanguageModel,
          system: config.system,
          tools: config.tools,
          toolChoice: config.tools ? (config.toolChoice || 'auto') : undefined,
          stopWhen: stepCountIs(config.maxSteps || 5),
          abortSignal: config.abortSignal,
          onFinish: config.onFinish,
        };

        if (accumulatedMessages.length > 0) {
          options.messages = accumulatedMessages;
        } else if (config.prompt) {
          options.prompt = config.prompt;
        }

        const result = await streamText(options);
        console.log(`[Gemini Stream Router] ✅ ${model} stream initialized`);
        return result;

      } catch (error: any) {
        lastError = error;
        if (shouldFallback(error)) {
          const reason = isModelUnavailable(error) ? 'deprecated/404' : 'quota';
          console.warn(`[Gemini Stream Router] ⚠️ ${model} ${reason}: ${error.message?.slice(0, 80)}`);
          if (isQuotaError(error)) {
            tripGeminiCircuit();
            break;
          }
          continue;
        }
        throw error;
      }
    }
  }

  // المرحلة 2: Stream عبر Groq (non-streaming fallback)
  console.log(`[Gemini Stream Router] 🆘 Switching to Groq for stream fallback...`);
  try {
    const groq = getGroqProvider();
    const messages = accumulatedMessages.length > 0
      ? accumulatedMessages
      : config.prompt ? [{ role: 'user', content: config.prompt }] : [];

    // محاولة نماذج Groq المتاحة بالترتيب للـ Stream
    let streamResult: any = null;
    for (const modelName of GROQ_FALLBACK_MODELS) {
      try {
        streamResult = await streamText({
          model: groq(modelName) as LanguageModel,
          system: config.system,
          messages,
          abortSignal: config.abortSignal,
          onFinish: config.onFinish,
        });
        console.log(`[Groq Stream Fallback] ✅ ${modelName} stream initialized`);
        break;
      } catch (e: any) {
        console.warn(`[Groq Stream Fallback] ⚠️ ${modelName} failed: ${e.message?.slice(0, 60)}`);
        continue;
      }
    }
    if (!streamResult) throw new Error('All Groq stream models failed');
    const result = streamResult;
    return result;
  } catch (groqError: any) {
    throw new Error(
      `[AI Stream Router] All providers exhausted.\n` +
      `  Gemini: ${lastError?.message?.slice(0, 120)}\n` +
      `  Groq:   ${groqError.message?.slice(0, 120)}`
    );
  }
}
