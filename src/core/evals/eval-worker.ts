// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { runAllEvals } from './eval-runner';

const supabaseAdmin = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * يُعالج مهمة eval واحدة من الـ Queue.
 * يُستدعى من: Cron Job كل 5 دقائق، أو Webhook trigger.
 */
export async function processEvalJobs(): Promise<void> {
  const { data: jobs } = await supabaseAdmin
    .from('zoon_background_queue')
    .select('*')
    .eq('task_type', 'run_full_evals')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (!jobs?.length) return;
  const job = jobs[0];
  const payload = job.payload as any;

  // تحديث الحالة → running
  await supabaseAdmin
    .from('zoon_background_queue')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', job.id);

  try {
    const summary = await runAllEvals(payload.categories);
    await supabaseAdmin
      .from('zoon_background_queue')
      .update({ status: 'completed', completed_at: new Date().toISOString(), result: summary as any })
      .eq('id', job.id);
    console.log(`[EvalWorker] ✅ Job ${job.id} completed. weightedAvg: ${(summary.weightedAvg*100).toFixed(1)}%`);
  } catch (err: any) {
    await supabaseAdmin
      .from('zoon_background_queue')
      .update({ status: 'failed', error: err.message, completed_at: new Date().toISOString() })
      .eq('id', job.id);
    console.error(`[EvalWorker] ❌ Job ${job.id} failed:`, err.message);
  }
}
