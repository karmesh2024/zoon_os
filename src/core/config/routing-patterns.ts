/**
 * Routing Patterns — Single Source of Truth for Regex
 * ═══════════════════════════════════════════════════════════════
 * المرحلة 3: توحيد جميع أنماط Regex المستخدمة في:
 *   - unified-planner.ts (Fast Path detection)
 *   - task-decomposer.ts (Complexity Analyzer)
 *   - orchestrator.ts (Agent selection)
 *
 * ⚠️ لا تُكرر هذه الأنماط في أي ملف آخر — استورد منها فقط.
 */

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1. حارسات المهام البسيطة (تمنع تفريخ سرب غير ضروري)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** استرجاع شخصي من الذاكرة — وكيل واحد يكفي */
export const PERSONAL_RETRIEVAL_PATTERNS: RegExp[] = [
  /(?:من أنا|من انا|ما اسم[يى]|اسم[يى] ايه|ما هو اسم[يى])/i,
  /(?:صديق[يى] المفضل|صديق[يى]|أفضل صديق|best friend)/i,
  /(?:عائلت[يى]|أهل[يى]|بنات[يى]|أبنائ[يى]|زوجت[يى]|زوج[يى])/i,
  /(?:تفضيلات[يى]|هوايت[يى]|ماذا أحب|what do i love)/i,
  /(?:ماذا تعرف عن[يى]|هل تتذكر[نيى]|تذكر[نيى])/i,
  /(?:who am i|what is my name|my friend|my family|tell me about myself)/i,
];

