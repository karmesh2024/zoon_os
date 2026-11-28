/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Intent Classifier Engine (MTS-01)
 * 📁 src/core/semantic/intent-classifier.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Classifies Arabic user query into one of the 3 frozen intents or returns 'UNKNOWN'.
 * Uses deterministic keyword rules first, fallback to structured evaluation.
 */

import { MTS01Intent } from '../mts/contracts';
import { FROZEN_MTS01_INTENTS } from '../mts/intents';
import { normalizeArabicText } from './arabic-normalizer';

export interface IntentClassificationResult {
  intent: MTS01Intent | 'UNKNOWN';
  confidence: number;
  matchedKeywords: string[];
  reason: string;
}

export function classifyIntent(query: string): IntentClassificationResult {
  const norm = normalizeArabicText(query);

  if (!norm) {
    return {
      intent: 'UNKNOWN',
      confidence: 0,
      matchedKeywords: [],
      reason: 'نص الاستعلام فارغ'
    };
  }

  // 1. فحص Intent 03: الموظفون الذين تجاوزوا سياسة التأخير المعتمدة
  const policyKeywords = ['تجاوز', 'مخالف', 'سياسه', 'تعدي', 'حد مسموح', 'مخالفين'];
  const matchedPolicy = policyKeywords.filter(k => norm.includes(k));
  if (matchedPolicy.length >= 1 && (norm.includes('تاخير') || norm.includes('حضور'))) {
    return {
      intent: 'employees_violating_policy',
      confidence: 0.95,
      matchedKeywords: matchedPolicy,
      reason: 'تم رصد كلمات دالة على تجاوز سياسة التأخير المعتمدة'
    };
  }

  // 2. فحص Intent 02: عدد مرات تأخر موظف أو قسم خلال الفترة
  const countKeywords = ['كم مره', 'عدد مرات', 'إجمالي', 'اجمالي', 'مرات تاخير', 'تكرار'];
  const matchedCount = countKeywords.filter(k => norm.includes(k));
  if (matchedCount.length >= 1 && (norm.includes('تاخير') || norm.includes('تاخر'))) {
    return {
      intent: 'employee_lateness_count',
      confidence: 0.92,
      matchedKeywords: matchedCount,
      reason: 'تم رصد استعلام تجميعي وإحصائي لعدد مرات التأخير'
    };
  }

  // 3. فحص Intent 01: الموظفون المتأخرون خلال فترة محددة
  const periodKeywords = ['مين', 'هات', 'عرض', 'قائمه', 'متتاخرين', 'تاخروا', 'الذين تاخروا', 'متأخرين'];
  const matchedPeriod = periodKeywords.filter(k => norm.includes(k));
  if ((matchedPeriod.length >= 1 || norm.includes('تاخير')) && !matchedCount.length && !matchedPolicy.length) {
    return {
      intent: 'late_employees_by_period',
      confidence: 0.88,
      matchedKeywords: matchedPeriod,
      reason: 'تم تصنيف الطلب كقائمة للموظفين المتأخرين خلال فترة'
    };
  }

  return {
    intent: 'UNKNOWN',
    confidence: 0.3,
    matchedKeywords: [],
    reason: 'الاستعلام غير مطابق لأي من الـ 3 Intents المعتمدة لـ MTS-01'
  };
}
