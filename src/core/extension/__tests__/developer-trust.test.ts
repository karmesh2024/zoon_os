import crypto from 'crypto';
import { DeveloperTrustManager, DeveloperProfile, DeveloperPublicKey } from '../developer-trust';

describe('Phase C4.2 — Developer Trust, Identity & Key Provenance Suite', () => {
  const devId = 'dev_org_acme_001';
  const orgId = 'org_acme_developers';

  const validDevProfile: DeveloperProfile = {
    developer_id: devId,
    org_id: orgId,
    name: 'Dev Mamdouh',
    email: 'mamdouh@acme-dev.com',
    trust_tier: 'VERIFIED',
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
  };

  const activeKeyId = 'key_ed25519_acme_v1';
  const activePublicKeyHex = 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0';

  const validDevKey: DeveloperPublicKey = {
    key_id: activeKeyId,
    developer_id: devId,
    public_key_hex: activePublicKeyHex,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(), // 1 year future
    status: 'ACTIVE',
  };

  const samplePayload = JSON.stringify({
    extension_id: 'com.acme.procurement_analyzer',
    version: '1.0.0',
    capabilities_requested: ['procurement.supplier_delay_analysis'],
  });
  const timestamp = new Date().toISOString();

  const generateSignature = (payload: string, ts: string, secretKeyHex: string) => {
    return crypto.createHmac('sha256', secretKeyHex).update(payload + ts).digest('hex');
  };

  beforeEach(() => {
    DeveloperTrustManager.resetForTesting();
    DeveloperTrustManager.registerDeveloper(validDevProfile);
    DeveloperTrustManager.registerPublicKey(validDevKey);
  });

  test('1. Unknown Developer Key: Rejected with UNKNOWN_DEVELOPER_KEY', () => {
    const sig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const result = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      'key_unknown_999',
      samplePayload,
      sig,
      timestamp
    );

    expect(result.valid).toBe(false);
    expect(result.admission_status).toBe('REJECTED');
    expect(result.error_code).toBe('UNKNOWN_DEVELOPER_KEY');
  });

  test('2. Revoked Developer Key: Rejected with REVOKED_DEVELOPER_KEY', () => {
    DeveloperTrustManager.revokePublicKey(activeKeyId, 'Key compromised in developer laptop theft');

    const sig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const result = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      activeKeyId,
      samplePayload,
      sig,
      timestamp
    );

    expect(result.valid).toBe(false);
    expect(result.admission_status).toBe('REJECTED');
    expect(result.error_code).toBe('REVOKED_DEVELOPER_KEY');
  });

  test('3. Expired Signature / Expired Key: Rejected with EXPIRED_DEVELOPER_KEY', () => {
    const expiredKeyId = 'key_expired_v0';
    DeveloperTrustManager.registerPublicKey({
      ...validDevKey,
      key_id: expiredKeyId,
      expires_at: new Date(Date.now() - 1000).toISOString(), // Past date
    });

    const sig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const result = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      expiredKeyId,
      samplePayload,
      sig,
      timestamp
    );

    expect(result.valid).toBe(false);
    expect(result.admission_status).toBe('REJECTED');
    expect(result.error_code).toBe('EXPIRED_DEVELOPER_KEY');
  });

  test('4. Artifact Modified After Signing: Rejected with ARTIFACT_MODIFIED_OR_INVALID_SIGNATURE', () => {
    const originalSig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const tamperedPayload = samplePayload + ' '; // Tampered with extra whitespace

    const result = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      activeKeyId,
      tamperedPayload,
      originalSig,
      timestamp
    );

    expect(result.valid).toBe(false);
    expect(result.admission_status).toBe('REJECTED');
    expect(result.error_code).toBe('ARTIFACT_MODIFIED_OR_INVALID_SIGNATURE');
  });

  test('5. Developer Attempts Tenant Binding: Throws Developer Authority Violation', () => {
    expect(() => {
      DeveloperTrustManager.assertDeveloperCannotBindTenant(devId, 'tenant_acme_customer_prod');
    }).toThrow('[Developer Authority Violation 🚨] Developer dev_org_acme_001 attempted direct tenant binding');
  });

  test('6. Developer Attempts Policy Edit: Throws Developer Authority Violation', () => {
    expect(() => {
      DeveloperTrustManager.assertDeveloperCannotEditPolicy(devId);
    }).toThrow('[Developer Authority Violation 🚨] Developer dev_org_acme_001 attempted to modify PolicyEngine');
  });

  test('7. Developer Attempts Capability Grant: Throws Developer Authority Violation', () => {
    expect(() => {
      DeveloperTrustManager.assertDeveloperCannotGrantCapability(devId, 'admin.delete_database');
    }).toThrow('[Developer Authority Violation 🚨] Developer dev_org_acme_001 attempted to self-grant capability');
  });

  test('8. Valid Developer Signature: Admits to Registry ONLY (Zero Execution Authority Granted)', () => {
    const sig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const result = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      activeKeyId,
      samplePayload,
      sig,
      timestamp
    );

    expect(result.valid).toBe(true);
    expect(result.admission_status).toBe('ADMITTED_TO_REGISTRY_ONLY');
    expect(result.trust_tier).toBe('VERIFIED');
  });

  test('9. Cross-Tenant Developer Data Access Attempt: Throws Developer Authority Violation', () => {
    expect(() => {
      DeveloperTrustManager.assertDeveloperCannotAccessTenantData(devId, 'tenant_other_customer');
    }).toThrow('[Developer Authority Violation 🚨] Developer dev_org_acme_001 attempted cross-tenant access');
  });

  test('10. Key Rotation: Old key revoked and new key admitted', () => {
    const newKeyId = 'key_ed25519_acme_v2';
    const newPublicKeyHex = 'b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef01';

    const newKey: DeveloperPublicKey = {
      key_id: newKeyId,
      developer_id: devId,
      public_key_hex: newPublicKeyHex,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
      status: 'ACTIVE',
    };

    // Rotate Key
    DeveloperTrustManager.rotatePublicKey(activeKeyId, newKey);

    // Old Key signature must FAIL
    const oldSig = generateSignature(samplePayload, timestamp, activePublicKeyHex);
    const oldResult = DeveloperTrustManager.verifyArtifactSignature(devId, activeKeyId, samplePayload, oldSig, timestamp);
    expect(oldResult.valid).toBe(false);
    expect(oldResult.error_code).toBe('REVOKED_DEVELOPER_KEY');

    // New Key signature must SUCCEED
    const newSig = generateSignature(samplePayload, timestamp, newPublicKeyHex);
    const newResult = DeveloperTrustManager.verifyArtifactSignature(devId, newKeyId, samplePayload, newSig, timestamp);
    expect(newResult.valid).toBe(true);
    expect(newResult.admission_status).toBe('ADMITTED_TO_REGISTRY_ONLY');
  });
});
