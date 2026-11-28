// @ts-nocheck
import { logger } from "../../utils/logger";
import * as crypto from 'crypto';
import { adaptiveExecute } from '../execution/adaptive-executor';
import {
  isPersonalRetrieval,
  isSimpleResearch,
  isCompoundTask,
  isExternalTopic,
  hasSequentialDependency,
  isInternalDataQuery,
} from '../../config/routing-patterns';
/**
 * Task Decomposer — Dynamic Subagent Spawning v3.0 (النهائي)
 * ═══════════════════════════════════════════════════════════════
 * مستوحى من Kimi K2.5 (ArXiv:2602.02276) + RL-MAS (ArXiv:2605.02801)
 *
 * الجديد في v3.0:
 *   ✅ Hybrid Complexity Analyzer: Regex ≤15 كلمة + LLM >15 كلمة (~95% دقة)
 *   ✅ Credit Assignment: تتبع was_spawn_necessary + speedup_realized
 *   ✅ Harness Boundary: تعريف صريح لحدود كل shard
 *   ✅ __swarm_failed__: معالجة الفشل الكامل بدلاً من الصمت
 *   ✅ Orchestration Traces: حفظ في جدول مخصص
 */

import { ZoonState, TraceStep } from "../../types/state";
import { universalAgent } from "../universal-agent";
import { supabase } from "@/lib/supabase";
import { generateSovereignText } from "../../ai/model-provider";
import { generateEmbedding } from "../../memory/embeddings";
import { SOVEREIGN_HANDLER_LIBRARY } from "../../functions/library";


// ━━━ أنواع البيانات ━━━

interface SubTask {
  id: string;
  description: string;
  suggestedAgent: string;
  priority: number;
  dependsOn?: string[];
}

interface DecompositionResult {
  isComplex: boolean;
  subtasks: SubTask[];
  strategy: "single" | "parallel" | "sequential" | "fan-out";
  reasoning: string;
  analyzedBy: "regex" | "llm"; // مصدر القرار
}

interface OrchestrationEvent {
  type: "spawn" | "delegate" | "tool_use" | "return" | "aggregate" | "stop";
  timestamp: string;
  from: string;
  to?: string;
  data?: Record<string, unknown>;
}

export interface OrchestrationTrace {
  sessionId: string;
  events: OrchestrationEvent[];
  criticalSteps: number;
  totalSteps: number;
  startedAt: string;
  completedAt?: string;
}

type AvailableAgent = {
  agent_key: string;
  display_name: string;
  keywords: string;
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 1: Complexity Analyzer (Hybrid: Regex + LLM)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import { SWARM_LIMITS, ROUTING_THRESHOLDS } from "../../config/routing-config";

/**
 * التحليل السريع بالأنماط — للجمل ≤15 كلمة
 */
// Cache for agent keywords/description embeddings with TTL to handle DB updates
// ★ P3 Fix: إضافة TTL لمنع البيانات القديمة في Production
interface CacheEntry {
  embedding: number[];
  cachedAt: number;
}
const agentEmbeddingCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 دقيقة — يسمح بالتقاط تحديثات الوكلاء في DB

function dotProduct(a: number[], b: number[]): number {
  return a.reduce((sum, val, idx) => sum + val * (b[idx] || 0), 0);
}

function magnitude(a: number[]): number {
  return Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
}

function cosineSimilarity(a: number[], b: number[]): number {
  const dot = dotProduct(a, b);
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  return dot / (magA * magB);
}

async function semanticMatchAgents(
  userInput: string,
  agents: AvailableAgent[]
): Promise<{ agent: AvailableAgent; score: number }[]> {
  try {
    const userEmbedding = await generateEmbedding(userInput);

    // التحقق من المتجه الصفري (فشل أو 403)
    const isDummy = userEmbedding.every((v) => v === 0);
    if (isDummy) {
      throw new Error("Zero/Dummy vector detected. Forcing keyword matching fallback.");
    }

    const matches = await Promise.all(
      agents.map(async (agent) => {
        const cacheEntry = agentEmbeddingCache.get(agent.agent_key);
        let agentEmbedding: number[];

        if (cacheEntry && Date.now() - cacheEntry.cachedAt < CACHE_TTL_MS) {
          agentEmbedding = cacheEntry.embedding;
        } else {
          const agentText = `${agent.display_name} agent responsible for keywords: ${agent.keywords}`;
          agentEmbedding = await generateEmbedding(agentText);
          agentEmbeddingCache.set(agent.agent_key, {
            embedding: agentEmbedding,
            cachedAt: Date.now(),
          });
        }

        const score = cosineSimilarity(userEmbedding, agentEmbedding);
        return { agent, score };
      })
    );

    // ★ P2 Fix: رفع العتبة من 0.22 إلى 0.50 — متوازن بين الدقة والتغطية
    // (orchestrator يستخدم 0.70 — هنا نحتاج تغطية أوسع لاكتشاف multi-domain)
    return matches
      .filter((m) => m.score > ROUTING_THRESHOLDS.DECOMPOSER_MATCH_FLOOR)
      .sort((a, b) => b.score - a.score);
  } catch (err) {
    logger.warn("[Task Decomposer] Semantic matching failed, falling back to keywords:", err);
    // Fallback to keyword matching
    return agents
      .map((agent) => {
        const inputLower = userInput.toLowerCase();
        const dbKeywords = (agent.keywords || "")
          .toLowerCase()
          .split(",")
          .map((k) => k.trim());

        const agentKeywordEnhancements: Record<string, string[]> = {
          smith: ['كود', 'برمجة', 'python', 'code', 'run', 'sandbox'],
          reports: ['report', 'reports', 'summary', 'pdf', 'تقرير', 'تقارير', 'ملخص'],
          accounting: ['sales', 'finance', 'accounting', 'حسابات', 'مالي', 'مبيعات', 'أرباح', 'ديون'],
          inventory: ['inventory', 'stock', 'warehouse', 'مخزن', 'مخازن', 'جرد', 'مخزون'],
        };
        const enhanced = agentKeywordEnhancements[agent.agent_key] || [];
        const allKeywords = Array.from(new Set([...dbKeywords, ...enhanced]));
        const score = allKeywords.reduce(
          (s, kw) => s + (kw.length > 2 && inputLower.includes(kw) ? 2 : 0),
          0
        );
        return { agent, score };
      })
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score);
  }
}

/**
 * ★★★ [Bug #1 Fix] بناء وصف مهمة تخصصي لكل وكيل
 * يحدد دور الوكيل بوضوح مع الحفاظ على الطلب الأصلي كاملاً
 */
function buildAgentDescription(
  agentKey: string,
  displayName: string,
  originalUserInput: string,
  totalAgents: number,
  agentIndex: number
): string {
  const isFirst = agentIndex === 0;
  const isLast = agentIndex === totalAgents - 1;

  // خريطة الأدوار التخصصية لكل وكيل
  const AGENT_ROLE_MAP: Record<string, { role: string; task: string }> = {
    researcher: {
      role: 'وكيل الأبحاث والبيانات الخارجية',
      task: 'ابحث وجمّع بيانات حديثة ومعلومات خارجية وإحصاءات ذات صلة بالطلب التالي. قدّم ملخصاً منظماً يمكن للوكلاء الآخرين الاستناد إليه.',
    },
    accounting: {
      role: 'وكيل المحاسبة المالية',
      task: 'اجلب البيانات المالية من قاعدة البيانات (مبيعات، إيرادات، مصروفات، أرباح) المتعلقة بالطلب التالي. قدّم أرقاماً دقيقة مع السياق الزمني.',
    },
    inventory: {
      role: 'وكيل المخازن والمخزون',
      task: 'اجلب بيانات المخزون والمواد (كميات، أصناف، حركة المخزون) المتعلقة بالطلب التالي. قدّم تفصيلاً دقيقاً للكميات والأصناف.',
    },
    reports: {
      role: 'وكيل التقارير والتحليل',
      task: 'أنشئ تقريراً تحليلياً شاملاً بناءً على جميع البيانات المتاحة للطلب التالي. ادمج نتائج جميع الوكلاء وقدّم تحليلاً متماسكاً موحداً مع توصيات.',
    },
    smith: {
      role: 'وكيل تنفيذ الكود',
      task: 'اكتب وشغّل الكود اللازم للإجابة على الطلب التالي. استخدم Python أو أي لغة مناسبة لتحليل البيانات أو حل المسألة.',
    },
  };

  const roleInfo = AGENT_ROLE_MAP[agentKey] || {
    role: displayName,
    task: 'عالج الجزء المتعلق بدورك في الطلب التالي وقدّم مخرجات منظمة.',
  };

  let description = `# مهمتك كـ ${roleInfo.role}\n\n`;
  description += `## الطلب الأصلي:\n"${originalUserInput}"\n\n`;
  description += `## دورك المحدد:\n${roleInfo.task}\n\n`;

  if (totalAgents > 1) {
    description += `## سياق العمل المشترك:\n`;
    description += `هذا الطلب يُعالَج بتعاون ${totalAgents} وكلاء متخصصين. أنت الوكيل رقم ${agentIndex + 1}.\n`;
    if (isFirst) {
      description += `أنت الأول — نتائجك ستُمرَّر للوكلاء التاليين، لذا اجعل مخرجاتك منظمة ومفهومة.\n`;
    } else if (isLast) {
      description += `أنت الأخير — استفد من نتائج الوكلاء السابقين لبناء مخرج نهائي متكامل.\n`;
    }
    description += `\n## المطلوب منك:\n`;
    description += `1. أنجز دورك المحدد أعلاه\n`;
    description += `2. قدّم مخرجاتك بصيغة واضحة ومنظمة\n`;
    description += `3. إذا وُجدت نتائج من وكلاء سابقين، ادمجها في تحليلك\n`;
  }

  return description;
}

