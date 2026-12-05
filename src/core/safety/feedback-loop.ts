// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

/**
 * Feedback Loop Service v1.0 — حلقة التعلم الذاتي المغلقة
 * 
 * SAGE (ArXiv:2512.17102) Pattern:
 * Judge يكتشف فشل متكرر → يحلل السبب → يُعدّل SOP تلقائياً
 * 
 * الشروط:
 * - avg_score < 4.0 لآخر 5 تفاعلات لنفس الوكيل
 * - أو 3 فشل متتالي (success = false)
 * 
 * القيود:
 * - لا يُعدّل أكثر من مرة كل 24 ساعة لنفس الوكيل
 * - يحفظ نسخة backup قبل التعديل
 * - يُسجّل كل تعديل في zoon_action_log
 */

const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

const googleProvider = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
});

export interface FeedbackResult {
  triggered: boolean;
  agentKey: string;
  reason?: string;
  adjustment?: string;
}

export class FeedbackLoopService {

  /**
   * فحص وكيل محدد: هل يحتاج تعديل SOP؟
   */
  async checkAndAdjust(agentKey: string): Promise<FeedbackResult> {
      // Temporary fail-closed containment: feedback learning must create a
      // versioned proposal for separately authorized approval, not mutate
      // agent routing rules using global service-role access.
      throw new Error('ZOON_FEEDBACK_APPROVAL_REQUIRED');
    try {
      // 1. جلب آخر 5 تجارب للوكيل
      const { data: recent } = await supabase
        .from('zoon_agent_experiences')
        .select('quality_score, success, failure_reason, query_summary, created_at')
        .eq('agent_name', agentKey)
        .not('quality_score', 'is', null)
        .order('created_at', { ascending: false })
        .limit(5);

      if (!recent || recent.length < 3) {
        return { triggered: false, agentKey, reason: 'insufficient_data' };
      }

      // 2. حساب المتوسط
      const avgScore = recent.reduce((sum, r) => sum + (r.quality_score || 5), 0) / recent.length;
      const consecutiveFailures = this.countConsecutiveFailures(recent);

      // 3. هل يحتاج تعديل؟
      const needsAdjustment = avgScore < 4.0 || consecutiveFailures >= 3;
      if (!needsAdjustment) {
        return { triggered: false, agentKey, reason: `healthy (avg: ${avgScore.toFixed(1)})` };
      }

      // 4. التحقق من cooldown (24 ساعة)
      const isCoolingDown = await this.isInCooldown(agentKey);
      if (isCoolingDown) {
        return { triggered: false, agentKey, reason: 'cooldown_active' };
      }

      // 5. تحليل أسباب الفشل واقتراح تعديل
      const failureReasons = recent
        .filter(r => r.failure_reason)
        .map(r => r.failure_reason)
        .join('; ');

      const queries = recent
        .map(r => r.query_summary)
        .filter(Boolean)
        .join(' | ');

      // 6. جلب SOP الحالي
      const { data: agentConfig } = await supabase
        .from('zoon_agents')
        .select('sop, tool_routing_rules, output_format_rules')
        .eq('agent_key', agentKey)
        .single();

      if (!agentConfig) {
        return { triggered: false, agentKey, reason: 'agent_not_found' };
      }

      // 7. استدعاء LLM لاقتراح تعديل
      const adjustment = await this.generateAdjustment(
        agentKey, agentConfig, failureReasons, queries, avgScore
      );

      if (!adjustment) {
        return { triggered: false, agentKey, reason: 'no_adjustment_suggested' };
      }

      // 8. حفظ backup + تطبيق التعديل
      await this.applyAdjustment(agentKey, agentConfig, adjustment);

      console.log(`[FeedbackLoop] 🔄 SOP adjusted for "${agentKey}" (avg: ${avgScore.toFixed(1)}, failures: ${consecutiveFailures})`);

      return {
        triggered: true,
        agentKey,
        reason: `avg_score: ${avgScore.toFixed(1)}, consecutive_failures: ${consecutiveFailures}`,
        adjustment
      };

    } catch (err: any) {
      console.warn(`[FeedbackLoop] Error for ${agentKey}:`, err.message);
      return { triggered: false, agentKey, reason: 'error' };
    }
  }

