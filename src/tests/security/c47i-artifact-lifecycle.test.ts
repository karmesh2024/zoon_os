/**
 * Security regression tests for artifact lifecycle governance.
 * Legacy SIGNED/PUBLISHED transitions are disabled until V1 certification is wired.
 */
import {
  ArtifactLifecycleGovernanceEngine,
} from "../../core/developer-platform/artifact-lifecycle-governance";

describe("Artifact Lifecycle Governance — V1 certification gate", () => {
  beforeEach(() => ArtifactLifecycleGovernanceEngine.resetStore());

  function createValidatedDraft() {
    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: "prod_security_test",
      developer_id: "dev_security_test",
      developer_license_id: "lic_security_test",
      version: "1.0.0",
      capabilities: ["workspace.use", "agent.build"],
      content_data: 'console.log("Zoon Artifact Core V1");',
    });

    const validation = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: "VALIDATED",
      caller_type: "DEVELOPER",
      caller_id: "dev_security_test",
    });
    expect(validation.success).toBe(true);
    expect(validation.record?.current_state).toBe("VALIDATED");
    return draft;
  }

  it("allows draft validation but blocks legacy developer signing", () => {
    const draft = createValidatedDraft();
    const result = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: "SIGNED",
      caller_type: "DEVELOPER",
      caller_id: "dev_security_test",
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain("V1_CERTIFICATION_REQUIRED");
    expect(ArtifactLifecycleGovernanceEngine.getArtifact(draft.artifact_id)?.current_state).toBe("VALIDATED");
  });

  it("blocks publication even when the caller claims Mother Core authority", () => {
    const draft = createValidatedDraft();
    const result = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: "PUBLISHED",
      caller_type: "MOTHER_CORE",
      caller_id: "mother_core_sovereign",
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain("V1_CERTIFICATION_REQUIRED");
    expect(ArtifactLifecycleGovernanceEngine.getArtifact(draft.artifact_id)?.current_state).toBe("VALIDATED");
  });

  it("keeps terminal revocation enforcement active", () => {
    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: "prod_revoked_test",
      developer_id: "dev_revoked_test",
      developer_license_id: "lic_revoked_test",
      version: "1.0.0",
      content_data: "untrusted code",
    });

    const revoked = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: "REVOKED",
      caller_type: "MOTHER_CORE",
      caller_id: "mother_core_sovereign",
      reason: "Security regression test",
    });
    expect(revoked.success).toBe(true);

    const resumed = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: "RUNNING",
      caller_type: "CUSTOMER",
      caller_id: "customer_test",
    });
    expect(resumed.success).toBe(false);
    expect(resumed.error).toContain("INVALID_TRANSITION");
  });
});
