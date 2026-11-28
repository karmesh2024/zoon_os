/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Execution Plan IR Validator Engine
 * 📁 src/core/ir/ir-validator.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🔒 Closed-World Enforcement:
 * Validates that an ExecutionPlanIR contains ONLY allowed operations (9 total).
 * Rejects plans with forbidden operations (e.g., CALCULATE, VALIDATE).
 */

import { ExecutionPlanIR } from '../mts/contracts';
import { isAllowedOperation } from '../mts/allowlist';

export interface IRValidationResult {
  isValid: boolean;
  errors: string[];
  unsupportedOperations: string[];
}

export function validateExecutionPlanIR(plan: ExecutionPlanIR): IRValidationResult {
  const errors: string[] = [];
  const unsupportedOperations: string[] = [];

  if (!plan || !Array.isArray(plan.nodes) || plan.nodes.length === 0) {
    return {
      isValid: false,
      errors: ['خطة التنفيذ IR فارغة أو لا تحتوي على خطوات (nodes).'],
      unsupportedOperations: []
    };
  }

  for (const node of plan.nodes) {
    if (!isAllowedOperation(node.operation)) {
      unsupportedOperations.push(node.operation);
      errors.push(`العملية [${node.operation}] محظورة وغير مدرجة في قائمة الـ Closed-World IR المعتمدة (9 عمليات).`);
    }

    if (node.operation === 'VALIDATE' as any) {
      errors.push('محظور صارماً: لا يجوز استخدام [VALIDATE] كـ Operation داخل IR. عملية التفتيش هي Governance Layer تسبق التنفيذ.');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    unsupportedOperations
  };
}