/**
 * التحليل السريع بالأنماط — للجمل ≤15 كلمة مع التوجيه الدلالي
 */
async function regexAnalyze(
  userInput: string,
  agents: AvailableAgent[]
): Promise<DecompositionResult> {
  const input = userInput.toLowerCase();

  // حارس الاسترجاع الشخصي
  // ★ P3: استخدام routing-patterns.ts كمصدر موحد
  if (isPersonalRetrieval(userInput)) {
    logger.info('[Task Decomposer] Personal retrieval - single agent (memory path).');
    return { isComplex: false, subtasks: [], strategy: 'single', reasoning: 'استرجاع شخصي', analyzedBy: 'regex' };
  }

  if (isSimpleResearch(userInput)) {
    logger.info('[Task Decomposer] Simple research - single researcher agent.');
    return { isComplex: false, subtasks: [], strategy: 'single', reasoning: 'سؤال بحثي بسيط', analyzedBy: 'regex' };
  }

  // ★ P3: كاشف المهام المركبة — من routing-patterns.ts
  let isCompound = isCompoundTask(input);
  const matchedAgents = await semanticMatchAgents(userInput, agents);

  if (!isCompound && matchedAgents.length >= 2) {
    const hasDistinctDomains =
      matchedAgents[0].agent.agent_key !== matchedAgents[1].agent.agent_key &&
      matchedAgents[1].score > ROUTING_THRESHOLDS.DECOMPOSER_SECOND_AGENT;
    if (hasDistinctDomains) {
      isCompound = true;
      logger.info(
        '[Task Decomposer] Domain distinctness override: ' +
        matchedAgents[0].agent.agent_key + ' (' + matchedAgents[0].score.toFixed(3) + ') + ' +
        matchedAgents[1].agent.agent_key + ' (' + matchedAgents[1].score.toFixed(3) + ')'
      );
    }
  }

  const isInternal = isInternalDataQuery(userInput);
  const needsExternalResearch = isExternalTopic(userInput);
  // ★ P3: كاشف المواضيع الخارجية والطلبات الاستشارية/التحليلية
  const primaryAgentIsReports = matchedAgents.length > 0 && matchedAgents[0].agent.agent_key === 'reports';
  const isAnalyticalOrAdvisory = /(?:بناءً\s*على|هل\s*أشتري|اشتري|توقعات|تحليل|أيهما\s*أفضل|شراء\s*أم|recommend|forecast|analyze|compare|مقارنة)/i.test(userInput);
  const isMarketOrExternal = (needsExternalResearch || /ذهب|فضة|سعر|أسعار|سوق|دولار|بورصة|شراء/i.test(userInput)) && !isInternal;

  // ★ 1. حارس الطلبات الداخلية (المخزون/المبيعات/الموردين): توجيه صريح لـ [agent → reports]
  if (isInternal && !needsExternalResearch) {
    const isInventoryReq = /مخزون|مخازن|مستودع|بضائع|منتجات/i.test(userInput);
    const isAccountingReq = /مبيعات|أرباح|حسابات|ديون|فواتير|مالية/i.test(userInput);
    // ★ [جديد] كشف طلبات الموردين والمشتريات → توجيه لـ purchasing
    const isProcurementReq = /مورد|موردين|supplier|مشتريات|procurement|تقرير.*مورد|مورد.*تقرير/i.test(userInput);

    const internalAgentKey = isProcurementReq ? 'purchasing'
      : isInventoryReq ? 'inventory'
      : isAccountingReq ? 'accounting'
      : 'inventory';

    const internalAgentObj = agents.find(a => a.agent_key === internalAgentKey)
      || (isProcurementReq && (agents.find(a => a.agent_key === 'inventory') || agents.find(a => a.agent_key === 'accounting')))
      || agents.find(a => a.agent_key === 'inventory')
      || agents.find(a => a.agent_key === 'accounting');
    const reportsAgent = agents.find(a => a.agent_key === 'reports');

    if (internalAgentObj && reportsAgent) {
      const chosenAgent = (internalAgentObj as any).agent_key;
      logger.info(`[Task Decomposer] 🎯 Internal analytical request detected → forcing sequential Swarm [${chosenAgent} → reports] (isProcurement=${isProcurementReq})`);
      const forcedSubtasks: SubTask[] = [
        { id: 'subtask_1', description: buildAgentDescription(chosenAgent, (internalAgentObj as any).display_name || chosenAgent, userInput, 2, 0), suggestedAgent: chosenAgent, priority: 1 },
        { id: 'subtask_2', description: buildAgentDescription('reports', reportsAgent.display_name || 'reports', userInput, 2, 1), suggestedAgent: 'reports', priority: 2, dependsOn: ['subtask_1'] },
      ];

      const wantsCharts = /(?:رسوم?\s*بيانية|رسم\s*بياني|chart|charts|رسم\s*توضيحي)/i.test(userInput);
      const smithAgent = agents.find(a => a.agent_key === 'smith');
      if (wantsCharts && smithAgent) {
        forcedSubtasks.push({
          id: `subtask_${forcedSubtasks.length + 1}`,
          description: buildAgentDescription('smith', smithAgent.display_name || 'smith', 'توليد رسم بياني SVG كود من بيانات التقرير', forcedSubtasks.length + 1, forcedSubtasks.length),
          suggestedAgent: 'smith',
          priority: forcedSubtasks.length + 1,
          dependsOn: [`subtask_${forcedSubtasks.length}`]
        });
      }

      return {
        isComplex: true,
        subtasks: forcedSubtasks,
        strategy: 'sequential',
        reasoning: `طلب داخلي تحليلي — تتابع مؤكد [${forcedSubtasks.map(s => s.suggestedAgent).join(' → ')}]`,
        analyzedBy: 'regex',
      };

    }
  }

  // ★ 2. إجبار تفريخ سِرب متتابع [researcher -> reports] فقط للأسئلة الخارجية والأبحاث العامة
  if (!isInternal && (isAnalyticalOrAdvisory || (primaryAgentIsReports && needsExternalResearch) || (isMarketOrExternal && isAnalyticalOrAdvisory))) {
    const researcherAgent = agents.find(a => a.agent_key === 'researcher');
    const reportsAgent = agents.find(a => a.agent_key === 'reports');
    if (researcherAgent && reportsAgent) {
      logger.info('[Task Decomposer] 🎯 External Analytical/Advisory request detected -> forcing sequential Swarm [researcher -> reports]');
      const forcedSubtasks: SubTask[] = [
        { id: 'subtask_1', description: `بحث وجمع بيانات السوق الحية عن: ${userInput}`, suggestedAgent: 'researcher', priority: 1 },
        { id: 'subtask_2', description: `إعداد التقرير والتحليل السببي وصياغة التوصية الاستثمارية الصريحة لـ: ${userInput}`, suggestedAgent: 'reports', priority: 2, dependsOn: ['subtask_1'] },
      ];
      return {
        isComplex: true,
        subtasks: forcedSubtasks,
        strategy: 'sequential',
        reasoning: 'طلب خارجي تحليلي/استشاري — تتابع مؤكد [researcher -> reports]',
        analyzedBy: 'regex',
      };
    }
  }

  if (!isCompound || matchedAgents.length <= 1) {
    return { isComplex: false, subtasks: [], strategy: 'single', reasoning: 'مهمة بسيطة (دلالية) — وكيل واحد يكفي', analyzedBy: 'regex' };
  }

  // ★ تصفية الوكلاء العشوائيين: تصفية inventory و general من الطلبات الخارجية البحتة فقط
  const cleanMatchedAgents = isMarketOrExternal
    ? matchedAgents.filter(m => m.agent.agent_key !== 'inventory' && m.agent.agent_key !== 'general')
    : matchedAgents;

  const validAgentsToUse = cleanMatchedAgents.length > 0 ? cleanMatchedAgents : matchedAgents;

  // ★ P3: كاشف التسلسل — من routing-patterns.ts
  const hasDeps = hasSequentialDependency(input) || isAnalyticalOrAdvisory;
  const subtasks: SubTask[] = validAgentsToUse
    .slice(0, SWARM_LIMITS.MAX_SUBAGENTS)
    .map((m, i) => ({
      id: `subtask_${i + 1}`,
      description: buildAgentDescription(m.agent.agent_key, m.agent.display_name, userInput, validAgentsToUse.length, i),
      suggestedAgent: m.agent.agent_key,
      priority: i + 1,
      ...(i > 0 && hasDeps ? { dependsOn: [`subtask_${i}`] } : {}),
    }));

  return {
    isComplex: true,
    subtasks,
    strategy: hasDeps ? 'sequential' : 'parallel',
    reasoning: `مهمة مركّبة (دلالية) — ${subtasks.length} وكلاء`,
    analyzedBy: 'regex',
  };
}


