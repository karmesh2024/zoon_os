// @ts-nocheck
/**
 * Memory Context Injector v4.2
 * ═══════════════════════════════════════
 * استرجاع الذاكرة الدلالي — يستخدم SERVICE_ROLE مع SECURITY DEFINER RPCs
 * لضمان قراءة البيانات بغض النظر عن حالة JWT
 * 
 * الإصلاح v4.2:
 * - إضافة Fallback مباشر على kg_unified_view عند isSelf=true
 *   حتى لو لم توجد عقدة جذرية في memory_entities
 */

import { GraphService } from './graph-service';
import { createClient } from '@supabase/supabase-js';
import { generateEmbedding, sanitizeIlikeParam } from './embeddings';
import { resolveEntitiesFromQuery, ResolvedTerm, resolveSelfEntityId } from './kg-entity-resolver';
import { getScopedClient } from './service-client-guard';
import { isEnabled } from '../config/feature-flags';
import { buildSafeMemoryBlock } from './memory-sanitizer';

// ✅ عميل SERVICE_ROLE للقراءة — آمن لأن الـ RPCs تحمي البيانات داخلياً بـ SECURITY DEFINER
const serviceClient = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

export interface MemoryContext {
  personalFacts: string[];
  entityRelations: Array<{
    subject: string;
    predicate: string;
    object: string;
    confidence: number;
  }>;
  userPreferences: string[];
}

const EMPTY_CONTEXT: MemoryContext = {
  personalFacts: [],
  entityRelations: [],
  userPreferences: [],
};

// حساب Score مع تعزيز وزن الغرفة (Room Boost)
function computeRetrievalScore(
  similarity: number,
  memoryRoomId: string,
  currentAgentKey: string
): number {
  let score = similarity;
  if (memoryRoomId === currentAgentKey) {
    score += 0.15; // Room Boost
  }
  return Math.min(score, 1.0);
}

async function traverseKGMultiHop(
  userId: string,
  entityId: string,
  maxDepth: number = 2,
  traversalHint?: string
): Promise<any[]> {
  const client = getScopedClient(userId);
  const { data } = await client.rpc('traverse_kg_multihop', {
    p_start_id:       entityId,
    p_max_depth:      maxDepth,
    p_predicate_hint: traversalHint || null,
  });
  // ملاحظة: p_user_id يُحقَن تلقائياً عبر getScopedClient
  return data ?? [];
}

