/**
 * ═══════════════════════════════════════════════════════════════
 * DB Config Loader with In-Memory Cache + TTL
 * ═══════════════════════════════════════════════════════════════
 */

import { supabase, supabaseAdmin } from '@/lib/supabase';

// يستخدم الـ Admin Client لقراءة بيانات الإعداد النظامية دون قيود RLS
const dbReader = supabaseAdmin || supabase;
import type {
  AgentKey,
  FastPathRule,
  AgentConfig,
  RoutingThresholds,
  SwarmLimits,
  SwarmComposition,
} from './types';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 دقائق

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

class RoutingConfigCache {
  private cache = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): T | null {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }

  set<T>(key: string, data: T, ttlMs = CACHE_TTL_MS): void {
    this.cache.set(key, { data, expiresAt: Date.now() + ttlMs });
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) this.cache.delete(key);
    }
  }
}

export class RoutingDBLoader {
  private cache = new RoutingConfigCache();

  // ── Fast Path Rules ─────────────────────────────────────────
  async getFastPathRules(): Promise<FastPathRule[]> {
    const cached = this.cache.get<FastPathRule[]>('fast_path_rules');
    if (cached) return cached;

    const hardcodedDefaults = getDefaultFastPathRules();

    try {
    const { data, error } = await dbReader!
        .from('routing_rules')
        .select('*')
        .eq('rule_type', 'fast_path')
        .eq('is_active', true)
        .order('priority', { ascending: false });

      if (error) throw error;

      const dbRules: FastPathRule[] = (data || []).map((row: any) => ({
        id: row.id,
        pattern: new RegExp(row.regex_pattern, 'i'),
        targetAgent: (row.config?.targetAgent as AgentKey) || 'general',
        confidence: row.config?.confidence || 0.9,
        reason: row.config?.reason || 'DB fast path rule',
        priority: row.priority || 0,
        isActive: row.is_active,
      }));

      // ★ [Fix] دمج قواعد DB مع القواعد الافتراضية دائماً — DB تُعطى الأولوية الأعلى
      const dbIds = new Set(dbRules.map(r => r.id));
      const mergedDefaults = hardcodedDefaults.filter(r => !dbIds.has(r.id));
      const merged = [...dbRules, ...mergedDefaults].sort((a, b) => b.priority - a.priority);

      this.cache.set('fast_path_rules', merged);
      return merged;
    } catch (error) {
      console.warn('[RoutingDB] Failed to load fast path rules from DB — using hardcoded defaults:', error);
      return hardcodedDefaults;
    }
  }


  // ── Keyword Rules (for keyword scoring) ─────────────────────
  async getKeywordRules(): Promise<Map<AgentKey, string[]>> {
    const cached = this.cache.get<Map<AgentKey, string[]>>('keyword_rules');
    if (cached) return cached;

    try {
      const { data, error } = await dbReader!
        .from('routing_rules')
        .select('agent_key, keywords')
        .eq('rule_type', 'keyword')
        .eq('is_active', true);

      if (error) throw error;

      const map = new Map<AgentKey, string[]>();
      for (const row of (data || []) as any[]) {
        if (row.agent_key && row.keywords?.length) {
          const existing = map.get(row.agent_key as AgentKey) || [];
          map.set(row.agent_key as AgentKey, Array.from(new Set([...existing, ...row.keywords])));
        }
      }

      this.cache.set('keyword_rules', map);
      return map;
    } catch (error) {
      console.warn('[RoutingDB] Failed to load keyword rules:', error);
      return getDefaultKeywords();
    }
  }

  // ── Thresholds ──────────────────────────────────────────────
  async getThresholds(): Promise<RoutingThresholds> {
    const cached = this.cache.get<RoutingThresholds>('thresholds');
    if (cached) return cached;

    const defaults = getDefaultThresholds();
    try {
      const { data, error } = await dbReader!
        .from('routing_rules')
        .select('config')
        .eq('rule_type', 'threshold')
        .eq('is_active', true)
        .maybeSingle();

      if (error || !(data as any)?.config) {
        this.cache.set('thresholds', defaults);
        return defaults;
      }

      const merged = { ...defaults, ...(data as any).config };
      this.cache.set('thresholds', merged);
      return merged;
    } catch {
      this.cache.set('thresholds', defaults);
      return defaults;
    }
  }

