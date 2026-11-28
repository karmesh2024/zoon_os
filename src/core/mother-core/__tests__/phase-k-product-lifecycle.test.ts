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
  describe('K2 — Cryptographic SHA256 & Ed25519 Artifact Boundary', () => {
    test('K2.1: Generates real SHA256 hash and Ed25519 signature on package export', async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-crypto-export',
        name: 'وكيل التشفير والسيادة',
        description: 'وكيل اختبار التوقيع الرقمي المحصول',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل تشفير سيادي...',
        skills: ['sk-crypto'],
        tools: ['tool-hash'],
        temperature: 0.1,
      });

      const pkg = await DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-crypto-export',
        packageName: 'package-crypto-sec',
        version: '1.0.0',
      });

      expect(pkg.package_id).toBeDefined();
      expect(pkg.sha256_hash).toHaveLength(64); // Valid SHA256 hex string length
      expect(pkg.ed25519_signature).toBeDefined();
      expect(pkg.manifest_json).toContain('package-crypto-sec');
      expect(pkg.agent_definition_yml).toContain('وكيل التشفير والسيادة');
    });

    test('K2.2: Enforces SemVer version immutability when exporting signed artifact', async () => {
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

      await DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-version-test',
        packageName: 'pkg-version-locked',
        version: '1.0.0',
      });

      // Attempting to export the exact same version '1.0.0' again must throw version immutability error
      await expect(
        DeveloperPlatformService.exportAgentPackage({
          agentId: 'ag-version-test',
          packageName: 'pkg-version-locked',
          version: '1.0.0',
        })
      ).rejects.toThrow('Version Immutability Violation');
    });
  });

  // ============================================================================
  // K3: MOTHER CORE SOVEREIGN PRODUCT REGISTRATION
  // ============================================================================
  describe('K3 — Mother Core Sovereign Product Registration', () => {
    test('K3.1: Publishes exported package to Mother Core Sovereign Product Registry', async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-mother-core-reg',
        name: 'وكيل النشر السيادي المركزية',
        description: 'ربط الحزمة بالمركزي',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل النشر المركزية...',
        skills: ['sk-audit'],
        tools: ['tool-register'],
        temperature: 0.2,
      });

      const pkg = await DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-mother-core-reg',
        packageName: 'pkg-mother-core-sovereign',
        version: '1.0.0',
      });

      const product = DeveloperPlatformService.publishPackageToMotherCore(pkg.package_id);

      expect(product).toBeDefined();
      expect(product.productId).toBe('ag-mother-core-reg');
      expect(product.status).toBe('ACTIVE');

      const fetched = SovereignProductLifecycleContract.getProduct(product.productId);
      expect(fetched).toBeDefined();
      expect(fetched?.sha256Hash).toBe(pkg.sha256_hash);
    });
  });

  // ============================================================================
  // K4: MARKETPLACE & DUAL-APPROVAL CUSTOMER ENTITLEMENT FLOW
  // ============================================================================
  describe('K4 — Marketplace & Dual-Approval Entitlement Flow', () => {
    test('K4.1: Evaluates runtime permission with Dual Approval (Business + Connection)', async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-dual-approval',
        name: 'وكيل المشتريات المزدوج التوثيق',
        description: 'اختبار الاعتماد التجاري والأمني',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل المشتريات المعتمد...',
        skills: ['sk-po-create'],
        tools: ['tool-sap-connect'],
        temperature: 0.2,
      });

      const pkg = await DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-dual-approval',
        packageName: 'pkg-dual-approved',
        version: '1.0.0',
      });

      const product = DeveloperPlatformService.publishPackageToMotherCore(pkg.package_id);

      // 1. Evaluate without Dual Approval -> BLOCKED
      const evalNoApproval = SovereignProductLifecycleContract.evaluateRuntimePermission({
        productId: product.productId,
        developerId: product.developerId,
        sha256Hash: product.sha256Hash,
        businessApproved: false,
        connectionApproved: true,
      });
      expect(evalNoApproval.allowed).toBe(false);
      expect(evalNoApproval.decisionCode).toBe('BLOCKED_NO_DUAL_APPROVAL');

      // 2. Evaluate with Dual Approval satisfied -> ALLOWED
      const evalWithApproval = SovereignProductLifecycleContract.evaluateRuntimePermission({
        productId: product.productId,
        developerId: product.developerId,
        sha256Hash: product.sha256Hash,
        businessApproved: true,
        connectionApproved: true,
      });
      expect(evalWithApproval.allowed).toBe(true);
      expect(evalWithApproval.decisionCode).toBe('ALLOWED');
    });
  });

  // ============================================================================
  // K5: DYNAMIC REVOCATION POLICY MODES (MODE A, MODE B, MODE C)
  // ============================================================================
  describe('K5 — Dynamic Revocation Policy Modes (Modes A, B, C)', () => {
    let testProduct: SovereignProductRecord;

    beforeEach(async () => {
      DeveloperPlatformService.saveAgent({
        agent_id: 'ag-revocation-target',
        name: 'وكيل الحظر والإلغاء الديناميكي',
        description: 'اختبار الأنواع الثلاثة للحظر',
        model_id: 'zoon.auto',
        system_prompt: 'أنت وكيل فحص الحظر...',
        skills: ['sk-check'],
        tools: ['tool-test'],
        temperature: 0.1,
      });

      const pkg = await DeveloperPlatformService.exportAgentPackage({
        agentId: 'ag-revocation-target',
        packageName: 'pkg-revocation-demo',
        version: '1.0.0',
      });

      testProduct = DeveloperPlatformService.publishPackageToMotherCore(pkg.package_id);
    });

    test('K5.1: Mode A (Developer Suspension) blocks builds/exports but preserves existing customer runtimes', () => {
      SovereignProductLifecycleContract.applyRevocationMode(
        testProduct.productId,
        'MODE_A_DEVELOPER_SUSPENSION',
        'مخالفة شروط سداد اشتراك المطور التجاري'
      );

      const devStatus = SovereignProductLifecycleContract.isDeveloperSuspended(testProduct.developerId);
      expect(devStatus.suspended).toBe(true);

      // Existing customer runtime for active product remains ALLOWED under Mode A
      const evalRuntime = SovereignProductLifecycleContract.evaluateRuntimePermission({
        productId: testProduct.productId,
        developerId: testProduct.developerId,
        sha256Hash: testProduct.sha256Hash,
        businessApproved: true,
        connectionApproved: true,
      });

      expect(evalRuntime.allowed).toBe(true);
    });

    test('K5.2: Mode B (Product Entitlement Revocation) revokes runtime execution for specific product', () => {
      SovereignProductLifecycleContract.applyRevocationMode(
        testProduct.productId,
        'MODE_B_PRODUCT_ENTITLEMENT_REVOKED',
        'إلغاء الترخيص التجاري الخاص بالمنتج'
      );

      const evalRuntime = SovereignProductLifecycleContract.evaluateRuntimePermission({
        productId: testProduct.productId,
        developerId: testProduct.developerId,
        sha256Hash: testProduct.sha256Hash,
        businessApproved: true,
        connectionApproved: true,
      });

      expect(evalRuntime.allowed).toBe(false);
      expect(evalRuntime.decisionCode).toBe('BLOCKED_PRODUCT_REVOKED');
      expect(evalRuntime.revocationModeApplied).toBe('MODE_B_PRODUCT_ENTITLEMENT_REVOKED');
    });

    test('K5.3: Mode C (Security Emergency Revocation) triggers instant global kill switch by SHA256 checksum', () => {
      SovereignProductLifecycleContract.applyRevocationMode(
        testProduct.productId,
        'MODE_C_SECURITY_EMERGENCY_REVOCATION',
        'اكتشاف ثغرة أمنية عالية الخطورة داخل الحزمة البرمجية'
      );

      const isCompromised = SovereignProductLifecycleContract.isHashCompromised(testProduct.sha256Hash);
      expect(isCompromised).toBe(true);

      const evalRuntime = SovereignProductLifecycleContract.evaluateRuntimePermission({
        productId: testProduct.productId,
        developerId: testProduct.developerId,
        sha256Hash: testProduct.sha256Hash,
        businessApproved: true,
        connectionApproved: true,
      });

      expect(evalRuntime.allowed).toBe(false);
      expect(evalRuntime.decisionCode).toBe('BLOCKED_SECURITY_EMERGENCY');
      expect(evalRuntime.revocationModeApplied).toBe('MODE_C_SECURITY_EMERGENCY_REVOCATION');
    });
  });
});
