// @ts-nocheck
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { invalidateEntityCache } from './kg-entity-resolver';

// ════════════════════════════════════════════════════════════════
// 🔒 Service client مباشر — مع حقن user_id يدوياً في كل عملية
// ════════════════════════════════════════════════════════════════
const serviceClient = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

const EdgeSchema = z.object({
  subject:    z.string(),
  predicate:  z.string(),
  object:     z.string(),
  confidence: z.number().min(0).max(1).default(1.0),
});

const ExtractedEdgesSchema = z.object({
  edges: z.array(EdgeSchema).max(5),
});

// ===== Helpers =====
function inferEntityType(predicate: string): string {
  if (predicate.includes('يعمل') || predicate.includes('شركة')) return 'ORGANIZATION';
  if (predicate.includes('يسكن') || predicate.includes('يعيش')) return 'LOCATION';
  if (predicate.includes('مشروع')) return 'PROJECT';
  return 'CONCEPT';
}

function isSingletonPredicate(predicate: string): boolean {
  const singletons = ['اسمه', 'عمره', 'تاريخ_ميلاده', 'الجنسية', 'يسكن_في', 'رقم_الهاتف'];
  return singletons.includes(predicate);
}

// ✅ إصلاح: إرجاع مصفوفة فارغة عند فشل LLM
// الذاكرة تظل محفوظة في agent_memory — فقط بدون KG edges
// أفضل من تلويث الـ KG بعلاقات ضعيفة بلا معنى
function simpleFallbackExtract(content: string, type: string): z.infer<typeof EdgeSchema>[] {
  console.warn(`[KG Extractor] ⏭️ LLM failed — returning empty (no KG pollution)`);
  return [];
}

/**
 * يستخرج الكيانات والعلاقات من حقيقة محفوظة ويكتبها في الـ KG.
 * يُستدعى بعد كل upsert ناجح في agent_memory.
 */
export async function extractAndSaveKGEdges(params: {
  factContent: string;
  factType:    string;
  memoryId:    string;
  userId:      string;
  teamId:      string | null;
}): Promise<void> {
  throw new Error('ZOON_KNOWLEDGE_GRAPH_WRITE_AUTHORITY_REQUIRED');
  const { factContent, factType, memoryId, userId, teamId } = params;

  console.log(`[KG Extractor] 🔄 Starting extraction for: "${factContent.slice(0, 50)}..." (type: ${factType})`);

  // لا نستخرج كيانات من حقائق عامة أو قصيرة
  if (factContent.length < 10 || factType === 'GENERAL') {
    console.log(`[KG Extractor] ⏭️ Skipped: content too short or GENERAL type`);
    return;
  }

  const google = createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY!,
  });

  let edges: z.infer<typeof EdgeSchema>[] = [];
  try {
    const { object } = await generateObject({
      model: google('gemini-2.5-flash'), // ✅ النموذج المتاح
      schema: ExtractedEdgesSchema,
      prompt: `استخرج العلاقات من هذه الحقيقة الشخصية كثلاثيات (subject, predicate, object):
"${factContent}"
نوع الحقيقة: ${factType}
القواعد:
- subject: الشخص أو الكيان الرئيسي (غالباً "المستخدم" أو اسمه)
- predicate: الفعل/العلاقة بصيغة snake_case (مثل: يعمل_في، يسكن_في، يحب، اسمه)
- object: الكيان أو القيمة الهدف
- لا تُنشئ أكثر من 3 edges لحقيقة واحدة`,
      temperature: 0,
    });
    edges = object.edges;
    console.log(`[KG Extractor] ✅ LLM extracted ${edges.length} edge(s)`);
  } catch (llmErr: any) {
    console.warn(`[KG Extractor] ⚠️ LLM failed (${llmErr?.message?.slice(0, 80)}), skipping KG`);
    edges = simpleFallbackExtract(factContent, factType);
  }

  if (edges.length === 0) {
    console.log(`[KG Extractor] ⏭️ No edges to save`);
    return;
  }

  // تهيئة عقدة المستخدم إذا لم تكن موجودة
  const { data: existingRoot } = await serviceClient
    .from('memory_entities')
    .select('id')
    .eq('user_id', userId)
    .eq('is_user_root', true)
    .maybeSingle();

  if (!existingRoot) {
    console.log(`[KG Extractor] 🌱 Creating root entity for user: ${userId.slice(0, 8)}...`);
    await serviceClient.from('memory_entities').insert({
      user_id: userId,
      entity_name: 'المستخدم',
      is_user_root: true,
    });
    await invalidateEntityCache(userId, 'isSelf');
  }

  for (const edge of edges) {
    try {
      // upsert الكيان subject
      const { data: subjectEntity, error: subjectErr } = await serviceClient
        .from('memory_entities')
        .upsert(
          { user_id: userId, team_id: teamId, entity_name: edge.subject, entity_type: 'PERSON' },
          { onConflict: 'user_id,entity_name,entity_type', ignoreDuplicates: false }
        )
        .select('id')
        .maybeSingle();

      if (subjectErr) {
        console.error(`[KG Extractor] ❌ Subject upsert failed for "${edge.subject}":`, subjectErr.message);
        continue;
      }

      // upsert الكيان object
      const { data: objectEntity, error: objectErr } = await serviceClient
        .from('memory_entities')
        .upsert(
          { user_id: userId, team_id: teamId, entity_name: edge.object, entity_type: inferEntityType(edge.predicate) },
          { onConflict: 'user_id,entity_name,entity_type', ignoreDuplicates: false }
        )
        .select('id')
        .maybeSingle();

      if (objectErr) {
        console.error(`[KG Extractor] ❌ Object upsert failed for "${edge.object}":`, objectErr.message);
        continue;
      }

      if (!subjectEntity?.id || !objectEntity?.id) {
        console.warn(`[KG Extractor] ⚠️ Missing entity IDs: subject=${subjectEntity?.id}, object=${objectEntity?.id}`);
        continue;
      }

      console.log(`[KG Extractor] 📍 Entities ready: "${edge.subject}" → "${edge.object}"`);

      // إبطال الحافة القديمة إذا كانت singleton
      if (isSingletonPredicate(edge.predicate)) {
        await serviceClient
          .from('memory_graph_edges')
          .update({ valid_until: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('subject_entity', subjectEntity.id)
          .eq('predicate', edge.predicate)
          .is('valid_until', null);
      }

      // إدراج الحافة الجديدة
      const { error: insertError } = await serviceClient.from('memory_graph_edges').insert({
        user_id:        userId,
        subject_entity: subjectEntity.id,
        predicate:      edge.predicate,
        object_entity:  objectEntity.id,
        confidence:     edge.confidence,
        source_memory:  memoryId,
      });

      if (insertError) {
        console.error(`[KG Extractor] ❌ Edge insert failed: ${edge.subject} → ${edge.predicate} → ${edge.object}:`, insertError.message);
      } else {
        console.log(`[KG Extractor] ✅ Edge created: "${edge.subject}" —[${edge.predicate}]→ "${edge.object}"`);
      }
    } catch (edgeErr: any) {
      console.error(`[KG Extractor] ❌ Unexpected error processing edge:`, edgeErr?.message);
    }
  }

  console.log(`[KG Extractor] 🏁 Finished processing ${edges.length} edge(s) for fact: "${factContent.slice(0, 40)}..."`);
}
