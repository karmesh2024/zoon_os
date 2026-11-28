import { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase';
import { logger } from '../../utils/logger';

export interface ExecutionLevel {
  level: number;
  agents: string[];
  canParallel: boolean;
}

/**
 * محرك تحليل التبعيات وترتيب المستويات (DAG Analyzer v1.0)
 * يستخدم خوارزمية Kahn (Topological Sort) لتحويل التبعيات إلى مستويات تنفيذية مرحلية
 */
export async function analyzeAgentDependencies(
  agentKeys: string[],
  customSupabase?: SupabaseClient
): Promise<ExecutionLevel[]> {
  if (!agentKeys || agentKeys.length === 0) {
    return [];
  }

  // إذا كان المطلوب وكيل واحد فقط → مستوى واحد مباشر
  if (agentKeys.length === 1) {
    return [{ level: 0, agents: agentKeys, canParallel: false }];
  }

  const db = customSupabase || (supabaseAdmin as any);

  // 1. جلب التبعيات المسجلة للوكلاء من قاعدة البيانات
  const { data: dbAgents, error } = await db
    .from('zoon_agents')
    .select('agent_key, dependencies, execution_mode')
    .in('agent_key', agentKeys);

  if (error) {
    logger.error(`[DAG Analyzer] 🚨 DB fetch error: ${error.message}`);
    throw new Error(`DAG_RESOLUTION_FAILED: Cannot resolve dependencies due to database error (${error.message})`);
  }

  const depMap = new Map<string, string[]>();
  for (const a of dbAgents || []) {
    depMap.set(a.agent_key, Array.isArray(a.dependencies) ? a.dependencies : []);
  }

  // 2. بناء الرسم البياني وحساب الـ In-Degree (Kahn's Algorithm)
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const key of agentKeys) {
    inDegree.set(key, 0);
    adj.set(key, []);
  }

  for (const agentKey of agentKeys) {
    const deps = [...(depMap.get(agentKey) || [])];
    // ★ [Implicit Aggregator Dependency] وكيل التقارير (reports) يعتمد دائماً على باقي الوكلاء في السرب
    if (agentKey === 'reports') {
      for (const otherKey of agentKeys) {
        if (otherKey !== 'reports' && !deps.includes(otherKey)) {
          deps.push(otherKey);
        }
      }
    }

    for (const dep of deps) {
      // فقط إذا كان الوكيل التابع موجوداً في قائمة المهام المطلوبة
      if (agentKeys.includes(dep)) {
        adj.get(dep)!.push(agentKey);
        inDegree.set(agentKey, (inDegree.get(agentKey) || 0) + 1);
      }
    }
  }


  // 3. بناء المستويات التكعيبية (Execution Levels)
  const levels: ExecutionLevel[] = [];
  const remaining = new Set(agentKeys);

  while (remaining.size > 0) {
    const currentLevel: string[] = [];

    for (const key of Array.from(remaining)) {
      if ((inDegree.get(key) || 0) === 0) {
        currentLevel.push(key);
      }
    }

    // إذا لم نجد أي وكيل جاهز وبقيت عناصر → يوجد تفويض دائري (Circular Dependency)
    if (currentLevel.length === 0) {
      logger.error(`[DAG Analyzer] 🚨 Circular dependency detected in agents: [${Array.from(remaining).join(', ')}]`);
      throw new Error(`EXECUTION_BLOCKED: Circular dependency detected in agents [${Array.from(remaining).join(', ')}]`);
    }

    levels.push({
      level: levels.length,
      agents: currentLevel,
      canParallel: currentLevel.length > 1,
    });

    for (const key of currentLevel) {
      remaining.delete(key);
      const nextAgents = adj.get(key) || [];
      for (const next of nextAgents) {
        inDegree.set(next, (inDegree.get(next) || 0) - 1);
      }
    }
  }

  logger.info(`[DAG Analyzer] 📊 Generated ${levels.length} execution level(s) for [${agentKeys.join(', ')}]`);
  return levels;
}
