import "server-only";

import { createHash, createPublicKey, verify } from "node:crypto";
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  COMPONENT_SIGNATURE_RECORD_FORMAT,
  classifyProviderTrustLevel,
  computeComponentLegalDigest,
  DIGEST_ALGORITHM_SHA256,
  validateComponentLegalPayload,
  type ComponentSignatureRecord,
  type VerifyComponentSignatureResult,
} from "@/core/component-registry/p2-index";
import type { ComponentSignatureVerifier } from "@/core/component-registry/p3-index";
import { serializeArtifactCertificationStatementV1 } from "@/core/mother-core/artifact-certification-v1-contract";
import type { PgTrustAnchorResolver } from "@/lib/platform/pg-trust-anchor-resolver";

/**
 * Public-key-only Ed25519 signature verifier for Component Registry records.
 *
 * Security invariants:
 * - Reads ONLY public trust anchor metadata via `PgTrustAnchorResolver`.
 * - Requires ZERO private keys and ZERO mocked crypto providers.
 * - Fails closed on missing/revoked anchors, provider mismatch, identity mismatch,
 *   digest mismatch, fingerprint mismatch, or invalid Ed25519 signature.
 * - Never grants `PRODUCTION_PROVIDER` outside the explicit allowlist in P2.
 */

function deriveArtifactUrn(identity: {
  readonly organizationId: string;
  readonly componentType: string;
  readonly componentKey: string;
}): string {
  return `urn:zoon:component:${identity.organizationId}:${identity.componentType}:${identity.componentKey}`;
}

function fingerprintPublicKeySpkiDer(publicKeyPem: string): string | null {
  try {
    const der = createPublicKey(publicKeyPem).export({
      type: "spki",
      format: "der",
    });
    return createHash("sha256").update(der).digest("hex");
  } catch {
    return null;
  }
}

