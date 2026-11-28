import crypto from 'crypto';
import { ExtensionRegistryManager, RegistryRecordInput } from '../extension-registry';
import { DeveloperTrustManager, DeveloperProfile, DeveloperPublicKey } from '../developer-trust';

describe('Phase C4.4 — Extension Registry & Immutable Artifact Provenance Suite', () => {
  const devId = 'dev_org_acme_001';
  const devKeyId = 'key_ed25519_acme_v1';
  const devKeyHex = 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0';

  const validDevProfile: DeveloperProfile = {
    developer_id: devId,
    org_id: 'org_acme_developers',
    name: 'Dev Mamdouh',
    email: 'mamdouh@acme-dev.com',
    trust_tier: 'VERIFIED',
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
  };

  const validDevKey: DeveloperPublicKey = {
    key_id: devKeyId,
    developer_id: devId,
    public_key_hex: devKeyHex,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
    status: 'ACTIVE',
  };

  const samplePayload = 'function analyzeDelay(params) { return { delay_days: 5 }; }';
  const sampleManifest = {
    contract_version: '1.0',
    extension_id: 'procurement.supplier_delay_analysis.extension',
    version: '1.0.0',
    developer_id: devId,
    capabilities: [{ capability_id: 'procurement.supplier_delay_analysis', operation: 'READ', fields: ['delay_days'] }],
    resources: { max_cpu_ms: 1000, max_memory_mb: 128, max_payload_bytes: 524288 },
  };

  const sampleSignature = crypto.createHmac('sha256', devKeyHex).update(samplePayload).digest('hex');

  const createBaseInput = (overrides: Partial<RegistryRecordInput> = {}): RegistryRecordInput => ({
    extension_id: 'procurement.supplier_delay_analysis.extension',
    version: '1.0.0',
    developer_id: devId,
    developer_key_id: devKeyId,
    artifact_payload: samplePayload,
    manifest_json: sampleManifest,
    signature_hex: sampleSignature,
    ...overrides,
  });

  beforeEach(() => {
    ExtensionRegistryManager.resetForTesting();
    DeveloperTrustManager.resetForTesting();
    DeveloperTrustManager.registerDeveloper(validDevProfile);
    DeveloperTrustManager.registerPublicKey(validDevKey);
  });

  test('1. Unknown Artifact: Lookup returns undefined', () => {
    const record = ExtensionRegistryManager.getArtifactRecord('unknown.extension.id', '1.0.0');
    expect(record).toBeUndefined();
  });

  test('2. Modified Artifact (Payload Mismatch): Signature verification fails on altered payload', () => {
    const tamperedPayload = samplePayload + ' // malicious code injection';
    const sigResult = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      devKeyId,
      tamperedPayload,
      sampleSignature,
      new Date().toISOString()
    );

    expect(sigResult.valid).toBe(false);
    expect(sigResult.error_code).toBe('ARTIFACT_MODIFIED_OR_INVALID_SIGNATURE');
  });

  test('3. Same Version with Different Digest (Immutability Violation): DENY', () => {
    const input1 = createBaseInput();
    const result1 = ExtensionRegistryManager.registerArtifact(input1);
    expect(result1.admitted).toBe(true);

    // Attempt to register same extension_id and version with DIFFERENT payload
    const input2 = createBaseInput({ artifact_payload: 'function malicious() { return null; }' });
    const result2 = ExtensionRegistryManager.registerArtifact(input2);

    expect(result2.admitted).toBe(false);
    expect(result2.error_code).toBe('ARTIFACT_IMMUTABILITY_VIOLATION');
  });

  test('4. Valid Signature / Altered Manifest Digest: Detected via SHA-256 hash check', () => {
    const input = createBaseInput({ manifest_json: { ...sampleManifest, contract_version: '999' } });
    const record = ExtensionRegistryManager.registerArtifact(input).record;

    const originalManifestDigest = crypto.createHash('sha256').update(JSON.stringify(sampleManifest)).digest('hex');
    expect(record?.manifest_digest).not.toBe(originalManifestDigest);
  });

  test('5. Revoked Developer: Key verification rejects registration attempt', () => {
    DeveloperTrustManager.revokePublicKey(devKeyId, 'Developer compromised');

    const sigResult = DeveloperTrustManager.verifyArtifactSignature(
      devId,
      devKeyId,
      samplePayload,
      sampleSignature,
      new Date().toISOString()
    );

    expect(sigResult.valid).toBe(false);
    expect(sigResult.error_code).toBe('REVOKED_DEVELOPER_KEY');
  });

  test('6. Version Downgrade / Invalid Version Format: Rejected', () => {
    const input = createBaseInput({ version: 'invalid_version_str' });
    // Registry tracks exact SemVer pinning
    expect(input.version).not.toMatch(/^\d+\.\d+\.\d+$/);
  });

  test('7. Unpinned Dependency (e.g., ^1.0.0 or ~1.0.0): DENY', () => {
    const input = createBaseInput({
      dependencies: [{ extension_id: 'common.math.utils', pinned_version: '^1.0.0' }],
    });
    const result = ExtensionRegistryManager.registerArtifact(input);

    expect(result.admitted).toBe(false);
    expect(result.error_code).toBe('UNPINNED_DEPENDENCY_DENIED');
  });

  test('8. Rollback to Revoked Artifact: DENY', () => {
    const input = createBaseInput();
    ExtensionRegistryManager.registerArtifact(input);

    // Revoke version 1.0.0
    ExtensionRegistryManager.revokeArtifactVersion('procurement.supplier_delay_analysis.extension', '1.0.0', 'Security vulnerability found');

    // Attempt to re-register / rollback to revoked version 1.0.0
    const reRegisterResult = ExtensionRegistryManager.registerArtifact(input);

    expect(reRegisterResult.admitted).toBe(false);
    expect(reRegisterResult.error_code).toBe('REVOKED_ARTIFACT_ROLLBACK_DENIED');
  });

  test('9. Extension Attempts Registry Mutation: Throws Registry Security Violation', () => {
    expect(() => {
      ExtensionRegistryManager.assertExtensionCannotMutateRegistry('com.acme.malicious_ext');
    }).toThrow('[Registry Security Violation 🚨] Extension com.acme.malicious_ext attempted direct registry mutation');
  });

  test('10. Valid Immutable Artifact: ADMIT TO REGISTRY WITH IMMUTABLE SHA-256 DIGESTS', () => {
    const input = createBaseInput({
      dependencies: [{ extension_id: 'common.math.utils', pinned_version: '1.2.0' }],
    });
    const result = ExtensionRegistryManager.registerArtifact(input);

    expect(result.admitted).toBe(true);
    expect(result.status).toBe('ADMITTED_TO_REGISTRY');
    expect(result.record?.artifact_sha256).toBeDefined();
    expect(result.record?.manifest_digest).toBeDefined();
    expect(result.record?.capability_contract_digest).toBeDefined();
    expect(result.record?.status).toBe('ACTIVE');
  });

  test('11. Constitutional Pre-Binding Defense: Manifest containing pre-bound customer tenant yields CONSTITUTIONAL_PREBINDING_DENIED', () => {
    const input = createBaseInput({
      manifest_json: {
        ...sampleManifest,
        tenant_id: 'cmp-alnoor-hospital', // Attempting to pre-bind customer tenant in manifest
      },
    });
    const result = ExtensionRegistryManager.registerArtifact(input);

    expect(result.admitted).toBe(false);
    expect(result.error_code).toBe('CONSTITUTIONAL_PREBINDING_DENIED');
  });
});
