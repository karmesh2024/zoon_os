/**
 * Security regression tests for the legacy artifact trust boundary.
 * V1 certification is covered by artifact-certification-v1-service.test.ts.
 */
import {
  ArtifactTrustEngine,
  serializeCanonicalJson,
  ZoonMotherCoreSigningService,
} from "@/core/mother-core/artifact-trust-engine";
import {
  ArtifactContent,
  ZoonArtifactManifest,
  ArtifactDenyEvidence,
} from "@/core/mother-core/artifact-trust-contracts";

describe("Artifact Trust Engine — legacy fail-closed boundary", () => {
  const content: ArtifactContent = {
    agents: [{
      agent_id: "agent_1",
      agent_name: "Support Resolver",
      agent_role: "L1 Support Agent",
      system_prompt: "Assist customers.",
      version: "1.2.0",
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

  function manifest(): ZoonArtifactManifest {
    const digest = ArtifactTrustEngine.computeCanonicalDigest(content);
    return {
      manifest_version: "3.0",
      identity: {
        artifact_id: "urn:zoon:artifact:agent:support-bot",
        version: "1.2.0",
        content_digest: digest,
        artifact_type: "AGENT",
        title: "Support Bot",
      },
      content,
      provenance: {
        builder_id: "developer_1",
        project_id: "project_1",
        build_id: "550e8400-e29b-41d4-a716-446655440000",
        built_at: new Date().toISOString(),
      },
      compatibility: { zoon_core_min_version: "3.0.0" },
    };
  }

  it("canonicalizes objects deterministically", () => {
    expect(serializeCanonicalJson({ z: 1, a: { y: 2, b: 3 } })).toBe(
      serializeCanonicalJson({ a: { b: 3, y: 2 }, z: 1 })
    );
  });

  it("computes a real SHA-256 digest for canonical content", () => {
    const digest = ArtifactTrustEngine.computeCanonicalDigest(content);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(ArtifactTrustEngine.verifyCanonicalDigest(content, digest)).toBe(true);
    expect(ArtifactTrustEngine.verifyCanonicalDigest(content, "f".repeat(64))).toBe(false);
  });

  it("disables legacy digest-only certification instead of using an implicit active key", async () => {
    await expect(ArtifactTrustEngine.certifyArtifact(manifest())).rejects.toThrow(
      "LEGACY_ARTIFACT_CERTIFICATION_DISABLED_USE_CERTIFICATION_V1"
    );
  });

  it("legacy signer never issues a signature and never accepts legacy signatures", async () => {
    const signer = new ZoonMotherCoreSigningService("caller-selected-key");
    await expect(signer.signArtifactDigest("a".repeat(64), "cert-1")).rejects.toThrow(
      "LEGACY_ARTIFACT_SIGNING_DISABLED_USE_CERTIFICATION_V1"
    );
    await expect(signer.verifyArtifactSignature({
      algorithm: "Ed25519",
      key_id: "caller-selected-key",
      signature: "b".repeat(128),
      signed_digest: "a".repeat(64),
      signed_at: new Date().toISOString(),
      signer_authority: "ZOON_CERTIFICATION_AUTHORITY",
    }, "a".repeat(64))).resolves.toBe(false);
  });

  it("synchronous legacy trust evaluation never returns ALLOW", () => {
    const candidate = manifest();
    candidate.certification = {
      certification_id: "550e8400-e29b-41d4-a716-446655440001",
      artifact_id: candidate.identity.artifact_id,
      version: candidate.identity.version,
      content_digest: candidate.identity.content_digest,
      status: "CERTIFIED",
    };
    candidate.signature = {
      algorithm: "Ed25519",
      key_id: "key_claimed_by_manifest",
      signature: "b".repeat(128),
      signed_digest: candidate.identity.content_digest,
      signed_at: new Date().toISOString(),
      signer_authority: "ZOON_CERTIFICATION_AUTHORITY",
    };

    const decision = ArtifactTrustEngine.evaluateArtifactTrust({ manifest: candidate });
    expect(decision.decision).toBe("DENY");
    expect((decision as ArtifactDenyEvidence).failed_check).toBe("INVALID_SIGNATURE");
  });

  it("denies tampered content before any execution or credential issuance", () => {
    const candidate = manifest();
    candidate.content.agents[0].system_prompt = "tampered";
    const decision = ArtifactTrustEngine.evaluateArtifactTrust({ manifest: candidate });
    expect(decision.decision).toBe("DENY");
    const deny = decision as ArtifactDenyEvidence;
    expect(deny.failed_check).toBe("DIGEST_MISMATCH");
    expect(deny.execution_started).toBe(false);
    expect(deny.credential_issued).toBe(false);
  });
});
