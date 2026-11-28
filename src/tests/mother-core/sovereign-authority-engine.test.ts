/**
 * Unit Tests for Gate 3 (E5 & E6.5 Dual-Axis Authority & Parametric Signed Tokens)
 *
 * Path: src/tests/mother-core/sovereign-authority-engine.test.ts
 */

import {
  SignedEntitlementTokenService,
  SignedEntitlementToken,
  EntitlementTokenPayload,
} from '../../core/mother-core/signed-entitlement-token-service';
import { SovereignAuthorityEngine } from '../../core/mother-core/sovereign-authority-engine';

describe('Gate 3 — E5 & E6.5 Dual-Axis Authority & Parametric Signed Entitlements', () => {
  const validUuidToken = '11111111-2222-4333-a444-555555555555';
  const validUuidCompany = '22222222-3333-4444-b555-666666666666';
  const validUuidArtifact = '33333333-4444-4555-a666-777777777777';

  const basePayload: EntitlementTokenPayload = {
    token_id: validUuidToken,
    schema_version: '3.2',
    developer_id: 'dev_zoon_77',
    company_id: validUuidCompany,
    tenant_id: 'tenant_acme',
    product_id: 'prod_procurement_suite',
    artifact_id: validUuidArtifact,
    capabilities: ['agents.execute', 'workflow.execute', 'enterprise_connectors'],
    commercial_state: 'ACTIVE',
    security_state: 'CLEAR',
    offline_policy: {
      tier: 'PROFESSIONAL',
      offline_grace_hours: 72,
      allow_offline_execution: true,
    },
    issued_at: '2026-09-22T00:00:00.000Z',
    expires_at: '2027-09-22T00:00:00.000Z',
    last_online_sync: '2026-09-22T00:00:00.000Z',
  };

  test('1. Valid Ed25519 Signed Token verifies locally & permits PDP/PEP execution', () => {
    const signedToken = SignedEntitlementTokenService.issueSignedToken(basePayload);
    const decision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'agents.execute',
      targetArtifactId: validUuidArtifact,
      targetArtifactSha256: 'a'.repeat(64),
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(decision.allow).toBe(true);
    expect(decision.decisionCode).toBe('ALLOW_EXECUTION');
  });

  test('2. Dual-Axis Override: Security REVOKED strictly overrides Commercial ACTIVE', () => {
    const revokedPayload: EntitlementTokenPayload = {
      ...basePayload,
      commercial_state: 'ACTIVE', // Commercial is ACTIVE
      security_state: 'REVOKED',  // But Security is REVOKED
    };

    const signedToken = SignedEntitlementTokenService.issueSignedToken(revokedPayload);
    const decision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'agents.execute',
      targetArtifactId: validUuidArtifact,
      targetArtifactSha256: 'a'.repeat(64),
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(decision.allow).toBe(false);
    expect(decision.decisionCode).toBe('DENY_SECURITY_REVOKED');
    expect(decision.effectiveSecurityState).toBe('REVOKED');
  });

  test('3. Customer Independence Principle: Developer License Expiration blocks Dev Plane exports, but allows Customer Runtimes', () => {
    // 1. Developer License is EXPIRED
    const devDecision = SovereignAuthorityEngine.evaluateDeveloperWorkspaceBuildAccess({
      developerId: 'dev_zoon_77',
      developerLicenseStatus: 'EXPIRED',
      securityState: 'CLEAR',
    });

    expect(devDecision.allow).toBe(false);
    expect(devDecision.decisionCode).toBe('DENY_DEVELOPER_BUILD_EXPIRED');

    // 2. Customer Runtime using previously signed token remains ALLOWED
    const signedToken = SignedEntitlementTokenService.issueSignedToken(basePayload);
    const customerDecision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'agents.execute',
      targetArtifactId: validUuidArtifact,
      targetArtifactSha256: 'a'.repeat(64),
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(customerDecision.allow).toBe(true);
  });

  test('4. Parametric Offline Grace Evaluation: 72h grace allowed at 50h offline, DENIED at 73h offline', () => {
    const expiredPayload: EntitlementTokenPayload = {
      ...basePayload,
      expires_at: '2026-09-20T00:00:00.000Z', // Token expired 2 days ago
      last_online_sync: '2026-09-20T00:00:00.000Z',
    };
    const signedToken = SignedEntitlementTokenService.issueSignedToken(expiredPayload);

    // Case A: 50h offline (within 72h grace)
    const decision50h = SignedEntitlementTokenService.verifySignedTokenLocally(
      signedToken,
      '2026-09-22T02:00:00.000Z', // 50 hours after sync
      true // Offline mode
    );
    expect(decision50h.valid).toBe(true);

    // Case B: 73h offline (exceeds 72h grace)
    const decision73h = SignedEntitlementTokenService.verifySignedTokenLocally(
      signedToken,
      '2026-09-23T01:00:00.000Z', // 73 hours after sync
      true // Offline mode
    );
    expect(decision73h.valid).toBe(false);
    expect(decision73h.code).toBe('OFFLINE_GRACE_EXCEEDED');
  });

  test('5. Tampered Token Signature or Payload Mismatch is REJECTED', () => {
    const signedToken = SignedEntitlementTokenService.issueSignedToken(basePayload);

    // Tamper with payload after signing
    const tamperedToken: SignedEntitlementToken = {
      ...signedToken,
      payload: {
        ...signedToken.payload,
        capabilities: ['*'], // Escalated privileges
      },
    };

    const decision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: tamperedToken,
      requestedCapability: 'unauthorized_capability',
      targetArtifactId: validUuidArtifact,
      targetArtifactSha256: 'a'.repeat(64),
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(decision.allow).toBe(false);
    expect(decision.decisionCode).toBe('DENY_TOKEN_INVALID');
  });
});