/** أسئلة بحثية بسيطة — وكيل researcher واحد يكفي */
export const SIMPLE_RESEARCH_PATTERNS: RegExp[] = [
  /(?:سعر|أسعار|price|prices)\s+(?:الذهب|النفط|البيتكوين|الدولار|الفضة|gold|oil|bitcoin)/i,
  /^(?:ما|ماهي|ما هي|ماهو|ما هو|كم سعر|سعر|أسعار)\s+\S+/i,
  /^(?:أخبار|آخر أخبار)\s+/i,
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 2. كاشفات المهام المركّبة (تُشغّل السرب)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** مؤشرات المهام المتعددة داخل طلب واحد */
export const COMPOUND_TASK_PATTERNS: RegExp[] = [
  /(?:[أإآا]ريد|[أإآا]بي|اعطني|جهّز|حضّر|اعرض|عرض|وريني|ابغى|احسب).*(?:\sو\s|\sثم\s|\sبعدها\s|وكمان|وأيضاً|\sمع\s|مقارنة|مقارنتها).*/i,
  /(?:مبيعات|أرباح|حسابات|ديون).*(?:\sو\s|\sمع\s|\sثم\s|مقارنة|مقارنتها).*(?:مخازن|مخزن|مخزون|بضائع|انترنت|الإنترنت|الأنتر نت|سوق)/i,
  /(?:مخازن|مخزن|مخزون|بضائع).*(?:\sو\s|\sمع\s|\sثم\s|مقارنة|مقارنتها).*(?:مبيعات|أرباح|حسابات|ديون)/,
  /(?:أولاً|ثانياً|ثالثاً)/,
  /(?:1\.|2\.|3\.)/,
  /(?:قارن|قارني|مقارنة|مقارنتها).*(?:بين|مع|بـ|من)/i,
  /(?:تقرير شامل|تقرير كامل|ملخص عام|نظرة عامة)/i,
  /\b(?:and|also|as well as|along with|together with|plus)\b.*\b(?:and|also|report|status|level|balance)\b/i,
  /\b(?:sales|inventory|accounting|financial|stock|revenue)\b.*\b(?:and|with|plus)\b.*\b(?:sales|inventory|accounting|financial|stock|revenue)\b/i,
  /\b(?:comprehensive|full|complete|overall|combined|both)\b.*\b(?:report|summary|overview|status|analysis)\b/i,
  /\b(?:compare|comparison|versus|vs)\b.*\b(?:and|with)\b/i,
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 3. أنماط التوجيه للمسار السريع (Fast Path — unified-planner)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** تُشير إلى SMITH (كود/حسابات/sandbox) */
export const SMITH_FAST_PATH_PATTERNS: RegExp[] = [
  /(?:كود|برمجة|ساندبوكس|python|فيبوناتشي|متتالية|معادلة|رياضية)/i,
  /(?:برمج|code|run|sandbox|interpreter|حساب|رياضية)/i,
  /(?:swot|تحليل رباعي)/i,
  /(?:دالة|دوال|وظيفة|function|functions)/i,
];

/** مواضيع خارجية تحتاج researcher + reports */
export const EXTERNAL_TOPIC_PATTERNS: RegExp[] = [
  /(?:اتجاهات|أسواق|تحليل سوق|سوق العالمي|أخبار سوق|تقرير سوق|انترنت|الإنترنت|الأنترا نت)/i,
  /(?:شراء|مبيعات|طلب|سعر|أسعار)\s+(?:الذهب|الفضة|السيارات|العقارات|الأسهم|النفط|البيتكوين|الخردة|المخلفات|الحديد|النحاس)/i,
  /(?:اتجاه|توجه|تحليل|تقرير|مبيعات)\s+(?:السوق|الأسواق|الصناعة|القطاع|الخردة|المخلفات|في مصر)/i,
  /(?:market|trend|analysis|web|internet)\s+(?:gold|silver|oil|real estate|cars|EV|scrap|waste)/i,
];

/** مؤشرات التسلسل (لتحديد sequential vs parallel) */
export const SEQUENTIAL_DEPENDENCY_PATTERNS: RegExp[] = [
  /\bثم\b/,
  /\bبعدها\b/,
  /\bبناءً على\b/,
  /\bبعد أن\b/,
  /\bthen\b/i,
  /\bafter\b/i,
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 4. دوال مساعدة (تستخدم الأنماط الموحدة)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function isPersonalRetrieval(input: string): boolean {
  return PERSONAL_RETRIEVAL_PATTERNS.some((p) => p.test(input));
}

export function isSimpleResearch(input: string): boolean {
  // ★ إذا كان الطلب يحتوي على توجيهات كتابة أو تقرير أو تحليل أو استشارة → ليس بحثاً بسيطاً (يتطلب Swarm)
  const hasWritingOrAnalysis = /(?:واكتب|تقرير|تحليل|ملخص|هل\s*أشتري|أشتري|اشتري|توصية|توقعات|أيهما\s*أفضل|شراء\s*أم|قارن|صاغ|draft|write|report|recommend|forecast)/i.test(input);
  if (hasWritingOrAnalysis) return false;
  return SIMPLE_RESEARCH_PATTERNS.some((p) => p.test(input.trim()));
}
/** أنماط الكلمات والعبارات التي تشير إلى بيانات النظام الداخلية (المخزون، المبيعات، الفواتير) */
export const INTERNAL_DATA_PATTERNS: RegExp[] = [
  /(?:قاعدة\s*(?:بياناتنا|البيانات)|نظامنا|فواتيرنا|بياناتنا\s*الداخلية|مقارنة?ها?\s*ب(?:مبيعاتنا|حجم|بيانات)|شحناتنا|مستودعنا|مخزننا|مخزوننا|مخزون|المخزون|المستودع|المستودعات|لدينا|عندنا|شركتنا|داخلي(?:اً|ة)?|داتابيز|مبيعاتنا|مبيعات)/i,
  // ★ [Procurement Domain] أنماط المشتريات والموردين الداخلية
  /(?:مشتريات?|المشتريات?|طلبات?\s*شراء|أوامر?\s*شراء|موردين?|الموردين?|فواتير?\s*شراء|بضاعة?\s*واردة?|تسعير?\s*(?:داخلي|الموردين?)|بضاعة?\s*(?:لدينا|عندنا|المستودع))/i,
];

export function isInternalDataQuery(input: string): boolean {
  return INTERNAL_DATA_PATTERNS.some((p) => p.test(input));
}

export function isCompoundTask(input: string): boolean {
  const lower = input.toLowerCase();
  return COMPOUND_TASK_PATTERNS.some((p) => p.test(lower));
}

export function isSmithTask(input: string): boolean {
  return SMITH_FAST_PATH_PATTERNS.some((p) => p.test(input));
}

export function isExternalTopic(input: string): boolean {
  const hasExplicitWebKeyword = /(?:انترنت|إنترنت|أنتر نت|ويب|من على|مواقع|سوق عالمي)/i.test(input);
  if (isInternalDataQuery(input) && !hasExplicitWebKeyword) {
    return false;
  }
  return EXTERNAL_TOPIC_PATTERNS.some((p) => p.test(input));
}

export function hasSequentialDependency(input: string): boolean {
  return SEQUENTIAL_DEPENDENCY_PATTERNS.some((p) => p.test(input));
}

/**
 * استخلاص الرسالة الأصلية النظيفة من state.userInput
 * state.userInput قد يحتوي على سياق مُضاف (بيانات وكلاء سابقين، تاريخ جلسة...)
 * نستخرج فقط النص قبل أي فاصل ======= أو سطر فارغ مزدوج
 */
export function extractCleanUserMessage(userInput: string): string {
  if (!userInput) return '';
  // نأخذ النص قبل أول فاصل طويل (======) أو قبل [نتائج الوكلاء السابقين]
  const separators = [
    /={5,}/,
    /\[نتائج الوكلاء/,
    /\[Pipeline Context\]/,
    /---+ (Previous|System|Context)/i,
  ];
  let cleaned = userInput;
  for (const sep of separators) {
    const idx = cleaned.search(sep);
    if (idx > 0) cleaned = cleaned.slice(0, idx);
  }
  return cleaned.trim();
}
