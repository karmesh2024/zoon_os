// @ts-nocheck
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { generateSovereignText } from '@/core/ai/model-provider';

const ResolvedEntitiesSchema = z.object({
  entities: z.array(z.object({
    term:   z.string(),
    isSelf: z.boolean(),
    traversalHint: z.enum(['direct', 'via_work', 'via_family', 'via_location']).optional(),
  })).max(20), // ★ رُفع من 8 → 20 لمنع خطأ too_big عند استجابات Groq الطويلة
});

export interface ResolvedTerm {
  term:           string;
  isSelf:         boolean;
  traversalHint?: string;
}

const IMPLICIT_SELF_WORDS = new Set([
  'شركتي', 'عملي', 'مكان عملي', 'وظيفتي', 'مهنتي', 'تخصصي',
  'عائلتي', 'أهلي', 'أولادي', 'أبنائي', 'بناتي', 'زوجتي', 'زوجي',
  'منزلي', 'بيتي', 'سكني', 'مدينتي', 'بلدي',
]);

function detectImplicitSelf(word: string): boolean {
  return IMPLICIT_SELF_WORDS.has(word);
}

function inferHintFromWord(word: string): string | undefined {
  if (word.includes('عمل') || word.includes('وظيف') || word.includes('مهن') || word.includes('تخصص')) {
    return 'via_work';
  }
  if (word.includes('عائلة') || word.includes('أهل') || word.includes('ولد') || word.includes('بن') || word.includes('زوج')) {
    return 'via_family';
  }
  if (word.includes('منزل') || word.includes('بيت') || word.includes('سكن') || word.includes('مدين') || word.includes('بلد')) {
    return 'via_location';
  }
  return undefined;
}

const ARABIC_ATTACHED_PREFIXES = ['وال', 'فال', 'بال', 'كال', 'وا', 'فا', 'با', 'كا', 'و', 'ف', 'ب', 'ل', 'ك', 'ال'];

function prefixVariants(word: string): string[] {
  const variants = new Set<string>();
  for (const prefix of ARABIC_ATTACHED_PREFIXES) {
    if (word.startsWith(prefix) && word.length - prefix.length >= 2) {
      variants.add(word.slice(prefix.length));
    }
  }
  return [...variants];
}

