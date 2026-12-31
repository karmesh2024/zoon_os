import "server-only";

import {
  ArtifactCertificationEnvelopeV1,
} from "@/core/mother-core/artifact-certification-v1-contract";
import { ArtifactCertificationServiceV1 } from "@/core/mother-core/artifact-certification-v1-service";
import {
  CryptoEnvironment,
  CryptoProvider,
} from "@/core/security/crypto-provider-contract";
import {
  ComponentIdentity,
  ReleaseIdentity,
} from "./component-contracts";
import { DIGEST_ALGORITHM_SHA256 } from "./canonical-json";
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  computeComponentLegalDigest,
  PublisherIdentity,
  validateComponentLegalPayload,
} from "./legal-payload";

/**
 * ZOON — Component Registry v1.2 (P2 Signing & Independent Verification)
 *
 * Reuses the existing server-side trust architecture:
 *   - `CryptoProvider` (provider-neutral, opaque key references)
 *   - `ArtifactCertificationServiceV1` (pinned SPKI trust anchors & self-check)
 *
 * Security invariants:
 * - Signs ONLY the canonical SHA-256 digest of the complete legal payload.
 * - Signature metadata and envelopes live strictly OUTSIDE the legal payload.
 * - Never uses `RealCryptoEngine`.
 * - Explicitly distinguishes `NON_PRODUCTION_LOCAL` (e.g. `local-development`
 *   provider or dev/test environments) from production-tier providers; local
 *   signing is NEVER treated as production trust certification.
 * - A valid cryptographic signature does NOT prove publisher authorization or
 *   publishing entitlement; those remain separate Authorization responsibilities.
 */

export const COMPONENT_SIGNATURE_RECORD_FORMAT =
  "ZOON_COMPONENT_SIGNATURE_RECORD_V1.2" as const;

export const LOCAL_DEVELOPMENT_PROVIDER_ID = "local-development" as const;

/**
 * Explicit allowlist of approved production signing provider IDs.
 * Intentionally empty until a real production KMS/HSM provider is integrated
 * and formally approved. No provider receives PRODUCTION_PROVIDER by default.
 */
export const TRUSTED_PRODUCTION_PROVIDER_IDS: ReadonlySet<string> = new Set<string>();

export type SigningTrustLevel =
  | "NON_PRODUCTION_LOCAL"
  | "NON_PRODUCTION_STAGING"
  | "UNTRUSTED_PROVIDER"
  | "PRODUCTION_PROVIDER";

export interface ComponentSignatureRecord {
  readonly format: typeof COMPONENT_SIGNATURE_RECORD_FORMAT;
  readonly payloadFormat: typeof COMPONENT_LEGAL_PAYLOAD_FORMAT;
  readonly componentIdentity: ComponentIdentity;
  readonly releaseIdentity: ReleaseIdentity;
  readonly publisherIdentity: PublisherIdentity;
  readonly digestAlgorithm: typeof DIGEST_ALGORITHM_SHA256;
  readonly legalPayloadDigest: string;
  readonly signatureAlgorithm: "ED25519_BASE64";
  readonly keyRefId: string;
  readonly keyVersion: number;
  readonly providerId: string;
  readonly providerEnvironment: CryptoEnvironment;
  readonly trustLevel: SigningTrustLevel;
  readonly certificationId: string;
  readonly certificationEnvelope: ArtifactCertificationEnvelopeV1;
  readonly authorizationBoundary: "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION";
}

export interface SignComponentLegalPayloadInput {
  readonly payload: unknown;
  readonly certificationId: string;
  readonly keyRefId: string;
  readonly requireProductionTrust?: boolean;
}

export type VerifyComponentSignatureFailureCode =
  | "INVALID_SIGNATURE_RECORD"
  | "INVALID_LEGAL_PAYLOAD"
  | "LEGAL_PAYLOAD_DIGEST_MISMATCH"
  | "IDENTITY_MISMATCH"
  | "PRODUCTION_TRUST_REQUIRED"
  | "PROVIDER_METADATA_MISMATCH"
  | "CRYPTOGRAPHIC_VERIFICATION_FAILED";

