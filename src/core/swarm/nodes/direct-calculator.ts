// @ts-nocheck
/**
 * Direct Calculator Node v1.0
 * ═══════════════════════════════════════════════════════════════
 * يُنفّذ الحسابات البسيطة بدون Sandbox ولا LLM (في الحالات الواضحة)
 *
 * المسار: UnifiedPlanner → direct_calculator → reflection → notifications
 *
 * مهم: يجب أن يُحدّث activeAgent: 'direct_calculator' لكي يعمل reflection-gate
 * بشكل صحيح (السطر 183 يُوافق تلقائياً على أي وكيل ليس ضمن FINANCIAL_AGENTS)
 */

import { ZoonState } from "../../types/state";
import { generateSovereignText } from "../../ai/model-provider";
import { GLOBAL_HANDLERS } from "../../tools/handler-registry";
import { SOVEREIGN_HANDLER_LIBRARY } from "../../functions/library";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1. متتالية حسابية
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function tryArithmeticSequence(input: string): string | null {
  const firstMatch = input.match(
    /(?:حد\s*الأول|الأول|يبدأ\s*من|من\s*رقم|ابتداءً?\s*من)[^\d]*(\d+)/i
  );
  const diffMatch = input.match(
    /(?:الفرق|الزيادة|الفارق|يزيد\s*بـ?|بفارق|بزيادة)[^\d]*(\d+)/i
  );
  const countMatch = input.match(
    /(?:(\d+)\s*(?:حدود|حد|terms?|أعضاء|عنصر|أول))|(?:(?:عدد|أول)\s*(\d+))/i
  );

  if (!firstMatch || !diffMatch) return null;

  const a = parseInt(firstMatch[1]);
  const d = parseInt(diffMatch[1]);

  const n = countMatch
    ? parseInt(countMatch[1] || countMatch[2] || '5')
    : 5;

  if (isNaN(a) || isNaN(d) || isNaN(n) || n > 100 || n < 1) return null;

  const terms = Array.from({ length: n }, (_, i) => a + i * d);
  const sum = terms.reduce((s, t) => s + t, 0);
  const last = terms[n - 1];
  const avg = (sum / n).toFixed(2);

  return [
    `## 📊 المتتالية الحسابية`,
    ``,
    `| البند | القيمة |`,
    `|---|---|`,
    `| الحد الأول (a) | **${a}** |`,
    `| الأساس (d) | **${d}** |`,
    `| عدد الحدود (n) | **${n}** |`,
    `| الحد الأخير | **${last}** |`,
    `| مجموع الحدود | **${sum}** |`,
    `| المتوسط | **${avg}** |`,
    ``,
    `**الحدود:** ${terms.join(' ، ')}`,
    ``,
    `**الصيغة العامة:** a(n) = ${a} + (n−1) × ${d}`,
  ].join('\n');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 2. عمليات حسابية بسيطة (2+2, 5*10, 100/4)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function trySimpleMath(input: string): string | null {
  const match = input.match(
    /(?:احسب|ما\s+هو|كم\s+يساوي)?\s*(\d+(?:\.\d+)?)\s*([+\-*/×÷])\s*(\d+(?:\.\d+)?)/i
  );
  if (!match) return null;

  const a = parseFloat(match[1]);
  const op = match[2];
  const b = parseFloat(match[3]);

  let result: number;
  let opName: string;

  switch (op) {
    case '+': result = a + b; opName = 'جمع'; break;
    case '-': result = a - b; opName = 'طرح'; break;
    case '*':
    case '×': result = a * b; opName = 'ضرب'; break;
    case '/':
    case '÷':
      if (b === 0) return '❌ لا يمكن القسمة على صفر';
      result = a / b;
      opName = 'قسمة';
      break;
    default: return null;
  }

  const resultStr = Number.isInteger(result) ? result.toString() : result.toFixed(4);

  return `## 🔢 نتيجة الحساب\n\n**${a} ${op} ${b} = ${resultStr}**\n\n_(عملية ${opName})_`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 3. بناء مخرجات الـ State
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function buildResult(
  resultText: string,
  state: ZoonState,
  durationMs: number
): Partial<ZoonState> {
  return {
    activeAgent: 'direct_calculator' as any,
    agentOutputs: {
      ...state.agentOutputs,
      direct_calculator: {
        agentId: 'direct_calculator' as any,
        result: {
          text: resultText,
          data: null,
        },
        confidence: 1.0,
        tokensUsed: 0,
        duration: durationMs,
        timestamp: new Date().toISOString(),
      },
    },
    trace: [{
      timestamp: new Date().toISOString(),
      agent: 'direct_calculator' as any,
      action: 'direct_calculation_complete',
      output: { preview: resultText.slice(0, 100), durationMs },
    }],
  };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// العقدة الرئيسية
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function directCalculatorNode(
  state: ZoonState
): Promise<Partial<ZoonState>> {
  const startTime = Date.now();
  const input = state.userInput || '';

  console.log(`[DirectCalculator] 🔢 Processing: "${input.slice(0, 60)}..."`);

  // ─── المحاولة 0: أداة داخلية (Native Tool) ───
  if (state.plan?.nativeToolKey) {
    console.log(`[DirectCalculator] ⚡ Executing Native Tool directly: ${state.plan.nativeToolKey}`);

    const { isToolAllowed } = await import('../universal-agent-roles');
    const secLevel = state.masterConfig?.securityLevel || 'standard';

    if (!isToolAllowed(state.plan.nativeToolKey, 'direct_calculator', secLevel)) {
      console.warn(`[DirectCalculator] ⛔ Tool '${state.plan.nativeToolKey}' blocked for direct_calculator under securityLevel=${secLevel}`);
      return buildResult(`⛔ الأداة [${state.plan.nativeToolKey}] محظورة حسب سياسة الأمان الحالية.`, state, Date.now() - startTime);
    }

    let result: any = null;
    let foundHandler = false;

    // 1. Check Sovereign Library
    const sovHandler = SOVEREIGN_HANDLER_LIBRARY[state.plan.nativeToolKey];
    if (sovHandler) {
      foundHandler = true;
      try {
        result = await sovHandler.execute({ userInput: input, filters: state.plan.dataFilters });
      } catch (err: any) {
        console.error(`[DirectCalculator] ❌ Native Tool Failed (Sovereign):`, err);
      }
    }
    // 2. Check Global Handlers
    else if (GLOBAL_HANDLERS[state.plan.nativeToolKey]) {
      foundHandler = true;
      try {
        result = await GLOBAL_HANDLERS[state.plan.nativeToolKey]({ userInput: input, filters: state.plan.dataFilters });
      } catch (err: any) {
        console.error(`[DirectCalculator] ❌ Native Tool Failed (Global):`, err);
      }
    }

    if (foundHandler && result) {
      let textResult = result.message || result.markdown || result.text || 'تم التنفيذ بنجاح';

      const partialState = buildResult(textResult, state, Date.now() - startTime);

      if (partialState.agentOutputs && partialState.agentOutputs.direct_calculator) {
        partialState.agentOutputs.direct_calculator.result.data = result;
      }

      return partialState;
    } else if (!foundHandler) {
      console.warn(`[DirectCalculator] ⚠️ Native Tool Handler not found for: ${state.plan.nativeToolKey}`);
    }
  }

  // ─── المحاولة 1: متتالية حسابية (Regex) ───
  const seqResult = tryArithmeticSequence(input);
  if (seqResult) {
    console.log(`[DirectCalculator] ✅ Arithmetic sequence solved in ${Date.now() - startTime}ms`);
    return buildResult(seqResult, state, Date.now() - startTime);
  }

  // ─── المحاولة 2: عملية حسابية بسيطة (Regex) ───
  const mathResult = trySimpleMath(input);
  if (mathResult) {
    console.log(`[DirectCalculator] ✅ Simple math solved in ${Date.now() - startTime}ms`);
    return buildResult(mathResult, state, Date.now() - startTime);
  }

  // ─── المحاولة 3: LLM cheap (بدون Sandbox، بدون أدوات) ───
  console.log(`[DirectCalculator] 🤔 Regex failed — falling back to LLM (cheap tier)...`);
  try {
    const { text } = await generateSovereignText({
      tier: 'cheap',
      system: 'أنت آلة حاسبة دقيقة. أجب على السؤال الحسابي بالعربية بدقة. رد بالإجابة والخطوات فقط.',
      prompt: input,
      tools: {},
      maxSteps: 1,
    });

    console.log(`[DirectCalculator] ✅ LLM fallback in ${Date.now() - startTime}ms`);
    return buildResult(text, state, Date.now() - startTime);
  } catch (err: any) {
    console.error(`[DirectCalculator] ❌ All methods failed:`, err.message);
    return buildResult(
      `❌ لم أتمكن من حساب النتيجة. يرجى التأكد من صياغة الطلب الحسابي.\n\nمثال: "احسب متتالية حسابية حدها الأول 5 والفرق 10 و 6 حدود"`,
      state,
      Date.now() - startTime
    );
  }
}
