/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Tenant Security Guard Engine
 * 📁 src/core/phase2/tenant-guard.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 NO TENANT CONTEXT → NO REPOSITORY ACCESS INVARIANT
 *
 * يلف كل دالة في Repository / Service Layer لضمان وجود TenantContext صالح.
 * يمنع الوصول لأي بيانات دون عزل النطاق التابع للمؤسسة.
 * يُرجع استثناء TenantContextMissingError فوراً عند الانتهاك.
 */

import { RepositoryFn, TenantContext } from './tenant-contracts';

export class TenantContextMissingError extends Error {
  constructor(details?: string) {
    super(
      `TENANT_SECURITY_VIOLATION: No valid TenantContext provided. Access denied. ${
        details ? `(${details})` : ''
      }`
    );
    this.name = 'TenantContextMissingError';
  }
}

export class CrossTenantViolationError extends Error {
  constructor(targetTenantId: string, contextTenantId: string) {
    super(
      `CROSS_TENANT_VIOLATION: Context Tenant [${contextTenantId}] is attempting to access object owned by Tenant [${targetTenantId}]. Access BLOCKED.`
    );
    this.name = 'CrossTenantViolationError';
  }
}

/**
 * Higher-Order Function للتحقق الصارم من وجود TenantContext صالح.
 * يمنع استدعاء أي دالة بيانات بدون سياق مؤسسي.
 */
export function withTenantGuard<TParams, TResult>(
  fn: RepositoryFn<TParams, TResult>
): RepositoryFn<TParams, TResult> {
  return async (ctx: TenantContext, params: TParams): Promise<TResult> => {
    if (!ctx) {
      throw new TenantContextMissingError('Context object is null or undefined');
    }

    if (!ctx.tenant_id || ctx.tenant_id.trim() === '') {
      throw new TenantContextMissingError('tenant_id is missing or empty');
    }

    if (!ctx.company_id || ctx.company_id.trim() === '') {
      throw new TenantContextMissingError('company_id is missing or empty');
    }

    return fn(ctx, params);
  };
}

/**
 * التحقق من ملكية الكائن للـ Tenant الحالي قبل إرجاعه أو تعديله.
 * يمنع تسريب البيانات بين المؤسسات (Cross-Tenant Leakage).
 */
export function assertTenantOwnership(
  objectTenantId: string,
  ctx: TenantContext
): void {
  if (!objectTenantId || objectTenantId.trim() === '') {
    throw new TenantContextMissingError('Object is missing tenant_id ownership tag');
  }

  if (objectTenantId !== ctx.tenant_id) {
    throw new CrossTenantViolationError(objectTenantId, ctx.tenant_id);
  }
}
