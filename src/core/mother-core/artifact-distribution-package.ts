/**
 * Zoon Enterprise OS — Phase M3.2 Distribution Package & Customer Admission Engine
 * Packaging, Sovereign Registry Management, Revocation Boundary & Customer Tenant Installation Admission
 *
 * File Path: src/core/mother-core/artifact-distribution-package.ts
 *
 * CONSTITUTIONAL DECLARATIONS:
 * 1. A Distribution Package MUST encapsulate a fully certified & Ed25519-signed ZoonArtifactManifest.
 * 2. Uncertified or tampered manifests CANNOT be packaged for distribution.
 * 3. Customer Tenant Installation MUST pass Runtime Admission Gate (Trust Engine + Revocation Check + Entitlement Check).
 * 4. Failed installations generate ArtifactDenyEvidence & InstallationAdmissionDecision with zero execution & zero installation guarantees.
 * 5. Separation of Lifecycle Concerns: Distribution (Delivery) ≠ Admission (Permission) ≠ Installation (State).
 */

import crypto from 'node:crypto';
import {
  ZoonArtifactManifest,
  ArtifactTrustDecision,
  ArtifactDenyEvidence,
  detectProhibitedCustomerFields,
} from './artifact-trust-contracts';
import { ArtifactTrustEngine, serializeCanonicalJson } from './artifact-trust-engine';
import { MotherCoreSovereignStore } from './sovereign-repository-service';

export interface ZoonDistributionPackage {
  package_id: string;
  package_version: '3.0';
  artifact_urn: string;
  artifact_version: string;
  manifest: ZoonArtifactManifest;
  package_sha256: string;
  created_at: string;
  publisher_id: string;
  distribution_channel: 'ZOON_MOTHER_CORE_REGISTRY' | 'ENTERPRISE_PRIVATE_REGISTRY';
}

export interface CustomerInstallationRecord {
  installation_id: string;
  package_id: string;
  artifact_urn: string;
  artifact_version: string;
  customer_tenant_id: string;
  installed_at: string;
  status: 'INSTALLED' | 'SUSPENDED' | 'REVOKED';
  installed_by: string;
}

export interface InstallationAdmissionDecision {
  decision: 'ALLOW' | 'DENY';
  artifact_id: string;
  artifact_version: string;
  artifact_digest: string;
  tenant_id: string;
  license_id?: string;
  entitlement_id?: string;
  certification_status: 'CERTIFIED' | 'REVOKED' | 'INVALID';
  authorization_status: 'AUTHORIZED' | 'NOT_AUTHORIZED';
  trust_status: 'TRUSTED' | 'UNTRUSTED';
  execution_started: false;
  credential_issued: false;
  correlation_id: string;
  audit_evidence: true;
  evaluated_at: string;
  reason: string;
  failed_check?: string;
}