export class PublicKeyTrustAnchorSignatureVerifier
  implements ComponentSignatureVerifier
{
  constructor(private readonly trustAnchorResolver: PgTrustAnchorResolver) {}

  public async verifySignatureRecord(input: {
    readonly payload: unknown;
    readonly signatureRecord: ComponentSignatureRecord;
    readonly requireProductionTrust?: boolean;
  }): Promise<VerifyComponentSignatureResult> {
    const rec = input.signatureRecord;
    if (
      !rec ||
      rec.format !== COMPONENT_SIGNATURE_RECORD_FORMAT ||
      rec.payloadFormat !== COMPONENT_LEGAL_PAYLOAD_FORMAT ||
      rec.digestAlgorithm !== DIGEST_ALGORITHM_SHA256 ||
      rec.signatureAlgorithm !== "ED25519_BASE64" ||
      rec.authorizationBoundary !==
        "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION" ||
      !rec.certificationEnvelope ||
      !/^[a-f0-9]{64}$/.test(rec.legalPayloadDigest)
    ) {
      return {
        valid: false,
        code: "INVALID_SIGNATURE_RECORD",
        reason: "Signature record format or required metadata is invalid",
      };
    }

    const derivedTrustLevel = classifyProviderTrustLevel(
      rec.providerId,
      rec.providerEnvironment
    );
    if (rec.trustLevel !== derivedTrustLevel) {
      return {
        valid: false,
        code: "PROVIDER_METADATA_MISMATCH",
        reason:
          "Signature record trustLevel does not match providerId and providerEnvironment",
      };
    }

    if (
      input.requireProductionTrust &&
      derivedTrustLevel !== "PRODUCTION_PROVIDER"
    ) {
      return {
        valid: false,
        code: "PRODUCTION_TRUST_REQUIRED",
        reason:
          "Production trust verification rejects unapproved providers and non-production environments",
      };
    }

    const validated = validateComponentLegalPayload(input.payload);
    if (!validated.ok) {
      return {
        valid: false,
        code: "INVALID_LEGAL_PAYLOAD",
        reason: validated.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
      };
    }

    const payload = validated.data;
    if (
      payload.componentIdentity.organizationId !==
        rec.componentIdentity.organizationId ||
      payload.componentIdentity.componentType !==
        rec.componentIdentity.componentType ||
      payload.componentIdentity.componentKey !==
        rec.componentIdentity.componentKey ||
      payload.releaseIdentity.version !== rec.releaseIdentity.version ||
      (payload.releaseIdentity.releaseId ?? null) !==
        (rec.releaseIdentity.releaseId ?? null) ||
      payload.publisherIdentity.organizationId !==
        rec.publisherIdentity.organizationId ||
      payload.publisherIdentity.publisherKey !==
        rec.publisherIdentity.publisherKey ||
      (payload.publisherIdentity.displayName ?? null) !==
        (rec.publisherIdentity.displayName ?? null)
    ) {
      return {
        valid: false,
        code: "IDENTITY_MISMATCH",
        reason:
          "Payload component, release, or publisher identity does not match signature record",
      };
    }

    const recomputedDigest = computeComponentLegalDigest(payload).sha256;
    if (recomputedDigest !== rec.legalPayloadDigest) {
      return {
        valid: false,
        code: "LEGAL_PAYLOAD_DIGEST_MISMATCH",
        reason:
          "Recomputed canonical SHA-256 digest does not match signature record digest",
      };
    }

    const env = rec.certificationEnvelope;
    if (
      env.format !== "ZOON_ARTIFACT_CERTIFICATION_V1" ||
      !env.statement ||
      !env.signature ||
      env.signature.algorithm !== "ED25519_BASE64" ||
      !Number.isFinite(Date.parse(env.signature.signedAt)) ||
      env.statement.keyRefId !== rec.keyRefId ||
      env.statement.keyVersion !== rec.keyVersion ||
      env.statement.certificationId !== rec.certificationId ||
      env.statement.manifestVersion !== COMPONENT_LEGAL_PAYLOAD_FORMAT ||
      env.statement.artifactId !== deriveArtifactUrn(payload.componentIdentity) ||
      env.statement.artifactVersion !== payload.releaseIdentity.version ||
      env.statement.contentSha256 !== recomputedDigest ||
      env.statement.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
      env.statement.purpose !== "artifact-signing" ||
      env.signature.keyRefId !== env.statement.keyRefId
    ) {
      return {
        valid: false,
        code: "INVALID_SIGNATURE_RECORD",
        reason:
          "Certification envelope statement or metadata does not match signature record",
      };
    }

    let statementBytes: Uint8Array;
    try {
      statementBytes = serializeArtifactCertificationStatementV1(env.statement);
    } catch {
      return {
        valid: false,
        code: "INVALID_SIGNATURE_RECORD",
        reason: "Certification statement failed canonical serialization",
      };
    }

    let resolvedAnchor: Awaited<
      ReturnType<PgTrustAnchorResolver["resolveWithId"]>
    >;
    try {
      resolvedAnchor = await this.trustAnchorResolver.resolveWithId(
        env.statement.keyRefId,
        env.statement.keyVersion,
        rec.providerEnvironment
      );
    } catch {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "Failed to resolve pinned signing trust anchor",
      };
    }

    if (!resolvedAnchor) {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "Signing trust anchor not found",
      };
    }

    const { anchor, allowedProviderId } = resolvedAnchor;
    if (allowedProviderId !== rec.providerId) {
      return {
        valid: false,
        code: "PROVIDER_METADATA_MISMATCH",
        reason: "Signing provider is not authorized by pinned trust anchor",
      };
    }

    if (
      anchor.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
      anchor.keyRefId !== env.statement.keyRefId ||
      anchor.keyVersion !== env.statement.keyVersion ||
      anchor.algorithm !== "ED25519_BASE64" ||
      anchor.purpose !== "artifact-signing" ||
      anchor.status !== "ACTIVE" ||
      anchor.environment !== rec.providerEnvironment ||
      !anchor.publicKeyPem ||
      !/^[a-f0-9]{64}$/.test(anchor.publicKeyFingerprint)
    ) {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "Pinned signing trust anchor is inactive or mismatched",
      };
    }

    const actualFingerprint = fingerprintPublicKeySpkiDer(anchor.publicKeyPem);
    if (
      !actualFingerprint ||
      actualFingerprint !== anchor.publicKeyFingerprint
    ) {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "Pinned trust anchor public key fingerprint mismatch",
      };
    }

    let sigBytes: Buffer;
    try {
      sigBytes = Buffer.from(env.signature.signatureBase64, "base64");
      if (sigBytes.length !== 64) {
        return {
          valid: false,
          code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
          reason: "Invalid Ed25519 signature byte length",
        };
      }
      const ok = verify(
        null,
        statementBytes,
        createPublicKey(anchor.publicKeyPem),
        sigBytes
      );
      if (!ok) {
        return {
          valid: false,
          code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
          reason: "Ed25519 signature verification failed",
        };
      }
    } catch {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "Ed25519 signature verification threw an error",
      };
    }

    return {
      valid: true,
      trustLevel: derivedTrustLevel,
    };
  }
}