  /**
   * فحص جميع الوكلاء — يُستدعى من Cron
   */
  async checkAllAgents(): Promise<FeedbackResult[]> {
    throw new Error('ZOON_FEEDBACK_APPROVAL_REQUIRED');
    const results: FeedbackResult[] = [];

    const { data: agents } = await supabase
      .from('zoon_agents')
      .select('agent_key')
      .eq('is_active', true);

    if (!agents?.length) return results;

    for (const agent of agents) {
      const result = await this.checkAndAdjust(agent.agent_key);
      if (result.triggered) {
        results.push(result);
      }
    }

    return results;
  }

  // ═══════════════════════════════════════
  // أدوات داخلية
  // ═══════════════════════════════════════

  private countConsecutiveFailures(records: any[]): number {
    let count = 0;
    for (const r of records) {
      if (!r.success || (r.quality_score !== null && r.quality_score < 4)) {
        count++;
      } else {
        break;
      }
    }
    return count;
  }

  private async isInCooldown(agentKey: string): Promise<boolean> {
    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    const { data } = await supabase
      .from('zoon_action_log')
      .select('id')
      .eq('tool_name', 'feedback_loop')
      .gte('created_at', twentyFourHoursAgo.toISOString())
      .limit(1);

    return !!(data && data.length > 0);
  }

  private async generateAdjustment(
    agentKey: string,
    currentConfig: any,
    failureReasons: string,
    recentQueries: string,
    avgScore: number
  ): Promise<string | null> {
    try {
      const { text } = await generateText({
        model: googleProvider('gemini-2.5-flash'),
        temperature: 0.2,
        prompt: `أنت مهندس أنظمة ذكاء اصطناعي. وكيل "${agentKey}" يفشل بشكل متكرر (متوسط التقييم: ${avgScore.toFixed(1)}/10).

أسباب الفشل المُسجّلة: ${failureReasons || 'غير محددة'}
أمثلة على الأسئلة: ${recentQueries || 'غير متوفرة'}

القواعد الحالية لاختيار الأدوات:
${currentConfig.tool_routing_rules || 'لا توجد قواعد'}

قواعد تنسيق المخرجات الحالية:
${currentConfig.output_format_rules || 'لا توجد قواعد'}

اقترح تعديلاً واحداً محدداً ومختصراً (سطر أو سطرين) لتحسين أداء الوكيل.
أجب بالتعديل فقط، بدون مقدمات. إذا لم تجد تعديلاً مفيداً، أجب بـ "NO_CHANGE".`
      });

      const trimmed = text.trim();
      if (trimmed === 'NO_CHANGE' || trimmed.length < 5) return null;
      return trimmed.slice(0, 500);

    } catch (err) {
      console.warn('[FeedbackLoop] LLM suggestion failed');
      return null;
    }
  }

  private async applyAdjustment(
    agentKey: string,
    currentConfig: any,
    adjustment: string
  ): Promise<void> {
    // Backup في action_log
    await supabase.from('zoon_action_log').insert({
      user_id: '00000000-0000-0000-0000-000000000000',
      action_type: 'decision',
      tool_name: 'feedback_loop',
      input: {
        agent_key: agentKey,
        previous_rules: currentConfig.tool_routing_rules,
        previous_output_rules: currentConfig.output_format_rules
      },
      output: { adjustment, applied_at: new Date().toISOString() },
      thought_chain: {
        step: 'sop_auto_adjustment',
        reasoning: `فشل متكرر → تعديل تلقائي: ${adjustment}`
      }
    });

    // إضافة التعديل لنهاية tool_routing_rules
    const updatedRules = [
      currentConfig.tool_routing_rules || '',
      `\n--- تعديل تلقائي (${new Date().toLocaleDateString('ar-EG')}) ---`,
      adjustment
    ].join('\n');

    await supabase
      .from('zoon_agents')
      .update({
        tool_routing_rules: updatedRules.slice(0, 2000)
      })
      .eq('agent_key', agentKey);
  }
}
