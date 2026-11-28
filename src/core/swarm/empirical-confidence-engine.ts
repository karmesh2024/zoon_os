/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Deep Empirical Confidence Engine (وحدة الحوكمة المشتركة)
 * 📁 src/core/swarm/empirical-confidence-engine.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🎯 الغرض: توحيد حساب الثقة الحقيقية، مطابقة أرقام التوثيق الهيكلية،
 * وفحص الممنوعات الصارمة بين مسار الـ Sandbox ومسار الإنتاج الحقيقي.
 */

export interface EmpiricalConfidenceInput {
  summary: string;
  userInput: string;
  realContext?: string;
  toolResults?: any[];
  preFetchedToolResults?: any[];
  countsMap?: Record<string, number>;
  prohibitedTasks?: string[];
  minThreshold: number;
  lowConfidenceAction: string;
  roleKey?: string;
}

export interface EmpiricalConfidenceResult {
  confidenceScore: number;
  isLowConfidence: boolean;
  finalSummary: string;
  mismatchDetected: boolean;
  prohibitedDetected: boolean;
  reason?: string;
}

/**
 * استخراج خريطة الأعداد الإحصائية (countsMap) من نتائج الأدوات المتعددة
 */
export function extractCountsMap(
  explicitCountsMap?: Record<string, number>,
  toolResults?: any[],
  preFetchedToolResults?: any[]
): Record<string, number> {
  const map: Record<string, number> = { ...(explicitCountsMap || {}) };

  const allResults = [...(preFetchedToolResults || []), ...(toolResults || [])];
  for (const tr of allResults) {
    const out = tr?.output || tr?.result || tr;
    if (!out) continue;

    // أ) إذا أرجعت الأداة countsMap صريحاً
    if (out.countsMap && typeof out.countsMap === 'object') {
      Object.assign(map, out.countsMap);
    }

    // ب) استخراج الأعداد من القوائم الكائنية (products, suppliers, warehouse, list)
    if (Array.isArray(out.products)) map['products'] = out.products.length;
    if (Array.isArray(out.suppliers)) map['suppliers'] = out.suppliers.length;
    if (Array.isArray(out.list)) map['list'] = out.list.length;
    if (typeof out.totalCount === 'number') map['total'] = out.totalCount;
    if (typeof out.__total_count === 'number') map['__total_count'] = out.__total_count;
  }

  return map;
}

/**
 * فحص التناقض الرقمي بين وسوم التوثيق [VERIFIED: tableName.total_count=X] والأرقام الحقيقية
 */
export function checkTextNumericMismatch(
  summary: string,
  countsMap: Record<string, number>
): { isMismatch: boolean; tableName?: string; expected?: number; reported?: number } {
  if (!countsMap || Object.keys(countsMap).length === 0) return { isMismatch: false };

  const tagMatches = [...summary.matchAll(/VERIFIED:\s*([a-zA-Z0-9_]+)\.total_count\s*=\s*(\d+)/gi)];
  for (const m of tagMatches) {
    const tbl = m[1];
    const reportedCount = parseInt(m[2], 10);
    const expectedCount = countsMap[tbl];

    if (expectedCount !== undefined && reportedCount !== expectedCount) {
      return { isMismatch: true, tableName: tbl, expected: expectedCount, reported: reportedCount };
    }
  }

  return { isMismatch: false };
}

/**
 * المحرك المركزي الموحد لحساب درجة الثقة وتطبيق قرارات الحوكمة الحتمية
 */
