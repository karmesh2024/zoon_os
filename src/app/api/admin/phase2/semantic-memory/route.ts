/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Semantic Memory Management API Route
 * 📁 src/app/api/admin/phase2/semantic-memory/route.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Propose concept or approve concept status (PROPOSED → ACTIVE).
 * Enforces Authority Check (HR Manager/Director only).
 */

import { NextResponse } from 'next/server';
import { TenantContext } from '@/core/phase2/tenant-contracts';
import { checkAuthority } from '@/core/phase2/authority-contracts';
import {
  getActiveConcepts,
  proposeConcept,
  transitionConceptStatus,
} from '@/core/phase2/semantic-memory-repository';
import { SemanticMemoryStatus } from '@/core/phase2/semantic-memory-contracts';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tenantId = searchParams.get('tenant_id');
    const companyId = searchParams.get('company_id');
    const domainId = searchParams.get('domain_id') ?? 'hr';

    if (!tenantId || !companyId) {
      return NextResponse.json(
        { error: 'TENANT_SECURITY_VIOLATION: tenant_id and company_id are required.' },
        { status: 400 }
      );
    }

    const context: TenantContext = {
      tenant_id: tenantId,
      company_id: companyId,
      domain_id: domainId,
      actor_id: 'usr-reader-01',
      actor_role: 'HR_MANAGER',
    };

    const concepts = await getActiveConcepts(context, { domainId });

    return NextResponse.json({
      success: true,
      concepts,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'حدث خطأ في جلب المفاهيم.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { context, concept, definition, source } = body as {
      context: TenantContext;
      concept: string;
      definition: string;
      source: string;
    };

    if (!context || !context.tenant_id) {
      return NextResponse.json(
        { error: 'TENANT_SECURITY_VIOLATION: context and tenant_id are required.' },
        { status: 400 }
      );
    }

    // فحص الصلاحيات اقتراح (SUGGEST)
    const auth = checkAuthority(context.actor_role, 'SUGGEST', context);
    if (!auth.isAllowed) {
      return NextResponse.json({ error: auth.reason }, { status: 403 });
    }

    const entry = await proposeConcept(context, {
      concept,
      definition,
      source,
    });

    return NextResponse.json({
      success: true,
      entry,
      message: `تم اقتراح المفهوم [${concept}] بنجاح بحالة PROPOSED.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'حدث خطأ في اقتراح المفهوم.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { context, conceptId, targetStatus } = body as {
      context: TenantContext;
      conceptId: string;
      targetStatus: SemanticMemoryStatus;
    };

    if (!context || !context.tenant_id) {
      return NextResponse.json(
        { error: 'TENANT_SECURITY_VIOLATION: context and tenant_id are required.' },
        { status: 400 }
      );
    }

    // فحص الصلاحيات اعتماد (CONFIRM / APPROVE)
    const action = targetStatus === 'ACTIVE' ? 'CONFIRM' : 'EDIT';
    const auth = checkAuthority(context.actor_role, action, context);

    if (!auth.isAllowed) {
      return NextResponse.json(
        { error: `AUTHORITY_DENIED: ${auth.reason}` },
        { status: 403 }
      );
    }

    const updatedEntry = await transitionConceptStatus(context, {
      id: conceptId,
      targetStatus,
    });

    return NextResponse.json({
      success: true,
      entry: updatedEntry,
      message: `تم تغيير حالة المفهوم إلى [${targetStatus}] بنجاح بعد استيفاء الشروط والاعتماد.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'حدث خطأ في تحديث الحالة.' },
      { status: 500 }
    );
  }
}
