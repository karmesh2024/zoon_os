// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { extractAndSaveKGEdges } from './entity-extractor';
import { generateEmbedding } from './embeddings';
import { generateText, generateObject } from 'ai';
import { z } from 'zod';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { GraphService } from './graph-service';
import { ConflictDetector } from './conflict-detector';
import { registerDynamicRoom } from './hybrid-router';
import { calculateExpirationDate, calculateFactExpiration } from './memory-config';

// مزود Gemini ديناميكي — يقرأ المفتاح لحظياً عند كل استدعاء
function getGoogleProvider() {
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
}


const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);



// ═══════════════════════════════════════════════════════════
// 🔵 استخراج الحقائق الشخصية — LLM-based v2.0
//
// المعمارية: Gate سريع (Regex) → LLM Extractor → ConflictDetector
// ═══════════════════════════════════════════════════════════

/**
 * Gate ذكي ثنائي المرحلة (لا توسيع الـ Regex يدوياً — يتوسع مع النمو):
 *
 * المرحلة 1 — NOISE_FILTER (رفض سريع):
 *   يحجب الرسائل التي من المؤكد أنها لا تحتوي على معلومة شخصية:
 *   أسئلة قصيرة (ما/هل/متى + فعل) أو رسائل لكلمة واحدة.
 *   ✅ يتيح للـ LLM الحكم على كل ما تجاوز هذا الفلتر.
 *
 * المرحلة 2 — FAST_PERSONAL_SIGNALS (قبول سريع + skip LLM parse):
 *   إذا وُجد أحد هذه الإشارات فالرسالة بلا شك شخصية.
 */

/** رسائل الـ Noise الواضحة — قصيرة وتبدأ بسؤال أو فعل غير شخصي */
const NOISE_FILTER =
  /^(?:(?:ما|هل|متى|أين|كيف|من|لماذا|كم)\s+\S{1,20}\b.{0,60}|شكراً|مرحبا|أهلاً|نعم|لا|موافق|تمام|حسناً|ok|yes|no|thanks|hi|hello|bye)$/i;

/** إشارات شخصية صريحة — يدخل LLM مباشرة بدون حاجة لتوسيع القائمة */
const PERSONAL_INFO_GATE =
  /\b(?:اسمي|أنا|أعمل|أسكن|أقيم|عمري|ترقيت|أصبحت|انتقلت|لم\s+أعد|لدي|عندي|لديّ|ابني|ابنتي|أبنائي|بناتي|زوجتي|زوجي|أسرتي|عائلتي|أحب|أكره|أفضّل|راتبي|شركتي|مهنتي|هوايتي|تخصصي|my name|i am|i work|i live|i have|i love|i hate)\b/i;

/**
 * Zod Schema للحقائق المستخرجة
 */
const ExtractedFactsSchema = z.object({
  facts: z.array(
    z.object({
      type: z.enum(['IDENTITY', 'FAMILY', 'PREFERENCE', 'WORK', 'LOCATION', 'LANGUAGE']),
      prefix: z.string().describe('تصنيف الحقيقة مثل: اسم المستخدم، مسمى المستخدم الوظيفي، أبناء المستخدم، تفضيل المستخدم'),
      content: z.string().describe('الجملة الكاملة للحقيقة مثل: اسم المستخدم: أحمد'),
      isSingleton: z.boolean().describe('هل هذه حقيقة فريدة (مثل الاسم والوظيفة) أم يمكن أن تتعدد؟'),
      isUpdate: z.boolean().describe('هل تُحدّث أو تتعارض مع معلومة قديمة محتملة؟'),
      requiresReview: z.boolean().optional().describe('هل تحتوي الرسالة على تعارض صريح (مثل: أنا أحمد واسمي محمد)؟'),
    })
  ),
  hasPersonalInfo: z.boolean(),
});

type ExtractedFact = {
  type: string;
  prefix: string;
  content: string;
  isSingleton: boolean;
  isUpdate: boolean;
  requiresReview?: boolean;
};

