import "server-only";

import {
  CryptoKeyDescriptor,
  CryptoEnvironment,
} from "@/core/security/crypto-provider-contract";
import {
  ArtifactTrustAnchorResolver,
  PinnedArtifactTrustAnchor,
} from "./artifact-certification-v1-contract";

interface ArtifactTrustBundleV1 {
  format: "ZOON_ARTIFACT_TRUST_BUNDLE_V1";
  bundleVersion: number;
  issuer: "ZOON_CERTIFICATION_AUTHORITY";
  environment: CryptoEnvironment;
  anchors: PinnedArtifactTrustAnchor[];
}

function fail(code: string): never {
  throw new Error(code);
}

function parseTrustBundle(raw: string | undefined): ArtifactTrustBundleV1 {
  if (!raw) return fail("ZOON_ARTIFACT_TRUST_BUNDLE_REQUIRED");

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("ZOON_ARTIFACT_TRUST_BUNDLE_JSON_INVALID");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return fail("ZOON_ARTIFACT_TRUST_BUNDLE_SHAPE_INVALID");
  }

  const bundle = parsed as Partial<ArtifactTrustBundleV1>;
  if (
    bundle.format !== "ZOON_ARTIFACT_TRUST_BUNDLE_V1" ||
    bundle.bundleVersion !== 1 ||
    bundle.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
    !["development", "test", "staging", "production"].includes(bundle.environment || "") ||
    !Array.isArray(bundle.anchors) ||
    bundle.anchors.length === 0
  ) {
    return fail("ZOON_ARTIFACT_TRUST_BUNDLE_CONTRACT_INVALID");
  }

  const seen = new Set<string>();
  for (const anchor of bundle.anchors) {
    if (
      !anchor ||
      anchor.issuer !== bundle.issuer ||
      typeof anchor.keyRefId !== "string" ||
      anchor.keyRefId.trim().length === 0 ||
      !Number.isSafeInteger(anchor.keyVersion) ||
      anchor.keyVersion < 1 ||
      anchor.algorithm !== "ED25519_BASE64" ||
      anchor.purpose !== "artifact-signing" ||
      !["ACTIVE", "DEPRECATED", "REVOKED"].includes(anchor.status) ||
      anchor.environment !== bundle.environment ||
      typeof anchor.publicKeyPem !== "string" ||
      !anchor.publicKeyPem.includes("BEGIN PUBLIC KEY") ||
      typeof anchor.publicKeyFingerprint !== "string" ||
      !/^[a-f0-9]{64}$/.test(anchor.publicKeyFingerprint)
    ) {
      return fail("ZOON_ARTIFACT_TRUST_ANCHOR_INVALID");
    }

    const identity = `${anchor.keyRefId}:${anchor.keyVersion}`;
    if (seen.has(identity)) return fail("ZOON_ARTIFACT_TRUST_ANCHOR_DUPLICATE");
    seen.add(identity);
  }

  return bundle as ArtifactTrustBundleV1;
}

/**
 * Resolves only explicitly pinned public keys from a deployment-provided trust
 * bundle. The bundle contains public keys only; it never creates, rotates, or
 * substitutes signing keys. Updating trust requires an explicit deployment
 * configuration change and review.
 */
export class EnvironmentPinnedArtifactTrustBundle
  implements ArtifactTrustAnchorResolver
{
  constructor(
    private readonly expectedEnvironment: CryptoEnvironment,
    private readonly readBundle: () => string | undefined = () =>
      process.env.ZOON_ARTIFACT_TRUST_BUNDLE_JSON
  ) {}

  private load(): ArtifactTrustBundleV1 {
    const bundle = parseTrustBundle(this.readBundle());
    if (bundle.environment !== this.expectedEnvironment) {
      return fail("ZOON_ARTIFACT_TRUST_BUNDLE_ENVIRONMENT_MISMATCH");
    }
    return bundle;
  }

  async resolve(
    keyRefId: string,
    keyVersion: number
  ): Promise<PinnedArtifactTrustAnchor | null> {
    const bundle = this.load();
    return (
      bundle.anchors.find(
        (anchor) =>
          anchor.keyRefId === keyRefId && anchor.keyVersion === keyVersion
      ) || null
    );
  }

  async assertSigningKeyAuthorized(
    descriptor: CryptoKeyDescriptor
  ): Promise<PinnedArtifactTrustAnchor> {
    const anchor = await this.resolve(descriptor.keyRefId, descriptor.keyVersion);
    if (
      !anchor ||
      anchor.status !== "ACTIVE" ||
      descriptor.status !== "ACTIVE" ||
      descriptor.providerId.trim().length === 0 ||
      descriptor.environment !== this.expectedEnvironment ||
      descriptor.algorithm !== anchor.algorithm ||
      descriptor.purpose !== anchor.purpose ||
      descriptor.publicKeyPem !== anchor.publicKeyPem ||
      descriptor.publicKeyFingerprint !== anchor.publicKeyFingerprint
    ) {
      return fail("ZOON_ARTIFACT_SIGNING_KEY_NOT_PINNED_OR_AUTHORIZED");
    }
    return anchor;
  }
}
