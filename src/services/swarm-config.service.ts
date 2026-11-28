import { supabase } from '@/lib/supabase';
import { MasterConfig } from '@/core/types/state';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 دقائق للتخزين المؤقت لسياسة النظام
let cachedConfig: MasterConfig | null = null;
let cacheTimestamp = 0;

export async function getActiveSwarmConfig(): Promise<MasterConfig> {
  const now = Date.now();

  if (cachedConfig && (now - cacheTimestamp) < CACHE_TTL_MS) {
    return cachedConfig;
  }

  try {
    const { data, error } = await (supabase as any)
      .from('zoon_swarm_config')
      .select('*')
      .eq('is_active', true)
      .single();

    if (error || !data) {
      console.warn('[SwarmConfigService] ⚠️ Could not fetch active config, using default master policy:', error?.message);
      return getDefaultConfig();
    }

    const config: MasterConfig = {
      routingEngine: (data.routing_strategy === 'llm_semantic' ? 'llm' : data.routing_strategy === 'keyword' ? 'keywords' : 'hybrid') as any,
      performanceTier: (data.default_model_tier === 'fast' ? 'fast' : 'smart') as any,
      securityLevel: (data.security_level === 'strict' ? 'strict' : 'standard') as any,
      maxIterations: data.max_iterations || 10,
      timeoutMs: (data.max_iterations || 10) * 5000,
      activePersonaId: data.active_persona_id,
    };

    cachedConfig = config;
    cacheTimestamp = now;
    return config;
  } catch (err: any) {
    console.warn('[SwarmConfigService] Exception loading config:', err?.message);
    return getDefaultConfig();
  }
}

export function invalidateSwarmConfigCache(): void {
  cachedConfig = null;
  cacheTimestamp = 0;
  console.log('[SwarmConfigService] 🗑️ Master config cache invalidated.');
}

function getDefaultConfig(): MasterConfig {
  return {
    routingEngine: 'hybrid',
    performanceTier: 'smart',
    securityLevel: 'standard',
    maxIterations: 10,
    timeoutMs: 30000,
  };
}
