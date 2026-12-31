import {
  COMPONENT_TYPES,
  ComponentDefinition,
  formatReleaseCompositeKey,
  extractReleaseIdentity,
  isValidComponentKey,
  parseSemVer,
  validateComponentDefinition,
  validateComponentReference,
} from "./component-contracts";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const RELEASE_ID = "cb394a07-4967-4110-ac41-9882fb33af82";

function baseFields() {
  return {
    organizationId: ORG_ID,
    releaseId: RELEASE_ID,
    componentKey: "zoon.core.sample-component",
    version: "1.0.0",
    displayName: "Sample Component",
    description: "Structural contract fixture for P1 unit tests.",
    rightsScope: {
      visibility: "PLATFORM_INTERNAL" as const,
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX" as const, "PRODUCTION" as const],
      commercialRights: "INTERNAL_ONLY" as const,
    },
    capabilityContract: {
      declaredCapabilities: ["agent.reason", "workflow.route"],
      requiredCapabilities: ["tool.invoke"],
      restrictedSystemClaimsForbidden: true as const,
      ioSchemaDeclared: true,
      declaredDependencyRefs: [],
    },
  };
}

function makeToolRef(key = "zoon.tools.lookup", version = "1.2.0") {
  return {
    organizationId: ORG_ID,
    componentType: "Tool" as const,
    componentKey: key,
    version,
  };
}

function makeSkillRef(key = "zoon.skills.summarize", version = "1.0.0") {
  return {
    organizationId: ORG_ID,
    componentType: "Skill" as const,
    componentKey: key,
    version,
  };
}

function makeAgentRef(key = "zoon.agents.worker", version = "2.0.0") {
  return {
    organizationId: ORG_ID,
    componentType: "Agent" as const,
    componentKey: key,
    version,
  };
}

