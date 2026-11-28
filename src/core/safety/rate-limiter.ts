// @ts-nocheck
import { supabase } from '@/lib/supabase';

/**
 * Zoon OS Rate Limiter Service v1.0
 * حماية النظام من الطلبات المفرطة باستخدام دالة RPC الذرية
 */
export class RateLimiter {
  private static DAILY_LIMIT = 50;
  private static EXEMPT_ROLES = ['admin', 'system', 'cron'];

  /**
   * التحقق من سقف الطلبات للمستخدم
   */
  static async checkLimit(userId: string, role?: string): Promise<{ 
    allowed: boolean; 
    remaining: number; 
    current: number; 
  }> {
    // 1. استثناء الأدوار المميزة
    if (role && this.EXEMPT_ROLES.includes(role)) {
      return { allowed: true, remaining: Infinity, current: 0 };
    }

    const today = new Date().toISOString().split('T')[0];

    try {
      // 2. استخدام دالة RPC لضمان التحديث الذري (Atomic Increment)
      const { data, error } = await supabase!.rpc('increment_rate_limit', {
        p_user_id: userId,
        p_date: today
      });

      if (error) throw error;

      const currentCount = data || 0;
      const isAllowed = currentCount <= this.DAILY_LIMIT;

      if (!isAllowed) {
        // تسجيل الحدث في Audit Logs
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
      return { allowed: true, remaining: 1, current: 0 }; // السماح بالمرور عند الخطأ التقني
    }
  }
}
