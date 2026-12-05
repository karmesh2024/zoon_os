// @ts-nocheck
import { supabase } from "@/lib/supabase";
import { JudgeService, JudgeVerdict } from "./judge-service";
import { ExperienceService } from "../memory/experience-service";
import { generateEmbedding } from "../memory/embeddings";
import { FeedbackLoopService } from "./feedback-loop";

/**
 * Queue Processor — معالج المهام في الخلفية v1.0
 * 
 * يُشغَّل كل دقيقتين عبر Cron (Vercel أو pg_cron)
 * يعالج مهام judge_and_record من zoon_background_queue
 * 
 * استراتيجية الـ Sampling:
 *   0   → 500  تفاعل: Judge 100% (بناء baseline)
 *   500 → 2000 تفاعل: Judge 60%
 *   2000+      تفاعل: Judge 40%
 */

async function shouldRunJudge(): Promise<boolean> {
  const { count } = await supabase!
    .from('zoon_agent_experiences')
    .select('*', { count: 'exact', head: true });

  const total = count ?? 0;

  if (total < 500)  return true;                  // 100% — بناء baseline
  if (total < 2000) return Math.random() < 0.60;  // 60%
  return Math.random() < 0.40;                    // 40% — عينة كافية
}

export async function processQueue(): Promise<{
  processed: number;
  failed: number;
  skipped: number;
}> {
  // Temporary security containment: this legacy worker has no canonical
  // workload identity, immutable task authority, tenant-scoped repositories,
  // or atomic lease/fencing protocol. Never touch queue/customer data until
  // those prerequisites are implemented and verified.
  throw new Error('ZOON_QUEUE_AUTHORITY_REQUIRED');
}

/**
 * Auto-Skill Extraction — استخراج مهارات جديدة تلقائياً
 * تُنشئ trigger جديد في zoon_skills عندما يحصل تفاعل على score >= 8
 * مع تحقق من عدم التكرار عبر البحث الدلالي
 */
async function autoExtractSkill(payload: any, verdict: JudgeVerdict): Promise<void> {
  try {
    const query = payload.userQuery?.slice(0, 200);
    if (!query || query.length < 5) return;

    // 1. توليد embedding للسؤال
    const embedding = await generateEmbedding(query);

    // 2. التحقق من عدم وجود مهارة مشابهة بالفعل (similarity > 0.85)
    const { data: existing } = await supabase!.rpc('match_zoon_skills', {
      query_embedding: embedding,
      match_threshold: 0.85,
      match_count: 1
    });

    if (existing && existing.length > 0) {
      const simVal = Number(existing[0].similarity);
      const simText = isFinite(simVal) ? simVal.toFixed(3) : String(existing[0].similarity ?? 'N/A');
      console.log(`[AutoSkill] ⏭️ Similar skill already exists: "${existing[0].name}" (sim: ${simText})`);
      return;
    }

    // 3. إنشاء trigger جديد
    const skillName = `auto_${payload.agentName}_${Date.now()}`;
    const description = verdict.insightToSave || `نمط مُكتشف ذاتياً: "${query.slice(0, 100)}"`;

    const { error } = await supabase!.from('zoon_skills').insert({
      name: skillName,
      description: description,
      skill_category: payload.domain || 'general',
      agent_name: payload.agentName,
      is_active: true,
      embedding: embedding,
      // الحقول الاختيارية
      function_name: payload.skillUsed || null,
      triggers: [query.slice(0, 100)]
    });

    if (error) {
      console.warn(`[AutoSkill] ❌ Insert failed:`, error.message);
    } else {
      console.log(`[AutoSkill] 🌟 New skill extracted: "${skillName}" for agent: ${payload.agentName}`);
      // إعادة تعيين cache عدد المهارات ليشمل الجديدة
    }
  } catch (err: any) {
    console.warn('[AutoSkill] Extraction failed (non-blocking):', err.message);
  }
}
