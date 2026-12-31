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
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  ComponentLegalPayload,
  computeComponentLegalDigest,
} from "./legal-payload";
import {
  classifyProviderTrustLevel,
  COMPONENT_SIGNATURE_RECORD_FORMAT,
  ComponentSigningService,
  TRUSTED_PRODUCTION_PROVIDER_IDS,
} from "./component-signing";
import { CryptoProvider } from "@/core/security/crypto-provider-contract";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const RELEASE_ID = "cb394a07-4967-4110-ac41-9882fb33af82";
const CERT_ID = "550e8400-e29b-41d4-a716-446655440000";

function makePayload(): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.report-gen",
    },
    releaseIdentity: {
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.report-gen",
      releaseId: RELEASE_ID,
      version: "1.2.0",
    },
    publisherIdentity: {
      organizationId: ORG_ID,
      publisherKey: "zoon.publisher.core",
      displayName: "Zoon Core Publisher",
    },
    manifest: {
      componentType: "Tool",
      displayName: "Report Generator Tool",
      description: "Generates deterministic summary report.",
      spec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    },
    content: {
      template: "Summary report for {period}",
      options: { format: "json", version: 1 },
    },
    capabilityContract: {
      declaredCapabilities: ["reports.generate"],
      requiredCapabilities: [],
      restrictedSystemClaimsForbidden: true,
      ioSchemaDeclared: true,
      declaredDependencyRefs: [],
    },
    dependencyClosure: {
      status: "EMPTY",
      pinnedReferences: [],
    },
    executableMaterial: {
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Declarative report tool definition without compiled executable artifact.",
    },
    rightsScope: {
      visibility: "PLATFORM_INTERNAL",
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

describe("Component Registry v1.2 — P2 Signing & Independent Verification", () => {
  const originalEnv = {
    nodeEnv: process.env.NODE_ENV,
    provider: process.env.ZOON_CRYPTO_PROVIDER,
    zoonEnvironment: process.env.ZOON_ENVIRONMENT,
    passphrase: process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE,
    keyDir: process.env.ZOON_LOCAL_CRYPTO_KEY_DIR,
  };
  let keyDirectory: string;

  beforeAll(async () => {
    keyDirectory = await mkdtemp(join(tmpdir(), "zoon-p2-component-sign-"));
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

  async function setup(anchorStatus: PinnedArtifactTrustAnchor["status"] = "ACTIVE") {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createSigningKey("artifact-signing");
    const anchor: PinnedArtifactTrustAnchor = {
      issuer: "ZOON_CERTIFICATION_AUTHORITY",
      keyRefId: key.keyRefId,
      keyVersion: key.keyVersion,
      algorithm: "ED25519_BASE64",
      purpose: "artifact-signing",
      status: anchorStatus,
      environment: "test",
      publicKeyPem: key.publicKeyPem!,
      publicKeyFingerprint: key.publicKeyFingerprint!,
    };
    const resolver: ArtifactTrustAnchorResolver = {
      resolve: async (keyRefId, keyVersion) =>
        keyRefId === anchor.keyRefId && keyVersion === anchor.keyVersion ? anchor : null,
      assertSigningKeyAuthorized: async () => anchor,
    };
    const certService = new ArtifactCertificationServiceV1(provider, resolver);
    const signingService = new ComponentSigningService(provider, certService);
    return { provider, key, anchor, resolver, certService, signingService };
  }

  it("signs only the canonical digest and verifies independently via ArtifactCertificationServiceV1", async () => {
    const { key, signingService } = await setup();
    const payload = makePayload();
    const expectedDigest = computeComponentLegalDigest(payload).sha256;

    const record = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: key.keyRefId,
    });

    expect(record.format).toBe(COMPONENT_SIGNATURE_RECORD_FORMAT);
    expect(record.legalPayloadDigest).toBe(expectedDigest);
    expect(record.digestAlgorithm).toBe("SHA-256");
    expect(record.signatureAlgorithm).toBe("ED25519_BASE64");
    expect(record.providerId).toBe("local-development");
    expect(record.trustLevel).toBe("NON_PRODUCTION_LOCAL");
    expect(record.authorizationBoundary).toBe(
      "SIGNATURE_DOES_NOT_GRANT_PUBLISHER_AUTHORIZATION"
    );

    const verified = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: record,
    });
    expect(verified).toEqual({
      valid: true,
      trustLevel: "NON_PRODUCTION_LOCAL",
    });

    // Equivalent reordered/NFD payload verifies against the exact same signature
    const equivalentPayload = makePayload();
    equivalentPayload.content = {
      options: { version: 1, format: "json" },
      template: "Summary report for {period}",
    };
    const verifiedEquivalent = await signingService.verifySignatureRecord({
      payload: equivalentPayload,
      signatureRecord: record,
    });
    expect(verifiedEquivalent.valid).toBe(true);
  });

  it("never treats LocalDevelopmentCryptoProvider as production trust", async () => {
    const { key, signingService } = await setup();
    const payload = makePayload();

    await expect(
      signingService.signLegalPayload({
        payload,
        certificationId: CERT_ID,
        keyRefId: key.keyRefId,
        requireProductionTrust: true,
      })
    ).rejects.toThrow("PRODUCTION_TRUST_PROVIDER_REQUIRED");

    const localRecord = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: key.keyRefId,
    });

    const prodCheck = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: localRecord,
      requireProductionTrust: true,
    });
    expect(prodCheck.valid).toBe(false);
    if (!prodCheck.valid) {
      expect(prodCheck.code).toBe("PRODUCTION_TRUST_REQUIRED");
    }

    // Forged trustLevel claiming PRODUCTION_PROVIDER is rejected
    const forgedTier = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: {
        ...localRecord,
        trustLevel: "PRODUCTION_PROVIDER",
      },
    });
    expect(forgedTier.valid).toBe(false);
    if (!forgedTier.valid) {
      expect(forgedTier.code).toBe("PROVIDER_METADATA_MISMATCH");
    }
  });

  it("rejects tampered legal payloads, tampered signatures, identity swaps, and revoked anchors", async () => {
    const { key, provider, signingService } = await setup();
    const payload = makePayload();
    const record = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: key.keyRefId,
    });

    const tamperedPayload = makePayload();
    tamperedPayload.content = { template: "TAMPERED" };
    const digestMismatch = await signingService.verifySignatureRecord({
      payload: tamperedPayload,
      signatureRecord: record,
    });
    expect(digestMismatch.valid).toBe(false);
    if (!digestMismatch.valid) {
      expect(digestMismatch.code).toBe("LEGAL_PAYLOAD_DIGEST_MISMATCH");
    }

    const swappedPublisher = makePayload();
    swappedPublisher.publisherIdentity.publisherKey = "zoon.publisher.attacker";
    const identityMismatch = await signingService.verifySignatureRecord({
      payload: swappedPublisher,
      signatureRecord: record,
    });
    expect(identityMismatch.valid).toBe(false);
    if (!identityMismatch.valid) {
      expect(identityMismatch.code).toBe("IDENTITY_MISMATCH");
    }

    const tamperedSig = {
      ...record,
      certificationEnvelope: {
        ...record.certificationEnvelope,
        signature: {
          ...record.certificationEnvelope.signature,
          signatureBase64: "AAAA" + record.certificationEnvelope.signature.signatureBase64.slice(4),
        },
      },
    };
    const cryptoFail = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: tamperedSig,
    });
    expect(cryptoFail.valid).toBe(false);
    if (!cryptoFail.valid) {
      expect(cryptoFail.code).toBe("CRYPTOGRAPHIC_VERIFICATION_FAILED");
    }

    // Revoked trust anchor fails verification
    const unknownResolver: ArtifactTrustAnchorResolver = {
      resolve: async () => null,
      assertSigningKeyAuthorized: async () => {
        throw new Error("REVOKED");
      },
    };
    const revokedVerifier = new ComponentSigningService(
      provider,
      new ArtifactCertificationServiceV1(provider, unknownResolver)
    );
    const revokedCheck = await revokedVerifier.verifySignatureRecord({
      payload,
      signatureRecord: record,
    });
    expect(revokedCheck.valid).toBe(false);
    if (!revokedCheck.valid) {
      expect(revokedCheck.code).toBe("CRYPTOGRAPHIC_VERIFICATION_FAILED");
    }
  });

  it("enforces strict production allowlist, rejects staging and unapproved production self-claims", async () => {
    expect(TRUSTED_PRODUCTION_PROVIDER_IDS.size).toBe(0);
    expect(classifyProviderTrustLevel("unapproved-kms", "production")).toBe(
      "UNTRUSTED_PROVIDER"
    );
    expect(classifyProviderTrustLevel("zoon-staging-signer", "staging")).toBe(
      "NON_PRODUCTION_STAGING"
    );
    expect(classifyProviderTrustLevel("local-development", "production")).toBe(
      "NON_PRODUCTION_LOCAL"
    );

    const { certService, key } = await setup();
    const payload = makePayload();

    const makeFakeEnvProvider = (
      providerId: string,
      environment: CryptoProvider["environment"]
    ): CryptoProvider => ({
      providerId,
      environment,
      createSigningKey: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
      createEncryptionKey: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
      getKeyDescriptor: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
      sign: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
      verify: async () => true,
      sha256: async () => "0".repeat(64),
      encrypt: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
      decrypt: async () => {
        throw new Error("NOT_IMPLEMENTED");
      },
    });

    const unapprovedProdService = new ComponentSigningService(
      makeFakeEnvProvider("unapproved-custom-signer", "production"),
      certService
    );
    await expect(
      unapprovedProdService.signLegalPayload({
        payload,
        certificationId: CERT_ID,
        keyRefId: key.keyRefId,
        requireProductionTrust: true,
      })
    ).rejects.toThrow("PRODUCTION_TRUST_PROVIDER_REQUIRED");

    const stagingService = new ComponentSigningService(
      makeFakeEnvProvider("zoon-staging-signer", "staging"),
      certService
    );
    await expect(
      stagingService.signLegalPayload({
        payload,
        certificationId: CERT_ID,
        keyRefId: key.keyRefId,
        requireProductionTrust: true,
      })
    ).rejects.toThrow("PRODUCTION_TRUST_PROVIDER_REQUIRED");
  });

  it("rejects providerId, providerEnvironment, or trustLevel tampering and cross-release signature reuse", async () => {
    const { key, signingService } = await setup();
    const payload = makePayload();
    const record = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: key.keyRefId,
    });

    // Tampered providerId
    const badProviderId = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: {
        ...record,
        providerId: "unapproved-custom-signer",
      },
    });
    expect(badProviderId.valid).toBe(false);
    if (!badProviderId.valid) {
      expect(badProviderId.code).toBe("PROVIDER_METADATA_MISMATCH");
    }

    // Tampered providerEnvironment
    const badProviderEnv = await signingService.verifySignatureRecord({
      payload,
      signatureRecord: {
        ...record,
        providerEnvironment: "production",
      },
    });
    expect(badProviderEnv.valid).toBe(false);
    if (!badProviderEnv.valid) {
      expect(badProviderEnv.code).toBe("PROVIDER_METADATA_MISMATCH");
    }

    // Cross-release signature reuse (retargeting both payload and signature metadata while keeping original envelope)
    const otherVersionPayload = makePayload();
    otherVersionPayload.releaseIdentity.version = "2.0.0";
    const reusedForOtherVersion = await signingService.verifySignatureRecord({
      payload: otherVersionPayload,
      signatureRecord: {
        ...record,
        releaseIdentity: { ...otherVersionPayload.releaseIdentity },
        legalPayloadDigest: computeComponentLegalDigest(otherVersionPayload).sha256,
      },
    });
    expect(reusedForOtherVersion.valid).toBe(false);
    if (!reusedForOtherVersion.valid) {
      expect(reusedForOtherVersion.code).toBe("CRYPTOGRAPHIC_VERIFICATION_FAILED");
    }

    // Cross-organization signature reuse
    const otherOrgId = "99999999-9999-4999-8999-999999999999";
    const otherOrgPayload = makePayload();
    otherOrgPayload.componentIdentity.organizationId = otherOrgId;
    otherOrgPayload.releaseIdentity.organizationId = otherOrgId;
    otherOrgPayload.publisherIdentity.organizationId = otherOrgId;
    otherOrgPayload.rightsScope.allowedOrganizationIds = [otherOrgId];
    const reusedForOtherOrg = await signingService.verifySignatureRecord({
      payload: otherOrgPayload,
      signatureRecord: {
        ...record,
        componentIdentity: { ...otherOrgPayload.componentIdentity },
        releaseIdentity: { ...otherOrgPayload.releaseIdentity },
        publisherIdentity: { ...otherOrgPayload.publisherIdentity },
        legalPayloadDigest: computeComponentLegalDigest(otherOrgPayload).sha256,
      },
    });
    expect(reusedForOtherOrg.valid).toBe(false);
    if (!reusedForOtherOrg.valid) {
      expect(reusedForOtherOrg.code).toBe("CRYPTOGRAPHIC_VERIFICATION_FAILED");
    }
  });
});
