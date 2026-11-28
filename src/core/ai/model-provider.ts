// @ts-nocheck
/**
 * Zoon Model Provider — Wrapper for Gemini Router
 * يربط الكود القديم بالموجه الجديد
 */

import { generateWithGeminiFallback, streamWithGeminiFallback, ModelTier, selectModel } from './gemini-router';
import { GenerateTextResult, StreamTextResult } from 'ai';

export type { ModelTier };
export { selectModel };

// ════════════════════════════════════════════════
//  Dummy implementations for backward compatibility
// ════════════════════════════════════════════════
export function clearUnhealthyTiers() {
  console.log('🧹 [AI Health] Clearing all unhealthy tiers cache (Managed by Router now).');
}

export function requiresMultiStepTools(options: any): boolean {
  if (!options.tools && !options.prompt) return false;
  if (options.toolChoice === 'required') return true;
  if ((options.maxSteps || 1) > 2) return true;
  
  const text = (options.prompt || '').toLowerCase();
  const needsTools = [
    /رسم\s*بياني|chart|plot|graph|matplotlib|seaborn/i,
    /pdf|reportlab|تقرير\s*pdf/i,
    /swot|تحليل\s*رباعي/i,
    /create_or_modify_tool/i,
  ].some(p => p.test(text));

  if (needsTools) return true;
  return false;
}

export const QUOTA = {
  reserve: () => true,
  getRemaining: () => 100,
};

// ════════════════════════════════════════════════
//  Core wrappers
// ════════════════════════════════════════════════

export async function generateSovereignText(options: {
  tier?: ModelTier;
  system?: string;
  prompt?: string;
  messages?: any[];
  tools?: any;
  toolChoice?: 'auto' | 'required' | 'none';
  maxSteps?: number;
  abortSignal?: AbortSignal;
  estimatedCalls?: number;
}): Promise<GenerateTextResult<any, any> & { __provider?: string, __fallbackFrom?: string | null, __latencyMs?: number }> {
  
  const requestedTier = options.tier || 'smart';
  
  return await generateWithGeminiFallback(requestedTier, {
    system: options.system,
    prompt: options.prompt,
    messages: options.messages,
    tools: options.tools,
    toolChoice: options.toolChoice,
    maxSteps: options.maxSteps,
    abortSignal: options.abortSignal,
  }) as any;
}

export async function streamSovereignText(options: {
  tier?: ModelTier;
  system?: string;
  messages: any[];
  tools?: any;
  toolChoice?: 'auto' | 'required' | 'none';
  maxSteps?: number;
  onFinish?: (result: any) => Promise<void> | void;
  abortSignal?: AbortSignal;
  prompt?: string;
}): Promise<StreamTextResult<any, any>> {
  
  const requestedTier = options.tier || 'smart';
  
  return await streamWithGeminiFallback(requestedTier, {
    system: options.system,
    prompt: options.prompt,
    messages: options.messages,
    tools: options.tools,
    toolChoice: options.toolChoice,
    maxSteps: options.maxSteps,
    abortSignal: options.abortSignal,
    onFinish: options.onFinish,
  }) as any;
}
