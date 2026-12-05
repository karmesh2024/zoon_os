/**
 * Zoon Enterprise AI OS v3.2 — Gate 5 (E8 Constitutional End-to-End Certification)
 * Runs 5 Complete E2E Constitutional Scenarios validating Sovereign Control Plane vs Runtime Separation,
 * Zero-PII Storage Boundaries, Developer Expiry Independence, Ed25519 Cryptographic Integrity, and Scoped Revocation.
 *
 * Path: src/tests/mother-core/constitutional-e2e-certification.test.ts
 */

import { assertZeroPIIBoundary, validateDomainOwnershipBoundary } from '../../core/mother-core/sovereign-data-ownership-contract';
import { MotherCoreSovereignStore, ConnectIntegrationStore, BusinessDomainStore } from '../../core/mother-core/sovereign-repository-service';
import { SignedEntitlementTokenService, EntitlementTokenPayload } from '../../core/mother-core/signed-entitlement-token-service';
import { SovereignAuthorityEngine } from '../../core/mother-core/sovereign-authority-engine';
import { ScopedRevocationService, SovereignDistributionService } from '../../core/mother-core/sovereign-distribution-service';
import { ProductReleaseRecord } from '../../core/mother-core/sovereign-store-schema';
import { RealCryptoEngine } from '../../core/security/real-crypto-engine';

