/**
 * Security regression tests for legacy distribution containment.
 * V1 package/registry/admission integration is pending a durable envelope contract.
 */
import {
  ArtifactDistributionPackageEngine,
  MotherCoreArtifactRegistryService,
  CustomerArtifactInstallationEngine,
  ZoonDistributionPackage,
} from "@/core/mother-core/artifact-distribution-package";
import { ArtifactTrustEngine } from "@/core/mother-core/artifact-trust-engine";
import {
  ArtifactContent,
  ZoonArtifactManifest,
  ArtifactDenyEvidence,
} from "@/core/mother-core/artifact-trust-contracts";

describe("Artifact Distribution — legacy fail-closed boundary", () => {
  const content: ArtifactContent = {
    agents: [{
      agent_id: "agent_sales_01",
      agent_name: "Lead Classifier",
      agent_role: "Sales Qualifier",
      system_prompt: "Qualify enterprise prospects.",
      version: "2.0.0",
      tools: [],
    }],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [],
    policies: [],
    data_requirements: [],
    dependencies: [],
  };

  function forgedLegacyManifest(): ZoonArtifactManifest {
    const digest = ArtifactTrustEngine.computeCanonicalDigest(content);
    return {
      manifest_version: "3.0",
      identity: {
        artifact_id: "urn:zoon:artifact:agent:sales-qualifier",
        version: "2.0.0",
        content_digest: digest,
        artifact_type: "AGENT",
        title: "Sales Qualifier",
      },
      content,
      provenance: {
        builder_id: "developer_1",
        project_id: "project_1",
        build_id: "880e8400-e29b-41d4-a716-446655440000",
        built_at: new Date().toISOString(),
      },
      compatibility: { zoon_core_min_version: "3.0.0" },
      certification: {
        certification_id: "880e8400-e29b-41d4-a716-446655440001",
        artifact_id: "urn:zoon:artifact:agent:sales-qualifier",
        version: "2.0.0",
        content_digest: digest,
        status: "CERTIFIED",
      },
      signature: {
        algorithm: "Ed25519",
        key_id: "caller_claimed_key",
        signature: "a".repeat(128),
        signed_digest: digest,
        signed_at: new Date().toISOString(),
        signer_authority: "ZOON_CERTIFICATION_AUTHORITY",
      },
    };
  }

  function forgedLegacyPackage(manifest: ZoonArtifactManifest): ZoonDistributionPackage {
    return {
      package_id: "pkg_legacy_forged",
      package_version: "3.0",
      artifact_urn: manifest.identity.artifact_id,
      artifact_version: manifest.identity.version,
      manifest,
      package_sha256: "a".repeat(64),
      created_at: new Date().toISOString(),
      publisher_id: "developer_1",
      distribution_channel: "ZOON_MOTHER_CORE_REGISTRY",
    };
  }

  beforeEach(() => {
    MotherCoreArtifactRegistryService.clear();
    CustomerArtifactInstallationEngine.clear();
  });

  it("blocks legacy packaging even when the manifest claims CERTIFIED and carries a signature string", () => {
    expect(() =>
      ArtifactDistributionPackageEngine.createDistributionPackage(
        forgedLegacyManifest(),
        "developer_1"
      )
    ).toThrow("LEGACY_DISTRIBUTION_PACKAGING_DISABLED_USE_CERTIFICATION_V1");
  });

  it("never verifies or registers a legacy package", () => {
    const pkg = forgedLegacyPackage(forgedLegacyManifest());
    expect(ArtifactDistributionPackageEngine.verifyDistributionPackage(pkg)).toBe(false);
    expect(() => MotherCoreArtifactRegistryService.publishPackage(pkg)).toThrow(
      "REGISTRY_PUBLISH_DENIED"
    );
    expect(
      MotherCoreArtifactRegistryService.getPackage(pkg.artifact_urn, pkg.artifact_version)
    ).toBeUndefined();
  });

  it("denies customer installation when only a legacy signature string is present", () => {
    const manifest = forgedLegacyManifest();
    const pkg = forgedLegacyPackage(manifest);
    const result = CustomerArtifactInstallationEngine.installArtifact({
      package: pkg,
      customerTenantId: "tenant_test",
      customerEntitlement: { isValid: true },
      installedBy: "test_admin",
    });

    expect(result.success).toBe(false);
    expect(result.decision.decision).toBe("DENY");
    expect((result.decision as ArtifactDenyEvidence).failed_check).toBe("INVALID_SIGNATURE");
    expect(result.admissionDecision.execution_started).toBe(false);
    expect(result.admissionDecision.credential_issued).toBe(false);
    expect(result.installationRecord).toBeUndefined();
  });
});
