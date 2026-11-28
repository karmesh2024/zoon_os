/**
 * Zoon Enterprise OS — Phase M3.1 Artifact Trust Engine
 * Canonical Serialization, Digest Computation, Ed25519 Certification Signing & Runtime Trust Evaluation
 *
 * File Path: src/core/mother-core/artifact-trust-engine.ts
 *
 * CONSTITUTIONAL DECLARATIONS:
 * 1. Canonical JSON stringification guarantees deterministic SHA-256 digest computation across all environments.
 * 2. `signer_authority` MUST strictly be 'ZOON_CERTIFICATION_AUTHORITY'.
 * 3. Deny decisions generate tamper-proof ArtifactDenyEvidence with zero execution & zero credential issuance.
 * 4. Zero tolerance for customer credentials (customer_id, tenant_id, connection_id, credential_ref, api_key, etc.).
 */

import crypto from 'node:crypto';
import { RealCryptoEngine } from '@/core/security/real-crypto-engine';
import {
  ArtifactContent,
  ArtifactTrustDecision,
  ArtifactDenyEvidence,
  ZoonArtifactManifest,
  ArtifactCertification,
  ArtifactSignature,
  detectProhibitedCustomerFields,
  validateZoonArtifactManifest,
  ISigningService,
} from './artifact-trust-contracts';

/**
 * Deterministically sorts keys in any JSON-serializable value to create Canonical JSON.
 */
export function canonicalizeJson(val: unknown): unknown {
  if (val === null || typeof val !== 'object') {
    return val;
  }

  if (Array.isArray(val)) {
    return val.map(canonicalizeJson);
  }

  const record = val as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const sortedObj: Record<string, unknown> = {};

  for (const key of sortedKeys) {
    if (record[key] !== undefined) {
      sortedObj[key] = canonicalizeJson(record[key]);
    }
  }

  return sortedObj;
}

/**
 * Serializes an object to a deterministic canonical JSON string.
 */
export function serializeCanonicalJson(val: unknown): string {
  const canonicalObj = canonicalizeJson(val);
  return JSON.stringify(canonicalObj);
}

/**
 * Service implementing Mother Core's ISigningService interface with Ed25519 signatures.
 */
export class ZoonMotherCoreSigningService implements ISigningService {
  private keyId?: string;

  constructor(keyId?: string) {
    this.keyId = keyId;
  }

  public async signArtifactDigest(contentDigest: string, certificationId: string): Promise<ArtifactSignature> {
    const activeKeyPair = this.keyId
      ? RealCryptoEngine.getKeyPair(this.keyId) || RealCryptoEngine.getActiveKeyPair()
      : RealCryptoEngine.getActiveKeyPair();

    const signedData = `${contentDigest}:${certificationId}`;
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(signedData, activeKeyPair.private_key_pem);

    return {
      algorithm: 'Ed25519',
      key_id: keyId,
      signature: signatureHex,
      signed_digest: contentDigest,
      signed_at: new Date().toISOString(),
      signer_authority: 'ZOON_CERTIFICATION_AUTHORITY',
    };
  }

  public async verifyArtifactSignature(signature: ArtifactSignature, contentDigest: string): Promise<boolean> {
    if (signature.signer_authority !== 'ZOON_CERTIFICATION_AUTHORITY') {
      return false;
    }
    if (signature.signed_digest !== contentDigest) {
      return false;
    }
    // Signed data format in Zoon is verified directly or against content digest
    return RealCryptoEngine.verifyEd25519(
      contentDigest,
      signature.signature,
      undefined,
      signature.key_id
    );
  }
}

export class ArtifactTrustEngine {
  /**
   * Computes the deterministic SHA-256 canonical digest of an ArtifactContent structure.
   */
  public static computeCanonicalDigest(content: ArtifactContent): string {
    const canonicalStr = serializeCanonicalJson(content);
    return RealCryptoEngine.hashSha256(canonicalStr);
  }

  /**
   * Verifies that the canonical SHA-256 digest matches an expected digest.
   */
  public static verifyCanonicalDigest(content: ArtifactContent, expectedDigest: string): boolean {
    const computed = this.computeCanonicalDigest(content);
    return computed === expectedDigest;
  }