  // ── Swarm Limits ────────────────────────────────────────────
  async getSwarmLimits(): Promise<SwarmLimits> {
    const cached = this.cache.get<SwarmLimits>('swarm_limits');
    if (cached) return cached;

    const defaults = getDefaultSwarmLimits();
    try {
      const { data, error } = await dbReader!
        .from('routing_rules')
        .select('config')
        .eq('rule_type', 'swarm_limit')
        .eq('is_active', true)
        .maybeSingle();

      if (error || !(data as any)?.config) {
        this.cache.set('swarm_limits', defaults);
        return defaults;
      }

      const merged = { ...defaults, ...(data as any).config };
      this.cache.set('swarm_limits', merged);
      return merged;
    } catch {
      this.cache.set('swarm_limits', defaults);
      return defaults;
    }
  }

  // ── Swarm Templates ─────────────────────────────────────────
  async getSwarmTemplates(): Promise<SwarmComposition[]> {
    const cached = this.cache.get<SwarmComposition[]>('swarm_templates');
    if (cached) return cached;

    try {
      const { data, error } = await dbReader!
        .from('swarm_templates')
        .select('*')
        .eq('is_active', true);

      if (error) throw error;

      const templates: SwarmComposition[] = ((data || []) as any[]).map((row: any) => ({
        agents: row.agents || [],
        executionOrder: row.execution_strategy || 'auto',
        estimatedCost: row.cost_tier || 'balanced',
        templateId: row.id,
      }));

      this.cache.set('swarm_templates', templates);
      return templates;
    } catch (error) {
      console.warn('[RoutingDB] Failed to load swarm templates:', error);
      return [];
    }
  }

  // ── Agent Configs ───────────────────────────────────────────
  async getAgentConfigs(): Promise<Map<AgentKey, AgentConfig>> {
    const cached = this.cache.get<Map<AgentKey, AgentConfig>>('agent_configs');
    if (cached) return cached;

    try {
      const { data, error } = await dbReader!
        .from('zoon_agents')
        .select('agent_key, display_name, sop, skill_category, keywords, is_active');

      if (error) throw error;

      const map = new Map<AgentKey, AgentConfig>();
      for (const row of ((data || []) as any[])) {
        map.set(row.agent_key as AgentKey, {
          agentKey: row.agent_key as AgentKey,
          name: row.display_name || row.agent_key,
          description: row.sop?.slice(0, 200) || '',
          skills: row.skill_category ? [row.skill_category] : [],
          examples: [],
          keywords: row.keywords ? (Array.isArray(row.keywords) ? row.keywords : row.keywords.split(',').map((k: string) => k.trim())) : [],
          modelTier: 'balanced',
          isActive: row.is_active,
          sop: row.sop,
        });
      }

      this.cache.set('agent_configs', map);
      return map;
    } catch (error) {
      console.warn('[RoutingDB] Failed to load agent configs:', error);
      return new Map();
    }
  }

  // ── Invalidate Cache ────────────────────────────────────────
  invalidateCache(): void {
    this.cache.invalidate();
    console.log('[RoutingDB] Cache invalidated');
  }
}

// ── Defaults (Fallback if DB fails) ───────────────────────────

