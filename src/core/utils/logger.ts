// @ts-nocheck
/**
 * Zoon OS Logger
 * وحدة تسجيل موحدة لسهولة تتبع الأخطاء في بيئة الإنتاج والتطوير.
 */

export const logger = {
  info: (msg: string, ...args: any[]) => {
    console.log(`[ZoonOS] ℹ️ ${msg}`, ...args);
  },
  warn: (msg: string, ...args: any[]) => {
    console.warn(`[ZoonOS] ⚠️ ${msg}`, ...args);
  },
  error: (msg: string, ...args: any[]) => {
    console.error(`[ZoonOS] ❌ ${msg}`, ...args);
  },
  debug: (msg: string, ...args: any[]) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(`[ZoonOS] 🐛 ${msg}`, ...args);
    }
  }
};
