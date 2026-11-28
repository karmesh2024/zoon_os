// @ts-nocheck
// ════════════════════════════════════════════════
//  Embeddings Service v5 — AI SDK (صحيح)
//  إصلاح P0: output_dimensionality → outputDimensionality
//  إصلاح P0: fetch() يدوي → embed() من AI SDK
//  الموديل: gemini-embedding-001 (GA مستقر, نص فقط)
//  بدلاً من gemini-embedding-2 (Public Preview, multimodal - غير مناسب)
// ════════════════════════════════════════════════

import { embed } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

export class EmbeddingError extends Error {
  constructor(
    message: string,
    public readonly reason: 'no_api_key' | 'api_failure' | 'quota_exceeded' | 'network_error'
  ) {
    super(message);
    this.name = 'EmbeddingError';
  }
}

// ✅ gemini-embedding-001: موديل GA مستقر، نصوص فقط، يدعم MRL (768/1536/3072)
// ⛔ gemini-embedding-2: Public Preview فقط، multimodal — لا داعي له هنا
export const EMBEDDING_MODEL_ID  = 'gemini-embedding-001';
export const EMBEDDING_DIMENSIONS = 768;

type EmbeddingTaskType =
  | 'RETRIEVAL_DOCUMENT' // عند حفظ الذاكرة
  | 'RETRIEVAL_QUERY'    // عند البحث في الذاكرة
  | 'SEMANTIC_SIMILARITY';

function getGoogleProvider() {
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  });
}

/**
 * توليد Embedding باستخدام AI SDK (مع retry وbackoff)
 * @param text     - النص المُراد تضمينه
 * @param taskType - RETRIEVAL_DOCUMENT عند الحفظ، RETRIEVAL_QUERY عند البحث
 */
export async function generateEmbedding(
  text: string,
  taskType: EmbeddingTaskType = 'RETRIEVAL_DOCUMENT',
  maxRetries = 3
): Promise<number[]> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (!apiKey) {
    throw new EmbeddingError('[Embeddings] GEMINI_API_KEY غير موجود', 'no_api_key');
  }

  let lastError!: EmbeddingError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const google = getGoogleProvider();

      // ✅ AI SDK embed() — يُرسل outputDimensionality (camelCase الصحيح)
      // بدلاً من fetch() يدوي كان يُرسل output_dimensionality (snake_case خاطئ)
      // النتيجة: الـ API كان يتجاهل الحقل ويُرجع 3072 بُعد → فشل التحقق دائماً
      const { embedding: values } = await embed({
        model: google.textEmbeddingModel(EMBEDDING_MODEL_ID),
        value: text,
        providerOptions: {
          google: {
            outputDimensionality: EMBEDDING_DIMENSIONS, // ✅ camelCase صحيح
            taskType,                                    // RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY
          }
        }
      });

      // تحقق دفاعي من الطول
      if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
        throw new EmbeddingError(
          `متجه غير صالح: طول ${values?.length} بدل ${EMBEDDING_DIMENSIONS}`,
          'api_failure'
        );
      }

      return values;

    } catch (err: any) {
      // كشف أخطاء الـ Quota
      const isQuota = /quota|429|rate.?limit|resource.?exhausted|too.?many/i.test(err?.message ?? '');

      if (isQuota) {
        const delay = Math.pow(2, attempt) * 1000;
        console.warn(`[Embeddings] 429 Quota — retry in ${delay}ms (${attempt}/${maxRetries})`);
        await new Promise(r => setTimeout(r, delay));
        lastError = new EmbeddingError('Quota exceeded', 'quota_exceeded');
        continue;
      }

      if (err instanceof EmbeddingError) {
        lastError = err;
        break; // أخطاء api_failure لا تستفيد من الإعادة
      }

      lastError = new EmbeddingError(`خطأ: ${err.message}`, 'network_error');
      if (attempt < maxRetries) await new Promise(r => setTimeout(r, 1000 * attempt));
    }
  }

  throw lastError;
}

/**
 * ✅ تنسيق المتجه لـ PostgreSQL vector type
 * موحَّد هنا لتجنب تكرار [${v.join(',')}] في كل مكان
 */
export function embeddingToPostgres(v: number[]): string {
  return `[${v.join(',')}]`;
}

/**
 * ✅ تنظيف مدخلات ilike لمنع كسر فلاتر PostgREST
 * يُستخدم مع .or(`subject.ilike.%${term}%,...`)
 */
export function sanitizeIlikeParam(input: string): string {
  return input
    .replace(/%/g, '\\%')   // escape wildcard
    .replace(/_/g, '\\_')   // escape single-char wildcard
    .replace(/[(),'\"]/g, '') // أحرف تكسر PostgREST filter syntax
    .trim()
    .slice(0, 100);          // حد أقصى لحجم المدخل
}

