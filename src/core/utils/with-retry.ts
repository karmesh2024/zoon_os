// @ts-nocheck
/**
 * utility لعمل إعادة المحاولات (Retry) للعمليات المعرضة للفشل المؤقت
 * مع دعم Exponential Backoff والتحقق من الأخطاء العابرة (Transient Errors).
 */

export function isTransientError(err: any): boolean {
  const msg = err?.message?.toLowerCase() ?? '';
  return /quota|429|rate.?limit|resource.exhausted|high\s+demand|overloaded|unavailable|503|temporarily|spikes?\s+in\s+demand|too\s+many\s+requests|fetch/i.test(msg);
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  baseWaitMs = 1000
): Promise<T> {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      if (i === retries - 1 || !isTransientError(err)) {
        throw err;
      }
      const waitMs = baseWaitMs * Math.pow(2, i);
      console.warn(`[Retry] Attempt ${i + 1} failed: ${err.message}. Retrying in ${waitMs}ms...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw new Error('unreachable');
}
