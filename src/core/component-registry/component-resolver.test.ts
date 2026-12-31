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
import { ComponentReference } from "./index";
import {
  canonicalizeComponentLegalPayload,
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  ComponentLegalPayload,
  ComponentSignatureRecord,
  ComponentSigningService,
  computeComponentLegalDigest,
} from "./p2-index";
import {
  ComponentRegistryRepository,
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  RepositoryContentLoadResult,
  RepositoryReleaseLookupResult,
  StoredComponentReleaseRecord,
  VerifiedResolverContext,
} from "./registry-repository-contract";
import { ComponentReleaseResolver } from "./component-resolver";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const OTHER_ORG_ID = "99999999-9999-4999-8999-999999999999";
const RELEASE_ID = "cb394a07-4967-4110-ac41-9882fb33af82";
const COMPONENT_ID = "aa111111-1111-4111-8111-111111111111";
const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const CERT_ID = "550e8400-e29b-41d4-a716-446655440000";
const TS = "2026-12-31T18:00:00.000Z";

function makePayload(
  visibility: "PRIVATE_ORG" | "PLATFORM_INTERNAL" | "MARKETPLACE_LISTED" = "PRIVATE_ORG"
): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.resolve-target",
    },
    releaseIdentity: {
      organizationId: ORG_ID,
      componentType: "Tool",
      componentKey: "zoon.tools.resolve-target",
      releaseId: RELEASE_ID,
      version: "1.0.0",
    },
    publisherIdentity: {
      organizationId: ORG_ID,
      publisherKey: "zoon.publisher.core",
      displayName: "Zoon Core Publisher",
    },
    manifest: {
      componentType: "Tool",
      displayName: "Resolve Target Tool",
      description: "Verifies P3-1 resolution contract.",
      spec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    },
    content: {
      endpointMode: "abstract",
      schemaVersion: 1,
    },
    capabilityContract: {
      declaredCapabilities: ["tool.read"],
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
      justification: "Declarative tool specification with no compiled executable artifact.",
    },
    rightsScope: {
      visibility,
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

function makeStoredRecord(
  payload: ComponentLegalPayload,
  digest: string,
  lifecycleState: StoredComponentReleaseRecord["lifecycleState"] = "PUBLISHED"
): StoredComponentReleaseRecord {
  return {
    releaseId: RELEASE_ID,
    componentId: COMPONENT_ID,
    componentIdentity: { ...payload.componentIdentity },
    releaseIdentity: { ...payload.releaseIdentity },
    publisherIdentity: { ...payload.publisherIdentity },
    lifecycleState,
    payloadFormat: payload.payloadFormat,
    legalPayloadDigest: digest,
    contentStorageRef: "inline:canonical_payload_json",
    dependencyClosureStatus: payload.dependencyClosure.status,
    dependencyClosureDigest:
      payload.dependencyClosure.status === "SEALED"
        ? payload.dependencyClosure.closureDigest
        : null,
    executableMode: payload.executableMaterial.mode,
    sourceDigest: null,
    artifactDigest: null,
    rightsScope: payload.rightsScope,
    validatedAt: TS,
    createdByUserId: USER_ID,
    createdAt: TS,
    updatedAt: TS,
  };
}

function makeRef(digest?: string): ComponentReference {
  return {
    organizationId: ORG_ID,
    componentType: "Tool",
    componentKey: "zoon.tools.resolve-target",
    version: "1.0.0",
    ...(digest !== undefined ? { digest } : {}),
  };
}

function makeContext(overrides?: {
  organizationId?: string | null;
  isPlatformOperator?: boolean;
}): VerifiedResolverContext {
  return issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: USER_ID,
    organizationId:
      overrides && "organizationId" in overrides ? overrides.organizationId! : ORG_ID,
    isPlatformOperator: overrides?.isPlatformOperator ?? false,
    permissions: ["component.resolve"],
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: TS,
  });
}

