/**
 * Zoon Enterprise AI OS v3.1.4 — Admin Agents API Route
 * File Path: src/app/api/admin/agents/route.ts
 *
 * REST API for Agent Management & Policy Enforcement:
 * GET  /api/admin/agents -> List all registered agents from DB
 * POST /api/admin/agents -> Validate policy boundary & Upsert agent into zoon_agents & agent_metadata_catalog
 *
 * 🔒 POLICIES & GUARANTEES:
 * 1. Checks ROLE_ABSOLUTE_FORBIDDEN before any DB mutation. Rejects prohibited tools with 400 Bad Request.
 * 2. Invalidates agentConfigCache and routingDBLoader so SupabaseAgentRegistry picks up the agent live without server restart.
 * 3. Enforces strict zero redeploy architecture.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';
import {
  ROLE_ABSOLUTE_FORBIDDEN,
  AgentRoleType,
  validateAndSaveAgent,
} from '@/core/ai-builder/schema-validator';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';
import {
  enforceProjectScoping,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';

export async function GET(req: NextRequest) {
  const actorResult = await resolveTrustedActorScope(req, { operationType: 'READ' });
  if (!actorResult.success) {
    return NextResponse.json({ success: false, error: actorResult.message, code: actorResult.code }, { status: actorResult.status });
  }
  try {
    const client = getSupabaseAdmin();
    const { data: agents, error } = await (client as any)
      .from('zoon_agents')
      .select('*')
      .order('agent_key', { ascending: true });

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const allAgents = agents || [];
    const scope = actorResult.scope;
    const { searchParams } = new URL(req.url);
    const includeSystem = searchParams.get('includeSystem') !== 'false';

    if (scope.role !== 'ADMIN' && scope.projectId && !scope.isProjectAuthorized) {
      return NextResponse.json(
        { success: false, error: 'عضوية المشروع غير مثبتة من الخادم.', code: 'PROJECT_MEMBERSHIP_REQUIRED' },
        { status: 403 }
      );
    }

    const scopedAgents = scope.role === 'ADMIN' && scope.projectId === 'SYSTEM_GLOBAL'
      ? allAgents
      : scope.projectId
        ? enforceProjectScoping(allAgents, scope.projectId, { allowSystemCatalog: includeSystem })
        : allAgents.filter((agent: any) => agent.is_system === true || agent.scope === 'GLOBAL_SYSTEM_CATALOG');
    const projectId = scope.projectId || null;
    const organizationId = scope.organizationId || null;

    return NextResponse.json({
      success: true,
      count: scopedAgents.length,
      total_unfiltered: allAgents.length,
      projectId: projectId || null,
      organizationId: organizationId || null,
      agents: scopedAgents,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const headerProj = req.headers.get('x-project-id');
    const headerOrg = req.headers.get('x-organization-id');
    const requestedProjectId = body.project_id || (headerProj ? decodeURIComponent(headerProj) : undefined);
    const requestedOrganizationId = body.organization_id || (headerOrg ? decodeURIComponent(headerOrg) : undefined);
    const actorResult = await resolveTrustedActorScope(req, {
      requestedProjectId,
      requestedOrganizationId,
      operationType: 'MUTATION',
    });
    if (!actorResult.success) {
      return NextResponse.json({ success: false, error: actorResult.message, code: actorResult.code }, { status: actorResult.status });
    }
    const { agent_key, role, allowed_tools } = body;
    const client = getSupabaseAdmin();
    const projectId = actorResult.scope.projectId;
    const organizationId = actorResult.scope.organizationId;

    if (projectId && agent_key) {
      const { data: existing } = await (client as any)
        .from('zoon_agents')
        .select('id, agent_key, project_id, organization_id, is_system, allowed_tenant_scopes')
        .eq('agent_key', agent_key)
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
              error: `حظر أمني: الوكيل (${agent_key}) يتبع المشروع (${existing.project_id}) ولا يمكن تعديله أو الكتابة عليه من سياق المشروع (${projectId}).`,
            },
            { status: 403 }
          );
        }
      }

      // إلغاء النطاق المفتوح استبدال ['*'] بالنطاق المحكم للمشروع
      body.allowed_tenant_scopes = resolveAllowedTenantScopes(projectId, organizationId);
      body.project_id = projectId;
      if (organizationId) body.organization_id = organizationId;
    }

    // 1. فحص حدود الأمان الجبرية (ROLE_ABSOLUTE_FORBIDDEN) قبل أي كتابة في DB
    if (role && Array.isArray(allowed_tools)) {
      const forbiddenList = ROLE_ABSOLUTE_FORBIDDEN[role as AgentRoleType] || [];
      const prohibitedRequested = allowed_tools.filter((t: string) => forbiddenList.includes(t));

      if (prohibitedRequested.length > 0) {
        return NextResponse.json(
          {
            success: false,
            code: 'POLICY_VIOLATION',
            error: `رفض أمني: الأدوات التالية [${prohibitedRequested.join(', ')}] محظورة صراحة على دور (${role}) في الدستور الأمني للمنصة.`,
            prohibitedTools: prohibitedRequested,
          },
          { status: 400 }
        );
      }
    }

    // 2. التحقق من الهيكل والتنظيف والحفظ في DB (zoon_agents + agent_metadata_catalog)
    const result = await validateAndSaveAgent(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 400 }
      );
    }

    // 3. إبطال الكاش الفوري لإتاحة الوكيل الجديد في SupabaseAgentRegistry فوراً (Zero Redeploy Target)
    if (agent_key) {
      agentConfigCache.invalidate(agent_key);
    } else {
      agentConfigCache.invalidate();
    }

    return NextResponse.json({
      success: true,
      agentKey: result.agentKey,
      data: result.data,
      warnings: result.warnings || [],
      message: `تم حفظ وتفعيل الوكيل (${result.agentKey}) بنجاح في قاعدة البيانات والـ Registry الحي!`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}
