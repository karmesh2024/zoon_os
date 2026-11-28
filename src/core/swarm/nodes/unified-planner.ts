// @ts-nocheck
import { logger } from "../../utils/logger";
import { ZoonState } from "../../types/state";
import { generateSovereignText } from "../../ai/model-provider";
import {
  ROUTING_THRESHOLDS,
  TRUSTWORTHY_DOMAIN_AGENTS,
  ROUTING_KEYWORDS,
} from '../../config/routing-config';
import {
  requiresSandboxExecution,
  applySmithFallback,
} from '../smith-router';
import {
  isCompoundTask,
  isExternalTopic,
} from '../../config/routing-patterns';
import type { AgentKey } from '../../types/state';
import { withRetry } from "../../utils/with-retry";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// الوقت المتوقع لكل نوع مهمة (ثابت — لا LLM)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const DURATION_TABLE: Record<string, number> = {
  calculation:   500,
  query:         2000,
  visualization: 15000,
  mixed:         30000,
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// الجداول المعروفة في قاعدة البيانات (للـ LLM system prompt)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const KNOWN_TABLES = [
  'delivery_orders', 'order_details', 'delivery_boys',
  'inventory', 'products', 'customers',
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Fast Path Rules — Regex بدون LLM (0ms)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
interface FastPathRule {
  pattern: RegExp;
  plan: Partial<NonNullable<ZoonState['plan']>>;
}

