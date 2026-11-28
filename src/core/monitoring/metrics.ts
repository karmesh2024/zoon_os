/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Metrics & Monitoring Stack
 * ═══════════════════════════════════════════════════════════════
 * تتبع Latency وحالة التنفيذ وتنبيه Webhook عند تجاوز الحد (15s)
 */

import { supabaseServiceRole } from '@/lib/supabase';

interface MetricEvent {
  sessionId: string;
  agentKey?: string;
  decisionSource: string;
  latencyMs: number;
  wasSuccessful: boolean;
  errorMessage?: string;
}

export class ZoonMetrics {
  private static LATENCY_ALERT_THRESHOLD_MS = parseInt(process.env.ALERT_LATENCY_THRESHOLD_MS || '15000', 10);
  private static ALERT_WEBHOOK_URL = process.env.MONITORING_ALERT_WEBHOOK_URL || '';

  /**
   * تسجيل مقياس التنفيذ في DB وترسيل تنبيه إذا تجاوز 15 ثانية
   */
  static async recordExecution(event: MetricEvent): Promise<void> {
    try {
      const db = supabaseServiceRole as any;

      // 1. تحديث أو تسجيل السجل في routing_decisions
      if (event.sessionId) {
        await db.from('routing_decisions').insert({
          session_id: event.sessionId,
          primary_agent: event.agentKey || 'general',
          selected_strategy: event.decisionSource,
          decision_source: event.decisionSource,
          latency_ms: event.latencyMs,
          was_successful: event.wasSuccessful,
          error_message: event.errorMessage || null,
        }).catch(() => {}); // تجاهل أخطاء التكرار
      }

      // 2. تنبيه عند بطء التنفيذ > 15s
      if (event.latencyMs > this.LATENCY_ALERT_THRESHOLD_MS) {
        console.warn(`[Monitoring Alert] ⚠️ Latency Exceeded: ${event.latencyMs}ms for session ${event.sessionId}`);
        await this.sendAlertWebhook({
          type: 'LATENCY_EXCEEDED',
          severity: 'HIGH',
          sessionId: event.sessionId,
          latencyMs: event.latencyMs,
          thresholdMs: this.LATENCY_ALERT_THRESHOLD_MS,
          message: `تنفيذ السرب استغرق ${(event.latencyMs / 1000).toFixed(1)} ثانية (أطول من الحد 15s)`,
        });
      }

      // 3. تنبيه عند الفشل
      if (!event.wasSuccessful && event.errorMessage) {
        console.error(`[Monitoring Alert] ❌ Execution Failed for session ${event.sessionId}: ${event.errorMessage}`);
      }

    } catch (err: any) {
      console.error('[ZoonMetrics Error]', err.message);
    }
  }

  /**
   * إرسال تنبيه Webhook خارجي عند التجاوز
   */
  private static async sendAlertWebhook(payload: any): Promise<void> {
    if (!this.ALERT_WEBHOOK_URL) return;
    try {
      await fetch(this.ALERT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e: any) {
      console.error('[ZoonMetrics Webhook Error]', e.message);
    }
  }
}
