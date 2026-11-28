/**
 * Zoon Enterprise AI OS — UX-01D Acceptance Test Suite
 * Overview & Project Command Center Transformation
 *
 * Verifies the 12 required operational scenarios:
 * 1. New empty project
 * 2. Multiple integrations in one project (N:M model)
 * 3. Multiple capabilities in one project
 * 4. One agent using multiple integrations
 * 5. Pending customer approval (Blocker)
 * 6. Revoked customer approval (Blocker)
 * 7. Sandbox success without Production authorization (Constitutional separation)
 * 8. Missing capability gap (e.g. CG-1042)
 * 9. Tests passed with release checks incomplete
 * 10. Switching projects while Overview requests are pending (Async isolation)
 * 11. Unavailable or incomplete source data
 * 12. Context reload and deterministic restoration
 *
 * File Path: src/tests/developer-workspace/overview-command-center.test.ts
 */

import {
  ActiveDeveloperProject,
  DeveloperCapabilityItem,
  getProjectSecurityTier,
  AsyncProjectContextGuard,
} from '../../domains/developer-platform/project-context-governance';
import {
  calculateProjectHealth,
  evaluateNextBestAction,
  deriveProjectWorkstreams,
  deriveRecentActivity,
} from '../../domains/developer-platform/overview-governance';

