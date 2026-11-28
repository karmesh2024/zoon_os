import { BusinessDomainService } from '../business-domain-service';

describe('BD-UI.3 — Golden Business Journey & Full Lifecycle Integration Suite', () => {
  beforeEach(() => {
    BusinessDomainService.resetToSeedData();
  });

  test('Golden Business Journey (16-Step HR Attendance Lifecycle)', () => {
    // 1. Company Context
    const companyId = 'cmp-alnoor-hospital';

    // 2. Create HR Domain
    const domain = BusinessDomainService.createDomain(
      'إدارة الموارد البشرية والدوام',
      'HR',
      'إدارة حضور وانصراف الموظفين والسياسات المرتبطة بها',
      'د. أحمد المنصور',
      'مدير الموارد البشرية'
    );
    expect(domain.id).toBeDefined();
    expect(domain.company_id).toBe(companyId);

    // 3. Create Attendance Specialization
    const spec = BusinessDomainService.createSpecialization(
      domain.id,
      'تخصص الحضور والإنضباط',
      'متابعة الحضور اليومي وحساب التأخير والخصم',
      'مشرف الدوام'
    );
    expect(spec.id).toBeDefined();
    expect(spec.domain_id).toBe(domain.id);

    // 4. Add "Late Employee" Concept
    const concept = BusinessDomainService.addConcept(
      domain.id,
      'الموظف المتأخر عن الدوام',
      'الموظف الذي يتجاوز فترة السماح البالغة 15 دقيقة بعد بداية الشفت المسجل',
      'لائحة الموارد البشرية 2026.pdf',
      'DOCUMENT',
      'البند 4.2'
    );
    expect(concept.id).toBeDefined();

    // 5. Verify Business Definition
    expect(concept.canonical_definition).toContain('فترة السماح البالغة 15 دقيقة');

    // 6. Evidence Linkage
    expect(concept.evidence_sources.length).toBeGreaterThan(0);
    expect(concept.evidence_sources[0].source_name).toBe('لائحة الموارد البشرية 2026.pdf');

    // 7. Create Late Attendance Policy
    const policy = BusinessDomainService.addPolicy(
      domain.id,
      'سياسة خصم التأخير اليومي',
      'جميع الموظفين الخاضعين لنظام الشفتات',
      'إذا تجاوز التأخير 15 دقيقة بدون عذر مقبول',
      'تسجيل مخالفة وتنبيه المشرف واقتطاع 0.5 يوم بعد التكرار الثالث',
      'مدير الموارد البشرية'
    );
    expect(policy.id).toBeDefined();
    expect(policy.status).toBe('DRAFT');

    // Policy status transitions (DRAFT -> UNDER_REVIEW -> APPROVED -> PUBLISHED -> ACTIVE)
    BusinessDomainService.transitionPolicyStatus(
      domain.id,
      policy.id,
      'UNDER_REVIEW',
      'د. أحمد المنصور',
      'مراجعة شروط ومحددات السياسة'
    );

    BusinessDomainService.transitionPolicyStatus(
      domain.id,
      policy.id,
      'APPROVED',
      'د. أحمد المنصور',
      'اعتماد السياسة مؤسسياً',
      {
        approved_by: { actor_id: 'usr-admin-01', actor_type: 'USER', role: 'مدير الموارد البشرية' },
        approved_at: new Date().toISOString(),
        note: 'اعتماد ومصادقة إدارية',
      }
    );

    BusinessDomainService.transitionPolicyStatus(
      domain.id,
      policy.id,
      'PUBLISHED',
      'د. أحمد المنصور',
      'نشر السياسة على مستوى النطاق'
    );

    const updatedPolicy = BusinessDomainService.transitionPolicyStatus(
      domain.id,
      policy.id,
      'ACTIVE',
      'د. أحمد المنصور',
      'تفعيل العمل بالسياسة رسمياً'
    );
    expect(updatedPolicy.status).toBe('ACTIVE');

    // 8. Create Employee Business Object
    const object = BusinessDomainService.addBusinessObject(
      domain.id,
      'الموظف المؤسسي المعياري',
      ['employee_id', 'full_name', 'department', 'shift_start_time', 'actual_checkin_time'],
      spec.id
    );
    expect(object.id).toBeDefined();
    expect(object.object_name).toBe('الموظف المؤسسي المعياري');

    // 9. Add Source Business Mapping
    const mapping = BusinessDomainService.addSourceMapping(domain.id, object.id, {
      external_system_id: 'sys-sap-s4hana',
      connector_id: 'conn-sap-hr-v2',
      external_entity: 'A_EmployeeCheckin',
      external_attribute: 'CheckinTime',
      canonical_attribute: 'actual_checkin_time',
      direction: 'READ',
      authority: 'EXTERNAL_SYSTEM',
      transformation_id: 'trans-normalize-id',
      status: 'ACTIVE',
    });
    expect(mapping.id).toBeDefined();
    expect(mapping.canonical_attribute).toBe('actual_checkin_time');

    // 10. Create Business Process
    const process = BusinessDomainService.addProcess(
      domain.id,
      'عملية أصدار تقرير التأخير اليومي',
      'رصد الموظفين المتأخرين وتوليد التقرير التجميعي للمشرفين',
      [
        { step_title: 'جمع بيانات الحضور', required_capability_name: 'قراءة سجلات الحضور المؤسسية' },
        { step_title: 'مطابقة سياسة التأخير', required_capability_name: 'فحص سياسات العمل وقواعد التأخير' },
        { step_title: 'إصدار التقرير والتنبيهات', required_capability_name: 'إرسال الإشعارات والتقارير الإدارية' },
      ]
    );
    expect(process.id).toBeDefined();
    expect(process.steps.length).toBe(3);

    // 11. Capability Requirement Verification (No Agent/Tool leakage)
    expect(process.required_capabilities).toContain('قراءة سجلات الحضور المؤسسية');

    // 12. Create Automation
    const automation = BusinessDomainService.addAutomation(
      domain.id,
      'أتمتة تقرير الحضور والتأخير صباحاً',
      process.id,
      'يومياً الساعة 09:00 صباحاً'
    );
    expect(automation.id).toBeDefined();

    // 13. Create Approval Request
    const approval = BusinessDomainService.createApproval(
      domain.id,
      'مدير الموارد البشرية',
      process.id,
      automation.id,
      [concept.evidence_sources[0].id || 'ev-01']
    );
    expect(approval.id).toBeDefined();
    expect(approval.status).toBe('PENDING');

    // 14. Approval State Machine Transitions
    // PENDING -> UNDER_REVIEW
    const apprStep1 = BusinessDomainService.transitionApprovalState(
      domain.id,
      approval.id,
      'UNDER_REVIEW',
      'د. أحمد المنصور',
      'بدء مراجعة طلب الاعتماد'
    );
    expect(apprStep1.status).toBe('UNDER_REVIEW');

    // UNDER_REVIEW -> APPROVED
    const apprStep2 = BusinessDomainService.transitionApprovalState(
      domain.id,
      approval.id,
      'APPROVED',
      'د. أحمد المنصور',
      'موافقة وتصديق الاعتماد'
    );
    expect(apprStep2.status).toBe('APPROVED');
    expect(apprStep2.decision).toBe('APPROVED');

    // 15. Execution Gate: APPROVED -> EXECUTING -> COMPLETED
    const apprStep3 = BusinessDomainService.transitionApprovalState(
      domain.id,
      approval.id,
      'EXECUTING',
      'Zoon Core Gate',
      'مرور الطلب عبر بوابة التمكين والتنفيذ'
    );
    expect(apprStep3.status).toBe('EXECUTING');

    const apprStep4 = BusinessDomainService.transitionApprovalState(
      domain.id,
      approval.id,
      'COMPLETED',
      'System Operator',
      'اكتمل تنفيذ الاعتماد بنجاح'
    );
    expect(apprStep4.status).toBe('COMPLETED');

    // 16. Business Result Generation
    const result = BusinessDomainService.createBusinessResult(
      domain.id,
      process.id,
      automation.id,
      'REPORT_GENERATED',
      'تحديد 17 موظفاً متأخراً وإبلاغ 3 مشرفين وتطبيق السياسة',
      { late_count: 17, notified_supervisors: 3, status: 'SUCCESS' },
      [concept.evidence_sources[0].id || 'ev-01'],
      [approval.id]
    );

    expect(result.id).toBeDefined();
    expect(result.outcome_type).toBe('REPORT_GENERATED');
    expect(result.outcome_status).toBe('SUCCESS');
    expect(result.business_value).toContain('تحديد 17 موظفاً متأخراً');
    expect(result.decision_trace_id).toBeDefined();
  });

  test('Approval State Machine Rule: Invalid transitions throw explicit errors', () => {
    const domain = BusinessDomainService.listDomains()[0];
    const approval = BusinessDomainService.createApproval(domain.id, 'مدير المالية');

    // Attempt invalid jump: PENDING directly to EXECUTING (bypassing approval/review)
    expect(() => {
      BusinessDomainService.transitionApprovalState(
        domain.id,
        approval.id,
        'EXECUTING',
        'Unauthorized Actor',
        'Invalid direct jump'
      );
    }).toThrow(/Invalid Approval State Transition/);
  });

  test('Strict Domain Jargon Isolation Check: Ensures no Agent / Tool leakage in payload', () => {
    const domain = BusinessDomainService.listDomains()[0];
    const payloadStr = JSON.stringify(domain);

    const forbiddenTechnicalJargon = [
      'Agent',
      'Tool',
      'Handler',
      'SQL',
      'Schema',
    ];

    forbiddenTechnicalJargon.forEach(term => {
      const regex = new RegExp(`"${term}"\\s*:|"agent_id"|"tool_id"|"handler_id"`, 'i');
      expect(payloadStr).not.toMatch(regex);
    });
  });
});
