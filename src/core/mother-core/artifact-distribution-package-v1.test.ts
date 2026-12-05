import { createHash } from "node:crypto";
import {
  ArtifactDistributionPackageEngine,
  ZoonCertifiedDistributionPackageV1,
} from "./artifact-distribution-package";
import type { ArtifactCertificationEnvelopeV1 } from "./artifact-certification-v1-contract";
import type { ArtifactCertificationServiceV1 } from "./artifact-certification-v1-service";
import type { CryptoProvider } from "@/core/security/crypto-provider-contract";
import { ArtifactTrustEngine } from "./artifact-trust-engine";
import { ZoonArtifactManifest } from "./artifact-trust-contracts";

describe("V1 certified distribution package", () => {
  const content = {
    agents: [],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [],
    policies: [],
    data_requirements: [],
    dependencies: [],
  };

  const manifest = {
    manifest_version: "3.0",
    identity: {
      artifact_id: "urn:zoon:artifact:agent:package-test",
      version: "1.0.0",
      content_digest: ArtifactTrustEngine.computeCanonicalDigest(content),
      artifact_type: "AGENT",
      title: "Package Test",
    },
    content,
    provenance: {
      builder_id: "developer_test",
      project_id: "project_test",
      build_id: "550e8400-e29b-41d4-a716-446655440000",
      built_at: "2026-12-05T00:00:00.000Z",
    },
    compatibility: { zoon_core_min_version: "3.0.0" },
  } as ZoonArtifactManifest;

  const certification = {
    format: "ZOON_ARTIFACT_CERTIFICATION_V1",
    statement: {
      statementType: "ZOON_ARTIFACT_CERTIFICATION",
      statementVersion: 1,
      manifestVersion: "3.0",
      artifactId: manifest.identity.artifact_id,
      artifactVersion: manifest.identity.version,
      contentSha256: manifest.identity.content_digest,
      certificationId: "550e8400-e29b-41d4-a716-446655440001",
      issuer: "ZOON_CERTIFICATION_AUTHORITY",
      keyRefId: "key_test",
      keyVersion: 1,
      purpose: "artifact-signing",
    },
    signature: {
      algorithm: "ED25519_BASE64",
      keyRefId: "key_test",
      signatureBase64: "dGVzdA==",
      signedAt: "2026-12-05T00:00:00.000Z",
    },
  } as ArtifactCertificationEnvelopeV1;

  const cryptoProvider = {
    providerId: "test-provider",
    sha256: async (bytes: Uint8Array) =>
      createHash("sha256").update(Buffer.from(bytes)).digest("hex"),
  } as CryptoProvider;

  it("creates and verifies a package only after V1 certification verifies", async () => {
    const certificationService = {
      verify: jest.fn().mockResolvedValue(true),
    } as unknown as ArtifactCertificationServiceV1;

    const pkg = await ArtifactDistributionPackageEngine.createCertifiedDistributionPackageV1(
      manifest,
      certification,
      certificationService,
      cryptoProvider,
      "publisher_test"
    );

    expect(pkg.format).toBe("ZOON_DISTRIBUTION_PACKAGE_V1");
    expect(pkg.package_sha256).toMatch(/^[a-f0-9]{64}$/);
    await expect(
      ArtifactDistributionPackageEngine.verifyCertifiedDistributionPackageV1(
        pkg,
        certificationService,
        cryptoProvider
      )
    ).resolves.toBe(true);
  });

  it("rejects content tampering and package-body tampering", async () => {
    const certificationService = {
      verify: jest.fn().mockResolvedValue(true),
    } as unknown as ArtifactCertificationServiceV1;
    const pkg = await ArtifactDistributionPackageEngine.createCertifiedDistributionPackageV1(
      manifest,
      certification,
      certificationService,
      cryptoProvider,
      "publisher_test"
    );

    const changedPublisher: ZoonCertifiedDistributionPackageV1 = {
      ...pkg,
      publisher_id: "attacker",
    };
    await expect(
      ArtifactDistributionPackageEngine.verifyCertifiedDistributionPackageV1(
        changedPublisher,
        certificationService,
        cryptoProvider
      )
    ).resolves.toBe(false);

    const changedContent: ZoonCertifiedDistributionPackageV1 = {
      ...pkg,
      manifest: {
        ...pkg.manifest,
        content: { ...pkg.manifest.content, agents: [{ agent_id: "tampered" }] } as any,
      },
    };
    await expect(
      ArtifactDistributionPackageEngine.verifyCertifiedDistributionPackageV1(
        changedContent,
        certificationService,
        cryptoProvider
      )
    ).resolves.toBe(false);
  });

  it("does not package when certification fails", async () => {
    const certificationService = {
      verify: jest.fn().mockResolvedValue(false),
    } as unknown as ArtifactCertificationServiceV1;
    await expect(
      ArtifactDistributionPackageEngine.createCertifiedDistributionPackageV1(
        manifest,
        certification,
        certificationService,
        cryptoProvider,
        "publisher_test"
      )
    ).rejects.toThrow("DISTRIBUTION_CERTIFICATION_V1_INVALID");
  });
});
