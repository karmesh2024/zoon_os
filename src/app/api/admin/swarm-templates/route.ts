/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Swarm Templates API (Project-Scoped & Governed)
 * ═══════════════════════════════════════════════════════════════
 * GET  /api/admin/swarm-templates        → جلب قوالب السرب مع ترشيح المشروع
 * POST /api/admin/swarm-templates       → إنشـاء أو حفظ قالب سرب من WorkflowBuilder/SwarmDesigner
 * DELETE /api/admin/swarm-templates?id= → حذف قالب سرب
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { routingDBLoader } from '@/core/routing/db-loader';
import {
  enforceProjectScoping,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';

export async function GET(req: NextRequest) {
  try {
    const db = supabaseServiceRole as any;
    const { data: templates, error } = await db
      .from('swarm_templates')
      .select('*')
      .order('usage_count', { ascending: false });

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    const allTemplates = templates || [];
    const { searchParams } = new URL(req.url);
    const rawProjectId = searchParams.get('projectId') || req.headers.get('x-project-id');
    const projectId = rawProjectId ? decodeURIComponent(rawProjectId) : null;
    const includeSystem = searchParams.get('includeSystem') !== 'false';

    let scopedTemplates = allTemplates;
    if (projectId && projectId.trim() !== '') {
      scopedTemplates = enforceProjectScoping(allTemplates, projectId.trim(), {
        allowSystemCatalog: includeSystem,
      });
    }

    return NextResponse.json({ success: true, count: scopedTemplates.length, templates: scopedTemplates });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, description, trigger_keywords, agents, execution_strategy, is_hybrid, min_word_count, nodes, edges } = body;

    if (!name || name.trim().length < 2) {
      return NextResponse.json({ success: false, error: 'اسم القالب مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;

    const headerProj = req.headers.get('x-project-id');
    const headerOrg = req.headers.get('x-organization-id');
    const projectId = body.project_id || (headerProj ? decodeURIComponent(headerProj) : null);
    const organizationId = body.organization_id || (headerOrg ? decodeURIComponent(headerOrg) : null);

    // تحويل العقد والروابط من ReactFlow إلى هيكل DAG المعياري إذا جاءت من Canvas
    let compiledAgents = agents || [];
    if (nodes && Array.isArray(nodes) && nodes.length > 0) {
      compiledAgents = nodes
        .filter((n: any) => n.type === 'agent' || n.type === 'approval')
        .map((n: any, idx: number) => {
          const agentKey = n.data?.agentId || n.data?.label || n.id;
          const isApproval = n.type === 'approval';

          // استخراج العُقد التي تعتمد عليها هذه العقدة عبر الأسهم (Edges)
          const incomingEdges = (edges || []).filter((e: any) => e.target === n.id);
          const dependsOn = incomingEdges.map((e: any) => {
            const sourceNode = nodes.find((sn: any) => sn.id === e.source);
            return sourceNode?.data?.agentId || sourceNode?.data?.label || e.source;
          });

          return {
            key: agentKey,
            level: n.data?.execution_mode === 'parallel' ? 0 : idx,
            required: true,
            role_in_swarm: n.data?.role_in_swarm || (isApproval ? 'human_approval' : (idx === 0 ? 'data_provider' : 'synthesizer')),
            assigned_tools: n.data?.assigned_tools || [],
            depends_on: n.data?.execution_mode === 'parallel' ? [] : (dependsOn.length > 0 ? dependsOn : undefined),
            is_approval: isApproval,
          };
        });
    }

    const payload: any = {
      name,
      description: description || `قالب سرب مُنشأ بـ WorkflowBuilder (${compiledAgents.length} وكيل)`,
      trigger_keywords: trigger_keywords || [name],
      agents: compiledAgents,
      execution_strategy: execution_strategy || 'auto',
      is_hybrid: is_hybrid || false,
      min_word_count: min_word_count || 3,
      created_by: 'workflow_builder',
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    if (projectId) {
      payload.project_id = projectId;
      if (organizationId) payload.organization_id = organizationId;
      payload.allowed_tenant_scopes = resolveAllowedTenantScopes(projectId, organizationId);
    }

    // فحص ما إذا كان هناك قالب بنفس الاسم
    const { data: existing } = await db
      .from('swarm_templates')
      .select('id, name, project_id, is_system')
      .eq('name', name)
      .single();

    if (existing) {
      if (existing.is_system) {
        return NextResponse.json(
          { success: false, error: 'حظر أمني: لا يمكن تعديل قالب سرب أساسي للنظام مباشرة.', code: 'CANNOT_MUTATE_SYSTEM_CATALOG' },
          { status: 403 }
        );
      }
      if (projectId && existing.project_id && existing.project_id !== projectId) {
        return NextResponse.json(
          {
            success: false,
            error: `حظر أمني: قالب السرب يتبع المشروع (${existing.project_id}) ولا يمكن تعديله من سياق (${projectId}).`,
            code: 'CROSS_PROJECT_MUTATION_DENIED',
          },
          { status: 403 }
        );
      }
    }

    let savedTemplate: any = null;
    if (existing) {
      const { data: updated, error: updateErr } = await db
        .from('swarm_templates')
        .update(payload)
        .eq('id', existing.id)
        .select()
        .single();
      if (updateErr) return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
      savedTemplate = updated;
    } else {
      const { data: inserted, error: insertErr } = await db
        .from('swarm_templates')
        .insert(payload)
        .select()
        .single();
      if (insertErr) return NextResponse.json({ success: false, error: insertErr.message }, { status: 500 });
      savedTemplate = inserted;
    }

    // إبطال كاش التوجيه حتى يتفعل القالب فوراً في Orchestrator
    routingDBLoader.invalidateCache();

    return NextResponse.json({
      success: true,
      template: savedTemplate,
      message: `تم حفظ ونشر قالب السرب (${name}) بنجاح في قاعدة البيانات 🚀`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ success: false, error: 'المعرف id مطلوب' }, { status: 400 });

    const db = supabaseServiceRole as any;
    const { error } = await db.from('swarm_templates').delete().eq('id', id);

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    routingDBLoader.invalidateCache();
    return NextResponse.json({ success: true, message: 'تم حذف القالب بنجاح' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