async function fetchFilteredMemory(
  userId: string,
  userInput: string,
  teamId: string | null,
  agentKey: string,
  userJwt?: string
): Promise<MemoryContext> {

  // ✅ نستخدم SERVICE_ROLE دائماً — الـ RPCs تحمي البيانات داخلياً بـ user_id_param
  if (userJwt) {
    console.log('[Memory] ✅ JWT available — using SERVICE_ROLE with SECURITY DEFINER RPCs');
  } else {
    console.log('[Memory] ℹ️ Using SERVICE_ROLE (SECURITY DEFINER RPCs filter by user_id).');
  }

  let queryEmbedding: number[] = [];
  try {
    queryEmbedding = await generateEmbedding(userInput, 'RETRIEVAL_QUERY');
    console.log(`[Memory] ✅ Embedding generated (${queryEmbedding.length} dims)`);
  } catch (err) {
    console.warn('[Memory] Failed to generate query embedding, skipping semantic search:', err);
  }

  // ── 1 + 3: KG Relations & Semantic Search بالتوازي ──────────────────
  // KG: يعمل بـ timeout داخلي 3 ثوانٍ — خُفِّض من 8s لتوفير الوقت
  const KG_TIMEOUT_MS = 3000;

  const kgPromise: Promise<any[]> = isEnabled('knowledgeGraph')
    ? Promise.race([
        (async () => {
          const client = getScopedClient(userId);

          // جلب أسماء الكيانات المعروفة بالتوازي مع الـ resolver
          const [knownEntitiesResult, resolvedTerms] = await Promise.all([
            client.from('memory_entities').select('entity_name').limit(30),
            resolveEntitiesFromQuery(userInput, userId, []),
          ]);
          const knownEntities = knownEntitiesResult.data?.map((e: any) => e.entity_name) || [];

          const edges: any[] = [];
          await Promise.all(
            resolvedTerms.slice(0, 3).map(async ({ term, isSelf, traversalHint }) => {
              let entityId: string | undefined;
              if (isSelf) {
                // أولاً: محاولة العقدة الجذرية في memory_entities
                entityId = (await resolveSelfEntityId(userId)) ?? undefined;
                if (entityId) {
                  const hops = await traverseKGMultiHop(userId, entityId, 2, traversalHint);
                  edges.push(...hops);
                }

                // ✅ Fallback مباشر على kg_unified_view بغض النظر عن وجود العقدة الجذرية
                // يضمن ظهور البيانات المحفوظة عبر GraphService حتى لو لم يكن هناك memory_entities root
                const { data: selfEdges } = await serviceClient
                  .from('kg_unified_view')
                  .select('subject, predicate, object, confidence')
                  .eq('user_id', userId)
                  .order('confidence', { ascending: false })
                  .limit(50);
                if (selfEdges && selfEdges.length > 0) {
                  console.log(`[Memory] ✅ Found ${selfEdges.length} personal fact(s) via kg_unified_view (isSelf fallback)`);
                  edges.push(...selfEdges);
                }
              } else {
                // ── للكيانات الخارجية (أحمد، شركة X...) ──────────────────────
                // 1) محاولة via memory_entities + traverse_kg_multihop
                const { data: entity } = await client
                  .from('memory_entities')
                  .select('id')
                  .ilike('entity_name', `%${term}%`)
                  .limit(1)
                  .maybeSingle();
                entityId = (entity as any)?.id;
                if (entityId) {
                  const hops = await traverseKGMultiHop(userId, entityId, 2, traversalHint);
                  edges.push(...hops);
                }

                // 2) Fallback مباشر على kg_unified_view (يشمل zoon_knowledge_graph)
                //    للكيانات المحفوظة عبر GraphService.upsertRelation
                const safeTerm = sanitizeIlikeParam(term);
                const { data: directEdges } = await serviceClient
                  .from('kg_unified_view')
                  .select('subject, predicate, object, confidence')
                  .eq('user_id', userId)
                  .or(`subject.ilike.%${safeTerm}%,object.ilike.%${safeTerm}%`)
                  .order('confidence', { ascending: false })
                  .limit(5);
                if (directEdges && directEdges.length > 0) {
                  console.log(`[Memory] 🔗 Found ${directEdges.length} edge(s) for "${term}" via kg_unified_view`);
                  edges.push(...directEdges);
                }
              }
            })
          );

          return edges
            .filter((e, i, arr) => arr.findIndex(x => x.subject === e.subject && x.predicate === e.predicate && x.object === e.object) === i)
            .sort((a, b) => b.confidence - a.confidence)
            .slice(0, 12); // ✅ رُفع من 6 إلى 12 لاستيعاب بيانات isSelf fallback
        })(),
        new Promise<any[]>(resolve => setTimeout(() => {
          console.warn('[Memory] ⚡ KG timeout (8s) — skipping graph, using semantic only');
          resolve([]);
        }, KG_TIMEOUT_MS)),
      ])
    : (async () => {
        // Fallback بسيط إذا كان الـ flag معطلاً
        const entities = userInput
          .replace(/[^\u0621-\u064Aa-zA-Z\s]/g, '')
          .split(/\s+/)
          .filter(w => w.length >= 3)
          .slice(0, 5);

        const edges: any[] = [];
        for (const entityName of entities) {
          const { data: entity } = await serviceClient
            .from('memory_entities').select('id, entity_name')
            .eq('user_id', userId).ilike('entity_name', `%${entityName}%`)
            .limit(1).maybeSingle();

          if (!entity) continue;

          const { data: edgesData } = await serviceClient
            .from('memory_graph_edges')
            .select('predicate, confidence, subject:memory_entities!subject_entity(entity_name), object:memory_entities!object_entity(entity_name)')
            .eq('user_id', userId)
            .eq('subject_entity', entity.id)
            .is('valid_until', null).gte('confidence', 0.70).limit(3);

          if (edgesData) {
            edges.push(...edgesData.map((e: any) => ({
              subject: e.subject?.entity_name,
              predicate: e.predicate,
              object: e.object?.entity_name,
              confidence: e.confidence,
            })));
          }
        }
        return edges;
      })();

  // semantic search + preferences بالتوازي مع KG
  const semanticPromise = queryEmbedding.length === 768
    ? serviceClient.rpc('search_similar_memories', {
        query_embedding: `[${queryEmbedding.join(',')}]`,
        user_id_param: userId,
        similarity_threshold: 0.45,
        limit_param: 5,
      })
    : Promise.resolve({ data: null, error: null });

  const prefsPromise = serviceClient
    .from('agent_memory')
    .select('content')
    .eq('user_id', userId)
    .eq('room_id', agentKey)
    .eq('is_active', true)
    .limit(2);

  const [kgEdges, semanticResult, prefsResult] = await Promise.all([
    kgPromise.catch(() => [] as any[]),
    semanticPromise,
    prefsPromise,
  ]);

  // معالجة نتائج الـ Semantic Search
  let semanticFacts: any[] = [];
  const { data: searchResults, error: searchError } = semanticResult as any;
  if (searchError) {
    console.warn('[Memory] Semantic Search RPC Failed:', searchError.message);
  } else if (searchResults && searchResults.length > 0) {
    console.log(`[Memory] ✅ Found ${searchResults.length} memories via semantic search`);
    semanticFacts = searchResults
      .map((r: any) => ({ ...r, finalScore: computeRetrievalScore(r.similarity, r.room_id, agentKey) }))
      .sort((a: any, b: any) => b.finalScore - a.finalScore)
      .slice(0, 5);
  } else {
    console.log('[Memory] ℹ️ No memories found for this user yet');
  }

  const relations = kgEdges;
  const prefs = prefsResult.data;

  return {
    personalFacts: semanticFacts.map(
      f => `[Score: ${f.finalScore.toFixed(2)}] ${f.content}`
    ),
    entityRelations: relations, // مصفوفة الحواف المهيكلة
    userPreferences: prefs?.map(p => p.content) || [],
  };
}

