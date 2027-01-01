import { ComponentReference, formatReleaseCompositeKey } from "./index";
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  ComponentLegalPayload,
  computeComponentLegalDigest,
} from "./p2-index";
import {
  ComponentResolveResult,
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  StoredComponentReleaseRecord,
  VerifiedResolverContext,
} from "./p3-index";
import {
  closeComponentDependencyGraph,
  ComponentDependencyResolverPort,
  verifyDeclaredDependencyClosure,
} from "./dependency-closure";

const ORG_A = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const ORG_B = "99999999-9999-4999-8999-999999999999";
const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const TS = "2027-01-01T22:00:00.000Z";

function makeContext(orgId = ORG_A): VerifiedResolverContext {
  return issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: USER_ID,
    organizationId: orgId,
    isPlatformOperator: false,
    permissions: ["developer.components.resolve"],
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: TS,
  });
}

function makeToolPayload(
  key: string,
  version: string,
  declaredDeps: ComponentReference[] = [],
  orgId = ORG_A
): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: orgId,
      componentType: "Tool",
      componentKey: key,
    },
    releaseIdentity: {
      organizationId: orgId,
      componentType: "Tool",
      componentKey: key,
      version,
    },
    publisherIdentity: {
      organizationId: orgId,
      publisherKey: "zoon.publisher.test",
    },
    manifest: {
      componentType: "Tool",
      displayName: `Tool ${key}`,
      description: `Fixture for ${key}@${version}`,
      spec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    },
    content: { key, version },
    capabilityContract: {
      declaredCapabilities: ["tool.read"],
      requiredCapabilities: [],
      restrictedSystemClaimsForbidden: true,
      ioSchemaDeclared: true,
      declaredDependencyRefs: declaredDeps,
    },
    dependencyClosure: {
      status: "EMPTY",
      pinnedReferences: [],
    },
    executableMaterial: {
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Declarative fixture tool without compiled artifact bytes.",
    },
    rightsScope: {
      visibility: "PRIVATE_ORG",
      allowedOrganizationIds: [orgId],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

function makeWorkflowPayload(
  key: string,
  version: string,
  referencedComponentRefs: ComponentReference[]
): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_A,
      componentType: "Workflow",
      componentKey: key,
    },
    releaseIdentity: {
      organizationId: ORG_A,
      componentType: "Workflow",
      componentKey: key,
      version,
    },
    publisherIdentity: {
      organizationId: ORG_A,
      publisherKey: "zoon.publisher.test",
    },
    manifest: {
      componentType: "Workflow",
      displayName: `Workflow ${key}`,
      description: `Workflow fixture ${key}@${version}`,
      spec: {
        executionPattern: "DAG",
        stepCount: 2,
        referencedComponentRefs,
      },
    },
    content: { key, version },
    capabilityContract: {
      declaredCapabilities: ["workflow.run"],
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
      justification: "Declarative workflow graph without compiled binary bytes.",
    },
    rightsScope: {
      visibility: "PRIVATE_ORG",
      allowedOrganizationIds: [ORG_A],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

function makeStoredRecord(payload: ComponentLegalPayload, digest: string): StoredComponentReleaseRecord {
  return {
    releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
    componentId: "aa111111-1111-4111-8111-111111111111",
    componentIdentity: payload.componentIdentity,
    releaseIdentity: payload.releaseIdentity,
    publisherIdentity: payload.publisherIdentity,
    lifecycleState: "PUBLISHED",
    payloadFormat: payload.payloadFormat,
    legalPayloadDigest: digest,
    contentStorageRef: null,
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

function makeInMemoryResolver(
  entries: ComponentLegalPayload[],
  overrides?: Map<string, ComponentResolveResult>
): ComponentDependencyResolverPort {
  const byKey = new Map<string, { payload: ComponentLegalPayload; digest: string }>();
  for (const p of entries) {
    const key = formatReleaseCompositeKey(p.releaseIdentity);
    byKey.set(key, { payload: p, digest: computeComponentLegalDigest(p).sha256 });
  }

  return {
    async resolve({ reference }) {
      const ref = reference as ComponentReference;
      const key = formatReleaseCompositeKey(ref);
      const override = overrides?.get(key);
      if (override) return override;

      const entry = byKey.get(key);
      if (!entry) {
        return {
          status: "UNRESOLVABLE_REFERENCE",
          reasonCode: "NOT_FOUND",
          message: `Missing ${key}`,
        };
      }
      if (ref.digest && ref.digest !== entry.digest) {
        return {
          status: "DIGEST_MISMATCH",
          releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
          reference: ref,
          diagnostic: {
            category: "CONTENT_INTEGRITY",
            reasonCode: "EXPECTED_DIGEST_MISMATCH",
            message: "Pinned digest does not match resolved payload digest",
            details: { expectedDigest: ref.digest, computedDigest: entry.digest },
          },
        };
      }
      return {
        status: "RESOLVED",
        record: makeStoredRecord(entry.payload, entry.digest),
        payload: entry.payload,
        legalPayloadDigest: entry.digest,
        signatureRecord: null,
        trustLevel: "NON_PRODUCTION_LOCAL",
      };
    },
  };
}

function pinRef(payload: ComponentLegalPayload): ComponentReference {
  return {
    organizationId: payload.componentIdentity.organizationId,
    componentType: payload.componentIdentity.componentType,
    componentKey: payload.componentIdentity.componentKey,
    version: payload.releaseIdentity.version,
    digest: computeComponentLegalDigest(payload).sha256,
  };
}

describe("Component Registry v1.2 — P3-4 Transitive Dependency Closure", () => {
  it("returns EMPTY closure when a component has zero dependencies", async () => {
    const root = makeToolPayload("zoon.tools.leaf", "1.0.0");
    const res = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([]),
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.result.closure.status).toBe("EMPTY");
    expect(res.result.pinnedReferences).toEqual([]);
    expect(res.result.edges).toEqual([]);
    expect(res.result.maxDepthReached).toBe(0);
  });

  it("closes transitive diamond dependencies deterministically regardless of declaration order", async () => {
    const toolD = makeToolPayload("zoon.tools.d", "1.0.0");
    const toolB = makeToolPayload("zoon.tools.b", "1.0.0", [pinRef(toolD)]);
    const toolC = makeToolPayload("zoon.tools.c", "1.0.0", [pinRef(toolD)]);

    const rootOrder1 = makeWorkflowPayload("zoon.workflows.root", "1.0.0", [
      pinRef(toolC),
      pinRef(toolB),
    ]);
    const rootOrder2 = makeWorkflowPayload("zoon.workflows.root", "1.0.0", [
      pinRef(toolB),
      pinRef(toolC),
    ]);

    const resolver = makeInMemoryResolver([toolB, toolC, toolD]);
    const res1 = await closeComponentDependencyGraph({
      rootPayload: rootOrder1,
      context: makeContext(),
      resolver,
    });
    const res2 = await closeComponentDependencyGraph({
      rootPayload: rootOrder2,
      context: makeContext(),
      resolver,
    });

    expect(res1.ok).toBe(true);
    expect(res2.ok).toBe(true);
    if (!res1.ok || !res2.ok) return;

    expect(res1.result.closure.status).toBe("SEALED");
    expect(res2.result.closure.status).toBe("SEALED");
    expect(res1.result.pinnedReferences).toHaveLength(3); // B, C, D deduplicated
    expect(res1.result.maxDepthReached).toBe(2);
    expect(res1.result.closure).toEqual(res2.result.closure);
    expect(verifyDeclaredDependencyClosure(res1.result.closure, res2.result.closure)).toEqual({
      valid: true,
    });
  });

  it("rejects unpinned dependencies missing a SHA-256 digest", async () => {
    const toolA = makeToolPayload("zoon.tools.a", "1.0.0");
    const unpinnedRef: ComponentReference = {
      organizationId: ORG_A,
      componentType: "Tool",
      componentKey: "zoon.tools.a",
      version: "1.0.0",
    };
    const root = makeWorkflowPayload("zoon.workflows.unpinned", "1.0.0", [unpinnedRef]);

    const res = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolA]),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("UNPINNED_DEPENDENCY_REFERENCE");
    }
  });

  it("detects both self-cycles and multi-hop transitive cycles", async () => {
    // Self-cycle (root depends on its own identity)
    const selfRef: ComponentReference = {
      organizationId: ORG_A,
      componentType: "Tool",
      componentKey: "zoon.tools.self",
      version: "1.0.0",
      digest: "a".repeat(64),
    };
    const selfRoot = makeToolPayload("zoon.tools.self", "1.0.0", [selfRef]);
    const selfRes = await closeComponentDependencyGraph({
      rootPayload: selfRoot,
      context: makeContext(),
      resolver: makeInMemoryResolver([]),
    });
    expect(selfRes.ok).toBe(false);
    if (!selfRes.ok) {
      expect(selfRes.code).toBe("DEPENDENCY_CYCLE_DETECTED");
    }

    // Multi-hop cycle: root -> B -> C -> B
    const toolBRef: ComponentReference = {
      organizationId: ORG_A,
      componentType: "Tool",
      componentKey: "zoon.tools.b",
      version: "1.0.0",
      digest: "b".repeat(64),
    };
    const toolC = makeToolPayload("zoon.tools.c", "1.0.0", [toolBRef]);
    const toolB = makeToolPayload("zoon.tools.b", "1.0.0", [pinRef(toolC)]);
    const root = makeWorkflowPayload("zoon.workflows.cycle", "1.0.0", [
      { ...toolBRef, digest: computeComponentLegalDigest(toolB).sha256 },
    ]);
    const cycleRes = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolB, toolC]),
    });
    expect(cycleRes.ok).toBe(false);
    if (!cycleRes.ok) {
      expect(cycleRes.code).toBe("DEPENDENCY_CYCLE_DETECTED");
      if (cycleRes.code === "DEPENDENCY_CYCLE_DETECTED") {
        expect(cycleRes.cyclePath.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("rejects conflicting versions and conflicting digests for the same component identity", async () => {
    const toolV1 = makeToolPayload("zoon.tools.shared", "1.0.0");
    const toolV2 = makeToolPayload("zoon.tools.shared", "2.0.0");
    const branchB = makeToolPayload("zoon.tools.branch-b", "1.0.0", [pinRef(toolV1)]);
    const branchC = makeToolPayload("zoon.tools.branch-c", "1.0.0", [pinRef(toolV2)]);
    const rootVersionConflict = makeWorkflowPayload("zoon.workflows.conflict", "1.0.0", [
      pinRef(branchB),
      pinRef(branchC),
    ]);

    const conflictRes = await closeComponentDependencyGraph({
      rootPayload: rootVersionConflict,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolV1, toolV2, branchB, branchC]),
    });
    expect(conflictRes.ok).toBe(false);
    if (!conflictRes.ok) {
      expect(conflictRes.code).toBe("DEPENDENCY_CONFLICT_DETECTED");
    }

    // Same version, conflicting digests
    const badPin = { ...pinRef(toolV1), digest: "f".repeat(64) };
    const branchD = makeToolPayload("zoon.tools.branch-d", "1.0.0", [badPin]);
    const rootDigestConflict = makeWorkflowPayload("zoon.workflows.digest-conflict", "1.0.0", [
      pinRef(branchB),
      pinRef(branchD),
    ]);
    const digestConflictRes = await closeComponentDependencyGraph({
      rootPayload: rootDigestConflict,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolV1, branchB, branchD]),
    });
    expect(digestConflictRes.ok).toBe(false);
    if (!digestConflictRes.ok) {
      expect(digestConflictRes.code).toBe("DEPENDENCY_CONFLICT_DETECTED");
    }
  });

  it("enforces maxDepth and maxNodes limits", async () => {
    const leaf = makeToolPayload("zoon.tools.depth-3", "1.0.0");
    const mid = makeToolPayload("zoon.tools.depth-2", "1.0.0", [pinRef(leaf)]);
    const top = makeToolPayload("zoon.tools.depth-1", "1.0.0", [pinRef(mid)]);
    const root = makeWorkflowPayload("zoon.workflows.deep", "1.0.0", [pinRef(top)]);

    const depthFail = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([top, mid, leaf]),
      options: { maxDepth: 2 },
    });
    expect(depthFail.ok).toBe(false);
    if (!depthFail.ok) {
      expect(depthFail.code).toBe("DEPENDENCY_LIMIT_EXCEEDED");
    }

    const nodeFail = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([top, mid, leaf]),
      options: { maxNodes: 2 },
    });
    expect(nodeFail.ok).toBe(false);
    if (!nodeFail.ok) {
      expect(nodeFail.code).toBe("DEPENDENCY_LIMIT_EXCEEDED");
    }
  });

  it("distinguishes UNRESOLVABLE, CONTENT_UNAVAILABLE, and INTEGRITY_FAILED (never collapsing digest mismatch)", async () => {
    const toolA = makeToolPayload("zoon.tools.a", "1.0.0");
    const refA = pinRef(toolA);
    const root = makeWorkflowPayload("zoon.workflows.failures", "1.0.0", [refA]);

    // 1. Missing / cross-org unresolvable
    const unresolvableRes = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(ORG_B),
      resolver: makeInMemoryResolver([]),
    });
    expect(unresolvableRes.ok).toBe(false);
    if (!unresolvableRes.ok) {
      expect(unresolvableRes.code).toBe("DEPENDENCY_UNRESOLVABLE");
    }

    // 2. Content unavailable
    const unavailableMap = new Map<string, ComponentResolveResult>([
      [
        formatReleaseCompositeKey(refA),
        {
          status: "CONTENT_UNAVAILABLE",
          releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
          reference: refA,
          contentStorageRef: "private://store/a",
          message: "Object store timeout",
        },
      ],
    ]);
    const unavailableRes = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([], unavailableMap),
    });
    expect(unavailableRes.ok).toBe(false);
    if (!unavailableRes.ok) {
      expect(unavailableRes.code).toBe("DEPENDENCY_CONTENT_UNAVAILABLE");
    }

    // 3. Digest mismatch (must remain DEPENDENCY_INTEGRITY_FAILED)
    const rootWrongPin = makeWorkflowPayload("zoon.workflows.bad-pin", "1.0.0", [
      { ...refA, digest: "e".repeat(64) },
    ]);
    const integrityRes = await closeComponentDependencyGraph({
      rootPayload: rootWrongPin,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolA]),
    });
    expect(integrityRes.ok).toBe(false);
    if (!integrityRes.ok) {
      expect(integrityRes.code).toBe("DEPENDENCY_INTEGRITY_FAILED");
      if (integrityRes.code === "DEPENDENCY_INTEGRITY_FAILED") {
        expect(integrityRes.diagnostic.category).toBe("CONTENT_INTEGRITY");
        expect(integrityRes.diagnostic.reasonCode).toBe("EXPECTED_DIGEST_MISMATCH");
      }
    }
  });

  it("rejects declared dependencyClosure mismatches", async () => {
    const toolA = makeToolPayload("zoon.tools.a", "1.0.0");
    const refA = pinRef(toolA);
    const root = makeWorkflowPayload("zoon.workflows.verify-closure", "1.0.0", [refA]);
    const closed = await closeComponentDependencyGraph({
      rootPayload: root,
      context: makeContext(),
      resolver: makeInMemoryResolver([toolA]),
    });
    expect(closed.ok).toBe(true);
    if (!closed.ok || closed.result.closure.status !== "SEALED") return;

    expect(
      verifyDeclaredDependencyClosure(
        { status: "EMPTY", pinnedReferences: [] },
        closed.result.closure
      ).valid
    ).toBe(false);

    expect(
      verifyDeclaredDependencyClosure(
        { ...closed.result.closure, closureDigest: "0".repeat(64) },
        closed.result.closure
      ).valid
    ).toBe(false);
  });
});
