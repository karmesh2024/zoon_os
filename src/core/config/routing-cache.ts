// @ts-nocheck
import { supabase } from '@/lib/supabase';
import { logger } from '../utils/logger';
import { HARDCODED_FALLBACK_RULES, HARDCODED_FALLBACK_CATALOG, FallbackRule } from './routing-fallback';

/**
 * ZoonCache — Singleton In-Memory Cache Engine for DB Routing Rules & Agent Metadata
 * ═════════════════════════════════════════════════════════════════════════════════
 * يقلل الاستعلام عن Supabase من 50-100ms لكل طلب إلى <1ms.
 * يدعم TTL ديناميكي عبر البيئة CACHE_TTL_ROUTING.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  hits: number;
}

export class ZoonCache {
  private store = new Map<string, CacheEntry<any>>();
  private readonly TTL_MS: number;

  constructor() {
    const ttlSeconds = parseInt(process.env.CACHE_TTL_ROUTING || '300', 10);
    this.TTL_MS = ttlSeconds * 1000;
  }

  /**
   * جلب القيمة من الذاكرة أو تنفيذ الـ loader وحفظها
   */
  async get<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const cached = this.store.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      cached.hits++;
      return cached.data as T;
    }

    try {
      const freshData = await loader();
      if (freshData !== null && freshData !== undefined) {
        this.store.set(key, {
          data: freshData,
          expiresAt: Date.now() + this.TTL_MS,
          hits: 0,
        });
        return freshData;
      }
    } catch (err) {
      logger.warn(`[ZoonCache] Fetch failed for key '${key}', using stale or fallback:`, err);
    }

    // إذا فشل الـ Loader ونوجد داتا قديمة (حتى لو منتهية)، نستخدمها
    if (cached) {
      logger.info(`[ZoonCache] Returning expired stale cache for key '${key}' due to fetch error.`);
      return cached.data as T;
    }

    throw new Error(`[ZoonCache] Unable to load data for key '${key}' and no cache available.`);
  }

  /**
   * إبطال كاش مفتاح معين عند التعديل في Admin Panel
   */
  invalidate(key: string) {
    this.store.delete(key);
    logger.info(`[ZoonCache] Invalidated cache key: ${key}`);
  }

  /**
   * إبطال جميع الكاشات
   */
  invalidateAll() {
    this.store.clear();
    logger.info('[ZoonCache] Invalidated all cache keys');
  }

  getStats() {
    const stats: Record<string, { hits: number; ttlRemainingMs: number }> = {};
    for (const [key, entry] of this.store.entries()) {
      stats[key] = {
        hits: entry.hits,
        ttlRemainingMs: Math.max(0, entry.expiresAt - Date.now()),
      };
    }
    return stats;
  }
}

export const zoonCache = new ZoonCache();

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// دوان جلب البيانات المخبأة من DB مع Fallback
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function getCachedRoutingRules(): Promise<FallbackRule[]> {
  return zoonCache.get('routing_rules', async () => {
    const { data, error } = await supabase
      .from('routing_rules')
      .select('agent_key, keywords, weight, match_mode, rule_type, is_active, priority')
      .eq('is_active', true)
      .order('priority', { ascending: false });

    if (error || !data || data.length === 0) {
      logger.warn('[ZoonCache] DB routing_rules empty/failed, fallback to HARDCODED_FALLBACK_RULES');
      return HARDCODED_FALLBACK_RULES;
    }

    return data.map((r) => ({
      agent_key: r.agent_key,
      keywords: r.keywords || [],
      weight: r.weight ?? 1.0,
      match_mode: r.match_mode || 'any',
      rule_type: r.rule_type,
      priority: r.priority,
    }));
  });
}

export async function getCachedAgentCatalog(): Promise<any[]> {
  return zoonCache.get('agent_metadata_catalog', async () => {
    const { data, error } = await supabase
      .from('agent_metadata_catalog')
      .select('*')
      .eq('is_active', true);

    if (error || !data || data.length === 0) {
      logger.warn('[ZoonCache] DB agent_metadata_catalog empty/failed, fallback to HARDCODED_FALLBACK_CATALOG');
      return HARDCODED_FALLBACK_CATALOG;
    }

    return data;
  });
}

export async function getCachedSwarmTemplates(): Promise<any[]> {
  return zoonCache.get('swarm_templates', async () => {
    const { data, error } = await supabase
      .from('swarm_templates')
      .select('*')
      .eq('is_active', true)
      .order('usage_count', { ascending: false });

    if (error || !data) {
      logger.warn('[ZoonCache] DB swarm_templates fetch failed, returning empty array');
      return [];
    }

    return data;
  });
}
