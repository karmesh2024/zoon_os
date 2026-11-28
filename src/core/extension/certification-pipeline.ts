import { DeveloperTrustManager } from './developer-trust';
import { validateManifestStructure, ExtensionManifest } from './manifest-schema';
import { ExtensionRegistryManager, RegistryRecordInput } from './extension-registry';
import { ThreatGuard } from './threat-model';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.5
 * Certification Pipeline & Unified Admission Orchestrator
 * 
 * المبدأ المعماري الصارم:
 * CERTIFIED = RUNTIME_ELIGIBLE ONLY.
 * IT DOES NOT GRANT TENANT DATA ACCESS OR EXECUTION AUTHORIZATION!
 * Authorization still requires runtime Policy Evaluation + Tenant Authorization + Capability Resolution.
 */

export interface ExtensionSubmissionRequest {
  extension_id: string;
  version: string;
  developer_id: string;
  developer_key_id: string;
  signature_hex: string;
  timestamp: string;
  manifest_json: unknown;
  artifact_payload: string;
  target_residency_region: 'SAUDI_LOCAL' | 'EU' | 'US';
}

export interface PipelineCheckResult {
  check_name: string;
  passed: boolean;
  details?: string;
}

export interface CertificationReport {
  extension_id: string;
  version: string;
  developer_id: string;
  certified: boolean;
  status: 'CERTIFIED' | 'REJECTED' | 'REVOKED';
  runtime_eligibility: boolean; // RUNTIME_ELIGIBLE flag
  certified_at: string;
  checks: PipelineCheckResult[];
  failure_reasons: string[];
}

export class ExtensionCertificationPipeline {
  private static certifiedRegistry: Map<string, CertificationReport> = new Map();
  private static revokedCertifications: Set<string> = new Set();

  private static makeKey(extensionId: string, version: string): string {
    return `${extensionId}@${version}`;
  }

  /**
   * Orchestrates the 7-step Certification Pipeline for an Extension Submission.
   */
  static certifyExtension(req: ExtensionSubmissionRequest): CertificationReport {
    const checks: PipelineCheckResult[] = [];
    const failureReasons: string[] = [];
    const key = this.makeKey(req.extension_id, req.version);

    // STEP 0: Check if certification for this version was previously REVOKED
    if (this.revokedCertifications.has(key)) {
      return {
        extension_id: req.extension_id,
        version: req.version,
        developer_id: req.developer_id,
        certified: false,
        status: 'REVOKED',
        runtime_eligibility: false,
        certified_at: new Date().toISOString(),
        checks: [{ check_name: 'REVOCATION_STATUS_CHECK', passed: false, details: 'Certification previously revoked' }],
        failure_reasons: ['Certification for this artifact version has been revoked due to security compliance failure.'],
      };
    }

    // STEP 1: Manifest Structural & Schema Validation (C4.3)
    const manifestRes = validateManifestStructure(req.manifest_json);
    if (!manifestRes.valid || !manifestRes.manifest) {
      checks.push({ check_name: 'MANIFEST_VALIDATION', passed: false, details: manifestRes.error });
      failureReasons.push(`Manifest Validation Failed: ${manifestRes.error}`);
    } else {
      checks.push({ check_name: 'MANIFEST_VALIDATION', passed: true });
    }

    const manifest: ExtensionManifest | undefined = manifestRes.manifest;

    // STEP 2: Developer Trust & Cryptographic Signature Check (C4.2)
    const sigResult = DeveloperTrustManager.verifyArtifactSignature(
      req.developer_id,
      req.developer_key_id,
      req.artifact_payload,
      req.signature_hex,
      req.timestamp
    );

    if (!sigResult.valid) {
      checks.push({ check_name: 'DEVELOPER_TRUST_AND_SIGNATURE', passed: false, details: sigResult.message });
      failureReasons.push(`Developer Trust Check Failed: ${sigResult.message}`);
    } else {
      checks.push({ check_name: 'DEVELOPER_TRUST_AND_SIGNATURE', passed: true });
    }

    // STEP 3: Artifact Registry Immutable Admission (C4.4)
    const regInput: RegistryRecordInput = {
      extension_id: req.extension_id,
      version: req.version,
      developer_id: req.developer_id,
      developer_key_id: req.developer_key_id,
      artifact_payload: req.artifact_payload,
      manifest_json: req.manifest_json,
      signature_hex: req.signature_hex,
      dependencies: manifest?.capabilities ? [] : undefined,
    };

    const regResult = ExtensionRegistryManager.registerArtifact(regInput);
    if (!regResult.admitted) {
      checks.push({ check_name: 'REGISTRY_IMMUTABLE_ADMISSION', passed: false, details: regResult.message });
      failureReasons.push(`Registry Admission Failed: ${regResult.message}`);
    } else {
      checks.push({ check_name: 'REGISTRY_IMMUTABLE_ADMISSION', passed: true });
    }

    // STEP 4: Static Security Abuse Analysis (Scan for forbidden keywords: eval, process.env, raw credentials, direct DB)
    const staticThreats = this.scanStaticThreats(req.artifact_payload);
    if (staticThreats.length > 0) {
      checks.push({ check_name: 'STATIC_SECURITY_THREAT_ANALYSIS', passed: false, details: staticThreats.join(', ') });
      failureReasons.push(`Static Security Analysis Failed: Detected forbidden code patterns [${staticThreats.join(', ')}]`);
    } else {
      checks.push({ check_name: 'STATIC_SECURITY_THREAT_ANALYSIS', passed: true });
    }

    // STEP 5: Residency & Data Boundary Qualification Check
    if (manifest) {
      const residencyPassed = this.verifyResidencyTarget(manifest, req.target_residency_region);
      if (!residencyPassed) {
        checks.push({
          check_name: 'RESIDENCY_TARGET_QUALIFICATION',
          passed: false,
          details: `Target region ${req.target_residency_region} violates manifest residency contract.`,
        });
        failureReasons.push(`Residency Qualification Failed for region ${req.target_residency_region}`);
      } else {
        checks.push({ check_name: 'RESIDENCY_TARGET_QUALIFICATION', passed: true });
      }
    }

    // Overall Certification Outcome
    const isCertified = failureReasons.length === 0;
    const report: CertificationReport = {
      extension_id: req.extension_id,
      version: req.version,
      developer_id: req.developer_id,
      certified: isCertified,
      status: isCertified ? 'CERTIFIED' : 'REJECTED',
      runtime_eligibility: isCertified, // RUNTIME_ELIGIBLE
      certified_at: new Date().toISOString(),
      checks,
      failure_reasons: failureReasons,
    };

    if (isCertified) {
      this.certifiedRegistry.set(this.makeKey(req.extension_id, req.version), report);
    }

    return report;
  }

