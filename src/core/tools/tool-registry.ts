// @ts-nocheck
// src/core/tools/tool-registry.ts
import { tool, jsonSchema } from 'ai';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

export interface ToolDefinition {
  id: string;
  name: string;
  display_name: string;
  description: string;
  handler_key: string;
  input_schema: any;
  is_active: boolean;
  requires_permission: string | null;
  always_available: boolean;
  block_when: string[] | null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ✅ RegExp Cache — يمنع إنشاء RegExp من DB strings في كل طلب
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const _regexCache = new Map<string, RegExp>();

function getCachedRegex(pattern: string): RegExp {
  if (!_regexCache.has(pattern)) {
    try {
      _regexCache.set(pattern, new RegExp(pattern, 'i'));
    } catch {
      _regexCache.set(pattern, /(?!x)x/);
    }
  }
  return _regexCache.get(pattern)!;
}

export async function findNativeToolForTask(taskDescription: string): Promise<any | null> {
  try {
    const { data: nativeTools } = await supabase
      .from('native_tools')
      .select('*')
      .eq('is_active', true);

    if (!nativeTools) return null;

    for (const t of nativeTools) {
      const patterns: string[] = t.regex_patterns || [];
      const isMatch = patterns.some(p => getCachedRegex(p).test(taskDescription));
      if (isMatch) return t;
    }

    if (/(?:رسم|رسماً)\s*(?:بياني|بيانياً)|chart|plot|انشئ\s*رسم|أنشئ\s*رسم/i.test(taskDescription)) {
      const fallbackTool = nativeTools.find(t => t.name === 'native_chart');
      if (fallbackTool) return fallbackTool;
    }

    if (/(?:تقرير|report)\s*(?:نصي|سريع|مبسط|نصيا|سريعا|مبسطا)/i.test(taskDescription)) {
      const fallbackTool = nativeTools.find(t => t.name === 'native_report');
      if (fallbackTool) return fallbackTool;
    }

    return null;
  } catch (err: any) {
    console.warn('[ToolRegistry] findNativeToolForTask failed:', err.message);
    return null;
  }
}

/**
 * جلب تعريفات الأدوات من قاعدة البيانات (الأدوات التقليدية)
 */
export async function fetchToolDefinitions(
  teamId?: string | null
): Promise<ToolDefinition[]> {
  try {
    const { data: tools, error } = await supabase
      .from('agent_tools')
      .select('*')
      .eq('is_active', true);

    if (error) throw error;
    return tools || [];
  } catch (error: any) {
    console.error('[ToolRegistry] Error fetching definitions:', error.message);
    return [];
  }
}

/**
 * جلب الوظائف الديناميكية من بنك الوظائف + الإضافات + الأدوات الداخلية
 */
export async function fetchSkillTools(
  category?: string | null,
  options?: {
    includeNative?: boolean;
    includeSmith?: boolean;
    agentKey?: string;
  }
): Promise<any[]> {
  const { includeNative = true, agentKey } = options || {};

  try {
    // 1. جلب المهارات من بنك الوظائف التقليدي
    let query = supabase
      .from('ai_skill_functions')
      .select(`
        *,
        ai_skills!inner (
          id,
          name,
          category,
          is_active
        )
      `)
      .eq('is_active', true)
      .eq('ai_skills.is_active', true);

    if (category) {
      query = query.eq('ai_skills.category', category);
    }

    const { data: functions, error } = await query;
    if (error) console.error('[Tool Registry] 🚨 Error fetching functions:', error);

    const standardSkills = (functions || []).map(fn => ({
      id: fn.id,
      name: fn.name,
      display_name: fn.label,
      description: fn.description,
      input_schema: fn.input_schema || { type: 'object', properties: {} },
      handler_id: fn.handler_id,
      pipeline_id: fn.pipeline_id,
      skill_type: fn.type,
      skill_name: (fn.ai_skills as any)?.name || 'general',
      category: (fn.ai_skills as any)?.category,
    }));

    // 2. جلب المهارات من الإضافات
    const { data: plugins } = await supabase
      .from('zoon_plugins')
      .select('*')
      .eq('is_active', true);

    const pluginSkills: any[] = [];
    if (plugins) {
      plugins.forEach(plugin => {
        const skills = plugin.manifest?.skills || [];
        skills.forEach((s: any) => {
          pluginSkills.push({
            id: `plugin-${plugin.id}-${s.name}`,
            name: s.name,
            display_name: s.display_name || s.name,
            description: s.description,
            input_schema: s.input_schema || { type: 'object', properties: {} },
            skill_type: 'plugin',
            skill_name: plugin.name,
            plugin_id: plugin.id,
          });
        });
      });
    }

    // 3. مهارات النظام الأساسية
    const systemSkills = [
      {
        id: 'system-delegation',
        name: 'delegate_to_agent',
        display_name: 'تفويض وكيل آخر',
        description: 'استخدم هذه الأداة عندما تحتاج لمساعدة من وكيل آخر.',
        input_schema: {
          type: 'object',
          properties: {
            targetAgent: { type: 'string', enum: ['accounting', 'inventory', 'reports'], description: 'الوكيل المستهدف' },
            reason: { type: 'string', description: 'سبب التفويض' },
            context: { type: 'string', description: 'سياق إضافي للوكيل التالي' },
          },
          required: ['targetAgent', 'reason'],
        },
        skill_type: 'handler',
        handler_id: 'delegate_to_agent',
      },
      {
        id: 'system-financial-fetcher',
        name: 'get_real_data',
        display_name: 'جالب البيانات الداخلية',
        description: 'الاستعلام المباشر من قاعدة بيانات النظام الداخلية فقط. استخدم هذه الأداة فقط عند طلب تقارير مالية داخلية أو بيانات تاريخية من النظام (مبيعات، فواتير، مستودعات). يمكنك استخدام خاصية category للتصفية بالفئة. لا تستخدمها لأسعار حالية أو معلومات عامة.',
        input_schema: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: ['sales_summary', 'delivery_dues', 'warehouse_stats', 'market_prices', 'all'],
              description: 'نوع البيانات المطلوبة',
            },
            category: {
              type: 'string',
              description: 'اسم الفئة للتصفية (مثل: خردة، معادن)',
            },
            dateFrom: { type: 'string', description: 'تاريخ البداية YYYY-MM-DD' },
            dateTo: { type: 'string', description: 'تاريخ النهاية YYYY-MM-DD' },
          },
          required: ['type'],
        },
        skill_type: 'handler',
        handler_id: 'financial-fetcher',
      },
    ];

    // 4. الأدوات الداخلية (Native Tools)
    let nativeSkills: any[] = [];
    if (includeNative) {
      let nativeQuery = supabase
        .from('native_tools')
        .select('*')
        .eq('is_active', true);

      if (agentKey) {
        nativeQuery = nativeQuery.contains('agent_keys', [agentKey]);
      }

      const { data: nativeTools } = await nativeQuery;

      nativeSkills = (nativeTools || []).map(t => ({
        id: `native-${t.id}`,
        name: t.name,
        display_name: t.display_name,
        description: t.description,
        input_schema: t.input_schema || t.parameters_schema || { type: 'object', properties: {} },
        skill_type: 'native',
        handler_id: t.handler_key || (t.handler_type === 'formula' ? 'native-formula-handler' : undefined),
        output_type: t.output_type,
        tool_type: t.tool_type,
        generated_by: t.generated_by,
      }));
    }

    return [...standardSkills, ...pluginSkills, ...systemSkills, ...nativeSkills];
  } catch (error: any) {
    console.error('[ToolRegistry] Error fetching skill tools:', error.message);
    return [];
  }
}