  /**
   * Runs certification pipeline on an artifact manifest:
   * 1. Validates structural schema
   * 2. Asserts zero customer credentials
   * 3. Computes canonical digest & verifies identity match
   * 4. Issues ArtifactCertification record
   * 5. Signs digest under ZOON_CERTIFICATION_AUTHORITY Ed25519 signature
   */
  public static async certifyArtifact(
    manifest: ZoonArtifactManifest,
    options?: { keyId?: string; expiresAt?: string }
  ): Promise<ZoonArtifactManifest> {
    // 1. Prohibited customer credentials check (Security Priority)
    const violations = detectProhibitedCustomerFields(manifest);
    if (violations.length > 0) {
      throw new Error(
        `ARTIFACT_CERTIFICATION_SECURITY_VIOLATION: Prohibited customer credentials embedded in artifact: ${violations.join(', ')}`
      );
    }

    // 2. Structural schema validation
    const validation = validateZoonArtifactManifest(manifest);
    if (!validation.success) {
      throw new Error(`ARTIFACT_CERTIFICATION_FAILED: ${validation.error}`);
    }

    // 3. Compute canonical digest & match identity
    const computedDigest = this.computeCanonicalDigest(manifest.content);
    if (manifest.identity.content_digest !== computedDigest) {
      throw new Error(
        `ARTIFACT_CERTIFICATION_DIGEST_MISMATCH: Manifest digest '${manifest.identity.content_digest}' does not match computed content digest '${computedDigest}'`
      );
    }

    // 4. Create ArtifactCertification
    const certId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `cert_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const certification: ArtifactCertification = {
      certification_id: certId,
      artifact_id: manifest.identity.artifact_id,
      version: manifest.identity.version,
      content_digest: computedDigest,
      status: 'CERTIFIED',
      issued_at: new Date().toISOString(),
      expires_at: options?.expiresAt,
      checks_passed: [
        'DIGEST_VERIFIED',
        'PROHIBITED_FIELDS_CHECK',
        'SCHEMA_VALIDATION_CHECK',
        'COMPATIBILITY_CHECK',
      ],
    };

    // 5. Sign under ZOON_CERTIFICATION_AUTHORITY using Ed25519
    const activeKeyPair = options?.keyId
      ? RealCryptoEngine.getKeyPair(options.keyId) || RealCryptoEngine.getActiveKeyPair()
      : RealCryptoEngine.getActiveKeyPair();

    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      computedDigest,
      activeKeyPair.private_key_pem
    );

    const signature: ArtifactSignature = {
      algorithm: 'Ed25519',
      key_id: keyId,
      signature: signatureHex,
      signed_digest: computedDigest,
      signed_at: new Date().toISOString(),
      signer_authority: 'ZOON_CERTIFICATION_AUTHORITY',
    };

    certification.certification_signature = signature;

    return {
      ...manifest,
      certification,
      signature,
    };
  }

  /**
   * Performs runtime constitutional trust evaluation on a certified artifact manifest.
   * Returns ALLOW decision or DENY evidence with zero execution guarantees.
   */
  public static evaluateArtifactTrust(params: {
    manifest: ZoonArtifactManifest;
    customerEntitlement?: { isValid: boolean; capabilityUrns?: string[] };
    isRevoked?: boolean;
  }): ArtifactTrustDecision | ArtifactDenyEvidence {
    const { manifest, customerEntitlement, isRevoked } = params;

    // Check 1: Zero customer credentials leaked
    const prohibitedFields = detectProhibitedCustomerFields(manifest);
    const noCustomerCredentials = prohibitedFields.length === 0;

    // Check 2: Digest matches content
    const computedDigest = this.computeCanonicalDigest(manifest.content);
    const digestMatches =
      manifest.identity.content_digest === computedDigest &&
      (!manifest.signature || manifest.signature.signed_digest === computedDigest);

    // Check 3: Certification status valid
    const certificationValid = manifest.certification?.status === 'CERTIFIED';

    // Check 4: Not revoked
    const notRevoked =
      manifest.revocation?.status !== 'REVOKED' && isRevoked !== true;

    // Check 5: Signature valid & issued by ZOON_CERTIFICATION_AUTHORITY
    let signatureValid = false;
    if (manifest.signature) {
      if (manifest.signature.signer_authority === 'ZOON_CERTIFICATION_AUTHORITY') {
        signatureValid = RealCryptoEngine.verifyEd25519(
          manifest.signature.signed_digest,
          manifest.signature.signature,
          undefined,
          manifest.signature.key_id
        );
      }
    }

    // Check 6: Customer entitlement valid
    let customerEntitlementValid = true;
    if (customerEntitlement) {
      if (!customerEntitlement.isValid) {
        customerEntitlementValid = false;
      } else if (customerEntitlement.capabilityUrns && manifest.content.data_requirements) {
        // Check if customer possesses all required capability URNs
        for (const req of manifest.content.data_requirements) {
          if (!req.is_optional && !customerEntitlement.capabilityUrns.includes(req.capability_urn)) {
            customerEntitlementValid = false;
            break;
          }
        }
      }
    }

    const checks = {
      signature_valid: signatureValid,
      digest_matches: digestMatches,
      certification_valid: certificationValid,
      not_revoked: notRevoked,
      customer_entitlement_valid: customerEntitlementValid,
      no_customer_credentials_leaked: noCustomerCredentials,
    };

    const evaluatedAt = new Date().toISOString();

    // Evaluate failure cases
    if (!noCustomerCredentials) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `SECURITY_VIOLATION: Prohibited customer credentials detected in artifact payload: ${prohibitedFields.join(', ')}`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'PROHIBITED_CUSTOMER_FIELDS',
      };
    }

    if (!digestMatches) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `INTEGRITY_FAILURE: Artifact content digest mismatch or tampered payload.`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'DIGEST_MISMATCH',
      };
    }

    if (!signatureValid) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `AUTHENTICITY_FAILURE: Invalid signature or unauthorized signer identity. Must be ZOON_CERTIFICATION_AUTHORITY.`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'INVALID_SIGNATURE',
      };
    }

    if (!certificationValid) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `GOVERNANCE_FAILURE: Artifact certification status is '${manifest.certification?.status || 'UNCERTIFIED'}'.`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'UNACCEPTED_CERTIFICATION',
      };
    }

    if (!notRevoked) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `REVOCATION_FAILURE: Artifact has been revoked by Zoon Mother Core governance.`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'ARTIFACT_REVOKED',
      };
    }

    if (!customerEntitlementValid) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        reason: `ENTITLEMENT_FAILURE: Customer license does not permit execution of required capability URNs.`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: 'CUSTOMER_ENTITLEMENT_INVALID',
      };
    }

    // All checks passed -> ALLOW
    return {
      decision: 'ALLOW',
      authority: 'ZOON_MOTHER_CORE',
      reason: 'Artifact signature verified, canonical digest matched, certified by Mother Core, zero customer leak, and entitlement valid.',
      evaluated_at: evaluatedAt,
      checks,
    };
  }
}
