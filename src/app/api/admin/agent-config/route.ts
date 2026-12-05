/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent System Config Persistence API
 * ═══════════════════════════════════════════════════════════════
 * 
 * المسار البرمجي لحفظ وجلب مصفوفة الأدوار والسياسات وسلوكيات الرد واللكنات
 * من وإلى قاعدة بيانات Supabase.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { authorizeDatabaseAdmin } from '@/lib/database/require-database-admin';
import { ROLE_TOOL_MATRIX } from '@/core/swarm/role-tool-matrix';

export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ error: 'غير مصرح بإدارة إعدادات الوكلاء.', code: auth.code }, { status: auth.status });
  try {
    // 1. Fetch Roles Config
    const { data: dbRolesData, error: rolesErr } = await (getSupabaseAdmin() as any)
      .from('zoon_roles_config')
      .select('*')
      .order('created_at', { ascending: true });

    // 2. Fetch Response Styles
    const { data: dbStylesData, error: stylesErr } = await (getSupabaseAdmin() as any)
      .from('zoon_response_styles')
      .select('*');

    // 3. Fetch Few-Shot Examples
    const { data: dbExamplesData, error: examplesErr } = await (getSupabaseAdmin() as any)
      .from('zoon_few_shot_examples')
      .select('*')
      .order('order_index', { ascending: true });

    const dbRoles = (dbRolesData as any[]) || [];
    const dbStyles = (dbStylesData as any[]) || [];
    const dbExamples = (dbExamplesData as any[]) || [];

    if (rolesErr || stylesErr || dbRoles.length === 0) {
      // Return default fallbacks from ROLE_TOOL_MATRIX if DB table is not yet seeded
      const fallbackRoles = Object.entries(ROLE_TOOL_MATRIX).map(([key, val]) => ({
        role: key,
        label: val.label,
        icon: val.icon,
        description: 'سياسة دور وظيفي حتمية للمؤسسة',
        domain: 'general',
        primaryObjective: 'تنفيذ المهام المسندة ضمن حدود الأمان الصارمة',
        allowedTasks: [],
        prohibitedTasks: [],
        toolAllowlist: val.toolAllowlist,
        allowedDataDomains: ['finance', 'inventory'],
        dataAccessPolicy: { connectionIds: [], tables: [] },
        minRoutingThreshold: val.minRoutingThreshold,
        lowConfidenceAction: 'escalate',
        requiresApproval: val.requiresApproval,
        approvalPolicy: { required: val.requiresApproval, mode: 'post_review', triggers: [], approverRole: 'manager' },
        riskLevel: 'medium',
        auditLevel: 'full',
      }));

      return NextResponse.json({
        success: true,
        source: 'default_code_matrix',
        roles: fallbackRoles,
        styles: [],
      });
    }

    // Process response styles with their language, dialect, and examples
    const stylesWithExamples = dbStyles.map(style => {
      const examples = dbExamples
        .filter(ex => ex.style_id === style.id || ex.style_key === style.style_key)
        .map(ex => ({
          id: ex.id,
          userPrompt: ex.user_prompt,
          executionSummary: ex.execution_summary || [],
          verificationChecklist: ex.verification_checklist || [],
          idealResponse: ex.ideal_response,
        }));
      return {
        id: style.id,
        styleKey: style.style_key,
        name: style.name,
        description: style.description,
        tone: style.tone,
        language: style.language || 'ar',
        dialect: style.dialect || 'العربية الفصحى الرسمية',
        systemInstructions: style.system_instructions,
        knowledgeDocs: style.knowledge_docs || [],
        examples,
      };
    });

    const mappedRoles = dbRoles.map(r => ({
      role: r.role_key,
      label: r.label,
      icon: r.icon,
      description: r.description || '',
      domain: r.domain || 'general',
      primaryObjective: r.primary_objective || '',
      allowedTasks: r.allowed_tasks || [],
      prohibitedTasks: r.prohibited_tasks || [],
      toolAllowlist: r.tool_allowlist || [],
      allowedDataDomains: r.allowed_data_domains || [],
      dataAccessPolicy: r.data_access_policy || { connectionIds: [], tables: [] },
      knowledgeDocName: r.knowledge_doc_name || '',
      knowledgeDocContent: r.knowledge_doc_content || '',
      knowledgeDocUrl: r.knowledge_doc_url || '',
      minRoutingThreshold: r.confidence_threshold || r.min_routing_threshold || 0.70,
      lowConfidenceAction: r.low_confidence_action || 'escalate',
      requiresApproval: r.requires_approval,
      approvalPolicy: r.approval_policy || { required: !!r.requires_approval },
      riskLevel: r.risk_level || 'medium',
      executionPolicy: r.execution_policy || [],
      defaultResponseStyle: r.default_response_style || 'analytical',
      responseRequirements: r.response_requirements || {},
      auditLevel: r.audit_level || 'full',
      status: r.status || 'active',
      policyVersion: r.policy_version || 1,
    }));

    return NextResponse.json({
      success: true,
      source: 'supabase_db',
      roles: mappedRoles,
      styles: stylesWithExamples,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ error: 'غير مصرح بإدارة إعدادات الوكلاء.', code: auth.code }, { status: auth.status });
  try {
    const body = await req.json();
    const { action, roles, style } = body;

    // Save Roles Policy Matrix
    if (action === 'save_roles' && Array.isArray(roles)) {
      for (const r of roles) {
        const payload: any = {
          role_key: r.role,
          label: r.label,
          description: r.description || '',
          icon: r.icon || '🤖',
          domain: r.domain || 'general',
          primary_objective: r.primaryObjective || '',
          allowed_tasks: r.allowedTasks || [],
          prohibited_tasks: r.prohibitedTasks || [],
          tool_allowlist: r.toolAllowlist || [],
          allowed_data_domains: r.allowedDataDomains || [],
          data_access_policy: r.dataAccessPolicy || { connectionIds: [], tables: [] },
          knowledge_doc_name: r.knowledgeDocName || '',
          knowledge_doc_content: r.knowledgeDocContent || '',
          knowledge_doc_url: r.knowledgeDocUrl || '',
          confidence_threshold: r.minRoutingThreshold || 0.70,
          low_confidence_action: r.lowConfidenceAction || 'escalate',
          approval_policy: r.approvalPolicy || { required: !!r.requiresApproval },
          risk_level: r.riskLevel || 'medium',
          execution_policy: r.executionPolicy || [],
          default_response_style: r.defaultResponseStyle || 'analytical',
          response_requirements: r.responseRequirements || {},
          audit_level: r.auditLevel || 'full',
          updated_at: new Date().toISOString(),
        };

        const { error } = await (getSupabaseAdmin() as any)
          .from('zoon_roles_config')
          .upsert(payload, { onConflict: 'role_key' });

        if (error) {
          console.error(`[AgentConfig API] Error upserting role policy ${r.role}:`, error.message);
          return NextResponse.json(
            { success: false, error: `فشل حفظ سياسة الدور (${r.role}): ${error.message}` },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        message: 'تمت أتمتة وحفظ سياسات الأدوار المؤسسية بنجاح في Supabase DB',
      });
    }

    // Save Style & Examples & Dialect
    if (action === 'save_style' && style) {
      const stylePayload: any = {
        style_key: style.id,
        name: style.name,
        description: style.description,
        tone: style.tone,
        language: style.language || 'ar',
        dialect: style.dialect || 'العربية الفصحى الرسمية',
        system_instructions: style.systemInstructions,
        knowledge_docs: style.knowledgeDocs || [],
        updated_at: new Date().toISOString(),
      };

      const { data: upsertedStyle, error: sErr } = await (getSupabaseAdmin() as any)
        .from('zoon_response_styles')
        .upsert(stylePayload, { onConflict: 'style_key' })
        .select()
        .single();

      if (sErr) {
        console.warn('[AgentConfig API] Warn upserting style:', sErr.message);
      }

      // Save Examples if present
      if (style.examples && Array.isArray(style.examples)) {
        for (let i = 0; i < style.examples.length; i++) {
          const ex = style.examples[i];
          const exPayload: any = {
            style_key: style.id,
            style_id: (upsertedStyle as any)?.id || null,
            user_prompt: ex.userPrompt,
            execution_summary: ex.executionSummary || [],
            verification_checklist: ex.verificationChecklist || [],
            ideal_response: ex.idealResponse,
            order_index: i,
          };

          await (getSupabaseAdmin() as any).from('zoon_few_shot_examples').upsert(exPayload);
        }
      }

      return NextResponse.json({
        success: true,
        message: 'تم حفظ وتحديث أسلوب الرد واللكنة ونماذج الاستجابة بنجاح في Supabase DB',
      });
    }

    return NextResponse.json(
      { success: false, error: 'إجراء غير صالح' },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
