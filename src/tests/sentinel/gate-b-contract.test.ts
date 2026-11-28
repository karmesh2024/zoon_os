import { invokeBoundCapability } from '@/core/phase2/capability-binder';
import { CapabilityBindingResult } from '@/core/phase2/capability-contracts';
import { TenantContext } from '@/core/phase2/tenant-contracts';
import { globalCapabilityInputValidator } from '@/core/phase2/capability-input-validator';
import { globalCapabilityProviderRegistry } from '@/core/phase2/providers/capability-provider';

describe('Gate B — CONTRACT VALIDATION SUITE', () => {
  const ctx: TenantContext = {
    tenant_id: 'tenant-acme-corp-01',
    company_id: 'comp-acme-saudi-01',
    domain_id: 'hr',
    actor_id: 'usr-hr-mgr-01',
    actor_role: 'HR_MANAGER',
  };

  // ── B-1: Dynamic Authentic DecisionTrace ────────────────────────────────
  it('B-1: DecisionTrace.raw_input يجب أن يعكس مدخلات المستخدم الحقيقية بدقة', async () => {
    const { PostgresAdapter } = await import('@/core/database/adapters/postgres-adapter');
    const pgSpy = jest.spyOn(PostgresAdapter.prototype, 'executeReadOnly').mockResolvedValueOnce([]);

    const customQuery = 'قائمة الموظفين الذين تجاوز تأخيرهم 30 دقيقة';

    const mockBinding: CapabilityBindingResult = {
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
        input: { query: customQuery },
        input_schema_version: '1.0.0',
        risk_level: 'LOW',
        approval_state: 'NOT_REQUIRED',
        execution_mode: 'SYNC',
        timeout_ms: 5000,
        retry_budget: 3,
        trace_id: 'trc-b1-test',
        correlation_id: 'corr-b1-test',
      },
      bound_at: new Date().toISOString(),
    };

    const result = await invokeBoundCapability(ctx, {
      bindingResult: mockBinding,
      dbDsn: 'postgresql://test:test@localhost:5432/test_db',
    });

    expect(result.decision_trace.raw_input).toBe(customQuery);
    pgSpy.mockRestore();
  });

  // ── B-2: Approval State Enforcement ────────────────────────────────────
  it('B-2: حالة الموافقة المعلقة PENDING تجعل الاستدعاء يتوقف بوضع FAILED / BLOCKED', async () => {
    const mockPendingBinding: CapabilityBindingResult = {
      status: 'BOUND',
      capability: {
        id: 'attendance.write',
        domain: 'hr',
        version: '2.0.0',
        requiredBy: ['hr_manager'],
        providedBy: 'hr_core_service',
        input_schema: {},
        output_schema: {},
        invocation_mode: 'SYNC',
        supports_dry_run: false,
        permissions: ['attendance.write'],
        allowed_tenant_scopes: ['tenant-acme-corp-01'],
        data_classification: 'SENSITIVE',
        timeout_ms: 5000,
        human_approval_required: true,
        failure_modes: [],
        compatibility: { ir_versions: ['1.0.0'], semantic_versions: ['1.0.0'] },
        status: 'AVAILABLE',
      },
      invocation: {
        capability_id: 'attendance.write',
        capability_version: '2.0.0',
        context: ctx,
        input: { action: 'modify_attendance' },
        input_schema_version: '1.0.0',
        risk_level: 'HIGH',
        approval_state: 'PENDING', // ← معلق لموافقة بشرية
        execution_mode: 'SYNC',
        timeout_ms: 5000,
        retry_budget: 3,
        trace_id: 'trc-b2-pending',
        correlation_id: 'corr-b2-pending',
      },
      bound_at: new Date().toISOString(),
    };

    const result = await invokeBoundCapability(ctx, { bindingResult: mockPendingBinding });

    expect(result.status).toBe('FAILED');
    expect(result.decision_trace.decision).toBe('REFUSE');
    expect(result.decision_trace.governance_result.reason).toContain('APPROVAL_PENDING');
  });

  // ── B-3: Input Validation ──────────────────────────────────────────────
  it('B-3: CapabilityInputValidator يرفض المدخلات الفارغة أو غير المتوافقة', () => {
    const cap = { input_schema: {} } as any;
    const resNull = globalCapabilityInputValidator.validate(null, cap);
    expect(resNull.isValid).toBe(false);
    expect(resNull.errors[0]).toContain('CAPABILITY_INPUT_REQUIRED');
  });

  // ── B-4: Provider Abstraction ──────────────────────────────────────────
  it('B-4: ProviderRegistry يفكك Binder عن تفاصيل MTS-01 عبر المزود المسجل', () => {
    const provider = globalCapabilityProviderRegistry.resolve('mts-01-ir-provider');
    expect(provider).toBeDefined();
    expect(provider.providerId).toBe('mts-01-ir-provider');
  });
});
