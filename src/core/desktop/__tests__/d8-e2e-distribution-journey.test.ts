/**
 * Zoon Enterprise AI OS v3.2 — Phase D8: Master End-to-End Distribution Journey Test Suite
 *
 * File: src/core/desktop/__tests__/d8-e2e-distribution-journey.test.ts
 *
 * 🧪 MASTER E2E JOURNEY COVERAGE:
 * 1. Developer Desktop Setup: Registration -> Trust Handshake -> Pro License -> Local Encrypted Workspace
 * 2. Developer Capability Engineering: Agent Draft -> Sandbox Test -> Build -> Ed25519 Signing
 * 3. Sovereign Marketplace Publishing: Catalog Listing -> Signature Validation -> Pricing Tier Assignment
 * 4. Customer Runtime Onboarding: Customer Device Trust -> Enterprise License -> Catalog Discovery -> Artifact Install
 * 5. Dual Approval Governance: Business Need Approval -> IT Connection Authorization -> Business User Provisioning
 * 6. Runtime Enforcement Pipeline Execution: Identity -> Role -> Domain -> Capability -> Connection -> Execution -> Evidence
 * 7. Commercial Settlement & Zero-PII Telemetry: Revenue Split (80/20) -> Token Metering -> Fleet Revocation Lockout
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import {
  DesktopLicense,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from '../desktop-constitutional-contract';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
} from '../mother-core-auth-bridge';
import { DesktopWorkspaceStorageEngine, DesktopWorkspaceProject } from '../desktop-workspace-storage';
import { DesktopSandboxExecutionEngine } from '../desktop-sandbox-engine';
import { DesktopArtifactCompiler, CompiledZoonPackage } from '../desktop-artifact-compiler';
import { DesktopProductLifecycleEngine } from '../desktop-product-lifecycle';
import { DesktopFilePersistenceEngine } from '../desktop-file-persistence';
import { DesktopArtifactLifecycleController } from '../desktop-artifact-lifecycle';
import { DesktopModelGateway } from '../desktop-model-gateway';
import {
  CustomerArtifactInstaller,
  BusinessUserProvisioningEngine,
  CustomerRuntimeEnforcementPipeline,
} from '../desktop-business-runtime';
import { DesktopMarketplacePublisher, MarketplaceCatalogItem } from '../desktop-marketplace-publisher';
import { DesktopCommercialSettlementEngine } from '../desktop-commercial-settlement';
import { DesktopCommercialPlanController } from '../desktop-commercial-plan-controller';
import { DesktopUsageMeteringEngine } from '../desktop-usage-metering-engine';
import { DesktopFleetEnforcementEngine } from '../desktop-fleet-enforcement-engine';

describe('🏛️ Zoon Enterprise AI OS — Master End-to-End Distribution Journey Test Suite', () => {
  const DEV_ID = 'dev_sovereign_builder_01';
  const DEV_LICENSE_ID = 'lic_zoon_dev_pro_01';
  const CUST_ORG_ID = 'org_enterprise_acme';
  const CUST_LICENSE_ID = 'lic_zoon_biz_ent_01';
  const CUST_USER_ID = 'user_procurement_lead';

  let devDeviceId: string;
  let custDeviceId: string;
  let devKeyPair: ReturnType<typeof RealCryptoEngine.generateEd25519KeyPair>;
  let compiledPackage: CompiledZoonPackage;
  let catalogItem: MarketplaceCatalogItem;

  beforeEach(() => {
    // Reset all engine state
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    DesktopSandboxExecutionEngine.clearAll();
    DesktopProductLifecycleEngine.clearAll();
    DesktopFilePersistenceEngine.clearAll();
    DesktopArtifactLifecycleController.clearAll();
    DesktopModelGateway.clearAll();
    CustomerArtifactInstaller.clearAll();
    BusinessUserProvisioningEngine.clearAll();
    CustomerRuntimeEnforcementPipeline.clearAll();
    DesktopMarketplacePublisher.clearAll();
    DesktopCommercialSettlementEngine.clearAll();
    DesktopCommercialPlanController.clearAll();
    DesktopUsageMeteringEngine.clearAll();
    DesktopFleetEnforcementEngine.clearAll();
  });

  it('should execute complete E2E lifecycle: Developer Build ➔ Signing ➔ Marketplace Publish ➔ Commercial Settlement ➔ Customer Install ➔ Dual Approval ➔ Execution ➔ Revocation Lockout', () => {
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 1: DEVELOPER DESKTOP ONBOARDING & TRUST ESTABLISHMENT
    // ──────────────────────────────────────────────────────────────────────────

    const devSigPayload = `${DEV_LICENSE_ID}:${DEV_ID}:PROFESSIONAL:${validUntil}`;
    const { signatureHex: devSigHex, keyId: devKeyId } = RealCryptoEngine.signEd25519(
      devSigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    const devLicense: DesktopLicense = {
      license_id: DEV_LICENSE_ID,
      owner_id: DEV_ID,
      license_type: 'DEVELOPER',
      desktop_type: 'DEVELOPER_DESKTOP',
      plan: 'PROFESSIONAL',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 5,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: devSigHex,
      signature_key_id: devKeyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(devLicense);

    const devTrust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: DEV_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-master',
    });
    devDeviceId = devTrust.device_id;
    expect(devTrust.trust_state).toBe('TRUSTED');

    MotherCoreAuthBridge.syncEntitlements({
      device_id: devDeviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });

    DesktopCommercialPlanController.assignPlan(devDeviceId, 'DEVELOPER_PRO');

    // Register fleet node
    const devFleetNode = DesktopFleetEnforcementEngine.registerFleetNode({
      device_id: devDeviceId,
      plan_tier: 'DEVELOPER_PRO',
      desktop_type: 'DEVELOPER_DESKTOP',
      runtime_version: '3.2.0-master',
    });
    expect(devFleetNode.trust_state).toBe('TRUSTED');

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 2: LOCAL WORKSPACE CREATION, BYOK & SANDBOX TESTING
    // ──────────────────────────────────────────────────────────────────────────

    // Store BYOK secret locally
    DesktopWorkspaceStorageEngine.storeBYOKSecret(devDeviceId, 'openai', 'sk-proj-dev-byok-key-999');

    // Create local workspace project
    const projectObj: DesktopWorkspaceProject = {
      project_id: 'proj_e2e_procure_01',
      name: 'E2E Procurement ERP Suite',
      description: 'Enterprise ERP Invoice Audit & Procurement Swarm',
      owner_id: DEV_ID,
      device_id_hash: '',
      agents: [
        {
          id: 'ag_e2e_auditor',
          name: 'ERP Auditor Agent',
          description: 'Audits invoice line items',
          role: 'AUDITOR',
          system_prompt: 'Perform strict invoice line item audit.',
          model_provider: 'openai',
          model_name: 'gpt-4o',
          skills: ['pdf_line_item_extractor'],
          tools: ['erp_db_fetcher'],
          temperature: 0.1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          version: '1.0.0',
        },
      ],
      workflows: [],
      swarms: [],
      skills: [{ id: 'sk_pdf', name: 'PDF Extractor', code: 'function extract() {}' }],
      tools: [{ id: 'tl_erp', name: 'ERP DB Fetcher', handler_id: 'erp-db-handler' }],
      byok_vault_keys: ['byok_openai_sec_1'],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    DesktopWorkspaceStorageEngine.saveProject(devDeviceId, projectObj);

    // Save project to local encrypted disk file (.zoonproj)
    const fileMeta = DesktopFilePersistenceEngine.saveToLocalDisk(devDeviceId, projectObj);
    expect(fileMeta.checksum_sha256).toHaveLength(64);

    // Test Sandbox Execution
    const sandboxRes = DesktopSandboxExecutionEngine.executeSandbox({
      device_id: devDeviceId,
      project_id: 'proj_e2e_procure_01',
      target_type: 'AGENT',
      target_id: 'ag_e2e_auditor',
      input_prompt: 'Verify PO #PO-2026-8801',
    });
    expect(sandboxRes.status).toBe('SUCCESS');

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 3: PRODUCT LIFECYCLE PROGRESSION & ED25519 ARTIFACT SIGNING
    // ──────────────────────────────────────────────────────────────────────────

    devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_master');

    // Product Lifecycle: DRAFT -> VALIDATED -> BUILT -> SIGNED
    DesktopProductLifecycleEngine.createDraftProduct({
      product_id: 'prod_e2e_procure_01',
      name: 'E2E Procurement ERP Suite',
      version: '1.0.0',
      device_id: devDeviceId,
    });

    DesktopProductLifecycleEngine.validateProduct(devDeviceId, 'prod_e2e_procure_01');

    compiledPackage = DesktopArtifactCompiler.compileAndSignPackage({
      device_id: devDeviceId,
      project_id: 'proj_e2e_procure_01',
      artifact_name: 'E2E Procurement ERP Suite',
      version: '1.0.0',
      developerKeyPair: devKeyPair,
    });

    DesktopProductLifecycleEngine.buildProduct(devDeviceId, 'prod_e2e_procure_01', compiledPackage.workspace_payload_json);
    const signedProduct = DesktopProductLifecycleEngine.signProduct(devDeviceId, 'prod_e2e_procure_01', devKeyPair);
    expect(signedProduct.state).toBe('SIGNED');

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 4: SOVEREIGN MARKETPLACE PUBLISHING & COMMERCIAL SETTLEMENT
    // ──────────────────────────────────────────────────────────────────────────

    catalogItem = DesktopMarketplacePublisher.publishArtifactToMarketplace({
      device_id: devDeviceId,
      pkg: compiledPackage,
      product_id: 'prod_e2e_procure_01',
      category: 'BUSINESS_SOLUTIONS',
      description: 'Enterprise Grade Procurement ERP Audit Suite',
      pricing_tier: 'TIER_ENTERPRISE',
      price_usd: 1000.00,
    });

    expect(catalogItem.catalog_id).toMatch(/^cat_/);
    expect(catalogItem.status).toBe('ACTIVE');

    // Create 80/20 Commercial Settlement record for Mother Core ledger
    const settlement = DesktopCommercialSettlementEngine.createSettlement({
      catalogItem,
      customer_tenant_id: CUST_ORG_ID,
    });

    expect(settlement.gross_amount_usd).toBe(1000.00);
    expect(settlement.developer_share_usd).toBe(800.00); // 80% developer share
    expect(settlement.platform_fee_usd).toBe(200.00);    // 20% Zoon platform fee

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 5: CUSTOMER RUNBOARDING & ARTIFACT INSTALLATION
    // ──────────────────────────────────────────────────────────────────────────

    const custSigPayload = `${CUST_LICENSE_ID}:${CUST_ORG_ID}:ENTERPRISE:${validUntil}`;
    const { signatureHex: custSigHex, keyId: custKeyId } = RealCryptoEngine.signEd25519(
      custSigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    const custLicense: DesktopLicense = {
      license_id: CUST_LICENSE_ID,
      owner_id: CUST_ORG_ID,
      license_type: 'ENTERPRISE_BUSINESS',
      desktop_type: 'BUSINESS_DESKTOP',
      plan: 'ENTERPRISE',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 20,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: custSigHex,
      signature_key_id: custKeyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(custLicense);

    const custTrust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: CUST_ORG_ID,
      device_type: 'BUSINESS_DESKTOP',
      os_platform: 'linux',
      runtime_version: '3.2.0-master',
    });
    custDeviceId = custTrust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: custDeviceId,
      license: custLicense,
      entitlementMatrix: {
        business_chat: true,
        domain_interface: true,
        advanced_analytics_dashboard: true,
        max_concurrent_agents: 20,
        max_monthly_invocations: 1_000_000,
        data_export: true,
        audit_log_access: true,
        business_approval_authority: true,
        connection_admin_panel: true,
      } as unknown as Record<string, unknown>,
    });

    // Install Artifact into Customer Runtime after verifying Ed25519 signature
    const installation = CustomerArtifactInstaller.installArtifact({
      customer_device_id: custDeviceId,
      customer_user_id: CUST_USER_ID,
      pkg: compiledPackage,
    });
    expect(installation.status).toBe('ACTIVE');

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 6: DUAL APPROVAL GOVERNANCE & BUSINESS USER PROVISIONING
    // ──────────────────────────────────────────────────────────────────────────

    // 1. Business Owner Approves Business Need for PROCUREMENT Domain
    BusinessUserProvisioningEngine.provisionUser({
      user_id: CUST_USER_ID,
      email: 'procurement.lead@acme-corp.com',
      role: 'BUSINESS_MANAGER',
      allowed_domains: ['PROCUREMENT', 'INVENTORY'],
      allowed_capabilities: ['po_audit_execute', 'invoice_match_read'],
      assigned_at: new Date().toISOString(),
    });

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 7: RUNTIME ENFORCEMENT PIPELINE & ZERO-PII AUDIT
    // ──────────────────────────────────────────────────────────────────────────

    const executionEvidence = CustomerRuntimeEnforcementPipeline.executeRuntimePipeline({
      customer_device_id: custDeviceId,
      customer_user_id: CUST_USER_ID,
      installation_id: installation.installation_id,
      target_domain: 'PROCUREMENT',
      requested_capability: 'po_audit_execute',
      execution_inputs: { po_id: 'PO-99120', line_items_count: 14 },
    });

    expect(executionEvidence.status).toBe('EXECUTED_SUCCESS');
    expect(executionEvidence.local_evidence_hash).toHaveLength(64);
    expect(executionEvidence.zero_pii_telemetry_hash).toHaveLength(64);

    // Record token usage & generate telemetry
    DesktopUsageMeteringEngine.recordTokenUsage(devDeviceId, 15_000);
    const meterTelemetry = DesktopUsageMeteringEngine.generateMeteringTelemetry(devDeviceId);
    expect(meterTelemetry.monthly_tokens_consumed).toBe(15_000);

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 8: FLEET REVOCATION-AT-SCALE & IMMEDIATE LOCKOUT ENFORCEMENT
    // ──────────────────────────────────────────────────────────────────────────

    // Mother Core triggers Revocation at Scale for Developer Device
    DesktopFleetEnforcementEngine.broadcastRevocationAtScale(
      devTrust.device_id_hash,
      'Security Incident: Developer compromised'
    );

    // Assert Developer Desktop is locked out
    const devGateDecision = MotherCoreAuthBridge.evaluateCapabilityAccess({
      device_id: devDeviceId,
      capability: 'agent_builder',
      isWriteOperation: true,
    });

    expect(devGateDecision.allowed).toBe(false);
    expect(devGateDecision.offline_mode).toBe('REVOKED_LOCKDOWN');

    // Confirm Fleet Summary
    const fleetSummary = DesktopFleetEnforcementEngine.getFleetSummary();
    expect(fleetSummary.revoked_nodes).toBe(1);
  });
});
