/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Onboarding & Domain Setup API Route
 * 📁 src/app/api/admin/phase2/onboarding/route.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Initializes Tenant, Company, and Business Domain for a new organization.
 * Emits ONBOARDING_STARTED audit event for TTFTA tracking.
 */

import { NextResponse } from 'next/server';
import { TenantContext } from '@/core/phase2/tenant-contracts';
import { OnboardingAuditEvent } from '@/core/phase2/authority-contracts';

const AUDIT_LOGS: OnboardingAuditEvent[] = [];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { tenantName, companyName, domainName, actorId, actorRole } = body;

    if (!tenantName || !companyName || !domainName) {
      return NextResponse.json(
        { error: 'MISSING_FIELDS: tenantName, companyName, domainName are required.' },
        { status: 400 }
      );
    }

    const tenantId = `tenant-${Date.now()}`;
    const companyId = `comp-${Date.now()}`;
    const domainId = `domain-${Date.now()}`;

    const context: TenantContext = {
      tenant_id: tenantId,
      company_id: companyId,
      domain_id: domainId,
      actor_id: actorId ?? 'usr-admin-01',
      actor_role: actorRole ?? 'HR_MANAGER',
    };

    const onboardingEvent: OnboardingAuditEvent = {
      event_id: `evt-${Date.now()}`,
      event_type: 'ONBOARDING_STARTED',
      tenant_id: tenantId,
      domain_id: domainId,
      actor_id: context.actor_id,
      trace_id: `trc-${Date.now()}`,
      timestamp: new Date().toISOString(),
      metadata: { tenantName, companyName, domainName },
    };

    AUDIT_LOGS.push(onboardingEvent);

    return NextResponse.json({
      success: true,
      context,
      onboardingEvent,
      message: 'تم إنشاء نطاق الأعمال والمؤسسة بنجاح وإطلاق حدث ONBOARDING_STARTED.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'حدث خطأ غير متوقع في الإعداد.' },
      { status: 500 }
    );
  }
}

export function getAuditLogs() {
  return AUDIT_LOGS;
}
