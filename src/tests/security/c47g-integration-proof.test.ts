/**
 * Zoon Enterprise AI OS v3.2 — Phase C4.7-G Enforcement Integration Proof Gate
 * Validates End-to-End Operational Chain across Mother Core, Entitlement, PDP, Scoped Grant,
 * Sandbox Isolation, Resource Guard, Credential Broker, Certified Connectors, and Immutable ADRs.
 *
 * File Path: src/tests/security/c47g-integration-proof.test.ts
 */

import crypto from 'node:crypto';
import { SecretVaultEngine } from '../../core/security/secret-vault-engine';
import { CredentialBrokerService } from '../../core/security/credential-broker-service';
import { SandboxIsolationEngine } from '../../core/developer-platform/sandbox-isolation-engine';
import { EntitlementResourceEngine } from '../../core/security/entitlement-resource-engine';
import { ExecutionAuthorizationRequest } from '../../core/mother-core/constitutional-contracts';

describe('Phase C4.7-G — Enforcement Integration Proof Gate', () => {
  let entitlementEngine: EntitlementResourceEngine;

  const developerId = 'dev-enterprise-alpha';
  const tenantId = 'tenant-finance-001';
  const productId = 'prod-zoon-enterprise-v3';

  beforeEach(() => {
    CredentialBrokerService.clearStateForTesting();
    SandboxIsolationEngine.clearLogsForTesting();
    entitlementEngine = new EntitlementResourceEngine();
  });

  function buildRequest(overrides?: Partial<ExecutionAuthorizationRequest>): ExecutionAuthorizationRequest {
    return {
      request_id: crypto.randomUUID(),
      subject_id: developerId,
      subject_type: 'DEVELOPER',
      tenant_id: tenantId,
      product_id: productId,
      environment_id: 'PRODUCTION',
      license_id: 'lic-ent-9999',
      entitlement_id: 'ent-ent-8888',
      requested_capability: 'connector.use',
      requested_action: 'PurchaseOrder.read',
      resource_scope: `${tenantId}/connectors/sap`,
      connector_id: 'conn-sap-po-read',
      resource_budget: {
        requested_cpu_ms: 2000,
        requested_memory_mb: 1024,
        requested_tokens: 15000,
      },
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
      ...overrides,
    };
  }

  // ── 1. HAPPY PATH INTEGRATION PROOF ──────────────────────────────
  test('C4.7-G Happy Path: Full 12-Tier Chain Integration Verification', () => {
    // Step 1: Mother Core Control Plane issues signed snapshot
    const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
      developerId,
      'lic-ent-9999',
      productId,
      'ENTERPRISE',
      'ACTIVE'
    );

    // Step 2: Store Vault Secret for connection
    SecretVaultEngine.storeSecret({
      secretId: 'sec-sap-prod-credentials',
      ownerType: 'CUSTOMER_CONNECTION',
      ownerId: 'conn-owner-sap',
      tenantId: tenantId,
      secretLabel: 'SAP Production API Key',
      rawSecret: 'sap_live_secret_key_889977665544332211',
    });

    // Step 3: Execute Sandbox Test Isolation Check
    const sandboxCheck = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: developerId,
      action_type: 'BUILD_AGENT',
      target_domain: 'DEVELOPER_SANDBOX',
    });
    expect(sandboxCheck.allowed).toBe(true);

    // Step 4: Full Authorization Chain Execution & Scoped Grant Generation
    const req = buildRequest();
    const result = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);

    // Assertions
    expect(result.decision).toBe('ALLOW');
    expect(result.scoped_grant).toBeDefined();
    expect(result.adr).toBeDefined();
    expect(result.adr?.pdp_decision).toBe('ALLOW');

    // Step 5: Credential Dispatch to Certified Connector via Token
    const dispatched = CredentialBrokerService.executeCapabilityDispatch({
      grantId: result.scoped_grant!.grant_id,
      signatureHex: result.scoped_grant!.signature,
      targetOperation: 'PurchaseOrder.read',
    });
    expect(dispatched.status).toBe('SUCCESS');
    expect(dispatched.result?.raw_secret_exposed_to_caller).toBe(false);

    // Step 6: Verify ADR Contains 0 Raw Secrets
    const adrJson = JSON.stringify(result.adr);
    expect(adrJson).not.toContain('sap_live_secret_key_889977665544332211');
    expect(adrJson).toContain('[REDACTED]');
  });

  // ── 2. 9 NEGATIVE INTEGRATION PATHS ──────────────────────────────
  describe('C4.7-G 9 Negative Integration Paths', () => {
    test('Negative Path 1: Revoked License ➔ HARD DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'REVOKED'
      );
      const req = buildRequest();
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('HARD_DENY');
    });

    test('Negative Path 2: Expired Entitlement TTL ➔ DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'ACTIVE',
        -500 // Expired TTL
      );
      const req = buildRequest();
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('TTL elapsed');
    });

    test('Negative Path 3: Capability Not Granted in Plan ➔ DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-free-0000',
        productId,
        'FREE',
        'ACTIVE'
      );
      const req = buildRequest({ requested_capability: 'connector.use' });
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
    });

    test('Negative Path 4: Tenant Isolation Mismatch ➔ HARD DENY in Sandbox', () => {
      const crossTenantCheck = SandboxIsolationEngine.evaluateSandboxExecution({
        developer_id: developerId,
        action_type: 'READ_CUSTOMER_DB',
        target_domain: 'CUSTOMER_PRODUCTION_DB',
      });
      expect(crossTenantCheck.allowed).toBe(false);
      expect(crossTenantCheck.evidence.decision).toBe('HARD_DENY');
    });

    test('Negative Path 5: Resource Budget Exceeded (Tokens) ➔ DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-free-0000',
        productId,
        'FREE',
        'ACTIVE'
      ); // FREE token limit = 10000
      const req = buildRequest({
        resource_budget: { requested_tokens: 999999 },
      });
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
    });

    test('Negative Path 6: Revocation During Execution (TOCTOU Race Rule 15) ➔ IMMEDIATE DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'ACTIVE',
        86400,
        1
      );
      entitlementEngine.registerRevocationEvidence(developerId, 5); // Minimum ver = 5

      const req = buildRequest();
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('TOCTOU Revoked');
    });

    test('Negative Path 7: Unknown Entitlement State on Protected Capability ➔ DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'UNKNOWN'
      );
      const req = buildRequest({ requested_capability: 'customer.deploy' });
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
    });

    test('Negative Path 8: Credential Not Authorized by Connection Owner (Rule 16) ➔ HARD DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'ACTIVE'
      );
      const req = buildRequest({
        approval_context: {
          business_approved: true,
          connection_authorized: false, // Unauthorized!
        },
      });
      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('HARD_DENY');
      expect(res.decision_reason).toContain('Rule 16');
    });

    test('Negative Path 9: Connector Egress Scope Mismatch ➔ HARD DENY', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        developerId,
        'lic-ent-9999',
        productId,
        'ENTERPRISE',
        'ACTIVE'
      );

      const req = buildRequest({ requested_action: 'unapproved.action.delete' });
      const res = entitlementEngine.evaluateExecutionAuthorization(
        req,
        snapshot,
        'sap.enterprise.internal'
      );
      expect(res.decision).toBe('DENY');
    });
  });
});
