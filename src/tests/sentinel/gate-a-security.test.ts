import { isToolAllowedForRole } from '@/core/swarm/role-tool-matrix';
import { analyzeAgentDependencies } from '@/core/swarm/execution/dag-analyzer';

describe('Gate A — SECURITY VALIDATION SUITE', () => {

  // ── A-1: No Heuristic Authorization ────────────────────────────────────
  describe('A-1: Default Deny Authorization (No Heuristics)', () => {
    it('يجب أن يُرفض get_sensitive_data إذا لم يكن مخصصاً صراحة في القائمة البيضاء', () => {
      expect(isToolAllowedForRole('researcher' as any, 'get_sensitive_data')).toBe(false);
      expect(isToolAllowedForRole('accounting' as any, 'fetch_admin_secrets')).toBe(false);
      expect(isToolAllowedForRole('reports' as any, 'read_all_passwords')).toBe(false);
    });

    it('يجب أن تُقبل الأداة الصريحة المخصصة في قائمة الدور فقط', () => {
      expect(isToolAllowedForRole('data_fetcher' as any, 'get_real_data')).toBe(true);
      expect(isToolAllowedForRole('researcher' as any, 'web-search')).toBe(true);
    });
  });

  // ── A-3 & A-4: DAG Fail-Closed Enforcement ──────────────────────────────
  describe('A-3 & A-4: DAG Fail-Closed Enforcement', () => {
    it('A-3: عند فشل قاعدة البيانات يرمي خطأ DAG_RESOLUTION_FAILED بدلاً من Fail-Open', async () => {
      const failMock = {
        from: () => ({
          select: () => ({
            in: () => Promise.resolve({ data: null, error: new Error('DB Connection Dropped') }),
          }),
        }),
      };
      await expect(
        analyzeAgentDependencies(['accounting', 'inventory'], failMock as any)
      ).rejects.toThrow('DAG_RESOLUTION_FAILED');
    });

    it('A-4: عند وجود تبعية دائرية يرمي خطأ EXECUTION_BLOCKED بدلاً من الاستمرار', async () => {
      const cycleMock = {
        from: () => ({
          select: () => ({
            in: (_col: string, keys: string[]) =>
              Promise.resolve({
                data: [
                  { agent_key: 'agentA', dependencies: ['agentB'] },
                  { agent_key: 'agentB', dependencies: ['agentA'] },
                ],
                error: null,
              }),
          }),
        }),
      };
      await expect(
        analyzeAgentDependencies(['agentA', 'agentB'], cycleMock as any)
      ).rejects.toThrow('EXECUTION_BLOCKED');
    });
  });
});