describe("Component Registry v1.2 — P1 Pure Domain Contracts", () => {
  it("defines strictly the five canonical component types", () => {
    expect(COMPONENT_TYPES).toEqual(["Agent", "Tool", "Skill", "Workflow", "Swarm"]);
  });

  it("accepts valid definitions for all five canonical types", () => {
    const fixtures: ComponentDefinition[] = [
      {
        ...baseFields(),
        componentType: "Agent",
        componentKey: "zoon.agents.support",
        agentSpec: {
          role: "Support Specialist",
          instructionsSummary: "Resolve tier-1 inquiries safely.",
          allowedToolRefs: [makeToolRef()],
          allowedSkillRefs: [makeSkillRef()],
        },
      },
      {
        ...baseFields(),
        componentType: "Tool",
        componentKey: "zoon.tools.invoice-reader",
        toolSpec: {
          invocationMode: "SYNC",
          sideEffectLevel: "READ_ONLY",
          inputSchemaDeclared: true,
        },
      },
      {
        ...baseFields(),
        componentType: "Skill",
        componentKey: "zoon.skills.arabic-drafting",
        skillSpec: {
          skillCategory: "language",
          triggerPatterns: ["draft formal arabic response"],
          requiredToolRefs: [makeToolRef()],
        },
      },
      {
        ...baseFields(),
        componentType: "Workflow",
        componentKey: "zoon.workflows.intake",
        workflowSpec: {
          executionPattern: "DAG",
          stepCount: 3,
          referencedComponentRefs: [makeAgentRef(), makeToolRef()],
        },
      },
      {
        ...baseFields(),
        componentType: "Swarm",
        componentKey: "zoon.swarms.triage",
        swarmSpec: {
          topology: "COORDINATOR_WORKERS",
          participantAgentRefs: [makeAgentRef()],
        },
      },
    ];

    for (const item of fixtures) {
      const result = validateComponentDefinition(item);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(formatReleaseCompositeKey(extractReleaseIdentity(result.data))).toBe(
          `${ORG_ID}:${result.data.componentType}:${result.data.componentKey}@${result.data.version}`
        );
      }
    }
  });

  it.each(["DIGITAL_EMPLOYEE", "Employee", "EmployeeReleasePackage", "CONNECTOR", "CAPABILITY_PACK"])(
    "rejects out-of-scope or legacy componentType %s (keeps EmployeeReleasePackage outside registry)",
    (invalidType) => {
      const candidate = {
        ...baseFields(),
        componentType: invalidType,
        agentSpec: {
          role: "Forbidden",
          instructionsSummary: "Should fail.",
        },
      };
      const result = validateComponentDefinition(candidate);
      expect(result.ok).toBe(false);
    }
  );

  it("rejects unknown extra fields via strict schema enforcement", () => {
    const candidate = {
      ...baseFields(),
      componentType: "Tool",
      toolSpec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
      employeePackageId: "should-be-rejected",
    };
    const result = validateComponentDefinition(candidate);
    expect(result.ok).toBe(false);
  });

  it("rejects mismatched typed references (e.g. Workflow in Agent.allowedToolRefs or Tool in Swarm.participantAgentRefs)", () => {
    const agentWithWorkflowTool = {
      ...baseFields(),
      componentType: "Agent",
      agentSpec: {
        role: "Analyst",
        instructionsSummary: "Inspect metrics.",
        allowedToolRefs: [
          {
            organizationId: ORG_ID,
            componentType: "Workflow",
            componentKey: "zoon.workflows.wrong",
            version: "1.0.0",
          },
        ],
        allowedSkillRefs: [],
      },
    };
    expect(validateComponentDefinition(agentWithWorkflowTool).ok).toBe(false);

    const swarmWithToolParticipant = {
      ...baseFields(),
      componentType: "Swarm",
      swarmSpec: {
        topology: "PIPELINE",
        participantAgentRefs: [makeToolRef()],
      },
    };
    expect(validateComponentDefinition(swarmWithToolParticipant).ok).toBe(false);
  });

  it("enforces strict component_key and SemVer 2.0.0 rules", () => {
    expect(isValidComponentKey("zoon.agent_v1-core")).toBe(true);
    expect(isValidComponentKey("a1")).toBe(true);
    expect(isValidComponentKey("InvalidUpperCase")).toBe(false);
    expect(isValidComponentKey("1starts-with-digit")).toBe(false);
    expect(isValidComponentKey("has..double-dot")).toBe(false);
    expect(isValidComponentKey("trailing-dash-")).toBe(false);

    expect(parseSemVer("1.2.3")).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: null,
      build: null,
    });
    expect(parseSemVer("2.0.1-rc.1+build.42")).toEqual({
      major: 2,
      minor: 0,
      patch: 1,
      prerelease: "rc.1",
      build: "build.42",
    });
    expect(parseSemVer("v1.0.0")).toBeNull();
    expect(parseSemVer("01.0.0")).toBeNull();
    expect(parseSemVer("1.0")).toBeNull();
  });

  it("validates ComponentReference optional SHA-256 digest slot cleanly", () => {
    const validWithoutDigest = validateComponentReference(makeToolRef());
    expect(validWithoutDigest.ok).toBe(true);

    const validWithDigest = validateComponentReference({
      ...makeToolRef(),
      digest: "a".repeat(64),
    });
    expect(validWithDigest.ok).toBe(true);

    const invalidDigest = validateComponentReference({
      ...makeToolRef(),
      digest: "not-a-sha256",
    });
    expect(invalidDigest.ok).toBe(false);
  });

  it("rejects duplicate organizations, duplicate execution modes, duplicate capabilities, and restricted system claims", () => {
    const duplicateRights = {
      ...baseFields(),
      componentType: "Tool",
      rightsScope: {
        visibility: "PRIVATE_ORG",
        allowedOrganizationIds: [ORG_ID, ORG_ID],
        executionModes: ["SANDBOX"],
        commercialRights: "INTERNAL_ONLY",
      },
      toolSpec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    };
    expect(validateComponentDefinition(duplicateRights).ok).toBe(false);

    const duplicateModes = {
      ...baseFields(),
      componentType: "Tool",
      rightsScope: {
        visibility: "PRIVATE_ORG",
        allowedOrganizationIds: [],
        executionModes: ["SANDBOX", "SANDBOX"],
        commercialRights: "INTERNAL_ONLY",
      },
      toolSpec: {
        invocationMode: "SYNC",
        sideEffectLevel: "READ_ONLY",
        inputSchemaDeclared: true,
      },
    };
    expect(validateComponentDefinition(duplicateModes).ok).toBe(false);

    const unsafeCapabilityClaim = {
      ...baseFields(),
      componentType: "Tool",
      capabilityContract: {
        declaredCapabilities: ["tool.read", "tool.read"],
        requiredCapabilities: [],
        restrictedSystemClaimsForbidden: false,
        ioSchemaDeclared: true,
        declaredDependencyRefs: [],
      },
      toolSpec: {
        invocationMode: "ASYNC",
        sideEffectLevel: "MUTATING",
        inputSchemaDeclared: true,
      },
    };
    expect(validateComponentDefinition(unsafeCapabilityClaim).ok).toBe(false);
  });
});
