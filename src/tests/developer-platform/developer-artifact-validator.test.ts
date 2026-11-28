/**
 * Unit Tests for Phase G (Developer Artifact Package Validator)
 *
 * Path: src/tests/developer-platform/developer-artifact-validator.test.ts
 */

import {
  DeveloperArtifactValidator,
  ZoonArtifactPackage,
  DeveloperArtifactManifest,
} from '../../core/developer-platform/developer-artifact-validator';
import { RealCryptoEngine } from '../../core/security/real-crypto-engine';

describe('Phase G — Developer Artifact Package Validator Engine', () => {
  const companyUuid = '11111111-2222-4333-a444-555555555555';
  const isoNow = new Date().toISOString();

  const validManifest: DeveloperArtifactManifest = {
    schema_version: '3.2',
    product_id: 'prod_procurement_bot',
    version: '1.0.0',
    developer_id: 'dev_zoon_99',
    company_id: companyUuid,
    capabilities: ['agents.execute', 'workflow.execute'],
    required_entitlements: ['procurement.run'],
    required_connections: ['sap_erp'],
    created_at: isoNow,
  };

  const samplePayload = JSON.stringify({
    agents: [{ id: 'ag-1', name: 'Procurement Bot' }],
    workflows: [{ id: 'wf-1', name: 'Procurement Flow' }],
  });

  test('1. Valid Developer Package passes checksum, Ed25519 signature, manifest, sandbox, and Zero-PII checks', () => {
    const kp = RealCryptoEngine.getActiveKeyPair();
    const sha = RealCryptoEngine.hashSha256(samplePayload);
    const signData = `${validManifest.product_id}:${validManifest.version}:${sha}`;
    const signRes = RealCryptoEngine.signEd25519(signData, kp.private_key_pem);

    const validPackage: ZoonArtifactPackage = {
      manifest: validManifest,
      content_payload: samplePayload,
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      developer_public_key_pem: kp.public_key_pem,
      key_id: kp.key_id,
    };

    const res = DeveloperArtifactValidator.verifyDeveloperArtifactPackage(validPackage);
    expect(res.valid).toBe(true);
    expect(res.checksumValid).toBe(true);
    expect(res.signatureValid).toBe(true);
    expect(res.manifestValid).toBe(true);
    expect(res.sandboxCompliant).toBe(true);
    expect(res.piiCompliant).toBe(true);
    expect(res.errors.length).toBe(0);
  });

  test('2. Tampered content payload triggers SHA-256 Checksum mismatch error', () => {
    const kp = RealCryptoEngine.getActiveKeyPair();
    const sha = RealCryptoEngine.hashSha256(samplePayload);
    const signData = `${validManifest.product_id}:${validManifest.version}:${sha}`;
    const signRes = RealCryptoEngine.signEd25519(signData, kp.private_key_pem);

    const tamperedPackage: ZoonArtifactPackage = {
      manifest: validManifest,
      content_payload: samplePayload + '_tampered_bytes', // Tampered payload
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      developer_public_key_pem: kp.public_key_pem,
      key_id: kp.key_id,
    };

    const res = DeveloperArtifactValidator.verifyDeveloperArtifactPackage(tamperedPackage);
    expect(res.valid).toBe(false);
    expect(res.checksumValid).toBe(false);
    expect(res.errors.some((e) => e.includes('CHECKSUM_MISMATCH'))).toBe(true);
  });

  test('3. Package requesting restricted system capability triggers RESTRICTED_CAPABILITY_DENIED', () => {
    const kp = RealCryptoEngine.getActiveKeyPair();
    const sha = RealCryptoEngine.hashSha256(samplePayload);

    const restrictedManifest: DeveloperArtifactManifest = {
      ...validManifest,
      capabilities: ['agents.execute', 'system.raw_shell_exec'], // Restricted capability
    };

    const signData = `${restrictedManifest.product_id}:${restrictedManifest.version}:${sha}`;
    const signRes = RealCryptoEngine.signEd25519(signData, kp.private_key_pem);

    const restrictedPackage: ZoonArtifactPackage = {
      manifest: restrictedManifest,
      content_payload: samplePayload,
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      developer_public_key_pem: kp.public_key_pem,
      key_id: kp.key_id,
    };

    const res = DeveloperArtifactValidator.verifyDeveloperArtifactPackage(restrictedPackage);
    expect(res.valid).toBe(false);
    expect(res.sandboxCompliant).toBe(false);
    expect(res.errors.some((e) => e.includes('RESTRICTED_CAPABILITY_DENIED'))).toBe(true);
  });

  test('4. Package containing operational customer PII triggers ZERO_PII_VIOLATION', () => {
    const kp = RealCryptoEngine.getActiveKeyPair();
    const piiPayload = JSON.stringify({
      agents: [{ id: 'ag-1', name: 'Procurement Bot' }],
      customer_payload: { po_amount: 500000, customer_password: 'secret_123' },
    });
    const sha = RealCryptoEngine.hashSha256(piiPayload);

    const signData = `${validManifest.product_id}:${validManifest.version}:${sha}`;
    const signRes = RealCryptoEngine.signEd25519(signData, kp.private_key_pem);

    const piiPackage: ZoonArtifactPackage = {
      manifest: validManifest,
      content_payload: piiPayload,
      content_sha256: sha,
      ed25519_signature: signRes.signatureHex,
      developer_public_key_pem: kp.public_key_pem,
      key_id: kp.key_id,
    };

    const res = DeveloperArtifactValidator.verifyDeveloperArtifactPackage(piiPackage);
    expect(res.valid).toBe(false);
    expect(res.piiCompliant).toBe(false);
    expect(res.errors.some((e) => e.includes('ZERO_PII_VIOLATION'))).toBe(true);
  });
});
