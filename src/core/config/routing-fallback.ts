// @ts-nocheck
/**
 * Routing Fallback Rules — Hardcoded Resilience Layer
 * ═════════════════════════════════════════════════════
 * قواعد توجيه وكراسات حتمية تُستدعى إذا كانت DB فارغة أو غير متاحة.
 * تضمن عودة النظام للعمل دون توقف.
 */

export interface FallbackRule {
  agent_key: string;
  keywords: string[];
  weight: number;
  match_mode: 'any' | 'all' | 'exact' | 'min_2';
}

export const HARDCODED_FALLBACK_RULES: FallbackRule[] = [
  { agent_key: 'accounting',  keywords: ['مالي', 'مبيعات', 'حسابات', 'إيرادات', 'أرباح', 'مصروفات'], weight: 1.2, match_mode: 'any' },
  { agent_key: 'researcher',  keywords: ['بحث', 'انترنت', 'سوق', 'أسعار', 'عالمياً', 'أخبار'],       weight: 1.0, match_mode: 'any' },
  { agent_key: 'reports',     keywords: ['تقرير', 'تحليل', 'ملخص', 'مقارنة'],                         weight: 1.0, match_mode: 'min_2' },
  { agent_key: 'inventory',   keywords: ['مخزون', 'مستودع', 'بضاعة', 'كميات', 'جرد'],                 weight: 1.2, match_mode: 'any' },
  { agent_key: 'purchasing',  keywords: ['مشتريات', 'موردون', 'شراء', 'عروض أسعار', 'موردين'],        weight: 1.5, match_mode: 'any' },
  { agent_key: 'smith',       keywords: ['كود', 'برمجة', 'احسب', 'python', 'تنفيذ'],                  weight: 1.0, match_mode: 'any' },
  { agent_key: 'system_guide',keywords: ['مساعدة', 'دليل', 'ماذا', 'وكلاء'],                         weight: 0.7, match_mode: 'any' },
];

export const HARDCODED_FALLBACK_CATALOG = [
  {
    agent_key: 'accounting',
    display_name: 'وكيل المحاسبة المالية',
    role: 'data_fetcher',
    maturity_level: 2,
    allowed_tools: ['get_real_data', 'query_builder'],
    forbidden_tools: ['web_search', 'pdf_generator'],
    routing_keywords: ['مالي', 'مبيعات', 'حسابات', 'إيرادات'],
  },
  {
    agent_key: 'researcher',
    display_name: 'وكيل البحث والاستخبارات',
    role: 'researcher',
    maturity_level: 2,
    allowed_tools: ['web_search', 'deep_research', 'get_real_data'],
    forbidden_tools: ['pdf_generator'],
    routing_keywords: ['بحث', 'انترنت', 'سوق', 'أسعار'],
  },
  {
    agent_key: 'reports',
    display_name: 'وكيل التقارير والتحليل',
    role: 'synthesizer',
    maturity_level: 3,
    allowed_tools: ['text_report', 'pdf_generator', 'native_chart'],
    forbidden_tools: ['get_real_data', 'web_search'],
    routing_keywords: ['تقرير', 'تحليل', 'ملخص', 'مقارنة'],
  },
  {
    agent_key: 'inventory',
    display_name: 'وكيل المخزون والمستودعات',
    role: 'data_fetcher',
    maturity_level: 2,
    allowed_tools: ['get_real_data', 'get_inventory'],
    forbidden_tools: ['pdf_generator', 'web_search'],
    routing_keywords: ['مخزون', 'مستودع', 'بضاعة', 'كميات'],
  },
  {
    agent_key: 'purchasing',
    display_name: 'وكيل المشتريات',
    role: 'data_fetcher',
    maturity_level: 2,
    allowed_tools: ['get_real_data'],
    forbidden_tools: ['pdf_generator', 'web_search'],
    routing_keywords: ['مشتريات', 'موردون', 'شراء'],
  },
  {
    agent_key: 'smith',
    display_name: 'SMITH — وكيل الكود والحسابات',
    role: 'executor',
    maturity_level: 4,
    allowed_tools: ['code_execution', 'calculator'],
    forbidden_tools: ['get_real_data', 'web_search'],
    routing_keywords: ['كود', 'برمجة', 'احسب', 'python'],
  },
  {
    agent_key: 'system_guide',
    display_name: 'دليل Zoon OS الذكي',
    role: 'system',
    maturity_level: 1,
    allowed_tools: ['list_agents', 'recommend_agent'],
    forbidden_tools: ['get_real_data', 'web_search'],
    routing_keywords: ['مساعدة', 'دليل', 'وكلاء'],
  },
];
