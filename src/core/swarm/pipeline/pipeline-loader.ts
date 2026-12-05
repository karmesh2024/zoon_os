// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Pipeline Loader v2 (reads function_pipelines)
// ═══════════════════════════════════════════════════════════════════

import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { logger } from '../../utils/logger';

export interface PipelineRecord {
  id: string;
  name: string;
  description?: string;
  nodes: any[];
  edges: any[];
  trigger_config: {
    type: 'intent_match' | 'regex' | 'exact';
    keywords: string[];
    exclude_keywords: string[];
    confidence_threshold: number;
    match_mode: 'any' | 'all';
  };
  priority: number;
  is_active: boolean;
  is_deployed: boolean;
  execution_config?: {
    timeout_ms: number;
    max_retries: number;
    fallback_to_swarm: boolean;
  };
}

interface CacheEntry {
  pipelines: PipelineRecord[];
  timestamp: number;
}

export class PipelineLoader {
  private static instance: PipelineLoader;
  private cache: CacheEntry | null = null;
  private readonly CACHE_TTL = 30000; // 30 seconds

  // Server-only Zoon client. Never fall back to generic/Remony credentials.
  private supabase = getSupabaseAdmin();

  static getInstance(): PipelineLoader {
    if (!PipelineLoader.instance) {
      PipelineLoader.instance = new PipelineLoader();
    }
    return PipelineLoader.instance;
  }

  private buildGraph(record: PipelineRecord): { nodes: any[]; edges: any[] } {
    return {
      nodes: record.nodes || [],
      edges: record.edges || []
    };
  }

  async loadActivePipelines(): Promise<(PipelineRecord & { graph: any })[]> {
    const now = Date.now();

    if (this.cache && (now - this.cache.timestamp) < this.CACHE_TTL) {
      logger.info(`Using cached pipelines (${this.cache.pipelines.length} active)`);
      return this.cache.pipelines.map(p => ({ ...p, graph: this.buildGraph(p) }));
    }

    const { data, error } = await this.supabase
      .from('function_pipelines')
      .select('id, name, description, nodes, edges, trigger_config, priority, is_active, is_deployed, execution_config')
      .eq('is_active', true)
      .eq('is_deployed', true)
      .order('priority', { ascending: true });

    if (error) {
      logger.error('Failed to load pipelines from function_pipelines:', error.message || error);
      return [];
    }

    const pipelines: PipelineRecord[] = data || [];
    this.cache = { pipelines, timestamp: now };
    logger.info(`Loaded ${pipelines.length} active pipelines from function_pipelines`);

    return pipelines.map(p => ({
      ...p,
      graph: this.buildGraph(p)
    }));
  }

  invalidateCache(): void {
    logger.info('Pipeline cache invalidated');
    this.cache = null;
  }

  async getPipelineById(id: string): Promise<(PipelineRecord & { graph: any }) | null> {
    const { data, error } = await this.supabase
      .from('function_pipelines')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      logger.error(`Pipeline not found: ${id}`);
      return null;
    }

    return { ...data, graph: this.buildGraph(data) };
  }
}
