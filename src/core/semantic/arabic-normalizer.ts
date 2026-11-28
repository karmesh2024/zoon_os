/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Deterministic Arabic Text Normalizer
 * 📁 src/core/semantic/arabic-normalizer.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🛑 RULES:
 * 1. Strictly deterministic rules.
 * 2. NO LLM used for text normalization.
 * 3. Preserves original string in trace while returning normalized output for matching.
 */

export function normalizeArabicText(text: string): string {
  if (!text || typeof text !== 'string') return '';

  let normalized = text.trim();

  // 1. إزالة التشكيل وحركات الضبط (Diacritics / Tashkeel)
  normalized = normalized.replace(/[\u064B-\u0652]/g, '');

  // 2. توحيد أشكال الألف (أ، إ، آ -> ا)
  normalized = normalized.replace(/[\u0622\u0623\u0625]/g, '\u0627');

  // 3. توحيد التاء المربوطة والهاء في نهاية الكلمة (ة -> ه)
  normalized = normalized.replace(/\u0629/g, '\u0647');

  // 4. توحيد الياء المقصورة والياء (ى -> ي)
  normalized = normalized.replace(/\u0649/g, '\u064A');

  // 5. إزالة التطويل (التطويل / الكشيدة)
  normalized = normalized.replace(/\u0640/g, '');

  // 6. تحويل الأحرف الإنجليزية المتداخلة إلى حروف صغيرة وتوحيد المسافات
  normalized = normalized.toLowerCase().replace(/\s+/g, ' ');

  return normalized;
}
