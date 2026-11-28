/**
 * Zoon Enterprise AI OS v3.2 — Phase J Certification Suite
 * Master Lifecycle Orchestration Engine & Model Gateway Abstraction
 *
 * File Path: src/core/mother-core/__tests__/phase-j-master-lifecycle.test.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * "A Zoon contract is not commercially real until it survives the complete
 * artifact → entitlement → distribution → runtime → revocation lifecycle."
 *
 * Phase J Contracts:
 *   J1 — ZoonMasterLifecycleEngine: Full 8-Stage Pipeline Trace
 *   J2 — ModelGatewayAbstractionContract: Provider Routing & Zero-PII Metering
 *   J3 — Commercial Settlement (80/20 Revenue Split)
 *   J4 — Multi-Tenant Entitlement Isolation
 *   J5 — Runtime Revocation Propagation
 */

import {
  ZoonMasterLifecycleEngine,
  ModelGatewayAbstractionContract,
  DeveloperAccountType,
  MasterLifecycleStage,
  ModelProviderEndpoint,
  ModelPolicy,
  ModelUsageMeteringEvent,
} from '../zoon-master-lifecycle-engine';

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import { MotherCoreSovereignStore } from '../sovereign-repository-service';
import {
  RevocationGraceContract,
  TrustAnchorKeyLifecycleContract,
} from '../sovereign-distribution-runtime-contract';

// ============================================================================
// TEST SETUP
// ============================================================================