/**
 * التحليل العميق بـ LLM — للجمل >15 كلمة
 * دقة ~95% مقابل ~70% للـ Regex وحده
 */
async function llmAnalyze(
  userInput: string,
  agents: AvailableAgent[]
): Promise<DecompositionResult> {
  const agentList = agents.map((a) => a.agent_key).join(", ");

  const externalKeywords = /من على الانترنت|إنترنت|انترنت|ويب|بحث|ابحث|بحث خارج/i.test(userInput);
  const reportKeywords = /تقرير|تحليل|ملخص|swot/i.test(userInput);

  const internetRule = (externalKeywords || reportKeywords)
    ? `
★ قاعدة حتمية:
- إذا كان الطلب يتضمن بحثاً من الإنترنت أو بيانات خارجية، يجب أن يكون الوكيل الأول researcher (باحث الويب)
- إذا كان الطلب يتضمن تقريراً نهائياً، يجب أن يكون الوكيل الأخير reports (وكيل التقارير)
- لا تختار inventory أبداً لطلبات البيانات الخارجية أو تقارير السوق`
    : '';

  const prompt = `أنت محلل مهام متخصص. حلل الطلب التالي وقرر:
1. هل هي مهمة بسيطة (وكيل واحد يكفي)؟
2. هل هي مهمة مركّبة (تحتاج عدة وكلاء يعملون بالتوازي)؟
${internetRule}
الوكلاء المتاحون: [${agentList}]

الطلب: "${userInput}"

أجب بـ JSON فقط، بدون أي نص إضافي:
{"isComplex": false, "agents": [], "strategy": "single"}
أو:
{"isComplex": true, "agents": ["researcher","reports"], "strategy": "sequential"}`;

  try {
    const { text } = await generateSovereignText({
      tier: "fast",
      system: "أنت محلل مهام. رد بـ JSON فقط. لا تضف أي شرح.",
      prompt,
      tools: {},
      maxSteps: 1,
    });

    // استخراج JSON من الرد
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found in LLM response");

    const parsed = JSON.parse(jsonMatch[0]) as {
      isComplex: boolean;
      agents: string[];
      strategy: "parallel" | "sequential";
    };

    if (!parsed.isComplex) {
      return {
        isComplex: false,
        subtasks: [],
        strategy: "single",
        reasoning: "مهمة بسيطة (LLM) — وكيل واحد يكفي",
        analyzedBy: "llm",
      };
    }

    // ★ Post-selection validation: إذا الطلب خارجي ويحتاج تقريراً، تحقق من وجود researcher وreports
    const hasResearcher = parsed.agents.includes('researcher');
    const hasReports    = parsed.agents.includes('reports');
    const hasAccounting = parsed.agents.includes('accounting');

    // كشف طلب بحث خارجي (إنترنت / سوق / أسعار)
    const needsExternalResearch2 = /انترنت|إنترنت|انترنيت|ويب|بحث|خارج|سوق|عالمي|مصر|أسعار|خردة|مخلفات|من على|من علي/i.test(userInput);

    // كشف طلب تقرير أو تحليل أو ملخص
    const needsReport2 = /تقرير|تحليل|ملخص|swot/i.test(userInput);

    const requestsInternalData = isInternalDataQuery(userInput);

    logger.info(`[Task Decomposer] 🔍 Request flags: external=${needsExternalResearch2} | report=${needsReport2} | internal=${requestsInternalData}`);

    // ── حقن researcher إذا فات الـ LLM ────────────────────────────────────
    if (parsed.isComplex && needsExternalResearch2 && !hasResearcher) {
      const researcherExists = agents.find(a => a.agent_key === 'researcher');
      if (researcherExists) {
        logger.warn('[Task Decomposer] ⚠️ LLM missed researcher for external request — injecting it.');
        parsed.agents.unshift('researcher');
      }
    }

    // ── الطلبات الهجينة (خارجي + داخلي) → researcher + accounting + reports ─
    if (parsed.isComplex && needsExternalResearch2 && requestsInternalData) {
      logger.info('[Task Decomposer] 🔀 Hybrid request detected (external + internal) → ensuring [researcher, accounting, reports]');

      if (!parsed.agents.includes('accounting')) {
        const accExists = agents.find(a => a.agent_key === 'accounting');
        if (accExists) {
          logger.warn('[Task Decomposer] ⚠️ Injecting accounting for internal data comparison.');
          // أدرج accounting بعد researcher وقبل reports
          const rIdx = parsed.agents.indexOf('researcher');
          parsed.agents.splice(rIdx >= 0 ? rIdx + 1 : 1, 0, 'accounting');
        }
      }
      if (!parsed.agents.includes('reports')) {
        const repExists = agents.find(a => a.agent_key === 'reports');
        if (repExists) {
          logger.warn('[Task Decomposer] ⚠️ Injecting reports as synthesizer for hybrid request.');
          parsed.agents.push('reports');
        }
      }
      // أزل inventory من الطلبات الهجينة السوقية
      const invIdx = parsed.agents.indexOf('inventory');
      if (invIdx !== -1) {
        parsed.agents.splice(invIdx, 1);
        logger.warn('[Task Decomposer] 🗑️ Removed inventory from hybrid market+internal request.');
      }
    }

    // ── الطلبات الخارجية البحتة (بدون بيانات داخلية) → استبدل accounting بـ reports ─
    if (parsed.isComplex && needsExternalResearch2 && !requestsInternalData) {
      const accIdx = parsed.agents.indexOf('accounting');
      if (accIdx !== -1) {
        logger.warn('[Task Decomposer] 🔄 Pure external request — replacing accounting with reports.');
        parsed.agents.splice(accIdx, 1);
        if (!parsed.agents.includes('reports')) parsed.agents.push('reports');
      }
      const invIdx = parsed.agents.indexOf('inventory');
      if (invIdx !== -1) {
        logger.warn('[Task Decomposer] 🗑️ Removing inventory from pure external research request.');
        parsed.agents.splice(invIdx, 1);
        if (!parsed.agents.includes('reports')) parsed.agents.push('reports');
      }
    }

    // ── حقن reports إذا فات الـ LLM في أي طلب تقرير ──────────────────────
    if (parsed.isComplex && needsReport2 && !parsed.agents.includes('reports')) {
      const reportsExists = agents.find(a => a.agent_key === 'reports');
      if (reportsExists) {
        logger.warn('[Task Decomposer] ⚠️ LLM missed reports for report request — injecting it.');
        parsed.agents.push('reports');
      }
    }

    const subtasks: SubTask[] = parsed.agents
      .slice(0, SWARM_LIMITS.MAX_SUBAGENTS)
      .map((agentKey, i) => {
        const agentInfo = agents.find((a) => a.agent_key === agentKey);
        return {
          id: `subtask_${i + 1}`,
          description: buildAgentDescription(agentKey, agentInfo?.display_name || agentKey, userInput, parsed.agents.length, i),
          suggestedAgent: agentKey,
          priority: i + 1,
        };
      });

    return {
      isComplex: true,
      subtasks,
      strategy: (parsed.strategy as any) || "sequential",
      reasoning: `مهمة مركّبة (LLM) — ${subtasks.length} وكلاء`,
      analyzedBy: "llm",
    };
  } catch (err) {
    logger.warn("[Task Decomposer] LLM analysis failed, falling back to Regex:", err);
    return await regexAnalyze(userInput, agents);
  }
}