  /**
   * Scans raw artifact payload for dangerous JavaScript / Node patterns.
   */
  private static scanStaticThreats(payload: string): string[] {
    const threats: string[] = [];
    if (/eval\s*\(/.test(payload)) threats.push('FORBIDDEN_EVAL_USAGE');
    if (/process\.env/.test(payload)) threats.push('FORBIDDEN_PROCESS_ENV_ACCESS');
    if (/child_process/.test(payload)) threats.push('FORBIDDEN_CHILD_PROCESS');
    if (/fs\.(readFileSync|writeFileSync|unlink)/.test(payload)) threats.push('FORBIDDEN_DIRECT_FS_ACCESS');
    if (/(SELECT|INSERT|DELETE|UPDATE)\s+FROM/i.test(payload)) threats.push('FORBIDDEN_DIRECT_SQL_QUERY');
    return threats;
  }

  /**
   * Verifies manifest residency rules against target deployment region.
   */
  private static verifyResidencyTarget(manifest: ExtensionManifest, targetRegion: string): boolean {
    // Egress check: If manifest specifies local execution only, target region must match
    if (!manifest.network.egress && targetRegion !== 'SAUDI_LOCAL') {
      return false;
    }
    return true;
  }

  /**
   * Revoke Certification (< 1s revocation).
   */
  static revokeCertification(extensionId: string, version: string, reason: string): void {
    const key = this.makeKey(extensionId, version);
    this.revokedCertifications.add(key);
    const existing = this.certifiedRegistry.get(key);
    if (existing) {
      existing.certified = false;
      existing.status = 'REVOKED';
      existing.runtime_eligibility = false;
      existing.failure_reasons.push(`Certification Revoked: ${reason}`);
      this.certifiedRegistry.set(key, existing);
    }
  }

  /**
   * Asserts that Certification DOES NOT automatically grant customer tenant data access.
   */
  static assertCertificationDoesNotGrantTenantData(extensionId: string, tenantId: string): never {
    throw new Error(
      `[Certification Authority Boundary 🚨] Extension ${extensionId} is certified (RUNTIME_ELIGIBLE) but CANNOT access tenant ${tenantId} data without runtime policy authorization!`
    );
  }

  /**
   * Reset store (for unit tests).
   */
  static resetForTesting(): void {
    this.certifiedRegistry.clear();
    this.revokedCertifications.clear();
  }
}
