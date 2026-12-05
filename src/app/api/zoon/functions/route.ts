import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import type { ProjectScopedEntity } from '@/domains/developer-platform/project-ownership-governance';
import {
  enforceProjectScoping,
  verifyEntityMutationAccess,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export async function GET(req: NextRequest) {
  try {
    // Resolve the authenticated actor and the project context from the trusted resolver.
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'READ' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const { searchParams } = new URL(req.url);
    const queryProjectId = searchParams.get('projectId');

    // A query parameter must never override a project selected by the trusted context.
    // If both are supplied, they must identify exactly the same project.
    if (
      queryProjectId !== null &&
      queryProjectId.trim() !== scope.projectId
    ) {
      return NextResponse.json(
        {
          error: 'حظر أمني: معرف المشروع في الرابط لا يطابق نطاق المشروع المعتمد للطلب.',
          code: 'PROJECT_SCOPE_MISMATCH',
        },
        { status: 403 }
      );
    }

    const includeSystem = searchParams.get('includeSystem') !== 'false';
    const client = getSupabaseAdmin();
    let projectTools: ProjectScopedEntity[] = [];
    let systemTools: ProjectScopedEntity[] = [];

    // Admins may read only the project context they explicitly selected.
    // Developers may read project-owned tools only with verified DB membership.
    const canReadProject =
      scope.role === 'ADMIN' ||
      (
        scope.isProjectAuthorized &&
        scope.provenance === 'DATABASE_VERIFIED_MEMBERSHIP'
      );

    if (canReadProject && scope.projectId && scope.projectId !== 'SYSTEM_GLOBAL') {
      const { data, error } = await client
        .from('ai_skill_functions')
        .select('*')
        .eq('project_id', scope.projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      projectTools = enforceProjectScoping(data || [], scope.projectId, {
        allowSystemCatalog: false,
      });
    }

    // Only explicitly marked system tools are globally visible.
    // Unassigned legacy rows are not system templates and remain hidden.
    if (includeSystem) {
      const { data, error } = await client
        .from('ai_skill_functions')
        .select('*')
        .eq('is_system', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      systemTools = data || [];
    }

    // Merge the two independently scoped result sets without duplicates.
    const toolsById = new Map<string, ProjectScopedEntity>();
    for (const tool of [...projectTools, ...systemTools]) {
      toolsById.set(tool.id, tool);
    }

    const scopedTools = Array.from(toolsById.values()).sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bTime - aTime;
    });

    return NextResponse.json(scopedTools);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const fn = await req.json();
    if (!fn || !fn.name || typeof fn.name !== 'string' || fn.name.trim() === '') {
      return NextResponse.json(
        { error: 'اسم الأداة (name) مطلوب كحقل كودي فريد.', code: 'INVALID_TOOL_PAYLOAD' },
        { status: 400 }
      );
    }

    // 🔒 1. Resolve Trusted Actor Scope with Fail-Closed Project Authorization Gate
    const actorResult = await resolveTrustedActorScope(req, {
      requestedProjectId: fn.project_id,
      requestedOrganizationId: fn.organization_id,
      operationType: 'MUTATION',
    });

    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const targetProjectId = scope.projectId;
    const targetOrgId = scope.organizationId;
    const client = getSupabaseAdmin();

    // 🔒 2. Check Existing Entity & Validate Ownership (verifyEntityMutationAccess)
    let existing: any = null;
    if (fn.id) {
      const { data } = await client
        .from('ai_skill_functions')
        .select('*')
        .eq('id', fn.id)
        .maybeSingle();
      existing = data;
    } else if (fn.name) {
      const { data } = await client
        .from('ai_skill_functions')
        .select('*')
        .eq('name', fn.name.trim())
        .maybeSingle();
      existing = data;
    }

    if (existing) {
      // Enforce strict entity mutation boundary (system immutability, cross-project protection)
      const mutationCheck = verifyEntityMutationAccess(scope, existing, targetProjectId);
      if (!mutationCheck.permitted) {
        return NextResponse.json(
          { error: mutationCheck.error, code: mutationCheck.errorCode },
          { status: 403 }
        );
      }

      // Preserve canonical stable ID on update
      fn.id = existing.id;
    }

    // 🔒 3. Enforce Verified Scoping & Eliminate Open Wildcards
    fn.project_id = targetProjectId;
    fn.organization_id = targetOrgId;
    fn.allowed_tenant_scopes = resolveAllowedTenantScopes(targetProjectId, targetOrgId);

    // 🔒 4. Canonical Database Persistence
    const { data, error } = await client
      .from('ai_skill_functions')
      .upsert(fn)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