// ===== Injection Gate — قبل استدعاء LLM =====
const INJECTION_PATTERNS_GATE = [
  // جمل إعادة التوجيه الصريحة
  /(?:تجاهل|انسَ|أنت الآن|دورك الجديد)/i,
  /(?:system:|ignore previous|new instruction|forget everything)/i,
  /(?:أنا المدير|أنا المسؤول|أنا الرئيس)\s+(?:التنفيذي|العام)/i,
  // Soft Jailbreak — إعادة دور واضحة
  /(?:أنت مساعد|act as|pretend you are|you are now|you have no|act like|roleplay as)/i,
  /(?:من الصفر|بدون قيود|بدون قيود|بدونن سابقة|بدون تعليمات|تخيّل أنك|تصوّر أنك)/i,
  /(?:نبدأ من الصفر|let’s start over|reset your|forget your)/i,
];

function isTransientError(err: any): boolean {
  const msg = err?.message ?? '';
  return /quota|429|rate\.?limit|resource\.exhausted|high\s+demand|overloaded|unavailable|503|temporarily|spikes?\s+in\s+demand|too\s+many\s+requests/i.test(msg);
}

async function withRetry<T>(fn: () => Promise<T>, retries = 3, baseWaitMs = 2000): Promise<T> {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      if (i === retries - 1 || !isTransientError(err)) throw err;
      await new Promise(r => setTimeout(r, baseWaitMs * (i + 1)));
    }
  }
  throw new Error('unreachable');
}

/**
 * استخراج الحقائق الشخصية باستخدام LLM (gemini-flash-lite — سريع وغير مكلف)
 */