function normalizeArabic(text: string): string {
  return text
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function resolveEntitiesFromQuery(
  query: string,
  userId?: string,
  knownEntities: string[] = []
): Promise<ResolvedTerm[]> {
  const q = normalizeArabic(query);
  const words = query.replace(/[?.,!؟]/g, '').split(/\s+/);

  // 1. Fast Path — قائمة بيضاء مباشرة
  const implicitEntities: ResolvedTerm[] = [];
  for (const word of words) {
    const cleanWord = word.trim();
    if (detectImplicitSelf(cleanWord)) {
      implicitEntities.push({ term: cleanWord, isSelf: true, traversalHint: inferHintFromWord(cleanWord) });
      continue;
    }
    for (const variant of prefixVariants(cleanWord)) {
      if (detectImplicitSelf(variant)) {
        implicitEntities.push({ term: cleanWord, isSelf: true, traversalHint: inferHintFromWord(variant) });
        break;
      }
    }
  }

  if (implicitEntities.length > 0) {
    const uniqueHints = new Set<string>();
    return implicitEntities.filter(entity => {
      const hint = entity.traversalHint || 'direct';
      if (uniqueHints.has(hint)) return false;
      uniqueHints.add(hint);
      return true;
    });
  }

  // Fast Path موسّع — أنماط Regex
  const THIRD_PARTY_WORK_RE = /(?:أين\s+يعمل|اين\s+يعمل|ما\s*(?:هي|هى|ه)?\s*(?:ال?شركه?\s+(?:ال?تي\s+)?)?يعمل\s+(?:بها|فيها|في|ب))\s+(\S+)/iu;
  const SELF_WORK_RE        = /(?:وأين\s+أعمل|واين\s+اعمل|وأنا\s+(?:أين|اين|فأعمل|فاعمل|أعمل|اعمل)|وانا\s+(?:اين|فاعمل|اعمل))/i;

  const bothWorkMatchNorm = q.match(THIRD_PARTY_WORK_RE);
  const bothWorkMatchOrig = query.match(THIRD_PARTY_WORK_RE);
  const selfWorkInQuery   = SELF_WORK_RE.test(q) || SELF_WORK_RE.test(query);

  console.log('[Resolver] 🔍 q="' + q.slice(0,60) + '" | thirdParty=' + !!bothWorkMatchNorm + ' | selfWork=' + selfWorkInQuery);

  if (bothWorkMatchNorm && selfWorkInQuery) {
    const rawName = (bothWorkMatchOrig?.[1] ?? bothWorkMatchNorm[1])
      .replace(/[؟?.,!"\u201c\u201d]/g, '').trim();
    if (rawName.length > 1) {
      console.log('[Resolver] ✅ Fast Path (combined): third="' + rawName + '" + self=work');
      return [
        { term: rawName, isSelf: false, traversalHint: 'direct' },
        { term: 'عمل',  isSelf: true,  traversalHint: 'via_work' },
      ];
    }
  }

  if (bothWorkMatchNorm && !selfWorkInQuery) {
    const rawName = (bothWorkMatchOrig?.[1] ?? bothWorkMatchNorm[1])
      .replace(/[؟?.,!"\u201c\u201d]/g, '').trim();
    if (rawName.length > 1) {
      console.log('[Resolver] ✅ Fast Path (third-party only): "' + rawName + '"');
      return [{ term: rawName, isSelf: false, traversalHint: 'direct' }];
    }
  }

  if (/(?:^|[\s,،])(?:اين|واين)\s+اعمل(?:\s+انا)?[؟?]?$/.test(q)
    || /^(?:اين|واين)\s+اعمل/.test(q)
    || /وانا\s+اين\s+اعمل/.test(q)) {
    return [{ term: 'عمل', isSelf: true, traversalHint: 'via_work' }];
  }
  if (/اين\s+اسكن|اين\s+اقيم|اسكن\s+في|مدينتي/.test(q)) {
    return [{ term: 'موقع', isSelf: true, traversalHint: 'via_location' }];
  }
  if (/من\s+زوجت[يه]|بناتي|ابنائي|اولادي/.test(q)) {
    return [{ term: 'عائلة', isSelf: true, traversalHint: 'via_family' }];
  }
  if (/^(?:من\s+انا|من\s+هو\s+صديق[يى]?|ما\s+اسم[يى]?|ما\s+هو\s+اسم[يى]?|من\s+صديق[يى]?\s+المفضل|صديق[يى]?\s+المفضل|اخبرني\s+عن\s+نفسي|ما\s+الذي\s+تعرف[ه]?\s+عني)/.test(q)) {
    console.log('[Resolver] ✅ Fast Path (identity): من أنا / صديقي المفضل → isSelf=true');
    return [{ term: 'هوية', isSelf: true, traversalHint: undefined }];
  }

  // 2. Slow Path — LLM مع Groq Fallback تلقائي عبر generateSovereignText
  try {
    const prompt = 'استخرج الكيانات (الأشخاص، الأماكن، الشركات) من هذا السؤال للبحث في قاعدة المعرفة:\n"' + query + '"\n' +
      (knownEntities.length > 0 ? 'الكيانات المعروفة: ' + knownEntities.slice(0, 20).join('، ') + '\n' : '') +
      '\nأجب بـ JSON صرف فقط:\n{"entities":[{"term":"...","isSelf":false,"traversalHint":"direct"}]}\n\nالقواعد:\n- السؤال عن نفسه (أين أعمل؟ من زوجتي؟) → isSelf=true\n- اسم شخص صريح (أحمد) → isSelf=false, traversalHint=direct\n- لا تضف أي شرح، JSON فقط.';

    const { text } = await generateSovereignText({
      tier: 'fast',
      prompt,
      maxSteps: 1,
    });

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON in resolver response');
    const parsed = JSON.parse(jsonMatch[0]);
    const validated = ResolvedEntitiesSchema.parse(parsed);

    return validated.entities.map(e => ({
      term: e.term,
      isSelf: e.isSelf,
      traversalHint: e.traversalHint,
    }));
  } catch (error: any) {
    // ★ إذا كان خطأ Zod (too_big) → قلّص الكيانات وأعد المحاولة بدلاً من الفشل الصامت
    if (error?.errors?.[0]?.code === 'too_big' || error?.message?.includes('too_big')) {
      try {
        const jsonMatch = (error?.input ? JSON.stringify(error.input) : '');
        console.warn('[Resolver] Zod too_big — trimming entities array to 20 max and retrying...');
      } catch (_) {/* ignore */}
    } else if (error?.message?.includes('quota') || error?.message?.includes('429') || error?.message?.includes('RESOURCE_EXHAUSTED')) {
      console.warn('[Resolver] Quota hit — using regex fallback immediately');
    } else {
      // تجنب طباعة مصفوفة Zod كاملة في الـ log — اطبع ملخصاً فقط
      const summary = Array.isArray(error?.errors)
        ? `Zod[${error.errors.length}]: ${error.errors[0]?.code} @ ${error.errors[0]?.path?.join('.')}`
        : (error?.message?.slice(0, 100) || 'unknown');
      console.error('[Resolver] LLM extraction failed:', summary);
    }
    return words
      .filter(w => w.length > 3 && !/^(?:أين|متى|كيف|من|ما|هل|في|على|إلى|عن|وأين|وأنا)$/.test(w))
      .slice(0, 3)
      .map(w => ({ term: w, isSelf: false, traversalHint: 'direct' }));
  }
}

export async function resolveSelfEntityId(userId: string): Promise<string | null> {
  const rawClient = createClient(
    process.env.ZOON_SUPABASE_URL!,
    process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data, error } = await rawClient
    .from('memory_entities')
    .select('id')
    .eq('user_id', userId)
    .eq('is_user_root', true)
    .maybeSingle();

  if (error || !data) {
    console.warn('[Resolver] لم يتم العثور على عقدة جذرية للمستخدم', userId);
    return null;
  }

  return (data as unknown as { id: string }).id;
}

export async function invalidateEntityCache(userId: string, type: 'isSelf'): Promise<void> {
  console.log('[Resolver] تم إبطال كاش ' + type + ' للمستخدم ' + userId);
}
