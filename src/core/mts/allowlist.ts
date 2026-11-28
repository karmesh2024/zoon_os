/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 IR Closed-World Allowlist
 * 📁 src/core/mts/allowlist.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 IR-SSOT-03: هذا الملف لا يعرِّف قائمة عمليات مستقلة.
 * كل التعريفات تأتي من src/core/ir/ir-contract.ts (SSOT الوحيد).
 *
 * هذا الملف يُبقي على اسم isAllowedOperation للتوافق الخلفي مع:
 *   - ir-validator.ts (يستورد isAllowedOperation من هنا)
 *   - test-mts-closure-gate.mjs
 */

import {
  ALLOWED_IR_OPERATIONS,
  FORBIDDEN_IR_OPERATIONS,
  IROperation,
  isAllowedIROperation,
} from '../ir/ir-contract';

// ── Re-exports للتوافق الخلفي ──────────────────────────────────────

/**
 * @deprecated استخدم ALLOWED_IR_OPERATIONS من ir-contract.ts مباشرة
 * يُبقى هنا فقط للتوافق الخلفي
 */
export const CLOSED_WORLD_OPERATIONS: readonly IROperation[] = ALLOWED_IR_OPERATIONS;

export const FORBIDDEN_OPERATIONS_EXAMPLES = FORBIDDEN_IR_OPERATIONS;

/**
 * @deprecated استخدم isAllowedIROperation من ir-contract.ts مباشرة
 * يُبقى هنا فقط للتوافق الخلفي مع ir-validator.ts
 */
export function isAllowedOperation(op: string): op is IROperation {
  return isAllowedIROperation(op);
}

// Re-export المباشر للاستخدام الجديد
export { ALLOWED_IR_OPERATIONS, isAllowedIROperation } from '../ir/ir-contract';
