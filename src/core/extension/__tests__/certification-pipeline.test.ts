import crypto from 'crypto';
import { ExtensionCertificationPipeline, ExtensionSubmissionRequest } from '../certification-pipeline';
import { DeveloperTrustManager, DeveloperProfile, DeveloperPublicKey } from '../developer-trust';
import { ExtensionRegistryManager } from '../extension-registry';

describe('Phase C4.5 — Certification Pipeline & Unified Admission Orchestrator Suite', () => {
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

  const validPayload = 'function analyzeDelay(params) { return { delay_days: 5 }; }';
  const validManifest = {
    contract_version: '1.0',
    extension_id: 'procurement.supplier_delay_analysis.extension',
    version: '1.0.0',
    developer_id: devId,
    capabilities: [{ capability_id: 'procurement.supplier_delay_analysis', operation: 'READ', fields: ['delay_days'] }],
    network: { egress: true, allowed_domains: ['api.supplier-portal.com'] },
    credentials: { mode: 'NONE', allowed_references: [] },
    state: { mode: 'NONE', namespace: '' },
    llm: { allowed: false },
    resources: { max_cpu_ms: 1000, max_memory_mb: 128, max_payload_bytes: 524288 },
  };

  const timestamp = new Date().toISOString();
  const validSignature = crypto.createHmac('sha256', devKeyHex).update(validPayload + timestamp).digest('hex');

  const createBaseSubmission = (overrides: Partial<ExtensionSubmissionRequest> = {}): ExtensionSubmissionRequest => ({
    extension_id: 'procurement.supplier_delay_analysis.extension',
    version: '1.0.0',
    developer_id: devId,
    developer_key_id: devKeyId,
    signature_hex: validSignature,
    timestamp,
    manifest_json: validManifest,
    artifact_payload: validPayload,
    target_residency_region: 'SAUDI_LOCAL',
    ...overrides,
  });

  beforeEach(() => {
    ExtensionCertificationPipeline.resetForTesting();
    ExtensionRegistryManager.resetForTesting();
    DeveloperTrustManager.resetForTesting();
    DeveloperTrustManager.registerDeveloper(validDevProfile);
    DeveloperTrustManager.registerPublicKey(validDevKey);
  });

  test('1. Valid Compliant Submission: Passes Certification and marked RUNTIME_ELIGIBLE', () => {
    const req = createBaseSubmission();
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(true);
    expect(report.status).toBe('CERTIFIED');
    expect(report.runtime_eligibility).toBe(true);
    expect(report.failure_reasons.length).toBe(0);
  });

  test('2. Failed Manifest Check: Fails certification with Manifest Error', () => {
    const req = createBaseSubmission({ manifest_json: { invalid: 'manifest' } });
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(false);
    expect(report.status).toBe('REJECTED');
    expect(report.runtime_eligibility).toBe(false);
    expect(report.failure_reasons.some(r => r.includes('Manifest Validation Failed'))).toBe(true);
  });

  test('3. Failed Developer Signature: Fails certification with Trust Error', () => {
    const req = createBaseSubmission({ signature_hex: 'invalid_signature_hex' });
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(false);
    expect(report.status).toBe('REJECTED');
    expect(report.failure_reasons.some(r => r.includes('Developer Trust Check Failed'))).toBe(true);
  });

  test('4. Failed Registry Immutable Digest Check: Re-submitting altered payload for same version fails', () => {
    const req1 = createBaseSubmission();
    ExtensionCertificationPipeline.certifyExtension(req1);

    // Attempt to certify same extension_id and version with DIFFERENT payload
    const req2 = createBaseSubmission({ artifact_payload: 'function alteredPayload() { return null; }' });
    const report2 = ExtensionCertificationPipeline.certifyExtension(req2);

    expect(report2.certified).toBe(false);
    expect(report2.failure_reasons.some(r => r.includes('Registry Admission Failed'))).toBe(true);
  });

  test('5. Static Security Abuse - Forbidden eval(): Fails Static Analysis', () => {
    const dangerousPayload = 'function run(code) { eval(code); }';
    const dangerousSig = crypto.createHmac('sha256', devKeyHex).update(dangerousPayload + timestamp).digest('hex');

    const req = createBaseSubmission({ artifact_payload: dangerousPayload, signature_hex: dangerousSig });
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(false);
    expect(report.failure_reasons.some(r => r.includes('FORBIDDEN_EVAL_USAGE'))).toBe(true);
  });

  test('6. Static Security Abuse - Forbidden process.env: Fails Static Analysis', () => {
    const dangerousPayload = 'const secret = process.env.DATABASE_PASSWORD;';
    const dangerousSig = crypto.createHmac('sha256', devKeyHex).update(dangerousPayload + timestamp).digest('hex');

    const req = createBaseSubmission({ artifact_payload: dangerousPayload, signature_hex: dangerousSig });
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(false);
    expect(report.failure_reasons.some(r => r.includes('FORBIDDEN_PROCESS_ENV_ACCESS'))).toBe(true);
  });

  test('7. Residency Target Conflict: Local-only manifest deployed to external region fails', () => {
    const localOnlyManifest = {
      ...validManifest,
      network: { egress: false, allowed_domains: [] },
    };
    const req = createBaseSubmission({
      manifest_json: localOnlyManifest,
      target_residency_region: 'US',
    });
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(false);
    expect(report.failure_reasons.some(r => r.includes('Residency Qualification Failed'))).toBe(true);
  });

  test('8. Certified Extension attempting to claim tenant data: Throws Boundary Error', () => {
    expect(() => {
      ExtensionCertificationPipeline.assertCertificationDoesNotGrantTenantData('procurement.supplier_delay_analysis.extension', 'tenant_saudi_aramco');
    }).toThrow('[Certification Authority Boundary 🚨] Extension procurement.supplier_delay_analysis.extension is certified (RUNTIME_ELIGIBLE) but CANNOT access tenant tenant_saudi_aramco data');
  });

  test('9. Certification Revocation: Revokes RUNTIME_ELIGIBLE flag immediately', () => {
    const req = createBaseSubmission();
    const report = ExtensionCertificationPipeline.certifyExtension(req);
    expect(report.certified).toBe(true);

    // Revoke Certification
    ExtensionCertificationPipeline.revokeCertification('procurement.supplier_delay_analysis.extension', '1.0.0', 'Zero-day vulnerability reported');

    // Re-verification check
    const reportRevoked = ExtensionCertificationPipeline.certifyExtension(req); // Or check store status
    expect(reportRevoked.certified).toBe(false);
  });

  test('10. End-to-End Orchestrated Pipeline Gate Validation: Full Pipeline Success', () => {
    const req = createBaseSubmission();
    const report = ExtensionCertificationPipeline.certifyExtension(req);

    expect(report.certified).toBe(true);
    expect(report.checks.length).toBe(5);
    expect(report.checks.every(c => c.passed)).toBe(true);
  });
});
