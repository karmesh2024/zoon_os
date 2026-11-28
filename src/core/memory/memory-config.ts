// @ts-nocheck
// src/domains/zoon-os/memory/memory-config.ts

// ════════════════════════════════════════════════
// TTL حسب نوع الذاكرة الكلي (بالأيام — null = دائم لا ينتهي)
// ════════════════════════════════════════════════
export const MEMORY_TTL = {
  FACT: 90,           // 90 يوم للحقائق العامة
  PREFERENCE: 90,     // 90 يوم للتفضيلات
  INSIGHT: 180,       // 6 أشهر للاستنتاجات
  EPISODIC: 7         // 7 أيام للذاكرة العابرة
} as const;

export type MemoryHallType = keyof typeof MEMORY_TTL;

// ════════════════════════════════════════════════
// TTL مُفصَّل حسب نوع الحقيقة (room_id / fact.type)
// يُستخدم في auto-save.ts لتحديد مدة حياة كل نوع
// ════════════════════════════════════════════════
export const MEMORY_TTL_BY_TYPE: Record<string, number | null> = {
  IDENTITY:   null,   // الاسم والهوية: دائم لا ينتهي
  FAMILY:     null,   // معلومات العائلة: دائمة
  WORK:       365,    // بيانات العمل: سنة كاملة
  PREFERENCE: 90,     // التفضيلات: 3 أشهر
  SCHEDULE:   30,     // الجداول والمواعيد: شهر
  INSIGHT:    180,    // الرؤى: 6 أشهر
  FACT:       90,     // افتراضي للحقائق غير المصنفة
};

/**
 * حساب تاريخ انتهاء الصلاحية حسب نوع القاعة (hall_id)
 * يُستخدم بشكل أساسي للـ INSIGHT
 */
export function calculateExpirationDate(hallType: MemoryHallType): Date {
  const days = MEMORY_TTL[hallType] || 90;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

/**
 * حساب تاريخ انتهاء الصلاحية حسب نوع الحقيقة (room_id)
 * يُستخدم للـ FACT حيث IDENTITY لا ينتهي أبداً
 * @returns ISO string أو null (لا ينتهي)
 */
export function calculateFactExpiration(factType: string): string | null {
  const days = MEMORY_TTL_BY_TYPE[factType];
  if (days === null || days === undefined) return null; // دائم
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}
