/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 UI Contracts + DecisionTrace ViewModel
 * 📁 src/core/mts/ui-contracts.ts
 *
 * Single Source of Truth للـ DecisionTrace في طبقة الـ UI.
 * قاعدة صارمة: الـ UI لا يُعيد تعريف DecisionTrace.
 * يستورد من contracts.ts ويُحوّل فقط عبر ViewModel مُختبَر.
 * ═══════════════════════════════════════════════════════════════════
 */

import type {
  DecisionTrace,
  MinimalEvidence,
  MTS01Intent,
} from '@/core/mts/contracts';

// ─────────────────────────────────────────────────────────────────
// Intent → Arabic Business Language Map
// ─────────────────────────────────────────────────────────────────

export const INTENT_BUSINESS_LABEL: Record<MTS01Intent, {
  title: string;
  description: string;
  dataSource: string;
}> = {
  late_employees_by_period: {
    title: 'الموظفون المتأخرون خلال فترة محددة',
    description:
      'عرض قائمة الموظفين الذين سُجّلت لهم حالات تأخير خلال الفترة المطلوبة',
    dataSource: 'سجلات الحضور والانصراف + بيانات الموظفين النشطين',
  },
  employee_lateness_count: {
    title: 'إجمالي مرات التأخير لموظف أو قسم',
    description:
      'حساب وعرض إجمالي حالات التأخير لموظف بعينه أو قسم خلال فترة محددة',
    dataSource: 'سجلات الحضور + سياسة الحضور المعتمدة',
  },
  employees_violating_policy: {
    title: 'الموظفون المخالفون لسياسة الحضور',
    description:
      'تحديد الموظفين الذين تجاوزوا الحد المسموح به في سياسة التأخير المعتمدة',
    dataSource: 'سجلات الحضور + سياسة الحضور + بيانات الموظفين',
  },
};

// ─────────────────────────────────────────────────────────────────
// Evidence Summary Builder (Business Language)
// ─────────────────────────────────────────────────────────────────

export interface EvidenceSummary {
  totalCount: number;
  supportingCount: number;
  contradictingCount: number;
  insufficientCount: number;
  /** بلغة أعمال — لا يذكر "SUPPORTS" أو "CONTRADICTS" */
  businessLabel: string;
  /** مخصص للـ Business View */
  businessItems: { text: string; isPositive: boolean }[];
}

export function buildEvidenceSummary(evidence: MinimalEvidence[]): EvidenceSummary {
  const supporting = evidence.filter((e) => e.direction === 'SUPPORTS');
  const contradicting = evidence.filter((e) => e.direction === 'CONTRADICTS');
  const insufficient = evidence.filter((e) => e.direction === 'INSUFFICIENT');

  const businessItems = evidence.map((e) => ({
    text: e.observed_value || 'دليل متاح',
    isPositive: e.direction === 'SUPPORTS',
  }));

  let businessLabel = '';
  if (contradicting.length > 0) {
    businessLabel = `${contradicting.length} أدلة متعارضة تمنع التنفيذ`;
  } else if (insufficient.length > 0 && supporting.length === 0) {
    businessLabel = 'الأدلة غير كافية لإتمام الطلب';
  } else {
    businessLabel = `${supporting.length} ${supporting.length === 1 ? 'دليل يدعم' : 'أدلة تدعم'} النتيجة`;
  }

  return {
    totalCount: evidence.length,
    supportingCount: supporting.length,
    contradictingCount: contradicting.length,
    insufficientCount: insufficient.length,
    businessLabel,
    businessItems,
  };
}

// ─────────────────────────────────────────────────────────────────
// DecisionTrace → ViewModel (Deterministic + Tested)
// ─────────────────────────────────────────────────────────────────

export interface DecisionTraceViewModel {
  // ── Business View (الطبقة المرئية افتراضياً) ──────────────────

  /** الطلب الأصلي كما كتبه المستخدم */
  rawInput: string;