/**
 * تحويل التعريف الديناميكي إلى أداة تنفيذية (AI SDK Tool)
 */
export function createDynamicTool(
  def: any,
  handler: (args: any, context?: any) => Promise<any>
) {
  return tool({
    description: def.description,
    inputSchema: jsonSchema(def.input_schema || { type: 'object', properties: {} }),
    execute: async (args: any) => {
      // Temporary fail-closed containment: tool execution currently passes
      // plain args and descriptive metadata, not an opaque authorized task
      // context. Do not invoke handlers until the canonical runtime is wired.
      throw new Error('ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED');
      try {
        console.log(`🚀 [Tool Execution] Running: ${def.name}`, args);
        const response = await handler(args, {
          toolName: def.name,
          skillType: def.skill_type,
          handlerId: def.handler_id,
          pipelineId: def.pipeline_id,
        });
        return response?.data || response;
      } catch (error: any) {
        console.error(`[Tool Execution Error: ${def.name}]`, error.message);
        return { success: false, error: error.message };
      }
    },
  });
}

/**
 * جلب كافة الأدوات المتاحة لوكيل معين وتجهيزها للتنفيذ
 */
export async function fetchAgentTools(agentKey: string, teamId?: string | null): Promise<Record<string, any>> {
  try {
    const { data: agent } = await supabase
      .from('zoon_agents')
      .select('skill_category')
      .eq('agent_key', agentKey)
      .single();

    const category = agent?.skill_category || null;
    const skillDefs = await fetchSkillTools(category, { agentKey });

    const tools: Record<string, any> = {};
    const { executeSovereignFunction } = await import('../functions/orchestrator');

    skillDefs.forEach(def => {
      tools[def.name] = createDynamicTool(def, async (args) => {
        const functionRef = def.handler_id || def.name;
        return await executeSovereignFunction(functionRef, args);
      });
    });

    return tools;
  } catch (error: any) {
    console.error(`[ToolRegistry] Error building agent tools for ${agentKey}:`, error.message);
    return {};
  }
}
