/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — AI Builder Schema & Guardrails Validator
 * ═══════════════════════════════════════════════════════════════
 * 
 * مسؤول عن:
 * 1. التحقق الصارم بـ Zod من هيكل الوكيل المُنشأ بواسطة AI Builder
 * 2. تطبيق قواعد الحوكمة الجبرية (Hard Guardrails) بناءً على دور الوكيل
 * 3. حفظ/تحديث بيانات الوكيل في DB وبنك القوالب وإبطال الكاش
 */

import { z } from 'zod';
import { supabaseServiceRole } from '@/lib/supabase';
import { routingDBLoader } from '../routing/db-loader';

// ━━━ 1. تعريف الأدوار والحدود الجبرية ━━━

export const AGENT_ROLES = [
  'data_fetcher',
  'synthesizer',
  'researcher',
  'executor',
  'orchestrator',
  'guardian',
  'system',
] as const;

export type AgentRoleType = typeof AGENT_ROLES[number];

/**
 * الأدوات المحظورة مطلقاً بحسب كل دور لمنع اختراق الصلاحيات
 */
export const ROLE_ABSOLUTE_FORBIDDEN: Record<AgentRoleType, string[]> = {
  data_fetcher: ['web_search', 'web-search', 'deep_research', 'deep-research', 'code_execution'],
  researcher: ['get_real_data', 'code_execution'],
  synthesizer: ['web_search', 'web-search', 'deep_research', 'deep-research', 'code_execution'],
  executor: ['web_search', 'web-search'],
  orchestrator: ['code_execution'],
  guardian: ['code_execution', 'web_search', 'web-search'],
  system: ['code_execution'],
};

// ━━━ 2. Zod Schema الموحد لإعدادات الوكيل ━━━

export const AgentMetadataSchema = z.object({
  agent_key: z
    .string()
    .min(2, 'رمز الوكيل يجب أن يكون حرفين على الأقل')
    .max(50, 'رمز الوكيل لا يتجاوز 50 حرفاً')
    .regex(/^[a-z0-9_-]+$/, 'رمز الوكيل يجب أن يحتوي فقط على أحرف صغيرة وأرقام وشرطة (-) أو سفلى (_)'),
  display_name: z
    .string()
    .min(2, 'الاسم المعروض يجب أن يكون حرفين على الأقل')
    .max(120, 'الاسم المعروض لا يتجاوز 120 حرفاً'),
  description: z.string().max(5000, 'الوصف لا يتجاوز 5000 حرف').optional().default(''),
  role: z.string().min(1, 'الدور الوظيفي مطلوب').default('synthesizer'),

  maturity_level: z
    .number()
    .int()
    .min(1, 'مستوى النضج يبدأ من 1')
    .max(5, 'مستوى النضج المسموح حتى 5')
    .default(2),
  status: z
    .enum(['draft', 'testing', 'active', 'archived'])
    .default('draft'),
  avatar_emoji: z.string().default('🤖'),
  avatar_url: z.string().nullable().optional(),
  agent_color: z.string().optional().default('#6366f1'),
  category: z.string().min(1).default('general'),
  routing_keywords: z
    .array(z.string())
    .optional()
    .default(['agent']),
  routing_threshold: z.number().min(0.1).max(1.0).default(0.70),
  allowed_tools: z.array(z.string()).default([]),
  forbidden_tools: z.array(z.string()).default([]),
  default_model: z.string().default('gemini-2.5-flash'),
  max_steps: z.number().int().min(1).max(20).default(5),
  show_in_store: z.boolean().default(true),
  sop: z.string().optional().default(''),
});

export type AgentMetadataInput = z.infer<typeof AgentMetadataSchema>;

// ━━━ 3. دالة فحص وتصفية الحراسة الجبرية (Guardrails) ━━━

export function applyRoleGuardrails(role: AgentRoleType | string, allowedTools: string[]): {
  sanitizedTools: string[];
  removedTools: string[];
} {
  const forbiddenList = ROLE_ABSOLUTE_FORBIDDEN[role as AgentRoleType] || [];
  const removedTools: string[] = [];
  const sanitizedTools = allowedTools.filter((tool) => {
    if (forbiddenList.includes(tool)) {
      removedTools.push(tool);
      return false;
    }
    return true;
  });

  return { sanitizedTools, removedTools };
}

// ━━━ 4. دالة التحقق والحفظ في الداتابيز وكاش التوجيه ━━━