describe('Gate 5 — E8 Constitutional End-to-End Certification Suite', () => {
  const devId = 'dev_acme_innovations_99';
  const companyUuid = '11111111-2222-4333-a444-555555555555';
  const artifactUuid = '22222222-3333-4444-b555-666666666666';
  const releaseUuid = '33333333-4444-4555-a666-777777777777';
  const tokenUuid = '44444444-5555-4666-a777-888888888888';
  const connectionUuid = '55555555-6666-4777-a888-999999999999';

  beforeEach(() => {
    ScopedRevocationService.clearRevocationLedger();
  });

  test('Scenario A: Legacy release publication is blocked while independent runtime token checks remain separate', () => {
    const isoNow = new Date().toISOString();
    const sha256Hash = RealCryptoEngine.hashSha256('agent_procurement_bot_v1_code');
    const signRes = RealCryptoEngine.signEd25519(artifactUuid + ':' + sha256Hash);

    // 1. Mother Core registers Developer License
    MotherCoreSovereignStore.saveDeveloperLicense({
      license_id: companyUuid,
      schema_version: '3.2',
      developer_id: devId,
      company_name: 'Acme Innovations LLC',
      plan_tier: 'ENTERPRISE',
      license_status: 'ACTIVE',
      issued_at: isoNow,
      expires_at: '2028-01-01T00:00:00.000Z',
      ed25519_signature: signRes.signatureHex,
    });

    // 2. Publish Signed Release
    const releaseRecord: ProductReleaseRecord = {
      release_id: releaseUuid,
      schema_version: '3.2',
      product_id: 'prod_procurement_automator',
      version: '1.0.0',
      artifact_id: artifactUuid,
      content_sha256: sha256Hash,
      ed25519_signature: signRes.signatureHex,
      release_channel: 'STABLE',
      minimum_runtime_version: '3.2.0',
      published_at: isoNow,
      developer_id: devId,
      company_id: companyUuid,
    };
    const pubRes = SovereignDistributionService.publishRelease(releaseRecord);
    expect(pubRes.success).toBe(false);
    expect(pubRes.error).toBe('ARTIFACT_CERTIFICATION_V1_REQUIRED');
    expect(SovereignDistributionService.getReleasesByChannel('STABLE')).toHaveLength(0);

    // 3. Customer Connect Integration Setup with Secret Vault Isolation
    ConnectIntegrationStore.saveConnection({
      connection_id: connectionUuid,
      schema_version: '3.2',
      customer_org_id: 'cust_org_global_corp',
      tenant_id: 'tenant_main',
      connection_name: 'SAP ERP Procurement Endpoint',
      integration_method: 'REST_API',
      endpoint_url: 'https://sap.globalcorp.com/api',
      scope: ['procurement.execute'],
      credential_reference: 'cred_ref_vault_7712',
      status: 'AUTHORIZED',
      created_by: 'admin_global',
      approved_by: 'connection_owner_global',
      approved_at: isoNow,
    });

    // 4. Issue Signed Entitlement Token
    const tokenPayload: EntitlementTokenPayload = {
      token_id: tokenUuid,
      schema_version: '3.2',
      developer_id: devId,
      company_id: companyUuid,
      tenant_id: 'tenant_main',
      product_id: 'prod_procurement_automator',
      artifact_id: artifactUuid,
      capabilities: ['procurement.execute', 'agents.execute'],
      commercial_state: 'ACTIVE',
      security_state: 'CLEAR',
      offline_policy: { tier: 'ENTERPRISE', offline_grace_hours: 168, allow_offline_execution: true },
      issued_at: isoNow,
      expires_at: '2027-01-01T00:00:00.000Z',
      last_online_sync: isoNow,
    };
    const signedToken = SignedEntitlementTokenService.issueSignedToken(tokenPayload);

    // 5. Customer Runtime Execution Evaluation via PDP/PEP
    const decision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'procurement.execute',
      targetArtifactId: artifactUuid,
      targetArtifactSha256: sha256Hash,
      currentIsoTime: isoNow,
    });

    expect(decision.allow).toBe(true);
    expect(decision.decisionCode).toBe('ALLOW_EXECUTION');
  });

  test('Scenario B: Developer License Expiration blocks Dev Plane exports, but Customer Runtimes execute cleanly', () => {
    // 1. Dev Plane attempt to build with EXPIRED license
    const devDecision = SovereignAuthorityEngine.evaluateDeveloperWorkspaceBuildAccess({
      developerId: devId,
      developerLicenseStatus: 'EXPIRED',
      securityState: 'CLEAR',
    });
    expect(devDecision.allow).toBe(false);
    expect(devDecision.decisionCode).toBe('DENY_DEVELOPER_BUILD_EXPIRED');

    // 2. Customer Runtime executing previously signed active entitlement token
    const tokenPayload: EntitlementTokenPayload = {
      token_id: tokenUuid,
      schema_version: '3.2',
      developer_id: devId,
      company_id: companyUuid,
      tenant_id: 'tenant_main',
      product_id: 'prod_procurement_automator',
      artifact_id: artifactUuid,
      capabilities: ['procurement.execute'],
      commercial_state: 'ACTIVE',
      security_state: 'CLEAR',
      offline_policy: { tier: 'ENTERPRISE', offline_grace_hours: 168, allow_offline_execution: true },
      issued_at: '2026-01-01T00:00:00.000Z',
      expires_at: '2028-01-01T00:00:00.000Z',
      last_online_sync: '2026-09-22T00:00:00.000Z',
    };
    const signedToken = SignedEntitlementTokenService.issueSignedToken(tokenPayload);

    const runtimeDecision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'procurement.execute',
      targetArtifactId: artifactUuid,
      targetArtifactSha256: 'sha256_valid',
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(runtimeDecision.allow).toBe(true);
    expect(runtimeDecision.decisionCode).toBe('ALLOW_EXECUTION');
  });

  test('Scenario C: Tampered Artifact ID mismatch triggers DENY_ARTIFACT_TAMPERED', () => {
    const tokenPayload: EntitlementTokenPayload = {
      token_id: tokenUuid,
      schema_version: '3.2',
      developer_id: devId,
      company_id: companyUuid,
      tenant_id: 'tenant_main',
      product_id: 'prod_procurement_automator',
      artifact_id: artifactUuid,
      capabilities: ['procurement.execute'],
      commercial_state: 'ACTIVE',
      security_state: 'CLEAR',
      offline_policy: { tier: 'ENTERPRISE', offline_grace_hours: 168, allow_offline_execution: true },
      issued_at: '2026-01-01T00:00:00.000Z',
      expires_at: '2028-01-01T00:00:00.000Z',
      last_online_sync: '2026-09-22T00:00:00.000Z',
    };
    const signedToken = SignedEntitlementTokenService.issueSignedToken(tokenPayload);

    const tamperedArtifactUuid = '99999999-9999-4999-a999-999999999999';
    const runtimeDecision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'procurement.execute',
      targetArtifactId: tamperedArtifactUuid, // Mismatched artifact
      targetArtifactSha256: 'sha256_tampered',
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(runtimeDecision.allow).toBe(false);
    expect(runtimeDecision.decisionCode).toBe('DENY_ARTIFACT_TAMPERED');
  });

  test('Scenario D: Security Revocation Notice strictly overrides Commercial ACTIVE', () => {
    const tokenPayload: EntitlementTokenPayload = {
      token_id: tokenUuid,
      schema_version: '3.2',
      developer_id: devId,
      company_id: companyUuid,
      tenant_id: 'tenant_main',
      product_id: 'prod_procurement_automator',
      artifact_id: artifactUuid,
      capabilities: ['procurement.execute'],
      commercial_state: 'ACTIVE', // Commercial is ACTIVE
      security_state: 'REVOKED',  // Security is REVOKED
      offline_policy: { tier: 'ENTERPRISE', offline_grace_hours: 168, allow_offline_execution: true },
      issued_at: '2026-01-01T00:00:00.000Z',
      expires_at: '2028-01-01T00:00:00.000Z',
      last_online_sync: '2026-09-22T00:00:00.000Z',
    };
    const signedToken = SignedEntitlementTokenService.issueSignedToken(tokenPayload);

    const runtimeDecision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'procurement.execute',
      targetArtifactId: artifactUuid,
      targetArtifactSha256: 'sha256_valid',
      currentIsoTime: '2026-09-22T12:00:00.000Z',
    });

    expect(runtimeDecision.allow).toBe(false);
    expect(runtimeDecision.decisionCode).toBe('DENY_SECURITY_REVOKED');
    expect(runtimeDecision.effectiveSecurityState).toBe('REVOKED');
  });

  test('Scenario E: Zero-PII Boundary Enforcement REJECTS Customer Operational Payloads in Mother Core', () => {
    const rawCustomerPayload = {
      customer_name: 'شركة النفط العربية',
      purchase_orders: [{ po_id: 'PO-88912', amount: 5000000, supplier: 'Aramco' }],
      employee_salaries: [{ name: 'أحمد علي', salary: 45000 }],
    };

    const piiCheck = assertZeroPIIBoundary(rawCustomerPayload);
    expect(piiCheck.allowed).toBe(false);
    expect(piiCheck.violationReason).toContain('CONSTITUTIONAL_VIOLATION [E0]');

    const domainBoundaryCheck = validateDomainOwnershipBoundary('CUSTOMER_OPERATIONAL', 'mother_core_sovereign_store');
    expect(domainBoundaryCheck.allowed).toBe(false);
    expect(domainBoundaryCheck.reason).toContain('CONSTITUTIONAL_DENIED [E0]');
  });
});
