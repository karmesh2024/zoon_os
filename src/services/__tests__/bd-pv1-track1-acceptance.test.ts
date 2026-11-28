import { BusinessDomainService } from '../business-domain-service';
import { ProductionValidationEvidenceRegistry } from '../production-validation-evidence';

describe('BD-PV.1 Track 1 — Business Owner Acceptance Governance Contract', () => {
  beforeEach(() => {
    BusinessDomainService.resetToSeedData();
    ProductionValidationEvidenceRegistry.clear();
  });

  test('PV.1-ACC-01: State transition follows TECHNICAL_CLOSED -> BUSINESS_ACCEPTANCE_PENDING -> BUSINESS_OWNER_ACCEPTED', () => {
    const hrDomain = BusinessDomainService.getDomainById('domain-hr-01');
    expect(hrDomain).toBeDefined();

    // 1. Transition to PENDING
    const pendingDomain = BusinessDomainService.requestBusinessAcceptance(hrDomain!.id);
    expect(pendingDomain.status).toBe('BUSINESS_ACCEPTANCE_PENDING');

    // 2. Record Business Owner Acceptance
    const acceptance = BusinessDomainService.recordBusinessOwnerAcceptance({
      companyId: hrDomain!.company_id,
      domainId: hrDomain!.id,
      ownerActorId: 'usr-hr-director-01',
      ownerRole: 'مدير الموارد البشرية',
      decision: 'ACCEPTED',
      acceptedScope: 'All 15 policies, 9 processes, 35 trusted concepts',
      acceptedVersion: 1,
      acceptanceNote: 'تمت المراجعة والتحقق الفعلي من ملاءمة الخبرة والمصطلحات الدومينية',
      evidenceReference: 'doc-hr-signoff-2026.pdf',
    });

    expect(acceptance.acceptance_id).toBeDefined();
    expect(acceptance.decision).toBe('ACCEPTED');
    expect(acceptance.previous_state).toBe('BUSINESS_ACCEPTANCE_PENDING');
    expect(acceptance.resulting_state).toBe('BUSINESS_OWNER_ACCEPTED');

    // CONSTITUTIONAL RULE: Acceptance approves Business Experience; it DOES NOT grant Core execution authority
    expect(acceptance.authority_escalation_granted).toBe(false);

    // Verify domain status updated
    const updatedDomain = BusinessDomainService.getDomainById(hrDomain!.id);
    expect(updatedDomain?.status).toBe('BUSINESS_OWNER_ACCEPTED');
  });

  test('PV.1-ACC-02: Rejection path resets domain state to BUSINESS_ACCEPTANCE_PENDING with recorded failure evidence', () => {
    const procDomain = BusinessDomainService.getDomainById('domain-procurement-01');
    expect(procDomain).toBeDefined();

    BusinessDomainService.requestBusinessAcceptance(procDomain!.id);

    const acceptance = BusinessDomainService.recordBusinessOwnerAcceptance({
      companyId: procDomain!.company_id,
      domainId: procDomain!.id,
      ownerActorId: 'usr-proc-director-01',
      ownerRole: 'مدير المشتريات',
      decision: 'REJECTED',
      acceptedScope: 'PO Approval policies',
      acceptedVersion: 1,
      acceptanceNote: 'يلزم تعديل فترة السماح لتعميد الموردين في سياسة المشتريات الطارئة',
      evidenceReference: 'doc-proc-review-notes.pdf',
    });

    expect(acceptance.decision).toBe('REJECTED');
    expect(acceptance.resulting_state).toBe('BUSINESS_ACCEPTANCE_PENDING');
    expect(acceptance.authority_escalation_granted).toBe(false);

    const updatedDomain = BusinessDomainService.getDomainById(procDomain!.id);
    expect(updatedDomain?.status).toBe('BUSINESS_ACCEPTANCE_PENDING');

    const evidences = ProductionValidationEvidenceRegistry.getEvidencesByTrack('TRACK_1_ACCEPTANCE', procDomain!.company_id);
    expect(evidences.length).toBeGreaterThan(0);
    expect(evidences[0].result).toBe('FAILED');
    expect(evidences[0].failure_reason).toContain('يلزم تعديل فترة السماح');
  });

  test('PV.1-ACC-03: Business Owner Acceptance automatically logs Evidence to ProductionValidationEvidenceRegistry', () => {
    const hrDomain = BusinessDomainService.getDomainById('domain-hr-01');
    BusinessDomainService.requestBusinessAcceptance(hrDomain!.id);

    BusinessDomainService.recordBusinessOwnerAcceptance({
      companyId: hrDomain!.company_id,
      domainId: hrDomain!.id,
      ownerActorId: 'usr-hr-director-01',
      ownerRole: 'مدير الموارد البشرية',
      decision: 'ACCEPTED',
      acceptedScope: 'Full HR Domain',
      acceptedVersion: 2,
      acceptanceNote: 'اعتماد تام بدون تحفظات',
      evidenceReference: 'doc-hr-audit-2026.pdf',
    });

    const evidences = ProductionValidationEvidenceRegistry.getEvidencesByTrack('TRACK_1_ACCEPTANCE', hrDomain!.company_id);
    expect(evidences.length).toBe(1);
    expect(evidences[0].subject).toContain('Business Domain Acceptance');
    expect(evidences[0].result).toBe('PASSED');
    expect(evidences[0].operator).toBe('usr-hr-director-01');
    expect(evidences[0].evidence_hash).toBeDefined();
  });
});
