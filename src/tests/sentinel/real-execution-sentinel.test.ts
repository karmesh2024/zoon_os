import { PostgresAdapter } from '@/core/database/adapters/postgres-adapter';
import { invokeBoundCapability } from '@/core/phase2/capability-binder';
import { CapabilityBindingResult } from '@/core/phase2/capability-contracts';
import { TenantContext } from '@/core/phase2/tenant-contracts';

describe('REAL_EXECUTION_SENTINEL', () => {
  it('يجب أن يصل التنفيذ إلى PostgresAdapter.executeReadOnly فعلاً عند تمرير dbDsn', async () => {
    // Spy على PostgresAdapter.prototype.executeReadOnly
    const pgSpy = jest
      .spyOn(PostgresAdapter.prototype, 'executeReadOnly')
      .mockResolvedValueOnce([]); // mock return value to avoid connecting to real DB in unit test

    const ctx: TenantContext = {
      tenant_id: 'tenant-acme-corp-01',
      company_id: 'comp-acme-saudi-01',
      domain_id: 'hr',
      actor_id: 'usr-hr-mgr-01',
      actor_role: 'HR_MANAGER',
    };

    const mockBindingResult: CapabilityBindingResult = {
      status: 'BOUND',
      capability: {
        id: 'attendance.read',
        domain: 'hr',
        version: '2.0.0',
        requiredBy: ['hr_manager'],
        providedBy: 'hr_core_service',
        input_schema: {},
        output_schema: {},
        invocation_mode: 'SYNC',
        supports_dry_run: false,
        permissions: ['attendance.read'],
        allowed_tenant_scopes: ['tenant-acme-corp-01'],
        data_classification: 'INTERNAL',
        timeout_ms: 5000,
        human_approval_required: false,
        failure_modes: [],
        compatibility: { ir_versions: ['1.0.0'], semantic_versions: ['1.0.0'] },
        status: 'AVAILABLE',
      },
      invocation: {
        capability_id: 'attendance.read',
        capability_version: '2.0.0',
        context: ctx,
        input: { startDate: '2026-08-01', endDate: '2026-08-31' },
        input_schema_version: '1.0.0',
        risk_level: 'LOW',
        approval_state: 'NOT_REQUIRED',
        execution_mode: 'SYNC',
        timeout_ms: 5000,
        retry_budget: 3,
        trace_id: 'trc-sentinel-001',
        correlation_id: 'corr-sentinel-001',
      },
      bound_at: new Date().toISOString(),
    };

    const result = await invokeBoundCapability(ctx, {
      bindingResult: mockBindingResult,
      dbDsn: 'postgresql://test:test@localhost:5432/test_db', // dbDsn صريح
    });

    // 1. الإثبات الأول: تم استدعاء PostgresAdapter.executeReadOnly
    expect(pgSpy).toHaveBeenCalledTimes(1);

    // 2. الإثبات الثاني: نتيجة الاستعلام جاءت من PostgresAdapter
    expect(result.status).toBe('SUCCEEDED');
    expect(result.query_result).toBeDefined();

    pgSpy.mockRestore();
  });

  it('0-A: يُثبت حظر الـ Mock المدمج — الاستدعاء بدون dbDsn يرمي خطأ PROVIDER_NO_DSN صراحة', async () => {
    const ctx: TenantContext = {
      tenant_id: 'tenant-acme-corp-01',
      company_id: 'comp-acme-saudi-01',
      domain_id: 'hr',
      actor_id: 'usr-hr-mgr-01',
      actor_role: 'HR_MANAGER',
    };

    const mockBindingResult: CapabilityBindingResult = {
      status: 'BOUND',
      capability: {
        id: 'attendance.read',
        domain: 'hr',
        version: '2.0.0',
        requiredBy: ['hr_manager'],
        providedBy: 'hr_core_service',
        input_schema: {},
        output_schema: {},
        invocation_mode: 'SYNC',
        supports_dry_run: false,
        permissions: ['attendance.read'],
        allowed_tenant_scopes: ['tenant-acme-corp-01'],
        data_classification: 'INTERNAL',
        timeout_ms: 5000,
        human_approval_required: false,
        failure_modes: [],
        compatibility: { ir_versions: ['1.0.0'], semantic_versions: ['1.0.0'] },
        status: 'AVAILABLE',
      },
      invocation: {
        capability_id: 'attendance.read',
        capability_version: '2.0.0',
        context: ctx,
        input: { startDate: '2026-08-01', endDate: '2026-08-31' },
        input_schema_version: '1.0.0',
        risk_level: 'LOW',
        approval_state: 'NOT_REQUIRED',
        execution_mode: 'SYNC',
        timeout_ms: 5000,
        retry_budget: 3,
        trace_id: 'trc-sentinel-002',
        correlation_id: 'corr-sentinel-002',
      },
      bound_at: new Date().toISOString(),
    };

    // الاستدعاء بدون dbDsn يرمي خطأ PROVIDER_NO_DSN
    await expect(
      invokeBoundCapability(ctx, {
        bindingResult: mockBindingResult,
        // بدون dbDsn
      })
    ).rejects.toThrow('PROVIDER_NO_DSN');
  });
});
