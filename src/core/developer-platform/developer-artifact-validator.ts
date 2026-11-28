/**
 * Zoon Enterprise AI OS v3.2 — Phase G: Developer Artifact Package Validator Engine
 * Validates Developer Artifact Packages before distribution or local standalone workspace loading:
 * Checksum SHA-256 verification ➔ Ed25519 Cryptographic Signature Check ➔
 * Manifest Schema Validation ➔ Sandbox Capability Compliance ➔ Zero-PII Boundary Check.
 *
 * Path: src/core/developer-platform/developer-artifact-validator.ts
 */

import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { assertZeroPIIBoundary } from '../mother-core/sovereign-data-ownership-contract';

export const DeveloperArtifactManifestSchema = z.object({
  schema_version: z.literal('3.2'),
  product_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  developer_id: z.string().min(1),
  company_id: z.string().uuid(),
  capabilities: z.array(z.string()),
  required_entitlements: z.array(z.string()),
  required_connections: z.array(z.string()),
  created_at: z.string().datetime(),
}).strict();

export type DeveloperArtifactManifest = z.infer<typeof DeveloperArtifactManifestSchema>;

export interface ZoonArtifactPackage {
  manifest: DeveloperArtifactManifest;
  content_payload: string; // Serialized agent/workflow/swarm payload
  content_sha256: string;
  ed25519_signature: string;
  developer_public_key_pem: string;
  key_id: string;
}

export interface PackageValidationResult {
  valid: boolean;
  checksumValid: boolean;
  signatureValid: boolean;
  manifestValid: boolean;
  sandboxCompliant: boolean;
  piiCompliant: boolean;
  errors: string[];
  manifest?: DeveloperArtifactManifest;
}

// Forbidden capabilities for uncertified community packages
const RESTRICTED_SYSTEM_CAPABILITIES = new Set([
  'system.raw_shell_exec',
  'system.kernel_write',
  'db.bypass_rls',
  'vault.export_master_key',
  'network.raw_socket_listen',
]);

export class DeveloperArtifactValidator {
  /**
   * Validate a Developer Artifact Package end-to-end
   */
  public static verifyDeveloperArtifactPackage(pkg: ZoonArtifactPackage): PackageValidationResult {
    const errors: string[] = [];

    // 1. Zero-PII Boundary Check
    const piiCheck = assertZeroPIIBoundary(pkg);
    let piiCompliant = piiCheck.allowed;
    if (!piiCompliant) {
      errors.push(`ZERO_PII_VIOLATION: Package payload contains forbidden operational or PII keys: ${piiCheck.violationReason}`);
    }

    // 2. SHA-256 Content Checksum Verification
    const calculatedSha256 = RealCryptoEngine.hashSha256(pkg.content_payload);
    const checksumValid = calculatedSha256 === pkg.content_sha256;
    if (!checksumValid) {
      errors.push(`CHECKSUM_MISMATCH: Calculated SHA-256 (${calculatedSha256}) does not match package manifest SHA-256 (${pkg.content_sha256})`);
    }

    // 3. Manifest Schema Parsing
    const manifestParse = DeveloperArtifactManifestSchema.safeParse(pkg.manifest);
    const manifestValid = manifestParse.success;
    if (!manifestValid) {
      errors.push(`INVALID_MANIFEST: ${manifestParse.error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    }

    // 4. Ed25519 Cryptographic Signature Verification
    let signatureValid = false;
    try {
      const signData = `${pkg.manifest.product_id}:${pkg.manifest.version}:${pkg.content_sha256}`;
      signatureValid = RealCryptoEngine.verifyEd25519(
        signData,
        pkg.ed25519_signature,
        pkg.developer_public_key_pem,
        pkg.key_id
      );
      if (!signatureValid) {
        errors.push('INVALID_ED25519_SIGNATURE: Developer Ed25519 signature verification failed.');
      }
    } catch (err: any) {
      errors.push(`SIGNATURE_ERROR: ${err.message}`);
    }

    // 5. Sandbox Capability Compliance Check
    let sandboxCompliant = true;
    if (manifestValid && pkg.manifest.capabilities) {
      for (const cap of pkg.manifest.capabilities) {
        if (RESTRICTED_SYSTEM_CAPABILITIES.has(cap)) {
          sandboxCompliant = false;
          errors.push(`RESTRICTED_CAPABILITY_DENIED: Capability '${cap}' is strictly forbidden in standard sandbox packages.`);
        }
      }
    }

    const valid = checksumValid && signatureValid && manifestValid && sandboxCompliant && piiCompliant;

    return {
      valid,
      checksumValid,
      signatureValid,
      manifestValid,
      sandboxCompliant,
      piiCompliant,
      errors,
      manifest: manifestValid ? manifestParse.data : undefined,
    };
  }
}
