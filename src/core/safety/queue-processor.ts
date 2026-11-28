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
  const stats = { processed: 0, failed: 0, skipped: 0 };

  try {
    const MAX_QUEUE_WAIT_MS = 20_000;
    const cutoffTime = new Date(Date.now() - MAX_QUEUE_WAIT_MS).toISOString();

    // جلب مهام pending الحديثة فقط (آخر 20 ثانية)
    const { data: tasks, error } = await supabase!
      .from('zoon_background_queue')
      .select('*')
      .eq('status', 'pending')
      .lt('attempts', 3)
      .gte('created_at', cutoffTime)
      .order('created_at')
      .limit(10);

    // تمييز المهام القديمة التي تجاوزت المهلة كـ failed
    await supabase!
      .from('zoon_background_queue')
      .update({
        status: 'failed',
        error_msg: `max_wait_time exceeded (${MAX_QUEUE_WAIT_MS}ms)`,
        processed_at: new Date().toISOString()
      })
      .eq('status', 'pending')
      .lt('created_at', cutoffTime);

    if (error || !tasks?.length) {
      return stats;
    }

    console.log(`[Queue] 📦 Processing ${tasks.length} pending task(s)...`);

    const judge = new JudgeService();
    const expSvc = new ExperienceService();

    for (const task of tasks) {
      // تحديث لـ processing أولاً (يمنع التكرار عند تشغيل متوازٍ)
      await supabase!
        .from('zoon_background_queue')
        .update({ status: 'processing', attempts: task.attempts + 1 })
        .eq('id', task.id);

      try {
        const p = task.payload;

        if (task.task_type === 'judge_and_record') {
          const runJudge = await shouldRunJudge();

          if (runJudge) {
            // ── مسار كامل: Judge + Experience ──
            const verdict = await judge.evaluate({
              userQuery: p.userQuery,
              agentResponse: p.agentResponse,
              agentName: p.agentName,
              domain: p.domain
            });

            await expSvc.recordExperience({
              agentName: p.agentName,
              userId: p.userId,
              sessionId: p.sessionId,
              query: p.userQuery,
              skillUsed: p.skillUsed,
              toolsCalled: p.toolsCalled || [],
              executionMs: p.executionMs,
              success: verdict.approved,
              qualityScore: verdict.score,
              failureReason: verdict.issues.length ? verdict.issues.join('; ') : undefined,
              responseSample: p.agentResponse?.slice(0, 300),
              domain: p.domain
            });

            // ★ Auto-Skill Extraction: إذا كانت الجودة عالية جداً
            if (verdict.shouldSaveAsSkill && verdict.score >= 8) {
              await autoExtractSkill(p, verdict);
            }

            // ★ L0 Semantic Cache Feed: أرشفة الاستجابة في الكاش الدلالي للأسئلة الحسابية والعامة المستقرة
            const isDynamicDomain = ['accounting', 'inventory'].includes(p.agentName) || ['accounting', 'inventory'].includes(p.domain);
            if (!isDynamicDomain && verdict.score >= 8 && p.userQuery && p.agentResponse) {
              try {
                const queryEmbedding = await generateEmbedding(p.userQuery);
                if (queryEmbedding) {
                  const ttlHours = p.agentName === 'smith' ? 7 * 24 : 24; // 7 أيام لوكيل SMITH الحسابي، و 24 ساعة للعام
                  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();
                  
                  // جلب الـ trace الأصلي للجلسة من zoon_states
                  let originalTrace = [];
                  const { data: stateData } = await supabase!
                    .from('zoon_states')
                    .select('state_json')
                    .eq('session_id', p.sessionId)
                    .maybeSingle();
                  
                  if (stateData?.state_json?.trace) {
                    originalTrace = stateData.state_json.trace;
                  }

                  await supabase!
                    .from('zoon_semantic_response_cache')
                    .insert({
                      query_text: p.userQuery,
                      query_embedding: queryEmbedding,
                      cached_response: p.agentResponse,
                      response_trace: originalTrace,
                      intent: p.agentName || 'general',
                      domain: p.domain || 'general',
                      expires_at: expiresAt
                    });
                  
                  console.log(`💾 [L0 Cache Learn] Answer for "${p.userQuery.slice(0, 50)}..." cached successfully (TTL: ${ttlHours}h).`);
                }
              } catch (cacheFeedErr: any) {
                console.warn('[L0 Cache Feed] Failed to cache high-quality response:', cacheFeedErr.message);
              }
            }

            // ★ Feedback Loop: إذا كانت الجودة منخفضة جداً
            if (verdict.score <= 4) {
              try {
                const feedbackSvc = new FeedbackLoopService();
                const fb = await feedbackSvc.checkAndAdjust(p.agentName);
                if (fb.triggered) {
                  console.log(`[Queue] 🔄 Feedback Loop triggered for ${p.agentName}: ${fb.adjustment?.slice(0, 80)}`);
                }
              } catch (fbErr) {
                // non-blocking
              }
            }

            console.log(`[Queue] ✅ Task ${task.id.slice(0, 8)}: Judge=${verdict.score}/10, Agent=${p.agentName}${verdict.shouldSaveAsSkill ? ' 🌟 SKILL_CANDIDATE' : ''}${verdict.score <= 4 ? ' ⚠️ LOW_SCORE' : ''}`);

          } else {
            // ── مسار مبسط: Experience بدون Judge (للتفاعلات غير المقيَّمة) ──
            await expSvc.recordExperience({
              agentName: p.agentName,
              userId: p.userId,
              sessionId: p.sessionId,
              query: p.userQuery,
              skillUsed: p.skillUsed,
              toolsCalled: p.toolsCalled || [],
              executionMs: p.executionMs,
              success: true,            // افتراضي — لم يُقيَّم
              qualityScore: undefined,  // null = غير مقاس (ليس فشلاً)
              domain: p.domain
            });

            console.log(`[Queue] ⏭️ Task ${task.id.slice(0, 8)}: Recorded (no Judge — sampling skip)`);
            stats.skipped++;
          }
        }

        // تحديث لـ done
        await supabase!
          .from('zoon_background_queue')
          .update({ status: 'done', processed_at: new Date().toISOString() })
          .eq('id', task.id);

        stats.processed++;

      } catch (err: any) {
        console.error(`[Queue] ❌ Task ${task.id.slice(0, 8)} failed:`, err.message);

        await supabase!
          .from('zoon_background_queue')
          .update({
            status: task.attempts >= 2 ? 'failed' : 'pending',
            error_msg: String(err.message || err).slice(0, 500)
          })
          .eq('id', task.id);

        stats.failed++;
      }
    }

    console.log(`[Queue] 📊 Done: ${stats.processed} processed, ${stats.failed} failed, ${stats.skipped} skipped judge`);

  } catch (err) {
    console.error('[Queue] Fatal error:', err);
  }

  return stats;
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
