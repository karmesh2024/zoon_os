import { ComponentReference, formatReleaseCompositeKey } from "@/core/component-registry";
import {
  COMPONENT_LEGAL_PAYLOAD_FORMAT,
  ComponentLegalPayload,
  computeComponentLegalDigest,
} from "@/core/component-registry/p2-index";
import {
  ComponentResolveResult,
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  StoredComponentReleaseRecord,
  VerifiedResolverContext,
} from "@/core/component-registry/p3-index";
import { ComponentDependencyResolverPort } from "@/core/component-registry/p3-4-index";
import {
  canTransitionEmployeeReleaseState,
  EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
  EMPLOYEE_RELEASE_STATES,
  EmployeeReleaseLegalPayload,
  validateEmployeeReleaseLegalPayload,
} from "./employee-release-contracts";
import {
  computeEmployeeReleaseDigest,
  verifyEmployeeReleaseComposition,
  verifyStoredEmployeePackageIntegrity,
} from "./employee-release-service";

const ORG_A = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const PREV_PKG_ID = "44444444-4444-4444-8444-444444444444";
const TS = "2027-01-02T00:45:00.000Z";

function makeContext(): VerifiedResolverContext {
  return issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: USER_ID,
    organizationId: ORG_A,
    isPlatformOperator: false,
    permissions: ["developer.components.resolve", "developer.employees.verify"],
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt: TS,
  });
}

