/**
 * Zoon Enterprise AI OS — M2 Developer Platform Persistence Test Suite
 *
 * الاختبارات الدستورية الصارمة للمرحلة M2:
 *  - M2-01: Persistent Dev Artifact Save & Retrieval (Project, Agent, Workflow, Swarm with SHA-256 validation)
 *  - M2-02: Constitutional Tenant Isolation Check (Assertion that customer_tenant_id IS NULL across all dev records)
 *  - M2-03: Fail-Closed Boundary Enforcement on Save (Attempting save under suspended license/disabled feature throws EntitlementEnforcementError)
 *  - M2-04: Canonical Artifact Export with Hash & Sovereign Signature (sha256 calculation & signature storage)
 *
 * File Path: src/tests/mother-core/m2-developer-platform-persistence.test.ts
 */

import {
  EntitlementEnforcementBoundary,
  EntitlementEnforcementError,
} from '@/core/mother-core/entitlement-enforcement-boundary';
import { developerService, developerPlatformPersistenceService } from '@/services/mother-core';

describe('M2 — Developer Platform Persistence & Artifact Boundary Test Suite', () => {
  const TEST_DEV_ID = 'dev_alpha_101';
  const TEST_LIC_ID = 'lic-alpha-2026-001';
  let testProjectId: string;

  const ensureActiveDevState = async () => {
    const dev = await developerService.getById(TEST_DEV_ID);
    if (!dev) return;
    if (dev.status !== 'ACTIVE') {
      await developerService.updateStatus(TEST_DEV_ID, 'ACTIVE', 'Re-activating developer for M2 tests');
    }
    for (const lic of dev.mc_developer_licenses || []) {
      if (lic.status !== 'ACTIVE') {
        await developerService.updateLicenseStatus(lic.license_id, TEST_DEV_ID, 'ACTIVE', 'Re-activating license for M2 tests');
      }
      for (const grant of lic.mc_entitlement_grants || []) {
        if (!grant.is_enabled) {
          await developerService.toggleEntitlement(grant.entitlement_id, lic.license_id, grant.feature_key, true);
        }
      }
    }
  };

  beforeAll(async () => {
    await ensureActiveDevState();
    const proj = await developerPlatformPersistenceService.createProject(
      TEST_DEV_ID,
      'M2 Sovereign Test Project',
      'Dedicated project container for M2 Developer Persistence validation'
    );
    testProjectId = proj.project_id;
  });

  beforeEach(async () => {
    await ensureActiveDevState();
  });

  afterEach(async () => {
    await ensureActiveDevState();
  });


  test('M2-01: Persistent Dev Artifact Save & Retrieval (Agent, Workflow, Swarm with Hash validation)', async () => {
    // 1. حفظ Agent جديد في Supabase
    const agentDef = { role: 'Autonomous Analyst', model: 'zoon-reasoning-v1', tools: ['sql_query', 'document_parse'] };
    const savedAgent = await developerPlatformPersistenceService.saveAgent(TEST_DEV_ID, testProjectId, {
      agent_name: 'Analyst Agent Alpha',
      definition: agentDef,
      version: '1.0.0',
    });

    expect(savedAgent.agent_id).toBeDefined();
    expect(savedAgent.agent_name).toBe('Analyst Agent Alpha');
    expect(savedAgent.definition_hash).toHaveLength(64); // SHA-256 Hash Length

    // 2. حفظ Workflow في Supabase
    const wfDef = { nodes: [{ id: 'step_1', action: 'ingest' }], edges: [] };
    const savedWf = await developerPlatformPersistenceService.saveWorkflow(TEST_DEV_ID, testProjectId, {
      workflow_name: 'Data Pipeline Workflow',
      definition: wfDef,
      version: '1.1.0',
    });

    expect(savedWf.workflow_id).toBeDefined();
    expect(savedWf.workflow_name).toBe('Data Pipeline Workflow');
    expect(savedWf.definition_hash).toHaveLength(64);

    // 3. حفظ Swarm في Supabase
    const swarmDef = { strategy: 'Hierarchical', agents: [savedAgent.agent_id] };
    const savedSwarm = await developerPlatformPersistenceService.saveSwarm(TEST_DEV_ID, testProjectId, {
      swarm_name: 'Swarm Cluster 1',
      definition: swarmDef,
      version: '2.0.0',
    });

    expect(savedSwarm.swarm_id).toBeDefined();
    expect(savedSwarm.swarm_name).toBe('Swarm Cluster 1');
    expect(savedSwarm.definition_hash).toHaveLength(64);

    // 4. استعادة الوكلاء التابعين للمشروع والتأكد من مطابقة الـ Hash
    const fetchedAgents = await developerPlatformPersistenceService.getAgentsByProject(testProjectId);
    const target = fetchedAgents.find((a) => a.agent_id === savedAgent.agent_id);
    expect(target).toBeDefined();
    expect(target?.definition_hash).toBe(savedAgent.definition_hash);
  });

  test('M2-02: Constitutional Tenant Isolation Check (customer_tenant_id IS NULL)', async () => {
    // جلب كافة الوكلاء للمشروع والتأكد المباشر من أن customer_tenant_id محجوز كـ null دائماً لضمان عزل التطوير
    const agents = await developerPlatformPersistenceService.getAgentsByProject(testProjectId);
    expect(agents.length).toBeGreaterThan(0);

    for (const agent of agents) {
      expect(agent.customer_tenant_id).toBeNull();
      expect(agent.developer_id).toBe(TEST_DEV_ID);
    }
  });

  test('M2-03: Fail-Closed Boundary Enforcement on Save (Throws EntitlementEnforcementError when entitlement is DISABLED)', async () => {
    const dev = await developerService.getById(TEST_DEV_ID);
    const lic = dev?.mc_developer_licenses?.[0];
    const agentEnt = lic?.mc_entitlement_grants?.find((g) => g.feature_key === 'AGENT_ENGINE');

    expect(agentEnt).toBeDefined();

    // 1. تعطيل استحقاق AGENT_ENGINE في Supabase
    await developerService.toggleEntitlement(agentEnt!.entitlement_id, TEST_LIC_ID, 'AGENT_ENGINE', false);

    // 2. محاولة حفظ وكيل بعد تعطيل الاستحقاق -> يجب أن يرمي EntitlementEnforcementError فوراً ويفشل الخزن
    await expect(
      developerPlatformPersistenceService.saveAgent(TEST_DEV_ID, testProjectId, {
        agent_name: 'Unauthorized Agent',
        definition: { role: 'Bypasser' },
      })
    ).rejects.toThrow(EntitlementEnforcementError);
  });

  test('M2-04: Canonical Artifact Export with Hash & Sovereign Signature', async () => {
    const manifest = {
      bundle_name: 'Enterprise Financial Suite',
      version: '1.0.0-PROD',
      components: {
        agents: 2,
        workflows: 1,
        swarms: 1,
      },
    };

    // تصدير حزمة المطور المعتمدة
    const exportedArtifact = await developerPlatformPersistenceService.exportCanonicalArtifact(
      TEST_DEV_ID,
      testProjectId,
      {
        name: 'Enterprise Financial Suite Bundle',
        artifact_type: 'CAPABILITY_PACK',
        manifest: manifest,
        artifact_version: '1.0.0-PROD',
      }
    );


    expect(exportedArtifact.export_id).toBeDefined();
    expect(exportedArtifact.artifact_urn).toContain('urn:zoon:artifact:dev_alpha_101');
    expect(exportedArtifact.content_sha256).toHaveLength(64);
    expect(exportedArtifact.dev_sig_value).toBeDefined();
    expect(exportedArtifact.dev_sig_value.length).toBeGreaterThan(20);
    expect(exportedArtifact.manifest_payload).toEqual(manifest);
  });
});
