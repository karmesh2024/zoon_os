/**
 * Security regression tests for the legacy M3.3 vertical slice containment.
 */
import { SovereignDistributionVerticalSliceEngine, VerticalSliceExecutionParams } from "@/core/mother-core/sovereign-distribution-vertical-slice";
import { MotherCoreArtifactRegistryService, CustomerArtifactInstallationEngine } from "@/core/mother-core/artifact-distribution-package";
import { MotherCoreSovereignStore } from "@/core/mother-core/sovereign-repository-service";
import { ArtifactContent } from "@/core/mother-core/artifact-trust-contracts";

describe("M3.3 Vertical Slice — legacy fail-closed boundary", () => {
  const content: ArtifactContent = {
    agents: [],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [],
    policies: [],
    data_requirements: [],
    dependencies: [],
  };

  const params: VerticalSliceExecutionParams = {
    publisherId: "developer_test",
    customerTenantId: "tenant_test",
    artifactId: "urn:zoon:artifact:agent:test",
    artifactVersion: "1.0.0",
    artifactTitle: "Test Agent",
    artifactContent: content,
    customerLicense: {
      licenseId: "license_test",
      status: "ACTIVE",
      capabilityUrns: [],
    },
  };

  beforeEach(() => {
    MotherCoreArtifactRegistryService.clear();
    CustomerArtifactInstallationEngine.clear();
    MotherCoreSovereignStore.clearAll();
  });

  it("does not execute the legacy distribution flow without V1 certification service and pinned trust", async () => {
    await expect(
      SovereignDistributionVerticalSliceEngine.executeVerticalSlice(params)
    ).rejects.toThrow("V1_CERTIFICATION_SERVICE_AND_TRUST_BUNDLE_REQUIRED");

    expect(MotherCoreArtifactRegistryService.getPackage(params.artifactId, params.artifactVersion)).toBeUndefined();
    expect(CustomerArtifactInstallationEngine.getCustomerInstallation("tenant_test", params.artifactId)).toBeUndefined();
  });
});