export type VerifyComponentSignatureResult =
  | { readonly valid: true; readonly trustLevel: SigningTrustLevel }
  | {
      readonly valid: false;
      readonly code: VerifyComponentSignatureFailureCode;
      readonly reason: string;
    };

function deriveArtifactUrn(identity: ComponentIdentity): string {
  return `urn:zoon:component:${identity.organizationId}:${identity.componentType}:${identity.componentKey}`;
}

export function classifyProviderTrustLevel(
  providerId: string,
  environment: CryptoEnvironment
): SigningTrustLevel {
  if (
    providerId === LOCAL_DEVELOPMENT_PROVIDER_ID ||
    environment === "development" ||
    environment === "test"
  ) {
    return "NON_PRODUCTION_LOCAL";
  }
  if (environment === "staging") {
    return "NON_PRODUCTION_STAGING";
  }
  if (
    environment === "production" &&
    TRUSTED_PRODUCTION_PROVIDER_IDS.has(providerId)
  ) {
    return "PRODUCTION_PROVIDER";
  }
  return "UNTRUSTED_PROVIDER";
}

function identitiesEqual(a: ComponentIdentity, b: ComponentIdentity): boolean {
  return (
    a.organizationId === b.organizationId &&
    a.componentType === b.componentType &&
    a.componentKey === b.componentKey
  );
}

function releaseIdentitiesEqual(a: ReleaseIdentity, b: ReleaseIdentity): boolean {
  return (
    identitiesEqual(a, b) &&
    a.version === b.version &&
    (a.releaseId ?? null) === (b.releaseId ?? null)
  );
}

function publisherIdentitiesEqual(
  a: PublisherIdentity,
  b: PublisherIdentity
): boolean {
  return (
    a.organizationId === b.organizationId &&
    a.publisherKey === b.publisherKey &&
    (a.displayName ?? null) === (b.displayName ?? null)
  );
}

export class ComponentSigningService {
  constructor(
    private readonly cryptoProvider: CryptoProvider,
    private readonly certificationService: ArtifactCertificationServiceV1
  ) {}

  /**
   * Computes the canonical SHA-256 digest of the complete legal payload and
   * signs ONLY that digest via `ArtifactCertificationServiceV1`.
   */
  public async signLegalPayload(
    input: SignComponentLegalPayloadInput
  ): Promise<ComponentSignatureRecord> {
    const validated = validateComponentLegalPayload(input.payload);
    if (!validated.ok) {
      throw new Error(
        `LEGAL_PAYLOAD_INVALID: ${validated.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`
      );
    }

    if (
      typeof input.certificationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.certificationId
      )
    ) {
      throw new Error("COMPONENT_SIGNING_CERTIFICATION_ID_INVALID");
    }

    const trustLevel = classifyProviderTrustLevel(
      this.cryptoProvider.providerId,
      this.cryptoProvider.environment
    );
    if (input.requireProductionTrust && trustLevel !== "PRODUCTION_PROVIDER") {
      throw new Error(
        `PRODUCTION_TRUST_PROVIDER_REQUIRED: provider '${this.cryptoProvider.providerId}' in environment '${this.cryptoProvider.environment}' is classified as ${trustLevel}`
      );
    }

    const payload = validated.data;
    const digestResult = computeComponentLegalDigest(payload);
    const artifactId = deriveArtifactUrn(payload.componentIdentity);

    const envelope = await this.certificationService.certify({
      manifestVersion: COMPONENT_LEGAL_PAYLOAD_FORMAT,
      artifactId,
      artifactVersion: payload.releaseIdentity.version,
      contentSha256: digestResult.sha256,
      certificationId: input.certificationId,
      keyRefId: input.keyRefId,
    });

