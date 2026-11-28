// @ts-nocheck
// src/domains/zoon-os/smith/formula-executor.ts
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// مُنفِّذ Formula JSON DSL — آمن 100% بدون eval أو Sandbox
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface FormulaOperation {
  op: 'add' | 'subtract' | 'multiply' | 'divide' | 'round' | 'percentage';
  inputs: (string | number)[];
  decimals?: number;
}

export interface FormulaDSL {
  type: 'formula';
  name: string;
  description: string;
  variables: string[];
  operations: FormulaOperation[];
}

// ✅ منفذ آمن: لا eval، لا Function constructor، لا Sandbox
export function executeFormulaDSL(
  formula: FormulaDSL,
  data: Record<string, number>
): number {
  // التحقق من توفر كل المتغيرات المطلوبة
  for (const variable of formula.variables) {
    if (!(variable in data)) {
      throw new Error(`[FormulaDSL] Missing variable: "${variable}"`);
    }
  }

  const ops: Record<string, (...args: number[]) => number> = {
    add:        (a, b) => a + b,
    subtract:   (a, b) => a - b,
    multiply:   (a, b) => a * b,
    divide:     (a, b) => b !== 0 ? a / b : 0,
    percentage: (a, b) => (a / b) * 100,
    round:      (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d,
  };

  let result = 0;
  for (const step of formula.operations) {
    const resolvedInputs = step.inputs.map(i =>
      typeof i === 'number' ? i :
      i === 'result'        ? result :
      data[i] ?? 0
    );

    if (step.op === 'round') {
      result = ops.round(resolvedInputs[0], step.decimals ?? 2);
    } else {
      result = ops[step.op](...resolvedInputs);
    }
  }

  return result;
}

// التحقق من صحة مخرج SMITH (هل هو JSON DSL صالح؟)
export function isValidFormulaDSL(output: any): output is FormulaDSL {
  return (
    output?.type === 'formula' &&
    Array.isArray(output?.variables) &&
    Array.isArray(output?.operations) &&
    output.operations.every((op: any) =>
      typeof op.op === 'string' && Array.isArray(op.inputs)
    )
  );
}