export class ArtifactDistributionPackageEngine {
  /**
   * Encapsulates a certified manifest into an immutable ZoonDistributionPackage.
   */
  public static createDistributionPackage(
    certifiedManifest: ZoonArtifactManifest,
    publisherId: string,
    channel: 'ZOON_MOTHER_CORE_REGISTRY' | 'ENTERPRISE_PRIVATE_REGISTRY' = 'ZOON_MOTHER_CORE_REGISTRY'
  ): ZoonDistributionPackage {
    // 1. Assert certification
    if (certifiedManifest.certification?.status !== 'CERTIFIED') {
      throw new Error(
        `DISTRIBUTION_PACKAGING_FAILED: Cannot package manifest '${certifiedManifest.identity.artifact_id}' because certification status is '${certifiedManifest.certification?.status || 'UNCERTIFIED'}'`
      );
    }

    // 2. Assert signature authority
    if (certifiedManifest.signature?.signer_authority !== 'ZOON_CERTIFICATION_AUTHORITY') {
      throw new Error(
        `DISTRIBUTION_PACKAGING_FAILED: Manifest signature must be issued by ZOON_CERTIFICATION_AUTHORITY`
      );
    }

    // 3. Assert zero customer credentials
    const violations = detectProhibitedCustomerFields(certifiedManifest);
    if (violations.length > 0) {
      throw new Error(
        `DISTRIBUTION_PACKAGING_SECURITY_VIOLATION: Prohibited customer credentials detected in payload: ${violations.join(', ')}`
      );
    }

    const packageId = `pkg_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    const createdAt = new Date().toISOString();

    const packageMeta = {
      package_id: packageId,
      package_version: '3.0' as const,
      artifact_urn: certifiedManifest.identity.artifact_id,
      artifact_version: certifiedManifest.identity.version,
      publisher_id: publisherId,
      distribution_channel: channel,
      created_at: createdAt,
    };

    // Compute package SHA-256 hash over canonical package contents
    const canonicalPayloadStr = serializeCanonicalJson({
      meta: packageMeta,
      manifest: certifiedManifest,
    });

    const packageSha256 = crypto.createHash('sha256').update(canonicalPayloadStr, 'utf8').digest('hex');

    return {
      package_id: packageId,
      package_version: '3.0',
      artifact_urn: certifiedManifest.identity.artifact_id,
      artifact_version: certifiedManifest.identity.version,
      manifest: certifiedManifest,
      package_sha256: packageSha256,
      created_at: createdAt,
      publisher_id: publisherId,
      distribution_channel: channel,
    };
  }

  /**
   * Verifies the cryptographic and structural integrity of a Distribution Package.
   */
  public static verifyDistributionPackage(pkg: ZoonDistributionPackage): boolean {
    if (pkg.package_version !== '3.0') return false;

    // Check package SHA-256 integrity
    const canonicalPayloadStr = serializeCanonicalJson({
      meta: {
        package_id: pkg.package_id,
        package_version: pkg.package_version,
        artifact_urn: pkg.artifact_urn,
        artifact_version: pkg.artifact_version,
        publisher_id: pkg.publisher_id,
        distribution_channel: pkg.distribution_channel,
        created_at: pkg.created_at,
      },
      manifest: pkg.manifest,
    });

    const expectedSha256 = crypto.createHash('sha256').update(canonicalPayloadStr, 'utf8').digest('hex');
    if (pkg.package_sha256 !== expectedSha256) return false;

    // Evaluate manifest trust
    const trustDecision = ArtifactTrustEngine.evaluateArtifactTrust({
      manifest: pkg.manifest,
    });

    return trustDecision.decision === 'ALLOW';
  }
}

/**
 * Sovereign Artifact Registry in Mother Core for distribution packages.
 */
export class MotherCoreArtifactRegistryService {
  private static registryPackages: Map<string, ZoonDistributionPackage> = new Map();
  private static revocationList: Map<string, { revoked_at: string; reason: string; revoked_by: string }> = new Map();

  private static getRegistryKey(artifactUrn: string, version: string): string {
    return `${artifactUrn}@${version}`;
  }

  public static publishPackage(pkg: ZoonDistributionPackage): void {
    if (!ArtifactDistributionPackageEngine.verifyDistributionPackage(pkg)) {
      throw new Error(`REGISTRY_PUBLISH_DENIED: Distribution package failed integrity or trust verification.`);
    }

    const key = this.getRegistryKey(pkg.artifact_urn, pkg.artifact_version);
    if (this.revocationList.has(key)) {
      throw new Error(`REGISTRY_PUBLISH_DENIED: Artifact version '${key}' is REVOKED by Zoon Mother Core.`);
    }

    this.registryPackages.set(key, pkg);
    MotherCoreSovereignStore.saveArtifactRegistryRecord({
      artifactId: pkg.artifact_urn,
      version: pkg.artifact_version,
      packageId: pkg.package_id,
      publishedAt: pkg.created_at,
      publisherId: pkg.publisher_id,
    });
  }

  public static getPackage(artifactUrn: string, version: string): ZoonDistributionPackage | undefined {
    return this.registryPackages.get(this.getRegistryKey(artifactUrn, version));
  }

  public static isArtifactRevoked(artifactUrn: string, version: string): boolean {
    return this.revocationList.has(this.getRegistryKey(artifactUrn, version));
  }

  public static revokeArtifact(artifactUrn: string, version: string, reason: string, revokedBy: string): void {
    const key = this.getRegistryKey(artifactUrn, version);
    const now = new Date().toISOString();

    this.revocationList.set(key, {
      revoked_at: now,
      reason,
      revoked_by: revokedBy,
    });

    // Update manifest revocation status if package exists in registry
    const pkg = this.registryPackages.get(key);
    if (pkg) {
      pkg.manifest.revocation = {
        revocation_id: `rev_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        artifact_id: artifactUrn,
        content_digest: pkg.manifest.identity.content_digest,
        status: 'REVOKED',
        revoked_at: now,
        revocation_reason: reason,
        revoked_by: revokedBy,
      };
      this.registryPackages.set(key, pkg);
    }
  }

  public static listPackages(filter?: { publisherId?: string }): ZoonDistributionPackage[] {
    const all = Array.from(this.registryPackages.values());
    if (filter?.publisherId) {
      return all.filter((p) => p.publisher_id === filter.publisherId);
    }
    return all;
  }

  public static clear(): void {
    this.registryPackages.clear();
    this.revocationList.clear();
  }
}

