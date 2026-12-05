// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { generateEmbedding } from './embeddings';
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';

/**
 * Conflict Detector — كاشف التناقض المعرفي v4.0 (NLI-based)
 * 
 * يكتشف التناقضات عندما تتعارض حقيقة جديدة مع حقيقة قديمة باستخدام Natural Language Inference (NLI) عبر نموذج لغوي صغير وسريع.
 */

const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

function getGoogleProvider() {
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
}

export interface ConflictResult {
  hasConflict: boolean;
  conflictingMemoryId?: string;
  conflictingContent?: string;
  conflictType: 'none' | 'explicit_contradiction' | 'semantic_override' | 'temporal_update';
  resolution: 'none' | 'old_deactivated' | 'merged';
  message?: string;
}

export class ConflictDetector {

  /**
   * فحص حقيقة جديدة ضد الذاكرة الموجودة
   * يُستدعى قبل حفظ أي حقيقة جديدة
   */
  async checkAndResolve(
    userId: string,
    newContent: string,
    memoryType: string,
    newEmbedding: number[]
  ): Promise<ConflictResult> {
    throw new Error('ZOON_MEMORY_CONFLICT_MUTATION_AUTHORITY_REQUIRED');
    try {
      // 1. البحث عن ذكريات مشابهة دلالياً باستخدام search_similar_memories (SECURITY DEFINER)
      const { data: similar, error: searchErr } = await supabase.rpc('search_similar_memories', {
        query_embedding: `[${newEmbedding.join(',')}]`,
        user_id_param: userId,
        similarity_threshold: 0.60,
        limit_param: 5,
      });

      if (searchErr) {
        console.warn('[ConflictDetector] search_similar_memories failed:', searchErr.message);
        return { hasConflict: false, conflictType: 'none', resolution: 'none' };
      }

      if (!similar || similar.length === 0) {
        return { hasConflict: false, conflictType: 'none', resolution: 'none' };
      }

      console.log(`[ConflictDetector] 🔍 Found ${similar.length} similar memories to check against: "${newContent.slice(0, 50)}"`);

      // 2. فحص كل ذاكرة مشابهة
      for (const mem of similar) {
        const similarity = mem.similarity as number;

        // تشابه شبه متطابق (> 0.92) — Gatekeeper يتعامل مع هذا
        if (similarity > 0.92) {
          console.log(`[ConflictDetector] ⏭️ Skipping near-identical memory (similarity: ${similarity.toFixed(2)})`);
          continue;
        }

        // تشابه عالٍ (0.60 - 0.92) — نقطة خطر التناقض
        if (similarity >= 0.60) {
          console.log(`[ConflictDetector] ⚠️ Checking potential conflict (similarity: ${similarity.toFixed(2)}): "${mem.content?.slice(0, 50)}"`);
          
          // فحص التناقض الصريح باستخدام NLI
          const nliResult = await this.detectContradictionNLI(newContent, mem.content);

          if (nliResult.isContradiction) {
            await this.deactivateOldMemory(mem.id, newContent);

            const msg = `⚡ تناقض مكتشف: "${mem.content?.slice(0, 50)}" ← تم تحديثه بـ: "${newContent.slice(0, 50)}"`;
            console.log(`[ConflictDetector] ${msg}`);
            await this.logConflict(userId, mem, newContent, 'explicit_contradiction');

            return {
              hasConflict: true,
              conflictingMemoryId: mem.id,
              conflictingContent: mem.content,
              conflictType: 'explicit_contradiction',
              resolution: 'old_deactivated',
              message: msg,
            };
          }

          // فحص التحديث الزمني (نفس الموضوع لكن معلومات محدّثة)
          if (similarity >= 0.70 && nliResult.isUpdate) {
            await this.deactivateOldMemory(mem.id, newContent);

            const msg = `📝 تحديث زمني: "${mem.content?.slice(0, 50)}" → "${newContent.slice(0, 50)}"`;
            console.log(`[ConflictDetector] ${msg}`);
            await this.logConflict(userId, mem, newContent, 'temporal_update');

            return {
              hasConflict: true,
              conflictingMemoryId: mem.id,
              conflictingContent: mem.content,
              conflictType: 'temporal_update',
              resolution: 'old_deactivated',
              message: msg,
            };
          }
        }
      }

      return { hasConflict: false, conflictType: 'none', resolution: 'none' };
    } catch (err: any) {
      console.warn('[ConflictDetector] Error (non-blocking):', err.message);
      return { hasConflict: false, conflictType: 'none', resolution: 'none' };
    }
  }

