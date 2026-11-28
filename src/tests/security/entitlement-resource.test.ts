/**
 * Zoon Enterprise AI OS v3.2 — Phase C4.7 Entitlement & Resource Engine Unit Test Suite
 * Validating Test Categories A through I
 *
 * File Path: src/tests/security/entitlement-resource.test.ts
 */

import crypto from 'node:crypto';
import { CredentialBrokerService } from '../../core/security/credential-broker-service';
import { EntitlementResourceEngine } from '../../core/security/entitlement-resource-engine';
import { ExecutionAuthorizationRequest } from '../../core/mother-core/constitutional-contracts';

describe('Phase C4.7 — Entitlement, Capability & Resource Enforcement Engine', () => {
  let entitlementEngine: EntitlementResourceEngine;

  const sampleDeveloperId = 'dev-corporate-101';
  const sampleTenantId = 'tenant-finance-909';
  const sampleProductId = 'prod-zoon-pro-v3';

  beforeEach(() => {
    CredentialBrokerService.clearStateForTesting();
    entitlementEngine = new EntitlementResourceEngine();
  });

  function buildRequest(overrides?: Partial<ExecutionAuthorizationRequest>): ExecutionAuthorizationRequest {
    return {
      request_id: crypto.randomUUID(),
      subject_id: sampleDeveloperId,
      subject_type: 'DEVELOPER',
      tenant_id: sampleTenantId,
      product_id: sampleProductId,
      environment_id: 'PRODUCTION',
      license_id: 'lic-pro-8888',
      entitlement_id: 'ent-pro-7777',
      requested_capability: 'agent.build',
      requested_action: 'agent.build',
      resource_scope: 'tenant-finance-909/agents',
      resource_budget: {
        requested_cpu_ms: 1000,
        requested_memory_mb: 512,
        requested_tokens: 5000,
      },
      approval_context: {
        business_approved: true,
        connection_authorized: true,
      },
      ...overrides,
    };
  }

  // ── CATEGORY A: LICENSE STATUS ENFORCEMENT ────────────────────────
  describe('Category A: License Status Enforcement', () => {
    test('Should ALLOW execution when License Status is ACTIVE', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );
      const req = buildRequest();

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('ALLOW');
      expect(res.scoped_grant).toBeDefined();
      expect(res.adr).toBeDefined();
      expect(res.adr?.pdp_decision).toBe('ALLOW');
    });

    test('Should HARD DENY execution immediately when License Status is REVOKED', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'REVOKED'
      );
      const req = buildRequest();

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('HARD_DENY');
      expect(res.decision_reason).toContain('HARD DENY: Subject License is REVOKED');
      expect(res.adr?.pdp_decision).toBe('HARD_DENY');
    });
  });

  // ── CATEGORY B: ENTITLEMENT STATUS & SNAPSHOT INTEGRITY ───────────
  describe('Category B: Entitlement Status & Snapshot Integrity', () => {
    test('Should DENY execution when Signed Entitlement Snapshot signature is tampered with', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );

      // Tamper with signature
      snapshot.ed25519_signature = '0000000000000000000000000000000000000000000000000000000000000000';
      const req = buildRequest();

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('Cryptographic signature Ed25519 verification failed');
    });

    test('Should DENY execution when Signed Entitlement Snapshot is expired (TTL elapsed)', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE',
        -100 // Expired 100 seconds ago
      );
      const req = buildRequest();

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('TTL elapsed');
    });
  });

  // ── CATEGORY C: CAPABILITY SCOPE ENFORCEMENT ──────────────────────
  describe('Category C: Capability Scope Enforcement', () => {
    test('Should DENY ungranted capability under FREE plan (e.g. marketplace.publish)', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-free-1111',
        sampleProductId,
        'FREE',
        'ACTIVE'
      );
      const req = buildRequest({
        requested_capability: 'marketplace.publish',
        requested_action: 'marketplace.publish',
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain("Capability 'marketplace.publish' not granted under plan 'FREE'");
    });

    test('Should ALLOW granted capability under PROFESSIONAL plan (e.g. marketplace.publish)', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );
      const req = buildRequest({
        requested_capability: 'marketplace.publish',
        requested_action: 'marketplace.publish',
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('ALLOW');
    });
  });

  // ── CATEGORY D: RESOURCE BUDGET & USAGE METER ENFORCEMENT ────────
  describe('Category D: Resource Budget & Usage Meter Enforcement', () => {
    test('Should DENY execution when CPU ms requested exceeds plan limits', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-free-1111',
        sampleProductId,
        'FREE',
        'ACTIVE'
      ); // FREE CPU limit = 5000ms
      const req = buildRequest({
        resource_budget: {
          requested_cpu_ms: 10000, // Exceeds 5000ms
        },
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('Requested CPU (10000ms) exceeds plan limit (5000ms)');
    });

    test('Should DENY execution when Token count requested exceeds plan limits', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-free-1111',
        sampleProductId,
        'FREE',
        'ACTIVE'
      ); // FREE token limit = 10000
      const req = buildRequest({
        resource_budget: {
          requested_tokens: 50000, // Exceeds 10000
        },
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('Requested Tokens (50000) exceed plan limit (10000)');
    });
  });

  // ── CATEGORY E: TENANT ISOLATION ENFORCEMENT ──────────────────────
  describe('Category E: Tenant Isolation Enforcement', () => {
    test('Should prevent cross-tenant capability scope leakage', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );

      const reqTenantA = buildRequest({ tenant_id: 'tenant-alpha' });
      const reqTenantB = buildRequest({ tenant_id: 'tenant-beta' });

      const resA = entitlementEngine.evaluateExecutionAuthorization(reqTenantA, snapshot);
      const resB = entitlementEngine.evaluateExecutionAuthorization(reqTenantB, snapshot);

      expect(resA.decision).toBe('ALLOW');
      expect(resB.decision).toBe('ALLOW');

      expect(resA.scoped_grant?.tenant_id).toBe('tenant-alpha');
      expect(resB.scoped_grant?.tenant_id).toBe('tenant-beta');
      expect(resA.adr?.tenant_id).toBe('tenant-alpha');
      expect(resB.adr?.tenant_id).toBe('tenant-beta');
    });
  });

  // ── CATEGORY F: TOCTOU REVOCATION EVIDENCE RACE PROTECTION ───────
  describe('Category F: TOCTOU Revocation Evidence Race Protection (Rule 15)', () => {
    test('Should DENY execution when revocation evidence is registered even if snapshot TTL is active', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE',
        86400,
        1 // Revocation version 1
      );
      const req = buildRequest();

      // First call ALLOW
      const res1 = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res1.decision).toBe('ALLOW');

      // Register revocation evidence (bump minimum version to 2)
      entitlementEngine.registerRevocationEvidence(sampleDeveloperId, 2);

      // Second call with stale snapshot (ver 1) ➔ DENY
      const res2 = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res2.decision).toBe('DENY');
      expect(res2.decision_reason).toContain('TOCTOU Revoked');
    });
  });

  // ── CATEGORY G: CAPABILITY-SPECIFIC OFFLINE POLICY ───────────────
  describe('Category G: Capability-Specific Offline Policy (UNKNOWN License State)', () => {
    test('Should ALLOW local workspace operations when License Status is UNKNOWN', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'UNKNOWN'
      );
      const req = buildRequest({
        requested_capability: 'workspace.open',
        requested_action: 'workspace.open',
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('ALLOW');
    });

    test('Should DENY protected capabilities (e.g. export) when License Status is UNKNOWN', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'UNKNOWN'
      );
      const req = buildRequest({
        requested_capability: 'export',
        requested_action: 'export',
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('DENY');
      expect(res.decision_reason).toContain('unavailable when license status is UNKNOWN');
    });
  });

  // ── CATEGORY H: AUDIT DECISION RECORD (ADR) INTEGRITY ────────────
  describe('Category H: Audit Decision Record Integrity', () => {
    test('Should generate immutable ADR record with 0 secret leaks', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );
      const req = buildRequest();

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('ALLOW');
      expect(res.adr).toBeDefined();

      const adrStr = JSON.stringify(res.adr);
      expect(adrStr).not.toContain('secret');
      expect(adrStr).not.toContain('password');
      expect(adrStr).not.toContain('api_key');
      expect(res.adr?.adr_id).toMatch(/^ADR-/);
    });
  });

  // ── CATEGORY I: RULE 16 COMMERCIAL / SECURITY SEPARATION PROOF ───
  describe('Category I: Rule 16 Commercial / Security Separation Proof', () => {
    test('Should HARD DENY customer system access when Pro Plan Entitlement is ACTIVE BUT Business Approval is FALSE', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );
      const req = buildRequest({
        requested_capability: 'connector.use',
        requested_action: 'sap.purchaseorder.read',
        connector_id: 'conn-sap-po-read',
        approval_context: {
          business_approved: false, // Business Approval missing!
          connection_authorized: true,
        },
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('HARD_DENY');
      expect(res.decision_reason).toContain('Rule 16');
      expect(res.decision_reason).toContain('Business Need Approval is FALSE');
    });

    test('Should HARD DENY customer system access when Pro Plan Entitlement is ACTIVE BUT Connection Authorization is FALSE', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );
      const req = buildRequest({
        requested_capability: 'connector.use',
        requested_action: 'sap.purchaseorder.read',
        connector_id: 'conn-sap-po-read',
        approval_context: {
          business_approved: true,
          connection_authorized: false, // Connection Authorization missing!
        },
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot);
      expect(res.decision).toBe('HARD_DENY');
      expect(res.decision_reason).toContain('Rule 16');
      expect(res.decision_reason).toContain('Connection Owner Authorization is FALSE');
    });

    test('Should ALLOW customer system access when Pro Plan + Business Approved + Connection Authorized are ALL TRUE', () => {
      const snapshot = entitlementEngine.issueSignedEntitlementSnapshot(
        sampleDeveloperId,
        'lic-pro-8888',
        sampleProductId,
        'PROFESSIONAL',
        'ACTIVE'
      );

      const req = buildRequest({
        requested_capability: 'connector.use',
        requested_action: 'PurchaseOrder.read',
        connector_id: 'conn-sap-po-read',
        approval_context: {
          business_approved: true,
          connection_authorized: true,
        },
      });

      const res = entitlementEngine.evaluateExecutionAuthorization(req, snapshot, 'sap.enterprise.internal');
      expect(res.decision).toBe('ALLOW');
      expect(res.scoped_grant).toBeDefined();
      expect(res.adr?.pdp_decision).toBe('ALLOW');
    });
  });
});
