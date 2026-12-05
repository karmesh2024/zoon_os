jest.mock("server-only", () => ({}));

import { CryptoKeyDescriptor } from "@/core/security/crypto-provider-contract";
import { PinnedArtifactTrustAnchor } from "@/core/mother-core/artifact-certification-v1-contract";
import { EnvironmentPinnedArtifactTrustBundle } from "@/core/mother-core/environment-pinned-artifact-trust-bundle";

describe("EnvironmentPinnedArtifactTrustBundle", () => {
  const anchor: PinnedArtifactTrustAnchor = {
    issuer: "ZOON_CERTIFICATION_AUTHORITY",
    keyRefId: "550e8400-e29b-41d4-a716-446655440000",
    keyVersion: 1,
    algorithm: "ED25519_BASE64",
    purpose: "artifact-signing",
    status: "ACTIVE",
    environment: "test",
    publicKeyPem: "-----BEGIN PUBLIC KEY-----\nTEST PUBLIC KEY MATERIAL\n-----END PUBLIC KEY-----",
    publicKeyFingerprint: "a".repeat(64),
  };

  function bundle(overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      format: "ZOON_ARTIFACT_TRUST_BUNDLE_V1",
      bundleVersion: 1,
      issuer: "ZOON_CERTIFICATION_AUTHORITY",
      environment: "test",
      anchors: [anchor],
      ...overrides,
    });
  }

  const descriptor: CryptoKeyDescriptor = {
    keyRefId: anchor.keyRefId,
    providerId: "local-development",
    environment: "test",
    purpose: "artifact-signing",
    algorithm: "ED25519_BASE64",
    keyVersion: 1,
    publicKeyPem: anchor.publicKeyPem,
    publicKeyFingerprint: anchor.publicKeyFingerprint,
    status: "ACTIVE",
    createdAt: "2026-12-05T10:00:00.000Z",
  };

  it("resolves only an exact pinned key reference and version", async () => {
    const resolver = new EnvironmentPinnedArtifactTrustBundle("test", () => bundle());
    await expect(resolver.resolve(anchor.keyRefId, 1)).resolves.toEqual(anchor);
    await expect(resolver.resolve(anchor.keyRefId, 2)).resolves.toBeNull();
    await expect(resolver.resolve("550e8400-e29b-41d4-a716-446655440001", 1)).resolves.toBeNull();
  });

  it("authorizes only a descriptor matching the pinned key", async () => {
    const resolver = new EnvironmentPinnedArtifactTrustBundle("test", () => bundle());
    await expect(resolver.assertSigningKeyAuthorized(descriptor)).resolves.toEqual(anchor);
    await expect(resolver.assertSigningKeyAuthorized({
      ...descriptor,
      publicKeyFingerprint: "b".repeat(64),
    })).rejects.toThrow("ZOON_ARTIFACT_SIGNING_KEY_NOT_PINNED_OR_AUTHORIZED");
  });

  it("fails closed when the trust bundle is absent or malformed", async () => {
    const missing = new EnvironmentPinnedArtifactTrustBundle("test", () => undefined);
    await expect(missing.resolve(anchor.keyRefId, 1)).rejects.toThrow("ZOON_ARTIFACT_TRUST_BUNDLE_REQUIRED");

    const malformed = new EnvironmentPinnedArtifactTrustBundle("test", () => "{bad-json");
    await expect(malformed.resolve(anchor.keyRefId, 1)).rejects.toThrow("ZOON_ARTIFACT_TRUST_BUNDLE_JSON_INVALID");
  });

  it("rejects environment mismatch, duplicate key versions, and invalid anchor metadata", async () => {
    const wrongEnvironment = new EnvironmentPinnedArtifactTrustBundle(
      "production",
      () => bundle()
    );
    await expect(wrongEnvironment.resolve(anchor.keyRefId, 1)).rejects.toThrow(
      "ZOON_ARTIFACT_TRUST_BUNDLE_ENVIRONMENT_MISMATCH"
    );

    const duplicate = new EnvironmentPinnedArtifactTrustBundle("test", () =>
      bundle({ anchors: [anchor, anchor] })
    );
    await expect(duplicate.resolve(anchor.keyRefId, 1)).rejects.toThrow(
      "ZOON_ARTIFACT_TRUST_ANCHOR_DUPLICATE"
    );

    const revoked = new EnvironmentPinnedArtifactTrustBundle("test", () =>
      bundle({ anchors: [{ ...anchor, status: "REVOKED" }] })
    );
    await expect(revoked.assertSigningKeyAuthorized(descriptor)).rejects.toThrow(
      "ZOON_ARTIFACT_SIGNING_KEY_NOT_PINNED_OR_AUTHORIZED"
    );
  });
});
