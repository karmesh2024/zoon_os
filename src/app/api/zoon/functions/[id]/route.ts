import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { verifyEntityMutationAccess } from '@/domains/developer-platform/project-ownership-governance';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = (await params).id;
    if (!id || id.trim() === '') {
      return NextResponse.json(
        { error: 'معرف الأداة (id) مطلوب للحذف.', code: 'INVALID_ID' },
        { status: 400 }
      );
    }

    // 🔒 1. Resolve Trusted Actor Scope with Fail-Closed Project Authorization Gate
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'MUTATION' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const client = getSupabaseAdmin();

    // 🔒 2. Locate Existing Entity from Canonical DB
    const { data: existing, error: fetchError } = await client
      .from('ai_skill_functions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existing) {
      return NextResponse.json(
        { error: 'الأداة غير موجودة أو تم حذفها مسبقاً.', code: 'TOOL_NOT_FOUND' },
        { status: 404 }
      );
    }

    // 🔒 3. Verify Ownership & Mutation Rights (System Immutability & Cross-Project Protection)
    const mutationCheck = verifyEntityMutationAccess(scope, existing, scope.projectId);
    if (!mutationCheck.permitted) {
      return NextResponse.json(
        { error: mutationCheck.error, code: mutationCheck.errorCode },
        { status: 403 }
      );
    }

    // 🔒 4. Delete within Exclusive Project Scope Boundary
    let deleteQuery = client.from('ai_skill_functions').delete().eq('id', id);
    if (scope.role !== 'ADMIN' && scope.projectId) {
      deleteQuery = deleteQuery.eq('project_id', scope.projectId);
    }

    const { error: deleteError } = await deleteQuery;
    if (deleteError) throw deleteError;

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