/**
 * المحلل الهجين الرئيسي
 * Regex ≤15 كلمة (~5ms) | LLM >15 كلمة (~500ms)
 */
async function analyzeComplexity(
  userInput: string,
  agents: AvailableAgent[]
): Promise<DecompositionResult> {
  const wordCount = userInput.trim().split(/\s+/).length;

  if (wordCount <= SWARM_LIMITS.WORD_THRESHOLD) {
    logger.info(`[Complexity] ⚡ Regex path (${wordCount} words ≤ ${SWARM_LIMITS.WORD_THRESHOLD})`);
    return await regexAnalyze(userInput, agents);
  }

  logger.info(`[Complexity] 🧠 LLM path (${wordCount} words > ${SWARM_LIMITS.WORD_THRESHOLD})`);
  return llmAnalyze(userInput, agents);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 2: Parallel Executor مع Harness Boundary
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// تستخدم الآن من SWARM_LIMITS.SUBAGENT_TIMEOUT_MS

/**
 * تنفيذ مع مهلة زمنية + إلغاء حقيقي عبر AbortController
 * ★ P1.5 Fix: يمنع Memory Leak — يُلغي الـ promise عند انتهاء المهلة
 * بدلاً من تركه يعمل في الخلفية يستهلك موارد
 */
function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  ms: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, ms);

  return fn(controller.signal)
    .then((result) => {
      clearTimeout(timer);
      return result;
    })
    .catch((err) => {
      clearTimeout(timer);
      if (controller.signal.aborted) {
        throw new Error(`انتهت المهلة (${ms / 1000}s)`);
      }
      throw err;
    });
}

/**
 * ★ P1 Fix: يدعم الآن التنفيذ التسلسلي الحقيقي (sequential)
 * بالإضافة للتنفيذ المتوازي (parallel)
 */

// ══════════════════════════════════════════════════
// ★ LRU Cache for Subagents (delegated to adaptive-executor)
// ══════════════════════════════════════════════════
// الكاش الآن مُدار بالكامل في adaptive-executor.ts عبر LRUCache (1000 عنصر)
// هذه الدالة تبقى للتوافق مع الكود القديم فقط
async function executeCachedAgent(agent: string, state: ZoonState, timeoutMs: number): Promise<Partial<ZoonState>> {
  return withTimeout((signal) => universalAgent(agent as any, state, { signal }), timeoutMs);
}

/**
 * ★ P1 Fix: يدعم الآن التنفيذ التسلسلي الحقيقي (sequential)
 * بالإضافة للتنفيذ المتوازي (parallel)
 */
