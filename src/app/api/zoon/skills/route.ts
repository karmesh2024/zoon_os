/**
 * Zoon Enterprise AI OS — Skill (ai_skills) API Route
 *
 * 🔒 Phase UX-02B: Canonical Component Lifecycle & Persistence Validation
 *
 * Security Mandates:
 * 1. GET: Mandatory authentication. Developer without verified project membership sees
 *    only system catalog templates (is_system = true). Verified membership required
 *    to read project-scoped skills. No full-table scan; DB-scoped query only.
 * 2. POST: Fail-Closed. Developer must have verified server-side project membership.
 *    project_id and organization_id are taken from server scope, NOT client body.
 *    Child function creation uses Bulk insert with Compensating Delete on failure.
 * 3. tenant_id: Present in DB schema; its RLS semantics are deferred to a dedicated
 *    schema audit. This API scopes by project_id + organization_id from server context only.
 *    tenant_id is NEVER accepted from client input as an authorization signal.
 * 4. Admin scope: Treated as authorized for the declared project context.
 *    Full cross-project Admin queries are deferred to a dedicated Admin API.
 *
 * File Path: src/app/api/zoon/skills/route.ts
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';
import { resolveAllowedTenantScopes } from '@/domains/developer-platform/project-ownership-governance';

export const dynamic = 'force-dynamic';

// ── Explicit column selection: never select(*) ───────────────────────────────
// tenant_id excluded from API responses pending schema audit.
const SKILL_SELECT_COLS =
  'id, name, label, description, type, category, source, pipeline_id, ' +
  'is_active, is_system, scope, project_id, organization_id, ' +
  'allowed_tenant_scopes, input_schema, webhook_url, code_content, icon, ' +
  'created_at, updated_at, ai_skill_functions(*)';

// ── GET /api/zoon/skills ──────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    // 🔒 Step 1: Mandatory Authentication
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'READ' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const client = getSupabaseAdmin();

    // 🔒 Step 2: DB-Scoped Query — Determined by verified membership, never client input
    let data: any[] = [];
    let queryError: any = null;

    if (scope.role === 'ADMIN') {
      // Admin: reads system catalog + skills for the declared project scope.
      // NOTE: Cross-project admin queries are intentionally limited here.
      // A dedicated Admin API route with explicit cross-project grant is needed for full access.
      if (scope.projectId && scope.projectId !== 'SYSTEM_GLOBAL') {
        const { data: rows, error } = await client
          .from('ai_skills')
          .select(SKILL_SELECT_COLS)
          .or(`project_id.eq.${scope.projectId},is_system.eq.true`)
          .order('created_at', { ascending: true });
        data = rows || [];
        queryError = error;
      } else {
        // Admin without specific project: system catalog only
        const { data: rows, error } = await client
          .from('ai_skills')
          .select(SKILL_SELECT_COLS)
          .eq('is_system', true)
          .order('created_at', { ascending: true });
        data = rows || [];
        queryError = error;
      }
    } else if (
      scope.isProjectAuthorized &&
      scope.provenance === 'DATABASE_VERIFIED_MEMBERSHIP' &&
      scope.projectId
    ) {
      // Developer with DB-verified project membership:
      // Returns system templates + skills of their verified project only.
      // Cross-project reads are structurally impossible: query is bounded by scope.projectId.
      const { data: rows, error } = await client
        .from('ai_skills')
        .select(SKILL_SELECT_COLS)
        .or(`project_id.eq.${scope.projectId},is_system.eq.true`)
        .order('created_at', { ascending: true });
      data = rows || [];
      queryError = error;
    } else {
      // Developer without verified membership OR no projectId declared:
      // System catalog templates only — project-scoped skills are not visible.
      const { data: rows, error } = await client
        .from('ai_skills')
        .select(SKILL_SELECT_COLS)
        .eq('is_system', true)
        .order('created_at', { ascending: true });
      data = rows || [];
      queryError = error;
    }

    if (queryError) throw queryError;

    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// ── POST /api/zoon/skills ─────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    // 🔒 Step 1: Mandatory Authentication + Fail-Closed Project Membership
    const actorResult = await resolveTrustedActorScope(req, { operationType: 'MUTATION' });
    if (!actorResult.success) {
      return NextResponse.json(
        { error: actorResult.message, code: actorResult.code },
        { status: actorResult.status }
      );
    }

    const scope = actorResult.scope;
    const client = getSupabaseAdmin();

    // 🔒 Step 2: Parse body — project/org from server scope only, never from client
    const body = await req.json();
    const { functions, ...clientSkillData } = body;

    // Strip any project/org fields supplied by client — server scope is authoritative
    const {
      project_id: _ignoredClientProjectId,
      organization_id: _ignoredClientOrgId,
      tenant_id: _ignoredTenantId,   // tenant_id: never accepted from client
      id: clientId,                  // Keep id if client passes it (for upsert-style updates)
      ...restSkillData
    } = clientSkillData;

    // Server-authoritative context
    const serverProjectId = scope.projectId;
    const serverOrgId = scope.organizationId;

    // 🔒 Step 3: Duplicate / Conflict Guard
    // If client passes an ID, verify ownership before allowing an overwrite
    if (clientId) {
      const { data: existing } = await client
        .from('ai_skills')
        .select('id, name, project_id, organization_id, is_system')
        .eq('id', clientId)
        .maybeSingle();

      if (existing) {
        // System catalog is immutable
        if (existing.is_system) {
          return NextResponse.json(
            {
              error: 'حظر أمني: لا يمكن تعديل مهارة نظام أساسية مباشرة عبر POST. استخدم PUT مع معرف المهارة.',
              code: 'CANNOT_MUTATE_SYSTEM_CATALOG',
            },
            { status: 403 }
          );
        }
        // Cross-project overwrite attempt
        if (existing.project_id && existing.project_id !== serverProjectId) {
          return NextResponse.json(
            {
              error: `حظر أمني: المهارة (${clientId}) تتبع مشروعاً آخر (${existing.project_id}) ولا يمكن الكتابة عليها من سياق (${serverProjectId}).`,
              code: 'CROSS_PROJECT_OVERWRITE_DENIED',
            },
            { status: 403 }
          );
        }
      }
    }

    // 🔒 Step 4: Check for name uniqueness collision (prevent silent overwrite)
    if (restSkillData.name) {
      const { data: nameConflict } = await client
        .from('ai_skills')
        .select('id, project_id, is_system')
        .eq('name', restSkillData.name)
        .maybeSingle();

      if (nameConflict) {
        // Caller is attempting to create a Skill with a name that already exists
        if (nameConflict.is_system) {
          return NextResponse.json(
            {
              error: `حظر أمني: الاسم (${restSkillData.name}) محجوز لقالب نظام أساسي ولا يمكن استخدامه لمهارة مشروع.`,
              code: 'CANNOT_MUTATE_SYSTEM_CATALOG',
            },
            { status: 403 }
          );
        }
        if (nameConflict.project_id && nameConflict.project_id !== serverProjectId) {
          return NextResponse.json(
            {
              error: `حظر أمني: الاسم (${restSkillData.name}) مستخدم بالفعل في مشروع آخر (${nameConflict.project_id}).`,
              code: 'CROSS_PROJECT_OVERWRITE_DENIED',
            },
            { status: 403 }
          );
        }
        if (nameConflict.project_id === serverProjectId) {
          return NextResponse.json(
            {
              error: `تعارض: مهارة بالاسم (${restSkillData.name}) موجودة بالفعل في مشروعك (${serverProjectId}). استخدم PUT /api/zoon/skills/${nameConflict.id} للتعديل.`,
              code: 'SKILL_NAME_CONFLICT',
              existingId: nameConflict.id,
            },
            { status: 409 }
          );
        }
      }
    }

    // 🔒 Step 5: Build skill payload with server-authoritative scope
    const skillInsertPayload = {
      ...restSkillData,
      ...(clientId ? { id: clientId } : {}),  // Only include id if explicitly passed
      project_id: serverProjectId,
      organization_id: serverOrgId,
      allowed_tenant_scopes: resolveAllowedTenantScopes(serverProjectId, serverOrgId),
      // tenant_id intentionally omitted — deferred to schema audit
    };

    // 🔒 Step 6: Insert Skill (Phase 1 of 2)
    const { data: skill, error: skillError } = await client
      .from('ai_skills')
      .insert(skillInsertPayload)
      .select('id, name, project_id, organization_id')
      .single();

    if (skillError || !skill) {
      return NextResponse.json(
        {
          error: skillError?.message || 'SKILL_CREATION_FAILED: فشل إنشاء المهارة.',
          code: 'SKILL_CREATION_FAILED',
        },
        { status: 500 }
      );
    }

    // 🔒 Step 7: Insert Child Functions — Bulk single operation (Phase 2 of 2)
    if (functions && Array.isArray(functions) && functions.length > 0) {
      // Server forces project/org context on all child functions — no client override
      const fnsToInsert = functions.map((f: any) => {
        const {
          project_id: _cp,
          organization_id: _co,
          skill_id: _cs,
          tenant_id: _ct,
          ...restFn
        } = f;
        return {
          ...restFn,
          skill_id: skill.id,          // Server-assigned parent reference
          project_id: serverProjectId, // Server-authoritative
          organization_id: serverOrgId, // Server-authoritative
        };
      });

      // Single bulk insert — avoids partial insertion from per-row loops
      const { error: fnError } = await client
        .from('ai_skill_functions')
        .insert(fnsToInsert);

      if (fnError) {
        // ── Compensating Delete: Attempt to remove the orphaned Skill ──────────
        // NOTE: This is NOT a database transaction; it is a best-effort compensation.
        // The cleanup is scoped to both id AND project_id to prevent accidental cross-project deletion.
        const { error: cleanupError } = await client
          .from('ai_skills')
          .delete()
          .eq('id', skill.id)
          .eq('project_id', serverProjectId);

        if (cleanupError) {
          // Compensation itself failed — this is an operational incident, not a user error
          console.error('[POST /api/zoon/skills] SKILL_COMPENSATION_FAILED — Orphaned skill requires manual cleanup', {
            skillId: skill.id,
            skillName: skill.name,
            projectId: serverProjectId,
            functionCreationError: fnError.message,
            cleanupError: cleanupError.message,
            timestamp: new Date().toISOString(),
          });

          return NextResponse.json(
            {
              error: 'فشل إنشاء الأدوات التابعة وفشلت أيضاً عملية التنظيف التعويضي. يتطلب هذا تدخلاً يدوياً.',
              code: 'PARTIAL_CREATION_CLEANUP_FAILED',
              skillId: skill.id,
            },
            { status: 500 }
          );
        }

        // Compensation succeeded — report clean failure to caller
        return NextResponse.json(
          {
            error: 'فشل إنشاء الأدوات التابعة للمهارة. تم التراجع عن إنشاء المهارة. لا توجد بيانات جزئية.',
            code: 'PARTIAL_CREATION_FAILED',
            detail: fnError.message,
          },
          { status: 422 }
        );
      }
    }

    // 🔒 Step 8: Return final skill with child functions
    const { data: finalSkill, error: fetchError } = await client
      .from('ai_skills')
      .select(SKILL_SELECT_COLS)
      .eq('id', skill.id)
      .single();

    if (fetchError || !finalSkill) {
      return NextResponse.json(
        { error: 'SKILL_FETCH_AFTER_CREATE_FAILED', code: 'SKILL_FETCH_FAILED' },
        { status: 500 }
      );
    }

    return NextResponse.json(finalSkill);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
