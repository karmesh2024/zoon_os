/**
 * SMITH Router — Single Source of Truth for SMITH Logic
 * ══════════════════════════════════════════════════════
 * المرحلة 3: توحيد منطق SMITH المتكرر في:
 *   - task-decomposer.ts (containsSmith detection)
 *   - unified-planner.ts (applySmithCapabilityFallback)
 *   - graph.ts (needsSandbox routing)
 */

import { supabase } from '@/lib/supabase';
import { logger } from '../utils/logger';
import { isSmithTask, SMITH_FAST_PATH_PATTERNS } from '../config/routing-patterns';
import { ROUTING_KEYWORDS } from '../config/routing-config';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1. كاشف مهام SMITH (يُستخدم في task-decomposer و unified-planner)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * يكتشف إذا كان الطلب يحتاج وكيل SMITH
 * يجمع: الأنماط السريعة + كلمات مفتاحية DB
 */
export function detectSmithTask(userInput: string, smithInAgentList = false): boolean {
  if (smithInAgentList) return true;

  const input = userInput.toLowerCase();

  // فحص الأنماط السريعة (من routing-patterns.ts)
  if (isSmithTask(userInput)) return true;

  // فحص الكلمات المفتاحية من routing-config.ts
  const smithKeywords = ROUTING_KEYWORDS.smith || [];
  if (smithKeywords.some((kw) => input.includes(kw.toLowerCase()))) return true;

  return false;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 2. التحقق من قدرة SMITH (من Supabase)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface SmithCapability {
  enabled: boolean;
  fallbackAgent: string;
  reason?: string;
}

/**
 * يتحقق من حالة SMITH في قاعدة البيانات
 * يُعيد fallbackAgent إذا كان SMITH معطلاً
 */
export async function checkSmithCapability(): Promise<SmithCapability> {
  if (!supabase) {
    logger.warn('[Smith Router] Supabase not available — assuming SMITH enabled');
    return { enabled: true, fallbackAgent: 'reports' };
  }

  try {
    const { data } = await supabase
      .from('zoon_agents')
      .select('smith_enabled')
      .eq('agent_key', 'smith')
      .single();

    const agentData = data as any;
    const enabled = agentData?.smith_enabled ?? true; // backward compatible

    if (!enabled) {
      logger.warn('[Smith Router] SMITH is disabled in DB — using fallback');
      return {
        enabled: false,
        fallbackAgent: 'reports',
        reason: 'SMITH معطل في قاعدة البيانات',
      };
    }

    return { enabled: true, fallbackAgent: 'reports' };
  } catch (err: any) {
    logger.warn(`[Smith Router] DB check failed: ${err.message} — assuming enabled`);
    return { enabled: true, fallbackAgent: 'reports' };
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 3. Sandbox Trigger Detection
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const SANDBOX_TRIGGER_KEYWORDS = [
  'ساندبوكس', 'شغله', 'نفذ', 'sandbox', 'run', 'execute', 'شغّل',
];

/**
 * يكتشف إذا كان الطلب يحتاج تشغيل Sandbox صريح
 */
export function requiresSandboxExecution(userInput: string): boolean {
  const lower = userInput.toLowerCase();
  return SANDBOX_TRIGGER_KEYWORDS.some((t) => lower.includes(t));
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 4. Graceful Degradation — تُطبَّق على plan بعد قرار SMITH
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface SmithPlanPatch {
  needsSandbox: boolean;
  agents: string[];
  estimatedDurationMs?: number;
  canAnswerDirectly?: boolean;
}

/**
 * يُعدّل الخطة عند اكتشاف SMITH معطل
 * يُعيد plan patch جاهز للمزج مع state.plan
 */
export async function applySmithFallback(
  currentAgents: string[],
  needsSandbox: boolean,
  userInput: string
): Promise<SmithPlanPatch> {
  // إذا لم يكن SMITH في الخطة أصلاً → لا تعديل
  if (!currentAgents.includes('smith') && !needsSandbox) {
    return { needsSandbox, agents: currentAgents };
  }

  const capability = await checkSmithCapability();

  if (capability.enabled) {
    // SMITH متاح — لا تعديل
    return { needsSandbox, agents: currentAgents };
  }

  // SMITH معطل — تطبيق Fallback
  logger.warn(`[Smith Router] Applying SMITH fallback → ${capability.fallbackAgent}`);
  return {
    needsSandbox: false,
    agents: [capability.fallbackAgent],
    estimatedDurationMs: 2000,
    canAnswerDirectly: false,
  };
}