    return Object.freeze({
      format: COMPONENT_SIGNATURE_RECORD_FORMAT,
      payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
      componentIdentity: Object.freeze({ ...payload.componentIdentity }),
      releaseIdentity: Object.freeze({ ...payload.releaseIdentity }),
      publisherIdentity: Object.freeze({ ...payload.publisherIdentity }),
      digestAlgorithm: DIGEST_ALGORITHM_SHA256,
      legalPayloadDigest: digestResult.sha256,
      signatureAlgorithm: envelope.signature.algorithm,
      keyRefId: envelope.statement.keyRefId,
      keyVersion: envelope.statement.keyVersion,
      providerId: this.cryptoProvider.providerId,
      providerEnvironment: this.cryptoProvider.environment,
      trustLevel,
      certificationId: input.certificationId,
      certificationEnvelope: envelope,
      authorizationBoundary: "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION",
    });
  }

  /**
   * Independently verifies a ComponentSignatureRecord against the full legal
   * payload, provider trust tier, and pinned trust anchor.
   */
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
      rec.authorizationBoundary !== "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION" ||
      !rec.certificationEnvelope ||
      !/^[a-f0-9]{64}$/.test(rec.legalPayloadDigest)
    ) {
      return {
        valid: false,
        code: "INVALID_SIGNATURE_RECORD",
        reason: "Signature record format or required metadata is invalid",
      };
    }

    if (
      rec.providerId !== this.cryptoProvider.providerId ||
      rec.providerEnvironment !== this.cryptoProvider.environment
    ) {
      return {
        valid: false,
        code: "PROVIDER_METADATA_MISMATCH",
        reason:
          "Signature record providerId or providerEnvironment does not match the active verifying provider",
      };
    }

    const derivedTrustLevel = classifyProviderTrustLevel(
      rec.providerId,
      rec.providerEnvironment
    );
    const activeTrustLevel = classifyProviderTrustLevel(
      this.cryptoProvider.providerId,
      this.cryptoProvider.environment
    );
    if (rec.trustLevel !== derivedTrustLevel) {
      return {
        valid: false,
        code: "PROVIDER_METADATA_MISMATCH",
        reason: "Signature record trustLevel does not match providerId and providerEnvironment",
      };
    }

    if (
      input.requireProductionTrust &&
      (derivedTrustLevel !== "PRODUCTION_PROVIDER" ||
        activeTrustLevel !== "PRODUCTION_PROVIDER")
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
      !identitiesEqual(payload.componentIdentity, rec.componentIdentity) ||
      !releaseIdentitiesEqual(payload.releaseIdentity, rec.releaseIdentity) ||
      !publisherIdentitiesEqual(payload.publisherIdentity, rec.publisherIdentity)
    ) {
      return {
        valid: false,
        code: "IDENTITY_MISMATCH",
        reason: "Payload component, release, or publisher identity does not match signature record",
      };
    }

    const recomputedDigest = computeComponentLegalDigest(payload).sha256;
    if (recomputedDigest !== rec.legalPayloadDigest) {
      return {
        valid: false,
        code: "LEGAL_PAYLOAD_DIGEST_MISMATCH",
        reason: "Recomputed canonical SHA-256 digest does not match signature record digest",
      };
    }

    const env = rec.certificationEnvelope;
    if (
      env.statement.keyRefId !== rec.keyRefId ||
      env.statement.keyVersion !== rec.keyVersion ||
      env.statement.certificationId !== rec.certificationId
    ) {
      return {
        valid: false,
        code: "INVALID_SIGNATURE_RECORD",
        reason: "Signature record metadata does not match certification envelope statement",
      };
    }

    const cryptoValid = await this.certificationService.verify({
      envelope: env,
      expectedManifestVersion: COMPONENT_LEGAL_PAYLOAD_FORMAT,
      expectedArtifactId: deriveArtifactUrn(payload.componentIdentity),
      expectedArtifactVersion: payload.releaseIdentity.version,
      expectedContentSha256: recomputedDigest,
      expectedCertificationId: rec.certificationId,
    });

    if (!cryptoValid) {
      return {
        valid: false,
        code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
        reason: "ArtifactCertificationServiceV1 rejected signature or pinned trust anchor",
      };
    }

    return {
      valid: true,
      trustLevel: derivedTrustLevel,
    };
  }
}