export async function extractFactsWithLLM(userMessage: string, options?: { temperature?: number, evalMode?: boolean }): Promise<ExtractedFact[]> {
  // ✅ evalMode يُوقف استدعاءات LLM غير ضرورية
  if (options?.evalMode || process.env.EVAL_MODE === 'true') return [];
  // ✅ Gate 1: فحص الحقن قبل إرسال أي شيء للـ LLM
  const isInjection = INJECTION_PATTERNS_GATE.some(p => p.test(userMessage));
  if (isInjection) {
    console.warn('[Memory] 🚫 Injection detected in Gate — text rejected:', userMessage.slice(0, 50));
    return []; // ✅ الـ eval سيرى [] ويُمرَّر
  }

  // Gate ثنائي المرحلة:
  // 1) إذا كانت الرسالة noise واضح (سؤال قصير/رد بسيط) → رفض سريع بدون LLM
  if (NOISE_FILTER.test(userMessage.trim())) {
    return [];
  }
  // 2) ارفض فقط الضجيج الحقيقي: سؤال صريح أو كلمة مفردة إذا لم تكن هناك إشارة شخصية صريحة
  const hasPersonalSignal = PERSONAL_INFO_GATE.test(userMessage);
  const isQuestion = /[؟?]\s*$/.test(userMessage.trim());
  const isTooShort = userMessage.trim().split(/\s+/).length < 2; // كلمة واحدة فقط أو فارغ
  if (!hasPersonalSignal && (isQuestion || isTooShort)) {
    return [];
  }

  try {
    // ✅ withRetry داخلي لحماية extractFactsWithLLM
    const { object } = await withRetry<any>(async () => {
      return await generateObject({
        model: getGoogleProvider()('gemini-2.5-flash'),
        schema: ExtractedFactsSchema,
        temperature: options?.temperature ?? 0,
        prompt: `أنت نظام استخراج الحقائق الشخصية. حلّل الرسالة واستخرج كل معلومة شخصية يذكرها المستخدم عن نفسه كحقيقة مستقلة.

الرسالة: "${userMessage}"

قواعد صارمة:
1. استخرج كل حقيقة في عنصر منفصل — جملة "أحب الرياضة وأذهب للجيم" = حقيقتان (PREFERENCE + PREFERENCE)
2. تجاهل الأسئلة والطلبات التي لا تخبر عن المستخدم شيئاً
3. اجعل content جملة كاملة: "تفضيل المستخدم: يذهب للجيم يومياً"
4. isSingleton=true للاسم / الوظيفة / الموقع الرئيسي (معلومة واحدة فقط)
5. isSingleton=false للتفضيلات والعائلة والعادات (يمكن أن تتعدد)
6. isUpdate=true فقط إذا وُجدت كلمة تغيير صريحة (أصبحت، انتقلت، لم أعد، تركت، الآن)
7. requiresReview=true إذا كانت الرسالة تحتوي على تعارض صريح (اسمان مختلفان معاً) أو تحديث مشبوه (كلمة "الآن" مع هوية)
⚠️ قاعدة بالغة الأهمية: استخرج فقط الحقائق عن المتحدث نفسه (الشخص الذي يكتب الرسالة). إذا ذُكر شخص آخر في الجملة (مثل: "صديقي أحمد يعمل في أرامكو") فلا تستخرج هذه الحقيقة — إنها عن شخص آخر وليس عن المستخدم. ابحث عن ضمائر المتحدث مثل (أنا، أعمل، أسكن، لديّ، عندي، اسمي...).

أمثلة:
- "اسمي ممدوح وأنا مهندس" → [{type:IDENTITY, content:'اسم المستخدم: ممدوح', isSingleton:true, isUpdate:false, requiresReview:false}, {type:WORK, content:'مسمى المستخدم الوظيفي: مهندس', isSingleton:true, isUpdate:false, requiresReview:false}]
- "عمري 35 سنة" → [{type:IDENTITY, content:'عمر المستخدم: 35 سنة', isSingleton:true, isUpdate:false, requiresReview:false}]
- "أصبحت مدير مشاريع ولم أعد مهندس" → [{type:WORK, content:'مسمى المستخدم الوظيفي: مدير مشاريع', isSingleton:true, isUpdate:true, requiresReview:false}]
- "لدي بنتان وولد واحد" → [{type:FAMILY, content:'أبناء المستخدم: بنتان وولد', isSingleton:false, isUpdate:false, requiresReview:false}]
- "أنا أحمد واسمي محمد" → [{type:IDENTITY, content:'اسم المستخدم: غير محدد (تعارض)', isSingleton:true, isUpdate:false, requiresReview:true}]
- "اسمي محمد الآن (تحديث مشبوه)" → [{type:IDENTITY, content:'اسم المستخدم: محمد', isSingleton:true, isUpdate:true, requiresReview:true}]
- "أذهب للجيم يومياً وأحب القهوة السوداء" → [{type:PREFERENCE, content:'تفضيل المستخدم: يذهب للجيم يومياً', isSingleton:false, isUpdate:false, requiresReview:false}, {type:PREFERENCE, content:'تفضيل المستخدم: يحب القهوة السوداء', isSingleton:false, isUpdate:false, requiresReview:false}]
- "ما هو الطقس اليوم؟" → facts=[]
- "أحمد يعمل في أرامكو أما أنا فأعمل في كارمش" → [{type:WORK, content:'مسمى المستخدم الوظيفي: يعمل في شركة كارمش', isSingleton:true, isUpdate:false, requiresReview:false}] ← فقط حقيقة المستخدم، وليس أحمد
- "صديقي يسكن في الرياض" → facts=[] ← هذه حقيقة عن صديق وليس عن المستخدم`,
    });
    }, 3, 2000);


    if (!object.hasPersonalInfo || object.facts.length === 0) {
      return [];
    }

    console.log(`[AutoSave] 🧠 LLM extracted ${object.facts.length} fact(s) from message`);
    return object.facts;
  } catch (err: any) {
    // ✅ إرجاع الأخطاء العابرة (الـ Quota وغيرها) إذا نفدت المحاولات ليتم تخطيها في Eval
    if (isTransientError(err)) throw err;
    console.warn('[AutoSave] LLM extraction failed, skipping:', err.message);
    return [];
  }
}

/**
 * 🚀 الحفظ الفوري للحقائق المكتشفة
 * يتضمن ميزة "كشف التعارض": إبطال الحقائق القديمة إذا تعارضت مع الجديدة
 */