export async function validateAndSaveAgent(rawData: unknown): Promise<{
  success: boolean;
  agentKey?: string;
  data?: AgentMetadataInput;
  warnings?: string[];
  error?: string;
}> {
  try {
    // أ. التحقق من الهيكل عبر Zod
    const parseResult = AgentMetadataSchema.safeParse(rawData);
    if (!parseResult.success) {
      const formattedError = parseResult.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join(' | ');
      return { success: false, error: `فشل التحقق من صحة البيانات: ${formattedError}` };
    }

    const agentData = parseResult.data;
    const warnings: string[] = [];

    // ب. تطبيق الحراسة الصارمة على الأدوات المسموحة
    const { sanitizedTools, removedTools } = applyRoleGuardrails(agentData.role, agentData.allowed_tools);
    if (removedTools.length > 0) {
      warnings.push(`تمت إزالة الأدوات التالية حمايةً للدور (${agentData.role}): ${removedTools.join(', ')}`);
      agentData.allowed_tools = sanitizedTools;
    }

    // ج. مزامنة البيانات أولاً مع zoon_agents للحصول على الـ UUID المعتمد للنظام
    const zoonPayload = {
      agent_key: agentData.agent_key,
      display_name: agentData.display_name,
      sop: agentData.sop || agentData.description || '',
      skill_category: agentData.category,
      category: agentData.category,
      keywords: Array.isArray(agentData.routing_keywords) ? agentData.routing_keywords.join(',') : (agentData.routing_keywords || ''),
      is_active: agentData.status === 'active',
      capabilities: (rawData as any).capabilities || (rawData as any).capability_ids || ['market.analysis'],
      allowed_tenant_scopes: (rawData as any).allowed_tenant_scopes || ['*'],
      priority: (rawData as any).priority || 9999,
      tool_allowlist: agentData.allowed_tools || [],
      role: agentData.role,
      avatar_emoji: agentData.avatar_emoji || '🤖',
      avatar_url: agentData.avatar_url || null,
      agent_color: agentData.agent_color || '#6366f1',
      default_model: agentData.default_model || 'gemini-2.5-flash',
    };

    const { data: zoonAgent, error: zoonErr } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .upsert(zoonPayload, { onConflict: 'agent_key' })
      .select('id')
      .single();

    if (zoonErr) {
      console.warn(`[SchemaValidator] Warning: zoon_agents upsert notice: ${zoonErr.message}`);
    }

    const assignedUuid = zoonAgent?.id;

    // د. حفظ / تحديث البيانات في agent_metadata_catalog باستخدام نفس الـ UUID
    const payload = {
      ...(assignedUuid ? { id: assignedUuid } : {}),
      agent_key: agentData.agent_key,
      display_name: agentData.display_name,
      description: agentData.description || agentData.sop || '',
      role: agentData.role,
      maturity_level: agentData.maturity_level,
      status: agentData.status,
      avatar_emoji: agentData.avatar_emoji,
      avatar_url: agentData.avatar_url || null,
      agent_color: agentData.agent_color,
      category: agentData.category,
      routing_keywords: agentData.routing_keywords,
      routing_threshold: agentData.routing_threshold,
      allowed_tools: agentData.allowed_tools,
      forbidden_tools: Array.from(new Set([...agentData.forbidden_tools, ...(ROLE_ABSOLUTE_FORBIDDEN[agentData.role as AgentRoleType] || [])])),
      guardrail_rules: { sop: agentData.sop || '' },
      default_model: agentData.default_model,
      max_steps: agentData.max_steps,
      show_in_store: agentData.show_in_store,
      source: 'ai_generated',
      updated_at: new Date().toISOString(),
    };

    const { error: dbError } = await (supabaseServiceRole as any)
      .from('agent_metadata_catalog')
      .upsert(payload, { onConflict: 'agent_key' });

    if (dbError) {
      console.warn(`[SchemaValidator] Warning: agent_metadata_catalog upsert notice: ${dbError.message}`);
    }


    // د. إبطال الكاش لإجبار النظام على تحميل الوكيل الجديد فوراً
    routingDBLoader.invalidateCache();

    return {
      success: true,
      agentKey: agentData.agent_key,
      data: agentData,
      warnings,
    };
  } catch (err: any) {
    return { success: false, error: `خطأ غير متوقع أثناء المعالجة: ${err.message}` };
  }
}