const FAST_PATH_RULES: FastPathRule[] = [
  {
    pattern: /متتالية|متسلسلة|fibonacci|sequence|(?:حد\s*الأول|الأول).*(?:الفرق|فرق)|(?:الفرق|فرق).*(?:حد\s*الأول|الأول)/i,
    plan: {
      intent: 'calculation',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: true,
      isComplex: false,
      agents: ['direct_calculator'],
      strategy: 'single',
      targetTables: [],
      steps: ['حساب مباشر'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.calculation,
    }
  },
  {
    pattern: /^\s*[\d.]+\s*[+\-*/×÷]\s*[\d.]+|what\s+is\s+[\d.]+\s*[+\-*/×÷]\s*[\d.]+|[\d.]+\s*×\s*[\d.]+\s*=?|احسب\s+\d+|ما\s+هو\s+\d+/i,
    plan: {
      intent: 'calculation',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: true,
      isComplex: false,
      agents: ['direct_calculator'],
      strategy: 'single',
      targetTables: [],
      steps: ['حساب مباشر'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.calculation,
    }
  },
  {
    pattern: /مورد|موردين|موردون|مشتريات|suppliers?|vendors?|purchasing|امر\s*شراء|أمر\s*شراء|فواتير\s*شراء/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: true,
      agents: ['purchasing', 'reports'],
      strategy: 'sequential',
      targetTables: ['suppliers', 'purchase_orders', 'warehouse_invoices'],
      fallbackTables: ['warehouses'],
      steps: ['استعلام بيانات الموردين والمشتريات', 'توليد تقرير الموردين'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /(?:رسم\s*بياني|chart|plot|انشئ\s*رسم|أنشئ\s*رسم).{0,30}(?:مخزون|مخزن|inventory|منتج|product)|(?:مخزون|مخزن|inventory|منتج|product).{0,30}(?:رسم\s*بياني|chart|plot)/i,
    plan: {
      intent: 'visualization',
      needsSandbox: true,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['smith'],
      strategy: 'single',
      targetTables: ['inventory', 'products'],
      fallbackTables: ['order_details'],
      steps: ['جلب بيانات المخزن', 'رسم الـ Chart', 'حفظ الصورة'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.visualization,
    }
  },
  {
    pattern: /(?:رسم|رسماً)\s*(?:بياني|بيانياً)|chart|plot|انشئ\s*رسم|أنشئ\s*رسم/i,
    plan: {
      intent: 'visualization',
      needsSandbox: true,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['smith'],
      strategy: 'single',
      targetTables: ['delivery_orders', 'order_details'],
      fallbackTables: ['delivery_orders'],
      steps: ['جلب بيانات المبيعات', 'رسم الـ Chart', 'حفظ الصورة'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.visualization,
    }
  },
  {
    pattern: /(?:رسم|رسماً)\s*(?:بياني|بيانياً)\s*معقد|chart\s*complex|plot|matplotlib|png|pdf\s*chart/i,
    plan: {
      intent: 'visualization',
      needsSandbox: true,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['smith'],
      strategy: 'single',
      targetTables: ['delivery_orders'],
      fallbackTables: ['order_details'],
      steps: ['جلب البيانات', 'رسم الـ Chart', 'حفظ الصورة'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.visualization,
    }
  },
  {
    pattern: /(?:تقرير|ملخص|report)\s*(?:أسبوعي|شهري|سنوي|أسبوع|شهر|سنة|weekly|monthly|annual)|(?:مبيعات|sales).*(?:مخزون|مخزن|inventory)|(?:مخزون|مخزن|inventory).*(?:مبيعات|sales)/i,
    plan: {
      intent: 'mixed',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: true,
      agents: ['accounting', 'inventory', 'reports'],
      strategy: 'sequential',
      targetTables: ['delivery_orders', 'order_details', 'inventory', 'products'],
      fallbackTables: [],
      steps: ['استعلام المبيعات', 'استعلام المخزون', 'توليد التقرير المركب'],
      complexity: 'high',
      estimatedDurationMs: DURATION_TABLE.mixed,
    }
  },
  {
    pattern: /مخزون|مخزن|inventory|كمية\s*(?:منتج|المنتج)|مستوى\s*المخزون/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['inventory'],
      strategy: 'single',
      targetTables: ['inventory', 'products'],
      fallbackTables: ['order_details'],
      steps: ['استعلام المخزن'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /مبيعات\s*(?:اليوم|الأسبوع|الشهر)?|(?:طلبات|orders)\s*(?:اليوم|اليومية)?|delivery_orders|إيرادات|أرباح/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['accounting'],
      strategy: 'single',
      targetTables: ['delivery_orders'],
      fallbackTables: ['order_details'],
      steps: ['استعلام المبيعات'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /swot|تحليل\s*رباعي|تحليل\s*شامل|strategic|استراتيجي/i,
    plan: {
      intent: 'mixed',
      needsSandbox: true,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['smith'],
      strategy: 'single',
      targetTables: ['delivery_orders', 'order_details'],
      steps: ['جلب البيانات', 'التحليل الاستراتيجي', 'توليد التقرير'],
      complexity: 'high',
      estimatedDurationMs: DURATION_TABLE.mixed,
    }
  },
  {
    pattern: /واتساب|whatsapp|أرسل\s*(?:رسالة|إشعار|تنبيه)|رسالة\s*(?:لل|إلى|ل)\s*(?:عملاء|مندوب)|sms|إخطار/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['notifications'],
      strategy: 'single',
      targetTables: ['customers'],
      fallbackTables: [],
      steps: ['إرسال الإشعار'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /رأس\s*المال|فواتير\s*(?:غير\s*)?مدفوع|صافي\s*(?:الربح|ربح)|ربح\s*(?:بعد|صافي)|خصم\s*\d+\s*%|ميزانية\s*(?:الشهر|السنة)/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['accounting'],
      strategy: 'single',
      targetTables: ['delivery_orders', 'order_details'],
      fallbackTables: [],
      steps: ['استعلام البيانات المالية'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /ابحث\s*عن\s*(?!طلب|منتج|عميل|مندوب)|أحدث\s*أخبار|سعر\s*(?:النفط|الذهب|الدولار)|أخبار\s*السوق|تحليل\s*السوق/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['researcher'],
      strategy: 'single',
      targetTables: [],
      fallbackTables: [],
      steps: ['بحث خارجي'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /عميل|عملاء|customer|client|غير\s*مسجل|سجلت\s*لهم|unregistered/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['general'],
      strategy: 'single',
      targetTables: ['customers'],
      fallbackTables: ['delivery_orders'],
      steps: ['استعلام بيانات العملاء'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
  {
    pattern: /مندوب|سائق|driver|delivery\s*boy|مناديب/i,
    plan: {
      intent: 'query',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['general'],
      strategy: 'single',
      targetTables: ['delivery_boys', 'delivery_orders'],
      fallbackTables: ['delivery_orders'],
      steps: ['استعلام بيانات المناديب'],
      complexity: 'low',
      estimatedDurationMs: DURATION_TABLE.query,
    }
  },
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// استخراج dataFilters من النص (location, date, status)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function extractDataFilters(input: string): Record<string, any> {
  const filters: Record<string, any> = {};

  const cityMatch = input.match(/(?:في|بـ|مدينة|مخازن|فرع)\s+(الإسكندرية|القاهرة|الجيزة|المنصورة|طنطا|Alexandria|Cairo)/i);
  if (cityMatch) {
    filters.location = cityMatch[1];
  }

  if (/مكتمل|delivered|completed/i.test(input)) filters.status = 'delivered';
  if (/معلق|pending/i.test(input)) filters.status = 'pending';
  if (/ملغي|cancelled/i.test(input)) filters.status = 'cancelled';

  const yearMatch = input.match(/\b(202[4-9])\b/);
  if (yearMatch) filters.year = parseInt(yearMatch[1]);
  if (/اليوم|today/i.test(input)) filters.period = 'today';
  if (/الأسبوع|this\s*week/i.test(input)) filters.period = 'week';
  if (/الشهر|this\s*month/i.test(input)) filters.period = 'month';

  return filters;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LLM Fallback — للحالات الغامضة فقط
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async function planWithLLM(
  userInput: string,
  intent: string
): Promise<Partial<NonNullable<ZoonState['plan']>>> {
  try {
    const { text } = await withRetry(() => generateSovereignText({
      tier: 'fast',
      maxSteps: 1,
      estimatedCalls: 1,
      system: `أنت ZoonPlanner. أنتج JSON فقط بدون أي شرح أو نص إضافي.
الجداول المتاحة في DB: ${KNOWN_TABLES.join(', ')}

قواعد صارمة:
- needsSandbox=true فقط لـ chart/pdf/matplotlib/رسم
- needsData=true إذا احتاج بيانات من DB

⚠️ canAnswerDirectly — قاعدة صارمة جداً:
  true: فقط للعمليات الحسابية الرياضية البحتة مثل: "5+5" أو "100/4"
  false إلزامي لأي سؤال يتعلق بـ:
    • المشاعر أو المزاج أو التوقعات الشخصية (canAnswerDirectly=false)
    • الهوية أو الاسم أو الوظيفة (canAnswerDirectly=false)
    • التفضيلات أو الكراهية أو الرأي (canAnswerDirectly=false)
    • الأسئلة التي تبدأ بـ: "كيف", "ماذا", "هل", "لماذا", "ما", "how", "what", "why" (canAnswerDirectly=false)
    • أي سؤال يحتاج سياق أو ذاكرة أو خبرة (canAnswerDirectly=false)

- targetTables: من القائمة أعلاه فقط
- agents: "smith" للكود/الرسم فقط, "general" لكل شيء آخر
- الافتراضي دائماً "general"
- complexity: "low"/"medium"/"high"

أرجع JSON فقط:
{
  "intent": "calculation|visualization|query|mixed",
  "needsSandbox": false,
  "needsData": false,
  "targetTables": [],
  "fallbackTables": [],
  "canAnswerDirectly": false,
  "isComplex": false,
  "agents": ["general"],
  "strategy": "single",
  "complexity": "low",
  "dataFilters": {}
}`,
      prompt: `المستخدم: "${userInput}"\nالنية المكتشفة: ${intent}`,
    }));

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON in LLM response');

    const parsed = JSON.parse(jsonMatch[0]);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('[UnifiedPlanner] LLM returned invalid JSON structure');
    }
    const intentKey = parsed.intent || 'query';

    return {
      intent: parsed.intent || 'query',
      needsSandbox: parsed.needsSandbox === true,
      needsData: parsed.needsData === true,
      targetTables: Array.isArray(parsed.targetTables) ? parsed.targetTables : [],
      fallbackTables: Array.isArray(parsed.fallbackTables) ? parsed.fallbackTables : [],
      canAnswerDirectly: (() => {
        const INTERROGATIVE = /^(?:كيف|ماذا|هل|لماذا|ما هو|ما هي|من هو|من هي|من أنت|ما اسمي|what|how|why|who|when|where)/i;
        if (INTERROGATIVE.test(userInput.trim()) && parsed.canAnswerDirectly) {
          logger.info('[UnifiedPlanner] 🛡️ Forced canAnswerDirectly=false (سؤال استفهامي)');
          return false;
        }
        return parsed.canAnswerDirectly === true;
      })(),
      isComplex: parsed.isComplex === true,
      agents: Array.isArray(parsed.agents) ? parsed.agents : ['general'],
      strategy: parsed.strategy || 'single',
      dataFilters: parsed.dataFilters || {},
      steps: ['تحليل', 'تنفيذ', 'مراجعة'],
      complexity: parsed.complexity || 'medium',
      estimatedDurationMs: DURATION_TABLE[intentKey] || 5000,
    };
  } catch (err: any) {
    logger.warn('[UnifiedPlanner] LLM fallback failed:', err.message, '— using defaults (general)');
    return {
      intent: 'query',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['general'],
      strategy: 'single',
      targetTables: [],
      steps: ['تنفيذ عام'],
      complexity: 'low',
      estimatedDurationMs: 3000,
    };
  }
}

import { getActiveSwarmConfig } from '../../../services/swarm-config.service';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// العقدة الرئيسية — UnifiedPlanner Node
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function unifiedPlannerNode(
  state: ZoonState
): Promise<Partial<ZoonState>> {
  const startTime = Date.now();

  // ★ HMA Integration: جلب وحقن MasterConfig إذا لم تكن موجودة بـ State
  if (!state.masterConfig) {
    state.masterConfig = await getActiveSwarmConfig();
    logger.info(`[UnifiedPlanner] 🏛️ MasterConfig injected: engine=${state.masterConfig.routingEngine}, security=${state.masterConfig.securityLevel}`);
  }

  const userInput = state.userInput || '';
  const intent = state.intent || 'unknown';

  logger.info(`[UnifiedPlanner] 🎯 Planning for: "${userInput.slice(0, 60)}..."`);

  // ═══ 0.1 Multi-Intent Check (O(1)) ═══
  const intentSignals = [
    ROUTING_KEYWORDS.reports, ROUTING_KEYWORDS.accounting,
    ROUTING_KEYWORDS.inventory, ROUTING_KEYWORDS.notifications,
    ROUTING_KEYWORDS.researcher,
  ].filter(kw => kw?.some(k => userInput.toLowerCase().includes(k.toLowerCase())));

  const hasMultipleIntents = intentSignals.length >= 2;

  // ═══ 0.2 Native Tools Check (O(1)) ═══
  const { findNativeToolForTask } = await import('../../tools/tool-registry');
  const nativeTool = await findNativeToolForTask(userInput);

  if (nativeTool && !hasMultipleIntents) {
    logger.info(`[UnifiedPlanner] ⚡ Native Tool Matched: ${nativeTool.name} -> routing to reports`);

    const nativePlan: NonNullable<ZoonState['plan']> = {
      intent: 'query',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: true,
      isComplex: false,
      agents: ['reports'],
      strategy: 'single',
      targetTables: [],
      steps: [`تنفيذ الأداة الداخلية: ${nativeTool.display_name}`],
      complexity: 'low',
      estimatedDurationMs: 500,
      dataFilters: extractDataFilters(userInput),
      nativeToolKey: nativeTool.handler_key || nativeTool.name,
    };

    return {
      plan: nativePlan,
      intent: 'reports' as any,
      activeAgent: 'reports' as any,
      trace: [{
        timestamp: new Date().toISOString(),
        agent: 'orchestrator' as any,
        action: 'unified_plan_native',
        output: {
          intent: 'query',
          tool: nativeTool.name,
          needsSandbox: false,
          agents: ['reports'],
          durationMs: Date.now() - startTime,
        },
      }],
    };
  }

  // ═══ 1. Fast Path Rules (Regex — 0ms) ═══

  // ★ [Pure Writing Guard] — طلبات الكتابة الخالصة (بريد / تقرير / رسالة / خطاب / ملخص)
  // بدون حاجة لبحث خارجي → يُرسل مباشرة لـ reports بدون researcher
  const isPureWriting =
    /^(?:اكتب|صاغ|أعد\s*صياغة|حرّر|اكتبلي|صمم|أعد\s*كتابة|write|compose|draft|create\s+a|generate\s+a)\s+(?:لي\s+)?(?:بريداً?|إيميل|email|خطاب|رسالة|ملخص|تقرير|نص|محتوى|مقال|وصف|letter|summary|report|message|content|article|description)/i.test(userInput) &&
    !isExternalTopic(userInput); // لا يوجد طلب بحث خارجي صريح

  if (isPureWriting) {
    logger.info(`[UnifiedPlanner] ✍️ Pure Writing request detected → routing directly to reports (bypassing researcher)`);
    const writingPlan: NonNullable<ZoonState['plan']> = {
      intent: 'query',
      needsSandbox: false,
      needsData: false,
      canAnswerDirectly: false,
      isComplex: false,
      agents: ['reports'],
      strategy: 'single',
      targetTables: [],
      steps: ['صياغة المحتوى المطلوب وتنسيقه وتوليد الـ PDF'],
      complexity: 'medium',
      estimatedDurationMs: DURATION_TABLE.query,
      dataFilters: extractDataFilters(userInput),
    };

    return {
      plan: writingPlan,
      intent: 'reports' as any,
      activeAgent: 'reports' as any,
      trace: [{
        timestamp: new Date().toISOString(),
        agent: 'orchestrator' as any,
        action: 'unified_plan_pure_writing',
        output: {
          intent: 'query',
          agents: ['reports'],
          durationMs: Date.now() - startTime,
        },
      }],
    };
  }

  // ★ [Compound Swarm Guard] إذا كان الطلب مركباً (يجمع بين أسعار/سوق وبيانات مالية/مخزون)
  // لا يختطفه وكيلاً مفرداً — بل يوجه لـ task_decomposer لتفريخ سِرب (researcher + accounting + reports)
  const isCompound = isCompoundTask(userInput);
  const hasExternalMarketAndInternalMetrics =
    isExternalTopic(userInput) &&
    /مبيعات|إيرادات|مخزون|أرباح|فواتير|sales|inventory|accounting/i.test(userInput);

  // ★ Guard إضافي: أي طلب يذكر "الانترنت" أو "من على الانترنت" مع بيانات مالية → سرب
  const mentionsInternet = /\b(?:انترنت|الإنترنت|الانترنت|الويب|الإنترنات|internet|online|web)\b/i.test(userInput);
  const hasInternetWithSales = mentionsInternet &&
    /مبيعات|تقرير|سعر|أسعار|خردة|مخلفات|سوق|sales|report|scrap/i.test(userInput);

  // ★ Guard إضافي: الأسئلة التحليلية والاستشارية والتوقعات → تتجه لـ Swarm
  const isAnalyticalOrAdvisory = /(?:بناءً\s*على|هل\s*تنصح|توقعات|تحليل|أشتر[يى]|اشتري|أيهما\s*أفضل|شراء\s*أم|recommend|forecast|analyze|compare|مقارنة)/i.test(userInput);

  if (isCompound || hasExternalMarketAndInternalMetrics || hasInternetWithSales || isAnalyticalOrAdvisory) {
    logger.info(`[UnifiedPlanner] 🐝 Compound/Analytical/Market request detected -> Routing to task_decomposer for Swarm execution`);
    const compoundPlan: NonNullable<ZoonState['plan']> = {
      intent: 'mixed',
      needsSandbox: false,
      needsData: true,
      canAnswerDirectly: false,
      isComplex: true,
      agents: ['researcher', 'accounting', 'reports'],
      strategy: 'sequential',
      targetTables: ['delivery_orders', 'subcategory_exchange_price'],
      steps: ['بحث في الويب عن أسعار السوق', 'جلب بيانات المبيعات الحقيقية', 'توليد تقرير المقارنة المركب والتوصية'],
      complexity: 'high',
      estimatedDurationMs: DURATION_TABLE.mixed,
      dataFilters: extractDataFilters(userInput),
    };

    return {
      plan: compoundPlan,
      trace: [{
        timestamp: new Date().toISOString(),
        agent: 'orchestrator' as any,
        action: 'unified_plan_compound_swarm',
        output: {
          intent: 'mixed',
          isComplex: true,
          agents: ['researcher', 'accounting', 'reports'],
          durationMs: Date.now() - startTime,
        },
      }],
    };
  }

  // ★ Guard: إذا كان الـ Orchestrator قد اتخذ قراراً وثيقاً (confidence >= 0.75)، احترم قراره ولا تدع Fast Path القديم يلغيه
  const orchConf = state.routingSignal?.confidence ?? state.intentConfidence ?? 0;
  const orchSource = state.routingSignal?.source;
  const orchAgent = state.routingSignal?.suggestedAgent ?? state.intent;
  const isOrchestratorConfirmed = orchConf >= 0.75 && orchSource !== 'fallback' && orchAgent && orchAgent !== 'general';

  const matchedRule = isOrchestratorConfirmed ? null : FAST_PATH_RULES.find(rule => rule.pattern.test(userInput));

  if (matchedRule) {
    const dataFilters = extractDataFilters(userInput);
    const plan: NonNullable<ZoonState['plan']> = {
      ...matchedRule.plan as NonNullable<ZoonState['plan']>,
      dataFilters: Object.keys(dataFilters).length > 0 ? dataFilters : matchedRule.plan.dataFilters || {},
    };

    logger.info(`[UnifiedPlanner] ⚡ Fast Path matched: intent=${plan.intent}, agents=[${plan.agents?.join(',')}] (${Date.now() - startTime}ms)`);

    // ★ P3: Sandbox Override — من smith-router.ts
    if (requiresSandboxExecution(userInput)) {
      logger.info(`[UnifiedPlanner] 🛡️ Sandbox Override triggered → smith`);
      plan.needsSandbox = true;
      plan.canAnswerDirectly = false;
      plan.agents = ['smith'];
      plan.intent = 'calculation';
    }

    // ★ P3: التحقق من SMITH Capability — من smith-router.ts
    const smithPatch = await applySmithFallback(plan.agents || [], plan.needsSandbox || false, userInput);
    const finalPlan = { ...plan, ...smithPatch };
    const finalTargetAgent = finalPlan.agents?.[0];
    const shouldOverrideAgent = finalTargetAgent && finalTargetAgent !== 'direct_calculator';

    return {
      plan: matchedRule.plan,
      ...(shouldOverrideAgent ? {
        intent: finalTargetAgent as any,
        activeAgent: finalTargetAgent as any,
      } : {}),
      trace: [{
        timestamp: new Date().toISOString(),
        agent: 'orchestrator' as any,
        action: 'unified_plan_fast_path',
        output: {
          intent: finalPlan.intent,
          needsSandbox: finalPlan.needsSandbox,
          canAnswerDirectly: finalPlan.canAnswerDirectly,
          agents: finalPlan.agents,
          overriddenAgent: shouldOverrideAgent ? finalTargetAgent : 'none',
          durationMs: Date.now() - startTime,
        },
      }],
    };
  }

  // ═══ 1.5. DB Swarm Template Match (من Cache — 1ms) ═══
  try {
    const { getCachedSwarmTemplates } = await import('../../config/routing-cache');
    const templates = await getCachedSwarmTemplates();
    const inputLower = userInput.toLowerCase();
    const wordCount = inputLower.trim().split(/\s+/).length;

    for (const t of templates) {
      if (t.is_active === false) continue;
      const minWords = t.min_word_count || 3;
      if (wordCount < minWords) continue;

      const keywords: string[] = t.trigger_keywords || [];
      const matched = keywords.some(kw => kw && inputLower.includes(kw.toLowerCase()));

      if (matched) {
        logger.info(`[UnifiedPlanner] 🎯 Swarm Template matched from Cache: "${t.name}" (LLM skipped ✅)`);
        const agentKeys = Array.isArray(t.agents) ? t.agents.map((a: any) => a.key || a.agent_key) : [];

        const templatePlan: NonNullable<ZoonState['plan']> = {
          intent: 'mixed',
          needsSandbox: false,
          needsData: true,
          canAnswerDirectly: false,
          isComplex: true,
          agents: agentKeys.length > 0 ? agentKeys : ['researcher', 'reports'],
          strategy: t.execution_strategy || 'sequential',
          targetTables: [],
          steps: [`تطبيق قالب السرب: ${t.name}`],
          complexity: 'high',
          estimatedDurationMs: (t.estimated_duration_s || 5) * 1000,
          dataFilters: extractDataFilters(userInput),
          swarmTemplateId: t.id,
        };

        return {
          plan: templatePlan,
          trace: [{
            timestamp: new Date().toISOString(),
            agent: 'orchestrator' as any,
            action: 'unified_plan_swarm_template',
            output: {
              intent: 'mixed',
              templateId: t.id,
              templateName: t.name,
              agents: agentKeys,
              durationMs: Date.now() - startTime,
            },
          }],
        };
      }
    }
  } catch (templateErr: any) {
    logger.warn('[UnifiedPlanner] Swarm template matching error:', templateErr.message);
  }

  // ═══ 2. LLM Fallback (للحالات الغامضة) ═══
  logger.info(`[UnifiedPlanner] 🧠 No Fast Path or Template match — invoking LLM (fast tier)...`);
  const dataFilters = extractDataFilters(userInput);
  const llmPlan = await planWithLLM(userInput, intent);

  const plan: NonNullable<ZoonState['plan']> = {
    ...(llmPlan as NonNullable<ZoonState['plan']>),
    dataFilters: Object.keys(dataFilters).length > 0 ? dataFilters : (llmPlan.dataFilters || {}),
  };

  logger.info(`[UnifiedPlanner] 🧠 LLM Plan: intent=${plan.intent}, needsSandbox=${plan.needsSandbox}, agents=[${plan.agents?.join(',')}] (${Date.now() - startTime}ms)`);

  // ★ P3: Sandbox Override (LLM path) — من smith-router.ts
  if (requiresSandboxExecution(userInput)) {
    logger.info(`[UnifiedPlanner] 🛡️ Sandbox Override (LLM path) → smith`);
    plan.needsSandbox = true;
    plan.canAnswerDirectly = false;
    plan.agents = ['smith'];
  }

  // ★ P3: التحقق من SMITH Capability (LLM path) — من smith-router.ts
  const llmSmithPatch = await applySmithFallback(plan.agents || [], plan.needsSandbox || false, userInput);
  const finalPlan = { ...plan, ...llmSmithPatch };

  // ✅ [OVERWRITE BUG FIX] — إذا أعاد الـ LLM 'general' بينما الـ orchestrator قرر وكيلاً بثقة ≥ 0.85
  const orchSignal          = state.routingSignal;
  const orchIntentFromState = orchSignal?.suggestedAgent ?? (state.intent as AgentKey);
  const orchConfFromState   = orchSignal?.confidence ?? state.intentConfidence ?? 0;
  const llmReturnedGeneral  = !finalPlan.agents?.length || finalPlan.agents[0] === 'general';

  if (
    llmReturnedGeneral &&
    orchIntentFromState &&
    TRUSTWORTHY_DOMAIN_AGENTS.has(orchIntentFromState as AgentKey) &&
    orchConfFromState >= ROUTING_THRESHOLDS.OVERWRITE_TRUST_CONF
  ) {
    logger.info(`[UnifiedPlanner] 🎯 OVERWRITE FIX: restoring orchestrator agent="${orchIntentFromState}" conf=${orchConfFromState.toFixed(2)}`);
    finalPlan.agents = [orchIntentFromState];
    finalPlan.needsData = true;
  }

  // ★ [Report Sequence Rule] إذا كان الطلب يتضمن تقريراً/تحليلاً ولم يكن 'reports' مدرجاً في الوكلاء → اضبط السلسلة إلى [agent -> reports]
  const wantsReport = /(?:تقرير|تحليل|ملخص|report|analysis|summary)/i.test(userInput);
  const isProcurement = /مورد|موردين|supplier|مشتريات|procurement/i.test(userInput);

  if (isProcurement) {
    logger.info(`[UnifiedPlanner] 🚛 Procurement/Supplier request detected — forming sequential chain [purchasing → reports]`);
    finalPlan.agents = ['purchasing', 'reports'];
    finalPlan.strategy = 'sequential';
    finalPlan.isComplex = true;
  } else if (wantsReport && primaryAgent && primaryAgent !== 'reports' && primaryAgent !== 'direct_calculator' && !finalPlan.agents.includes('reports')) {
    logger.info(`[UnifiedPlanner] 📊 Report requested — forming sequential chain [${finalPlan.agents.join(', ')} → reports]`);
    finalPlan.agents = [...finalPlan.agents, 'reports'];
    finalPlan.strategy = 'sequential';
    finalPlan.isComplex = true;
  }



  const llmTargetAgent = finalPlan.agents?.[0];
  const llmShouldOverride = llmTargetAgent && llmTargetAgent !== 'direct_calculator';

  return {
    plan: finalPlan,
    ...(llmShouldOverride ? {
      intent: llmTargetAgent as any,
      activeAgent: llmTargetAgent as any,
    } : {}),
    trace: [{
      timestamp: new Date().toISOString(),
      agent: 'orchestrator' as any,
      action: 'unified_plan_llm',
      output: {
        intent: finalPlan.intent,
        needsSandbox: finalPlan.needsSandbox,
        canAnswerDirectly: finalPlan.canAnswerDirectly,
        agents: finalPlan.agents,
        overwriteFixApplied: llmReturnedGeneral && TRUSTWORTHY_DOMAIN_AGENTS.has(orchIntentFromState as AgentKey) && orchConfFromState >= 0.85,
        overriddenAgent: llmShouldOverride ? llmTargetAgent : 'none',
        durationMs: Date.now() - startTime,
      },
    }],
  };
}
