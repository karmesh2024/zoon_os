/**
 * Zoon Enterprise AI OS v3.2 — Developer Platform & Studios Test Suite
 * Includes Constitutional Artifact Lifecycle, Version Immutability, Credential Decoupling, and Repository Tests
 *
 * File Path: src/tests/developer-platform/developer-platform.test.ts
 */

import { DeveloperPlatformService } from '../../core/developer-platform/developer-platform-service';
import { DeveloperPlatformContractSchema, validateArtifactLifecycleRecord } from '../../core/mother-core/constitutional-contracts';

describe('Zoon Developer Platform E2 & Studios Test Suite (V3.2 Constitutional Specification)', () => {
  beforeEach(() => {
    DeveloperPlatformService.init();
  });

  test('1. Should list default seed agents and allow saving a new agent in Agent Studio', () => {
    const initialAgents = DeveloperPlatformService.listAgents();
    expect(initialAgents.length).toBeGreaterThan(0);

    const newAgent = DeveloperPlatformService.saveAgent({
      agent_id: 'ag-unit-test-bot',
      name: 'وكيل التدقيق البرمجي',
      description: 'وكيل اختبار الوحدة في منصة المطورين',
      model_id: 'zoon.auto',
      system_prompt: 'أنت وكيل متخصص في التدقيق اللحظي...',
      skills: ['sk-invoice-parse'],
      tools: ['tool-pdf-parser'],
      temperature: 0.1,
    });

    expect(newAgent.agent_id).toBe('ag-unit-test-bot');
    const updatedAgents = DeveloperPlatformService.listAgents();
    expect(updatedAgents.some((a) => a.agent_id === 'ag-unit-test-bot')).toBe(true);
  });

  test('2. Should allow creating workflows in Workflow Studio', () => {
    const newWorkflow = DeveloperPlatformService.saveWorkflow({
      workflow_id: 'wf-unit-test-flow',
      name: 'مسار معالجة البيانات اللحظية',
      description: 'اختبار انشاء المسار التكيفي',
      topology: 'SEQUENTIAL',
      steps: [
        { step_id: 'step-1', name: 'الاستخلاص', action_type: 'TOOL_CALL' },
        { step_id: 'step-2', name: 'التنفيذ', agent_id: 'ag-unit-test-bot', action_type: 'AGENT_EXECUTE' },
      ],
    });

    expect(newWorkflow.topology).toBe('SEQUENTIAL');
    expect(newWorkflow.steps.length).toBe(2);
  });

  test('3. Should update BYOK API Keys for model providers correctly', () => {
    const updatedByok = DeveloperPlatformService.updateByokApiKey('openai', 'sk-proj-test123456789key');
    expect(updatedByok.is_configured).toBe(true);
    expect(updatedByok.api_key_masked).toContain('sk-proj');
  });

  test('4. Should export an agent package signed with Ed25519 signature & SHA256 checksum', async () => {
    const pkg = await DeveloperPlatformService.exportAgentPackage({
      agentId: 'ag-procurement-auditor',
      packageName: 'Zoon Enterprise Procurement Package',
      version: '1.2.0',
    });

    expect(pkg.package_id).toBeDefined();
    // Real SHA-256 is 64 hex chars (no Math.random prefix)
    expect(pkg.sha256_hash.length).toBe(64);
    expect(pkg.sha256_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(pkg.manifest_json).toContain('target_zoon_runtime');
  });

  test('5. Should generate a DeveloperPlatformContract payload compliant with Zod Schema', () => {
    const contract = DeveloperPlatformService.getDeveloperPlatformContract();
    const res = DeveloperPlatformContractSchema.safeParse(contract);
    expect(res.success).toBe(true);
    expect(contract.developer_id).toBe('dev_alpha_101');
    expect(contract.exported_packages.length).toBeGreaterThan(0);
  });

  test('6. Should enforce Version Immutability when attempting to re-export an existing SIGNED artifact', async () => {
    // Export version 2.0.0
    await DeveloperPlatformService.exportAgentPackage({
      agentId: 'ag-procurement-auditor',
      packageName: 'Immutable Test Product',
      version: '2.0.0',
    });

    // Re-exporting the EXACT same version 2.0.0 MUST throw Version Immutability Violation error
    await expect(
      DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-procurement-auditor',
        packageName: 'Immutable Test Product Mutated',
        version: '2.0.0',
      })
    ).rejects.toThrow(/Version Immutability Violation/);

    // Exporting with bumped SemVer 2.0.1 MUST succeed
    const bumpedPkg = await DeveloperPlatformService.exportAgentPackage({
      agentId: 'ag-procurement-auditor',
      packageName: 'Immutable Test Product Bumped',
      version: '2.0.1',
    });
    expect(bumpedPkg.version).toBe('2.0.1');
  });

  test('7. Should ensure zero credential leakage in exported artifact manifests (BYOK Leakage Test)', async () => {
    DeveloperPlatformService.updateByokApiKey('openai', 'sk-proj-CONFIDENTIAL_KEY_999');
    const pkg = await DeveloperPlatformService.exportAgentPackage({
      agentId: 'ag-procurement-auditor',
      packageName: 'Credential Leakage Test Package',
      version: '3.0.0',
    });

    // Manifest JSON and YAML MUST NOT contain raw secrets or API keys
    expect(pkg.manifest_json).not.toContain('CONFIDENTIAL_KEY_999');
    expect(pkg.manifest_json).not.toContain('sk-proj');
    expect(pkg.agent_definition_yml).not.toContain('CONFIDENTIAL_KEY_999');
    expect(pkg.manifest_json).toContain('model_policy');
  });

  test('8. Should record ArtifactLifecycleRecord with Dual Signature Trust Chain', async () => {
    await DeveloperPlatformService.exportAgentPackage({
      agentId: 'ag-procurement-auditor',
      packageName: 'Dual Signature Trust Package',
      version: '4.0.0',
    });

    const records = DeveloperPlatformService.listArtifactLifecycleRecords();
    const targetRec = records.find((r) => r.version === '4.0.0');
    expect(targetRec).toBeDefined();

    if (targetRec) {
      expect(targetRec.artifact_state).toBe('SIGNED');
      expect(targetRec.developer_signature.algorithm).toBe('Ed25519');
      expect(targetRec.mother_core_cert).toBeDefined();
      expect(targetRec.mother_core_cert?.signature).toContain('mc_dist_cert_');
      // Validate real SHA-256 content hash (64 hex chars)
      expect(targetRec.content_sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(targetRec.validation_evidence).toContain('ENTITLEMENT_GATE_CLEARED');

      const valResult = validateArtifactLifecycleRecord(targetRec);
      expect(valResult.success).toBe(true);
    }
  });

  test('9. Should list developer projects from LocalDeveloperRepository', async () => {
    const projects = await DeveloperPlatformService.listProjects();
    expect(projects.length).toBeGreaterThan(0);
    expect(projects[0].environment).toBe('DEV');
  });
});
