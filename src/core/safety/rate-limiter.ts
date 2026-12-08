// @ts-nocheck
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';

/**
 * Zoon OS Rate Limiter Service.
 * Uses the independent ZOON project's atomic RPC. In development, a missing
 * runtime migration degrades to an explicitly local-only allowance. In
 * production, an unavailable rate-limit store blocks non-exempt requests.
 */
export class RateLimiter {
  private static DAILY_LIMIT = 50;
  private static EXEMPT_ROLES = ['admin', 'system', 'cron'];

  static async checkLimit(userId: string, role?: string): Promise<{
    allowed: boolean;
    remaining: number;
    current: number;
  }> {
    // role must be derived by trusted server authorization, never client input.
    if (role && this.EXEMPT_ROLES.includes(role)) {
      return { allowed: true, remaining: Infinity, current: 0 };
    }

    const today = new Date().toISOString().split('T')[0];

    try {
      const { data, error } = await getSupabaseAdmin().rpc('increment_rate_limit', {
        p_user_id: userId,
        p_date: today
      });

      if (error) throw error;

      const currentCount = data || 0;
      const isAllowed = currentCount <= this.DAILY_LIMIT;

      if (!isAllowed) {
        const { ZoonAuditService } = await import('../observability/audit-service');
        await ZoonAuditService.logRateLimitExceeded(userId, {
          currentCount,
          limit: this.DAILY_LIMIT,
          date: today
        });
      }

      return {
        allowed: isAllowed,
        current: currentCount,
        remaining: Math.max(0, this.DAILY_LIMIT - currentCount)
      };
    } catch (err) {
      console.error(`[Rate Limiter] Error for user ${userId}:`, err);
      if (process.env.NODE_ENV === 'production') {
        return { allowed: false, remaining: 0, current: this.DAILY_LIMIT + 1 };
      }
      return { allowed: true, remaining: 1, current: 0 };
    }
  }
}