function makeTool(
  key: string,
  version: string,
  declaredDeps: ComponentReference[] = []
): ComponentLegalPayload {
  return {
    payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
    componentIdentity: {
      organizationId: ORG_A,
      componentType: "Tool",
      componentKey: key,
    },
    releaseIdentity: {
      organizationId: ORG_A,
      componentType: "Tool",
      componentKey: key,
      version,
    },
    publisherIdentity: {
      organizationId: ORG_A,
      publisherKey: "zoon.publisher.dev",
    },
    manifest: {
      componentType: "Tool",
      displayName: key,
      description: `Tool ${key}`,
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
    dependencyClosure: { status: "EMPTY", pinnedReferences: [] },
    executableMaterial: {
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Declarative tool definition without executable binary bytes.",
    },
    rightsScope: {
      visibility: "PRIVATE_ORG",
      allowedOrganizationIds: [ORG_A],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
  };
}

function pin(p: ComponentLegalPayload) {
  return {
    organizationId: p.componentIdentity.organizationId,
    componentType: p.componentIdentity.componentType,
    componentKey: p.componentIdentity.componentKey,
    version: p.releaseIdentity.version,
    digest: computeComponentLegalDigest(p).sha256,
  };
}

function makeResolver(
  entries: Array<{ payload: ComponentLegalPayload; state?: StoredComponentReleaseRecord["lifecycleState"] }>,
  overrides?: Map<string, ComponentResolveResult>
): ComponentDependencyResolverPort {
  const byKey = new Map<
    string,
    { payload: ComponentLegalPayload; digest: string; state: StoredComponentReleaseRecord["lifecycleState"] }
  >();
  for (const e of entries) {
    const k = formatReleaseCompositeKey(e.payload.releaseIdentity);
    byKey.set(k, {
      payload: e.payload,
      digest: computeComponentLegalDigest(e.payload).sha256,
      state: e.state ?? "PUBLISHED",
    });
  }

  return {
    async resolve({ reference, policy }) {
      const ref = reference as ComponentReference;
      const k = formatReleaseCompositeKey(ref);
      const ov = overrides?.get(k);
      if (ov) return ov;

      const entry = byKey.get(k);
      if (!entry) {
        return {
          status: "UNRESOLVABLE_REFERENCE",
          reasonCode: "NOT_FOUND",
          message: `Missing ${k}`,
        };
      }
      if (policy?.allowedStates && !policy.allowedStates.includes(entry.state)) {
        return {
          status: "UNRESOLVABLE_REFERENCE",
          reasonCode: "STATE_NOT_RESOLVABLE",
          message: `State ${entry.state} is not allowed`,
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
            message: "Digest mismatch",
          },
        };
      }
      return {
        status: "RESOLVED",
        record: {
          releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
          componentId: "aa111111-1111-4111-8111-111111111111",
          componentIdentity: entry.payload.componentIdentity,
          releaseIdentity: entry.payload.releaseIdentity,
          publisherIdentity: entry.payload.publisherIdentity,
          lifecycleState: entry.state,
          payloadFormat: entry.payload.payloadFormat,
          legalPayloadDigest: entry.digest,
          contentStorageRef: null,
          dependencyClosureStatus: entry.payload.dependencyClosure.status,
          dependencyClosureDigest: null,
          executableMode: entry.payload.executableMaterial.mode,
          sourceDigest: null,
          artifactDigest: null,
          rightsScope: entry.payload.rightsScope,
          validatedAt: TS,
          createdByUserId: USER_ID,
          createdAt: TS,
          updatedAt: TS,
        },
        payload: entry.payload,
        legalPayloadDigest: entry.digest,
        signatureRecord: null,
        trustLevel: "NON_PRODUCTION_LOCAL",
      };
    },
  };
}

function makeEmployeePayload(
  bindings: EmployeeReleaseLegalPayload["componentBindings"],
  overrides?: Partial<EmployeeReleaseLegalPayload>
): EmployeeReleaseLegalPayload {
  return {
    payloadFormat: EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
    packageIdentity: {
      organizationId: ORG_A,
      employeeKey: "zoon.employees.support-specialist",
      version: "1.0.0",
    },
    publisherIdentity: {
      organizationId: ORG_A,
      publisherKey: "zoon.publisher.dev",
      displayName: "Dev Org Publisher",
    },
    employeeProfile: {
      displayName: "موظف الدعم الفني",
      roleTitle: "L1 Support Specialist",
      responsibilitySummary: "يتعامل مع استفسارات العملاء الأساسية باستخدام الأدوات المعتمدة فقط.",
      operatingScope: "Customer support inquiries within assigned org boundaries",
    },
    componentBindings: bindings,
    dependencyClosure: {
      status: "EMPTY",
      pinnedReferences: [],
    },
    compatibility: {
      minRegistryPayloadFormat: "ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2",
      requiredExecutionModes: ["SANDBOX", "PRODUCTION"],
      requiredCapabilities: ["tool.read"],
    },
    ...overrides,
  };
}

describe("EmployeeReleasePackage — Independent Developer Domain Package", () => {
  it("defines minimal 3-state release lifecycle with terminal ISSUED state", () => {
    expect(EMPLOYEE_RELEASE_STATES).toEqual(["DRAFT", "VERIFIED", "ISSUED"]);
    expect(canTransitionEmployeeReleaseState("DRAFT", "VERIFIED")).toBe(true);
    expect(canTransitionEmployeeReleaseState("VERIFIED", "ISSUED")).toBe(true);
    expect(canTransitionEmployeeReleaseState("DRAFT", "ISSUED")).toBe(false);
    expect(canTransitionEmployeeReleaseState("ISSUED", "DRAFT")).toBe(false);
    expect(canTransitionEmployeeReleaseState("ISSUED", "VERIFIED")).toBe(false);
  });

  it("rejects mutable `latest` version, missing digest, secrets, and invalid lineage", () => {
    const tool = makeTool("zoon.tools.lookup", "1.0.0");
    const latestPayload = makeEmployeePayload([
      {
        slotKey: "primary-tool",
        roleInEmployee: "Lookup data",
        componentRef: { ...pin(tool), version: "latest" },
      },
    ]);
    expect(validateEmployeeReleaseLegalPayload(latestPayload).ok).toBe(false);

    const unpinnedPayload = makeEmployeePayload([
      {
        slotKey: "primary-tool",
        roleInEmployee: "Lookup data",
        componentRef: {
          organizationId: ORG_A,
          componentType: "Tool",
          componentKey: "zoon.tools.lookup",
          version: "1.0.0",
        } as unknown as EmployeeReleaseLegalPayload["componentBindings"][number]["componentRef"],
      },
    ]);
    expect(validateEmployeeReleaseLegalPayload(unpinnedPayload).ok).toBe(false);

    const withSecret = {
      ...makeEmployeePayload([
        { slotKey: "primary-tool", roleInEmployee: "Lookup", componentRef: pin(tool) },
      ]),
      signature: "forbidden",
    };
    expect(validateEmployeeReleaseLegalPayload(withSecret).ok).toBe(false);

    // Same version lineage rejected
    const badLineage = makeEmployeePayload(
      [{ slotKey: "primary-tool", roleInEmployee: "Lookup", componentRef: pin(tool) }],
      {
        packageIdentity: {
          organizationId: ORG_A,
          employeeKey: "zoon.employees.support-specialist",
          version: "1.0.0",
          previousPackageId: PREV_PKG_ID,
          previousPackageVersion: "1.0.0",
        },
      }
    );
    expect(validateEmployeeReleaseLegalPayload(badLineage).ok).toBe(false);
  });

  it("verifies published components, closes transitive dependencies, and seals deterministic package digest", async () => {
    const dep = makeTool("zoon.tools.dep", "1.0.0");
    const rootTool = makeTool("zoon.tools.root", "1.0.0", [pin(dep)]);
    const payload = makeEmployeePayload([
      {
        slotKey: "root-tool",
        roleInEmployee: "Primary lookup tool",
        componentRef: pin(rootTool),
      },
    ]);

    const res = await verifyEmployeeReleaseComposition({
      payload,
      context: makeContext(),
      resolver: makeResolver([{ payload: rootTool }, { payload: dep }]),
      verifiedAt: TS,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.evidence.overallStatus).toBe("VERIFIED");
    expect(res.allPinnedReferences).toHaveLength(2); // rootTool + transitive dep
    expect(res.computedClosure.status).toBe("SEALED");
    expect(res.packageDigest).toMatch(/^[a-f0-9]{64}$/);

    // Recomputing digest on exact canonical JSON matches byte-for-byte
    expect(
      verifyStoredEmployeePackageIntegrity({
        canonicalPayloadText: res.canonicalPayloadJson,
        expectedDigest: res.packageDigest,
      })
    ).toEqual({ status: "VALID", recomputedDigest: res.packageDigest });

    // Tampering a single field after issuance is immediately detected
    const tampered = JSON.parse(res.canonicalPayloadJson);
    tampered.employeeProfile.roleTitle = "TAMPERED";
    expect(
      verifyStoredEmployeePackageIntegrity({
        canonicalPayloadText: JSON.stringify(tampered),
        expectedDigest: res.packageDigest,
      }).status
    ).toBe("TAMPERED");

    // Re-running digest on same sealed payload produces identical hash
    expect(computeEmployeeReleaseDigest(res.sealedPayload).sha256).toBe(res.packageDigest);
  });

  it("rejects unpublished components, content unavailable, digest mismatch, and closure mismatch without mixing categories", async () => {
    const draftTool = makeTool("zoon.tools.draft", "1.0.0");
    const payloadDraft = makeEmployeePayload([
      { slotKey: "s1", roleInEmployee: "Unpublished", componentRef: pin(draftTool) },
    ]);
    const draftRes = await verifyEmployeeReleaseComposition({
      payload: payloadDraft,
      context: makeContext(),
      resolver: makeResolver([{ payload: draftTool, state: "DRAFT" }]),
      verifiedAt: TS,
    });
    expect(draftRes.ok).toBe(false);
    if (!draftRes.ok) {
      expect(draftRes.evidence.bindingResults[0].status).toBe("UNRESOLVABLE_REFERENCE");
      expect(draftRes.evidence.bindingResults[0].reasonCode).toBe("STATE_NOT_RESOLVABLE");
    }

    // Content unavailable vs digest mismatch kept distinct
    const pubTool = makeTool("zoon.tools.pub", "1.0.0");
    const ref = pin(pubTool);
    const unavailableMap = new Map<string, ComponentResolveResult>([
      [
        formatReleaseCompositeKey(ref),
        {
          status: "CONTENT_UNAVAILABLE",
          releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
          reference: ref,
          contentStorageRef: "private://obj",
          message: "Store unreachable",
        },
      ],
    ]);
    const unavailRes = await verifyEmployeeReleaseComposition({
      payload: makeEmployeePayload([
        { slotKey: "s1", roleInEmployee: "Main", componentRef: ref },
      ]),
      context: makeContext(),
      resolver: makeResolver([], unavailableMap),
      verifiedAt: TS,
    });
    expect(unavailRes.ok).toBe(false);
    if (!unavailRes.ok) {
      expect(unavailRes.evidence.bindingResults[0].status).toBe("CONTENT_UNAVAILABLE");
    }

    const digestRes = await verifyEmployeeReleaseComposition({
      payload: makeEmployeePayload([
        {
          slotKey: "s1",
          roleInEmployee: "Main",
          componentRef: { ...ref, digest: "f".repeat(64) },
        },
      ]),
      context: makeContext(),
      resolver: makeResolver([{ payload: pubTool }]),
      verifiedAt: TS,
    });
    expect(digestRes.ok).toBe(false);
    if (!digestRes.ok) {
      expect(digestRes.evidence.bindingResults[0].status).toBe("DIGEST_MISMATCH");
      expect(digestRes.evidence.bindingResults[0].diagnosticCategory).toBe("CONTENT_INTEGRITY");
    }

    // Declared closure mismatch rejected when enforceDeclaredClosureMatch=true
    const closureMismatchRes = await verifyEmployeeReleaseComposition({
      payload: makeEmployeePayload(
        [{ slotKey: "s1", roleInEmployee: "Main", componentRef: ref }],
        {
          dependencyClosure: {
            status: "SEALED",
            closureDigest: "0".repeat(64),
            pinnedReferences: [ref],
          },
        }
      ),
      context: makeContext(),
      resolver: makeResolver([{ payload: pubTool }]),
      verifiedAt: TS,
      enforceDeclaredClosureMatch: true,
    });
    expect(closureMismatchRes.ok).toBe(false);
    if (!closureMismatchRes.ok) {
      expect(closureMismatchRes.code).toBe("DECLARED_CLOSURE_MISMATCH");
    }
  });
});
