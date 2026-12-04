/**
 * Zoon Agent item API — fail-closed deletion boundary.
 * Deletion is disabled until canonical A3 organization/project membership
 * and database-backed agent ownership are available.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actorResult = await resolveTrustedActorScope(req, { operationType: 'MUTATION' });
  if (!actorResult.success) {
    return NextResponse.json(
      { error: actorResult.message, code: actorResult.code },
      { status: actorResult.status }
    );
  }

  // Do not delete by id alone: no canonical owner/org relation has been
  // established for zoon_agents yet. A verified project membership alone
  // cannot prove that the requested agent belongs to that project.
  return NextResponse.json(
    {
      error: 'حذف الوكلاء متوقف مؤقتاً حتى اكتمال إثبات ملكية الوكيل وعضوية المؤسسة والمشروع.',
      code: 'CANONICAL_AGENT_OWNERSHIP_NOT_READY',
    },
    { status: 503 }
  );
}