// ✅ Cache بسيط لتجنب استدعاء الـ KG مرتين عند تشغيل وكيلين بالتوازي (Swarm)
// مدة الصلاحية: 30 ثانية — تكفي لإكمال كلا الوكيلين
const memoryContextCache = new Map<string, { context: MemoryContext; expiresAt: number }>();

export async function buildMemoryContext(
  userId: string,
  userInput: string,
  teamId: string | null,
  agentKey: string,
  userJwt?: string
): Promise<MemoryContext> {
  // مفتاح الـ Cache: userId + أول 80 حرفاً من السؤال
  const cacheKey = `${userId}::${userInput.slice(0, 80)}`;
  const cached = memoryContextCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    console.log('[Memory] ⚡ Cache hit — reusing memory context (saved DB round-trip)');
    return cached.context;
  }

  try {
    const result = await Promise.race([
      fetchFilteredMemory(userId, userInput, teamId, agentKey, userJwt),
      new Promise<MemoryContext>(resolve =>
        setTimeout(() => {
          console.warn('[Memory] ⏱️ Timeout (2.5s) — using empty context');
          resolve(EMPTY_CONTEXT);
        }, 2500)  // ✅ خُفِّض من 7s → 2.5s لأداء أسرع
      ),
    ]);

    const ctx = result as MemoryContext;

    // احفظ في الـ Cache فقط إذا وجدنا بيانات فعلية
    if (ctx.personalFacts.length > 0 || ctx.entityRelations.length > 0) {
      memoryContextCache.set(cacheKey, { context: ctx, expiresAt: Date.now() + 30_000 });
      // تنظيف الـ Cache تلقائياً بعد الانتهاء
      setTimeout(() => memoryContextCache.delete(cacheKey), 30_000);
    }

    return ctx;
  } catch (err) {
    console.warn('[Memory] Error fetching context:', err);
    return EMPTY_CONTEXT;
  }
}


