import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  enforceProjectScoping,
  verifyEntityMutationAccess,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export async function GET(req: NextRequest) {
  try {
    // 🔒 1. Resolve Trusted Actor Scope (Authenticated Identity & Role)
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'READ' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const { searchParams } = new URL(req.url);
    const rawProjectId = searchParams.get('projectId') || req.headers.get('x-project-id');
    const requestedProjectId = rawProjectId ? decodeURIComponent(rawProjectId).trim() : scope.projectId;
    const includeSystem = searchParams.get('includeSystem') !== 'false';

    // 🔒 2. Safe Database Query (Fail-Closed against Cross-Project Leaks)
    // Never allow records belonging to another private project to be retrieved from PostgreSQL
    let query = getSupabaseAdmin().from('ai_skill_functions').select('*');

    if (requestedProjectId && requestedProjectId !== '' && requestedProjectId !== '*') {
      // Direct project ownership OR baseline system templates OR unassigned templates
      if (includeSystem) {
        query = query.or(`project_id.eq.${requestedProjectId},is_system.eq.true,project_id.is.null`);
      } else {
        query = query.eq('project_id', requestedProjectId);
      }
    } else {
      // When no specific project context is active: only return system catalog templates
      if (includeSystem) {
        query = query.or('is_system.eq.true,project_id.is.null');
      } else {
        return NextResponse.json([]);
      }
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    const dbTools = data || [];

    // 🔒 3. In-Memory Governance Scoping (Defense-in-Depth)
    const scopedTools = requestedProjectId
      ? enforceProjectScoping(dbTools, requestedProjectId, { allowSystemCatalog: includeSystem })
      : dbTools.filter(t => t.is_system === true);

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
