// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { generateEmbedding } from '@/core/memory/embeddings';
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';

const supabaseAdmin = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

function getGoogleProvider() {
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
}

/**
 * يستخرج الاستنتاجات المُركبة (Reflections) من ذكريات المستخدم الأخيرة.
 * مفصولة عن الـ API لتمكين اختبارها مباشرة في Evals.
 */
export async function reflectUserMemory(params: {
  userId: string;
  teamId: string | null;
}): Promise<{ reflected: number; message?: string; error?: string; reflections?: Array<{ synthesis: string }> }> {
  try {
    const { userId, teamId } = params;

    if (!userId) {
      throw new Error('userId is required');
    }

    // 1. استخراج الذكريات الحديثة (خلال آخر 30 يوم)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: recent, error } = await supabaseAdmin
      .from('agent_memory')
      .select('id, content, room_id, confidence')
      .eq('user_id', userId)
      .eq('is_active', true)
      .gte('created_at', thirtyDaysAgo)
      .limit(50);

    if (error) throw error;

    if (!recent || recent.length === 0) {
      return { reflected: 0, message: 'No recent memories to reflect on' };
    }

    // 2. تجميع الذكريات حسب الغرفة (Room)
    const byRoom = recent.reduce((acc, m) => {
      (acc[m.room_id] ??= []).push(m);
      return acc;
    }, {} as Record<string, any[]>);

    let count = 0;
    const reflections = [];

    // 3. تحليل ودمج الذكريات المتقاربة
    for (const [roomId, mems] of Object.entries(byRoom)) {
      if (mems.length < 3) continue; // دمج الغرف التي تحتوي على 3 ذكريات أو أكثر فقط

      try {
        const { object } = await generateObject({
          model: getGoogleProvider()('gemini-2.5-flash'),
          schema: z.object({
            synthesis: z.string().max(200),
            importance: z.number().min(1).max(10),
            isWorthSaving: z.boolean()
          }),
          prompt: `بناءً على الحقائق والملاحظات التالية للمستخدم:\n${mems.map(m => `- ${m.content}`).join('\n')}\nاصنع رؤية مُركَّبة واستنتاجاً موحداً (200 حرف max). قيّم أهمية الاستنتاج من (1-10). هل يستحق هذا الاستنتاج الحفظ كذاكرة طويلة الأمد (Reflection)؟`,
          temperature: 0.3
        });

        if (!object.isWorthSaving) continue;

        const emb = await generateEmbedding(object.synthesis, 'RETRIEVAL_DOCUMENT');
        
        await supabaseAdmin.from('agent_memory').insert({
          user_id: userId,
          team_id: teamId || null,
          scope: 'personal',
          content: object.synthesis,
          room_id: roomId,
          hall_id: 'REFLECTION',
          memory_type: 'REFLECTION',
          embedding: emb,
          is_active: true,
          confidence: object.importance / 10,
          expires_at: null // Reflection لا ينتهي بسهولة
        });
        
        count++;
        reflections.push({ synthesis: object.synthesis });
      } catch (e: any) {
        console.warn(`[Reflection] فشل استنتاج الغرفة ${roomId}:`, e.message);
      }
    }

    return { reflected: count, reflections };

  } catch (err: any) {
    return { reflected: 0, error: err.message };
  }
}
