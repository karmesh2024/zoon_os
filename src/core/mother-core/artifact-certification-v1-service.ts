import "server-only";

import { createPublicKey } from "node:crypto";
import { CryptoProvider } from "@/core/security/crypto-provider-contract";
import {
  ArtifactCertificationEnvelopeV1,
  ArtifactTrustAnchorResolver,
  createArtifactCertificationStatementV1,
  serializeArtifactCertificationStatementV1,
} from "./artifact-certification-v1-contract";

async function fingerprintPublicKey(cryptoProvider: CryptoProvider, publicKeyPem: string): Promise<string | null> {
  try {
    const der = createPublicKey(publicKeyPem).export({ type: "spki", format: "der" });
    return await cryptoProvider.sha256(new Uint8Array(der));
  } catch {
    return null;
  }
}

function assertAnchorMatchesDescriptor(
  anchor: Awaited<ReturnType<ArtifactTrustAnchorResolver["assertSigningKeyAuthorized"]>>,
  descriptor: Awaited<ReturnType<CryptoProvider["getKeyDescriptor"]>>
): void {
  if (
    anchor.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
    anchor.keyRefId !== descriptor.keyRefId ||
    anchor.keyVersion !== descriptor.keyVersion ||
    anchor.algorithm !== descriptor.algorithm ||
    anchor.purpose !== descriptor.purpose ||
    anchor.environment !== descriptor.environment ||
    anchor.status !== "ACTIVE" ||
    descriptor.status !== "ACTIVE" ||
    !descriptor.publicKeyPem ||
    !descriptor.publicKeyFingerprint ||
    anchor.publicKeyPem !== descriptor.publicKeyPem ||
    anchor.publicKeyFingerprint !== descriptor.publicKeyFingerprint
  ) {
    throw new Error("ARTIFACT_CERTIFICATION_TRUST_ANCHOR_MISMATCH");
  }
}

export class ArtifactCertificationServiceV1 {
  constructor(
    private readonly cryptoProvider: CryptoProvider,
    private readonly trustAnchors: ArtifactTrustAnchorResolver
  ) {}

  async certify(input: {
    manifestVersion: string;
    artifactId: string;
    artifactVersion: string;
    contentSha256: string;
    certificationId: string;
    keyRefId: string;
  }): Promise<ArtifactCertificationEnvelopeV1> {
    const descriptor = await this.cryptoProvider.getKeyDescriptor(input.keyRefId);
    if (
      descriptor.purpose !== "artifact-signing" ||
      descriptor.algorithm !== "ED25519_BASE64" ||
      descriptor.status !== "ACTIVE"
    ) {
      throw new Error("ARTIFACT_CERTIFICATION_SIGNING_KEY_NOT_ACTIVE_OR_AUTHORIZED");
    }

    const anchor = await this.trustAnchors.assertSigningKeyAuthorized(descriptor);
    assertAnchorMatchesDescriptor(anchor, descriptor);
    const actualFingerprint = await fingerprintPublicKey(this.cryptoProvider, descriptor.publicKeyPem!);
    if (!actualFingerprint || actualFingerprint !== descriptor.publicKeyFingerprint || actualFingerprint !== anchor.publicKeyFingerprint) {
      throw new Error("ARTIFACT_CERTIFICATION_SIGNING_KEY_FINGERPRINT_INVALID");
    }

    const statement = createArtifactCertificationStatementV1({
      ...input,
      keyVersion: descriptor.keyVersion,
    });
    const statementBytes = serializeArtifactCertificationStatementV1(statement);
    const signature = await this.cryptoProvider.sign(
      descriptor.keyRefId,
      "artifact-signing",
      statementBytes
    );

    if (
      signature.algorithm !== "ED25519_BASE64" ||
      signature.keyRefId !== descriptor.keyRefId ||
      !Number.isFinite(Date.parse(signature.signedAt))
    ) {
      throw new Error("ARTIFACT_CERTIFICATION_SIGNATURE_ENVELOPE_INVALID");
    }

    // Prove the stored private key actually corresponds to the independently
    // pinned public key before returning a certification envelope.
    const selfVerified = await this.cryptoProvider.verify(
      signature,
      anchor.publicKeyPem,
      statementBytes
    );
    if (!selfVerified) {
      throw new Error("ARTIFACT_CERTIFICATION_SIGNING_KEY_PAIR_MISMATCH");
    }

    return {
      format: "ZOON_ARTIFACT_CERTIFICATION_V1",
      statement,
      signature,
    };
  }

  async verify(input: {
    envelope: ArtifactCertificationEnvelopeV1;
    expectedManifestVersion: string;
    expectedArtifactId: string;
    expectedArtifactVersion: string;
    expectedContentSha256: string;
    expectedCertificationId: string;
  }): Promise<boolean> {
    const { envelope } = input;
    if (
      !envelope ||
      envelope.format !== "ZOON_ARTIFACT_CERTIFICATION_V1" ||
      !envelope.statement ||
      !envelope.signature ||
      envelope.signature.algorithm !== "ED25519_BASE64" ||
      !Number.isFinite(Date.parse(envelope.signature.signedAt))
    ) {
      return false;
    }

    const statement = envelope.statement;
    if (
      statement.manifestVersion !== input.expectedManifestVersion ||
      statement.artifactId !== input.expectedArtifactId ||
      statement.artifactVersion !== input.expectedArtifactVersion ||
      statement.contentSha256 !== input.expectedContentSha256 ||
      statement.certificationId !== input.expectedCertificationId ||
      statement.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
      statement.purpose !== "artifact-signing" ||
      statement.keyRefId !== envelope.signature.keyRefId
    ) {
      return false;
    }

    let statementBytes: Uint8Array;
    try {
      statementBytes = serializeArtifactCertificationStatementV1(statement);
    } catch {
      return false;
    }

    let anchor: Awaited<ReturnType<ArtifactTrustAnchorResolver["resolve"]>>;
    try {
      anchor = await this.trustAnchors.resolve(statement.keyRefId, statement.keyVersion);
    } catch {
      return false;
    }
    if (
      !anchor ||
      anchor.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
      anchor.keyRefId !== statement.keyRefId ||
      anchor.keyVersion !== statement.keyVersion ||
      anchor.algorithm !== "ED25519_BASE64" ||
      anchor.purpose !== "artifact-signing" ||
      anchor.status !== "ACTIVE" ||
      anchor.environment !== this.cryptoProvider.environment ||
      !anchor.publicKeyPem ||
      !/^[a-f0-9]{64}$/.test(anchor.publicKeyFingerprint)
    ) {
      return false;
    }

    const actualFingerprint = await fingerprintPublicKey(this.cryptoProvider, anchor.publicKeyPem);
    if (!actualFingerprint || actualFingerprint !== anchor.publicKeyFingerprint) return false;

    try {
      return await this.cryptoProvider.verify(
        envelope.signature,
        anchor.publicKeyPem,
        statementBytes
      );
    } catch {
      return false;
    }
  }
}