function getDefaultFastPathRules(): FastPathRule[] {
  return [
    {
      id: 'default-personal',
      pattern: /(?:من أنا|من انا|who am i)/i,
      targetAgent: 'smith',
      confidence: 0.98,
      reason: 'Personal retrieval fallback',
      priority: 100,
      isActive: true,
    },
    {
      id: 'default-code',
      pattern: /(?:اكتب|انشئ|create|write)\s+(?:كود|code|function)/i,
      targetAgent: 'smith',
      confidence: 0.95,
      reason: 'Code generation fallback',
      priority: 95,
      isActive: true,
    },
    // ★ [Fast Path] الموردون → task_decomposer (يُشغّل purchasing → reports تلقائياً)
    {
      id: 'fast-path-suppliers',
      pattern: /(?:مورد|موردين|موردون|الموردين|الموردون|تقرير\s+مورد|تقرير\s+مشتريات|supplier|suppliers|procurement)/i,
      targetAgent: 'task_decomposer' as AgentKey,
      confidence: 0.96,
      reason: 'Supplier/procurement report → purchasing→reports swarm',
      priority: 92,
      isActive: true,
    },
    // ★ [Fast Path] المخزون → task_decomposer (يُشغّل inventory → reports)
    {
      id: 'fast-path-inventory',
      pattern: /(?:تقرير\s+(?:مخزون|المخزون|مخازن)|(?:مخزون|جرد|بضائع)\s+(?:تفصيلي|شامل|كامل))/i,
      targetAgent: 'task_decomposer' as AgentKey,
      confidence: 0.95,
      reason: 'Inventory report → inventory→reports swarm',
      priority: 91,
      isActive: true,
    },
    // ★ [Fast Path] التقارير المالية الشاملة → task_decomposer
    {
      id: 'fast-path-financial-report',
      pattern: /(?:تقرير\s+(?:مالي|مبيعات|أرباح|حسابات|شامل)|ملخص\s+(?:مالي|مبيعات))/i,
      targetAgent: 'task_decomposer' as AgentKey,
      confidence: 0.93,
      reason: 'Financial report → accounting→reports swarm',
      priority: 90,
      isActive: true,
    },
  ];
}

function getDefaultKeywords(): Map<AgentKey, string[]> {
  return new Map([
    ['accounting', ['مبيعات','مالي','حسابات','أرباح','ديون','فواتير','رأس المال','صافي','خسائر','إيراد','تمويل','ربحية','ميزانية','sales','finance','financial','accounting','dues','profits','revenue']],
    ['purchasing', ['مورد','موردين','موردون','الموردين','مشتريات','المشتريات','توريد','supplier','suppliers','procurement','purchase','purchases','po']],
    ['researcher', ['ابحث','بحث','اجلب','أحدث','أخبار','سعر','نفط','سوق','خارجي','research','search','browse','internet','web','أسعار','تحليل السوق']],
    ['reports', ['report','reports','summary','pdf','تقرير','تقارير','ملخص']],
    ['inventory', ['inventory','stock','warehouse','products','items','levels','مخزن','مخازن','جرد','أصناف','كميات','مخزون']],
    ['smith', ['كود','برمجة','ساندبوكس','python','فيبوناتشي','متتالية','معادلة','رياضية','code','run','sandbox','interpreter','دالة','دوال','function','functions','create','swot']],
    ['notifications', ['واتساب','whatsapp','رسالة','رسائل','إشعار','تنبيه','إرسال','notification','notify','message','sms','email','إخطار']],
  ]);
}

function getDefaultThresholds(): RoutingThresholds {
  return {
    semanticSmallLib: 0.70,
    semanticMidLib: 0.65,
    semanticLargeLib: 0.60,
    semanticStrong: 0.85,
    keywordMinScore: 2,
    decomposerSecondAgent: 0.72,
    decomposerMatchFloor: 0.60,
    experienceBoost: 0.05,
    experienceSuccessRate: 0.70,
    overwriteTrustConf: 0.85,
    llmRouterMinConfidence: 0.75,
    fastPathMinConfidence: 0.90,
  };
}

function getDefaultSwarmLimits(): SwarmLimits {
  return {
    maxSubagents: 3,
    subagentTimeoutMs: 30_000,
    smithTimeoutMs: 60_000,
    wordThreshold: 15,
    successCompletenessThreshold: 0.5,
  };
}

export const routingDBLoader = new RoutingDBLoader();
