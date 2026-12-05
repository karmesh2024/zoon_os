import "server-only";

import {
  CryptoKeyDescriptor,
  CryptoSignatureEnvelope,
} from "@/core/security/crypto-provider-contract";

export const ARTIFACT_CERTIFICATION_STATEMENT_TYPE =
  "ZOON_ARTIFACT_CERTIFICATION" as const;
export const ARTIFACT_CERTIFICATION_STATEMENT_VERSION = 1 as const;

export interface ArtifactCertificationStatementV1 {
  statementType: typeof ARTIFACT_CERTIFICATION_STATEMENT_TYPE;
  statementVersion: typeof ARTIFACT_CERTIFICATION_STATEMENT_VERSION;
  manifestVersion: string;
  artifactId: string;
  artifactVersion: string;
  contentSha256: string;
  certificationId: string;
  issuer: "ZOON_CERTIFICATION_AUTHORITY";
  keyRefId: string;
  keyVersion: number;
  purpose: "artifact-signing";
}

export interface ArtifactCertificationEnvelopeV1 {
  format: "ZOON_ARTIFACT_CERTIFICATION_V1";
  statement: ArtifactCertificationStatementV1;
  signature: CryptoSignatureEnvelope;
}

export interface PinnedArtifactTrustAnchor {
  issuer: "ZOON_CERTIFICATION_AUTHORITY";
  keyRefId: string;
  keyVersion: number;
  algorithm: "ED25519_BASE64";
  purpose: "artifact-signing";
  status: "ACTIVE" | "DEPRECATED" | "REVOKED";
  environment: "development" | "test" | "staging" | "production";
  publicKeyPem: string;
  publicKeyFingerprint: string;
}

export interface ArtifactTrustAnchorResolver {
  resolve(
    keyRefId: string,
    keyVersion: number
  ): Promise<PinnedArtifactTrustAnchor | null>;
  assertSigningKeyAuthorized(
    descriptor: CryptoKeyDescriptor
  ): Promise<PinnedArtifactTrustAnchor>;
}

export function createArtifactCertificationStatementV1(input: {
  manifestVersion: string;
  artifactId: string;
  artifactVersion: string;
  contentSha256: string;
  certificationId: string;
  keyRefId: string;
  keyVersion: number;
}): ArtifactCertificationStatementV1 {
  const requiredStrings = [
    input.manifestVersion,
    input.artifactId,
    input.artifactVersion,
    input.certificationId,
    input.keyRefId,
  ];
  if (requiredStrings.some((value) => typeof value !== "string" || value.trim().length === 0)) {
    throw new Error("ARTIFACT_CERTIFICATION_STATEMENT_INVALID_FIELD");
  }
  if (!/^[a-f0-9]{64}$/.test(input.contentSha256)) {
    throw new Error("ARTIFACT_CERTIFICATION_DIGEST_INVALID");
  }
  if (!Number.isSafeInteger(input.keyVersion) || input.keyVersion < 1) {
    throw new Error("ARTIFACT_CERTIFICATION_KEY_VERSION_INVALID");
  }

  // Property order is fixed by this versioned contract. Do not sort or omit fields.
  return {
    statementType: ARTIFACT_CERTIFICATION_STATEMENT_TYPE,
    statementVersion: ARTIFACT_CERTIFICATION_STATEMENT_VERSION,
    manifestVersion: input.manifestVersion,
    artifactId: input.artifactId,
    artifactVersion: input.artifactVersion,
    contentSha256: input.contentSha256,
    certificationId: input.certificationId,
    issuer: "ZOON_CERTIFICATION_AUTHORITY",
    keyRefId: input.keyRefId,
    keyVersion: input.keyVersion,
    purpose: "artifact-signing",
  };
}

export function serializeArtifactCertificationStatementV1(
  statement: ArtifactCertificationStatementV1
): Uint8Array {
  // Reconstruct via the validator to prevent callers from signing extra or missing fields.
  const canonical = createArtifactCertificationStatementV1({
    manifestVersion: statement.manifestVersion,
    artifactId: statement.artifactId,
    artifactVersion: statement.artifactVersion,
    contentSha256: statement.contentSha256,
    certificationId: statement.certificationId,
    keyRefId: statement.keyRefId,
    keyVersion: statement.keyVersion,
  });
  const canonicalKeys = Object.keys(canonical);
  const suppliedKeys = Object.keys(statement);
  if (
    statement.statementType !== canonical.statementType ||
    statement.statementVersion !== canonical.statementVersion ||
    statement.issuer !== canonical.issuer ||
    statement.purpose !== canonical.purpose ||
    suppliedKeys.length !== canonicalKeys.length ||
    suppliedKeys.some((key) => !canonicalKeys.includes(key))
  ) {
    throw new Error("ARTIFACT_CERTIFICATION_STATEMENT_VERSION_OR_AUTHORITY_INVALID");
  }
  return new TextEncoder().encode(JSON.stringify(canonical));
}
