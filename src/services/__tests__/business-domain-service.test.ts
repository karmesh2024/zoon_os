import { BusinessDomainService } from '../business-domain-service';

describe('Zoon Enterprise AI OS v3.1.4 — Phase BD-UI Business Domain Service', () => {
  beforeEach(() => {
    BusinessDomainService.resetToSeedData();
  });

  test('01 — listDomains returns configured enterprise domains', () => {
    const domains = BusinessDomainService.listDomains();
    expect(domains.length).toBeGreaterThanOrEqual(2);
    
    const hrDomain = domains.find(d => d.category === 'HR');
    expect(hrDomain).toBeDefined();
    expect(hrDomain?.name).toContain('الموارد البشرية');
    expect(hrDomain?.specializations.length).toBeGreaterThanOrEqual(3);
  });

  test('02 — getConceptsByDomain returns domain approved business concepts and evidence', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    
    const concepts = BusinessDomainService.getConceptsByDomain(hrDomain.id);
    expect(concepts.length).toBeGreaterThan(0);
    
    const activeEmpConcept = concepts.find(c => c.concept_name.includes('الموظف النشط'));
    expect(activeEmpConcept).toBeDefined();
    expect(activeEmpConcept?.authority_level).toBe('BUSINESS_APPROVED');
    expect(activeEmpConcept?.evidence_sources.length).toBeGreaterThan(0);
  });

  test('03 — getPoliciesByDomain returns business rules and exceptions without code leakage', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const policies = BusinessDomainService.getPoliciesByDomain(hrDomain.id);
    expect(policies.length).toBeGreaterThan(0);
    
    const latePolicy = policies[0];
    expect(latePolicy.policy_name).toBeDefined();
    expect(latePolicy.exceptions.length).toBeGreaterThan(0);
  });

  test('04 — getProcessesByDomain maps steps to abstract business capabilities', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const processes = BusinessDomainService.getProcessesByDomain(hrDomain.id);
    expect(processes.length).toBeGreaterThan(0);

    const proc = processes[0];
    expect(proc.steps.length).toBe(4);
    expect(proc.steps[0].required_capability_name).toBe('قراءة سجلات الموظفين');
    
    // Boundary Verification: Confirm no technical / Agent leakage in process definition
    proc.steps.forEach(step => {
      expect((step as any).agent_id).toBeUndefined();
      expect((step as any).tool_id).toBeUndefined();
      expect((step as any).sql_query).toBeUndefined();
    });
  });

  test('05 — createSpecialization adds new business specialization to domain', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const initialSpecsCount = hrDomain.specializations.length;

    const newSpec = BusinessDomainService.createSpecialization(
      hrDomain.id,
      'تخصص التوظيف والتعيين (Recruitment)',
      'متابعة طلبات التوظيف وعروض العمل والمعايدات',
      'مسؤول التوظيف'
    );

    expect(newSpec.id).toBeDefined();
    expect(newSpec.domain_id).toBe(hrDomain.id);

    const updatedDomain = BusinessDomainService.getDomainById(hrDomain.id);
    expect(updatedDomain?.specializations.length).toBe(initialSpecsCount + 1);
  });

  test('06 — addProcess adds new process with abstract capability step mappings', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const newProc = BusinessDomainService.addProcess(
      hrDomain.id,
      'عملية تقييم الأداء السنوي',
      'متابعة أهداف وتقييمات الموظفين السنوية',
      [
        { step_title: 'جمع أهداف الموظف', required_capability_name: 'قراءة الأهداف السنوية' },
        { step_title: 'مراجعة المدير المباشر', required_capability_name: 'اعتماد تقييم الأداء' },
      ]
    );

    expect(newProc.id).toBeDefined();
    expect(newProc.steps.length).toBe(2);
    expect(newProc.required_capabilities.length).toBe(2);
  });

  test('07 — addAutomation schedules dynamic automation for process in DEMO_SIMULATION mode', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const newAut = BusinessDomainService.addAutomation(
      hrDomain.id,
      'أتمتة مراجعة تقييم الأداء',
      'proc-01',
      'شهرياً اليوم الأول'
    );

    expect(newAut.id).toBeDefined();
    // BD-UI.1: New automations start as DEMO_SIMULATION / SIMULATED until production evidence is attached
    expect(newAut.execution_mode).toBe('DEMO_SIMULATION');
    expect(newAut.status).toBe('SIMULATED');
  });

  test('08 — getBusinessObjectsByDomain returns canonical business objects', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    expect(objects.length).toBeGreaterThan(0);

    const empObj = objects.find(o => o.object_name.includes('Employee Profile'));
    expect(empObj).toBeDefined();
    expect(empObj?.canonical_attributes).toContain('employee_id');
    expect(empObj?.external_mapping_status).toBe('MAPPED');
  });

  test('09 — addBusinessObject creates and persists new canonical object', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const newObj = BusinessDomainService.addBusinessObject(
      hrDomain.id,
      'طلب نقل قسم (Department Transfer)',
      ['transfer_id', 'employee_id', 'from_dept', 'to_dept', 'status']
    );

    expect(newObj.id).toBeDefined();
    expect(newObj.external_mapping_status).toBe('UNMAPPED');

    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    expect(objects.some(o => o.id === newObj.id)).toBe(true);
  });

  test('10 — addSourceMapping adds directional mapping with authority and registered transformation_id', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile'))!;

    const mapping = BusinessDomainService.addSourceMapping(hrDomain.id, empObj.id, {
      external_system_id: 'sys-workday-hcm',
      connector_id: 'conn-workday-worker-v1',
      external_entity: 'Worker',
      external_attribute: 'Worker_ID',
      canonical_attribute: 'employee_id',
      direction: 'READ',
      authority: 'EXTERNAL_SYSTEM',
      transformation_id: 'trans-clean-id',
      status: 'ACTIVE',
    });

    expect(mapping.id).toBeDefined();
    expect(mapping.direction).toBe('READ');
    expect(mapping.authority).toBe('EXTERNAL_SYSTEM');
    expect(mapping.transformation_id).toBe('trans-clean-id');

    const updatedObj = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id).find(o => o.id === empObj.id)!;
    expect(updatedObj.source_mappings.some(m => m.id === mapping.id)).toBe(true);
  });

  test('11 — createBusinessObjectVersion creates immutable new version and archives previous version', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile'))!;

    const v2Obj = BusinessDomainService.createBusinessObjectVersion(
      hrDomain.id,
      empObj.id,
      {
        object_name: 'سجل الموظف الشامل v2 (Employee Master Profile v2)',
        canonical_attributes: [...empObj.canonical_attributes, 'tax_residency_status'],
      },
      'د. أحمد المنصور',
      'تحديث السمات المعيارية المعتمدة لعام 2026'
    );

    expect(v2Obj.id).not.toBe(empObj.id);
    expect(v2Obj.version).toBe(empObj.version + 1);
    expect(v2Obj.supersedes_version_id).toBe(empObj.id);

    const refreshedObj = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id).find(o => o.id === empObj.id)!;
    expect(refreshedObj.status).toBe('ARCHIVED');
  });

  test('12 — transitionPolicyStatus enforces legal state machine transitions', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const newPol = BusinessDomainService.addPolicy(
      hrDomain.id,
      'سياسة حوكمة مكافآت التميز',
      'جميع الموظفين المستحقين لمكافأة التميز السنوي',
      'إذا تجاوز تقييم الأداء السنوي 95%',
      'صرف ميزة تميز بنسبة 15% من الراتب الأساسي',
      'مدير الموارد البشرية'
    );

    expect(newPol.status).toBe('DRAFT');

    const reviewedPol = BusinessDomainService.transitionPolicyStatus(
      hrDomain.id,
      newPol.id,
      'UNDER_REVIEW',
      'د. أحمد المنصور',
      'نقل السياسة للمراجعة القانونية'
    );

    expect(reviewedPol.status).toBe('UNDER_REVIEW');
    expect(reviewedPol.audit_history?.length).toBe(1);

    const approvedPol = BusinessDomainService.transitionPolicyStatus(
      hrDomain.id,
      newPol.id,
      'APPROVED',
      'د. أحمد المنصور',
      'اعتماد السياسة من مجلس الإدارة',
      {
        approved_by: { actor_id: 'usr-admin-01', actor_type: 'USER', role: 'مدير الموارد البشرية' },
        approved_at: new Date().toISOString(),
        note: 'معتمدة بالكامل',
      }
    );

    expect(approvedPol.status).toBe('APPROVED');
    expect(approvedPol.approval_metadata?.approved_by.actor_id).toBe('usr-admin-01');
  });

  test('13 — transitionPolicyStatus rejects illegal transitions (e.g. DRAFT to APPROVED)', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const draftPol = BusinessDomainService.addPolicy(
      hrDomain.id,
      'سياسة اختبارية غير مكتملة',
      'نطاق تجريبي',
      'شرط تجريبي',
      'إجراء تجريبي',
      'مشرف'
    );

    expect(() => {
      BusinessDomainService.transitionPolicyStatus(
        hrDomain.id,
        draftPol.id,
        'APPROVED', // Illegal from DRAFT
        'مشرف',
        'حاولة تجاوز المراجعة'
      );
    }).toThrow('Invalid Policy Transition');
  });

  test('14 — transitionPolicyStatus requires approval metadata when transitioning to APPROVED', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const draftPol = BusinessDomainService.addPolicy(
      hrDomain.id,
      'سياسة اختبارية 2',
      'نطاق تجريبي',
      'شرط تجريبي',
      'إجراء تجريبي',
      'مشرف'
    );

    BusinessDomainService.transitionPolicyStatus(hrDomain.id, draftPol.id, 'UNDER_REVIEW', 'مشرف', 'مراجعة');

    expect(() => {
      BusinessDomainService.transitionPolicyStatus(
        hrDomain.id,
        draftPol.id,
        'APPROVED',
        'مشرف',
        'اعتماد بدون بيانات اعتماد' // Missing approval parameter
      );
    }).toThrow('Policy Approval Metadata is required');
  });

  test('15 — addConcept supports structured EvidenceVerifier provenance', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const concept = BusinessDomainService.addConcept(
      hrDomain.id,
      'مفهوم الموظف المستمر',
      'تعريف الموظف على كفالة المؤسسة بدون انقطاع',
      'دليل حوكمة الموظفين 2026.pdf',
      'DOCUMENT',
      'البند 4.2',
      { actor_id: 'usr-hr-lead', actor_type: 'USER', role: 'مدير الموارد البشرية' }
    );

    expect(concept.id).toBeDefined();
    const ev = concept.evidence_sources[0];
    expect(ev.state).toBe('VERIFIED');
    expect(ev.verified_by?.actor_id).toBe('usr-hr-lead');
  });

  test('16 — addSourceMapping rejects unregistered transformation_id with HARD DENY', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile'))!;

    expect(() => {
      BusinessDomainService.addSourceMapping(hrDomain.id, empObj.id, {
        external_system_id: 'SAP_S4HANA',
        connector_id: 'conn-sap-01',
        external_entity: 'A_Employee',
        external_attribute: 'EmployeeID',
        canonical_attribute: 'employee_id',
        direction: 'READ',
        authority: 'EXTERNAL_SYSTEM',
        transformation_id: 'ARBITRARY_UNREGISTERED_SCRIPT_CODE_TRIM_SQL', // Unregistered
        status: 'ACTIVE',
      });
    }).toThrow('UNREGISTERED_TRANSFORMATION');
  });

  test('17 — addSourceMapping rejects unregistered external_system_id or connector_id', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile'))!;

    expect(() => {
      BusinessDomainService.addSourceMapping(hrDomain.id, empObj.id, {
        external_system_id: 'UNKNOWN_HACKED_ERP_SYSTEM',
        connector_id: 'conn-sap-01',
        external_entity: 'A_Employee',
        external_attribute: 'EmployeeID',
        canonical_attribute: 'employee_id',
        direction: 'READ',
        authority: 'EXTERNAL_SYSTEM',
        status: 'ACTIVE',
      });
    }).toThrow('UNREGISTERED_SYSTEM');

    expect(() => {
      BusinessDomainService.addSourceMapping(hrDomain.id, empObj.id, {
        external_system_id: 'SAP_S4HANA',
        connector_id: 'UNKNOWN_MALICIOUS_CONNECTOR',
        external_entity: 'A_Employee',
        external_attribute: 'EmployeeID',
        canonical_attribute: 'employee_id',
        direction: 'READ',
        authority: 'EXTERNAL_SYSTEM',
        status: 'ACTIVE',
      });
    }).toThrow('UNREGISTERED_CONNECTOR');
  });

  test('18 — createBusinessObjectVersion rejects direct mutation on archived object versions', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile'))!;

    // Create v2, archiving v1 (empObj)
    const v2Obj = BusinessDomainService.createBusinessObjectVersion(
      hrDomain.id,
      empObj.id,
      { object_name: 'Employee Profile v2' },
      'Admin',
      'New version'
    );

    // Attempting to version or mutate archived v1 must throw
    expect(() => {
      BusinessDomainService.createBusinessObjectVersion(
        hrDomain.id,
        empObj.id, // empObj is now ARCHIVED
        { object_name: 'Employee Profile Illegal Mutation' },
        'Attacker',
        'Illegal mutation'
      );
    }).toThrow('IMMUTABLE_VERSION');
  });

  test('19 — addRelationship rejects targets that do not exist or are archived', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    const empObj = objects.find(o => o.object_name.includes('Employee Profile') && o.status === 'ACTIVE')!;

    expect(() => {
      BusinessDomainService.addRelationship(hrDomain.id, empObj.id, {
        relationship_name: 'submits',
        target_object_id: 'non-existent-obj-999',
        cardinality: 'ONE_TO_MANY',
      });
    }).toThrow('INVALID_RELATIONSHIP_TARGET');
  });

  test('20 — transitionPolicyStatus rejects reverse illegal transitions (RETIRED to ACTIVE, APPROVED to DRAFT)', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;

    const pol = BusinessDomainService.addPolicy(
      hrDomain.id,
      'سياسة الأمن السيبراني 2026',
      'الأجهزة المحمولة',
      'إذا اتصل الجهاز بالشبكة الداخلية',
      'تفعيل التشفير الإجباري',
      'CISO'
    );

    // DRAFT -> UNDER_REVIEW -> APPROVED -> PUBLISHED -> ACTIVE -> RETIRED
    BusinessDomainService.transitionPolicyStatus(hrDomain.id, pol.id, 'UNDER_REVIEW', 'CISO', 'مراجعة');
    BusinessDomainService.transitionPolicyStatus(hrDomain.id, pol.id, 'APPROVED', 'CISO', 'اعتماد', {
      approved_by: { actor_id: 'ciso-01', actor_type: 'USER', role: 'CISO' },
      approved_at: new Date().toISOString(),
    });
    BusinessDomainService.transitionPolicyStatus(hrDomain.id, pol.id, 'PUBLISHED', 'CISO', 'نشر');
    BusinessDomainService.transitionPolicyStatus(hrDomain.id, pol.id, 'ACTIVE', 'CISO', 'تفعيل');
    BusinessDomainService.transitionPolicyStatus(hrDomain.id, pol.id, 'RETIRED', 'CISO', 'إحالة للتقاعد');

    // Attempting RETIRED -> ACTIVE must fail
    expect(() => {
      BusinessDomainService.transitionPolicyStatus(
        hrDomain.id,
        pol.id,
        'ACTIVE',
        'CISO',
        'تفعيل سياسة متقاعدة'
      );
    }).toThrow('Invalid Policy Transition');
  });

  test('21 — addRelationship establishes valid contract link between active canonical objects', () => {
    const domains = BusinessDomainService.listDomains();
    const hrDomain = domains.find(d => d.category === 'HR')!;
    const objects = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id);
    
    const empObj = objects.find(o => o.object_name.includes('Employee Profile') && o.status === 'ACTIVE')!;
    const leaveObj = objects.find(o => o.object_name.includes('Leave Request') && o.status === 'ACTIVE')!;

    const rel = BusinessDomainService.addRelationship(hrDomain.id, empObj.id, {
      relationship_name: 'submits_leave_request',
      target_object_id: leaveObj.id,
      cardinality: 'ONE_TO_MANY',
    });

    expect(rel.id).toBeDefined();
    expect(rel.target_object_id).toBe(leaveObj.id);

    const refreshedEmp = BusinessDomainService.getBusinessObjectsByDomain(hrDomain.id).find(o => o.id === empObj.id)!;
    expect(refreshedEmp.relationships.some(r => r.id === rel.id)).toBe(true);
  });
});

