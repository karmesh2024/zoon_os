import { z } from "zod";

/**
 * ZOON — Component Registry v1.2 (P1 Pure Domain Contracts)
 *
 * Pure structural contracts for the five canonical component types, component
 * and release identities, component references, rights scope, and capability
 * contracts. Performs no I/O, no cryptographic signing (P2), no database
 * persistence (P3), no transitive dependency closure (P4), and strictly
 * excludes EmployeeReleasePackage (P5).
 */

export const COMPONENT_TYPES = [
  "Agent",
  "Tool",
  "Skill",
  "Workflow",
  "Swarm",
] as const;

export type ComponentType = (typeof COMPONENT_TYPES)[number];

export const ComponentTypeSchema = z.enum(COMPONENT_TYPES);

/**
 * Canonical component_key pattern:
 * - Lowercase ASCII identifier starting with [a-z]
 * - Segments separated by single '.', '-', or '_'
 * - Length 2..120
 */
export const COMPONENT_KEY_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

export const ComponentKeySchema = z
  .string()
  .min(2, "component_key must be at least 2 characters")
  .max(120, "component_key must not exceed 120 characters")
  .regex(
    COMPONENT_KEY_PATTERN,
    "component_key must match lowercase dot/dash/underscore identifier format"
  );

/**
 * Strict SemVer 2.0.0 pattern (major.minor.patch with optional pre-release/build).
 */
export const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export const SemVerSchema = z
  .string()
  .max(64, "version must not exceed 64 characters")
  .regex(SEMVER_PATTERN, "version must be a valid SemVer 2.0.0 string");

export const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

export const Sha256HexSchema = z
  .string()
  .regex(SHA256_HEX_PATTERN, "digest must be a 64-char lowercase hex SHA-256");

export const CAPABILITY_KEY_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z0-9_-]+)+$/;

export const CapabilityKeySchema = z
  .string()
  .min(3)
  .max(120)
  .regex(
    CAPABILITY_KEY_PATTERN,
    "capability key must follow lowercase dotted namespace format"
  );

export const UuidSchema = z.string().uuid();

export const ExecutionModeSchema = z.enum(["SANDBOX", "PRODUCTION"]);
export type ExecutionMode = z.infer<typeof ExecutionModeSchema>;

export const VisibilityScopeSchema = z.enum([
  "PRIVATE_ORG",
  "PLATFORM_INTERNAL",
  "MARKETPLACE_LISTED",
]);
export type VisibilityScope = z.infer<typeof VisibilityScopeSchema>;

export const CommercialRightsSchema = z.enum([
  "INTERNAL_ONLY",
  "LICENSED",
  "OPEN_CATALOG",
]);
export type CommercialRights = z.infer<typeof CommercialRightsSchema>;

/**
 * Unambiguous publisher & component identity (v1.2 §4).
 */
export const ComponentIdentitySchema = z
  .object({
    organizationId: UuidSchema,
    componentType: ComponentTypeSchema,
    componentKey: ComponentKeySchema,
  })
  .strict();

export type ComponentIdentity = z.infer<typeof ComponentIdentitySchema>;

/**
 * Release identity binds an immutable SemVer version to ComponentIdentity.
 */
export const ReleaseIdentitySchema = ComponentIdentitySchema.extend({
  releaseId: UuidSchema.optional(),
  version: SemVerSchema,
}).strict();

export type ReleaseIdentity = z.infer<typeof ReleaseIdentitySchema>;

/**
 * Reference to a pinned component release.
 * Note: `digest` slot is structurally reserved here in P1; cryptographic digest
 * calculation and transitive closure enforcement take place in P2 and P4.
 */
export const ComponentReferenceSchema = z
  .object({
    organizationId: UuidSchema,
    componentType: ComponentTypeSchema,
    componentKey: ComponentKeySchema,
    version: SemVerSchema,
    digest: Sha256HexSchema.optional(),
  })
  .strict();

export type ComponentReference = z.infer<typeof ComponentReferenceSchema>;

export function typedComponentReferenceSchema(expectedType: ComponentType) {
  return ComponentReferenceSchema.refine(
    (ref) => ref.componentType === expectedType,
    {
      message: `Component reference must target componentType '${expectedType}'`,
      path: ["componentType"],
    }
  );
}

/**
 * Distribution & execution rights scope attached to a component release.
 */
export const RightsScopeSchema = z
  .object({
    visibility: VisibilityScopeSchema,
    allowedOrganizationIds: z.array(UuidSchema).default([]),
    executionModes: z.array(ExecutionModeSchema).min(1),
    commercialRights: CommercialRightsSchema,
  })
  .strict()
  .superRefine((scope, ctx) => {
    const uniqueOrgs = new Set(scope.allowedOrganizationIds);
    if (uniqueOrgs.size !== scope.allowedOrganizationIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allowedOrganizationIds"],
        message: "allowedOrganizationIds must not contain duplicate IDs",
      });
    }
    const uniqueModes = new Set(scope.executionModes);
    if (uniqueModes.size !== scope.executionModes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["executionModes"],
        message: "executionModes must not contain duplicate modes",
      });
    }
  });

export type RightsScope = z.infer<typeof RightsScopeSchema>;

/**
 * Structural capability declaration and contract boundary.
 * Runtime capability enforcement happens in P6; P1 validates declaration shape.
 */
