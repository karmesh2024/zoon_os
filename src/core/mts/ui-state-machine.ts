/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 UI State Machine
 * 📁 src/core/mts/ui-state-machine.ts
 *
 * الـ 14 حالة للواجهة كـ State Machine حقيقية.
 * قاعدة صارمة: React Component لا يقرر UIState من منطقه الداخلي.
 * المصدر الوحيد: API Response → uiState field من المحرك.
 * ═══════════════════════════════════════════════════════════════════
 */

// ─────────────────────────────────────────────────────────────────
// UI States
// ─────────────────────────────────────────────────────────────────

export type UIState =
  | 'EMPTY'                   // لا طلب بعد — الحالة الابتدائية
  | 'DISCOVERING'             // المحرك يحلل الطلب
  | 'NEEDS_INPUT'             // الطلب غامض — يتطلب إدخالاً من المستخدم
  | 'VALIDATING'              // المحرك يتحقق من الأدلة والحوكمة
  | 'REQUIRES_CONFIRMATION'   // يحتاج تأكيداً من المستخدم (ASK — سؤال طبيعي)
  | 'BLOCKED'                 // مرفوض بسبب محاولة WRITE أو خروج عن النطاق
  | 'APPROVAL_REQUIRED'       // يحتاج موافقة مسؤول أعلى
  | 'READY'                   // جاهز للتنفيذ (ALLOW)
  | 'RUNNING'                 // قيد التنفيذ
  | 'SUCCEEDED'               // اكتمل بنجاح مع نتائج
  | 'FAILED'                  // خطأ في التنفيذ
  | 'STALE'                   // النتيجة قديمة — البيانات ربما تغيرت
  | 'SCHEMA_CHANGED'          // تغيّر Schema المصدر — يتطلب إعادة تحقق
  | 'SEMANTIC_CHANGED';       // تغيّر تعريف تجاري — يتطلب مراجعة

// ─────────────────────────────────────────────────────────────────
// UI Events
// ─────────────────────────────────────────────────────────────────

export type UIEvent =
  | 'USER_TYPED'              // المستخدم كتب طلباً
  | 'PIPELINE_START'          // بدء معالجة الطلب
  | 'DECISION_ALLOW'          // المحرك أعطى ALLOW
  | 'DECISION_ASK'            // المحرك أعطى ASK (يحتاج سؤالاً)
  | 'DECISION_REFUSE'         // المحرك أعطى REFUSE
  | 'USER_CONFIRMED'          // المستخدم أجاب على سؤال المحرك
  | 'EXECUTION_START'         // المستخدم ضغط "تنفيذ"
  | 'EXECUTION_DONE'          // التنفيذ اكتمل بنتائج
  | 'EXECUTION_ERROR'         // خطأ في التنفيذ
  | 'SCHEMA_DRIFT_DETECTED'   // كُشف انجراف في Schema
  | 'SEMANTIC_DRIFT_DETECTED' // كُشف انجراف في معنى تجاري
  | 'RESULT_STALE'            // النتيجة أصبحت قديمة
  | 'USER_RESET';             // المستخدم طلب الإعادة

// ─────────────────────────────────────────────────────────────────
// Transition Definition
// ─────────────────────────────────────────────────────────────────

export interface UIStateTransition {
  from: UIState;
  event: UIEvent;
  to: UIState;
  /** وصف بلغة أعمال — يُعرض للمستخدم في حالة الحاجة */
  businessReason: string;
}

// ─────────────────────────────────────────────────────────────────
// Transition Table (المصدر الوحيد للحقيقة)
// ─────────────────────────────────────────────────────────────────

const ALL_STATES: UIState[] = [
  'EMPTY', 'DISCOVERING', 'NEEDS_INPUT', 'VALIDATING',
  'REQUIRES_CONFIRMATION', 'BLOCKED', 'APPROVAL_REQUIRED',
  'READY', 'RUNNING', 'SUCCEEDED', 'FAILED', 'STALE',
  'SCHEMA_CHANGED', 'SEMANTIC_CHANGED',
];

