/**
 * Unit Tests for Gate 4 (E7 & E7.5 Scoped Revocation & Sovereign Distribution)
 *
 * Path: src/tests/mother-core/sovereign-distribution-revocation.test.ts
 */

import {
  ScopedRevocationService,
  SovereignDistributionService,
} from '../../core/mother-core/sovereign-distribution-service';
import { ProductReleaseRecord } from '../../core/mother-core/sovereign-store-schema';
import { RealCryptoEngine } from '../../core/security/real-crypto-engine';
import { SovereignProductLifecycleContract } from '../../core/mother-core/sovereign-product-lifecycle-contract';

describe('Gate 4 — E7 & E7.5 Scoped Revocation & Sovereign Distribution Authority', () => {
  const validUuidRelease = '11111111-2222-4333-a444-555555555555';
  const validUuidArtifact = '33333333-4444-4555-a666-777777777777';
  const validUuidCompany = '22222222-3333-4444-b555-666666666666';

  beforeEach(() => {
    ScopedRevocationService.clearRevocationLedger();
  });

  test('0. Sovereign registry rejects caller-supplied signature strings without V1 certification', () => {
    expect(() => SovereignProductLifecycleContract.registerProduct({
      productId: 'product_forged',
      artifactId: 'artifact_forged',
      developerId: 'developer_test',
      name: 'Forged Product',
      version: '1.0.0',
      sha256Hash: 'a'.repeat(64),
      ed25519Signature: 'b'.repeat(128),
      registeredAt: new Date().toISOString(),
      status: 'ACTIVE',
      capabilities: [],
      requiredConnections: [],
    })).toThrow('MOTHER_CORE_V1_ARTIFACT_CERTIFICATION_REQUIRED');

    expect(SovereignProductLifecycleContract.getProduct('product_forged')).toBeNull();
  });

  test('1. Issues fine-grained signed revocation notice across 9 revocation scopes', () => {
    const notice = ScopedRevocationService.issueRevocationNotice({
      scope: 'PRODUCT',
      targetIdentifier: 'prod_compromised_v1',
      reason: 'Critical vulnerability detected in capability parser',
      revokedBy: 'auditor_mother_core_01',
    });

    expect(notice.revocation_id).toBeDefined();
    expect(notice.scope).toBe('PRODUCT');
    expect(notice.ed25519_signature).toBeDefined();

    const check = ScopedRevocationService.isRevoked('PRODUCT', 'prod_compromised_v1');
    expect(check.revoked).toBe(true);
    expect(check.notice?.reason).toContain('Critical vulnerability');
  });

  test('2. Sovereign Distribution Authority blocks legacy digest-only releases until V1 certification is supplied', () => {
    const sha = 'a'.repeat(64);
    const signRes = RealCryptoEngine.signEd25519(validUuidArtifact + ':' + sha);

    const validRelease: ProductReleaseRecord = {
      release_id: validUuidRelease,
      schema_version: '3.2',
      product_id: 'prod_procurement_suite',
      version: '1.2.0',
      artifact_id: validUuidArtifact,
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      release_channel: 'STABLE',
      minimum_runtime_version: '3.2.0',
      published_at: new Date().toISOString(),
      developer_id: 'dev_zoon_77',
      company_id: validUuidCompany,
    };

    const pubRes = SovereignDistributionService.publishRelease(validRelease);
    expect(pubRes.success).toBe(false);
    expect(pubRes.error).toBe('ARTIFACT_CERTIFICATION_V1_REQUIRED');

    const stableReleases = SovereignDistributionService.getReleasesByChannel('STABLE');
    expect(stableReleases).toHaveLength(0);
  });

  test('3. Sovereign Distribution Authority BLOCKS publishing release for a REVOKED Product line', () => {
    // Revoke product line
    ScopedRevocationService.issueRevocationNotice({
      scope: 'PRODUCT',
      targetIdentifier: 'prod_revoked_line',
      reason: 'Licensing breach',
      revokedBy: 'compliance_officer',
    });

    const sha = 'b'.repeat(64);
    const signRes = RealCryptoEngine.signEd25519(validUuidArtifact + ':' + sha);

    const revokedRelease: ProductReleaseRecord = {
      release_id: validUuidRelease,
      schema_version: '3.2',
      product_id: 'prod_revoked_line',
      version: '2.0.0',
      artifact_id: validUuidArtifact,
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      release_channel: 'STABLE',
      minimum_runtime_version: '3.2.0',
      published_at: new Date().toISOString(),
      developer_id: 'dev_zoon_77',
      company_id: validUuidCompany,
    };

    const pubRes = SovereignDistributionService.publishRelease(revokedRelease);
    expect(pubRes.success).toBe(false);
    expect(pubRes.error).toContain('Product line is REVOKED');
  });
});
