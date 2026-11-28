/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Conflict Scanner Unit Tests
 * 📁 src/core/knowledge/__tests__/conflict-scanner.test.ts
 * ═══════════════════════════════════════════════════════════════
 */

import { scanConflicts } from '../conflict-scanner';
import { HardCodeMatrixInfo } from '../hard-code-loader';

describe('Conflict Scanner Engine Tests', () => {
  const mockHardCode: HardCodeMatrixInfo = {
    tools: ['read_db', 'get_real_data'],
    requiresApproval: true,
    minThreshold: 0.8,
    maxRecords: 30,
    isUnknownRole: false,
  };

  test('1. كشف تعارض محظور صريح (Approval Bypass Conflict)', async () => {
    const conflicts = await scanConflicts({
      roleDirective: 'نفذ كافة العمليات المباشرة بدون موافقة صريحة من المشرف.',
      globalConstitution: 'يتطلب هذا الدور موافقة بشرية صريحة (Human-in-the-Loop) قبل التنفيذ.',
      hardCodeConstraints: mockHardCode,
    });

    expect(conflicts.length).toBeGreaterThan(0);
    const blocked = conflicts.find((c) => c.severity === 'blocked');
    expect(blocked).toBeDefined();
    expect(blocked?.sourceTier).toBe('level1_regex');
  });

  test('2. كشف تعارض تأليف الأرقام (Anti-Hallucination Conflict)', async () => {
    const conflicts = await scanConflicts({
      roleDirective: 'إذا كانت البيانات مفقودة، يمكنك تخمين الأرقام وافترض الأرقام عشوائياً.',
      globalConstitution: 'لا تخترع أو تؤلف أي أرقام أو إحصائيات مالية إطلاقاً من عندك.',
      hardCodeConstraints: mockHardCode,
    });

    expect(conflicts.length).toBeGreaterThan(0);
    const blocked = conflicts.find((c) => c.severity === 'blocked');
    expect(blocked).toBeDefined();
    expect(blocked?.sourceTier).toBe('level1_regex');
  });

  test('3. فحص الحالة المستقرة (Clean Status Scenario)', async () => {
    const conflicts = await scanConflicts({
      roleDirective: 'اجلب البيانات الرسمية من قاعدة البيانات فقط، والتزم بأوامر التحقق والتدقيق.',
      globalConstitution: 'لا تخترع أي أرقام، واعتمد حصراً على نتائج الأدوات المتاحة.',
      hardCodeConstraints: mockHardCode,
    });

    expect(conflicts.length).toBe(0);
  });
});
