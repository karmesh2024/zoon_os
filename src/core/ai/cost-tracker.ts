// @ts-nocheck
import { UsageRecord } from '../types/state';

/**
 * Zoon Cost Tracker v1.0
 * مسؤول عن حساب وتسجيل تكلفة استهلاك الـ Tokens
 */

// تسعيرة Gemini 2.5 Flash (تقديرية لكل مليون Token)
const PRICES = {
  'gemini-2.5-flash': {
    input: 0.15,  // $0.15 per 1M tokens
    output: 0.60, // $0.60 per 1M tokens
  },
  'default': {
    input: 0.20,
    output: 0.70,
  }
};

/**
 * حساب التكلفة التقديرية بالدولار
 */
export function calculateEstimatedCost(modelName: string, usage: any): number {
  const modelKey = modelName.includes('gemini') ? 'gemini-2.5-flash' : 'default';
  const price = PRICES[modelKey as keyof typeof PRICES] || PRICES.default;

  // الوصول للقيم بمرونة لدعم إصدارات المكتبة المختلفة
  const promptTokens = usage.promptTokens || usage.inputTokens || 0;
  const completionTokens = usage.completionTokens || usage.outputTokens || 0;

  const inputCost = (promptTokens / 1_000_000) * price.input;
  const outputCost = (completionTokens / 1_000_000) * price.output;

  return Number((inputCost + outputCost).toFixed(6));
}

/**
 * بناء سجل استهلاك موحد
 */
export function buildUsageRecord(modelName: string, usage: any): UsageRecord {
  const promptTokens = usage.promptTokens || usage.inputTokens || 0;
  const completionTokens = usage.completionTokens || usage.outputTokens || 0;
  const totalTokens = usage.totalTokens || (promptTokens + completionTokens);

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    modelName: modelName,
    costUSD: calculateEstimatedCost(modelName, usage)
  };
}