export const CapabilityContractSchema = z
  .object({
    declaredCapabilities: z.array(CapabilityKeySchema),
    requiredCapabilities: z.array(CapabilityKeySchema).default([]),
    restrictedSystemClaimsForbidden: z.literal(true),
    ioSchemaDeclared: z.boolean(),
    declaredDependencyRefs: z.array(ComponentReferenceSchema).default([]),
  })
  .strict()
  .superRefine((contract, ctx) => {
    if (new Set(contract.declaredCapabilities).size !== contract.declaredCapabilities.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["declaredCapabilities"],
        message: "declaredCapabilities must not contain duplicates",
      });
    }
    if (new Set(contract.requiredCapabilities).size !== contract.requiredCapabilities.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredCapabilities"],
        message: "requiredCapabilities must not contain duplicates",
      });
    }
  });

export type CapabilityContract = z.infer<typeof CapabilityContractSchema>;

const BaseComponentFields = {
  organizationId: UuidSchema,
  releaseId: UuidSchema.optional(),
  componentKey: ComponentKeySchema,
  version: SemVerSchema,
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().min(1).max(2000),
  rightsScope: RightsScopeSchema,
  capabilityContract: CapabilityContractSchema,
};

export const AgentSpecSchema = z
  .object({
    role: z.string().trim().min(2).max(120),
    instructionsSummary: z.string().trim().min(1).max(4000),
    allowedToolRefs: z.array(typedComponentReferenceSchema("Tool")).default([]),
    allowedSkillRefs: z.array(typedComponentReferenceSchema("Skill")).default([]),
  })
  .strict();

export const ToolSpecSchema = z
  .object({
    invocationMode: z.enum(["SYNC", "ASYNC", "STREAM"]),
    sideEffectLevel: z.enum(["READ_ONLY", "MUTATING"]),
    inputSchemaDeclared: z.literal(true),
  })
  .strict();

export const SkillSpecSchema = z
  .object({
    skillCategory: z.string().trim().min(2).max(80),
    triggerPatterns: z.array(z.string().trim().min(1).max(160)).min(1),
    requiredToolRefs: z.array(typedComponentReferenceSchema("Tool")).default([]),
  })
  .strict();

export const WorkflowSpecSchema = z
  .object({
    executionPattern: z.enum(["SEQUENTIAL", "DAG", "STATE_MACHINE"]),
    stepCount: z.number().int().min(1).max(500),
    referencedComponentRefs: z.array(ComponentReferenceSchema).min(1),
  })
  .strict();

export const SwarmSpecSchema = z
  .object({
    topology: z.enum(["COORDINATOR_WORKERS", "PEER_MESH", "PIPELINE"]),
    participantAgentRefs: z.array(typedComponentReferenceSchema("Agent")).min(1),
  })
  .strict();

export const AgentComponentDefinitionSchema = z
  .object({
    ...BaseComponentFields,
    componentType: z.literal("Agent"),
    agentSpec: AgentSpecSchema,
  })
  .strict();

export const ToolComponentDefinitionSchema = z
  .object({
    ...BaseComponentFields,
    componentType: z.literal("Tool"),
    toolSpec: ToolSpecSchema,
  })
  .strict();

export const SkillComponentDefinitionSchema = z
  .object({
    ...BaseComponentFields,
    componentType: z.literal("Skill"),
    skillSpec: SkillSpecSchema,
  })
  .strict();

export const WorkflowComponentDefinitionSchema = z
  .object({
    ...BaseComponentFields,
    componentType: z.literal("Workflow"),
    workflowSpec: WorkflowSpecSchema,
  })
  .strict();

export const SwarmComponentDefinitionSchema = z
  .object({
    ...BaseComponentFields,
    componentType: z.literal("Swarm"),
    swarmSpec: SwarmSpecSchema,
  })
  .strict();

/**
 * Canonical discriminated union for the five Component Registry v1.2 types.
 * Strictly rejects legacy or out-of-scope types (including EmployeeReleasePackage).
 */
export const ComponentDefinitionSchema = z.discriminatedUnion("componentType", [
  AgentComponentDefinitionSchema,
  ToolComponentDefinitionSchema,
  SkillComponentDefinitionSchema,
  WorkflowComponentDefinitionSchema,
  SwarmComponentDefinitionSchema,
]);

export type ComponentDefinition = z.infer<typeof ComponentDefinitionSchema>;

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
  build: string | null;
}

/**
 * Parses and validates a SemVer 2.0.0 string without performing comparisons or ordering heuristics.
 */
export function parseSemVer(version: string): ParsedSemVer | null {
  const match = SEMVER_PATTERN.exec(version);
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
    build: match[5] ?? null,
  };
}

export function isValidComponentKey(key: string): boolean {
  return ComponentKeySchema.safeParse(key).success;
}

export function extractReleaseIdentity(definition: ComponentDefinition): ReleaseIdentity {
  return {
    organizationId: definition.organizationId,
    componentType: definition.componentType,
    componentKey: definition.componentKey,
    ...(definition.releaseId !== undefined ? { releaseId: definition.releaseId } : {}),
    version: definition.version,
  };
}

export function formatReleaseCompositeKey(identity: ReleaseIdentity): string {
  return `${identity.organizationId}:${identity.componentType}:${identity.componentKey}@${identity.version}`;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; issues: Array<{ path: string; message: string }> };

function mapZodIssues(error: z.ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "$root",
    message: issue.message,
  }));
}

export function validateComponentDefinition(
  input: unknown
): ValidationResult<ComponentDefinition> {
  const parsed = ComponentDefinitionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: mapZodIssues(parsed.error) };
  }
  return { ok: true, data: parsed.data };
}

export function validateComponentReference(
  input: unknown
): ValidationResult<ComponentReference> {
  const parsed = ComponentReferenceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: mapZodIssues(parsed.error) };
  }
  return { ok: true, data: parsed.data };
}
