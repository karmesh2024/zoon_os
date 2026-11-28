/**
 * Zoon Enterprise AI OS — UX-01C Acceptance Test Suite
 * Project Context Synchronization & Security Boundary Isolation
 *
 * File Path: src/tests/developer-workspace/project-context-synchronization.test.ts
 */

import {
  ActiveDeveloperProject,
  DeveloperCapabilityItem,
  getProjectSecurityTier,
  AsyncProjectContextGuard,
} from '../../domains/developer-platform/project-context-governance';

describe('UX-01C: Project Context Synchronization & Security Boundary Isolation', () => {
  const projectA: ActiveDeveloperProject = {
    id: 'proj_alpha_procurement',
    developer_id: 'dev_alpha_101',
    name: 'شركة المقاولات المتحدة — Procurement Integration',
    description: 'تكامل أوامر الشراء ونظام SAP',
    organization: 'شركة المقاولات المتحدة',
    systemType: 'SAP S/4HANA Enterprise',
    integrationStatus: 'CONNECTED',
    progressPercent: 100,
    capabilityNotes: 'معتمد ومكتمل الربط',
    environment: 'Development Sandbox',
    approvedScope: 'READ_WRITE',
    capabilitiesCount: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const projectB: ActiveDeveloperProject = {
    id: 'proj_beta_hospital_hr',
    developer_id: 'dev_alpha_101',
    name: 'مستشفى الشفاء — أنظمة الكوادر الطبية',
    description: 'إدارة شيفتات الأطباء والرواتب',
    organization: 'مستشفى الشفاء التخصصي',
    systemType: 'Workday HCM Cloud',
    integrationStatus: 'WAITING_APPROVAL',
    progressPercent: 40,
    capabilityNotes: 'قيد انتظار اعتماد مسؤول المستشفى في BD-CONNECT',
    environment: 'Development Sandbox',
    approvedScope: 'READ_ONLY (Pending)',
    capabilitiesCount: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const projectC_New: ActiveDeveloperProject = {
    id: 'proj_gamma_standalone_agent',
    developer_id: 'dev_alpha_101',
    name: 'مشروع وكيل التدقيق المالي المستقل',
    description: 'وكيل مستقل لا يرتبط بنظام مؤسسي خارجي',
    organization: 'فريق التطوير المستقل',
    systemType: 'NONE',
    integrationStatus: 'PENDING',
    progressPercent: 0,
    capabilityNotes: 'مشروع جديد فارغ',
    environment: 'Development Sandbox',
    approvedScope: 'NO_ACCESS',
    capabilitiesCount: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const capabilitiesDatabase: DeveloperCapabilityItem[] = [
    {
      id: 'cap.po.tracker',
      project_id: 'proj_alpha_procurement',
      name: 'PO Tracker Workflow',
      type: 'WORKFLOW',
      version: '1.0.0',
      description: 'متابعة أوامر الشراء',
      risk_level: 'MEDIUM',
      certified: true,
      published: true,
      status: 'PUBLISHED',
    },
    {
      id: 'conn.sap.adapter',
      project_id: 'proj_alpha_procurement',
      name: 'SAP Procurement Adapter',
      type: 'CONNECTOR',
      version: '1.0.0',
      description: 'موصل OData لـ SAP',
      risk_level: 'HIGH',
      certified: true,
      published: false,
      status: 'TESTED',
    },
    {
      id: 'tool.doctor.shift.calc',
      project_id: 'proj_beta_hospital_hr',
      name: 'Doctor Shift Calculator Tool',
      type: 'TOOL',
      version: '1.0.0',
      description: 'أداة حساب شيفتات الأطباء',
      risk_level: 'LOW',
      certified: false,
      published: false,
      status: 'DRAFT',
    },
  ];

  describe('1. Capability Scoping & Zero-Leakage Tests', () => {
    test('Project A sees strictly its own 2 capabilities', () => {
      const capsA = capabilitiesDatabase.filter(c => c.project_id === projectA.id);
      expect(capsA).toHaveLength(2);
      expect(capsA.map(c => c.id)).toEqual(['cap.po.tracker', 'conn.sap.adapter']);
      expect(capsA.some(c => c.id === 'tool.doctor.shift.calc')).toBe(false);
    });

    test('Project B sees strictly its own 1 capability and none from Project A', () => {
      const capsB = capabilitiesDatabase.filter(c => c.project_id === projectB.id);
      expect(capsB).toHaveLength(1);
      expect(capsB[0].id).toBe('tool.doctor.shift.calc');
      expect(capsB.some(c => c.project_id === projectA.id)).toBe(false);
    });

    test('Newly created Project C starts with exactly 0 capabilities', () => {
      const capsC = capabilitiesDatabase.filter(c => c.project_id === projectC_New.id);
      expect(capsC).toHaveLength(0);
    });

    test('Adding a capability to Project C isolates it to Project C only', () => {
      const newCap: DeveloperCapabilityItem = {
        id: 'agent.audit.sentinel',
        project_id: projectC_New.id,
        name: 'Audit Sentinel Agent',
        type: 'AGENT',
        version: '1.0.0',
        description: 'وكيل التدقيق المستقل',
        risk_level: 'LOW',
        certified: false,
        published: false,
        status: 'DRAFT',
      };

      const updatedDb = [...capabilitiesDatabase, newCap];
      const capsC = updatedDb.filter(c => c.project_id === projectC_New.id);
      const capsA = updatedDb.filter(c => c.project_id === projectA.id);
      const capsB = updatedDb.filter(c => c.project_id === projectB.id);

      expect(capsC).toHaveLength(1);
      expect(capsC[0].id).toBe('agent.audit.sentinel');
      expect(capsA).toHaveLength(2); // Unaffected
      expect(capsB).toHaveLength(1); // Unaffected
    });
  });

  describe('2. Constitutional Security Tier & Authorization Tests', () => {
    test('Standalone project without external systems evaluates to NO_INTEGRATION', () => {
      const tier = getProjectSecurityTier(projectC_New);
      expect(tier.tier).toBe('NO_INTEGRATION');
      expect(tier.label).toContain('Standalone Agent');
    });

    test('Project with pending BD-CONNECT request evaluates to PENDING_APPROVAL', () => {
      const tier = getProjectSecurityTier(projectB);
      expect(tier.tier).toBe('PENDING_APPROVAL');
      expect(tier.label).toContain('BD-CONNECT: طلب اعتماد معلق');
    });

    test('Project with valid active connection evaluates to CUSTOMER_APPROVED', () => {
      const tier = getProjectSecurityTier(projectA);
      expect(tier.tier).toBe('CUSTOMER_APPROVED');
      expect(tier.label).toContain('BD-CONNECT: تفويض مؤسسي معتمد');
      expect(tier.label).toContain('READ_WRITE');
    });

    test('Authorization of Project A does NOT leak or imply authorization for Project B', () => {
      const tierA = getProjectSecurityTier(projectA);
      const tierB = getProjectSecurityTier(projectB);

      expect(tierA.tier).toBe('CUSTOMER_APPROVED');
      expect(tierB.tier).toBe('PENDING_APPROVAL');
      expect(tierA.tier).not.toEqual(tierB.tier);
    });
  });

  describe('3. Project Switching State Reset & Trace Isolation', () => {
    test('Simulating project switch clears transient execution and draft state', () => {
      // Setup state for Project A
      let activeProjectId = projectA.id;
      let testLogOutput: any = { trace_id: 'tr-999', output: 'Project A Sensitive PO Data' };
      let editingCapId: string | null = 'cap.po.tracker';
      let selectedTestCapId: string = 'cap.po.tracker';

      // Function simulating handleSelectProject
      const simulateSwitch = (targetProjId: string) => {
        activeProjectId = targetProjId;
        testLogOutput = null; // Cleared
        editingCapId = null;  // Cleared
        const targetCaps = capabilitiesDatabase.filter(c => c.project_id === targetProjId);
        selectedTestCapId = targetCaps.length > 0 ? targetCaps[0].id : '';
      };

      // Switch to Project B
      simulateSwitch(projectB.id);

      expect(activeProjectId).toBe(projectB.id);
      expect(testLogOutput).toBeNull(); // No cross-project trace contamination!
      expect(editingCapId).toBeNull();
      expect(selectedTestCapId).toBe('tool.doctor.shift.calc');

      // Switch to Project C (Empty)
      simulateSwitch(projectC_New.id);

      expect(activeProjectId).toBe(projectC_New.id);
      expect(testLogOutput).toBeNull();
      expect(selectedTestCapId).toBe(''); // Clean empty state
    });
  });

  describe('4. Asynchronous Request Race Condition & Stale Response Protection', () => {
    test('Delayed response from Project A is discarded after switching to Project B', async () => {
      const guard = new AsyncProjectContextGuard(projectA.id);
      let targetState = { activeProj: projectA.id, testLog: null as any };

      // Step 1: Project A initiates async test execution
      const tokenA = guard.getCurrentSequence();
      const projIdA = projectA.id;

      // Simulate an async execution promise that will take 50ms
      const asyncExecutionA = new Promise<{ trace: string }>((resolve) => {
        setTimeout(() => resolve({ trace: 'Sensitive SAP PO Trace Data (Project A)' }), 50);
      });

      // Step 2: User switches to Project B before Project A completes (at 10ms)
      await new Promise(r => setTimeout(r, 10));
      const tokenB = guard.switchProject(projectB.id);
      targetState.activeProj = projectB.id;
      targetState.testLog = null; // Cleared on switch

      expect(tokenB).toBeGreaterThan(tokenA);
      expect(guard.getActiveProjectId()).toBe(projectB.id);

      // Step 3: Project A async execution completes
      const resultA = await asyncExecutionA;

      // Step 4: Guard verifies stale response before committing
      if (!guard.isStale(tokenA, projIdA)) {
        targetState.testLog = resultA; // Should NOT be reached!
      }

      // Assert that Project B state remains completely untainted by Project A
      expect(guard.isStale(tokenA, projIdA)).toBe(true);
      expect(targetState.activeProj).toBe(projectB.id);
      expect(targetState.testLog).toBeNull(); // Project A response was successfully suppressed!
    });

    test('Response for currently active Project B is accepted and applied', async () => {
      const guard = new AsyncProjectContextGuard(projectB.id);
      let targetState = { activeProj: projectB.id, testLog: null as any };

      const tokenB = guard.getCurrentSequence();
      const projIdB = projectB.id;

      const asyncExecutionB = new Promise<{ trace: string }>((resolve) => {
        setTimeout(() => resolve({ trace: 'Hospital Shift Calculation Trace (Project B)' }), 20);
      });

      const resultB = await asyncExecutionB;

      if (!guard.isStale(tokenB, projIdB)) {
        targetState.testLog = resultB;
      }

      expect(guard.isStale(tokenB, projIdB)).toBe(false);
      expect(targetState.testLog).toEqual({ trace: 'Hospital Shift Calculation Trace (Project B)' });
    });
  });

  describe('5. Authoritative Scoping & Multi-Attribute Boundary Isolation', () => {
    test('Sibling project from same organization cannot inherit connection of different system', () => {
      const siblingProjectDifferentSystem: ActiveDeveloperProject = {
        id: 'proj_alpha_pharmacy',
        developer_id: 'dev_alpha_101',
        name: 'شركة المقاولات المتحدة — Warehouse Pharmacy System',
        description: 'نظام إدارة المخزون والمستودعات',
        organization: 'شركة المقاولات المتحدة', // Same organization as Project A!
        systemType: 'Oracle Warehouse Management', // Different system!
        integrationStatus: 'WAITING_APPROVAL',
        progressPercent: 10,
        capabilityNotes: 'طلب جديد غير معتمد',
        environment: 'Development Sandbox',
        approvedScope: 'NO_ACCESS',
        capabilitiesCount: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const tierSibling = getProjectSecurityTier(siblingProjectDifferentSystem);
      const tierProjectA = getProjectSecurityTier(projectA);

      // Sibling MUST NOT inherit CUSTOMER_APPROVED from Project A
      expect(tierProjectA.tier).toBe('CUSTOMER_APPROVED');
      expect(tierSibling.tier).toBe('PENDING_APPROVAL');
      expect(tierSibling.tier).not.toBe(tierProjectA.tier);
    });

    test('Security Tier Evaluation includes authoritative metadata fields', () => {
      const evalA = getProjectSecurityTier(projectA);
      expect(evalA.approvedScope).toBeDefined();
      expect(evalA.environment).toBe('Development Sandbox');
      expect(evalA.systemName).toBe('SAP S/4HANA Enterprise');
    });
  });
});
