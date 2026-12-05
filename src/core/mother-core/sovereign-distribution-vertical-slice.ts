/**
 * Legacy M3.3 vertical slice is intentionally contained until its execution
 * path is migrated to ArtifactCertificationServiceV1 and a pinned trust bundle.
 */
import { ArtifactContent } from "./artifact-trust-contracts";
import {
  ZoonDistributionPackage,
  CustomerInstallationRecord,
  InstallationAdmissionDecision,
} from "./artifact-distribution-package";

export interface VerticalSliceExecutionParams {
  publisherId: string;
  customerTenantId: string;
  artifactId: string;
  artifactVersion: string;
  artifactTitle: string;
  artifactContent: ArtifactContent;
  customerLicense: {
    licenseId: string;
    status: "ACTIVE" | "SUSPENDED" | "EXPIRED";
    capabilityUrns: string[];
  };
  simulatedRevocation?: boolean;
  simulatedEntitlementMissing?: boolean;
  installedBy?: string;
}

export interface VerticalSliceExecutionResult {
  success: boolean;
  stepReached: "CERTIFICATION" | "PACKAGING" | "REGISTRATION" | "REVOCATION" | "ADMISSION" | "INSTALLATION";
  package?: ZoonDistributionPackage;
  installationRecord?: CustomerInstallationRecord;
  admissionDecision: InstallationAdmissionDecision;
  auditCorrelationId: string;
  completedAt: string;
}

export class SovereignDistributionVerticalSliceEngine {
  public static async executeVerticalSlice(
    _params: VerticalSliceExecutionParams
  ): Promise<VerticalSliceExecutionResult> {
    throw new Error("V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED");
  }
}
