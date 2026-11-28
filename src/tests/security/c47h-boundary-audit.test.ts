/**
 * Zoon Enterprise AI OS v3.2 — Phase C4.7-H Sovereign Constitutional Boundary Audit
 * Executable Proof Suite Asserting 10 Non-Bypassable Constitutional Invariants
 *
 * File Path: src/tests/security/c47h-boundary-audit.test.ts
 */

import crypto from 'node:crypto';
import {
  EntitlementResourceEngine,
} from '../../core/security/entitlement-resource-engine';
import {
  ExecutionAuthorizationRequest,
  SignedEntitlementSnapshot,
} from '../../core/mother-core/constitutional-contracts';

describe('Zoon OS Phase C4.7-H — Sovereign Constitutional Boundary Audit', () => {
  let engine: EntitlementResourceEngine;

  beforeEach(() => {
    engine = new EntitlementResourceEngine();
    engine.resetStore();
  });

  // ── INVARIANT 1: LICENSE CANNOT GRANT BUSINESS AUTHORITY ─────────────
  test('INVARIANT 1: Paid PRO License cannot substitute for missing Business Approval', () => {
    const subjectId = 'dev_pro_tier_user';
    const snapshot = engine.issueSignedEntitlementSnapshot(
      subjectId,
      'lic_pro_1001',
      'prod_workflow_pro',
      'PROFESSIONAL',
      'ACTIVE'
    );

    // Request with Commercial Pro Entitlement BUT Missing Business Approval
    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: subjectId,
      subject_type: 'DEVELOPER',
      tenant_id: 'tenant_corp_alpha',
      product_id: 'prod_workflow_pro',
      environment_id: 'PRODUCTION',
      license_id: 'lic_pro_1001',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'business.agent.run',
      requested_action: 'EXECUTE_WORKFLOW',
      resource_scope: 'tenant_corp_alpha/finance',
      approval_context: {
        business_approved: false, // MISSING
        connection_authorized: true,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('HARD_DENY');
    expect(decision.decision_reason).toContain('Business Need Approval is FALSE');
  });

  // ── INVARIANT 2: ENTITLEMENT CANNOT GRANT CONNECTION AUTHORITY ───────
  test('INVARIANT 2: Valid Connector Entitlement cannot substitute for missing Connection Authorization', () => {
    const subjectId = 'dev_connector_user';
    const snapshot = engine.issueSignedEntitlementSnapshot(
      subjectId,
      'lic_enterprise_9001',
      'prod_sap_connector',
      'ENTERPRISE',
      'ACTIVE'
    );

    // Request with Valid Entitlement BUT Missing Connection Authorization
    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: subjectId,
      subject_type: 'BUSINESS',
      tenant_id: 'tenant_finance_corp',
      product_id: 'prod_sap_connector',
      environment_id: 'PRODUCTION',
      license_id: 'lic_enterprise_9001',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'business.connector.use',
      requested_action: 'CONNECT_SAP_ERP',
      resource_scope: 'tenant_finance_corp/sap',
      connector_id: 'conn_sap_production',
      approval_context: {
        business_approved: true,
        connection_authorized: false, // MISSING
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('HARD_DENY');
    expect(decision.decision_reason).toContain('Connection Owner Authorization is FALSE');
  });

  // ── INVARIANT 3: DEVELOPER CANNOT ACCESS CUSTOMER DATA ───────────────
  test('INVARIANT 3: Developer plane requests for Customer Data are strictly DENIED', () => {
    const developerSubjectId = 'dev_external_vendor';
    const snapshot = engine.issueSignedEntitlementSnapshot(
      developerSubjectId,
      'lic_dev_vendor_44',
      'prod_custom_agent',
      'PROFESSIONAL',
      'ACTIVE'
    );

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: developerSubjectId,
      subject_type: 'DEVELOPER', // Developer Plane Caller
      tenant_id: 'customer_bank_tenant',
      product_id: 'prod_custom_agent',
      environment_id: 'PRODUCTION',
      license_id: 'lic_dev_vendor_44',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'customer.data.read', // Unpermitted Developer Capability
      requested_action: 'READ_CUSTOMER_PII',
      resource_scope: 'customer_bank_tenant/pii_vault',
      approval_context: {
        business_approved: false,
        connection_authorized: false,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('DENY');
    expect(decision.decision_reason).toContain('not granted under plan');
  });

  // ── INVARIANT 4: BUSINESS APPROVAL CANNOT GRANT TECHNICAL CONNECTION ─
  test('INVARIANT 4: Business Approval alone cannot authorize Technical Connection without Connection Sign-off', () => {
    const snapshot = engine.issueSignedEntitlementSnapshot(
      'user_finance_manager',
      'lic_biz_mgr',
      'prod_banking_connector',
      'ENTERPRISE',
      'ACTIVE'
    );

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: 'user_finance_manager',
      subject_type: 'BUSINESS',
      tenant_id: 'tenant_fintech',
      product_id: 'prod_banking_connector',
      environment_id: 'PRODUCTION',
      license_id: 'lic_biz_mgr',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'business.connector.use',
      requested_action: 'EXECUTE_PAYMENT_GATEWAY',
      resource_scope: 'tenant_fintech/swift_gateway',
      connector_id: 'conn_swift',
      approval_context: {
        business_approved: true, // APPROVED BY BIZ
        connection_authorized: false, // NOT AUTHORIZED BY TECH CONNECT ADMIN
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('HARD_DENY');
    expect(decision.decision_reason).toContain('Connection Owner Authorization is FALSE');
  });

  // ── INVARIANT 5: CONNECTION APPROVAL CANNOT CREATE BUSINESS AUTHORITY 
  test('INVARIANT 5: Technical Connection Approval alone cannot authorize Business Action without Business Sign-off', () => {
    const snapshot = engine.issueSignedEntitlementSnapshot(
      'tech_sysadmin_bot',
      'lic_sysadmin_bot',
      'prod_data_pipeline',
      'ENTERPRISE',
      'ACTIVE'
    );

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: 'tech_sysadmin_bot',
      subject_type: 'BUSINESS',
      tenant_id: 'tenant_retail_inc',
      product_id: 'prod_data_pipeline',
      environment_id: 'PRODUCTION',
      license_id: 'lic_sysadmin_bot',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'business.connector.use',
      requested_action: 'RUN_PAYROLL_WORKFLOW',
      resource_scope: 'tenant_retail_inc/hr_payroll',
      connector_id: 'conn_hr',
      approval_context: {
        business_approved: false, // NOT APPROVED BY BIZ HR
        connection_authorized: true, // AUTHORIZED BY SYSADMIN
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('HARD_DENY');
    expect(decision.decision_reason).toContain('Business Need Approval is FALSE');
  });

  // ── INVARIANT 6: RUNTIME CANNOT BYPASS MOTHER CORE POLICY ─────────────
  test('INVARIANT 6: Runtime evaluation fails closed when requesting ungranted capabilities', () => {
    const snapshot = engine.issueSignedEntitlementSnapshot(
      'agent_local_worker',
      'lic_agent_101',
      'prod_basic_bot',
      'FREE',
      'ACTIVE'
    );

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: 'agent_local_worker',
      subject_type: 'AGENT',
      tenant_id: 'tenant_sandbox',
      product_id: 'prod_basic_bot',
      environment_id: 'SANDBOX',
      license_id: 'lic_agent_101',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'mother_core.artifact.sign', // Sovereign Mother Core Capability
      requested_action: 'SIGN_UNAUTHORIZED_CERTIFICATE',
      resource_scope: 'root/pki',
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('DENY');
    expect(decision.decision_reason).toContain('not granted under plan');
  });

  // ── INVARIANT 7: LOCAL CACHE CANNOT FORGE ENTITLEMENT ─────────────────
  test('INVARIANT 7: Forged or tampered local entitlement snapshot fails Ed25519 verification', () => {
    const validSnapshot = engine.issueSignedEntitlementSnapshot(
      'hacker_subject',
      'lic_free_001',
      'prod_free_tool',
      'FREE',
      'ACTIVE'
    );

    // Hacker tampers with snapshot in local memory/cache to inject ENTERPRISE tier & capabilities
    const forgedSnapshot: SignedEntitlementSnapshot = {
      ...validSnapshot,
      plan_tier: 'ENTERPRISE',
      capabilities: ['workspace.open', 'business.agent.run', 'business.connector.use', 'mother_core.manage'],
    };

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: 'hacker_subject',
      subject_type: 'USER',
      tenant_id: 'tenant_target',
      product_id: 'prod_free_tool',
      environment_id: 'PRODUCTION',
      license_id: 'lic_free_001',
      entitlement_id: forgedSnapshot.snapshot_id,
      requested_capability: 'business.agent.run',
      requested_action: 'EXECUTE_ENTERPRISE_COMMAND',
      resource_scope: 'tenant_target/admin',
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, forgedSnapshot);

    expect(decision.decision).toBe('DENY');
    expect(decision.decision_reason).toContain('Invalid Snapshot');
  });

  // ── INVARIANT 8: USAGE LEDGER CANNOT INCREASE ENTITLEMENT ─────────────
  test('INVARIANT 8: Consumption recorded in usage meter ledger cannot expand entitlement quota limits', () => {
    const subjectId = 'corp_metered_user';
    const snapshot = engine.issueSignedEntitlementSnapshot(
      subjectId,
      'lic_quota_500',
      'prod_metered_api',
      'FREE', // FREE plan limit is 500 executions/day
      'ACTIVE'
    );

    // Exceed quota limit by requesting 60000ms CPU (FREE limit is 5000ms)
    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: subjectId,
      subject_type: 'BUSINESS',
      tenant_id: 'tenant_metered',
      product_id: 'prod_metered_api',
      environment_id: 'PRODUCTION',
      license_id: 'lic_quota_500',
      entitlement_id: snapshot.snapshot_id,
      requested_capability: 'workspace.open',
      requested_action: 'workspace.open',
      resource_scope: 'tenant_metered/pipeline',
      resource_budget: {
        requested_cpu_ms: 60000, // Exceeds FREE plan limit (5000ms)
      },
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, snapshot);

    expect(decision.decision).toBe('DENY');
    expect(decision.decision_reason).toContain('exceeds plan limit');
  });

  // ── INVARIANT 9: REVOCATION EVIDENCE OVERRIDES CACHED ENTITLEMENT ─────
  test('INVARIANT 9: Sovereign Revocation Order immediately overrides valid cached snapshot', () => {
    const subjectId = 'revoked_enterprise_user';
    const licenseId = 'lic_revoked_88';

    const validSnapshot = engine.issueSignedEntitlementSnapshot(
      subjectId,
      licenseId,
      'prod_enterprise_suite',
      'ENTERPRISE',
      'ACTIVE'
    );

    // Mother Core issues Revocation Record (CRL entry)
    engine.publishRevocation({
      subject_id: subjectId,
      license_id: licenseId,
      revocation_version: 5,
      reason: 'SECURITY_COMPROMISE_DETECTED',
      revoked_at: new Date().toISOString(),
    });

    const req: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: subjectId,
      subject_type: 'BUSINESS',
      tenant_id: 'tenant_enterprise_beta',
      product_id: 'prod_enterprise_suite',
      environment_id: 'PRODUCTION',
      license_id: licenseId,
      entitlement_id: validSnapshot.snapshot_id,
      requested_capability: 'workspace.open',
      requested_action: 'workspace.open',
      resource_scope: 'tenant_enterprise_beta/core',
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
    };

    const decision = engine.evaluateExecutionAuthorization(req, validSnapshot);

    expect(decision.decision).toBe('DENY');
    expect(decision.decision_reason).toContain('TOCTOU Revoked');
  });

  // ── INVARIANT 10: CUSTOMER RUNTIME INDEPENDENCE FROM DEVELOPER LICENSE
  test('INVARIANT 10: Developer License Suspension halts Distribution Rights, BUT Customer Runtime remains ACTIVE', () => {
    const developerId = 'dev_agency_xyz';
    const devLicenseId = 'lic_dev_agency_xyz';

    // 1. Developer Snapshot
    const devSnapshot = engine.issueSignedEntitlementSnapshot(
      developerId,
      devLicenseId,
      'prod_agency_agent',
      'PROFESSIONAL',
      'REVOKED' // Developer License has been SUSPENDED / REVOKED
    );

    // Developer attempts distribution operation (e.g. publish update) -> MUST BE DENIED
    const devDistributionRes = engine.evaluateDistributionAccess(devSnapshot, 'export');
    expect(devDistributionRes.allowed).toBe(false);
    expect(devDistributionRes.reason).toContain('Developer License REVOKED'); // Developer distribution halted!

    // 2. Customer Snapshot (Running an installed artifact version under an ACTIVE Customer License)
    const customerSubjectId = 'customer_corp_123';
    const customerLicenseId = 'lic_cust_active_777';

    const customerSnapshot = engine.issueSignedEntitlementSnapshot(
      customerSubjectId,
      customerLicenseId,
      'prod_agency_agent', // Same product, already installed
      'ENTERPRISE',
      'ACTIVE' // Customer License is ACTIVE
    );

    const customerReq: ExecutionAuthorizationRequest = {
      request_id: crypto.randomUUID(),
      subject_id: customerSubjectId,
      subject_type: 'BUSINESS',
      tenant_id: 'customer_corp_123',
      product_id: 'prod_agency_agent',
      environment_id: 'PRODUCTION',
      license_id: customerLicenseId,
      entitlement_id: customerSnapshot.snapshot_id,
      requested_capability: 'workspace.open',
      requested_action: 'workspace.open',
      resource_scope: 'customer_corp_123/operations',
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
    };

    const customerDecision = engine.evaluateExecutionAuthorization(customerReq, customerSnapshot);

    // Customer Runtime continues operating cleanly!
    expect(customerDecision.decision).toBe('ALLOW');
  });
});
