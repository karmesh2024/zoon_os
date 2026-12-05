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

import type { ArtifactCertificationEnvelopeV1 } from "./artifact-certification-v1-contract";
import type { ArtifactCertificationServiceV1 } from "./artifact-certification-v1-service";
import type { CryptoProvider } from "@/core/security/crypto-provider-contract";
import {
  ZoonArtifactManifest,
  ArtifactTrustDecision,
  ArtifactDenyEvidence,
} from './artifact-trust-contracts';
import { ArtifactTrustEngine } from './artifact-trust-engine';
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

export interface ZoonCertifiedDistributionPackageV1 {
  format: "ZOON_DISTRIBUTION_PACKAGE_V1";
  package_id: string;
  artifact_urn: string;
  artifact_version: string;
  manifest: ZoonArtifactManifest;
  certification: ArtifactCertificationEnvelopeV1;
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
   * Creates a V1 package only after the independent Mother Core certification
   * service verifies the exact manifest identity, version, digest and cert ID.
   * This method does not persist or publish the package.
   */
  public static async createCertifiedDistributionPackageV1(
    manifest: ZoonArtifactManifest,
    certification: ArtifactCertificationEnvelopeV1,
    certificationService: ArtifactCertificationServiceV1,
    cryptoProvider: CryptoProvider,
    publisherId: string,
    channel: 'ZOON_MOTHER_CORE_REGISTRY' | 'ENTERPRISE_PRIVATE_REGISTRY' = 'ZOON_MOTHER_CORE_REGISTRY'
  ): Promise<ZoonCertifiedDistributionPackageV1> {
    if (!publisherId.trim()) throw new Error("DISTRIBUTION_PUBLISHER_REQUIRED");

    const actualContentDigest = ArtifactTrustEngine.computeCanonicalDigest(manifest.content);
    if (actualContentDigest !== manifest.identity.content_digest) {
      throw new Error("DISTRIBUTION_MANIFEST_CONTENT_DIGEST_MISMATCH");
    }

    const verified = await certificationService.verify({
      envelope: certification,
      expectedManifestVersion: manifest.manifest_version,
      expectedArtifactId: manifest.identity.artifact_id,
      expectedArtifactVersion: manifest.identity.version,
      expectedContentSha256: actualContentDigest,
      expectedCertificationId: certification.statement.certificationId,
    });
    if (!verified) throw new Error("DISTRIBUTION_CERTIFICATION_V1_INVALID");

    const packageBody = {
      format: "ZOON_DISTRIBUTION_PACKAGE_V1" as const,
      package_id: cryptoProvider.providerId + ":" + (await cryptoProvider.sha256(new TextEncoder().encode(
        JSON.stringify({
          artifactId: manifest.identity.artifact_id,
          artifactVersion: manifest.identity.version,
          certificationId: certification.statement.certificationId,
          publisherId,
          createdAt: new Date().toISOString(),
        })
      ))).slice(0, 32),
      artifact_urn: manifest.identity.artifact_id,
      artifact_version: manifest.identity.version,
      manifest,
      certification,
      created_at: new Date().toISOString(),
      publisher_id: publisherId,
      distribution_channel: channel,
    };
    const package_sha256 = await cryptoProvider.sha256(
      new TextEncoder().encode(JSON.stringify(packageBody))
    );
    return { ...packageBody, package_sha256 };
  }

  public static async verifyCertifiedDistributionPackageV1(
    pkg: ZoonCertifiedDistributionPackageV1,
    certificationService: ArtifactCertificationServiceV1,
    cryptoProvider: CryptoProvider
  ): Promise<boolean> {
    try {
      if (
        !pkg ||
        pkg.format !== "ZOON_DISTRIBUTION_PACKAGE_V1" ||
        !pkg.package_id ||
        !pkg.publisher_id ||
        pkg.artifact_urn !== pkg.manifest.identity.artifact_id ||
        pkg.artifact_version !== pkg.manifest.identity.version ||
        !/^[a-f0-9]{64}$/.test(pkg.package_sha256)
      ) return false;

      const { package_sha256, ...packageBody } = pkg;
      const actualPackageDigest = await cryptoProvider.sha256(
        new TextEncoder().encode(JSON.stringify(packageBody))
      );
      if (actualPackageDigest !== package_sha256) return false;

      const actualContentDigest = ArtifactTrustEngine.computeCanonicalDigest(pkg.manifest.content);
      if (actualContentDigest !== pkg.manifest.identity.content_digest) return false;

      return await certificationService.verify({
        envelope: pkg.certification,
        expectedManifestVersion: pkg.manifest.manifest_version,
        expectedArtifactId: pkg.artifact_urn,
        expectedArtifactVersion: pkg.artifact_version,
        expectedContentSha256: actualContentDigest,
        expectedCertificationId: pkg.certification.statement.certificationId,
      });
    } catch {
      return false;
    }
  }

  /**
   * Encapsulates a certified manifest into an immutable ZoonDistributionPackage.
   */
  public static createDistributionPackage(
    _certifiedManifest: ZoonArtifactManifest,
    _publisherId: string,
    _channel: 'ZOON_MOTHER_CORE_REGISTRY' | 'ENTERPRISE_PRIVATE_REGISTRY' = 'ZOON_MOTHER_CORE_REGISTRY'
  ): ZoonDistributionPackage {
    throw new Error("LEGACY_DISTRIBUTION_PACKAGING_DISABLED_USE_CERTIFICATION_V1");
  }

  /**
   * Verifies the cryptographic and structural integrity of a Distribution Package.
   */
  public static verifyDistributionPackage(_pkg: ZoonDistributionPackage): boolean {
    // Legacy packages do not carry the V1 certification envelope and cannot
    // be admitted on the basis of a manifest signature string.
    return false;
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