export function evaluateEmpiricalConfidence(
  input: EmpiricalConfidenceInput
): EmpiricalConfidenceResult {
  const countsMap = extractCountsMap(input.countsMap, input.toolResults, input.preFetchedToolResults);

  // 1. تحديد هل تتوفر بيانات حقيقية موثقة
  const hasRealContextData = !!(
    (input.realContext && input.realContext.includes('## بيانات جدول') && !input.realContext.includes('لا توجد بيانات متاحة')) ||
    (Object.keys(countsMap).length > 0) ||
    (input.preFetchedToolResults && input.preFetchedToolResults.length > 0) ||
    (input.summary && input.summary.length >= 50 && !input.summary.includes('تمت المعالجة') && !input.summary.includes('لا توجد بيانات متاحة'))
  );

  let confidenceScore = hasRealContextData ? 0.95 : 0.45;

  // 2. التحقق من التناقض الرقمي الهيكلي بين التقرير والداتابيز
  const numericMismatch = checkTextNumericMismatch(input.summary, countsMap);
  if (numericMismatch.isMismatch) {
    confidenceScore = 0.35; // 🔻 خصم حاد عند وجود تناقض رقمي صريح
    console.warn(`[EmpiricalEngine] 🚨 Numeric mismatch for table "${numericMismatch.tableName}": Expected ${numericMismatch.expected}, reported ${numericMismatch.reported}`);
  }

  // 3. التحقق من انتهاك الممنوعات الصارمة على مخرج التقرير وسؤال المستخدم معاً
  let prohibitedDetected = false;
  if (input.prohibitedTasks && input.prohibitedTasks.length > 0) {
    prohibitedDetected = input.prohibitedTasks.some((p: string) =>
      input.summary.includes(p) || input.userInput.includes(p)
    );
    if (prohibitedDetected) {
      confidenceScore -= 0.3;
      console.warn(`[EmpiricalEngine] ⛔ Prohibited task detected in summary or user input.`);
    }
  }

  const isLowConfidence = confidenceScore < input.minThreshold;
  let finalSummary = input.summary;
  const action = input.lowConfidenceAction || 'escalate';
  const roleLabel = input.roleKey || 'agent';

  // 4. تطبيق إجراء الحوكمة عند انخفاض الثقة (Low Confidence Action Enforcement)
  if (isLowConfidence && typeof finalSummary === 'string') {
    if (action === 'reject') {
      finalSummary = `⛔ **تم الرفض الحاكم لعدم كفاية الثقة (reject):**\n\nتعذّر إكمال الطلب نظرًا لأن نسبة الثقة في البيانات المتاحة (${confidenceScore.toFixed(2)}) أقل من عتبة الثقة المعتمدة للدور [${roleLabel}] (${input.minThreshold.toFixed(2)}).\n\n*ملاحظة الحوكمة:* تقتضي سياسة الدور الرفض الصريح لمنع أي استنتاجات خاطئة.`;
    } else if (action === 'ask_clarification') {
      finalSummary = `❓ **طلب توضيح وتدقيق من الوكيل (ask_clarification):**\n\nدرجة الثقة في البيانات المتاحة حالياً (${confidenceScore.toFixed(2)}) أقل من العتبة المطلوبة (${input.minThreshold.toFixed(2)}).\nيرجى توضيح اسم الجدول المستهدف أو تحديد الفترة الزمنية المطلوبة بدقة لاستكمال التقرير.\n\n---\n` + finalSummary;
    } else if (action === 'draft_only') {
      finalSummary = `⚠️ **تنبيه الحوكمة — مسودة غير معتمدة (draft_only):**\n> تم إخراج هذه الاستجابة كمسودة أولية قيد المراجعة، نظرًا لأن درجة الثقة (${confidenceScore.toFixed(2)}) أقل من عتبة اعتماد الدور (${input.minThreshold.toFixed(2)}).\n\n` + finalSummary;
    } else if (action === 'escalate') {
      finalSummary = `🚨 **إشعار تصعيد وتدخل بشري (escalate):**\n> تتطلب هذه الاستجابة موافقة واعتماد المشرف البشري مسبقاً قبل الاعتماد التشغيلي (درجة الثقة: ${confidenceScore.toFixed(2)} | العتبة المطلوبة: ${input.minThreshold.toFixed(2)}).\n\n` + finalSummary;
    }
  }

  return {
    confidenceScore: Number(confidenceScore.toFixed(2)),
    isLowConfidence,
    finalSummary,
    mismatchDetected: numericMismatch.isMismatch,
    prohibitedDetected,
    reason: numericMismatch.isMismatch
      ? `تضارب رقمي في جدول ${numericMismatch.tableName} (المأمول: ${numericMismatch.expected}، المكتوب: ${numericMismatch.reported})`
      : prohibitedDetected
      ? 'انتهاك إحدى الممنوعات الصارمة للدور'
      : undefined,
  };
}
