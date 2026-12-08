// @ts-nocheck
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';

/**
 * Zoon OS Circuit Breaker Service.
 * Persistence belongs to the independent ZOON project, never the generic
 * legacy Supabase client. Until the runtime schema is migrated, production
 * execution fails closed when the circuit state cannot be read.
 */
export class CircuitBreaker {
  private static MAX_FAILURES = 3;
  private static RECOVERY_TIMEOUT_MIN = 5;

  static async isAgentAvailable(agentName: string): Promise<boolean> {
    try {
      const { data, error } = await getSupabaseAdmin()
        .from('zoon_circuit_breaker')
        .select('*')
        .eq('agent_name', agentName)
        .single();

      if (error) throw error;
      if (!data) return true;

      if (data.is_circuit_open) {
        const lastFailure = new Date(data.last_failure_at).getTime();
        const diffMin = (Date.now() - lastFailure) / (1000 * 60);

        if (diffMin >= this.RECOVERY_TIMEOUT_MIN) {
          await this.resetAgent(agentName);
          return true;
        }
        return false;
      }

      return true;
    } catch (err) {
      console.error(`[Circuit Breaker] Error checking agent ${agentName}:`, err);
      return process.env.NODE_ENV !== 'production';
    }
  }

  static async recordFailure(agentName: string): Promise<void> {
    const client = getSupabaseAdmin();
    const { data, error } = await client
      .from('zoon_circuit_breaker')
      .select('failure_count')
      .eq('agent_name', agentName)
      .single();

    if (error && error.code !== 'PGRST116') throw error;

    const newCount = (data?.failure_count || 0) + 1;
    const isOpen = newCount >= this.MAX_FAILURES;

    const { error: writeError } = await client
      .from('zoon_circuit_breaker')
      .upsert({
        agent_name: agentName,
        failure_count: newCount,
        last_failure_at: new Date().toISOString(),
        is_circuit_open: isOpen
      }, { onConflict: 'agent_name' });

    if (writeError) throw writeError;

    const { ZoonAuditService } = await import('../observability/audit-service');
    if (isOpen) {
      console.warn(`[Circuit Breaker] Circuit OPEN for agent: ${agentName}`);
      await ZoonAuditService.logCircuitOpen(agentName, { failureCount: newCount, timestamp: new Date().toISOString() });
    } else {
      await ZoonAuditService.logAgentFailure(agentName, { failureCount: newCount, timestamp: new Date().toISOString() });
    }
  }

  static async recordSuccess(agentName: string): Promise<void> {
    await this.resetAgent(agentName);
  }

  private static async resetAgent(agentName: string): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from('zoon_circuit_breaker')
      .upsert({
        agent_name: agentName,
        failure_count: 0,
        is_circuit_open: false,
        last_failure_at: null
      }, { onConflict: 'agent_name' });

    if (error) throw error;
  }
}
