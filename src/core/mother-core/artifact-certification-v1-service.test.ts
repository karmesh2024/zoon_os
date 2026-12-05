jest.mock("server-only", () => ({}));

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalDevelopmentCryptoProvider } from "@/core/security/local-development-crypto-provider";
import {
  ArtifactTrustAnchorResolver,
  PinnedArtifactTrustAnchor,
} from "@/core/mother-core/artifact-certification-v1-contract";
import { ArtifactCertificationServiceV1 } from "@/core/mother-core/artifact-certification-v1-service";

describe("ArtifactCertificationServiceV1", () => {
  const originalEnv = {
    nodeEnv: process.env.NODE_ENV,
    provider: process.env.ZOON_CRYPTO_PROVIDER,
    zoonEnvironment: process.env.ZOON_ENVIRONMENT,
    passphrase: process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE,
    keyDir: process.env.ZOON_LOCAL_CRYPTO_KEY_DIR,
  };
  let keyDirectory: string;

  beforeAll(async () => {
    keyDirectory = await mkdtemp(join(tmpdir(), "zoon-artifact-cert-v1-"));
    process.env.NODE_ENV = "test";
    process.env.ZOON_CRYPTO_PROVIDER = "local-development";
    process.env.ZOON_ENVIRONMENT = "test";
    process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE = "test-only-passphrase-long-enough";
    process.env.ZOON_LOCAL_CRYPTO_KEY_DIR = keyDirectory;
  });

  afterAll(async () => {
    await rm(keyDirectory, { recursive: true, force: true });
    if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv.nodeEnv;
    if (originalEnv.provider === undefined) delete process.env.ZOON_CRYPTO_PROVIDER;
    else process.env.ZOON_CRYPTO_PROVIDER = originalEnv.provider;
    if (originalEnv.zoonEnvironment === undefined) delete process.env.ZOON_ENVIRONMENT;
    else process.env.ZOON_ENVIRONMENT = originalEnv.zoonEnvironment;
    if (originalEnv.passphrase === undefined) delete process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE;
    else process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE = originalEnv.passphrase;
    if (originalEnv.keyDir === undefined) delete process.env.ZOON_LOCAL_CRYPTO_KEY_DIR;
    else process.env.ZOON_LOCAL_CRYPTO_KEY_DIR = originalEnv.keyDir;
  });

  async function setup() {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createSigningKey("artifact-signing");
    const anchor: PinnedArtifactTrustAnchor = {
      issuer: "ZOON_CERTIFICATION_AUTHORITY",
      keyRefId: key.keyRefId,
      keyVersion: key.keyVersion,
      algorithm: "ED25519_BASE64",
      purpose: "artifact-signing",
      status: "ACTIVE",
      environment: "test",
      publicKeyPem: key.publicKeyPem!,
      publicKeyFingerprint: key.publicKeyFingerprint!,
    };
    const resolver: ArtifactTrustAnchorResolver = {
      resolve: async (keyRefId, keyVersion) =>
        keyRefId === anchor.keyRefId && keyVersion === anchor.keyVersion ? anchor : null,
      assertSigningKeyAuthorized: async (descriptor) => {
        if (
          descriptor.keyRefId !== anchor.keyRefId ||
          descriptor.keyVersion !== anchor.keyVersion ||
          descriptor.publicKeyFingerprint !== anchor.publicKeyFingerprint
        ) {
          throw new Error("TEST_KEY_NOT_PINNED");
        }
        return anchor;
      },
    };
    return { provider, key, anchor, resolver, service: new ArtifactCertificationServiceV1(provider, resolver) };
  }

  const input = {
    manifestVersion: "3.0",
    artifactId: "urn:zoon:artifact:agent:support-bot",
    artifactVersion: "1.2.0",
    contentSha256: "a".repeat(64),
    certificationId: "550e8400-e29b-41d4-a716-446655440000",
  };

  it("certifies and verifies the exact versioned statement", async () => {
    const { service, key } = await setup();
    const envelope = await service.certify({ ...input, keyRefId: key.keyRefId });
    await expect(service.verify({
      envelope,
      expectedManifestVersion: input.manifestVersion,
      expectedArtifactId: input.artifactId,
      expectedArtifactVersion: input.artifactVersion,
      expectedContentSha256: input.contentSha256,
      expectedCertificationId: input.certificationId,
    })).resolves.toBe(true);
  });

  it("rejects changes to artifact identity, version, digest, or certification identity", async () => {
    const { service, key } = await setup();
    const envelope = await service.certify({ ...input, keyRefId: key.keyRefId });
    const expected = {
      expectedManifestVersion: input.manifestVersion,
      expectedArtifactId: input.artifactId,
      expectedArtifactVersion: input.artifactVersion,
      expectedContentSha256: input.contentSha256,
      expectedCertificationId: input.certificationId,
    };
    const changes = [
      { expectedArtifactId: "urn:zoon:artifact:agent:other" },
      { expectedArtifactVersion: "1.2.1" },
      { expectedContentSha256: "b".repeat(64) },
      { expectedCertificationId: "550e8400-e29b-41d4-a716-446655440001" },
      { expectedManifestVersion: "4.0" },
    ];
    for (const change of changes) {
      await expect(service.verify({ envelope, ...expected, ...change })).resolves.toBe(false);
    }
  });

  it("rejects a changed statement even when caller supplies original expected values", async () => {
    const { service, key } = await setup();
    const envelope = await service.certify({ ...input, keyRefId: key.keyRefId });
    const tampered = {
      ...envelope,
      statement: { ...envelope.statement, artifactId: "urn:zoon:artifact:agent:tampered" },
    };
    await expect(service.verify({
      envelope: tampered,
      expectedManifestVersion: input.manifestVersion,
      expectedArtifactId: input.artifactId,
      expectedArtifactVersion: input.artifactVersion,
      expectedContentSha256: input.contentSha256,
      expectedCertificationId: input.certificationId,
    })).resolves.toBe(false);
  });

  it("rejects unknown trust anchors and malformed signatures", async () => {
    const { service, key, provider, anchor } = await setup();
    const envelope = await service.certify({ ...input, keyRefId: key.keyRefId });
    const unknownResolver: ArtifactTrustAnchorResolver = {
      resolve: async () => null,
      assertSigningKeyAuthorized: async () => anchor,
    };
    const unknownService = new ArtifactCertificationServiceV1(provider, unknownResolver);
    const expected = {
      envelope,
      expectedManifestVersion: input.manifestVersion,
      expectedArtifactId: input.artifactId,
      expectedArtifactVersion: input.artifactVersion,
      expectedContentSha256: input.contentSha256,
      expectedCertificationId: input.certificationId,
    };
    await expect(unknownService.verify(expected)).resolves.toBe(false);

    const malformed = {
      ...envelope,
      signature: { ...envelope.signature, signatureBase64: "not-base64!" },
    };
    await expect(service.verify({ ...expected, envelope: malformed })).resolves.toBe(false);
  });

  it("rejects revoked or mismatched pinned keys", async () => {
    const { service, key, provider, anchor } = await setup();
    const envelope = await service.certify({ ...input, keyRefId: key.keyRefId });
    const revokedResolver: ArtifactTrustAnchorResolver = {
      resolve: async () => ({ ...anchor, status: "REVOKED" }),
      assertSigningKeyAuthorized: async () => anchor,
    };
    const revokedService = new ArtifactCertificationServiceV1(provider, revokedResolver);
    const expected = {
      envelope,
      expectedManifestVersion: input.manifestVersion,
      expectedArtifactId: input.artifactId,
      expectedArtifactVersion: input.artifactVersion,
      expectedContentSha256: input.contentSha256,
      expectedCertificationId: input.certificationId,
    };
    await expect(revokedService.verify(expected)).resolves.toBe(false);

    const mismatchedResolver: ArtifactTrustAnchorResolver = {
      resolve: async () => ({ ...anchor, publicKeyFingerprint: "f".repeat(64) }),
      assertSigningKeyAuthorized: async () => anchor,
    };
    const mismatchedService = new ArtifactCertificationServiceV1(provider, mismatchedResolver);
    await expect(mismatchedService.verify(expected)).resolves.toBe(false);
  });

  it("fails closed when the requested signing key is not available", async () => {
    const { service } = await setup();
    await expect(service.certify({
      ...input,
      keyRefId: "11111111-1111-4111-8111-111111111111",
    })).rejects.toThrow("CRYPTO_KEY_NOT_FOUND_OR_UNREADABLE");
  });
});