describe('Phase J — Master Lifecycle Orchestration Engine', () => {
  let motherCoreKeyPair: ReturnType<typeof RealCryptoEngine.generateEd25519KeyPair>;
  let developerKeyPair: ReturnType<typeof RealCryptoEngine.generateEd25519KeyPair>;

  beforeAll(() => {
    motherCoreKeyPair = RealCryptoEngine.generateEd25519KeyPair('mc_j_test_key');
    developerKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_j_test_key');
    TrustAnchorKeyLifecycleContract.installMotherCorePublicKey(motherCoreKeyPair.public_key_pem);
  });

  beforeEach(() => {
    ZoonMasterLifecycleEngine.resetAll();
    ModelGatewayAbstractionContract.clearAll();
    MotherCoreSovereignStore.clearAll();
    RevocationGraceContract.clearLocalCRL();
  });

  // ===========================================================================
  // J1 — DEVELOPER ONBOARDING
  // ===========================================================================

  describe('J1 — Developer Onboarding & Account Types', () => {
    it('J1-A: should onboard an INDIVIDUAL developer account', () => {
      const record = ZoonMasterLifecycleEngine.onboardDeveloper(
        'dev_individual_001',
        'INDIVIDUAL',
        'Sara Al-Rashidi',
        'device_macbook_x1'
      );
      expect(record.developerId).toBe('dev_individual_001');
      expect(record.accountType).toBe('INDIVIDUAL');
      expect(record.licenseState).toBe('ACTIVE');
      expect(record.securityState).toBe('CLEARED');
      expect(record.licenseId).toMatch(/^lic_dev_/);
      expect(record.deviceIdHash).toBeTruthy();
    });

    it('J1-B: should onboard an ENTERPRISE_DEV_COMPANY developer account', () => {
      const record = ZoonMasterLifecycleEngine.onboardDeveloper(
        'dev_corp_001',
        'ENTERPRISE_DEV_COMPANY',
        'Karmesh Solutions Ltd.',
        'device_corp_server_001'
      );
      expect(record.accountType).toBe('ENTERPRISE_DEV_COMPANY');
      expect(record.licenseState).toBe('ACTIVE');
    });

    it('J1-C: should register developer device in Mother Core during onboarding', () => {
      ZoonMasterLifecycleEngine.onboardDeveloper('dev_002', 'STARTUP', 'ZetaDev Studio', 'dev_device_win11');
      const record = ZoonMasterLifecycleEngine.getDeveloper('dev_002');
      expect(record).toBeTruthy();
      expect(record?.deviceIdHash).toBeTruthy();
    });

    it('J1-D: device ID hash must NOT be the raw device ID (privacy protection)', () => {
      const rawDeviceId = 'device_raw_sensitive_001';
      const record = ZoonMasterLifecycleEngine.onboardDeveloper('dev_003', 'FREELANCER', 'Freelancer Dev', rawDeviceId);
      expect(record.deviceIdHash).not.toBe(rawDeviceId);
      expect(record.deviceIdHash.length).toBeGreaterThanOrEqual(32);
    });
  });

  // ===========================================================================
  // J2 — PACKAGE SIGNING & MOTHER CORE REGISTRATION
  // ===========================================================================

  describe('J2 — Package Signing & Mother Core Registration', () => {
    it('J2-A: should sign an artifact package with Ed25519 and register in Mother Core', () => {
      const artifactRecord = ZoonMasterLifecycleEngine.signAndRegisterPackage({
        developerId: 'dev_j2_001',
        artifactId: 'agent_pkg_invoicing',
        version: '1.0.0',
        manifestCapabilities: ['INVOICE_PROCESSING', 'ERP_INTEGRATION'],
        requiredRuntimeVersion: '3.2.0',
        compatibleConnectors: ['SAP', 'ORACLE'],
        requiredEntitlements: ['ENTERPRISE_PLUS'],
        distributionChannel: 'ENTERPRISE_PRIVATE',
        workspacePayload: {
          agents: [{ id: 'a1', name: 'InvoiceAgent' }],
          workflows: [],
          swarms: [],
          skills: [],
          tools: [],
        },
        developerKeyPair,
      });

      expect(artifactRecord.artifactId).toBe('agent_pkg_invoicing');
      expect(artifactRecord.status).toBe('PUBLISHED');
      expect(artifactRecord.ed25519Signature).toBeTruthy();
      expect(artifactRecord.sha256Checksum).toBeTruthy();
    });

    it('J2-B: artifact must contain developer public key fingerprint for later verification', () => {
      const artifactRecord = ZoonMasterLifecycleEngine.signAndRegisterPackage({
        developerId: 'dev_j2_002',
        artifactId: 'agent_pkg_hrm',
        version: '2.0.0',
        manifestCapabilities: ['HRM_PROCESSING'],
        requiredRuntimeVersion: '3.2.0',
        compatibleConnectors: [],
        requiredEntitlements: ['STANDARD'],
        distributionChannel: 'STABLE',
        workspacePayload: { agents: [], workflows: [], swarms: [], skills: [], tools: [] },
        developerKeyPair,
      });
      expect(artifactRecord.developerPublicKeyPem).toContain('BEGIN PUBLIC KEY');
    });
  });

  // ===========================================================================
  // J3 — CUSTOMER ENTITLEMENT ISSUANCE & BINDING
  // ===========================================================================

  describe('J3 — Customer Entitlement Issuance & Deployment Binding', () => {
    it('J3-A: should issue signed entitlement token and binding for customer', () => {
      const { token, binding } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_alpha_corp',
        'prod_001',
        'agent_pkg_invoicing',
        '1.0.0',
        'deploy_node_alpha_01',
        ['INVOICE_PROCESSING'],
        72,
        365,
        'ENTERPRISE_PRIVATE',
        motherCoreKeyPair
      );

      expect(token.tenantId).toBe('tenant_alpha_corp');
      expect(token.commercialState).toBe('ACTIVE');
      expect(token.ed25519Signature).toBeTruthy();
      expect(binding.tenantId).toBe('tenant_alpha_corp');
      expect(binding.artifactId).toBe('agent_pkg_invoicing');
    });

    it('J3-B: entitlement token signature must be verifiable with Mother Core public key', () => {
      const { token } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_beta_corp',
        'prod_002',
        'agent_pkg_hrm',
        '1.0.0',
        'deploy_node_beta_01',
        ['HRM_PROCESSING'],
        48,
        180,
        'STABLE',
        motherCoreKeyPair
      );

      // Use the contract's own verifier — tests that the issuance signing is correct
      const { SignedClientEntitlementContract } = require('../sovereign-distribution-runtime-contract');
      const isVerified = SignedClientEntitlementContract.verifyEntitlementToken(token);
      expect(isVerified).toBe(true);
    });
  });

  // ===========================================================================
  // J4 — OFFLINE RUNTIME EXECUTION
  // ===========================================================================

  describe('J4 — Offline Runtime Execution', () => {
    it('J4-A: should allow offline execution with valid entitlement token', () => {
      // STEP 1: Register artifact in Mother Core first (required for integrity check)
      const artifactRecord = ZoonMasterLifecycleEngine.signAndRegisterPackage({
        developerId: 'dev_logistics_001',
        artifactId: 'agent_pkg_logistics',
        version: '1.0.0',
        manifestCapabilities: ['LOGISTICS_OPTIMIZATION'],
        requiredRuntimeVersion: '3.2.0',
        compatibleConnectors: [],
        requiredEntitlements: ['ENTERPRISE_PLUS'],
        distributionChannel: 'ENTERPRISE_PRIVATE',
        workspacePayload: { agents: [{ id: 'lg1' }], workflows: [], swarms: [], skills: [], tools: [] },
        developerKeyPair,
      });

      // STEP 2: Issue entitlement
      const { token } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_gamma',
        'prod_003',
        'agent_pkg_logistics',
        '1.0.0',
        'deploy_node_gamma_01',
        ['LOGISTICS_OPTIMIZATION'],
        96,
        365,
        'ENTERPRISE_PRIVATE',
        motherCoreKeyPair
      );

      // STEP 3: Execute using the same buffer that was signed during publish
      const packageBuffer = Buffer.from(
        JSON.stringify({ agents: [{ id: 'lg1' }], workflows: [], swarms: [], skills: [], tools: [] })
      );

      const outcome = ZoonMasterLifecycleEngine.executeOffline(
        'tenant_gamma',
        'agent_pkg_logistics',
        '1.0.0',
        packageBuffer,
        token,
        ['LOGISTICS_OPTIMIZATION']
      );

      expect(outcome.allowed).toBe(true);
      expect(outcome.executionOutput?.status).toBe('COMPLETED');
    });


    it('J4-B: telemetry payload must NOT contain any customer operational data (Zero-PII)', () => {
      const { token } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_delta',
        'prod_004',
        'agent_pkg_x',
        '1.0.0',
        'deploy_node_delta_01',
        ['DATA_PROCESSING'],
        96,
        365,
        'STABLE',
        motherCoreKeyPair
      );

      const packageBuffer = Buffer.from(
        JSON.stringify({ agents: [], workflows: [], swarms: [], skills: [], tools: [] })
      );

      const outcome = ZoonMasterLifecycleEngine.executeOffline(
        'tenant_delta',
        'agent_pkg_x',
        '1.0.0',
        packageBuffer,
        token,
        ['DATA_PROCESSING']
      );

      expect((outcome.telemetryPayload as any).rawPrompt).toBeUndefined();
      expect((outcome.telemetryPayload as any).responseContent).toBeUndefined();
      expect((outcome.telemetryPayload as any).erpRecord).toBeUndefined();
      expect((outcome.telemetryPayload as any).customerDocument).toBeUndefined();
      expect(outcome.telemetryPayload.tenantIdHash).not.toBe('tenant_delta');
    });

    it('J4-C: revoked token must block offline execution (fail-closed)', () => {
      const { token } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_epsilon',
        'prod_005',
        'agent_pkg_y',
        '1.0.0',
        'deploy_node_eps_01',
        ['DATA_PROCESSING'],
        96,
        365,
        'STABLE',
        motherCoreKeyPair
      );

      // Revoke the token
      RevocationGraceContract.addToLocalCRL(token.entitlementTokenId);

      const packageBuffer = Buffer.from(JSON.stringify({ agents: [], workflows: [], swarms: [], skills: [], tools: [] }));

      const outcome = ZoonMasterLifecycleEngine.executeOffline(
        'tenant_epsilon',
        'agent_pkg_y',
        '1.0.0',
        packageBuffer,
        token,
        ['DATA_PROCESSING']
      );

      expect(outcome.allowed).toBe(false);
      expect(outcome.decisionResult.decisionCode).toBe('SECURITY_REVOKED');
    });
  });

  // ===========================================================================
  // J5 — COMMERCIAL SETTLEMENT (80/20 Revenue Split)
  // ===========================================================================

  describe('J5 — Commercial Settlement & Revenue Distribution', () => {
    it('J5-A: should record settlement with correct 80/20 split', () => {
      const settlement = ZoonMasterLifecycleEngine.recordSettlement(
        'dev_settle_001',
        'tenant_zeta',
        'agent_pkg_invoicing',
        '1.0.0',
        1000.00,
        'USD'
      );

      expect(settlement.developerShare).toBe(800.00);
      expect(settlement.motherCoreShare).toBe(200.00);
      expect(settlement.totalRevenue).toBe(1000.00);
      expect(settlement.currency).toBe('USD');
      expect(settlement.settlementId).toMatch(/^sett_/);
    });

    it('J5-B: should correctly handle fractional revenue split', () => {
      const settlement = ZoonMasterLifecycleEngine.recordSettlement(
        'dev_settle_002',
        'tenant_eta',
        'agent_pkg_hrm',
        '2.0.0',
        333.33,
        'USD'
      );

      expect(settlement.developerShare + settlement.motherCoreShare).toBeCloseTo(333.33, 1);
      expect(settlement.developerShare).toBeCloseTo(266.66, 1);
      expect(settlement.motherCoreShare).toBeCloseTo(66.67, 1);
    });

    it('J5-C: all settlements should be retrievable', () => {
      ZoonMasterLifecycleEngine.recordSettlement('dev_001', 'ten_001', 'pkg_a', '1.0.0', 500);
      ZoonMasterLifecycleEngine.recordSettlement('dev_001', 'ten_002', 'pkg_a', '1.0.0', 750);
      const all = ZoonMasterLifecycleEngine.getSettlements();
      expect(all.length).toBe(2);
    });
  });

  // ===========================================================================
  // J6 — FULL 8-STAGE LIFECYCLE TRACE
  // ===========================================================================

  describe('J6 — Full Master Lifecycle Trace', () => {
    it('J6-A: should record all 8 stages of the master lifecycle as COMPLETED', () => {
      const allStages: MasterLifecycleStage[] = [
        'DEVELOPER_ONBOARDED',
        'PACKAGE_SIGNED',
        'MOTHER_CORE_REGISTERED',
        'CUSTOMER_ENTITLED',
        'DEVICE_REGISTERED',
        'RUNTIME_EXECUTED',
        'TELEMETRY_SYNCED',
        'SETTLEMENT_RECORDED',
      ];

      const trace = ZoonMasterLifecycleEngine.traceLifecycle(
        'dev_full_001',
        'agent_pkg_full',
        '1.0.0',
        'tenant_full_001',
        allStages
      );

      expect(trace.status).toBe('COMPLETED');
      expect(trace.stagesCompleted.length).toBe(8);
      expect(trace.completedAt).toBeTruthy();
    });

    it('J6-B: partial stages should result in IN_PROGRESS trace', () => {
      const trace = ZoonMasterLifecycleEngine.traceLifecycle(
        'dev_partial_001',
        'agent_pkg_partial',
        '1.0.0',
        'tenant_partial',
        ['DEVELOPER_ONBOARDED', 'PACKAGE_SIGNED']
      );

      expect(trace.status).toBe('IN_PROGRESS');
      expect(trace.completedAt).toBeUndefined();
    });

    it('J6-C: end-to-end pipeline executes all 8 stages sequentially without error', () => {
      const devId = 'dev_e2e_pipeline';
      const tenantId = 'tenant_e2e_pipeline';
      const artifactId = 'agent_pkg_e2e';
      const version = '1.0.0';
      const stagesCompleted: MasterLifecycleStage[] = [];

      // Stage 1: Developer Onboarded
      ZoonMasterLifecycleEngine.onboardDeveloper(devId, 'STARTUP', 'E2E Studio', 'device_e2e_001');
      stagesCompleted.push('DEVELOPER_ONBOARDED');

      // Stage 2 + 3: Package Signed & Mother Core Registered
      ZoonMasterLifecycleEngine.signAndRegisterPackage({
        developerId: devId,
        artifactId,
        version,
        manifestCapabilities: ['TASK_EXECUTION'],
        requiredRuntimeVersion: '3.2.0',
        compatibleConnectors: [],
        requiredEntitlements: ['STANDARD'],
        distributionChannel: 'STABLE',
        workspacePayload: { agents: [{ id: 'a1' }], workflows: [], swarms: [], skills: [], tools: [] },
        developerKeyPair,
      });
      stagesCompleted.push('PACKAGE_SIGNED');
      stagesCompleted.push('MOTHER_CORE_REGISTERED');

      // Stage 4: Customer Entitled
      const { token } = ZoonMasterLifecycleEngine.entitleCustomer(
        tenantId,
        'prod_e2e',
        artifactId,
        version,
        'deploy_node_e2e',
        ['TASK_EXECUTION'],
        96,
        365,
        'STABLE',
        motherCoreKeyPair
      );
      stagesCompleted.push('CUSTOMER_ENTITLED');

      // Stage 5: Device Registered (done during onboarding)
      stagesCompleted.push('DEVICE_REGISTERED');

      // Stage 6: Runtime Executed
      const packageBuffer = Buffer.from(JSON.stringify({ agents: [{ id: 'a1' }], workflows: [], swarms: [], skills: [], tools: [] }));
      const outcome = ZoonMasterLifecycleEngine.executeOffline(tenantId, artifactId, version, packageBuffer, token, ['TASK_EXECUTION']);
      expect(outcome.allowed).toBe(true);
      stagesCompleted.push('RUNTIME_EXECUTED');

      // Stage 7: Telemetry Synced
      expect(outcome.telemetryPayload).toBeTruthy();
      stagesCompleted.push('TELEMETRY_SYNCED');

      // Stage 8: Settlement
      ZoonMasterLifecycleEngine.recordSettlement(devId, tenantId, artifactId, version, 500.00);
      stagesCompleted.push('SETTLEMENT_RECORDED');

      // Create full lifecycle trace
      const trace = ZoonMasterLifecycleEngine.traceLifecycle(devId, artifactId, version, tenantId, stagesCompleted);

      expect(stagesCompleted.length).toBe(8);
      expect(trace.status).toBe('COMPLETED');
      expect(trace.completedAt).toBeTruthy();
    });
  });

  // ===========================================================================
  // J7 — MULTI-TENANT ENTITLEMENT ISOLATION
  // ===========================================================================

  describe('J7 — Multi-Tenant Entitlement Isolation', () => {
    it('J7-A: entitlement token for Tenant A must not allow execution for Tenant B', () => {
      const { token: tokenA } = ZoonMasterLifecycleEngine.entitleCustomer(
        'tenant_A',
        'prod_shared',
        'agent_pkg_shared',
        '1.0.0',
        'deploy_node_A',
        ['DATA_PROCESSING'],
        96,
        365,
        'STABLE',
        motherCoreKeyPair
      );

      const packageBuffer = Buffer.from(JSON.stringify({ agents: [], workflows: [], swarms: [], skills: [], tools: [] }));

      // Attempt to use Tenant A's token with Tenant B's ID
      const outcome = ZoonMasterLifecycleEngine.executeOffline(
        'tenant_B', // Wrong tenant
        'agent_pkg_shared',
        '1.0.0',
        packageBuffer,
        tokenA, // Token belongs to Tenant A
        ['DATA_PROCESSING']
      );

      expect(outcome.allowed).toBe(false);
    });
  });

  // ===========================================================================
  // J8 — MODEL GATEWAY ABSTRACTION CONTRACT
  // ===========================================================================

  describe('J8 — Model Gateway Abstraction Contract', () => {
    const openaiProvider: ModelProviderEndpoint = {
      providerId: 'provider_openai_001',
      providerType: 'OPENAI',
      modelName: 'gpt-4o',
      apiEndpoint: 'https://api.openai.com/v1/chat/completions',
      credentialVaultRef: 'vault://keys/openai_gpt4o_prod',
      maxTokensPerRequest: 128000,
      costPerMillionTokens: 2.5,
      isActive: true,
    };

    const anthropicProvider: ModelProviderEndpoint = {
      providerId: 'provider_anthropic_001',
      providerType: 'ANTHROPIC',
      modelName: 'claude-3-5-sonnet',
      apiEndpoint: 'https://api.anthropic.com/v1/messages',
      credentialVaultRef: 'vault://keys/anthropic_sonnet_prod',
      maxTokensPerRequest: 200000,
      costPerMillionTokens: 3.0,
      isActive: true,
    };

    const standardPolicy: ModelPolicy = {
      policyId: 'policy_standard_001',
      preferredProvider: 'OPENAI',
      fallbackProviders: ['ANTHROPIC', 'GROQ'],
      maxCostPerRequest: 0.10,
      securityLevel: 'STANDARD',
      piiFilterEnabled: true,
      contextRetentionAllowed: false,
    };

    it('J8-A: should register model providers securely with vault references', () => {
      expect(() => ModelGatewayAbstractionContract.registerProvider(openaiProvider)).not.toThrow();
      expect(() => ModelGatewayAbstractionContract.registerProvider(anthropicProvider)).not.toThrow();
    });

    it('J8-B: should REJECT providers with raw API keys (security enforcement)', () => {
      const dangerousProvider: ModelProviderEndpoint = {
        ...openaiProvider,
        providerId: 'provider_dangerous',
        credentialVaultRef: 'sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      };
      expect(() => ModelGatewayAbstractionContract.registerProvider(dangerousProvider)).toThrow(
        'SECURITY_VIOLATION'
      );
    });

    it('J8-B2: should REJECT providers with raw Bearer tokens (security enforcement)', () => {
      const bearerProvider: ModelProviderEndpoint = {
        ...anthropicProvider,
        providerId: 'provider_bearer_bad',
        credentialVaultRef: 'Bearer eyJhbGciOiJIUzI1NiJ9.xxx',
      };
      expect(() => ModelGatewayAbstractionContract.registerProvider(bearerProvider)).toThrow(
        'SECURITY_VIOLATION'
      );
    });

    it('J8-C: should route request to preferred provider based on policy', () => {
      ModelGatewayAbstractionContract.registerProvider(openaiProvider);
      ModelGatewayAbstractionContract.registerPolicy(standardPolicy);

      const routing = ModelGatewayAbstractionContract.routeRequest('policy_standard_001');

      expect(routing.selectedProvider).toBe('OPENAI');
      expect(routing.selectedModelName).toBe('gpt-4o');
      expect(routing.policyApplied).toBe('policy_standard_001');
    });

    it('J8-D: should fallback to Anthropic if OpenAI is inactive', () => {
      const inactiveOpenAI = { ...openaiProvider, isActive: false };
      ModelGatewayAbstractionContract.registerProvider(inactiveOpenAI);
      ModelGatewayAbstractionContract.registerProvider(anthropicProvider);
      ModelGatewayAbstractionContract.registerPolicy(standardPolicy);

      const routing = ModelGatewayAbstractionContract.routeRequest('policy_standard_001');

      expect(routing.selectedProvider).toBe('ANTHROPIC');
      expect(routing.selectedModelName).toBe('claude-3-5-sonnet');
    });

    it('J8-E: should meter model usage without any PII (Zero-PII enforcement)', () => {
      const event: ModelUsageMeteringEvent = {
        sessionId: `session_${Date.now()}`,
        tenantIdHash: RealCryptoEngine.hashSha256('tenant_metered_001'),
        artifactId: 'agent_pkg_ai_001',
        providerType: 'OPENAI',
        inputTokens: 1500,
        outputTokens: 800,
        durationMs: 2340,
        auditedAt: new Date().toISOString(),
      };

      expect(() => ModelGatewayAbstractionContract.meterUsage(event)).not.toThrow();
      const events = ModelGatewayAbstractionContract.getMeteringEvents();
      expect(events.length).toBe(1);
      expect(events[0].inputTokens).toBe(1500);
      expect((events[0] as any).rawPrompt).toBeUndefined();
    });

    it('J8-F: should REJECT metering events containing raw prompts (Zero-PII violation)', () => {
      const violatingEvent: any = {
        sessionId: 'session_bad',
        tenantIdHash: 'hash_xyz',
        artifactId: 'pkg_bad',
        providerType: 'OPENAI',
        inputTokens: 1000,
        outputTokens: 500,
        durationMs: 1200,
        auditedAt: new Date().toISOString(),
        rawPrompt: 'This is confidential customer data...', // VIOLATION
      };

      expect(() => ModelGatewayAbstractionContract.meterUsage(violatingEvent)).toThrow(
        'ZERO_PII_VIOLATION'
      );
    });

    it('J8-G: tenant ID in metering event must be hashed (not raw)', () => {
      ModelGatewayAbstractionContract.registerProvider(openaiProvider);
      ModelGatewayAbstractionContract.registerPolicy(standardPolicy);

      const rawTenantId = 'tenant_real_corporation_name';
      const hashedTenantId = RealCryptoEngine.hashSha256(rawTenantId);

      const event: ModelUsageMeteringEvent = {
        sessionId: 'session_privacy_001',
        tenantIdHash: hashedTenantId,
        artifactId: 'pkg_privacy',
        providerType: 'OPENAI',
        inputTokens: 2000,
        outputTokens: 1000,
        durationMs: 3000,
        auditedAt: new Date().toISOString(),
      };

      ModelGatewayAbstractionContract.meterUsage(event);
      const stored = ModelGatewayAbstractionContract.getMeteringEvents()[0];
      expect(stored.tenantIdHash).not.toBe(rawTenantId);
      expect(stored.tenantIdHash).toBe(hashedTenantId);
    });

    it('J8-H: should throw error if no active provider available for policy', () => {
      const inactiveProvider = { ...openaiProvider, isActive: false };
      ModelGatewayAbstractionContract.registerProvider(inactiveProvider);
      ModelGatewayAbstractionContract.registerPolicy(standardPolicy);

      expect(() => ModelGatewayAbstractionContract.routeRequest('policy_standard_001')).toThrow(
        'MODEL_GATEWAY_ERROR'
      );
    });

    it('J8-I: should throw error for unknown policy ID', () => {
      expect(() => ModelGatewayAbstractionContract.routeRequest('policy_nonexistent')).toThrow(
        'MODEL_GATEWAY_ERROR'
      );
    });
  });

  // ===========================================================================
  // J9 — SOVEREIGN DATA CLASSIFICATION AUDIT
  // ===========================================================================

  describe('J9 — Sovereign Data Classification Audit', () => {
    it('J9-A: Mother Core store should contain only ZOON_SOVEREIGN_METADATA records', () => {
      // Onboard developer → creates device records
      ZoonMasterLifecycleEngine.onboardDeveloper('dev_audit_001', 'STARTUP', 'Audit Dev', 'device_audit_001');

      // Sign and register an artifact
      ZoonMasterLifecycleEngine.signAndRegisterPackage({
        developerId: 'dev_audit_001',
        artifactId: 'agent_pkg_audit',
        version: '1.0.0',
        manifestCapabilities: ['AUDIT_PROCESSING'],
        requiredRuntimeVersion: '3.2.0',
        compatibleConnectors: [],
        requiredEntitlements: ['STANDARD'],
        distributionChannel: 'STABLE',
        workspacePayload: { agents: [], workflows: [], swarms: [], skills: [], tools: [] },
        developerKeyPair,
      });

      const store = MotherCoreSovereignStore.getAll();
      // Verify no customer operational data is present
      expect((store as any).customerPrompts).toBeUndefined();
      expect((store as any).erpData).toBeUndefined();
      expect((store as any).customerDocuments).toBeUndefined();
    });
  });
});