export const UI_STATE_TRANSITIONS: UIStateTransition[] = [
  // PIPELINE_START من أي حالة → VALIDATING
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'PIPELINE_START' as UIEvent,
    to: 'VALIDATING' as UIState,
    businessReason: 'جاري تحليل ومعالجة الطلب...',
  })),

  // DECISION_ALLOW من أي حالة → READY
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'DECISION_ALLOW' as UIEvent,
    to: 'READY' as UIState,
    businessReason: 'تم التحقق — الطلب جاهز للتنفيذ.',
  })),

  // DECISION_ASK من أي حالة → REQUIRES_CONFIRMATION
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'DECISION_ASK' as UIEvent,
    to: 'REQUIRES_CONFIRMATION' as UIState,
    businessReason: 'يحتاج Zoon توضيحاً لإكمال معالجة طلبك.',
  })),

  // DECISION_REFUSE من أي حالة → BLOCKED
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'DECISION_REFUSE' as UIEvent,
    to: 'BLOCKED' as UIState,
    businessReason: 'تم رفض الطلب لعدم توافقه مع السياسة المعتمدة.',
  })),

  // USER_RESET من أي حالة → EMPTY
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'USER_RESET' as UIEvent,
    to: 'EMPTY' as UIState,
    businessReason: 'تم إعادة ضبط الواجهة.',
  })),

  // EXECUTION_ERROR من أي حالة → FAILED
  ...ALL_STATES.map((s) => ({
    from: s,
    event: 'EXECUTION_ERROR' as UIEvent,
    to: 'FAILED' as UIState,
    businessReason: 'حدث خطأ أثناء معالجة البيانات.',
  })),

  // الانتقالات الفردية المتبقية
  {
    from: 'EMPTY',
    event: 'USER_TYPED',
    to: 'DISCOVERING',
    businessReason: 'يتم تحليل طلبك...',
  },
  {
    from: 'REQUIRES_CONFIRMATION',
    event: 'USER_CONFIRMED',
    to: 'VALIDATING',
    businessReason: 'شكراً — يتم إعادة التحقق مع معلوماتك الجديدة...',
  },
  {
    from: 'READY',
    event: 'EXECUTION_START',
    to: 'RUNNING',
    businessReason: 'يتم استرداد البيانات...',
  },
  {
    from: 'RUNNING',
    event: 'EXECUTION_DONE',
    to: 'SUCCEEDED',
    businessReason: 'تم استرداد النتائج بنجاح.',
  },
  {
    from: 'SUCCEEDED',
    event: 'RESULT_STALE',
    to: 'STALE',
    businessReason: 'قد تكون البيانات تغيرت منذ آخر تحديث. يُنصح بإعادة التنفيذ.',
  },
  {
    from: 'SUCCEEDED',
    event: 'SCHEMA_DRIFT_DETECTED',
    to: 'SCHEMA_CHANGED',
    businessReason: 'تغيّر هيكل مصدر البيانات. يتطلب مراجعة قبل الاستخدام.',
  },
  {
    from: 'SUCCEEDED',
    event: 'SEMANTIC_DRIFT_DETECTED',
    to: 'SEMANTIC_CHANGED',
    businessReason: 'تغيّر تعريف تجاري مرتبط بهذا التقرير. يتطلب مراجعة.',
  },
];

// ─────────────────────────────────────────────────────────────────
// State Machine Engine (Pure Function — لا side effects)
// ─────────────────────────────────────────────────────────────────

export function transition(
  current: UIState,
  event: UIEvent
): { nextState: UIState; transition: UIStateTransition } | null {
  const match = UI_STATE_TRANSITIONS.find(
    (t) => t.from === current && t.event === event
  );
  if (!match) return null;
  return { nextState: match.to, transition: match };
}

// ─────────────────────────────────────────────────────────────────
// API Decision → UIState Mapper
// (المصدر الوحيد لقرار UIState في الـ UI layer)
// ─────────────────────────────────────────────────────────────────

export type APIDecision = 'ALLOW' | 'ASK' | 'REFUSE';

export function decisionToUIEvent(decision: APIDecision): UIEvent {
  switch (decision) {
    case 'ALLOW':  return 'DECISION_ALLOW';
    case 'ASK':    return 'DECISION_ASK';
    case 'REFUSE': return 'DECISION_REFUSE';
  }
}

// ─────────────────────────────────────────────────────────────────
// Business Labels for Each State
// ─────────────────────────────────────────────────────────────────

export const UI_STATE_LABELS: Record<UIState, {
  label: string;
  description: string;
  showLoader: boolean;
  isTerminal: boolean;
}> = {
  EMPTY:                { label: 'ابدأ بكتابة طلبك', description: '', showLoader: false, isTerminal: false },
  DISCOVERING:          { label: 'جاري تحليل طلبك...', description: 'يقوم Zoon بفهم ما تحتاجه', showLoader: true, isTerminal: false },
  NEEDS_INPUT:          { label: 'نحتاج معلومة', description: 'الطلب يحتاج إدخالاً إضافياً', showLoader: false, isTerminal: false },
  VALIDATING:           { label: 'جاري التحقق...', description: 'التحقق من الأدلة والصلاحيات', showLoader: true, isTerminal: false },
  REQUIRES_CONFIRMATION:{ label: 'نحتاج توضيحاً منك', description: 'أجب على سؤال Zoon لإكمال الطلب', showLoader: false, isTerminal: false },
  BLOCKED:              { label: 'تم رفض الطلب', description: 'الطلب لا يتوافق مع السياسة المعتمدة', showLoader: false, isTerminal: true },
  APPROVAL_REQUIRED:    { label: 'يحتاج موافقة', description: 'هذا الطلب يحتاج موافقة مسؤول مختص', showLoader: false, isTerminal: false },
  READY:                { label: 'جاهز للتنفيذ', description: 'تم التحقق — اضغط "تنفيذ" للمتابعة', showLoader: false, isTerminal: false },
  RUNNING:              { label: 'جاري الاسترداد...', description: 'يتم استرداد البيانات من المصدر', showLoader: true, isTerminal: false },
  SUCCEEDED:            { label: 'تمت العملية بنجاح', description: 'النتائج جاهزة', showLoader: false, isTerminal: true },
  FAILED:               { label: 'حدث خطأ', description: 'تعذّر استرداد البيانات. يُرجى المحاولة مجدداً', showLoader: false, isTerminal: true },
  STALE:                { label: 'النتائج قد تكون قديمة', description: 'البيانات قد تغيرت منذ آخر تحديث', showLoader: false, isTerminal: false },
  SCHEMA_CHANGED:       { label: 'تغيّر مصدر البيانات', description: 'يتطلب مراجعة قبل الاستخدام', showLoader: false, isTerminal: true },
  SEMANTIC_CHANGED:     { label: 'تغيّر تعريف تجاري', description: 'يتطلب مراجعة هذا التقرير', showLoader: false, isTerminal: true },
};
