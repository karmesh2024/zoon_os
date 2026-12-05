import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { verifyEntityMutationAccess } from '@/domains/developer-platform/project-ownership-governance';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = (await params).id;
    const body = await req.json();
    const { functions, ...skillData } = body;

    // 🔒 1. Resolve Trusted Actor Scope with Fail-Closed Authorization Gate
    const actorResult = await resolveTrustedActorScope(req, {
      requestedProjectId: skillData.project_id,
      requestedOrganizationId: skillData.organization_id,
      operationType: 'MUTATION',
    });

    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const client = getSupabaseAdmin();

    // 🔒 2. Locate Existing Skill & Verify Ownership
    const { data: existingSkill, error: skillFetchErr } = await client
      .from('ai_skills')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (skillFetchErr) throw skillFetchErr;
    if (!existingSkill) {
      return NextResponse.json(
        { error: 'المهارة غير موجودة.', code: 'SKILL_NOT_FOUND' },
        { status: 404 }
      );
    }

    const mutationCheck = verifyEntityMutationAccess(scope, existingSkill, scope.projectId);
    if (!mutationCheck.permitted) {
      return NextResponse.json(
        { error: mutationCheck.error, code: mutationCheck.errorCode },
        { status: 403 }
      );
    }

    // 🔒 3. In-Place Skill Update
    const { error: skillError } = await client
      .from('ai_skills')
      .update({
        ...skillData,
        project_id: existingSkill.project_id || scope.projectId,
        organization_id: existingSkill.organization_id || scope.organizationId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (skillError) throw skillError;

    // 🔒 4. Stable ID Preservation for Child Functions (ZERO DESTRUCTIVE DELETE-ALL)
    if (functions && Array.isArray(functions)) {
      const { data: existingFns } = await client
        .from('ai_skill_functions')
        .select('*')
        .eq('skill_id', id);

      const existingFnsList = existingFns || [];
      const existingById = new Map<string, any>(existingFnsList.map((f: any) => [f.id, f]));
      const existingByName = new Map<string, any>(existingFnsList.map((f: any) => [f.name, f]));

      const processedIds = new Set<string>();

      for (const fn of functions) {
        if (fn.id && existingById.has(fn.id)) {
          // A. Function exists with stable ID: Update in-place
          processedIds.add(fn.id);
          await client
            .from('ai_skill_functions')
            .update({
              ...fn,
              skill_id: id,
              project_id: existingSkill.project_id,
              organization_id: existingSkill.organization_id,
              updated_at: new Date().toISOString(),
            })
            .eq('id', fn.id);
        } else if (fn.id && !existingById.has(fn.id)) {
          // B. Client passed an ID not belonging to this skill: Verify it doesn't belong to another project
          const { data: foreignFn } = await client
            .from('ai_skill_functions')
            .select('id, project_id')
            .eq('id', fn.id)
            .maybeSingle();

          if (foreignFn && foreignFn.project_id && foreignFn.project_id !== existingSkill.project_id) {
            return NextResponse.json(
              {
                error: `حظر أمني: لا يمكن ربط أداة تابعة لمشروع آخر (${foreignFn.project_id}) بهذه المهارة.`,
                code: 'CROSS_PROJECT_MUTATION_DENIED',
              },
              { status: 403 }
            );
          }

          processedIds.add(fn.id);
          await client.from('ai_skill_functions').upsert({
            ...fn,
            id: fn.id,
            skill_id: id,
            project_id: existingSkill.project_id,
            organization_id: existingSkill.organization_id,
          });
        } else if (!fn.id && fn.name && existingByName.has(fn.name)) {
          // C. Match by name to preserve stable ID instead of creating duplicate
          const stableId = existingByName.get(fn.name).id;
          processedIds.add(stableId);
          await client
            .from('ai_skill_functions')
            .update({
              ...fn,
              id: stableId,
              skill_id: id,
              project_id: existingSkill.project_id,
              organization_id: existingSkill.organization_id,
              updated_at: new Date().toISOString(),
            })
            .eq('id', stableId);
        } else {
          // D. Brand new function
          const { data: newFn } = await client
            .from('ai_skill_functions')
            .insert({
              ...fn,
              skill_id: id,
              project_id: existingSkill.project_id,
              organization_id: existingSkill.organization_id,
            })
            .select('id')
            .single();

          if (newFn) processedIds.add(newFn.id);
        }
      }

      // Detach omitted functions safely rather than breaking pointers
      for (const oldFn of existingFnsList) {
        if (!processedIds.has(oldFn.id)) {
          await client
            .from('ai_skill_functions')
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq('id', oldFn.id);
        }
      }
    }

    const { data: finalSkill } = await client
      .from('ai_skills')
      .select('*, ai_skill_functions(*)')
      .eq('id', id)
      .single();

    return NextResponse.json(finalSkill);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = (await params).id;
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'MUTATION' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const client = getSupabaseAdmin();

    const { data: existingSkill } = await client
      .from('ai_skills')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!existingSkill) {
      return NextResponse.json(
        { error: 'المهارة غير موجودة.', code: 'SKILL_NOT_FOUND' },
        { status: 404 }
      );
    }

    const mutationCheck = verifyEntityMutationAccess(scope, existingSkill, scope.projectId);
    if (!mutationCheck.permitted) {
      return NextResponse.json(
        { error: mutationCheck.error, code: mutationCheck.errorCode },
        { status: 403 }
      );
    }

    // Detach or delete child functions
    await client.from('ai_skill_functions').delete().eq('skill_id', id);
    const { error } = await client.from('ai_skills').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
