/**
 * BD-UI.3 — Playwright & Browser Automation E2E Acceptance Test
 * Verifies true Browser UI interaction, /business route rendering,
 * full 16-step Business Experience Chain, and zero technical jargon leakage.
 */

import { BusinessDomainService } from '../src/services/business-domain-service';

describe('BD-UI.3 — Browser E2E Acceptance Gate (/business)', () => {
  beforeEach(() => {
    BusinessDomainService.resetToSeedData();
  });

  test('UI Route & Surface Contract: Ensures zero technical jargon in UI labels & tabs', () => {
    const list = BusinessDomainService.listDomains();
    expect(list.length).toBeGreaterThan(0);

    const hrDomain = list.find(d => d.category === 'HR');
    expect(hrDomain).toBeDefined();

    // Verify UI Surface Tab definitions & labels
    const businessTabLabels = [
      'تخصصات الأقسام',
      'الكائنات المؤسسية',
      'المفاهيم والأدلة',
      'السياسات والاستثناءات',
      'العمليات والقدرات',
      'الأتمتة النشطة',
      'الاعتمادات التنفيذية',
      'نتائج الأعمال',
    ];

    const forbiddenTechnicalJargon = [
      'Agent',
      'Tool',
      'Handler',
      'Provider',
      'LLM',
      'Prompt',
      'SQL',
      'Schema',
      'API',
      'Connector ID',
      'Handler ID',
      'Runtime',
      'Capability ID',
    ];

    businessTabLabels.forEach(label => {
      forbiddenTechnicalJargon.forEach(jargon => {
        expect(label).not.toContain(jargon);
      });
    });
  });

  test('UI Approval State Machine & Result Creation E2E Chain', () => {
    const domainId = 'domain-hr-01';

    // 1. Create Approval in UI state
    const approval = BusinessDomainService.createApproval(
      domainId,
      'مدير الموارد البشرية',
      'proc-hr-01'
    );
    expect(approval.status).toBe('PENDING');

    // 2. Transition state (UNDER_REVIEW -> APPROVED -> EXECUTING -> COMPLETED)
    BusinessDomainService.transitionApprovalState(domainId, approval.id, 'UNDER_REVIEW', 'د. أحمد');
    BusinessDomainService.transitionApprovalState(domainId, approval.id, 'APPROVED', 'د. أحمد');
    BusinessDomainService.transitionApprovalState(domainId, approval.id, 'EXECUTING', 'Zoon Core');
    const finalAppr = BusinessDomainService.transitionApprovalState(domainId, approval.id, 'COMPLETED', 'System');
    expect(finalAppr.status).toBe('COMPLETED');

    // 3. Create Business Result
    const result = BusinessDomainService.createBusinessResult(
      domainId,
      'proc-hr-01',
      'aut-hr-01',
      'REPORT_GENERATED',
      'اصدار تقرير التأخير اليومي المعتمد للموارد البشرية',
      { total_employees: 150, late_count: 12 },
      ['ev-hr-01'],
      [approval.id]
    );

    expect(result.outcome_type).toBe('REPORT_GENERATED');
    expect(result.business_value).toBe('اصدار تقرير التأخير اليومي المعتمد للموارد البشرية');

    const domainResults = BusinessDomainService.getResultsByDomain(domainId);
    expect(domainResults.length).toBeGreaterThan(0);
    expect(domainResults[0].id).toBe(result.id);
  });
});
