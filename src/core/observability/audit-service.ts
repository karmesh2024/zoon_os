// @ts-nocheck
import { supabase } from '@/lib/supabase';

export enum ZoonSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical'
}

export interface ZoonAuditEntry {
  eventType: string;
  agentName?: string;
  userId?: string;
  details: Record<string, any>;
  severity: ZoonSeverity;
}

/**
 * Zoon OS Audit Service v1.0
 * مسؤول عن تسجيل الأحداث الأمنية والتشغيلية في جدول zoon_audit_logs
 */
export class ZoonAuditService {
  /**
   * تسجيل حدث في قاعدة البيانات
   */
  static async log(entry: ZoonAuditEntry): Promise<void> {
    try {
      const { error } = await supabase!
        .from('zoon_audit_logs')
        .insert({
          event_type: entry.eventType,
          agent_name: entry.agentName || 'system',
          user_id: entry.userId || 'system',
          details: entry.details,
          severity: entry.severity,
          created_at: new Date().toISOString()
        });

      if (error) throw error;
      
      if (entry.severity === ZoonSeverity.CRITICAL || entry.severity === ZoonSeverity.ERROR) {
        console.error(`[Zoon Audit] 🚨 ${entry.eventType}:`, entry.details);
      } else {
        console.log(`[Zoon Audit] ✅ ${entry.eventType} recorded.`);
      }
    } catch (err) {
      console.error('[Zoon Audit] ❌ Failed to write audit log:', err);
    }
  }

  /**
   * تسجيل محاولة وصول غير مصرح بها
   */
  static async logUnauthorized(userId: string, details: any): Promise<void> {
    await this.log({
      eventType: 'unauthorized_access',
      userId,
      details,
      severity: ZoonSeverity.WARNING
    });
  }

  /**
   * تسجيل تجاوز حد الطلبات
   */
  static async logRateLimitExceeded(userId: string, details: any): Promise<void> {
    await this.log({
      eventType: 'rate_limit_exceeded',
      userId,
      details,
      severity: ZoonSeverity.WARNING
    });
  }

  /**
   * تسجيل فشل وكيل (Circuit Breaker)
   */
  static async logAgentFailure(agentName: string, details: any): Promise<void> {
    await this.log({
      eventType: 'agent_circuit_failure',
      agentName,
      details,
      severity: ZoonSeverity.ERROR
    });
  }

  /**
   * تسجيل فتح الدائرة (Circuit Open)
   */
  static async logCircuitOpen(agentName: string, details: any): Promise<void> {
    await this.log({
      eventType: 'circuit_breaker_open',
      agentName,
      details,
      severity: ZoonSeverity.CRITICAL
    });
  }
}
