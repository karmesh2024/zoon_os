import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  canonicalizeComponentLegalPayload,
  ComponentLegalPayload,
  computeComponentLegalDigest,
  validateComponentLegalPayload,
} from "./legal-payload";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const RELEASE_ID = "cb394a07-4967-4110-ac41-9882fb33af82";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

function makeValidPayload(): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_ID,
      componentType: "Agent",
      componentKey: "zoon.agents.analyst",
    },
    releaseIdentity: {
      organizationId: ORG_ID,
      componentType: "Agent",
      componentKey: "zoon.agents.analyst",
      releaseId: RELEASE_ID,
      version: "1.0.0",
    },
    publisherIdentity: {
      organizationId: ORG_ID,
      publisherKey: "zoon.publisher.core",
      displayName: "Zoon Core Publisher",
    },
    manifest: {
      componentType: "Agent",
      displayName: "Analyst Agent",
      description: "Performs structured report analysis.",
      spec: {
        role: "Senior Analyst",
        instructionsSummary: "Analyze verified metrics and summarize risks.",
        allowedToolRefs: [
          {
            organizationId: ORG_ID,
            componentType: "Tool",
            componentKey: "zoon.tools.query",
            version: "1.1.0",
            digest: HASH_A,
          },
        ],
        allowedSkillRefs: [],
      },
    },
    content: {
      promptTemplate: "Analyze the following dataset safely.",
      settings: { maxRetries: 2, locale: "ar" },
    },
    capabilityContract: {
      declaredCapabilities: ["analysis.summarize"],
      requiredCapabilities: ["tool.invoke"],
      restrictedSystemClaimsForbidden: true,
      ioSchemaDeclared: true,
      declaredDependencyRefs: [
        {
          organizationId: ORG_ID,
          componentType: "Tool",
          componentKey: "zoon.tools.query",
          version: "1.1.0",
          digest: HASH_A,
        },
      ],
    },
    dependencyClosure: {
      status: "SEALED",
      closureDigest: HASH_B,
      pinnedReferences: [
        {
          organizationId: ORG_ID,
          componentType: "Tool",
          componentKey: "zoon.tools.query",
          version: "1.1.0",
          digest: HASH_A,
        },
      ],
    },
    executableMaterial: {
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Declarative agent prompt and policy configuration without compiled code.",
    },
    rightsScope: {
      visibility: "PLATFORM_INTERNAL",
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

describe("Component Registry v1.2 — P2 Legal Payload & Digest Boundaries", () => {
  it("validates and computes a deterministic SHA-256 digest across the complete legal payload", () => {
    const payload = makeValidPayload();
    const validated = validateComponentLegalPayload(payload);
    expect(validated.ok).toBe(true);

    const d1 = computeComponentLegalDigest(payload);
    const d2 = computeComponentLegalDigest(structuredClone(payload));
    expect(d1.sha256).toBe(d2.sha256);
    expect(d1.canonicalJson).toBe(d2.canonicalJson);
    expect(Object.isFrozen(d1)).toBe(true);
  });

  it("changes SHA-256 digest whenever ANY legal section changes", () => {
    const baseline = makeValidPayload();
    const baseHash = computeComponentLegalDigest(baseline).sha256;

    const variants: Array<() => ComponentLegalPayload> = [
      () => {
        const p = makeValidPayload();
        p.releaseIdentity.version = "1.0.1";
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.publisherIdentity.publisherKey = "zoon.publisher.alt";
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.manifest.description = "Updated description.";
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.content = { ...p.content, promptTemplate: "Changed prompt." };
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.capabilityContract.declaredCapabilities = ["analysis.summarize", "analysis.export"];
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.dependencyClosure = { status: "EMPTY", pinnedReferences: [] };
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.executableMaterial = {
          mode: "NOT_APPLICABLE",
          componentNature: "DECLARATIVE",
          justification: "Updated explicit justification for declarative agent.",
        };
        return p;
      },
      () => {
        const p = makeValidPayload();
        p.rightsScope.commercialRights = "LICENSED";
        return p;
      },
    ];

    for (const makeVariant of variants) {
      expect(computeComponentLegalDigest(makeVariant()).sha256).not.toBe(baseHash);
    }
  });

  it("produces identical digest across reordered keys and NFC/NFD equivalent content", () => {
    const nfcPayload = makeValidPayload();
    nfcPayload.content = {
      beta: "caf\u00e9",
      alpha: { z: 1, a: 2 },
    };

    const nfdReordered = makeValidPayload();
    nfdReordered.content = {
      alpha: { a: 2, z: 1 },
      beta: "cafe\u0301",
    };

    expect(canonicalizeComponentLegalPayload(nfcPayload)).toBe(
      canonicalizeComponentLegalPayload(nfdReordered)
    );
    expect(computeComponentLegalDigest(nfcPayload).sha256).toBe(
      computeComponentLegalDigest(nfdReordered).sha256
    );
  });

  it("rejects mismatched identities, unpinned sealed dependencies, and signature/secret fields inside payload", () => {
    const mismatchedIdentity = makeValidPayload();
    mismatchedIdentity.releaseIdentity.componentKey = "zoon.agents.other";
    expect(validateComponentLegalPayload(mismatchedIdentity).ok).toBe(false);

    const mismatchedPublisher = makeValidPayload();
    mismatchedPublisher.publisherIdentity.organizationId =
      "99999999-9999-4999-8999-999999999999";
    expect(validateComponentLegalPayload(mismatchedPublisher).ok).toBe(false);

    const unpinnedSealed = makeValidPayload();
    if (unpinnedSealed.dependencyClosure.status === "SEALED") {
      delete unpinnedSealed.dependencyClosure.pinnedReferences[0].digest;
    }
    expect(validateComponentLegalPayload(unpinnedSealed).ok).toBe(false);

    const withSignatureField = {
      ...makeValidPayload(),
      signature: "should-be-excluded",
    };
    expect(validateComponentLegalPayload(withSignatureField).ok).toBe(false);

    const withNestedSecret = makeValidPayload();
    withNestedSecret.content = { nested: { privateKeyPem: "forbidden" } };
    expect(validateComponentLegalPayload(withNestedSecret).ok).toBe(false);
  });

  it("rejects explicit undefined values and sparse arrays inside content instead of stripping or coercing them", () => {
    const withUndefinedInContent = makeValidPayload();
    withUndefinedInContent.content = { a: undefined };
    expect(validateComponentLegalPayload(withUndefinedInContent).ok).toBe(false);
    expect(() => computeComponentLegalDigest(withUndefinedInContent)).toThrow(
      /CANONICAL_UNDEFINED_VALUE/
    );

    const emptyContent = makeValidPayload();
    emptyContent.content = {};
    expect(validateComponentLegalPayload(emptyContent).ok).toBe(true);

    const sparse = new Array<number>(3);
    sparse[0] = 1;
    sparse[2] = 3;
    const withSparseArray = makeValidPayload();
    withSparseArray.content = { items: sparse };
    expect(validateComponentLegalPayload(withSparseArray).ok).toBe(false);
    expect(() => computeComponentLegalDigest(withSparseArray)).toThrow(
      /CANONICAL_UNDEFINED_VALUE/
    );
  });
});