describe('UX-01D: Overview & Project Command Center Transformation Acceptance Suite', () => {
  // Baseline Mock Projects
  const emptyProject: ActiveDeveloperProject = {
    id: 'proj_new_empty',
    developer_id: 'dev_101',
    name: 'مشروع وكيل جديد فارغ',
    description: 'مشروع حديث الإنشاء لا يحتوي على تكاملات أو قدرات',
    organization: 'شركة التأسيس الحديثة',
    systemType: 'NONE',
    integrationStatus: 'PENDING',
    progressPercent: 0,
    capabilityNotes: 'لا توجد قدرات مبنية',
    environment: 'Development Sandbox',
    approvedScope: 'NO_ACCESS',
    capabilitiesCount: 0,
    created_at: new Date('2026-11-01T10:00:00Z').toISOString(),
    updated_at: new Date('2026-11-01T10:00:00Z').toISOString(),
  };

  const projectWithMultipleIntegrations: ActiveDeveloperProject = {
    id: 'proj_enterprise_multi_system',
    developer_id: 'dev_101',
    name: 'مجموعة الفطيم القابضة — Multi-ERP Hub',
    description: 'تكامل متعدد الأنظمة يربط SAP و Workday و PostgreSQL',
    organization: 'مجموعة الفطيم القابضة',
    systemType: 'SAP S/4HANA & Workday HCM',
    integrationStatus: 'CONNECTED',
    progressPercent: 90,
    capabilityNotes: 'ربط متعدد الأنظمة',
    environment: 'Development Sandbox',
    approvedScope: 'READ_WRITE',
    capabilitiesCount: 4,
    created_at: new Date('2026-10-15T08:00:00Z').toISOString(),
    updated_at: new Date('2026-11-10T12:00:00Z').toISOString(),
  };

  const projectPendingApproval: ActiveDeveloperProject = {
    id: 'proj_hospital_hr_pending',
    developer_id: 'dev_101',
    name: 'مستشفى الشفاء — أنظمة الكوادر الطبية',
    description: 'ربط نظام العمليات والرواتب الطبية',
    organization: 'مستشفى الشفاء التخصصي',
    systemType: 'Workday HCM Cloud',
    integrationStatus: 'WAITING_APPROVAL',
    progressPercent: 40,
    capabilityNotes: 'طلب الاعتماد معلق في BD-CONNECT',
    environment: 'Development Sandbox',
    approvedScope: 'READ_ONLY (Pending)',
    capabilitiesCount: 1,
    created_at: new Date('2026-11-05T09:00:00Z').toISOString(),
    updated_at: new Date('2026-11-05T09:00:00Z').toISOString(),
  };

  const projectRevoked: ActiveDeveloperProject = {
    id: 'proj_logistics_revoked',
    developer_id: 'dev_101',
    name: 'شركة النقل السريع — تتبع الشحنات',
    description: 'مشروع تم سحب تفويضه من قبل أمن المنظمة',
    organization: 'شركة النقل السريع',
    systemType: 'Oracle TMS',
    integrationStatus: 'WAITING_APPROVAL',
    progressPercent: 20,
    capabilityNotes: 'تم سحب الصلاحيات',
    environment: 'Development Sandbox',
    approvedScope: 'NO_ACCESS',
    capabilitiesCount: 2,
    created_at: new Date('2026-09-01T10:00:00Z').toISOString(),
    updated_at: new Date('2026-10-01T10:00:00Z').toISOString(),
  };

  // Test 1: New Empty Project
  test('Scenario 1: New empty project displays NOT_CONFIGURED health and recommends setup', () => {
    const health = calculateProjectHealth(emptyProject, []);
    const nextAction = evaluateNextBestAction(emptyProject, []);
    const workstreams = deriveProjectWorkstreams(emptyProject, []);

    expect(health.find(h => h.id === 'capability_readiness')?.status).toBe('NOT_CONFIGURED');
    expect(health.find(h => h.id === 'integration_connectivity')?.status).toBe('NOT_CONFIGURED');
    expect(nextAction.id).toBe('action_setup_integration');
    expect(nextAction.targetPillar).toBe('INTEGRATION');
    expect(nextAction.blocking).toBe(false);
    expect(workstreams.every(w => w.count === 0)).toBe(true);
  });

  // Test 2: Multiple Integrations in One Project
  test('Scenario 2: Project with multi-system integrations represents workstream without 1:1 restriction', () => {
    const caps: DeveloperCapabilityItem[] = [
      {
        id: 'conn.sap',
        project_id: projectWithMultipleIntegrations.id,
        name: 'SAP S/4HANA OData Connector',
        type: 'CONNECTOR',
        version: '1.0.0',
        description: 'موصل SAP',
        risk_level: 'HIGH',
        certified: true,
        published: true,
        status: 'PUBLISHED',
      },
      {
        id: 'conn.workday',
        project_id: projectWithMultipleIntegrations.id,
        name: 'Workday HR REST Connector',
        type: 'CONNECTOR',
        version: '1.2.0',
        description: 'موصل Workday',
        risk_level: 'MEDIUM',
        certified: true,
        published: true,
        status: 'PUBLISHED',
      },
    ];

    const workstreams = deriveProjectWorkstreams(projectWithMultipleIntegrations, caps);
    const capStream = workstreams.find(w => w.type === 'CAPABILITIES');
    expect(capStream?.count).toBe(2);
    expect(capStream?.items.map(i => i.name)).toContain('SAP S/4HANA OData Connector');
    expect(capStream?.items.map(i => i.name)).toContain('Workday HR REST Connector');
  });

  // Test 3: Multiple Capabilities in One Project
  test('Scenario 3: Project with multiple capabilities summarizes health readiness across all items', () => {
    const caps: DeveloperCapabilityItem[] = [
      {
        id: 'tool.tax',
        project_id: projectWithMultipleIntegrations.id,
        name: 'VAT Tax Calculator',
        type: 'TOOL',
        version: '1.0.0',
        description: 'أداة حساب الضريبة',
        risk_level: 'LOW',
        certified: true,
        published: true,
        status: 'PUBLISHED',
      },
      {
        id: 'skill.audit',
        project_id: projectWithMultipleIntegrations.id,
        name: 'Invoice Audit Skill',
        type: 'SKILL',
        version: '2.0.0',
        description: 'مهارة تدقيق الفواتير',
        risk_level: 'LOW',
        certified: false,
        published: false,
        status: 'TESTED',
      },
    ];

    const health = calculateProjectHealth(projectWithMultipleIntegrations, caps);
    const capHealth = health.find(h => h.id === 'capability_readiness');
    expect(capHealth?.label).toContain('1/2 معتمدة');
    expect(capHealth?.status).toBe('WARNING'); // Because 1 is still uncertified
  });

  // Test 4: One Agent Using Multiple Integrations
  test('Scenario 4: One Agent can orchestrate multiple integrations independently', () => {
    const multiSystemAgent: DeveloperCapabilityItem = {
      id: 'agent.procurement.master',
      project_id: projectWithMultipleIntegrations.id,
      name: 'Omni-Enterprise Procurement Agent',
      type: 'AGENT',
      version: '1.0.0',
      description: 'وكيل المشتريات الموحد الذي يخاطب SAP و Workday معاً',
      risk_level: 'HIGH',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      type_config: {
        integrations: ['SAP_S4HANA', 'WORKDAY_HCM'],
        skills: ['skill.audit'],
      },
    };

    const workstreams = deriveProjectWorkstreams(projectWithMultipleIntegrations, [multiSystemAgent]);
    const agentStream = workstreams.find(w => w.type === 'AGENTS');
    expect(agentStream?.count).toBe(1);
    expect(agentStream?.status).toBe('ACTIVE');
    expect(agentStream?.items[0].name).toBe('Omni-Enterprise Procurement Agent');
  });

  // Test 5: Pending Customer Approval (BLOCKER)
  test('Scenario 5: Pending customer approval produces a BLOCKER recommendation pointing to BD-CONNECT', () => {
    const nextAction = evaluateNextBestAction(projectPendingApproval, []);
    const health = calculateProjectHealth(projectPendingApproval, []);

    expect(nextAction.priority).toBe('BLOCKER');
    expect(nextAction.blocking).toBe(true);
    expect(nextAction.id).toBe('action_await_approval');
    expect(nextAction.targetPillar).toBe('INTEGRATION');
    expect(nextAction.targetSubTab).toBe('CONNECTIONS');

    const authHealth = health.find(h => h.id === 'customer_authorization');
    expect(authHealth?.status).toBe('WARNING');
    expect(authHealth?.isProductionReady).toBe(false);
  });

  // Test 6: Revoked Approval (BLOCKER)
  test('Scenario 6: Revoked authorization halts progression and flags security blocker', () => {
    const revokedSecTier = {
      tier: 'REVOKED' as const,
      label: '🚫 BD-CONNECT: تم سحب أو رفض التفويض',
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      description: 'تم سحب الصلاحيات لحماية بيانات المؤسسة',
    };

    const nextAction = evaluateNextBestAction(projectRevoked, [], revokedSecTier);
    const health = calculateProjectHealth(projectRevoked, [], revokedSecTier);

    expect(nextAction.priority).toBe('BLOCKER');
    expect(nextAction.blocking).toBe(true);
    expect(nextAction.id).toBe('action_resolve_revoked');

    const authHealth = health.find(h => h.id === 'customer_authorization');
    expect(authHealth?.status).toBe('BLOCKED');
    expect(authHealth?.isProductionReady).toBe(false);
  });

  // Test 7: Sandbox Success without Production Authorization
  test('Scenario 7: Successful sandbox test does NOT infer Production readiness without customer authorization', () => {
    const sandboxTestedProject: ActiveDeveloperProject = {
      ...projectPendingApproval,
      integrationStatus: 'WAITING_APPROVAL', // Technical connection exists in Sandbox, but NOT approved
    };

    const testedCap: DeveloperCapabilityItem = {
      id: 'tool.shift.calc',
      project_id: sandboxTestedProject.id,
      name: 'Shift Calculator',
      type: 'TOOL',
      version: '1.0.0',
      description: 'أداة',
      risk_level: 'LOW',
      certified: true,
      published: false,
      status: 'TESTED',
    };

    const health = calculateProjectHealth(sandboxTestedProject, [testedCap]);
    const testHealth = health.find(h => h.id === 'test_lab_status');
    const authHealth = health.find(h => h.id === 'customer_authorization');

    // Test lab passes in sandbox...
    expect(testHealth?.status).toBe('READY');
    expect(testHealth?.isSandboxOnly).toBe(true);

    // ...but customer authorization remains unauthorized for Production!
    expect(authHealth?.isProductionReady).toBe(false);
    expect(authHealth?.status).toBe('WARNING');
  });

  // Test 8: Missing Capability Gap (CG-1042)
  test('Scenario 8: Explicit capability gap (CG-1042) triggers targeted recommendation to build it', () => {
    const projectWithGap: ActiveDeveloperProject = {
      ...projectWithMultipleIntegrations,
      integrationStatus: 'CONNECTED',
    };

    const nextAction = evaluateNextBestAction(projectWithGap, [], undefined, ['CG-1042']);
    expect(nextAction.id).toBe('action_address_capability_gap');
    expect(nextAction.title).toContain('CG-1042');
    expect(nextAction.targetPillar).toBe('BUILD_STUDIO');
    expect(nextAction.targetSubTab).toBe('WIZARD_B');
  });

  // Test 9: Tests Passed with Release Checks Incomplete
  test('Scenario 9: Tested capabilities awaiting certification recommend Certification Pipeline', () => {
    const testedOnlyCap: DeveloperCapabilityItem = {
      id: 'conn.adapter',
      project_id: projectWithMultipleIntegrations.id,
      name: 'Tested Adapter',
      type: 'CONNECTOR',
      version: '1.0.0',
      description: 'موصل',
      risk_level: 'MEDIUM',
      certified: false, // Not yet certified!
      published: false,
      status: 'TESTED',
    };

    const nextAction = evaluateNextBestAction(projectWithMultipleIntegrations, [testedOnlyCap]);
    expect(nextAction.id).toBe('action_certify_capabilities');
    expect(nextAction.targetPillar).toBe('TEST_RELEASE');
    expect(nextAction.targetSubTab).toBe('CERTIFICATION');
  });

  // Test 10: Switching Projects while Overview Requests are Pending (Async Isolation)
  test('Scenario 10: Switching projects invalidates and discards in-flight Overview async responses', async () => {
    const guard = new AsyncProjectContextGuard(projectWithMultipleIntegrations.id);
    let renderedOverviewData = { projectId: projectWithMultipleIntegrations.id, stats: { items: 10 } };

    // Step 1: Project A launches slow async Overview stats refresh
    const tokenA = guard.getCurrentSequence();
    const projIdA = projectWithMultipleIntegrations.id;
    const slowRefreshPromise = new Promise<{ items: number }>((resolve) => {
      setTimeout(() => resolve({ items: 9999 }), 40);
    });

    // Step 2: User switches to Project B before Project A completes (at 10ms)
    await new Promise(r => setTimeout(r, 10));
    guard.switchProject(emptyProject.id);
    renderedOverviewData.projectId = emptyProject.id;
    renderedOverviewData.stats = { items: 0 }; // Initialized clean for empty project

    // Step 3: Project A response arrives
    const delayedResult = await slowRefreshPromise;

    // Step 4: Apply stale guard
    if (!guard.isStale(tokenA, projIdA)) {
      renderedOverviewData.stats = delayedResult; // Must NOT execute!
    }

    expect(guard.isStale(tokenA, projIdA)).toBe(true);
    expect(renderedOverviewData.projectId).toBe(emptyProject.id);
    expect(renderedOverviewData.stats.items).toBe(0); // Kept pure!
  });

  // Test 11: Unavailable Data Sources (Explicit Fallback)
  test('Scenario 11: Missing or partial data sources render explicit empty/unconfigured states rather than guessing', () => {
    const projectWithNullFields: ActiveDeveloperProject = {
      id: 'proj_incomplete_data',
      developer_id: 'dev_101',
      name: 'مشروع بيانات غير مكتملة',
      description: '',
      organization: '',
      systemType: '',
      integrationStatus: 'PENDING',
      progressPercent: 0,
      capabilityNotes: '',
      environment: 'Development Sandbox',
      approvedScope: '',
      capabilitiesCount: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const health = calculateProjectHealth(projectWithNullFields, []);
    expect(health.find(h => h.id === 'integration_connectivity')?.status).toBe('NOT_CONFIGURED');
    expect(health.find(h => h.id === 'customer_authorization')?.status).toBe('NOT_CONFIGURED');
    expect(health.find(h => h.id === 'agent_workflow_readiness')?.status).toBe('NOT_CONFIGURED');
  });

  // Test 12: Reload and Deterministic Context Restoration
  test('Scenario 12: Reloading active project restores identical health and recommendation deterministically', () => {
    const healthRun1 = calculateProjectHealth(projectWithMultipleIntegrations, []);
    const actionRun1 = evaluateNextBestAction(projectWithMultipleIntegrations, []);

    // Simulate reload with same input state
    const healthRun2 = calculateProjectHealth({ ...projectWithMultipleIntegrations }, []);
    const actionRun2 = evaluateNextBestAction({ ...projectWithMultipleIntegrations }, []);

    expect(healthRun1).toEqual(healthRun2);
    expect(actionRun1).toEqual(actionRun2);
  });
});
