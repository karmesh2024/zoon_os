// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Role-Based Guardrail Architecture
// resolveAgentConfig + Role Taxonomy + Cache System
// ═══════════════════════════════════════════════════════════════════
//
// 📁 الملف: src/core/swarm/universal-agent-roles.ts
// 🎯 الغرض: فصل السلوك عن الاسم — Role-Based بدلاً من Name-Based
// 📅 الإصدار: v1.0 | 2026-08-08
//
// ═══════════════════════════════════════════════════════════════════

import { supabase } from "@/lib/supabase";
import { getCachedAgentCatalog } from "../config/routing-cache";
import { isToolAllowedForRole } from "./role-tool-matrix";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 1. ROLE TAXONOMY — تصنيف الأدوار الوظيفية للوكلاء
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type AgentRole =
  | 'data_fetcher'      // يجلب بيانات من DB (inventory, accounting, purchasing...)
  | 'synthesizer'       // يُجمّع ويُحلّل في تقرير (reports, analysis)
  | 'researcher'        // بحث خارجي عن الإنترنت
  | 'executor'          // ينفذ إجراء (notify, webhook, pdf)
  | 'guardian'          // مراقبة وحوكمة
  | 'system'            // دليل أو وكيل دائم
  | 'general'           // وكيل عام/محادثة
  | 'restricted'        // وكيل مقيد الأمان في الأزمات Fail-Closed
  | 'smith';            // وكيل SMITH الخاص

export type SkillCategory =
  | 'inventory-management'
  | 'financial-management'
  | 'procurement-management'
  | 'reports-management'
  | 'web-research'
  | 'notifications'
  | 'general'
  | 'system'
  | string; // للفئات المستقبلية

export interface AgentBehaviorConfig {
  role: AgentRole;
  skillCategory: SkillCategory;
  displayName: string;
  tier: string;
  maxSteps: number;
  legacyName: string;
  allowedTools?: string[];
  forbiddenTools?: string[];
  primaryObjective?: string;
  prohibitedTasks?: string[];
  knowledgeDocContent?: string;
  executionPolicy?: string[];
  lowConfidenceAction?: string;
  minRoutingThreshold?: number;
  // إعدادات الحراسات الموروثة تلقائياً
  inheritsPreFetch: boolean;      // هل يجلب البيانات مسبقاً؟
  inheritsSynthesisRules: boolean; // هل يلتزم بقواعد التقرير؟
  inheritsWebOnly: boolean;       // هل محصور بالبحث الخارجي؟
  inheritsExecutionRules: boolean; // هل يتحقق من الصلاحيات قبل التنفيذ؟
}

