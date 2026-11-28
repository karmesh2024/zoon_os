// @ts-nocheck
/**
 * Routing Configuration — Single Source of Truth
 * ═══════════════════════════════════════════════
 * جميع عتبات التوجيه والكلمات المفتاحية هنا فقط.
 * orchestrator.ts و task-decomposer.ts يستوردان منه.
 */

import type { AgentKey } from '../types/state';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1. الكلمات المفتاحية لكل وكيل (مصدر واحد)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const ROUTING_KEYWORDS: Partial<Record<AgentKey, string[]>> = {
  smith: [
    "كود", "برمجة", "ساندبوكس", "python", "فيبوناتشي", "متتالية",
    "معادلة", "رياضية", "برمج", "code", "run", "sandbox", "interpreter",
    "الحد", "الحدود", "الفرق", "المشترك", "متوالية", "متسلسلة",
    "دالة", "دوال", "وظيفة", "وظائف", "توليد", "انشئ", "انشاء",
    "أنشئ", "إنشاء", "سكتش", "أداة", "ادوات", "أدوات",
    "swot", "tool", "tools", "function", "functions", "create",
  ],
  reports: [
    "report", "reports", "summary", "pdf", "تقرير", "تقارير", "ملخص",
  ],
  accounting: [
    "sales", "finance", "financial", "accounting", "dues", "profits",
    "revenue", "حسابات", "مالي", "مبيعات", "أرباح", "ديون", "مشتريات",
    "purchases", "فواتير", "رأس المال", "رأس", "صافي", "صافي الربح",
    "خسائر", "إيراد", "تمويل", "ربحية", "ميزانية",
  ],
  inventory: [
    "inventory", "stock", "warehouse", "products", "items", "levels",
    "مخزن", "مخازن", "جرد", "أصناف", "كميات", "مخزون", "مشتريات",
    "purchases", "فواتير",
  ],
  notifications: [
    "واتساب", "whatsapp", "رسالة", "رسائل", "إشعار", "إشعارات",
    "تنبيه", "تنبيهات", "إرسال", "أرسل", "أرسلي",
    "notification", "notify", "message", "sms", "بريد", "email", "إخطار",
  ],
  researcher: [
    "ابحث", "بحث", "اجلب", "أحدث", "أخبار", "سعر", "نفط", "سوق",
    "خارجي", "research", "search", "browse", "internet", "web",
    "أسعار", "تحليل السوق",
  ],
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 2. عتبات التوجيه (بدل الأرقام السحرية المبعثرة)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const ROUTING_THRESHOLDS = {
  /** عتبة دلالية — مكتبة صغيرة (< 15 مهارة) */
  SEMANTIC_SMALL_LIB:  0.70,
  /** عتبة دلالية — مكتبة متوسطة (15-30 مهارة) */
  SEMANTIC_MID_LIB:    0.65,
  /** عتبة دلالية — مكتبة كبيرة (> 30 مهارة) */
  SEMANTIC_LARGE_LIB:  0.60,
  /** دلالي قوي — يتجاوز الكلمات المفتاحية */
  SEMANTIC_STRONG:     0.85,
  /** الحد الأدنى لنقاط الكلمات المفتاحية لاعتبارها تطابقاً */
  KEYWORD_MIN_SCORE:   2,
  /**
   * عتبة الوكيل الثاني في task-decomposer
   * 🔧 رُفعت من 0.45 → 0.72 لمنع تفريخ سرب لأسئلة بسيطة.
   * مثال: "ماهي أسعار الذهب" كانت تُنتج 4 وكلاء بسبب أن
   * general/reports/inventory كلهم فوق 0.45.
   * الآن يتطلب تشابهاً دلالياً قوياً جداً (0.72) للوكيل الثاني
   * حتى يُقرر فعلاً أن المهمة تمس نطاقين حقيقيين.
   */
  DECOMPOSER_SECOND_AGENT: 0.72,
  /**
   * الحد الأدنى لتطابق وكيل في task-decomposer
   * 🔧 رُفع من 0.50 → 0.60 لتقليل عدد الوكلاء المرشحين
   */
  DECOMPOSER_MATCH_FLOOR:  0.60,
  /** مكافأة الخبرة على الثقة */
  EXPERIENCE_BOOST:    0.05,
  /** الحد الأدنى لمعدل النجاح لتفعيل مكافأة الخبرة */
  EXPERIENCE_SUCCESS_RATE: 0.70,
  /** عتبة ثقة orchestrator لاعتماد وكيله في unified_planner */
  OVERWRITE_TRUST_CONF: 0.85,
} as const;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 3. حدود الـ Swarm
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const SWARM_LIMITS = {
  /**
   * 🔧 خُفِّض من 4 → 2
   * معظم الأسئلة الحقيقية لا تحتاج أكثر من وكيلين.
   * الحد الأقصى 4 كان يُسبب استنزاف Gemini Quota
   * حتى على الأسئلة البسيطة مثل "ماهي أسعار الذهب".
   */
  MAX_SUBAGENTS:       3,
  SUBAGENT_TIMEOUT_MS: 30_000,
  SMITH_TIMEOUT_MS:    60_000,
  WORD_THRESHOLD:      15,
  /** عتبة الاكتمال لاعتبار السرب ناجحاً (≥ 50% مهام) */
  SUCCESS_COMPLETENESS_THRESHOLD: 0.5,
} as const;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 4. الوكلاء الموثوقة لـ OVERWRITE FIX في unified_planner
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const TRUSTWORTHY_DOMAIN_AGENTS = new Set<AgentKey>([
  'accounting', 'inventory', 'notifications', 'researcher', 'reports', 'purchasing', 'warehouse', 'logistics',
]);