  /** العنوان التجاري للـ Intent */
  intentTitle: string;

  /** وصف تجاري للعملية */
  intentDescription: string;

  /** وصف مصدر البيانات بلغة أعمال */
  dataSourceLabel: string;

  /** الفترة الزمنية بلغة بشرية */
  periodDisplay: string | null;

  /** طريقة حسم الفترة (حتمي / مقترح) */
  periodResolutionNote: string;

  /** ملخص الأدلة */
  evidenceSummary: EvidenceSummary;

  /** قرار الحوكمة بلغة أعمال */
  decisionLabel: string;

  /** سبب القرار بلغة أعمال (مهم لحالة REFUSE) */
  governanceReason: string;

  /** هل اكتمل التنفيذ؟ */
  executionCompleted: boolean;

  /** عدد السجلات المُستردة */
  resultCount: number | null;

  // ── Technical Details (قابلة للتوسيع — للمختص المصرح له) ──────

  /** الأصل الكامل — لا يُعرض افتراضياً */
  _technical: DecisionTrace;
}

export function buildDecisionTraceViewModel(trace: DecisionTrace): DecisionTraceViewModel {
  const intentConfig = INTENT_BUSINESS_LABEL[trace.intent as MTS01Intent] ?? {
    title: 'طلب بيانات HR',
    description: 'معالجة طلبك',
    dataSource: 'قاعدة بيانات الحضور',
  };

  const evidenceSummary = buildEvidenceSummary(trace.evidence ?? []);

  // تنسيق الفترة الزمنية بصيغة بشرية
  let periodDisplay: string | null = null;
  let periodResolutionNote = '';

  if (trace.temporal_rule?.start && trace.temporal_rule?.end) {
    const start = new Date(trace.temporal_rule.start).toLocaleDateString('ar-SA', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    const end = new Date(trace.temporal_rule.end).toLocaleDateString('ar-SA', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    periodDisplay = `${start} ← ${end}`;
    periodResolutionNote = 'تم تحديد الفترة وفق تقويم الشركة وسياسة الوقت المعتمدة';
  }

  // قرار الحوكمة بلغة أعمال
  const decisionMap: Record<string, string> = {
    ALLOW:  'مسموح — قراءة فقط ✅',
    ASK:    'يحتاج توضيحاً منك ❓',
    REFUSE: 'تم الرفض الحوكمي ⛔',
  };
  const decisionLabel = decisionMap[trace.decision] ?? trace.decision;

  const governanceReason = (() => {
    const reason = trace.governance_result?.reason ?? '';
    if (reason) return reason;
    if (trace.decision === 'ALLOW') return 'تم استيفاء جميع الأدلة والصلاحيات بنجاح.';
    if (trace.decision === 'REFUSE') return 'الطلب لا يتوافق مع السياسة المعتمدة أو الصلاحيات.';
    return 'يحتاج توضيحاً إضافياً لاستكمال المعالجة.';
  })();

  const executionCompleted = !!trace.result;
  const resultCount = trace.result?.row_count ?? null;

  return {
    rawInput: trace.raw_input ?? '',
    intentTitle: intentConfig.title,
    intentDescription: intentConfig.description,
    dataSourceLabel: intentConfig.dataSource,
    periodDisplay,
    periodResolutionNote,
    evidenceSummary,
    decisionLabel,
    governanceReason,
    executionCompleted,
    resultCount,
    _technical: trace,
  };
}

// ─────────────────────────────────────────────────────────────────
// API Response Contract (ما تتوقعه الواجهة من الـ API)
// ─────────────────────────────────────────────────────────────────

export interface MTSDemoAPIResponse {
  decision: 'ALLOW' | 'ASK' | 'REFUSE';
  intent: string;
  trace: DecisionTrace;
  questionBatch?: import('@/core/mts/contracts').QuestionBatch;
  executionResult?: import('@/core/mts/contracts').QueryResult;
  governanceResult?: { reason?: string; allowed: boolean };
}
