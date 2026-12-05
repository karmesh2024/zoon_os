/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — AI Agent Builder API Endpoint
 * ═══════════════════════════════════════════════════════════════
 * 
 * استقبال الوصف النصي من المستخدم باللغة الطبيعية
 * صياغة هيكل الوكيل ذكياً عبر LLM
 * التثبت بـ Zod Schema & Guardrails والحفظ في Supabase
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateSovereignText } from '@/core/ai/model-provider';
import { validateAndSaveAgent, AGENT_ROLES } from '@/core/ai-builder/schema-validator';
import { enforceAgentGeneration, validateFormBeforeGeneration } from '@/core/ai-builder/enforcement';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';
import { resolveAllowedTenantScopes } from '@/domains/developer-platform/project-ownership-governance';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { prompt, mode = 'create', form } = body;

    const headerProj = req.headers.get('x-project-id');
    const headerOrg = req.headers.get('x-organization-id');
    const requestedProjectId = body.project_id || form?.projectId || (headerProj ? decodeURIComponent(headerProj) : undefined);
    const requestedOrganizationId = body.organization_id || form?.organizationId || (headerOrg ? decodeURIComponent(headerOrg) : undefined);
    const actorResult = await resolveTrustedActorScope(req, {
      requestedProjectId,
      requestedOrganizationId,
      operationType: 'MUTATION',
    });
    if (!actorResult.success) {
      return NextResponse.json(
        { success: false, error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }
    const projectId = actorResult.scope.projectId;
    const organizationId = actorResult.scope.organizationId;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 5) {
      return NextResponse.json(
        { success: false, error: 'يرجى تقديم وصف صريح ومفصل للوكيل المراد إنشاؤه' },
        { status: 400 }
      );
    }

    // ★ التحقق من الفورم المهيكل إذا كان موجوداً
    if (form) {
      const validation = validateFormBeforeGeneration(form);
      if (!validation.valid) {
        return NextResponse.json(
          { success: false, error: validation.errors.join(' | ') },
          { status: 400 }
        );
      }
    }

    const systemPrompt = `أنت مهندس دمج وتقييم وكلاء الذكاء الاصطناعي في Zoon OS 3.0.
مهمتك هي قراءة طلب المستخدم باللغة الطبيعية وتوليد كائن JSON كامل وصحيح لإعدادات الوكيل الجديد.

الأدوار المتاحة (role):
- data_fetcher: يجلب بيانات فقط من DB ولا يكتب
- synthesizer: يحلل ويكتب تقارير
- researcher: بحث ويب خارجي فقط
- executor: ينفذ عمليات محددة في الكود
- orchestrator: ينسق السرب
- guardian: يراقب ويقيم
- system: وكيل نظام عام

الأدوات المتاحة للنظام (allowed_tools):
- get_real_data, financial_fetcher, inventory_fetcher
- web_search, deep_research
- pdf_generator, pdf_generator3
- code_execution, calculator

النماذج المدعومة فعلياً في النظام (default_model) — اختر واحداً فقط:
- "gemini-2.5-flash" → للمهام السريعة والأرخص
- "gemini-2.5-pro" → للمهام المعقدة والتحليلية
- "llama-3.3-70b" → للمهام العربية السريعة
- "groq-llama" → للمهام التي تستدعي سرعة فائقة

1. ارجع فقط كائن JSON صالح وبدون أي Markdown fence أو نص خارج كائن الـ JSON.
2. لا تستخدم أداة محظورة لدور الوكيل المختار.
3. اكتب كلمات مفتاحية (routing_keywords) دقيقة بالعربية والإنجليزية (من 3 إلى 8 كلمات).
4. اكتب تعليمات تشغيلية (sop) واضحة ودقيقة للوكيل.

شكل الـ JSON المطلوب:
{
  "agent_key": "debt_collector",
  "display_name": "وكيل تحصيل الديون",
  "description": "يجلب بيانات الديون المتأخرة والعملاء المدينين ويعد تقارير المتابعة",
  "role": "data_fetcher",
  "maturity_level": 2,
  "status": "draft",
  "avatar_emoji": "💼",
  "agent_color": "#4f46e5",
  "category": "finance",
  "routing_keywords": ["ديون", "مستحقات", "مدينين", "عملاء", "تحصيل", "dues", "debt"],
  "routing_threshold": 0.75,
  "allowed_tools": ["financial_fetcher", "get_real_data"],
  "forbidden_tools": ["web_search", "pdf_generator"],
  "default_model": "gemini-flash",
  "max_steps": 5,
  "show_in_store": true,
  "sop": "أنت وكيل متخصص في استخراج بيانات الديون والتحصيل. اجلب البيانات الدقيقة بدون تعديل."
}`;

    let parsedConfig: any = null;
    try {
      const llmResponse = await generateSovereignText({
        tier: 'smart',
        system: systemPrompt,
        prompt: `طلب المستخدم لإنشاء الوكيل: "${prompt.trim()}"\nأنتج الـ JSON الآن:`,
        tools: {},
        maxSteps: 1,
      });

      const rawText = llmResponse.text || '';
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedConfig = JSON.parse(jsonMatch[0]);
      }
    } catch (llmErr) {
      console.warn('[Agent Builder] LLM generation warning, using form fallback:', llmErr);
    }

    // fallback ذكي إذا فشل الـ LLM نتيجة حصة الـ API
    if (!parsedConfig) {
      const cleanKey = (form?.agentKey || form?.displayName || prompt)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 25) || `agent_${Date.now()}`;

      parsedConfig = {
        agent_key: cleanKey,
        display_name: form?.displayName || prompt.slice(0, 30),
        description: prompt.trim(),
        role: form?.role || 'synthesizer',
        maturity_level: 2,
        status: 'draft',
        avatar_emoji: form?.avatarEmoji || '🤖',
        avatar_url: form?.avatarUrl || null,
        agent_color: form?.agentColor || '#6366f1',
        category: form?.category || 'general',
        routing_keywords: [form?.role || 'agent', 'zoon', cleanKey],
        routing_threshold: 0.75,
        allowed_tools: form?.requestedTools || ['get_real_data'],
        forbidden_tools: [],
        default_model: form?.defaultModel || 'gemini-2.5-flash',
        max_steps: 5,
        show_in_store: true,
        sop: form?.sop || prompt.trim(),
      };
    }

    // تصحيح تلقائي للنماذج المدعومة
    const VALID_MODELS = ['gemini-flash', 'gemini-2.5-flash', 'gemini-2.5-pro', 'llama-3.3-70b', 'groq-llama', 'gemini-1.5-flash'];
    if (form && form.defaultModel) {
      parsedConfig.default_model = form.defaultModel;
    } else if (!parsedConfig.default_model || !VALID_MODELS.includes(parsedConfig.default_model)) {
      parsedConfig.default_model = 'gemini-2.5-flash';
    }

    // ★ Override حتمي: قيم الفورم دائماً تكسب قيم اقتراح الـ AI
    if (form) {
      if (form.agentKey) parsedConfig.agent_key = form.agentKey.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
      if (form.displayName) parsedConfig.display_name = form.displayName;
      if (form.avatarEmoji) parsedConfig.avatar_emoji = form.avatarEmoji;
      if (form.avatarUrl) parsedConfig.avatar_url = form.avatarUrl;
      if (form.agentColor) parsedConfig.agent_color = form.agentColor;
      if (form.category) parsedConfig.category = form.category;
      if (form.defaultModel) parsedConfig.default_model = form.defaultModel;
      if (form.sop) parsedConfig.sop = form.sop;
    }

    // ★ تطبيق Enforcement Layer — يفرض حدود الـ form على ما ولده الـ AI
    let finalConfig = parsedConfig;
    if (form) {
      finalConfig = enforceAgentGeneration(form, parsedConfig);
      console.log('[Agent Builder] ✅ Enforcement applied:', finalConfig.enforcement_log);
    }

    if (mode === 'preview') {
      return NextResponse.json({
        success: true,
        preview: finalConfig,
        message: 'تم توليد المعاينة بنجاح، يمكنك التعديل أو الاعتماد.',
      });
    }

    // 🔒 فحص سياق ملكية المشروع وحظر النطاق المفتوح ['*'] (Project Ownership Scoping)
    if (projectId && finalConfig.agent_key) {
      // التحقق من تعارض الملكية إذا كان الوكيل موجوداً مسبقاً
      const { data: existing } = await (getSupabaseAdmin() as any)
        .from('zoon_agents')
        .select('id, agent_key, project_id, organization_id, is_system')
        .eq('agent_key', finalConfig.agent_key)
        .single();

      if (existing) {
        if (existing.is_system) {
          return NextResponse.json(
            {
              success: false,
              code: 'CANNOT_MUTATE_SYSTEM_CATALOG',
              error: 'حظر أمني: لا يمكن تعديل وكيل نظام أساسي مباشرة. يرجى إنشاء نسخة مشتقة (Fork) داخل مشروعك.',
            },
            { status: 403 }
          );
        }

        if (existing.project_id && existing.project_id !== projectId) {
          return NextResponse.json(
            {
              success: false,
              code: 'CROSS_PROJECT_MUTATION_DENIED',
              error: `حظر أمني: الوكيل (${finalConfig.agent_key}) يتبع المشروع (${existing.project_id}) ولا يمكن تعديله أو استبداله من المشروع (${projectId}).`,
            },
            { status: 403 }
          );
        }
      }

      finalConfig.project_id = projectId;
      if (organizationId) finalConfig.organization_id = organizationId;
      finalConfig.allowed_tenant_scopes = resolveAllowedTenantScopes(projectId, organizationId);
    }

    // نمط الحفظ الدائم
    const saveResult = await validateAndSaveAgent(finalConfig);
    if (!saveResult.success) {
      return NextResponse.json(
        { success: false, error: saveResult.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      agentKey: saveResult.agentKey,
      agent: {
        ...saveResult.data,
        enforcement_log: finalConfig.enforcement_log ?? null,
        requires_approval: finalConfig.requires_approval ?? false,
      },
      warnings: saveResult.warnings || [],
      message: `تم إنشاء الوكيل (${saveResult.data?.display_name}) وحفظه بنجاح بوضع Draft للاختبار.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ أثناء إنشاء الوكيل: ${err.message}` },
      { status: 500 }
    );
  }
}
