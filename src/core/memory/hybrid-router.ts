// @ts-nocheck
const KEYWORD_MAP: Record<string, { wing: string; room: string }> = {
  'أرباح': { wing: 'ADMIN', room: 'FINANCE' },
  'صرف': { wing: 'ADMIN', room: 'FINANCE' },
  'تكلفة': { wing: 'ADMIN', room: 'FINANCE' },
  'راتب': { wing: 'ADMIN', room: 'FINANCE' },
  'مخزن': { wing: 'WAREHOUSE', room: 'INVENTORY' },
  'منتج': { wing: 'WAREHOUSE', room: 'INVENTORY' },
  'مورد': { wing: 'WAREHOUSE', room: 'SUPPLIERS' },
  'قرار': { wing: 'ADMIN', room: 'STRATEGY' },
  'اجتماع': { wing: 'ADMIN', room: 'STRATEGY' },
  'أحب': { wing: 'USER', room: 'PREFERENCES' },
  'أفضل': { wing: 'USER', room: 'PREFERENCES' },
};

/**
 * Dynamic Room Registry — السجل الديناميكي للغرف
 * 
 * MemPalace (ArXiv:2604.21284):
 * الغرف تُنشأ تلقائياً بناءً على المواضيع بعد عدد معين من التفاعلات.
 * يحفظ الغرف الجديدة في ذاكرة وقت التشغيل + يسجلها في DB لاحقاً.
 */
const dynamicRooms = new Map<string, { wing: string; room: string; hitCount: number }>();

/**
 * التوجيه الهجين v2.0
 * 1. كلمات مفتاحية ثابتة (أسرع)
 * 2. غرف ديناميكية مكتشفة (تعلم ذاتي)
 * 3. تصنيف LLM خفيف (fallback)
 */
export async function getTargetContext(query: string): Promise<{ wing: string; room: string }> {
  // 1. كلمات مفتاحية ثابتة
  for (const [key, mapping] of Object.entries(KEYWORD_MAP)) {
    if (query.includes(key)) return mapping;
  }

  // 2. بحث في الغرف الديناميكية
  for (const [keyword, room] of dynamicRooms) {
    if (query.includes(keyword)) {
      room.hitCount++;
      return { wing: room.wing, room: room.room };
    }
  }

  // 3. تصنيف بسيط بناءً على الأنماط
  const inferred = inferRoomFromContent(query);
  if (inferred) return inferred;

  // 4. افتراضي
  return { wing: 'GENERAL', room: 'HISTORY' };
}

/**
 * تسجيل غرفة ديناميكية جديدة
 * تُستدعى من auto-save عند اكتشاف نمط متكرر في نفس المجال
 */
export function registerDynamicRoom(keyword: string, wing: string, room: string): void {
  if (!dynamicRooms.has(keyword) && !KEYWORD_MAP[keyword]) {
    dynamicRooms.set(keyword, { wing, room, hitCount: 0 });
    console.log(`[HybridRouter] 🏠 Dynamic room registered: "${keyword}" → ${wing}/${room}`);
  }
}

/**
 * استخراج الغرف الديناميكية المسجلة (للتقارير/Dashboard)
 */
export function getDynamicRooms(): Array<{ keyword: string; wing: string; room: string; hitCount: number }> {
  return Array.from(dynamicRooms.entries()).map(([keyword, data]) => ({
    keyword, ...data
  }));
}

/**
 * تصنيف ذكي بناءً على محتوى السؤال
 */
function inferRoomFromContent(query: string): { wing: string; room: string } | null {
  const patterns: [RegExp, { wing: string; room: string }][] = [
    [/عميل|زبون|شكوى|طلب/, { wing: 'OPERATIONS', room: 'CUSTOMERS' }],
    [/تقرير|إحصائ|تحليل|بيانات/, { wing: 'ADMIN', room: 'ANALYTICS' }],
    [/سعر|ذهب|عمل|بورصة|دولار/, { wing: 'EXTERNAL', room: 'MARKET' }],
    [/فريق|موظف|أداء/, { wing: 'ADMIN', room: 'HR' }],
    [/شحن|توصيل|سائق/, { wing: 'OPERATIONS', room: 'DELIVERY' }],
    [/أمن|حماية|اختراق/, { wing: 'ADMIN', room: 'SECURITY' }],
  ];

  for (const [regex, mapping] of patterns) {
    if (regex.test(query)) return mapping;
  }

  return null;
}
