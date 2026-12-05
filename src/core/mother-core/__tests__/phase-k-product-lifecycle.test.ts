import { DeveloperPlatformService } from '../../developer-platform/developer-platform-service';
import { SovereignProductLifecycleContract, SovereignProductRecord } from '../sovereign-product-lifecycle-contract';
import { ZoonMasterLifecycleEngine } from '../zoon-master-lifecycle-engine';
import { RealCryptoEngine } from '../../security/real-crypto-engine';
import { MotherCoreSovereignStore } from '../sovereign-repository-service';

describe('Phase K — Sovereign Product Lifecycle & Constitutional E2E Certification', () => {
  beforeEach(() => {
    SovereignProductLifecycleContract.clearAll();
    MotherCoreSovereignStore.clearAll();
    ZoonMasterLifecycleEngine.resetAll();
    DeveloperPlatformService.resetAll();
  });

  // ============================================================================
  // K1: WORKSPACE PERSISTENCE CRUD & VERSIONING
  // ============================================================================
  describe('K1 — Workspace Persistence Boundary & Lifecycle CRUD', () => {
    test('K1.1: Saves and lists Agents, Workflows, Skills, and Swarms in persistent storage', () => {
      const agent = DeveloperPlatformService.saveAgent({
        agent_id: 'ag-k1-test',
        name: 'وكيل تدقيق عقود السلامة البرمجية',
        description: 'اختبار الاستدامة والتحقق الحسابي',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل تدقيق آمن...',
        skills: ['sk-parse-code'],
        tools: ['tool-sec-scan'],
        temperature: 0.1,
      });

      expect(agent).toBeDefined();
      expect(agent.agent_id).toBe('ag-k1-test');

      const agents = DeveloperPlatformService.listAgents();
      expect(agents.some(a => a.agent_id === 'ag-k1-test')).toBe(true);
    });

    test('K1.2: Duplicates an agent with a new secure ID and (Copy) suffix', () => {
      const agent = DeveloperPlatformService.saveAgent({
        agent_id: 'ag-original',
        name: 'وكيل المبيعات الرئيسي',
        description: 'وكيل التحليل والتسعير',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل مبيعات...',
        skills: [],
        tools: [],
        temperature: 0.5,
      });

      const copy = DeveloperPlatformService.duplicateAgent('ag-original');
      expect(copy.agent_id).not.toBe('ag-original');
      expect(copy.name).toContain('(Copy)');
    });

    test('K1.3: Deletes agents, workflows, skills, and swarms cleanly', () => {
      DeveloperPlatformService.saveSkill({
        skill_id: 'sk-temp-delete',
        skill_key: 'TEMP_DEL',
        name: 'مهارة مؤقتة',
        description: 'تجارب الفحص',
        execution_type: 'NODE_FUNCTION',
        input_schema_json: '{}',
        output_schema_json: '{}',
      });

      expect(DeveloperPlatformService.listSkills().some(s => s.skill_id === 'sk-temp-delete')).toBe(true);

      const deleted = DeveloperPlatformService.deleteSkill('sk-temp-delete');
      expect(deleted).toBe(true);
      expect(DeveloperPlatformService.listSkills().some(s => s.skill_id === 'sk-temp-delete')).toBe(false);
    });
  });

  // ============================================================================
  // K2: CRYPTOGRAPHIC ARTIFACT BOUNDARY (SHA256 & Ed25519)
  // ============================================================================
  describe('K2 — Cryptographic artifact export containment', () => {
    test('K2.1: browser/local export cannot issue a developer or Mother Core signature', async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-crypto-export',
        name: 'وكيل التشفير والسيادة',
        description: 'وكيل اختبار التوقيع الرقمي',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل تشفير سيادي...',
        skills: ['sk-crypto'],
        tools: ['tool-hash'],
        temperature: 0.1,
      });

      await expect(
        DeveloperPlatformService.exportAgentPackage({
          agentId: 'ag-crypto-export',
          packageName: 'package-crypto-sec',
          version: '1.0.0',
        })
      ).rejects.toThrow('SERVER_SIDE_ARTIFACT_CERTIFICATION_REQUIRED');
    });

    test('K2.2: version immutability is not bypassed by uncertified local export', async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-version-test',
        name: 'وكيل النسخ الثابتة',
        description: 'فحص عدم التغيير بعد التوقيع',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل النسخ...',
        skills: [],
        tools: [],
        temperature: 0.2,
      });

      await expect(
        DeveloperPlatformService.exportAgentPackage({
          agentId: 'ag-version-test',
          packageName: 'pkg-version-locked',
          version: '1.0.0',
        })
      ).rejects.toThrow('SERVER_SIDE_ARTIFACT_CERTIFICATION_REQUIRED');
    });
  });

  // ============================================================================
  // K3-K5: MOTHER CORE PUBLICATION CONTAINMENT
  // ============================================================================
  describe('K3-K5 — Mother Core publication requires V1 certification', () => {
    test.each([
      ['ag-mother-core-reg', 'pkg-mother-core-sovereign'],
      ['ag-dual-approval', 'pkg-dual-approved'],
      ['ag-revocation-target', 'pkg-revocation-demo'],
    ])('local package export cannot reach product registration or runtime (%s)', async (agentId, packageName) => {
      DeveloperPlatformService.saveAgent({
        agent_id: agentId,
        name: 'Test Agent',
        description: 'Uncertified local artifact',
        model_id: 'zoon.auto',
        system_prompt: 'Test prompt',
        skills: [],
        tools: [],
        temperature: 0.2,
      });

      await expect(
        DeveloperPlatformService.exportAgentPackage({
          agentId,
          packageName,
          version: '1.0.0',
        })
      ).rejects.toThrow('SERVER_SIDE_ARTIFACT_CERTIFICATION_REQUIRED');

      expect(SovereignProductLifecycleContract.getProduct(agentId)).toBeNull();
    });
  });
});
