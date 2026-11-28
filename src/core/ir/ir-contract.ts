/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — IR Contract · Single Source of Truth
 * 📁 src/core/ir/ir-contract.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN — IR Contract v1.0
 *
 * هذا الملف هو المصدر الوحيد لتعريف لغة الـ IR في Zoon OS.
 * SSOT INVARIANTS (مفروضة بالاختبارات في Closure Gate):
 *
 *   IR-SSOT-01: IROperation مُعرَّف هنا فقط — لا في contracts.ts ولا في أي ملف آخر
 *   IR-SSOT-02: ALLOWED_IR_OPERATIONS مُعرَّف هنا فقط
 *   IR-SSOT-03: لا يوجد CLOSED_WORLD_OPERATIONS مستقل في أي ملف آخر
 *   IR-SSOT-04: ir-validator + ir-executor + capability-mapper + tests
 *               يستوردون من هذا الملف حصراً
 *
 * يُمنع:
 *   - تعريف IROperation في أي ملف آخر
 *   - إنشاء قائمة عمليات موازية (CLOSED_WORLD_OPERATIONS, VALID_OPS, ...)
 *   - إضافة عملية جديدة هنا بدون RFC معتمد
 */

// ─────────────────────────────────────────────────────────────────
// العمليات التسع المسموحة (Closed-World)
// ─────────────────────────────────────────────────────────────────

export const ALLOWED_IR_OPERATIONS = [
  'SOURCE',
  'FILTER',
  'JOIN',
  'SELECT',
  'AGGREGATE',
  'TEMPORAL_FILTER',
  'SORT',
  'LIMIT',
  'RETURN',
] as const;

/** النوع الوحيد المعتمد لعمليات IR — مشتق مباشرة من ALLOWED_IR_OPERATIONS */
export type IROperation = typeof ALLOWED_IR_OPERATIONS[number];

// ─────────────────────────────────────────────────────────────────
// العمليات المحظورة صراحةً (للتوثيق والاختبار)
// ─────────────────────────────────────────────────────────────────

export const FORBIDDEN_IR_OPERATIONS = [
  'VALIDATE',        // حوكمة — ليست IR Node
  'CALCULATE',       // غير موجود في Closed-World
  'LOOKUP',          // غير موجود
  'SMART_JOIN',      // غير موجود
  'ANALYZE',         // غير موجود
  'GENERATE_REPORT', // غير موجود
  'ARBITRARY_SQL',   // ممنوع صراحة
  'LOOP',            // ممنوع
  'RECURSION',       // ممنوع
  'ARBITRARY_CODE',  // ممنوع
  'DYNAMIC_TOOL_CREATION', // ممنوع
] as const;

export type ForbiddenIROperation = typeof FORBIDDEN_IR_OPERATIONS[number];

// ─────────────────────────────────────────────────────────────────
// دوال التحقق
// ─────────────────────────────────────────────────────────────────

/**
 * يتحقق من أن العملية مسموح بها في Closed-World IR.
 * هذه الدالة هي SSOT لعملية التحقق — مستخدمة في:
 *   - ir-validator.ts
 *   - ir-executor.ts
 *   - capability-mapper (Phase 2)
 *   - test-mts-closure-gate.mjs
 */
export function isAllowedIROperation(op: string): op is IROperation {
  return (ALLOWED_IR_OPERATIONS as readonly string[]).includes(op);
}

/**
 * alias للتوافق الخلفي — يُستورد من allowlist.ts
 * @deprecated استخدم isAllowedIROperation مباشرة من ir-contract.ts
 */
export const isAllowedOperation = isAllowedIROperation;

// ─────────────────────────────────────────────────────────────────
// معلومات الإصدار
// ─────────────────────────────────────────────────────────────────

/** إصدار عقد IR — يُستخدم في DecisionTrace وCapability Compatibility Matrix */
export const IR_CONTRACT_VERSION = '1.0.0' as const;

export const IR_CONTRACT_METADATA = {
  version: IR_CONTRACT_VERSION,
  frozen_at: '2026-08-30',
  allowed_count: ALLOWED_IR_OPERATIONS.length, // يجب أن يكون 9 دائماً
  source_of_truth: 'src/core/ir/ir-contract.ts',
} as const;