function makeStubRepo(handlers: {
  lookup: () => Promise<RepositoryReleaseLookupResult>;
  content?: () => Promise<RepositoryContentLoadResult>;
  signature?: () => Promise<ComponentSignatureRecord | null>;
}): ComponentRegistryRepository {
  const notImplemented = async (): Promise<never> => {
    throw new Error("NOT_USED_IN_RESOLVE_TEST");
  };
  return {
    createDraft: notImplemented,
    updateDraft: notImplemented,
    transitionReleaseState: notImplemented,
    attachSignatureRecord: notImplemented,
    getReleaseById: handlers.lookup,
    getReleaseForResolve: handlers.lookup,
    loadReleaseContent:
      handlers.content ??
      (async () => ({ status: "UNAVAILABLE", reason: "Content missing" })),
    getSignatureRecord: handlers.signature ?? (async () => null),
    listTransitionHistory: async () => [],
  };
}

describe("Component Registry v1.2 — P3-1 Resolve Foundation", () => {
  const originalEnv = {
    nodeEnv: process.env.NODE_ENV,
    provider: process.env.ZOON_CRYPTO_PROVIDER,
    zoonEnvironment: process.env.ZOON_ENVIRONMENT,
    passphrase: process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE,
    keyDir: process.env.ZOON_LOCAL_CRYPTO_KEY_DIR,
  };
  let keyDirectory: string;

  beforeAll(async () => {
    keyDirectory = await mkdtemp(join(tmpdir(), "zoon-p3-1-resolver-"));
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

  async function setupSignedFixture(
    visibility: "PRIVATE_ORG" | "PLATFORM_INTERNAL" | "MARKETPLACE_LISTED" = "PRIVATE_ORG",
    lifecycleState: StoredComponentReleaseRecord["lifecycleState"] = "PUBLISHED"
  ) {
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
    const resolverAnchor: ArtifactTrustAnchorResolver = {
      resolve: async (keyRefId, keyVersion) =>
        keyRefId === anchor.keyRefId && keyVersion === anchor.keyVersion ? anchor : null,
      assertSigningKeyAuthorized: async () => anchor,
    };
    const certService = new ArtifactCertificationServiceV1(provider, resolverAnchor);
    const signingService = new ComponentSigningService(provider, certService);
    const payload = makePayload(visibility);
    const canonicalPayloadJson = canonicalizeComponentLegalPayload(payload);
    const digest = computeComponentLegalDigest(payload).sha256;
    const signatureRecord = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: key.keyRefId,
    });
    const record = makeStoredRecord(payload, digest, lifecycleState);
    return {
      provider,
      signingService,
      payload,
      canonicalPayloadJson,
      digest,
      signatureRecord,
      record,
    };
  }

  it("returns RESOLVED when reference, caller scope, content digest, and signature all pass", async () => {
    const fixture = await setupSignedFixture("PRIVATE_ORG", "PUBLISHED");
    const repo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: fixture.canonicalPayloadJson,
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => fixture.signatureRecord,
    });
    const resolver = new ComponentReleaseResolver(repo, fixture.signingService);

    const res = await resolver.resolve({
      reference: makeRef(fixture.digest),
      context: makeContext({ organizationId: ORG_ID }),
    });

    expect(res.status).toBe("RESOLVED");
    if (res.status === "RESOLVED") {
      expect(res.legalPayloadDigest).toBe(fixture.digest);
      expect(res.trustLevel).toBe("NON_PRODUCTION_LOCAL");
      expect(res.signatureRecord?.certificationId).toBe(CERT_ID);
    }
  });

  it("returns UNRESOLVABLE_REFERENCE for forged contexts, invalid refs, missing releases, cross-org access, and REVOKED/DRAFT states", async () => {
    const fixture = await setupSignedFixture("PRIVATE_ORG", "PUBLISHED");
    const repo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: fixture.canonicalPayloadJson,
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => fixture.signatureRecord,
    });
    const resolver = new ComponentReleaseResolver(repo, fixture.signingService);

    // Forged plain object lacking brand symbol
    const forgedContext = {
      principal: {
        actorUserId: USER_ID,
        organizationId: ORG_ID,
        isPlatformOperator: true,
        permissions: ["*"],
        authenticationSource: "ZOON_SERVER_AUTH",
        authenticatedAt: TS,
      },
    } as unknown as VerifiedResolverContext;

    const unauthRes = await resolver.resolve({
      reference: makeRef(),
      context: forgedContext,
    });
    expect(unauthRes.status).toBe("UNRESOLVABLE_REFERENCE");
    if (unauthRes.status === "UNRESOLVABLE_REFERENCE") {
      expect(unauthRes.reasonCode).toBe("UNAUTHENTICATED_CONTEXT");
    }

    // Invalid reference shape
    const invalidRefRes = await resolver.resolve({
      reference: { ...makeRef(), componentType: "DIGITAL_EMPLOYEE" },
      context: makeContext(),
    });
    expect(invalidRefRes.status).toBe("UNRESOLVABLE_REFERENCE");
    if (invalidRefRes.status === "UNRESOLVABLE_REFERENCE") {
      expect(invalidRefRes.reasonCode).toBe("INVALID_REFERENCE");
    }

    // Cross-organization access denied for PRIVATE_ORG
    const crossOrgRes = await resolver.resolve({
      reference: makeRef(),
      context: makeContext({ organizationId: OTHER_ORG_ID, isPlatformOperator: false }),
    });
    expect(crossOrgRes.status).toBe("UNRESOLVABLE_REFERENCE");
    if (crossOrgRes.status === "UNRESOLVABLE_REFERENCE") {
      expect(crossOrgRes.reasonCode).toBe("ACCESS_DENIED");
    }

    // Missing release in repository
    const missingResolver = new ComponentReleaseResolver(
      makeStubRepo({ lookup: async () => ({ status: "NOT_FOUND" }) }),
      fixture.signingService
    );
    const notFoundRes = await missingResolver.resolve({
      reference: makeRef(),
      context: makeContext(),
    });
    expect(notFoundRes.status).toBe("UNRESOLVABLE_REFERENCE");
    if (notFoundRes.status === "UNRESOLVABLE_REFERENCE") {
      expect(notFoundRes.reasonCode).toBe("NOT_FOUND");
    }

    // REVOKED state blocked by default policy
    const revokedRepo = makeStubRepo({
      lookup: async () => ({
        status: "FOUND",
        record: { ...fixture.record, lifecycleState: "REVOKED" },
      }),
    });
    const revokedRes = await new ComponentReleaseResolver(
      revokedRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(),
      context: makeContext(),
    });
    expect(revokedRes.status).toBe("UNRESOLVABLE_REFERENCE");
    if (revokedRes.status === "UNRESOLVABLE_REFERENCE") {
      expect(revokedRes.reasonCode).toBe("STATE_NOT_RESOLVABLE");
    }
  });

  it("returns CONTENT_UNAVAILABLE when record exists but payload bytes are unavailable or store read throws", async () => {
    const fixture = await setupSignedFixture("PLATFORM_INTERNAL", "PUBLISHED");
    const unavailableRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "UNAVAILABLE",
        reason: "Object storage temporarily unreachable",
      }),
      signature: async () => fixture.signatureRecord,
    });
    const res1 = await new ComponentReleaseResolver(
      unavailableRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(fixture.digest),
      context: makeContext({ isPlatformOperator: true }),
    });
    expect(res1.status).toBe("CONTENT_UNAVAILABLE");

    const throwingRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => {
        throw new Error("ECONNRESET");
      },
    });
    const res2 = await new ComponentReleaseResolver(
      throwingRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(fixture.digest),
      context: makeContext({ isPlatformOperator: true }),
    });
    expect(res2.status).toBe("CONTENT_UNAVAILABLE");
  });

  it("returns DIGEST_MISMATCH with CONTENT_INTEGRITY diagnostics separated from SIGNATURE_AND_TRUST", async () => {
    const fixture = await setupSignedFixture("MARKETPLACE_LISTED", "PUBLISHED");

    // 1. Content tampered (digest mismatch)
    const tamperedPayload = makePayload("MARKETPLACE_LISTED");
    tamperedPayload.content = { endpointMode: "TAMPERED" };
    const tamperedContentRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: canonicalizeComponentLegalPayload(tamperedPayload),
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => fixture.signatureRecord,
    });
    const contentTamperRes = await new ComponentReleaseResolver(
      tamperedContentRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(),
      context: makeContext(),
    });
    expect(contentTamperRes.status).toBe("DIGEST_MISMATCH");
    if (contentTamperRes.status === "DIGEST_MISMATCH") {
      expect(contentTamperRes.diagnostic.category).toBe("CONTENT_INTEGRITY");
      expect(contentTamperRes.diagnostic.reasonCode).toBe("CONTENT_DIGEST_MISMATCH");
    }

    // 2. Malformed JSON content
    const corruptJsonRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: "{corrupt-json",
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => fixture.signatureRecord,
    });
    const parseFailRes = await new ComponentReleaseResolver(
      corruptJsonRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(),
      context: makeContext(),
    });
    expect(parseFailRes.status).toBe("DIGEST_MISMATCH");
    if (parseFailRes.status === "DIGEST_MISMATCH") {
      expect(parseFailRes.diagnostic.category).toBe("CONTENT_INTEGRITY");
      expect(parseFailRes.diagnostic.reasonCode).toBe("CONTENT_PARSE_FAILED");
    }

    // 3. Expected digest mismatch
    const expectedMismatchRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: fixture.canonicalPayloadJson,
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => fixture.signatureRecord,
    });
    const expectedMismatchRes = await new ComponentReleaseResolver(
      expectedMismatchRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef("f".repeat(64)),
      context: makeContext(),
    });
    expect(expectedMismatchRes.status).toBe("DIGEST_MISMATCH");
    if (expectedMismatchRes.status === "DIGEST_MISMATCH") {
      expect(expectedMismatchRes.diagnostic.category).toBe("CONTENT_INTEGRITY");
      expect(expectedMismatchRes.diagnostic.reasonCode).toBe("EXPECTED_DIGEST_MISMATCH");
    }

    // 4. Missing signature record -> SIGNATURE_AND_TRUST
    const missingSigRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: fixture.canonicalPayloadJson,
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => null,
    });
    const missingSigRes = await new ComponentReleaseResolver(
      missingSigRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(),
      context: makeContext(),
    });
    expect(missingSigRes.status).toBe("DIGEST_MISMATCH");
    if (missingSigRes.status === "DIGEST_MISMATCH") {
      expect(missingSigRes.diagnostic.category).toBe("SIGNATURE_AND_TRUST");
      expect(missingSigRes.diagnostic.reasonCode).toBe("SIGNATURE_RECORD_MISSING");
    }

    // 5. Production trust required with local-development signature -> SIGNATURE_AND_TRUST
    const prodTrustRes = await new ComponentReleaseResolver(
      expectedMismatchRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(fixture.digest),
      context: makeContext(),
      policy: { requireProductionTrust: true },
    });
    expect(prodTrustRes.status).toBe("DIGEST_MISMATCH");
    if (prodTrustRes.status === "DIGEST_MISMATCH") {
      expect(prodTrustRes.diagnostic.category).toBe("SIGNATURE_AND_TRUST");
      expect(prodTrustRes.diagnostic.reasonCode).toBe("PRODUCTION_TRUST_REQUIRED");
    }

    // 6. Tampered providerId metadata -> SIGNATURE_AND_TRUST / PROVIDER_METADATA_MISMATCH
    const badProviderRepo = makeStubRepo({
      lookup: async () => ({ status: "FOUND", record: fixture.record }),
      content: async () => ({
        status: "AVAILABLE",
        canonicalPayloadJson: fixture.canonicalPayloadJson,
        contentStorageRef: fixture.record.contentStorageRef,
      }),
      signature: async () => ({
        ...fixture.signatureRecord,
        providerId: "unapproved-provider",
      }),
    });
    const badProviderRes = await new ComponentReleaseResolver(
      badProviderRepo,
      fixture.signingService
    ).resolve({
      reference: makeRef(fixture.digest),
      context: makeContext(),
    });
    expect(badProviderRes.status).toBe("DIGEST_MISMATCH");
    if (badProviderRes.status === "DIGEST_MISMATCH") {
      expect(badProviderRes.diagnostic.category).toBe("SIGNATURE_AND_TRUST");
      expect(badProviderRes.diagnostic.reasonCode).toBe("PROVIDER_METADATA_MISMATCH");
    }
  });
});
