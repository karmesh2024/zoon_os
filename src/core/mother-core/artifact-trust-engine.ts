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

import { createHash, randomUUID } from 'node:crypto';
import { ArtifactCertificationServiceV1 } from './artifact-certification-v1-service';
import { ArtifactCertificationEnvelopeV1 } from './artifact-certification-v1-contract';
import {
  ArtifactContent,
  ArtifactTrustDecision,
  ArtifactDenyEvidence,
  ZoonArtifactManifest,
  ArtifactCertification,
  ArtifactSignature,
  detectProhibitedCustomerFields,
  validateZoonArtifactManifest,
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
/**
 * Legacy digest-only signer is deliberately disabled. New certification must
 * use ArtifactCertificationServiceV1 with an independently pinned trust bundle.
 */
export class ZoonMotherCoreSigningService {
  constructor(_keyId?: string) {}

  public async signArtifactDigest(
    _contentDigest: string,
    _certificationId: string
  ): Promise<ArtifactSignature> {
    throw new Error("LEGACY_ARTIFACT_SIGNING_DISABLED_USE_CERTIFICATION_V1");
  }

  public async verifyArtifactSignature(
    _signature: ArtifactSignature,
    _contentDigest: string
  ): Promise<boolean> {
    return false;
  }
}

export interface CertifiedArtifactV1Result {
  manifest: ZoonArtifactManifest;
  certificationEnvelope: ArtifactCertificationEnvelopeV1;
}

export class ArtifactTrustEngine {
  /**
   * Computes the deterministic SHA-256 canonical digest of an ArtifactContent structure.
   */
  public static computeCanonicalDigest(content: ArtifactContent): string {
    const canonicalStr = serializeCanonicalJson(content);
    return createHash('sha256').update(canonicalStr, 'utf8').digest('hex');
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
  /**
   * Issues a versioned certification through the server-side CryptoProvider and
   * independently pinned trust bundle. The legacy manifest signature field is
   * intentionally left empty; callers must persist the V1 envelope separately.
   */
  public static async certifyArtifactV1(
    manifest: ZoonArtifactManifest,
    certificationService: ArtifactCertificationServiceV1,
    keyRefId: string,
    options?: { expiresAt?: string }
  ): Promise<CertifiedArtifactV1Result> {
    const violations = detectProhibitedCustomerFields(manifest);
    if (violations.length > 0) {
      throw new Error(
        `ARTIFACT_CERTIFICATION_SECURITY_VIOLATION: Prohibited customer credentials embedded in artifact: ${violations.join(', ')}`
      );
    }

    const validation = validateZoonArtifactManifest(manifest);
    if (!validation.success) {
      throw new Error(`ARTIFACT_CERTIFICATION_FAILED: ${validation.error}`);
    }

    const computedDigest = this.computeCanonicalDigest(manifest.content);
    if (manifest.identity.content_digest !== computedDigest) {
      throw new Error("ARTIFACT_CERTIFICATION_DIGEST_MISMATCH");
    }

    const certificationId = randomUUID();
    const envelope = await certificationService.certify({
      manifestVersion: manifest.manifest_version,
      artifactId: manifest.identity.artifact_id,
      artifactVersion: manifest.identity.version,
      contentSha256: computedDigest,
      certificationId,
      keyRefId,
    });

    const certification: ArtifactCertification = {
      certification_id: certificationId,
      artifact_id: manifest.identity.artifact_id,
      version: manifest.identity.version,
      content_digest: computedDigest,
      status: "CERTIFIED",
      issued_at: envelope.signature.signedAt,
      expires_at: options?.expiresAt,
      checks_passed: [
        "DIGEST_VERIFIED",
        "PROHIBITED_FIELDS_CHECK",
        "SCHEMA_VALIDATION_CHECK",
        "PINNED_ISSUER_KEY_CHECK",
        "VERSIONED_STATEMENT_SIGNATURE_CHECK",
      ],
    };

    return {
      manifest: {
        ...manifest,
        certification,
        signature: undefined,
      },
      certificationEnvelope: envelope,
    };
  }

  /**
   * Legacy certification entrypoint is intentionally fail-closed. It cannot
   * issue digest-only signatures or fall back to an implicit active key.
   */
  public static async certifyArtifact(
    _manifest: ZoonArtifactManifest,
    _options?: { keyId?: string; expiresAt?: string }
  ): Promise<ZoonArtifactManifest> {
    throw new Error("LEGACY_ARTIFACT_CERTIFICATION_DISABLED_USE_CERTIFICATION_V1");
  }

  /**
   * Asynchronous V1 trust evaluation. This is the only path that can accept a
   * new certification; the legacy synchronous evaluator remains deny-only.
   */
  public static async evaluateArtifactTrustV1(params: {
    manifest: ZoonArtifactManifest;
    certificationEnvelope: ArtifactCertificationEnvelopeV1;
    certificationService: ArtifactCertificationServiceV1;
    customerEntitlement?: { isValid: boolean; capabilityUrns?: string[] };
    isRevoked?: boolean;
  }): Promise<ArtifactTrustDecision | ArtifactDenyEvidence> {
    const { manifest, certificationEnvelope, certificationService, customerEntitlement, isRevoked } = params;
    const evaluatedAt = new Date().toISOString();
    const prohibitedFields = detectProhibitedCustomerFields(manifest);
    const noCustomerCredentials = prohibitedFields.length === 0;
    const computedDigest = this.computeCanonicalDigest(manifest.content);
    const digestMatches = manifest.identity.content_digest === computedDigest &&
      manifest.certification?.content_digest === computedDigest;
    const certification = manifest.certification;
    const certificationValid = certification?.status === "CERTIFIED" &&
      certification.artifact_id === manifest.identity.artifact_id &&
      certification.version === manifest.identity.version &&
      certification.certification_id === certificationEnvelope?.statement?.certificationId &&
      (!certification.expires_at || Date.parse(certification.expires_at) > Date.now());
    const notRevoked = manifest.revocation?.status !== "REVOKED" && isRevoked !== true;

    let signatureValid = false;
    if (noCustomerCredentials && digestMatches && certificationValid && certification) {
      try {
        signatureValid = await certificationService.verify({
          envelope: certificationEnvelope,
          expectedManifestVersion: manifest.manifest_version,
          expectedArtifactId: manifest.identity.artifact_id,
          expectedArtifactVersion: manifest.identity.version,
          expectedContentSha256: computedDigest,
          expectedCertificationId: certification.certification_id,
        });
      } catch {
        signatureValid = false;
      }
    }

    let customerEntitlementValid = true;
    if (customerEntitlement) {
      customerEntitlementValid = customerEntitlement.isValid;
      if (customerEntitlementValid && customerEntitlement.capabilityUrns && manifest.content.data_requirements) {
        customerEntitlementValid = manifest.content.data_requirements.every(
          (requirement) => requirement.is_optional ||
            customerEntitlement.capabilityUrns!.includes(requirement.capability_urn)
        );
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

    const failedCheck = !noCustomerCredentials
      ? "PROHIBITED_CUSTOMER_FIELDS"
      : !digestMatches
        ? "DIGEST_MISMATCH"
        : !certificationValid
          ? "UNACCEPTED_CERTIFICATION"
          : !signatureValid
            ? "INVALID_OR_UNTRUSTED_V1_SIGNATURE"
            : !notRevoked
              ? "ARTIFACT_REVOKED"
              : !customerEntitlementValid
                ? "CUSTOMER_ENTITLEMENT_INVALID"
                : null;

    if (failedCheck) {
      return {
        decision: "DENY",
        authority: "ZOON_MOTHER_CORE",
        reason: `ARTIFACT_TRUST_DENIED: ${failedCheck}`,
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        failed_check: failedCheck,
      };
    }

    return {
      decision: "ALLOW",
      authority: "ZOON_MOTHER_CORE",
      reason: "V1 artifact certification, pinned issuer trust, digest, revocation, and entitlement checks passed.",
      evaluated_at: evaluatedAt,
      checks,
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
    // Legacy digest-only signatures are no longer trusted. V1 certification
    // verification must be performed asynchronously by ArtifactCertificationServiceV1.
    const signatureValid = false;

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
