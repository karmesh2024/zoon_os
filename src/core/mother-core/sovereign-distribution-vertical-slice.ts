/**
 * Zoon Enterprise OS — Phase M3.3 Real Distribution, Admission & Installation Vertical Slice Engine
 * End-to-End Sovereign Distribution Pipeline: Build -> Certify -> Package -> Register -> Admit -> Install -> Audit
 *
 * File Path: src/core/mother-core/sovereign-distribution-vertical-slice.ts
 *
 * CONSTITUTIONAL DECLARATIONS:
 * 1. M3.3 Vertical Slice enforces the 5-step Non-Automatic Chain:
 *    Distributed ≠ Admitted ≠ Installed ≠ Authorized ≠ Executable
 * 2. Admission Gate MUST enforce fail-closed zero execution guarantees for revoked, expired, or entitlement-missing artifacts.
 * 3. Every admission evaluation generates tamper-proof InstallationAdmissionDecision and audit evidence.
 */

import {
  ArtifactContent,
  ArtifactIdentity,
  ArtifactProvenance,
  ArtifactCompatibility,
  ZoonArtifactManifest,
} from './artifact-trust-contracts';
import { ArtifactTrustEngine } from './artifact-trust-engine';
import {
  ZoonDistributionPackage,
  CustomerInstallationRecord,
  InstallationAdmissionDecision,
  ArtifactDistributionPackageEngine,
  MotherCoreArtifactRegistryService,
  CustomerArtifactInstallationEngine,
} from './artifact-distribution-package';

export interface VerticalSliceExecutionParams {
  publisherId: string;
  customerTenantId: string;
  artifactId: string;
  artifactVersion: string;
  artifactTitle: string;
  artifactContent: ArtifactContent;
  customerLicense: {
    licenseId: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
    capabilityUrns: string[];
  };
  simulatedRevocation?: boolean;
  simulatedEntitlementMissing?: boolean;
  installedBy?: string;
}

export interface VerticalSliceExecutionResult {
  success: boolean;
  stepReached: 'CERTIFICATION' | 'PACKAGING' | 'REGISTRATION' | 'REVOCATION' | 'ADMISSION' | 'INSTALLATION';
  package?: ZoonDistributionPackage;
  installationRecord?: CustomerInstallationRecord;
  admissionDecision: InstallationAdmissionDecision;
  auditCorrelationId: string;
  completedAt: string;
}

export class SovereignDistributionVerticalSliceEngine {
  /**
   * Executes the full end-to-end M3.3 Sovereign Distribution Vertical Slice.
   */
  public static async executeVerticalSlice(
    params: VerticalSliceExecutionParams
  ): Promise<VerticalSliceExecutionResult> {
    // This legacy vertical slice cannot certify, package, or admit artifacts
    // without the injected V1 certification service and pinned trust bundle.
    throw new Error("V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED");

    const {
      publisherId,
      customerTenantId,
      artifactId,
      artifactVersion,
      artifactTitle,
      artifactContent,
      customerLicense,
      simulatedRevocation = false,
      simulatedEntitlementMissing = false,
      installedBy = 'customer_admin_user_01',
    } = params;

    const completedAt = new Date().toISOString();

    // 1. Build & Compute Canonical Content Digest
    const canonicalDigest = ArtifactTrustEngine.computeCanonicalDigest(artifactContent);

    const identity: ArtifactIdentity = {
      artifact_id: artifactId,
      version: artifactVersion,
      content_digest: canonicalDigest,
      artifact_type: 'AGENT',
      title: artifactTitle,
      description: `M3.3 Sovereign Distribution Vertical Slice Artifact — ${artifactTitle}`,
    };

    const provenance: ArtifactProvenance = {
      builder_id: publisherId,
      project_id: `proj_${publisherId}_01`,
      build_id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : '880e8400-e29b-41d4-a716-446655440000',
      built_at: completedAt,
      builder_environment: 'ZOON_DEVELOPER_PLATFORM',
    };

    const compatibility: ArtifactCompatibility = {
      zoon_core_min_version: '3.0.0',
      supported_runtimes: ['NODE_V20', 'ZOON_DESKTOP_V1'],
    };

    const rawManifest: ZoonArtifactManifest = {
      manifest_version: '3.0',
      identity,
      content: artifactContent,
      provenance,
      compatibility,
    };

    // 2. Mother Core Authority Certification & Ed25519 Signature
    const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(rawManifest);

    // 3. Packaging into Canonical ZoonDistributionPackage
    const distributionPackage = ArtifactDistributionPackageEngine.createDistributionPackage(
      certifiedManifest,
      publisherId
    );

    // 4. Publishing to Mother Core Sovereign Artifact Registry
    MotherCoreArtifactRegistryService.publishPackage(distributionPackage);

    // 5. Optional Revocation Trigger
    if (simulatedRevocation) {
      MotherCoreArtifactRegistryService.revokeArtifact(
        artifactId,
        artifactVersion,
        'M3.3 Simulated Revocation Trigger — Emergency Revocation Test',
        'ZOON_MOTHER_CORE_GOVERNANCE'
      );
    }

    // 6. Verify Customer License & Entitlements
    let customerEntitlementValid = customerLicense.status === 'ACTIVE';
    let allowedUrns = customerLicense.capabilityUrns;

    if (simulatedEntitlementMissing) {
      allowedUrns = ['unrelated.missing.capability'];
    }

    // 7. Customer Tenant Admission Gate & Installation
    const installationResult = CustomerArtifactInstallationEngine.installArtifact({
      package: distributionPackage,
      customerTenantId,
      customerEntitlement: {
        isValid: customerEntitlementValid,
        capabilityUrns: allowedUrns,
      },
      installedBy,
    });

    let stepReached: VerticalSliceExecutionResult['stepReached'] = 'INSTALLATION';
    if (!installationResult.success) {
      stepReached = simulatedRevocation ? 'REVOKED' as any : 'ADMISSION';
    }

    return {
      success: installationResult.success,
      stepReached,
      package: distributionPackage,
      installationRecord: installationResult.installationRecord,
      admissionDecision: installationResult.admissionDecision,
      auditCorrelationId: installationResult.admissionDecision.correlation_id,
      completedAt,
    };
  }
}