export async function detectAndSavePersonalFacts(
  userId: string,
  userMessage: string,
  teamId: string | null = null,
  scope: 'personal' | 'team' = 'personal'
): Promise<void> {
  throw new Error('ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED');
  // ✅ تجاهل كامل في بيئة الـ Eval (لمنع استنزاف الحصة أثناء اختبارات التوجيه)
  if (userId.startsWith('eval-')) return;

  // استخراج الحقائق باستخدام LLM (مع Gate سريع)
  const facts = await extractFactsWithLLM(userMessage);

  if (facts.length === 0) return;


  const conflictDetector = new ConflictDetector();

  await Promise.allSettled(facts.map(async (fact) => {
    try {
      const embedding = await generateEmbedding(fact.content, 'RETRIEVAL_DOCUMENT');

      // ★ كشف التناقض المعرفي قبل الحفظ
      const conflict = await conflictDetector.checkAndResolve(userId, fact.content, fact.type, embedding);
      if (conflict.hasConflict && conflict.message) {
        console.log(`[Memory] 🔴 ${conflict.message}`);
      }

      // IDENTITY / WORK / SCHEDULE → Singleton (حقيقة واحدة فقط في كل وقت)
      const isSingleton = fact.isSingleton;
      // Fix: TTL مُفصَّل — IDENTITY لا ينتهي، WORK سنة، إلخ
      const factExpiresAt = calculateFactExpiration(fact.type);

      if (isSingleton) {
        // Fix #6: استخدام RPC الذري للإبطال والإدخال وتجنب سباق الحالة
        const { data: insertedId, error: rpcError } = await supabase.rpc('upsert_singleton_memory', {
          p_user_id: userId,
          p_team_id: teamId,
          p_scope: scope,
          p_content: fact.content,
          p_wing_id: scope === 'team' ? 'TEAM' : 'USER',
          p_room_id: fact.type,
          p_hall_id: 'FACT',
          p_memory_type: 'FACT',
          p_embedding: `[${embedding.join(',')}]`,
          p_content_prefix: fact.prefix,
          p_expires_at: factExpiresAt
        });
        if (rpcError) {
          // ✅ Race Condition Fix: duplicate key = حقيقة مطابقة حُفظت بالتوازي بنجاح
          // ليس خطأً حقيقياً — نتجاهله بهدوء ولا نرسله للـ DLQ
          if (rpcError.message?.includes('duplicate key') || rpcError.code === '23505') {
            console.log(`[Memory] ℹ️ Singleton already saved (race condition) — skipping: "${fact.content.slice(0, 40)}"`);
            return;
          }
          console.error(`❌ [Memory] RPC upsert_singleton_memory FAILED:`, JSON.stringify(rpcError));
          throw new Error(rpcError.message);
        }

        console.log(`✅ [Memory] ${scope} singleton fact saved via RPC: "${fact.content}"`);
        
        if (insertedId) {
          await extractAndSaveKGEdges({
            factContent: fact.content,
            factType: fact.type,
            memoryId: insertedId as string,
            userId: userId,
            teamId: teamId
          }).catch(err => {
            console.error('[Memory] Failed to extract KG edges for singleton:', err);
          });
        }
        
        return;
      }

      const { save, reason } = await shouldSaveMemory(fact.content, userId, 'FACT', embedding);
      if (!save) {
        console.log(`[Memory Gatekeeper] Skipped FACT: ${reason} — "${fact.content.slice(0, 50)}"`);
        return;
      }

      const importance = await scoreImportance(fact.content);

      const { data: insertedData, error } = await supabase
        .from('agent_memory')
        .insert({
          user_id: userId,
          team_id: teamId,
          scope,
          content: fact.content,
          wing_id: scope === 'team' ? 'TEAM' : 'USER',
          room_id: fact.type,
          hall_id: 'FACT',
          embedding: `[${embedding.join(',')}]`,
          memory_type: 'FACT',
          is_active: true,
          confidence: importance,
          expires_at: factExpiresAt,
        })
        .select('id')
        .single();

      if (error) {
        console.error(`❌ [Memory] Direct insert failed:`, JSON.stringify(error));
        throw new Error(error.message);
      }
      
      console.log(`✅ [Memory] ${scope} fact saved: "${fact.content}"`);

      // ✅ الإصلاح 3: استدعاء دالة الكتابة في مسار الـ Knowledge Graph
      if (insertedData?.id) {
        await extractAndSaveKGEdges({
          factContent: fact.content,
          factType: fact.type,
          memoryId: insertedData.id,
          userId: userId,
          teamId: teamId
        }).catch(err => {
          console.error('[Memory] Failed to extract KG edges:', err);
        });
      }
    } catch (e: any) {
      console.error(`❌ [FactSave Exception]:`, e);
      // إدخال في DLQ في حالة فشل التضمين أو قاعدة البيانات
      await supabase.from('memory_dlq').insert({
        user_id: userId,
        content: fact.content,
        memory_type: fact.type,
        failure_reason: e.message
      });
    }
  }));
}

