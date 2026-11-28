// @ts-nocheck
import { supabase } from '@/lib/supabase';

/**
 * Zoon OS Circuit Breaker Service v1.0
 * مسؤول عن حماية النظام من الوكلاء الذين يفشلون بشكل متكرر
 */
export class CircuitBreaker {
  private static MAX_FAILURES = 3;
  private static RECOVERY_TIMEOUT_MIN = 5; // 5 دقائق

  /**
   * التحقق من توفر الوكيل
   */
  static async isAgentAvailable(agentName: string): Promise<boolean> {
    try {
      const { data, error } = await supabase!
        .from('zoon_circuit_breaker')
        .select('*')
        .eq('agent_name', agentName)
        .single();

      if (error || !data) return true; // إذا لم يوجد سجل، الوكيل متاح

      if (data.is_circuit_open) {
        const lastFailure = new Date(data.last_failure_at).getTime();
        const now = Date.now();
        const diffMin = (now - lastFailure) / (1000 * 60);

        if (diffMin >= this.RECOVERY_TIMEOUT_MIN) {
          // محاولة تعافي تلقائي
          await this.resetAgent(agentName);
          return true;
        }
        return false;
      }

      return true;
    } catch (err) {
      console.error(`[Circuit Breaker] Error checking agent ${agentName}:`, err);
      return true; // في حال خطأ في الاتصال، نسمح بالمرور
    }
  }

  /**
   * تسجيل فشل وكيل
   */
  static async recordFailure(agentName: string): Promise<void> {
    const { data } = await supabase!
      .from('zoon_circuit_breaker')
      .select('failure_count')
      .eq('agent_name', agentName)
      .single();

    const newCount = (data?.failure_count || 0) + 1;
    const isOpen = newCount >= this.MAX_FAILURES;

    await supabase!
      .from('zoon_circuit_breaker')
      .upsert({
        agent_name: agentName,
        failure_count: newCount,
        last_failure_at: new Date().toISOString(),
        is_circuit_open: isOpen
      }, { onConflict: 'agent_name' });
    
    // تسجيل الحدث في Audit Logs
    const { ZoonAuditService } = await import('../observability/audit-service');
    
    if (isOpen) {
      console.warn(`[Circuit Breaker] 🔴 Circuit OPEN for agent: ${agentName}`);
      await ZoonAuditService.logCircuitOpen(agentName, { failureCount: newCount, timestamp: new Date().toISOString() });
    } else {
      await ZoonAuditService.logAgentFailure(agentName, { failureCount: newCount, timestamp: new Date().toISOString() });
    }
  }

  /**
   * تصفير عداد الفشل عند النجاح
   */
  static async recordSuccess(agentName: string): Promise<void> {
    await this.resetAgent(agentName);
  }

  private static async resetAgent(agentName: string): Promise<void> {
    await supabase!
      .from('zoon_circuit_breaker')
      .upsert({
        agent_name: agentName,
        failure_count: 0,
        is_circuit_open: false,
        last_failure_at: null
      }, { onConflict: 'agent_name' });
  }
}