  /**
   * كشف التناقض الصريح باستخدام NLI عبر LLM
   */
  private async detectContradictionNLI(newText: string, oldText: string): Promise<{ isContradiction: boolean, isUpdate: boolean, reason: string }> {
    try {
      const { object } = await generateObject({
        model: getGoogleProvider()('gemini-2.5-flash'),
        schema: z.object({
          relationship: z.enum(['CONTRADICTION', 'UPDATE', 'NEUTRAL', 'ENTAILMENT']),
          reasoning: z.string()
        }),
        prompt: `حدد العلاقة المنطقية (NLI) بين الجملتين التاليتين:
القديمة: "${oldText}"
الجديدة: "${newText}"

- اختر CONTRADICTION إذا كانت الجملتان مستحيل أن تكونا صحيحتين معاً (مثال: أحب القهوة vs أكره القهوة).
- اختر UPDATE إذا كانت الجملة الجديدة تُحدث بيانات القديمة بشكل منطقي بمرور الزمن (مثال: مدير قسم المبيعات vs أصبحت مدير قطاع التجزئة).
- اختر ENTAILMENT إذا كانتا تحملان نفس المعنى.
- اختر NEUTRAL إذا لم تكونا متعارضتين.
أجب بدقة.`
      });

      return {
        isContradiction: object.relationship === 'CONTRADICTION',
        isUpdate: object.relationship === 'UPDATE',
        reason: object.reasoning
      };
    } catch (e) {
      console.warn('[ConflictDetector] NLI Failed, falling back to false.', e);
      return { isContradiction: false, isUpdate: false, reason: 'NLI API Error' };
    }
  }

  /**
   * إبطال ذاكرة قديمة (valid_to = now)
   */
  private async deactivateOldMemory(memoryId: string, replacedBy: string): Promise<void> {
    const { error } = await supabase
      .from('agent_memory')
      .update({
        is_active: false,
        valid_to: new Date().toISOString(),
      })
      .eq('id', memoryId);

    if (error) {
      console.warn('[ConflictDetector] Failed to deactivate old memory:', error.message);
    } else {
      console.log(`[ConflictDetector] ✅ Old memory deactivated: ${memoryId}`);
    }
  }

  /**
   * تسجيل التناقض في سجل المساءلة
   */
  private async logConflict(
    userId: string,
    oldMemory: any,
    newContent: string,
    conflictType: string
  ): Promise<void> {
    try {
      await supabase.from('zoon_action_log').insert({
        user_id: userId,
        action_type: 'decision',
        tool_name: 'conflict_detector',
        input: { old_content: oldMemory.content, new_content: newContent },
        output: { conflict_type: conflictType, old_id: oldMemory.id, resolution: 'old_deactivated' },
        thought_chain: {
          step: 'conflict_resolution',
          similarity: oldMemory.similarity,
          reasoning: `تم اكتشاف تناقض من نوع ${conflictType}. تم إبطال الذاكرة القديمة وحفظ الجديدة.`
        }
      });
    } catch (e) {
      // non-blocking
    }
  }

  /**
   * فحص تناقض العلاقات في Knowledge Graph
   */
  async checkGraphConflict(
    userId: string,
    subject: string,
    predicate: string,
    newObject: string
  ): Promise<ConflictResult> {
    throw new Error('ZOON_MEMORY_CONFLICT_MUTATION_AUTHORITY_REQUIRED');
    try {
      const { data: existing } = await supabase
        .from('zoon_knowledge_graph')
        .select('id, subject, predicate, object')
        .eq('user_id', userId)
        .eq('subject', subject)
        .eq('predicate', predicate)
        .eq('is_active', true)
        .limit(1);

      if (existing && existing.length > 0 && existing[0].object !== newObject) {
        // تناقض: نفس subject+predicate لكن object مختلف
        await supabase
          .from('zoon_knowledge_graph')
          .update({ is_active: false, valid_to: new Date().toISOString() })
          .eq('id', existing[0].id);

        const msg = `🔗 تناقض في Graph: "${subject} ${predicate} ${existing[0].object}" → "${subject} ${predicate} ${newObject}"`;
        console.log(`[ConflictDetector] ${msg}`);

        return {
          hasConflict: true,
          conflictingContent: `${subject} ${predicate} ${existing[0].object}`,
          conflictType: 'semantic_override',
          resolution: 'old_deactivated',
          message: msg
        };
      }

      return { hasConflict: false, conflictType: 'none', resolution: 'none' };
    } catch (err) {
      return { hasConflict: false, conflictType: 'none', resolution: 'none' };
    }
  }
}
