// @ts-nocheck
import { supabase } from "@/lib/supabase";
import { generateEmbedding } from "./embeddings";

/**
 * ExperienceService — الذاكرة التجريبية لوكلاء Zoon OS v1.0
 * 
 * المبدأ من الورقة (§5.2.3): الوكيل يجب أن يتعلم من التجارب السابقة
 * - consult(): قبل التنفيذ — "هل واجهنا هذا من قبل؟"
 * - recordExperience(): بعد التنفيذ — حفظ ما نجح وما فشل
 */

export interface ExperienceLookup {
  found: boolean;
  recommendedSkill?: string;
  successRate?: number;
  warnings: string[];
  avgLatencyMs?: number;
}

export interface RecordExperienceParams {
  agentName: string;
  userId?: string | null;
  sessionId?: string | null;
  query: string;
  skillUsed?: string | null;
  toolsCalled: string[];
  executionMs: number;
  success: boolean;
  qualityScore?: number;
  failureReason?: string;
  responseSample?: string;
  domain?: string;
}

export class ExperienceService {

  /**
   * قبل التنفيذ: استشارة الذاكرة التجريبية
   * تُستدعى من orchestrator.ts بعد إيجاد bestSkill
   */
  async consult(agentName: string, query: string): Promise<ExperienceLookup> {
    try {
      const embedding = await generateEmbedding(query);

      const { data: experiences, error } = await supabase!.rpc('find_similar_experiences', {
        query_emb: embedding,
        agent_filter: agentName,
        threshold: 0.70,
        max_results: 5
      });

      if (error || !experiences?.length) {
        return { found: false, warnings: [] };
      }

      const successful = experiences.filter((e: any) => e.success && e.quality_score !== null);
      const failed = experiences.filter((e: any) => !e.success);

      // الـ skill الأكثر نجاحاً في المواقف المشابهة
      const freq: Record<string, number> = {};
      for (const exp of successful) {
        if (exp.skill_used) {
          freq[exp.skill_used] = (freq[exp.skill_used] || 0) + 1;
        }
      }
      const recommendedSkill = Object.entries(freq)
        .sort(([, a], [, b]) => b - a)[0]?.[0];

      // تحذيرات من فشل مشابه سابق
      const warnings: string[] = [];
      const failReasons = failed.map((e: any) => e.failure_reason).filter(Boolean);
      if (failReasons.length) {
        warnings.push(`فشل مشابه سابق: ${failReasons[0]}`);
      }

      // متوسط زمن التنفيذ للنجاحات
      const avgLatencyMs = successful.length
        ? successful.reduce((s: number, e: any) => s + (e.execution_ms || 0), 0) / successful.length
        : undefined;

      return {
        found: true,
        recommendedSkill,
        successRate: experiences.length
          ? successful.length / experiences.length
          : undefined,
        warnings,
        avgLatencyMs
      };

    } catch (err) {
      console.warn('[ExperienceService] consult() failed (non-blocking):', err);
      return { found: false, warnings: [] };
    }
  }

  /**
   * بعد التنفيذ: حفظ التجربة (يُستدعى من queue-processor.ts)
   */
  async recordExperience(params: RecordExperienceParams): Promise<void> {
    throw new Error('ZOON_EXPERIENCE_WRITE_AUTHORITY_REQUIRED');
    try {
      const embedding = await generateEmbedding(params.query);

      const { error } = await supabase!.from('zoon_agent_experiences').insert({
        agent_name: params.agentName,
        user_id: params.userId ?? null,
        session_id: params.sessionId ?? null,
        query_summary: params.query.slice(0, 500),
        query_embedding: embedding,
        skill_used: params.skillUsed ?? null,
        tools_called: params.toolsCalled,
        execution_ms: params.executionMs,
        success: params.success,
        quality_score: params.qualityScore ?? null,
        failure_reason: params.failureReason ?? null,
        response_sample: params.responseSample?.slice(0, 300) ?? null,
        domain: params.domain ?? 'general'
      });

      if (error) {
        console.error('[ExperienceService] recordExperience failed:', error.message);
      } else {
        console.log(`[ExperienceService] ✅ Experience recorded for ${params.agentName} (success: ${params.success})`);
      }
    } catch (err) {
      console.error('[ExperienceService] recordExperience error:', err);
    }
  }
}