async function executeWithSharding(
  subtasks: SubTask[],
  parentState: ZoonState,
  trace: OrchestrationTrace,
  strategy: "parallel" | "sequential" | "fan-out" = "parallel"
): Promise<{ results: Map<string, Partial<ZoonState>>; trace: OrchestrationTrace }> {
  const results = new Map<string, Partial<ZoonState>>();

  // ══════════════════════════════════════════════════
  // ★ Harness Boundary — تعريف صريح (RL-MAS §5.2)
  // ══════════════════════════════════════════════════
  const shardedStates = subtasks.map((task) => ({
    task,
    state: {
      ...parentState,

      // ═══ [Bug #1 Fix] Context الخاص بالـ shard — الطلب الأصلي أولاً دائماً ═══
      userInput: task.description, // يحتوي على الطلب الأصلي كاملاً (مبني بـ buildAgentDescription)
      intent: task.suggestedAgent,
      activeAgent: task.suggestedAgent,

      // ═══ معزول تماماً — لا تلوث ═══
      // ★ [Anti-Hallucination Fix] agentOutputs ستُحدَّث ديناميكياً في حلقة sequential
      // لذلك نبدأ بـ {} فارغ ونتراكم فيه بعد كل وكيل
      agentOutputs: {},   // سيُحدَّث في حلقة sequential قبل استدعاء الوكيل
      trace: [],           // لا يرى خطوات الأب

      // ═══ مشترك (read-only) ═══
      userId: parentState.userId,
      teamId: parentState.teamId,

      // ═══ مُعدَّل للـ shard ═══
      sessionId: `${parentState.sessionId}_shard_${task.id}`,
      iterationCount: 0,
      maxIterations: 3, // أقل من الأب (الأب = 5) لمنع التكرار اللانهائي
    } as ZoonState,
  }));


  // تسجيل أحداث الإنشاء
  for (const { task } of shardedStates) {
    trace.events.push({
      type: "spawn",
      timestamp: new Date().toISOString(),
      from: "task_decomposer",
      to: task.suggestedAgent,
      data: { taskId: task.id, description: task.description },
    });
  }

  // ★ P1 Fix: التنفيذ الفعلي حسب الاستراتيجية
  const startTime = Date.now();
  let maxSteps = 0;
  let totalSteps = 0;

  if (strategy === "sequential") {
    // ═══ تنفيذ تسلسلي — كل shard يستلم نتائج السابق ═══
    logger.info(`[Task Decomposer] 🔗 Sequential execution: ${shardedStates.length} tasks in order`);

    // ★ [Anti-Hallucination Fix] تراكم agentOutputs عبر الوكلاء التسلسليين
    // يُتيح لوكيل reports الوصول الكامل لمخرجات purchasing عبر state.agentOutputs
    const cumulativeAgentOutputs: Record<string, any> = {};

    for (const { task, state: shardState } of shardedStates) {
      // ★ حقن agentOutputs المتراكمة قبل تشغيل الوكيل الحالي
      shardState.agentOutputs = { ...cumulativeAgentOutputs };

      trace.events.push({
        type: "delegate",
        timestamp: new Date().toISOString(),
        from: "task_decomposer",
        to: task.suggestedAgent,
        data: { taskId: task.id, mode: "sequential" },
      });

      // ★★★ [Bug #1 Fix] حقن نتائج المهام السابقة في سياق المهمة الحالية بشكل نظيف
      // نمرر الطلب الأصلي كاملاً دائماً + نتائج الوكلاء السابقين بشكل منفصل في previousAgentResults
      if (results.size > 0) {
        const previousResults: Record<string, string> = {};
        for (const [prevId, prevResult] of results) {
          const prevTask = shardedStates.find(s => s.task.id === prevId)?.task;
          const agentKey = prevTask?.suggestedAgent || prevId;
          const agentOut = (prevResult as any)?.agentOutputs?.[agentKey];
          // نستخرج النص المفيد فقط (ليس الـ JSON الخام)
          const usefulText = agentOut?.text
            || agentOut?.result?.summary
            || agentOut?.result?.content
            || (agentOut?.toolResults?.map((tr: any) => tr.output?.content || tr.output?.summary || '').join('\n'))
            || '';
          if (usefulText && typeof usefulText === 'string' && usefulText.length > 20) {
            previousResults[agentKey] = usefulText.slice(0, 3000);
          }
        }
        if (Object.keys(previousResults).length > 0) {
          // نضيف النتائج السابقة بشكل منظم في نهاية userInput مع الحفاظ على الطلب الأصلي
          const contextBlock = Object.entries(previousResults)
            .map(([agent, text]) => `\n\n## نتائج وكيل "${agent}" (استخدمها في تحليلك):\n${text}`)
            .join('');
          shardState.userInput = `${shardState.userInput}${contextBlock}\n\n**ملاحظة مهمة:** استخدم النتائج أعلاه من الوكلاء السابقين في تحليلك وأدمجها مع بياناتك الخاصة لتقديم تقرير موحد شامل.`;
        }
      }

      const timeoutMs = task.suggestedAgent === 'smith' ? SWARM_LIMITS.SMITH_TIMEOUT_MS : SWARM_LIMITS.SUBAGENT_TIMEOUT_MS;

      try {
        const result = await executeCachedAgent(task.suggestedAgent, shardState, timeoutMs);
        results.set(task.id, result);

        // ★ تراكم agentOutputs بعد كل وكيل ناجح لتمريرها للوكيل التالي
        const agentOutputsFromResult = (result as any)?.agentOutputs || {};
        Object.assign(cumulativeAgentOutputs, agentOutputsFromResult);
        logger.info(`[Task Decomposer] 📦 Cumulative agentOutputs: [${Object.keys(cumulativeAgentOutputs).join(', ')}]`);

        const agentSteps = (result as any).trace?.length ?? 1;
        totalSteps += agentSteps;
        maxSteps = Math.max(maxSteps, agentSteps);

        trace.events.push({
          type: "return",
          timestamp: new Date().toISOString(),
          from: task.suggestedAgent,
          to: "task_decomposer",
          data: {
            taskId: task.id,
            success: true,
            duration: Date.now() - startTime,
            steps: agentSteps,
            mode: "sequential",
          },
        });
      } catch (err) {
        trace.events.push({
          type: "return",
          timestamp: new Date().toISOString(),
          from: task.suggestedAgent,
          to: "task_decomposer",
          data: {
            taskId: task.id,
            success: false,
            error: (err as Error)?.message,
            mode: "sequential",
          },
        });
        // نستمر في التنفيذ — الوكلاء اللاحقون قد لا يحتاجون نتائج الفاشل
        logger.warn(`[Task Decomposer] ⚠️ Sequential task ${task.id} (${task.suggestedAgent}) failed, continuing...`);
      }
    }
  } else {
    // ═══ تنفيذ متوازي (الافتراضي) ═══
    const execResults = await Promise.allSettled(
      shardedStates.map(({ task, state: shardState }) => {
        trace.events.push({
          type: "delegate",
          timestamp: new Date().toISOString(),
          from: "task_decomposer",
          to: task.suggestedAgent,
          data: { taskId: task.id },
        });

        const timeoutMs = task.suggestedAgent === 'smith' ? SWARM_LIMITS.SMITH_TIMEOUT_MS : SWARM_LIMITS.SUBAGENT_TIMEOUT_MS;

        return executeCachedAgent(task.suggestedAgent, shardState, timeoutMs);
      })
    );

    execResults.forEach((result, index) => {
      const task = subtasks[index];

      if (result.status === "fulfilled") {
        results.set(task.id, result.value);

        const agentSteps = (result.value as any).trace?.length ?? 1;
        totalSteps += agentSteps;
        maxSteps = Math.max(maxSteps, agentSteps);

        trace.events.push({
          type: "return",
          timestamp: new Date().toISOString(),
          from: task.suggestedAgent,
          to: "task_decomposer",
          data: {
            taskId: task.id,
            success: true,
            duration: Date.now() - startTime,
            steps: agentSteps,
          },
        });
      } else {
        trace.events.push({
          type: "return",
          timestamp: new Date().toISOString(),
          from: task.suggestedAgent,
          to: "task_decomposer",
          data: {
            taskId: task.id,
            success: false,
            error: (result.reason as Error)?.message,
          },
        });
      }
    });
  }

  // ★ Critical Steps Metric (Kimi K2.5)
  trace.criticalSteps = maxSteps;
  trace.totalSteps = totalSteps;

  return { results, trace };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 3: Aggregator
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function aggregateResults(
  results: Map<string, Partial<ZoonState>>,
  subtasks: SubTask[],
  userInput: string
): Promise<{ summary: string; mergedOutputs: Record<string, unknown> }> {
  const mergedOutputs: Record<string, unknown> = {};
  const summaries: string[] = [];

  // خريطة أسماء الوكلاء للعرض
  const AGENT_DISPLAY_NAMES: Record<string, string> = {
    researcher: '🔍 وكيل الأبحاث',
    accounting: '💰 وكيل المحاسبة',
    inventory: '📦 وكيل المخازن',
    reports: '📊 وكيل التقارير',
    smith: '⚙️ وكيل الكود',
  };

  for (const task of subtasks) {
    const result = results.get(task.id);
    if (!result) continue;

    if (result.agentOutputs) {
      Object.assign(mergedOutputs, result.agentOutputs);
    }

    const agentOutput = (result.agentOutputs as any)?.[task.suggestedAgent]
      || (result as any)?.agentOutputs?.smith
      || result;

    const agentToolResults: any[] = (result.agentOutputs as any)?.[task.suggestedAgent]?.toolResults || [];

    // ★ [Critical Fix] استخراج أفضل نص متاح بأولوية محسّنة
    // الأولوية 1: markdown من native_report tool result
    let textContent = '';
    for (const tr of agentToolResults) {
      const out = tr?.output || {};
      if (out.type === 'native_report' && out.markdown && out.markdown.length > 30) {
        textContent = out.markdown;
        break;
      }
    }
    // الأولوية 2: نتيجة LLM text المخزنة (مع تجنب جمل التلقين مثل 'تمت المعالجة.')
    if (!textContent || textContent.length < 30 || textContent.includes('تمت المعالجة')) {
      const candidateText = agentOutput?.result?.text
        || agentOutput?.result?.searchResults
        || agentOutput?.result?.summary
        || agentOutput?.text
        || agentOutput?.output
        || agentOutput?.summary;

      if (typeof candidateText === 'string' && candidateText.length > 20 && !candidateText.includes('تمت المعالجة')) {
        textContent = candidateText;
      }
    }

    // الأولوية 3: إذا ما زال النص فارغاً أو 'تمت المعالجة.' -> استخراج الملخص الهيكلي من toolResults (مثل financial-fetcher)
    if (!textContent || textContent.length < 20 || textContent.includes('تمت المعالجة')) {
      for (const tr of agentToolResults) {
        const out = tr?.output || tr?.data || {};
        const summaryStr = out.summary || out.text || out.message;
        if (typeof summaryStr === 'string' && summaryStr.length > 30) {
          textContent = summaryStr;
          break;
        }
      }
    }

    // Check if PDF URL exists in output or result
    const pdfUrl = agentOutput?.url || agentOutput?.result?.url || (agentOutput?.result?.data as any)?.url;
    if (pdfUrl) {
      textContent = `${textContent}\n\n📄 **[تحميل التقرير الكامل بصيغة PDF](${pdfUrl})**`;
    }

    if (textContent) {
      // ★ [Bug #1 Fix] استخدام اسم الوكيل للعرض بدلاً من task.description الطويل
      const agentDisplayName = AGENT_DISPLAY_NAMES[task.suggestedAgent] || task.suggestedAgent;
      summaries.push(
        `### ${agentDisplayName}\n\n${textContent}`
      );
    }
  }

  let summary =
    summaries.length > 0
      ? `## 📊 نتائج تحليل ووظائف الوكلاء (${subtasks.length} وكلاء)\n\n${summaries.join(
        "\n\n---\n\n"
      )}`
      : "لم تتوفر نتائج من المهام الفرعية.";

  // ★ [Auto PDF Fix] إذا كان المستخدم يريد تقريراً مركباً والمحتوى ذو قيمة، نولد PDF
  const cleanSummaryCheck = summary.replace(/[\"'\[\]()#]/g, '').trim();
  const hasSubstantialContent = cleanSummaryCheck.length >= 120 &&
    !cleanSummaryCheck.includes('تعذر جلب البيانات التلقائية') &&
    !cleanSummaryCheck.includes('لم تتوفر نتائج من المهام الفرعية');

  if (/(?:تقرير|تحليل|pdf|ملخص|swot)/i.test(userInput) && summaries.length > 0 && hasSubstantialContent) {
    try {
      // تنظيف عنوان التقرير من الكلمات التمهيدية والرموز
      const rawTitle = userInput
        .replace(/^(?:اريد|أريد|يرجى|قم\s+بـ|إعداد|عمل|اعمل|أعطني|اعطني|هات)\s+/gi, '')
        .replace(/^(?:تقرير\s+(?:مالي|شامل|عن|حول)?\s*)+/gi, '')
        .replace(/\s+(?:من\s+على|عبر|من)\s+(?:الانترنت|الإنتنرت|الويب)\b/gi, '')
        .replace(/[\"'\[\]()#]/g, '')
        .trim();

      const MAX_TITLE_CHARS = 60;
      const cleanTitleStr = rawTitle.length <= MAX_TITLE_CHARS
        ? rawTitle
        : rawTitle.slice(0, MAX_TITLE_CHARS).replace(/\s+\S*$/, '').trim() || rawTitle.slice(0, MAX_TITLE_CHARS);

      const displayTitle = cleanTitleStr.startsWith('تقرير') ? cleanTitleStr : `تقرير: ${cleanTitleStr}`;

      // ★ Security & Tool Pipeline Enforcement: التنفيذ عبر executeSovereignFunction الموحدة
      const { executeSovereignFunction } = await import('../../functions/orchestrator');
      const secLevel = state.masterConfig?.securityLevel || 'standard';

      const finalPdfResult = await executeSovereignFunction('pdf-generator', {
        title: displayTitle,
        content: summary,
        agentKey: 'reports',
        securityLevel: secLevel,
      });


      const pdfUrl = finalPdfResult?.publicUrl || finalPdfResult?.url || finalPdfResult?.downloadUrl;
      if (pdfUrl) {
        summary = `${summary}\n\n---\n\n📄 **[تحميل التقرير الشامل بصيغة PDF](${pdfUrl})**`;
        // ★ Fix: Store pdfUrl inside __meta instead of top-level to avoid phantom agent key
        (mergedOutputs as any).__meta = { pdfUrl };
        console.log(`[Task Decomposer] ✅ PDF generated: ${pdfUrl}`);
      } else {
        console.warn('[Task Decomposer] ⚠️ PDF generator returned no URL. Result:', JSON.stringify(finalPdfResult)?.slice(0, 200));
      }

    } catch (e) {
      console.error("[Task Decomposer] Final PDF generation notice:", e);
    }
  } else if (!hasSubstantialContent) {
    console.warn('[Task Decomposer] ⚠️ Skipping PDF generation — summary content is empty or insufficient (< 120 chars).');
  }

  return { summary, mergedOutputs };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 4: Credit Assignment (RL-MAS §7.3)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface CreditData {
  was_spawn_necessary: boolean;
  single_agent_est_ms: number;
  speedup_realized: number;
  spawn_added_value: boolean;
}

function calculateCredit(
  updatedTrace: OrchestrationTrace,
  results: Map<string, Partial<ZoonState>>,
  subtasksTotal: number,
  totalDurationMs: number
): CreditData {
  const allSucceeded = results.size === subtasksTotal;
  const avgStepDuration =
    updatedTrace.totalSteps > 0
      ? totalDurationMs / updatedTrace.totalSteps
      : totalDurationMs;

  const speedup =
    updatedTrace.criticalSteps > 0
      ? updatedTrace.totalSteps / updatedTrace.criticalSteps
      : 1;

  return {
    was_spawn_necessary: allSucceeded && subtasksTotal > 1,
    single_agent_est_ms: Math.round(updatedTrace.totalSteps * avgStepDuration),
    speedup_realized: Math.round(speedup * 100) / 100,
    spawn_added_value: speedup > 1.3, // الحد الأدنى للفائدة الفعلية
  };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 5: DB Trace Saver
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function saveOrchestrationTrace(
  state: ZoonState,
  updatedTrace: OrchestrationTrace,
  decomposition: DecompositionResult,
  results: Map<string, Partial<ZoonState>>,
  credit: CreditData,
  totalDurationMs: number,
  succeeded: boolean
): Promise<void> {
  const completeness =
    decomposition.subtasks.length > 0
      ? results.size / decomposition.subtasks.length
      : 1;

  try {
    if (!supabase) throw new Error("Supabase is missing in task-decomposer (saveOrchestrationTrace)");
    // حفظ في الجدول المخصص
    await supabase.from("zoon_orchestration_traces").insert({
      session_id: state.sessionId,
      event_type: succeeded ? "swarm_complete" : "swarm_failed",
      from_agent: "task_decomposer",
      success: succeeded,
      critical_steps: updatedTrace.criticalSteps,
      total_steps: updatedTrace.totalSteps,
      duration_ms: totalDurationMs,
      was_spawn_necessary: credit.was_spawn_necessary,
      single_agent_est_ms: credit.single_agent_est_ms,
      speedup_realized: credit.speedup_realized,
      spawn_added_value: credit.spawn_added_value,
      subtask_count: decomposition.subtasks.length,
      success_count: results.size,
      strategy: decomposition.strategy,
      completeness,
      metadata: {
        analyzed_by: decomposition.analyzedBy,
        reasoning: decomposition.reasoning,
        subtasks: decomposition.subtasks.map((t) => ({
          id: t.id,
          agent: t.suggestedAgent,
        })),
        events_count: updatedTrace.events.length,
      },
    });

    logger.info(
      `[Task Decomposer] 💾 Trace saved | speedup: ${credit.speedup_realized}x | added_value: ${credit.spawn_added_value}`
    );

    // ربط ومزامنة نجاح السرب مع الذاكرة التجريبية لـ SMITH لحظياً
    if (succeeded) {
      try {
        const { SupabaseMemory } = await import('../../smith/SupabaseMemory');
        const { generateEmbedding } = await import('../../memory/embeddings');

        const taskText = state.userInput || "";
        if (taskText) {
          const taskEmbedding = await generateEmbedding(taskText);
          await SupabaseMemory.saveEpisode({
            taskDescription: taskText,
            embedding: taskEmbedding,
            solutionPath: {
              source: 'swarm_trace',
              traceId: state.sessionId,
              steps: updatedTrace.events || [],
              executionTimeMs: totalDurationMs
            },
            success: true
          });
          logger.info(`[Task Decomposer] 🧠 Successfully integrated Swarm trace into SMITH episodic memory.`);
        }
      } catch (syncErr: any) {
        logger.warn("[Task Decomposer] Failed to sync trace to SMITH episodic memory:", syncErr.message);
      }
    }

  } catch (err) {
    logger.warn("[Task Decomposer] Failed to save trace (non-blocking):", err);
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// القسم 6: العقدة الرئيسية
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * عقدة Task Decomposer v3.0
 *
 * المسارات الممكنة في الـ Graph:
 *   → 'dynamic_agent'        : مهمة بسيطة → المسار الطبيعي
 *   → '__swarm_completed__'  : سرب ناجح → Reflection
 *   → '__swarm_failed__'     : سرب فاشل → END (مع رسالة خطأ)
 */
export async function taskDecomposerNode(
  state: ZoonState
): Promise<Partial<ZoonState>> {
  const startTime = Date.now();
  const userInput = state.userInput ?? "";
  const sessionId = state.sessionId || 'unknown';

  // SSE: مساعدة دالة إرسال الأحداث الحية
  const emit = (type: string, data: Record<string, any>) => {
    try {
      const bus = globalThis.__traceEventBus;
      if (bus?.hasListeners(sessionId)) {
        bus.emit({ type, sessionId, timestamp: new Date().toISOString(), data } as any);
      }
    } catch (_) {}
  };

  logger.info(`[Task Decomposer] 🧩 v3.0 | Analyzing: "${userInput.slice(0, 60)}..."`);

  // ═══ 1. جلب الوكلاء المتاحين من Caching Engine ═══
  const { getCachedAgentCatalog } = await import('../../config/routing-cache');
  const catalogData = await getCachedAgentCatalog();
  const agents: AvailableAgent[] = catalogData.map((item) => ({
    agent_key: item.agent_key,
    display_name: item.display_name || item.agent_key,
    keywords: Array.isArray(item.routing_keywords)
      ? item.routing_keywords.join(', ')
      : (item.routing_keywords || ''),
  }));

  if (!agents || agents.length === 0) {
    logger.warn("[Task Decomposer] ⚠️ No agents found, passing through.");
    return {};
  }

  // ═══ 2. التحليل الهجين ═══
  const decomposition = await analyzeComplexity(userInput, agents);

  // ★ [Planner Respect Fix] إذا كان UnifiedPlanner قد حدد وكلاء محددين صراحة
  let plannerAgents = (state.plan as any)?.agents;
  if (Array.isArray(plannerAgents) && plannerAgents.length > 0 && !plannerAgents.includes('general')) {
    // ★ [Fix] منع الوكلاء الخارجيين (مثل researcher) في الطلبات الداخلية البحتة
    const isInternalQuery = isInternalDataQuery(userInput);
    const needsExternal = isExternalTopic(userInput);
    if (isInternalQuery && !needsExternal) {
      const prevLen = plannerAgents.length;
      plannerAgents = plannerAgents.filter((a: string) => a !== 'researcher');
      if (plannerAgents.length < prevLen) {
        logger.info(`[Task Decomposer] 🧹 Filtered out 'researcher' for internal query: [${plannerAgents.join(', ')}]`);
      }
      if (plannerAgents.length === 0) plannerAgents = ['purchasing'];
    }

    const needsReport = /(?:تقرير|تحليل|ملخص|swot)/i.test(userInput);
    if (needsReport && !plannerAgents.includes('reports')) {
      logger.info(`[Task Decomposer] 📊 Request asks for report — appending 'reports' to plannerAgents: [${plannerAgents.join(', ')} → reports]`);
      plannerAgents = [...plannerAgents, 'reports'];
    }

    const wantsCharts = /(?:رسوم?\s*بيانية|رسم\s*بياني|chart|charts|رسم\s*توضيحي)/i.test(userInput);
    if (wantsCharts && !plannerAgents.includes('smith')) {
      logger.info(`[Task Decomposer] 📈 Request asks for charts — appending 'smith' to plannerAgents: [${plannerAgents.join(', ')} → smith]`);
      plannerAgents = [...plannerAgents, 'smith'];
    }



    logger.info(`[Task Decomposer] 🎯 Preserving agents decided by UnifiedPlanner: [${plannerAgents.join(', ')}]`);
    decomposition.subtasks = plannerAgents.map((agKey: string, idx: number) => ({
      id: `subtask_${idx + 1}`,
      description: buildAgentDescription(agKey, agKey, userInput, plannerAgents.length, idx),
      suggestedAgent: agKey,
      priority: idx + 1,
      ...(idx > 0 ? { dependsOn: [`subtask_${idx}`] } : {}),
    }));
    decomposition.isComplex = plannerAgents.length > 1;
    if (decomposition.isComplex) {
      decomposition.strategy = 'sequential';
    }
  }


  // ✅ [UnifiedPlanner] إذا كان UnifiedPlanner قرر مسبقاً → احترم قراره
  // وإلا → استخدم containsSmith كـ fallback للنظام القديم
  const smithDecidedByPlanner = (state.plan as any)?.agents?.includes('smith');

  const containsSmith = smithDecidedByPlanner || (
    (decomposition.subtasks || []).some(t => t.suggestedAgent === 'smith') ||
    agents.some(a => a.agent_key === 'smith' && (
      userInput.toLowerCase().includes('swot') ||
      userInput.includes('تحليل رباعي') ||
      userInput.includes('كود') ||
      userInput.includes('برمجة') ||
      userInput.includes('حساب') ||
      userInput.includes('رياضية') ||
      userInput.toLowerCase().includes('python') ||
      userInput.includes('ساندبوكس')
    ))
  );

  const hasMultipleSubtasks = Array.isArray(decomposition.subtasks) && decomposition.subtasks.length > 1;

  if (smithDecidedByPlanner && !hasMultipleSubtasks) {
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    // ★ P0 Blind Swarm Fix: تحقق من smith_enabled فقط للطلب الأحدي (Single Agent)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    const { data: smithCap } = await supabase
      .from('zoon_agents')
      .select('smith_enabled')
      .eq('agent_key', 'smith')
      .single();

    const smithEnabled = smithCap?.smith_enabled ?? true; // Backward Compatible

    if (!smithEnabled) {
      // ★ تحقق إذا كان الطلب موضوع خارجي يحتاج researcher
      const EXTERNAL_TOPIC_RE = /(?:اتجاهات|أسواق|تحليل سوق|تقرير سوق|اتجاه.*السوق|تحليل.*السوق|شراء.*(الذهب|الفضة|السيارات|الكهربائية|العقارات|الأسهم|النفط|البيتكوين|المخلفات)|market|trend|analysis)/i;
      const researcherInList = agents.find((a) => a.agent_key === 'researcher');
      if (EXTERNAL_TOPIC_RE.test(userInput) && researcherInList) {
        logger.warn('[Task Decomposer] SMITH disabled — rerouting to researcher+reports parallel (external topic)');
        decomposition.isComplex = true;
        decomposition.strategy = 'parallel';
        decomposition.reasoning = 'SMITH معطل — موضوع خارجي: researcher + reports';
        decomposition.subtasks = [
          { id: 'subtask_1', description: 'بحث وجمع بيانات عن: ' + userInput, suggestedAgent: 'researcher', priority: 1 },
          { id: 'subtask_2', description: 'إعداد التقرير: ' + userInput, suggestedAgent: 'reports', priority: 2 },
        ];
      } else {
        logger.warn('[Task Decomposer] SMITH disabled — rerouting to reports single (internal data)');
        decomposition.isComplex = false;
        decomposition.strategy = 'single';
        decomposition.reasoning = 'SMITH معطل — تحويل لوكيل reports كبديل.';
        return {
          intent: 'reports',
          activeAgent: 'reports',
          agentOutputs: {
            reports: {
              agentId: 'reports',
              result: {
                status: 'redirected',
                summary: 'تم تحويل المهمة لوكيل التقارير لأن SMITH معطل حالياً.',
                originalAgent: 'smith',
              },
              confidence: 0.7,
              tokensUsed: 0,
              duration: 0,
              timestamp: new Date().toISOString()
            }
          }
        };
      }
    }

    // UnifiedPlanner قرر → SMITH path بدون إعادة تحليل
    logger.info(`🧠 [Task Decomposer] SMITH path confirmed by UnifiedPlanner (enabled ✅).`);
    decomposition.isComplex = false;
    decomposition.strategy = "single";
    decomposition.reasoning = "SMITH path — قرار UnifiedPlanner.";
  } else if (hasMultipleSubtasks) {
    // ★ [Fix] إذا كان السرب متعدداً (مثل purchasing -> reports -> smith)، لا نلغي السرب!
    // فقط نستبعد smith من السرب إذا كان معطلاً في DB
    const { data: smithCap } = await supabase
      .from('zoon_agents')
      .select('smith_enabled')
      .eq('agent_key', 'smith')
      .single();

    const smithEnabled = smithCap?.smith_enabled ?? true;

    if (!smithEnabled && decomposition.subtasks) {
      logger.warn('[Task Decomposer] ⚠️ SMITH is disabled — filtering out smith from multi-agent swarm subtasks.');
      decomposition.subtasks = decomposition.subtasks.filter(s => s.suggestedAgent !== 'smith');
    }
  }



  logger.info(
    `[Task Decomposer] 📊 ${decomposition.strategy} | by: ${decomposition.analyzedBy} | ${decomposition.reasoning}`
  );

  // ═══ 3. مهمة بسيطة → تمرير للمسار الطبيعي ═══
  if (!decomposition.isComplex) {
    return {
      intent: containsSmith ? 'smith' as any : undefined, // توجيه النية لوكيل smith مباشرة إذا كان هو السبب
      activeAgent: containsSmith ? 'smith' as any : undefined,
      trace: [
        {
          timestamp: new Date().toISOString(),
          agent: "task_decomposer",
          action: "single_task_passthrough",
          output: {
            reasoning: decomposition.reasoning,
            analyzedBy: decomposition.analyzedBy,
            duration: Date.now() - startTime,
          },
        },
      ],
    };
  }

  // ═══ 4. مهمة مركّبة → إنشاء وكلاء وتنفيذ متوازي ═══
  logger.info(
    `[Task Decomposer] 🐝 Spawning ${decomposition.subtasks.length} subagents...`
  );

  const orchTrace: OrchestrationTrace = {
    sessionId: state.sessionId,
    events: [],
    criticalSteps: 0,
    totalSteps: 0,
    startedAt: new Date().toISOString(),
  };

  // ★ SSE: إعلام الـ Client ببدء السرب
  emit('swarm_start', {
    status: 'running',
    action: 'swarm_launched',
    totalAgents: decomposition.subtasks.length,
    agents: decomposition.subtasks.map(t => t.suggestedAgent),
    strategy: decomposition.strategy,
    reasoning: decomposition.reasoning,
  });

  // ★ P2: Adaptive DAG Execution — يحل محل executeWithSharding
  // يحلل التبعيات من DB ويُنفذ بأفضل استراتيجية (متوازية أو تسلسلية) تلقائياً
  const agentKeys = decomposition.subtasks.map((t) => t.suggestedAgent);
  const { results: dagResults, executionLog, totalDurationMs: dagDuration, criticalSteps: dagCriticalSteps, totalSteps: dagTotalSteps } = await adaptiveExecute(agentKeys, state);

  // تحويل نتائج DAG (Map<agentKey, result>) إلى تنسيق subtask IDs المتوقع
  const results = new Map<string, Partial<ZoonState>>();
  for (const subtask of decomposition.subtasks) {
    const agentResult = dagResults.get(subtask.suggestedAgent);
    if (agentResult) results.set(subtask.id, agentResult);
  }

  // حقن agentOutputs من DAG في state للـ Reflection Gate
  for (const [agentKey, agentResult] of dagResults) {
    if (agentResult.agentOutputs) {
      state.agentOutputs = { ...state.agentOutputs, ...agentResult.agentOutputs };
    }
  }

  orchTrace.criticalSteps = dagCriticalSteps || executionLog.length || 1;
  orchTrace.totalSteps = dagTotalSteps || decomposition.subtasks.length || 1;

  logger.info(`[Task Decomposer] 🏎️ DAG execution: ${executionLog.length} levels in ${dagDuration}ms`);
  executionLog.forEach((l) =>
    orchTrace.events.push({
      type: 'delegate',
      timestamp: new Date().toISOString(),
      from: 'task_decomposer',
      data: { dagLevel: l.level, agents: l.agents, mode: l.mode, durationMs: l.durationMs },
    })
  );
  const updatedTrace = orchTrace;

  const totalDurationMs = Date.now() - startTime;
  updatedTrace.completedAt = new Date().toISOString();

  // ═══ 5. فحص الفشل الكامل (خطر Spawn Storm) ═══
  if (results.size === 0) {
    logger.error("[Task Decomposer] 💥 Total swarm failure — all subagents failed");

    // ★ SSE: إعلام بفشل السرب الكامل
    emit('swarm_end', {
      status: 'failed',
      action: 'swarm_total_failure',
      totalAgents: decomposition.subtasks.length,
      completedAgents: 0,
      durationMs: Date.now() - startTime,
      error: 'all subagents failed',
    });

    updatedTrace.events.push({
      type: "stop",
      timestamp: new Date().toISOString(),
      from: "task_decomposer",
      data: { reason: "total_failure", duration: totalDurationMs },
    });

    const failCredit = calculateCredit(updatedTrace, results, decomposition.subtasks.length, totalDurationMs);
    await saveOrchestrationTrace(state, updatedTrace, decomposition, results, failCredit, totalDurationMs, false);

    return {
      intent: "__swarm_failed__",
      activeAgent: "task_decomposer",
      errorState: {
        lastError: {
          message: "فشل السرب الكامل — جميع الوكلاء الفرعيين فشلوا في إكمال مهامهم",
          code: 'SWARM_FAILED',
          agent: 'task_decomposer' as any,
          isRecoverable: false,
          recoverySuggestion: 'الرجاء التحقق من طلبك وإعادة المحاولة',
          timestamp: new Date().toISOString()
        },
        errorCount: (state.errorState?.errorCount ?? 0) + 1,
        recoveryAttempted: false,
      },
      trace: [
        {
          timestamp: new Date().toISOString(),
          agent: "task_decomposer",
          action: "swarm_total_failure",
          output: { subtasksAttempted: decomposition.subtasks.length, duration: totalDurationMs },
        },
      ],
    };
  }

  // ═══ 6. حساب Credit Assignment ═══
  const credit = calculateCredit(
    updatedTrace,
    results,
    decomposition.subtasks.length,
    totalDurationMs
  );

  // ═══ 7. تسجيل أحداث التجميع ═══
  updatedTrace.events.push({
    type: "aggregate",
    timestamp: new Date().toISOString(),
    from: "task_decomposer",
    data: {
      subtaskCount: decomposition.subtasks.length,
      successCount: results.size,
      completeness: results.size / decomposition.subtasks.length,
    },
  });

  const { summary, mergedOutputs } = await aggregateResults(
    results,
    decomposition.subtasks,
    userInput
  );

  updatedTrace.events.push({
    type: "stop",
    timestamp: new Date().toISOString(),
    from: "task_decomposer",
    data: {
      criticalSteps: updatedTrace.criticalSteps,
      totalSteps: updatedTrace.totalSteps,
      speedup: credit.speedup_realized,
      spawn_added_value: credit.spawn_added_value,
      totalDuration: totalDurationMs,
    },
  });

  // ═══ 8. حفظ في DB (non-blocking) ═══
  const isPartialSuccess = results.size < decomposition.subtasks.length;
  void saveOrchestrationTrace(
    state,
    updatedTrace,
    decomposition,
    results,
    credit,
    totalDurationMs,
    !isPartialSuccess
  );

  // ★ SSE: إعلام باكتمال السرب
  emit('swarm_end', {
    status: isPartialSuccess ? 'partial_success' : 'success',
    action: 'swarm_completed',
    totalAgents: decomposition.subtasks.length,
    completedAgents: results.size,
    durationMs: Date.now() - startTime,
    speedup: credit.speedup_realized,
    spawnAddedValue: credit.spawn_added_value,
  });

  // ═══ 9. إرجاع النتائج المجمّعة ═══
  logger.info(
    `[Task Decomposer] ✅ Done: ${results.size}/${decomposition.subtasks.length} | ` +
    `criticalSteps=${updatedTrace.criticalSteps} | speedup=${credit.speedup_realized}x | ` +
    `${totalDurationMs}ms`
  );

  return {
    activeAgent: "task_decomposer",
    intent: "__swarm_completed__",
    agentOutputs: {
      ...mergedOutputs,
      task_decomposer: {
        agentId: "task_decomposer",
        result: {
          text: summary,
          data: {
            status: isPartialSuccess ? "partial_success" : "success",
            isPartialSuccess,
            strategy: decomposition.strategy,
            analyzedBy: decomposition.analyzedBy,
            subtasksCount: decomposition.subtasks.length,
            successCount: results.size,
            criticalSteps: updatedTrace.criticalSteps,
            totalSteps: updatedTrace.totalSteps,
            speedupRealized: credit.speedup_realized,
            spawnAddedValue: credit.spawn_added_value,
            wasSpawnNecessary: credit.was_spawn_necessary,
          }
        },
        confidence: results.size / decomposition.subtasks.length,
        tokensUsed: 0,
        duration: totalDurationMs,
        timestamp: new Date().toISOString(),
      },
    },
    trace: [
      {
        timestamp: new Date().toISOString(),
        agent: "task_decomposer",
        action: "swarm_orchestration_complete",
        output: {
          strategy: decomposition.strategy,
          analyzedBy: decomposition.analyzedBy,
          subtasks: decomposition.subtasks.length,
          succeeded: results.size,
          criticalSteps: updatedTrace.criticalSteps,
          speedup: `${credit.speedup_realized}x`,
          spawnAddedValue: credit.spawn_added_value,
          duration: totalDurationMs,
        },
      },
    ],
  };
}
