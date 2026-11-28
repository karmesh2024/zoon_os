/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Capability Input Validator
 * 📁 src/core/phase2/capability-input-validator.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * يتأكد من مطابقة المدخلات لـ input_schema الخارق للقدرة قبل الربط أو التنفيذ.
 */

import { CapabilityContract } from './capability-contracts';

export interface InputValidationResult {
  isValid: boolean;
  sanitizedInput?: unknown;
  errors: string[];
}

export class CapabilityInputValidator {
  public validate(input: unknown, capability: CapabilityContract): InputValidationResult {
    if (input === null || input === undefined) {
      return {
        isValid: false,
        errors: ['CAPABILITY_INPUT_REQUIRED: Capability input cannot be null or undefined.'],
      };
    }

    // إذا كان المخطط كائن Zod يحتوي على safeParse
    if (
      capability.input_schema &&
      typeof capability.input_schema === 'object' &&
      'safeParse' in (capability.input_schema as any)
    ) {
      const parsed = (capability.input_schema as any).safeParse(input);
      if (!parsed.success) {
        return {
          isValid: false,
          errors: parsed.error.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`),
        };
      }
      return { isValid: true, sanitizedInput: parsed.data, errors: [] };
    }

    return { isValid: true, sanitizedInput: input, errors: [] };
  }
}

export const globalCapabilityInputValidator = new CapabilityInputValidator();
