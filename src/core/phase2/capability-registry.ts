/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Capability Registry & Gap Detector
 * 📁 src/core/phase2/capability-registry.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Platform-Owned Registry:
 * سجل القدرات المتاحة مملوك حصرياً للـ Platform Engineer.
 * لا ينشئ Business User أو Domain Architect قدرات جديدة من Business UI.
 *
 * TERMINAL GAP INVARIANT:
 * غياب القدرة يرجع CapabilityGapResult صريحاً وينهي المحاولة فوراً.
 * يمنع الانتقال التلقائي لأي قدرة بديلة غير معتمدة بصراحة.
 */

import { TenantContext } from './tenant-contracts';
import {
  CapabilityContract,
  CapabilityGapResult,
  CapabilityId,
} from './capability-contracts';

/** السجل المعتمد للقدرات في المنظومة — يُدار تقنياً */
const REGISTERED_CAPABILITIES: CapabilityContract[] = [
  {
    id: 'attendance.read',
    domain: 'hr',
    version: '2.0.0',
    requiredBy: ['process.hr.daily_late_report', 'intent.late_employees_by_period'],
    providedBy: 'src/core/ir/ir-executor.ts', // داخلي فقط — لا يُكشف للواجهة
    input_schema: {
      type: 'object',
      properties: {
        startDate: { type: 'string' },
        endDate: { type: 'string' },
        employeeName: { type: 'string' },
        departmentName: { type: 'string' },
        shiftId: { type: 'string' },
        minLateMinutes: { type: 'number' },
      },
    },
    output_schema: {
      type: 'object',
      properties: {
        rows: { type: 'array' },
        row_count: { type: 'number' },
      },
    },
    invocation_mode: 'SYNC',
    supports_dry_run: true,
    permissions: ['hr.attendance.read'],
    allowed_tenant_scopes: ['*'], // متاح لكافة الـ Tenants المعتمدة
    data_classification: 'INTERNAL',
    timeout_ms: 10000,
    human_approval_required: false,
    failure_modes: ['DATABASE_NOT_CONFIGURED', 'TIMEOUT', 'INVALID_FILTER'],
    compatibility: {
      ir_versions: ['1.0.0'],
      semantic_versions: ['1.0.0'],
    },
    status: 'AVAILABLE',
  },
];

/**
 * البحث عن قدرة في السجل بحسب المعرف ونطاق المؤسسة.
 * إذا لم تُوجد القدرة أو كانت غير متاحة للنطاق، تُرجع CapabilityGapResult حتمياً (TERMINAL STOP).
 */
export function lookupCapability(
  id: CapabilityId,
  ctx: TenantContext
): CapabilityContract | CapabilityGapResult {
  const capability = REGISTERED_CAPABILITIES.find((c) => c.id === id);

  if (!capability) {
    return {
      status: 'CAPABILITY_GAP',
      capability_required: id,
      reason: `القدرة المطلوبة [${id}] غير مسجلة في منصة Zoon OS Core Registry.`,
      suggested_action: 'REQUEST_NEW_CAPABILITY',
    };
  }

  if (capability.status !== 'AVAILABLE') {
    return {
      status: 'CAPABILITY_GAP',
      capability_required: id,
      reason: `القدرة المطلوبة [${id}] غير متاحة حالياً (الحالة: ${capability.status}).`,
      suggested_action: 'REQUEST_NEW_CAPABILITY',
    };
  }

  const isScopeAllowed =
    capability.allowed_tenant_scopes.includes('*') ||
    capability.allowed_tenant_scopes.includes(ctx.tenant_id);

  if (!isScopeAllowed) {
    return {
      status: 'CAPABILITY_GAP',
      capability_required: id,
      reason: `القدرة المطلوبة [${id}] غير مسموح بها للمؤسسة [${ctx.tenant_id}].`,
      suggested_action: 'REQUEST_NEW_CAPABILITY',
    };
  }

  return capability;
}

/** دالة مساعدة للتحقق من كون النتيجة هي CapabilityGapResult */
export function isCapabilityGap(
  result: unknown
): result is CapabilityGapResult {
  return (
    typeof result === 'object' &&
    result !== null &&
    (result as CapabilityGapResult).status === 'CAPABILITY_GAP'
  );
}
