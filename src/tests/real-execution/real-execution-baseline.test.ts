import { PostgresAdapter } from '@/core/database/adapters/postgres-adapter';
import { executeExecutionPlanIR } from '@/core/ir/ir-executor';
import { ExecutionPlanIR } from '@/core/mts/contracts';
import { createInitialEvidence } from '@/core/phase2/execution-evidence';

describe('REAL_EXECUTION_BASELINE — Gate D Validation Suite', () => {

  const samplePlan: ExecutionPlanIR = {
    plan_id: 'plan-baseline-001',
    plan_version: '1.0.0',
    intent: 'late_employees_by_period',
    source_db: 'postgres',
    filters: {
      startDate: '2026-08-01',
      endDate: '2026-08-31',
    },
    nodes: [
      { id: 'n1', operation: 'SOURCE', params: { table: 'hr_attendance' } },
      { id: 'n2', operation: 'FILTER', params: { is_late: true } },
      { id: 'n3', operation: 'RETURN' },
    ],
    created_at: new Date().toISOString(),
    model_version: '2.0.0',
  };

  it('D-2 & D-6: يُثبت أن التنفيذ الحقيقي يصعد العداد mts_execution_count ويصلي إلى PostgresAdapter', async () => {
    const pgSpy = jest
      .spyOn(PostgresAdapter.prototype, 'executeReadOnly')
      .mockResolvedValueOnce([
        { employee_code: 'EMP-101', late_minutes: 15 },
      ]);

    const evidence = createInitialEvidence('accounting');

    const result = await executeExecutionPlanIR(samplePlan, {
      dbDsn: 'postgresql://test:test@localhost:5432/test_db',
      evidence,
    });

    // الإثبات 1: تم استدعاء المحول الفعلي
    expect(pgSpy).toHaveBeenCalledTimes(1);

    // الإثبات 2: العداد صعد إلى 1 على الأقل
    expect(evidence.mts_invoked).toBe(true);
    expect(evidence.mts_execution_count).toBeGreaterThanOrEqual(1);

    // الإثبات 3: حالة التنفيذ ناجحة
    expect(evidence.execution_completed).toBe(true);
    expect(evidence.execution_status).toBe('SUCCEEDED');
    expect(result.row_count).toBe(1);

    pgSpy.mockRestore();
  });

  it('D-6: عدم وجود هلوسة — row_count = 0 يعتبر نجاحاً حقيقياً (SUCCEEDED) عند خلو النواحي الزمنية', async () => {
    const pgSpy = jest
      .spyOn(PostgresAdapter.prototype, 'executeReadOnly')
      .mockResolvedValueOnce([]); // 0 صفوف

    const evidence = createInitialEvidence('accounting');

    const result = await executeExecutionPlanIR(samplePlan, {
      dbDsn: 'postgresql://test:test@localhost:5432/test_db',
      evidence,
    });

    expect(result.row_count).toBe(0);
    expect(evidence.execution_completed).toBe(true);
    expect(evidence.execution_status).toBe('SUCCEEDED');

    pgSpy.mockRestore();
  });

  it('D-4: حظر Mocks في بيئة الإنتاج — يرمي خطأ DATABASE_NOT_CONFIGURED صريح في Production', async () => {
    const oldNodeEnv = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = 'production';

    const evidence = createInitialEvidence('accounting');

    await expect(
      executeExecutionPlanIR(samplePlan, { evidence })
    ).rejects.toThrow('DATABASE_NOT_CONFIGURED');

    expect(evidence.execution_status).toBe('FAILED');
    expect(evidence.failure_code).toBe('DATABASE_NOT_CONFIGURED');

    (process.env as any).NODE_ENV = oldNodeEnv;
  });

  it('0-A: MTSIRCapabilityProvider يرفض التنفيذ صراحة بدون dbDsn ويرمي خطأ PROVIDER_NO_DSN (حظر الـ Mock الداخلي)', async () => {
    const { MTSIRCapabilityProvider } = await import('@/core/phase2/providers/capability-provider');
    const provider = new MTSIRCapabilityProvider();

    const mockBinding = {
      status: 'BOUND',
      capability: { id: 'attendance.read' },
      invocation: { context: { tenant_id: 'tenant-test' } },
    } as any;

    await expect(
      provider.execute({
        bindingResult: mockBinding,
        executionPlan: samplePlan,
      })
    ).rejects.toThrow('PROVIDER_NO_DSN');
  });
});
