/**
 * Zoon Agents API — scoped read access and fail-closed write boundary.
 *
 * Writes remain disabled until A3 canonical organization/project membership
 * is implemented and verified against the independent Zoon database.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export const dynamic = 'force-dynamic';

const SCOPE_UNAVAILABLE = {
  error: 'تعذر إثبات نطاق المؤسسة والمشروع وفق نموذج العضويات المعتمد. تم إيقاف الكتابة مؤقتاً لحماية عزل المشاريع.',
  code: 'CANONICAL_SCOPE_NOT_READY',
};

export async function GET(req: NextRequest) {
  try {
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'READ' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    if (
      scope.projectId &&
      scope.projectId !== 'SYSTEM_GLOBAL' &&
      !/^[A-Za-z0-9_-]+$/.test(scope.projectId)
    ) {
      return NextResponse.json(
        { error: 'معرف المشروع غير صالح.', code: 'INVALID_PROJECT_SCOPE' },
        { status: 400 }
      );
    }

    const client = getSupabaseAdmin();
    let query = client
      .from('zoon_agents')
      .select('*')
      .order('created_at', { ascending: true });

    // A project-owned agent is visible only when the server has verified
    // project membership. A declared project header alone is not sufficient.
    if (
      scope.projectId &&
      scope.projectId !== 'SYSTEM_GLOBAL' &&
      scope.isProjectAuthorized &&
      scope.provenance === 'DATABASE_VERIFIED_MEMBERSHIP'
    ) {
      query = query.or(`project_id.eq.${scope.projectId},is_system.eq.true`);
    } else {
      // No verified project membership: expose only the public system catalog.
      query = query.eq('is_system', true);
    }

    const { data, error } = await query;
    if (error) {
      console.error('[GET /api/zoon/agents] database query failed', error);
      return NextResponse.json(
        { error: 'تعذر تحميل كتالوج الوكلاء.', code: 'AGENT_READ_FAILED' },
        { status: 500 }
      );
    }

    return NextResponse.json(data || []);
  } catch (error) {
    console.error('[GET /api/zoon/agents] unexpected failure', error);
    return NextResponse.json(
      { error: 'حدث خطأ داخلي أثناء تحميل الوكلاء.', code: 'AGENT_READ_INTERNAL_ERROR' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const actorResult = await resolveTrustedActorScope(req, { operationType: 'MUTATION' });
  if (!actorResult.success) {
    return NextResponse.json(
      { error: actorResult.message, code: actorResult.code },
      { status: actorResult.status }
    );
  }

  // A3 has not yet established a database-backed canonical organization
  // membership. Do not accept organization_id/project_id from request bodies,
  // and do not upsert agent records until that contract exists.
  return NextResponse.json(SCOPE_UNAVAILABLE, { status: 503 });
}