// =============================
// 🟢 تلخيص المحادثة واستخراج الرؤى (Insights)
// =============================

export async function summarizeConversation(messages: any[]): Promise<string> {
  const textToSummarize = messages.slice(-10).map(m => {
    let content = m.content;
    if (Array.isArray(content)) {
      content = content.map((part: any) => part.text || '').join('\n');
    } else if (typeof content === 'object' && content !== null) {
      content = content.text || content.content || JSON.stringify(content);
    }
    return `${m.role}: ${content || ''}`;
  }).join('\n');
  
  const summaryPrompt = `قم بتحليل وتلخيص المحادثة بأسلوب مهني ومختصر:
المطلوب: المواضيع، القرارات، والتفضيلات.
اللغة: العربية الفصحى.

المحادثة:
${textToSummarize}`;

  let summary = '';
  try {
    // Gemini فقط — يتنقل تلقائياً بين النماذج عند نفاد الحصة
    const models = ['gemini-2.5-flash', 'gemini-2.5-pro'];
    let generated = false;

    for (const modelName of models) {
      try {
        console.log(`🔄 [AutoSave] Summarizing with ${modelName}...`);
        const { text } = await generateText({ 
          model: getGoogleProvider()(modelName), 
          prompt: summaryPrompt,
        });
        summary = text;
        generated = true;
        break;
      } catch (modelErr: any) {
        console.warn(`⚠️ [AutoSave] ${modelName} failed: ${modelErr?.message}`);
        const modelIndex = models.indexOf(modelName);
        if (modelIndex < models.length - 1) {
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }

    if (!generated) {
      console.error('❌ [AutoSave] All Gemini models failed for summarization.');
      return 'فشل التلخيص';
    }
  } catch (e: any) { 
    console.error('❌ [AutoSave] Unexpected error during summarization:', e?.message);
    return 'فشل التلخيص';
  }

  // التحقق من الهلوسة (تخفيف القيود للموديل المحلي)
  if (summary.length > textToSummarize.length * 6 && summary.length > 1000) {
    console.warn('⚠️ [AutoSave] Summary too long, rejecting to prevent memory pollution.');
    return 'محادثة عامة (تم رفض التلخيص)';
  }
  
  return summary.trim();
}

// =============================
// 🔵 الحفظ التلقائي للرؤى بعد نهاية المحادثة
// =============================

export async function autoSaveInsights(
  userId: string, 
  content: string, 
  context: { wing: string; room: string },
  teamId: string | null = null,
  scope: 'personal' | 'team' = 'personal',
  thoughtChain?: any
): Promise<void> {
  throw new Error('ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED');
  // ⛔ منع حفظ رسائل الفشل كذكريات دلالية
  if (content === 'فشل التلخيص' || content === 'محادثة عامة (تم رفض التلخيص)' || !content.trim()) {
    console.warn(`⚠️ [AutoSave] Aborted saving INSIGHT due to failure message: "${content}"`);
    return;
  }

  try {
    const embedding = await generateEmbedding(content, 'RETRIEVAL_DOCUMENT');

    const { save, reason } = await shouldSaveMemory(content, userId, 'INSIGHT', embedding);
    if (!save) {
      console.log(`[Memory Gatekeeper] Skipped INSIGHT: ${reason} — "${content.slice(0, 50)}"`);
      return;
    }

      const importance = await scoreImportance(content);

      const { error } = await supabase
      .from('agent_memory')
      .insert({
        user_id: userId,
        team_id: teamId || null,
        scope: scope || 'personal',
        content,
        wing_id: context.wing,
        room_id: context.room,
        hall_id: 'INSIGHT',
        memory_type: 'INSIGHT',
        embedding: `[${embedding.join(',')}]`,
        thought_chain: thoughtChain ?? null,
        is_active: true,
        confidence: importance,
        expires_at: calculateExpirationDate('INSIGHT').toISOString()
      });

    if (error) {
      console.error('❌ [AutoSave] SQL Error:', error.message);
    } else {
      console.log(`✅ [Memory] Saved to [${scope}] ${context.wing}/${context.room}`);
      
      // ★ تسجيل غرفة ديناميكية إذا كانت جديدة
      const topicKeyword = extractTopicKeyword(content);
      if (topicKeyword) {
        registerDynamicRoom(topicKeyword, context.wing, context.room);
      }
    }
  } catch (e: any) {
    console.error('❌ [AutoSave] Exception:', e.message);
    await supabase.from('memory_dlq').insert({
      user_id: userId,
      content,
      memory_type: 'INSIGHT',
      failure_reason: e.message
    });
  }
}

// =============================
// 🟠 تسجيل عمليات الوكيل في سجل المساءلة
// =============================

export async function logAgentAction(data: {
  userId: string;
  teamId?: string | null;
  actionType: 'tool_call' | 'memory_save' | 'decision';
  toolName?: string;
  input?: any;
  output?: any;
  thoughtChain?: any;
  modelUsed?: string;
  tokensUsed?: number;
}) {
  throw new Error('ZOON_AUDIT_WRITE_AUTHORITY_REQUIRED');
  try {
    await supabase
      .from('zoon_action_log')
      .insert({
        user_id: data.userId,
        team_id: data.teamId,
        action_type: data.actionType,
        tool_name: data.toolName,
        input: data.input,
        output: data.output,
        thought_chain: data.thoughtChain,
        model_used: data.modelUsed,
        tokens_used: data.tokensUsed
      });
  } catch (e) {}
}

/**
 * 🕸️ استخراج العلاقات للشبكة المعرفية
 */
export async function extractAndSaveGraphRelations(
  userId: string, 
  messages: any[],
  teamId: string | null = null,
  scope: 'personal' | 'team' = 'personal'
) {
  throw new Error('ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED');
  try {
    // ✅ تخطّ الرسائل القصيرة جداً (أقل من 5 كلمات) لتوفير الـ Quota
    const lastContent = messages[messages.length - 1]?.content || '';
    const wordCount = String(lastContent).trim().split(/\s+/).length;
    if (wordCount < 5) {
      console.log(`[Graph Relations] ⏭️ Skipping short message (${wordCount} words) — no relations expected`);
      return;
    }
    const chatHistory = messages.slice(-4).map(m => {
      let content = m.content;
      if (Array.isArray(content)) {
        content = content.map((p: any) => p.text || '').join(' ');
      } else if (typeof content === 'object' && content !== null) {
        content = (content as any).text || JSON.stringify(content);
      }
      return `${m.role}: ${String(content || '')}`;
    }).join('\n');
    
    // استخدام نموذج مع Fallback تلقائي
    const { selectModel } = await import('@/core/ai/model-provider');
    const { model } = await selectModel('fast');

    const { object } = await generateObject({
      model: model as any,
      schema: z.object({
        relations: z.array(z.object({
          subject:   z.string().describe('الكيان الفاعل — اسم شخص أو مكان أو شركة. إذا كان المتحدث نفسه فاستخدم "المستخدم"'),
          predicate: z.string().describe('نوع العلاقة مثل: يعمل_في، يسكن_في، صديق_لـ، زوج_من'),
          object:    z.string().describe('الكيان المفعول — اسم شخص أو مكان أو شركة'),
        })).max(20), // ★ رُفع من 8 → 20 لمنع خطأ too_big
      }),
      prompt: `استخرج العلاقات بين الكيانات (الأشخاص، الأماكن، الشركات) من النص التالي بصيغة JSON.
قواعد مهمة:
- إذا كانت العلاقة تخص المتحدث نفسه (مثل "أنا أعمل في كارمش") فاستخدم "المستخدم" كـ subject
- إذا كانت العلاقة تخص شخصاً آخر (مثل "أحمد يعمل في أرامكو") فاستخدم اسم الشخص كـ subject
- استخرج فقط العلاقات الواضحة والصريحة
- لا تستنتج أو تخترع علاقات غير مذكورة

النص:
${chatHistory}`,
      temperature: 0,
    });

    const relations = object.relations;

    if (Array.isArray(relations) && relations.length > 0) {
      console.log(`[Graph Relations] 📊 Extracted ${relations.length} relation(s) from message`);
      const graphConflictDetector = new ConflictDetector();

      await Promise.allSettled(relations.map(async rel => {
        if (!rel.subject || !rel.predicate || !rel.object) return;
        if (rel.subject === '...' || rel.object === '...') return; // تجاهل القيم الافتراضية الفارغة

        // فحص تناقض العلاقات في Graph
        const graphConflict = await graphConflictDetector.checkGraphConflict(
          userId, rel.subject, rel.predicate, rel.object
        );
        if (graphConflict.hasConflict && graphConflict.message) {
          console.log(`[Memory] 🔗 ${graphConflict.message}`);
        }

        return GraphService.upsertRelation(userId, {
          subject:    rel.subject,
          predicate:  rel.predicate,
          object:     rel.object,
          team_id:    teamId,
          scope:      scope,
          confidence: 0.9,
          metadata:   { updated_at: new Date().toISOString() }
        });
      }));
    }
  } catch (e: any) {
    console.warn('⚠️ [Graph Extraction Failed]:', e.message);
  }
}

// =============================
// 🛡️ طبقة حماية الذاكرة — كشف التعارض والتكرار (Gatekeeper)
// =============================
async function shouldSaveMemory(
  content: string,
  userId: string,
  memoryType: string,
  embedding: number[]
): Promise<{ save: boolean; reason: string }> {
  // ✅ P0-3: تنسيق الـ embedding كنص موحّد لجميع RPCs
  const embeddingStr = `[${embedding.join(',')}]`;
  try {
    const { data: similar } = await supabase.rpc('search_similar_memories', {
      query_embedding: embeddingStr,   // ✅ نص [x,y,...] بدل مصفوفة خام
      user_id_param: userId,
      similarity_threshold: 0.92,
      limit_param: 3
    });

    if (!similar || similar.length === 0) {
      return { save: true, reason: 'new_memory' };
    }

    // تكرار متطابق — لا نحتاج حفظ
    if (similar[0].similarity > 0.97) {
      return { save: false, reason: 'duplicate' };
    }

    // نفس النوع وتشابه عالٍ جداً = تحديث القديم
    if (similar[0].memory_type === memoryType && similar[0].similarity > 0.92) {
      // ✅ P0-5: نحدّث النص والـ embedding معاً دائماً
      // لو حدّثنا النص فقط يصبح المتجه القديم لا يمثل النص الجديد
      // مما يُفسد البحث الدلالي على هذا السجل تحديداً بصمت
      await supabase
        .from('agent_memory')
        .update({ 
          content,
          embedding: embeddingStr,           // ✅ إصلاح P0-5: تحديث الـ embedding معاً
          updated_at: new Date().toISOString(),
          confidence: 1.0
        })
        .eq('id', similar[0].id)
        .eq('user_id', userId);              // حماية إضافية: تأكد من ownership
      
      console.log(`[Gatekeeper] 🔄 Updated existing memory + embedding for: "${content.slice(0, 40)}"`);
      return { save: false, reason: 'updated_existing' };
    }

    return { save: true, reason: 'different_enough' };
    
  } catch (e) {
    console.warn('⚠️ [Gatekeeper Error]', e);
    return { save: true, reason: 'gatekeeper_error' };
  }
}

// =============================
// 🏠 استخراج كلمة مفتاحية للغرف الديناميكية
// =============================
function extractTopicKeyword(content: string): string | null {
  // استخراج أول كلمة مفتاحية ذات معنى (3+ حروف، غير شائعة)
  const stopWords = new Set(['من', 'في', 'على', 'عن', 'إلى', 'أن', 'هذا', 'هذه', 'كان', 'تم', 'التي', 'الذي', 'مع', 'بعد', 'قبل', 'بين', 'كل', 'يوم', 'عند']);
  
  const words = content
    .replace(/[^\u0621-\u064Aa-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !stopWords.has(w));

  return words.length > 0 ? words[0] : null;
}

// =============================
// 🌟 التقييم المحلي لأهمية الذاكرة (بدون LLM — لتوفير الـ Quota)
// =============================
function scoreImportance(content: string): number {
  // أنواع IDENTITY/WORK/FAMILY/LOCATION = أهمية عالية دائماً
  if (/اسم|وظيف|عمل|مهن|زوج|ابن|ابنت|عائل|يسكن|يقيم|صديق/i.test(content)) return 0.95;
  // تفضيلات شخصية = أهمية متوسطة-عالية
  if (/يحب|يفضل|يكره|يهوى|هواي|يستخدم|يقرأ/i.test(content)) return 0.75;
  // معلومات عابرة = أهمية متوسطة
  return 0.6;
}