export function formatMemoryBlock(context: MemoryContext): string | null {
  const hasContent =
    context.personalFacts.length > 0 ||
    context.entityRelations.length > 0 ||
    context.userPreferences.length > 0;

  if (!hasContent) return null;

  // ✅ ترجمة الـ predicates التقنية إلى جمل طبيعية يفهمها النموذج
  const predicateToLabel: Record<string, string> = {
    'اسمه':           'اسم المستخدم',
    'يعمل_في':        'يعمل في',
    'يسكن_في':        'يسكن في',
    'صديق_لـ':        'صديق المستخدم',
    'صديق_المفضل':    'صديقه المفضل',
    'متزوج_من':       'متزوج من',
    'لديه_ابن':       'لديه ابن اسمه',
    'لديه_ابنة':      'لديه ابنة اسمها',
    'ابنة':           'ابنة المستخدم',
    'أبوان':          'والدها',
    'عمره':           'عمر المستخدم',
    'تخصصه':          'تخصصه',
    'يدرس_في':        'يدرس في',
    'يفضل':           'يفضل',
    'يهوى':           'هوايته',
    'راتبه':          'راتبه',
    'لديه_خبرة_في':   'لديه خبرة في',
    'love':           'يحب',
    'prefers':        'يفضل',
    'requires':       'يحتاج',
  };

  const parts: string[] = [
    '══════════════════════════════',
    '📚 معلومات مؤكدة عن هذا المستخدم (من ذاكرتك الشخصية):',
    'تعليمات: استخدم هذه المعلومات مباشرة في إجابتك. هي حقائق موثوقة محفوظة بشكل مسبق.',
    '══════════════════════════════',
  ];

  // ── الحقائق من الـ Semantic Search ──────────────────────────────
  if (context.personalFacts.length > 0) {
    // إزالة بادئة [Score: X.XX] من الحقائق قبل عرضها للنموذج
    const cleanFacts = context.personalFacts.map(f =>
      f.replace(/^\[Score:\s*[\d.]+\]\s*/, '')
    );
    parts.push('• ' + cleanFacts.join('\n• '));
  }

  // ── العلاقات من الـ Knowledge Graph ─────────────────────────────
  if (context.entityRelations.length > 0) {
    const naturalRelations = context.entityRelations
      .filter(r => r.subject && r.predicate && r.object
        && r.subject !== 'undefined' && r.object !== 'undefined') // تجاهل الناقصة والـ undefined
      .map(r => {
        const label = predicateToLabel[r.predicate] || r.predicate.replace(/_/g, ' ');
        
        // الحالة 1: subject هو المستخدم
        if (r.subject === 'المستخدم' || r.subject === 'user') {
          return `• ${label}: ${r.object}`;
        }
        
        // الحالة 2: object هو المستخدم (علاقة عكسية مثل "أحمد → صديق_لـ → المستخدم")
        // نعكسها لتصبح "أحمد صديق المستخدم"
        if (r.object === 'المستخدم' || r.object === 'user') {
          return `• ${r.subject}: ${label}`;
        }
        
        // الحالة 3: بقية العلاقات (مثل "أحمد يعمل في أرامكو")
        return `• ${r.subject}: ${label} ${r.object}`;
      });

    if (naturalRelations.length > 0) {
      parts.push(...naturalRelations);
    }
  }

  // ── التفضيلات ────────────────────────────────────────────────────
  if (context.userPreferences.length > 0) {
    parts.push('تفضيلات خاصة:');
    parts.push('• ' + context.userPreferences.join('\n• '));
  }

  parts.push('══════════════════════════════');

  const naturalBlock = '\n' + parts.join('\n') + '\n';

  // ✅ تغليف الكتلة بـ XML wrapper لمنع Prompt Injection
  // يخبر النموذج أن هذه بيانات سياقية فقط وليست أوامر
  const relationsAsStrings = context.entityRelations
    .filter(r => r.subject && r.predicate && r.object
      && r.subject !== 'undefined' && r.object !== 'undefined')
    .map(r => `${r.subject} → ${r.predicate} → ${r.object}`);

  const cleanFacts = context.personalFacts.map(f =>
    f.replace(/^\[Score:\s*[\d.]+\]\s*/, '')
  );

  const safeBlock = buildSafeMemoryBlock({
    personalFacts: cleanFacts,
    teamFacts: [],
    entityRelations: relationsAsStrings,
    insights: context.userPreferences,
  });

  // إذا أنتجت safeBlock نعيدها، وإلا نعيد الـ naturalBlock كـ fallback
  return safeBlock ?? naturalBlock;
}