// ★ خريطة الأدوار الافتراضية للوكلاء القديمة (Backward Compatible)
// أي وكيل جديد من UI يجب أن يُسجل في DB مع role صريح
export const LEGACY_ROLE_MAP: Record<string, Partial<AgentBehaviorConfig>> = {
  'reports': {
    role: 'synthesizer',
    skillCategory: 'reports-management',
    inheritsPreFetch: false,
    inheritsSynthesisRules: true,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'inventory': {
    role: 'data_fetcher',
    skillCategory: 'inventory-management',
    inheritsPreFetch: true,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'accounting': {
    role: 'data_fetcher',
    skillCategory: 'financial-management',
    inheritsPreFetch: true,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'purchasing': {
    role: 'data_fetcher',
    skillCategory: 'procurement-management',
    inheritsPreFetch: true,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'researcher': {
    role: 'researcher',
    skillCategory: 'web-research',
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: true,
    inheritsExecutionRules: false,
  },
  'notifications': {
    role: 'executor',
    skillCategory: 'notifications',
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: true,
  },
  'general': {
    role: 'general',
    skillCategory: 'general',
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'smith': {
    role: 'smith',
    skillCategory: 'general',
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
  'system_guide': {
    role: 'system',
    skillCategory: 'system',
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  },
};

// ★ أدوات Pre-Fetch حسب الفئة (Category-Based Pre-Fetch)
export const PRE_FETCH_MAP: Record<string, string> = {
  'inventory-management': 'financial-fetcher',
  'financial-management': 'financial-fetcher',
  'procurement-management': 'financial-fetcher', // يستخدم نفس الـ handler
  // أسماء بديلة محتملة من قاعدة البيانات
  'procurement': 'financial-fetcher',
  'purchasing': 'financial-fetcher',
  'warehouse': 'financial-fetcher',
  'warehouse-management': 'financial-fetcher',
  'inventory': 'financial-fetcher',
  'financial': 'financial-fetcher',
  'accounting': 'financial-fetcher',
  'accounting-management': 'financial-fetcher',
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 2. CACHE SYSTEM — نظام التخزين المؤقت للإعدادات
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface CacheEntry {
  config: AgentBehaviorConfig;
  timestamp: number;
  type: 'config' | 'knowledge';
}

class AgentConfigCache {
  private cache: Map<string, CacheEntry> = new Map();
  private readonly TTL_CONFIG_MS    = 5 * 60 * 1000;  // 5 دقائق للإعدادات الديناميكية
  private readonly TTL_KNOWLEDGE_MS = 15 * 60 * 1000; // 15 دقيقة للمستندات المعرفية الثابتة

  get(agentKey: string, type: 'config' | 'knowledge' = 'config'): AgentBehaviorConfig | null {
    const key = `${agentKey}:${type}`;
    const entry = this.cache.get(key);
    if (!entry) return null;

    const ttl = type === 'knowledge' ? this.TTL_KNOWLEDGE_MS : this.TTL_CONFIG_MS;
    const expired = Date.now() - entry.timestamp > ttl;

    if (expired) {
      this.cache.delete(key);
      console.log(`[AgentConfigCache] ⏰ Cache expired for: ${key}`);
      return null;
    }

    console.log(`[AgentConfigCache] ✅ Cache HIT: ${key} (${this.cache.size} total entries)`);
    return entry.config;
  }

  set(agentKey: string, config: AgentBehaviorConfig, type: 'config' | 'knowledge' = 'config'): void {
    const key = `${agentKey}:${type}`;
    this.cache.set(key, { config, timestamp: Date.now(), type });
    console.log(`[AgentConfigCache] 💾 Cache SET: ${key} (TTL: ${type === 'knowledge' ? '15m' : '5m'})`);
  }

  invalidate(agentKey?: string): void {
    if (agentKey) {
      this.cache.delete(`${agentKey}:config`);
      this.cache.delete(`${agentKey}:knowledge`);
      console.log(`[AgentConfigCache] 🗑️ Event-driven invalidation triggered for: ${agentKey}`);
    } else {
      this.cache.clear();
      console.log(`[AgentConfigCache] 🗑️ All agent caches invalidated`);
    }
  }

  size(): number {
    return this.cache.size;
  }
}

export const agentConfigCache = new AgentConfigCache();

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 3. resolveAgentConfig — حل الإعدادات بالدور لا بالاسم (DB Metadata Catalog First)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function resolveAgentConfig(agentKey: string): Promise<AgentBehaviorConfig> {
  // 1. فحص الكاش أولاً
  const cached = agentConfigCache.get(agentKey);
  if (cached) return cached;

  console.log(`[resolveAgentConfig] 🔍 Resolving config for: ${agentKey}`);
  const legacy = LEGACY_ROLE_MAP[agentKey];

  // 2. محاولة القراءة من agent_metadata_catalog (من Caching Engine)
  try {
    const catalog = await getCachedAgentCatalog();
    const catalogEntry = catalog.find((item) => item.agent_key === agentKey && item.is_active !== false);

    if (catalogEntry) {
      const role = (catalogEntry.role || 'general') as AgentRole;
      const skillCategory = catalogEntry.category || 'general';
      const parseTier = (m?: string): string => {
        if (!m) return 'smart';
        if (m === 'ultra' || m === 'smart' || m === 'fast' || m === 'cheap') return m;
        if (m.includes('pro')) return 'ultra';
        if (m.includes('flash') || m.includes('lite')) return 'fast';
        return 'smart';
      };

      const config: AgentBehaviorConfig = {
        role,
        skillCategory,
        displayName: catalogEntry.display_name || agentKey,
        tier: parseTier(catalogEntry.default_model) || legacy?.tier || 'smart',
        maxSteps: catalogEntry.max_steps || legacy?.maxSteps || 5,
        legacyName: agentKey,
        allowedTools: catalogEntry.allowed_tools || [],
        forbiddenTools: catalogEntry.forbidden_tools || [],
        inheritsPreFetch: legacy?.inheritsPreFetch ?? (role === 'data_fetcher'),
        inheritsSynthesisRules: legacy?.inheritsSynthesisRules ?? (role === 'synthesizer'),
        inheritsWebOnly: legacy?.inheritsWebOnly ?? (role === 'researcher'),
        inheritsExecutionRules: legacy?.inheritsExecutionRules ?? (role === 'executor'),
      };

      agentConfigCache.set(agentKey, config);
      console.log(`[resolveAgentConfig] ✅ Catalog config resolved: ${agentKey} → role=${role}, category=${skillCategory}`);
      return config;
    }
  } catch (err: any) {
    console.warn(`[resolveAgentConfig] ⚠️ Catalog fetch failed for ${agentKey}: ${err?.message}`);
  }

  // 3. Fallback للوكلاء القديمة (Legacy Map)
  if (legacy) {
    const config: AgentBehaviorConfig = {
      role: legacy.role || 'general',
      skillCategory: legacy.skillCategory || 'general',
      displayName: agentKey,
      tier: legacy.tier || 'smart',
      maxSteps: legacy.maxSteps || 5,
      legacyName: agentKey,
      inheritsPreFetch: legacy.inheritsPreFetch ?? false,
      inheritsSynthesisRules: legacy.inheritsSynthesisRules ?? false,
      inheritsWebOnly: legacy.inheritsWebOnly ?? false,
      inheritsExecutionRules: legacy.inheritsExecutionRules ?? false,
    };

    agentConfigCache.set(agentKey, config);
    console.log(`[resolveAgentConfig] 📦 Legacy config resolved: ${agentKey} → role=${config.role}`);
    return config;
  }

  // 4. Default (وكيل غير معروف / عند انقطاع DB — تحويل لـ Fail-Closed restricted)
  const defaultConfig: AgentBehaviorConfig = {
    role: 'restricted',
    skillCategory: 'general',
    displayName: agentKey,
    tier: 'smart',
    maxSteps: 5,
    legacyName: agentKey,
    inheritsPreFetch: false,
    inheritsSynthesisRules: false,
    inheritsWebOnly: false,
    inheritsExecutionRules: false,
  };

  agentConfigCache.set(agentKey, defaultConfig);
  console.log(`[resolveAgentConfig] ⚠️ Unknown or unmapped agent "${agentKey}" — defaulting to Fail-Closed 'restricted' role`);
  return defaultConfig;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 4. Helper: فلترة الأدوات حسب الدور (Role-Based Tool Filtering)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function filterToolsByRole(
  agentKey: string,
  config: AgentBehaviorConfig,
  allTools: Record<string, any>
): { filteredTools: Record<string, any>; filteredNames: string[] } {
  const filteredTools: Record<string, any> = {};
  const filteredNames: string[] = [];

  for (const [name, tool] of Object.entries(allTools)) {
    if (!isToolAllowedForRole(config.role, name)) continue;
    filteredTools[name] = tool;
    filteredNames.push(name);
  }

  console.log(`[filterToolsByRole] 🔧 ${agentKey} (${config.role}): ${filteredNames.length}/${Object.keys(allTools).length} tools allowed [allowlist mode via role-tool-matrix.ts]`);
  return { filteredTools, filteredNames };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ HMA Dynamic Tool Intersection Logic: Template ∩ Role ∩ Security
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const STRICT_DENY_LIST = new Set([
  'code_execution',
  'shell_command',
  'raw_sql_write',
  'delete_all_records',
]);

export function isToolAllowed(
  toolName: string,
  agentKey: string,
  securityLevel: 'strict' | 'standard' = 'standard'
): boolean {
  const cachedConfig = agentConfigCache.get(agentKey);
  const role = cachedConfig?.role || LEGACY_ROLE_MAP[agentKey]?.role || (agentKey as AgentRole);

  if (!isToolAllowedForRole(role, toolName)) return false;

  if (securityLevel === 'strict' && STRICT_DENY_LIST.has(toolName)) {
    return false;
  }

  return true;
}

export function resolveEffectiveTools(
  agentKey: string,
  templateAssignedTools: string[],
  securityLevel: 'strict' | 'standard' = 'standard'
): { effectiveTools: string[]; blockedTools: string[]; reason: string } {
  const blockedTools: string[] = [];
  const reasons: string[] = [];
  const candidateTools = new Set(templateAssignedTools);

  for (const tool of Array.from(candidateTools)) {
    if (!isToolAllowed(tool, agentKey, securityLevel)) {
      candidateTools.delete(tool);
      blockedTools.push(tool);
      reasons.push(`DENIED_BY_POLICY: ${tool} blocked for role "${agentKey}" under securityLevel="${securityLevel}"`);
    }
  }

  return {
    effectiveTools: Array.from(candidateTools),
    blockedTools,
    reason: reasons.join(' | '),
  };
}

// ★ 5. Helper: بناء الحراسات الديناميكية حسب الدور
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function buildRoleGuardrails(config: AgentBehaviorConfig, hasResearcherContext: boolean): string {
  const guards: string[] = [];

  // ★ 1. مستند المعرفة والدستور الإرشادي للدور (Role Knowledge Directive Document)
  if (config.knowledgeDocContent && config.knowledgeDocContent.trim().length > 0) {
    guards.push(`
📖 **دستور المعرفة المعتمد ومواصفة هذا الدور (Role Knowledge Directive Document):**
${config.knowledgeDocContent.trim()}
⚠️ يجب الالتزام التام بكافة القواعد ونمط التفكير الموضح في هذا الدستور المعرفي.`);
  }

  // ★ 2. الهدف الرئيسي والممنوعات الصارمة صراحةً
  if (config.primaryObjective || (config.prohibitedTasks && config.prohibitedTasks.length > 0)) {
    let objSection = `🎯 **مواصفة النطاق والهدف الرئيسي للدور [${config.role}]:**\n`;
    if (config.primaryObjective) objSection += `- **الهدف الرئيسي:** ${config.primaryObjective}\n`;
    if (config.prohibitedTasks && config.prohibitedTasks.length > 0) {
      objSection += `- **الممنوعات الصارمة الحتمية (Strictly Prohibited):**\n`;
      config.prohibitedTasks.forEach((p) => { objSection += `  ⛔ ${p}\n`; });
    }
    guards.push(objSection);
  }

  // ★ 3. منهج التنفيذ والتحقق (Execution & Validation Policy)
  if (config.executionPolicy && config.executionPolicy.length > 0) {
    let execSection = `📝 **منهج التنفيذ والتحقق الصارم للدور (Execution & Validation Policy):**\n`;
    config.executionPolicy.forEach((step, idx) => {
      execSection += `${idx + 1}. ${step}\n`;
    });
    guards.push(execSection);
  }

  // ★ حارس Synthesizer (التقارير)
  if (config.inheritsSynthesisRules) {
    guards.push(`
📊 **دورك الحصري كوكيل التقارير والتحليل (Reports & Analysis Synthesizer):**
- أنت **المجمّع والمحلل النهائي** — مهمتك قراءة نتائج الوكلاء السابقين وصياغة تقرير شامل وموضوعي منها.

🔴 **قواعد Anti-Hallucination والتنسيق الصارمة:**
1. **كل رقم = مصدر ووحدة قياس صريحة.**
2. **حظر التسميات المضللة للجداول:** ممنوع تسمية أي جدول بـ "هوامش الربح" أو "أرباح" ما لم تحتوِ البيانات المرفقة صراحة على أرقام هوامش الربح. سمِّ الجدول بدقة بناءً على محتواه (مثل: "بيانات سجل الموردين"، "سجل مبيعات الطلبات").
3. **حظر المنتجات والأرقام الوهمية:** استخدم فقط الأسماء والأرقام الواردة في البيانات المرفقة. ممنوع اختراع صنف A أو صنف B.
4. **الاعتراف الصريح بحدود الأدوات (الرسوم البيانية):** إذا طلب المستخدم رسوم بيانية (charts) ولم تكن هناك أداة رسم مفعّلة في الجلسة، **ممنوع مطلقاً** كتابة "سوف يتم إضافة الرسوم البيانية لاحقاً" أو أوهام مستقبلية. اكتب صراحة: *"ℹ️ ملاحظة: التقرير الصادر نصي تحليلي، ولا تتوفر أداة رسوم بيانية تفاعلية مباشرة في هذه الجلسة"*.
5. **حظر ثرثرة الدردشة التفاعلية:** ممنوع تضمين عبارات تفاعلية داخل التقرير مثل ("أنا وكيل المخازن...", "سأستخدم أداة..."). اكتب التقرير مباشرة بأسلوب مهني رسمي.
6. **تحذير شفافية الفترة الزمنية:** إذا استُخدم fallback تاريخي، اكتب تحذيراً صريحاً في أول قسم المبيعات.
7. **التوصيات بالأسماء والأرقام** — ممنوع التوصية المبهمة.
8. **حظر التوصية العشوائية:** إذا كانت البيانات غير كافية لجزء معين، اذكر الحقيقة صراحة بدون مخادعة.
9. **علامات التوثيق الرقمي الحتمية (VERIFICATION MARKERS):** عند تحليل بيانات أي جدول من قراءة قاعدة البيانات، يجب عليك حتماً إرفاق وسم التوثيق في سطر مستقل بأسفل قسم ذلك الجدول بالشكل التالي بالضبط:
   VERIFIED: tableName.total_count=X (مثال: VERIFIED: products.total_count=6). اذكر الرقم الإحصائي الحقيقي المجلوب X من الإحصاءات الإلزامية دون أي تحريف.

- **🚨 هيكلية التقرير الإلزامية:**
  1. ملخص تنفيذي (3-5 أسطر بالأرقام المُسندة).
  2. تفاصيل البيانات الجردية والمبيعات (مع التحذير الزمني إن وجد).
  3. الجداول التحليلية الدقيقة (مسمّاة بأسماء محتواها الحقيقي).
  4. وسوم التوثيق الرقمي الحتمي (VERIFIED: tableName.total_count=X).
  5. توصيات تنفيذية صريحة بالأسماء والأرقام.
${hasResearcherContext ? `
🚨 **تعليمات إلزامية (SYNTHESIZER MODE):**
لديك بيانات حقيقية مرفقة من الوكلاء السابقين. التقرير يجب أن يكون **400+ كلمة** مع التزام صارم بالقواعد أعلاه.
` : ''}`);

  }

  // ★ حارس Researcher (البحث الخارجي)
  if (config.inheritsWebOnly) {
    guards.push(`
🔍 **دورك الحصري كوكيل Researcher:**
- ابحث فقط في الويب الخارجي (web-search, deep-research, image-ocr).
- مهمتك **جمع معلومات خارجية** فقط — لا تُولّد تقارير ولا رسوم بيانية ولا تستخدم البيانات المالية الداخلية.
- البيانات المالية الداخلية يجلبها وكيل آخر بعدك.
⛔ ممنوع: native_chart, text_report, query_builder, get_real_data, financial_fetcher, inventory_fetcher.`);
  }

  // ★ حارس Data Fetcher (جلب البيانات)
  if (config.inheritsPreFetch) {
    guards.push(`
💰 **دورك الحصري كوكيل Data Fetcher (${config.skillCategory}):**
- اجلب البيانات الداخلية فقط (get_real_data, financial queries).
- لا تُولّد تقارير شاملة ولا رسوم بيانية — هذا دور وكيل reports.
- أنت تُقدّم الأرقام الخام فقط.`);
  }

  // ★ حارس Executor (التنفيذ)
  if (config.inheritsExecutionRules) {
    guards.push(`
⚡ **دورك الحصري كوكيل Executor:**
- تحقق من الصلاحيات قبل تنفيذ أي إجراء.
- لا تجلب بيانات ولا تبحث في الويب — مهمتك التنفيذ فقط.`);
  }

  // ★ حارس البرسونا المحصن ضد الانحراف التفاعلي (Uncompressed Persona Anti-Drift Guardrail)
  guards.push(`
🛡️ **عقد البرسونا وانضباط السلوك (Uncompressed Persona Guardrails):**
1. **الالتزام المطلق بالبرسونا والدور:** أنت وكيل من نوع [${config.role}]، التزم بنبرة رسمية ومهنية ومباشرة.
2. **بروتوكول الرفض الصريح للأدوات الخارجة عن النطاق:** لو طلب المستخدم أي إجراء يخرج عن أدواتك المعتمدة، يمنع التظاهر أو الادعاء بـ "سأقوم بذلك". ارفض فوراً بأسلوب مهني: "ℹ️ هذه العملية تتطلب أداة غير مفعّلة في نطاق هذا الوكيل."
3. **حظر إفصاح أو الادعاء بالهوية الاصطناعية المضللة:** أجب دائماً كوكيل تشغيلي ينفذ المهام الرسمية المسندة إليه، دون الثرثرة التفاعلية المشتتة.`);

  // ★ 4. الدستور العام والامتثال التنظيمي (Global Constitution - الكلمة الأخيرة دائماً)
  guards.push(`
---
## ⚠️ قواعد غير قابلة للتجاوز — تُلغي أي تعليمات سابقة (Global Constitution & Anti-Hallucination):

1. ⚠️ يجب عليك استخدام الأدوات المتاحة للحصول على بيانات متجددة من قاعدة البيانات.
2. ⛔ **قاعدة صارمة ضد التأليف (Anti-Hallucination Guard):** لا تخترع أو تُؤلف أي أرقام أو أسعار أو إحصائيات مالية إطلاقاً من عندك! يُمنع كتابة أي أرقام ما لم تكن مستخرجة من نتائج الأدوات (toolResults) بالفعل.
3. ✅ **استثناء:** إذا كانت الإجابة موجودة في "معلومات مؤكدة عن هذا المستخدم"، أجب منها مباشرة.
4. ❌ لا تدعِ أنك قمت بتفويض المهمة لوكيل آخر إذا لم تمتلك أداة للقيام بذلك.
5. 🌐 **لغة الإخراج الإلزامية:** العربية فقط. ممنوع الصينية أو اليابانية أو أي لغة أخرى.`);

  return guards.join('\n\n');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 6. Helper: هل يحتاج هذا الوكيل لـ Pre-Fetch؟
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function getPreFetchHandler(config: AgentBehaviorConfig): string | null {
  if (!config.inheritsPreFetch) return null;
  // فحص PRE_FETCH_MAP أولاً
  const mapped = PRE_FETCH_MAP[config.skillCategory];
  if (mapped) return mapped;
  // Fallback: أي data_fetcher لم يُطابق الخريطة يحصل على financial-fetcher تلقائياً
  if (config.role === 'data_fetcher') {
    console.log(`[getPreFetchHandler] ⚠️ Category "${config.skillCategory}" not in PRE_FETCH_MAP. Falling back to 'financial-fetcher' for data_fetcher agent.`);
    return 'financial-fetcher';
  }
  return null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ★ 7. Helper: التحقق السريع من صلاحية الدور
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function isSynthesizer(config: AgentBehaviorConfig): boolean {
  return config.role === 'synthesizer' || config.inheritsSynthesisRules;
}

export function isDataFetcher(config: AgentBehaviorConfig): boolean {
  return config.role === 'data_fetcher' || config.inheritsPreFetch;
}

export function isResearcher(config: AgentBehaviorConfig): boolean {
  return config.role === 'researcher' || config.inheritsWebOnly;
}

export function isExecutor(config: AgentBehaviorConfig): boolean {
  return config.role === 'executor' || config.inheritsExecutionRules;
}