/**
 * Customer Tenant Admission & Installation Engine.
 */
export class CustomerArtifactInstallationEngine {
  private static customerInstallations: Map<string, CustomerInstallationRecord> = new Map();

  public static installArtifact(params: {
    package: ZoonDistributionPackage;
    customerTenantId: string;
    customerEntitlement: { isValid: boolean; capabilityUrns?: string[] };
    installedBy: string;
  }): {
    success: boolean;
    installationRecord?: CustomerInstallationRecord;
    decision: ArtifactTrustDecision | ArtifactDenyEvidence;
    admissionDecision: InstallationAdmissionDecision;
  } {
    const { package: pkg, customerTenantId, customerEntitlement, installedBy } = params;
    const correlationId = `corr_adm_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const evaluatedAt = new Date().toISOString();

    // 1. Check revocation list in Mother Core Registry
    const isRevokedInRegistry = MotherCoreArtifactRegistryService.isArtifactRevoked(
      pkg.artifact_urn,
      pkg.artifact_version
    );

    // 2. Perform Trust Evaluation Gate
    const decision = ArtifactTrustEngine.evaluateArtifactTrust({
      manifest: pkg.manifest,
      customerEntitlement,
      isRevoked: isRevokedInRegistry,
    });

    if (decision.decision === 'DENY') {
      const denyDecision = decision as ArtifactDenyEvidence;
      const admissionDecision: InstallationAdmissionDecision = {
        decision: 'DENY',
        artifact_id: pkg.artifact_urn,
        artifact_version: pkg.artifact_version,
        artifact_digest: pkg.manifest.identity.content_digest,
        tenant_id: customerTenantId,
        certification_status: isRevokedInRegistry ? 'REVOKED' : 'INVALID',
        authorization_status: 'NOT_AUTHORIZED',
        trust_status: 'UNTRUSTED',
        execution_started: false,
        credential_issued: false,
        correlation_id: correlationId,
        audit_evidence: true,
        evaluated_at: evaluatedAt,
        reason: denyDecision.reason,
        failed_check: denyDecision.failed_check,
      };

      return {
        success: false,
        decision,
        admissionDecision,
      };
    }

    // 3. Create Customer Installation Record
    const installationId = `inst_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    const installationRecord: CustomerInstallationRecord = {
      installation_id: installationId,
      package_id: pkg.package_id,
      artifact_urn: pkg.artifact_urn,
      artifact_version: pkg.artifact_version,
      customer_tenant_id: customerTenantId,
      installed_at: evaluatedAt,
      status: 'INSTALLED',
      installed_by: installedBy,
    };

    const key = `${customerTenantId}:${pkg.artifact_urn}`;
    this.customerInstallations.set(key, installationRecord);

    const admissionDecision: InstallationAdmissionDecision = {
      decision: 'ALLOW',
      artifact_id: pkg.artifact_urn,
      artifact_version: pkg.artifact_version,
      artifact_digest: pkg.manifest.identity.content_digest,
      tenant_id: customerTenantId,
      certification_status: 'CERTIFIED',
      authorization_status: 'AUTHORIZED',
      trust_status: 'TRUSTED',
      execution_started: false,
      credential_issued: false,
      correlation_id: correlationId,
      audit_evidence: true,
      evaluated_at: evaluatedAt,
      reason: 'Customer admission granted: Artifact signature verified, unrevoked, and customer entitlement valid.',
    };

    return {
      success: true,
      installationRecord,
      decision,
      admissionDecision,
    };
  }

  public static getCustomerInstallation(
    customerTenantId: string,
    artifactUrn: string
  ): CustomerInstallationRecord | undefined {
    return this.customerInstallations.get(`${customerTenantId}:${artifactUrn}`);
  }

  public static clear(): void {
    this.customerInstallations.clear();
  }
}
