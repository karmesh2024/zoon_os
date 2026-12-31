import { z } from "zod";
import {
  CapabilityContractSchema,
  ComponentIdentitySchema,
  ComponentReferenceSchema,
  formatReleaseCompositeKey,
  ReleaseIdentitySchema,
  RightsScopeSchema,
  Sha256HexSchema,
  UuidSchema,
  ValidationResult,
  AgentSpecSchema,
  ToolSpecSchema,
  SkillSpecSchema,
  WorkflowSpecSchema,
  SwarmSpecSchema,
} from "./component-contracts";
import {
  CanonicalDigestResult,
  computeCanonicalSha256,
  serializeCanonicalJsonV12,
} from "./canonical-json";
import { ExecutableMaterialSchema } from "./executable-provenance";

/**
 * ZOON — Component Registry v1.2 (P2 Legal Payload Contract)
 *
 * Represents the complete legal payload whose canonical SHA-256 digest is
 * signed in P2. Explicitly excludes signature/certification envelopes and
 * secrets/private keys.
 *
 * Dependency closure is represented structurally as sealed pinned references
 * (no graph resolution or cycle detection engine — that belongs to P4).
 */

export const COMPONENT_LEGAL_PAYLOAD_FORMAT =
  "ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2" as const;

export const PROHIBITED_LEGAL_PAYLOAD_KEYS = new Set<string>([
  "signature",
  "signatures",
  "signatureBase64",
  "certificationEnvelope",
  "certification_envelope",
  "privateKey",
  "private_key",
  "privateKeyPem",
  "private_key_pem",
  "secretKey",
  "secret_key",
  "apiKey",
  "api_key",
]);

export const PublisherIdentitySchema = z
  .object({
    organizationId: UuidSchema,
    publisherKey: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/, "Invalid publisherKey format"),
    displayName: z.string().trim().min(2).max(160).optional(),
  })
  .strict();

export type PublisherIdentity = z.infer<typeof PublisherIdentitySchema>;

export const ComponentManifestSectionSchema = z.discriminatedUnion("componentType", [
  z
    .object({
      componentType: z.literal("Agent"),
      displayName: z.string().trim().min(2).max(120),
      description: z.string().trim().min(1).max(2000),
      spec: AgentSpecSchema,
    })
    .strict(),
  z
    .object({
      componentType: z.literal("Tool"),
      displayName: z.string().trim().min(2).max(120),
      description: z.string().trim().min(1).max(2000),
      spec: ToolSpecSchema,
    })
    .strict(),
  z
    .object({
      componentType: z.literal("Skill"),
      displayName: z.string().trim().min(2).max(120),
      description: z.string().trim().min(1).max(2000),
      spec: SkillSpecSchema,
    })
    .strict(),
  z
    .object({
      componentType: z.literal("Workflow"),
      displayName: z.string().trim().min(2).max(120),
      description: z.string().trim().min(1).max(2000),
      spec: WorkflowSpecSchema,
    })
    .strict(),
  z
    .object({
      componentType: z.literal("Swarm"),
      displayName: z.string().trim().min(2).max(120),
      description: z.string().trim().min(1).max(2000),
      spec: SwarmSpecSchema,
    })
    .strict(),
]);

export const DependencyClosureRepresentationSchema = z
  .discriminatedUnion("status", [
    z
      .object({
        status: z.literal("EMPTY"),
        pinnedReferences: z.array(ComponentReferenceSchema).max(0),
      })
      .strict(),
    z
      .object({
        status: z.literal("SEALED"),
        closureDigest: Sha256HexSchema,
        pinnedReferences: z.array(ComponentReferenceSchema).min(1),
      })
      .strict(),
  ])
  .superRefine((closure, ctx) => {
    if (closure.status !== "SEALED") {
      return;
    }
    const seen = new Set<string>();
    for (let i = 0; i < closure.pinnedReferences.length; i += 1) {
      const ref = closure.pinnedReferences[i];
      if (!ref.digest) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pinnedReferences", i, "digest"],
          message: "SEALED dependencyClosure requires a SHA-256 digest on every pinned reference",
        });
      }
      const key = formatReleaseCompositeKey(ref);
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pinnedReferences", i],
          message: `Duplicate pinned reference '${key}' in dependencyClosure`,
        });
      }
      seen.add(key);
    }
  });

export type DependencyClosureRepresentation = z.infer<
  typeof DependencyClosureRepresentationSchema
>;

function findProhibitedKeys(
  value: unknown,
  path: string,
  found: string[]
): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      findProhibitedKeys(value[i], `${path}[${i}]`, found);
    }
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (PROHIBITED_LEGAL_PAYLOAD_KEYS.has(k)) {
      found.push(`${path}.${k}`);
    }
    findProhibitedKeys(v, `${path}.${k}`, found);
  }
}

export const ComponentLegalPayloadSchema = z
  .object({
    payloadFormat: z.literal(COMPONENT_LEGAL_PAYLOAD_FORMAT),
    componentIdentity: ComponentIdentitySchema,
    releaseIdentity: ReleaseIdentitySchema,
    publisherIdentity: PublisherIdentitySchema,
    manifest: ComponentManifestSectionSchema,
    content: z.record(z.string(), z.unknown()),
    capabilityContract: CapabilityContractSchema,
    dependencyClosure: DependencyClosureRepresentationSchema,
    executableMaterial: ExecutableMaterialSchema,
    rightsScope: RightsScopeSchema,
  })
  .strict()
  .superRefine((payload, ctx) => {
    const ci = payload.componentIdentity;
    const ri = payload.releaseIdentity;
    const pi = payload.publisherIdentity;

    if (
      ci.organizationId !== ri.organizationId ||
      ci.componentType !== ri.componentType ||
      ci.componentKey !== ri.componentKey
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["releaseIdentity"],
        message: "releaseIdentity must match componentIdentity exactly",
      });
    }

    if (pi.organizationId !== ci.organizationId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["publisherIdentity", "organizationId"],
        message: "publisherIdentity.organizationId must match componentIdentity.organizationId",
      });
    }

    if (payload.manifest.componentType !== ci.componentType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["manifest", "componentType"],
        message: "manifest.componentType must match componentIdentity.componentType",
      });
    }

    const prohibited: string[] = [];
    findProhibitedKeys(payload.content, "content", prohibited);
    for (const p of prohibited) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [p],
        message: `Prohibited signature or secret field '${p}' must not enter legal payload digest`,
      });
    }
  });

export type ComponentLegalPayload = z.infer<typeof ComponentLegalPayloadSchema>;

function sanitizeKnownOptionalFields(
  payload: ComponentLegalPayload
): ComponentLegalPayload {
  const cleanRef = <T extends { digest?: string }>(ref: T): T => {
    if (ref.digest === undefined) {
      const copy = { ...ref };
      delete copy.digest;
      return copy;
    }
    return ref;
  };

  const releaseIdentity = { ...payload.releaseIdentity };
  if (releaseIdentity.releaseId === undefined) delete releaseIdentity.releaseId;

  const publisherIdentity = { ...payload.publisherIdentity };
  if (publisherIdentity.displayName === undefined) delete publisherIdentity.displayName;

  const capabilityContract = {
    ...payload.capabilityContract,
    declaredDependencyRefs: payload.capabilityContract.declaredDependencyRefs.map(cleanRef),
  };

  const dependencyClosure =
    payload.dependencyClosure.status === "SEALED"
      ? {
          ...payload.dependencyClosure,
          pinnedReferences: payload.dependencyClosure.pinnedReferences.map(cleanRef),
        }
      : { ...payload.dependencyClosure };

  let manifest = payload.manifest;
  if (manifest.componentType === "Agent") {
    manifest = {
      ...manifest,
      spec: {
        ...manifest.spec,
        allowedToolRefs: manifest.spec.allowedToolRefs.map(cleanRef),
        allowedSkillRefs: manifest.spec.allowedSkillRefs.map(cleanRef),
      },
    };
  } else if (manifest.componentType === "Skill") {
    manifest = {
      ...manifest,
      spec: {
        ...manifest.spec,
        requiredToolRefs: manifest.spec.requiredToolRefs.map(cleanRef),
      },
    };
  } else if (manifest.componentType === "Workflow") {
    manifest = {
      ...manifest,
      spec: {
        ...manifest.spec,
        referencedComponentRefs: manifest.spec.referencedComponentRefs.map(cleanRef),
      },
    };
  } else if (manifest.componentType === "Swarm") {
    manifest = {
      ...manifest,
      spec: {
        ...manifest.spec,
        participantAgentRefs: manifest.spec.participantAgentRefs.map(cleanRef),
      },
    };
  }

  let executableMaterial = payload.executableMaterial;
  if (executableMaterial.mode === "EXECUTABLE") {
    const toolchainIdentity = { ...executableMaterial.toolchainIdentity };
    if (toolchainIdentity.digest === undefined) delete toolchainIdentity.digest;

    const provenanceAttestation = { ...executableMaterial.provenanceAttestation };
    if (provenanceAttestation.statementRef === undefined) {
      delete provenanceAttestation.statementRef;
    }

    const buildDependencyReferences = executableMaterial.buildDependencyReferences.map((dep) => {
      const nextDep = { ...dep };
      if (nextDep.componentRef === undefined) {
        delete nextDep.componentRef;
      } else {
        nextDep.componentRef = cleanRef(nextDep.componentRef);
      }
      return nextDep;
    });

    executableMaterial = {
      ...executableMaterial,
      toolchainIdentity,
      buildDependencyReferences,
      provenanceAttestation,
    };
  }

  // `payload.content` is intentionally NOT stripped so explicit `undefined`
  // or sparse arrays inside legal content fail canonicalization explicitly.
  return {
    ...payload,
    releaseIdentity,
    publisherIdentity,
    manifest,
    capabilityContract,
    dependencyClosure,
    executableMaterial,
  };
}

/**
 * Validates the legal payload contract structurally and semantically, then
 * verifies its content can be strictly canonicalized.
 */
export function validateComponentLegalPayload(
  input: unknown
): ValidationResult<ComponentLegalPayload> {
  if (input && typeof input === "object") {
    const topProhibited: string[] = [];
    for (const key of Object.keys(input as Record<string, unknown>)) {
      if (PROHIBITED_LEGAL_PAYLOAD_KEYS.has(key)) {
        topProhibited.push(key);
      }
    }
    if (topProhibited.length > 0) {
      return {
        ok: false,
        issues: topProhibited.map((key) => ({
          path: key,
          message: `Prohibited signature or secret field '${key}' is excluded from legal payload`,
        })),
      };
    }
  }

  const parsed = ComponentLegalPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join(".") || "$root",
        message: issue.message,
      })),
    };
  }

  const clean = sanitizeKnownOptionalFields(structuredClone(parsed.data));
  try {
    serializeCanonicalJsonV12(clean);
  } catch (err) {
    return {
      ok: false,
      issues: [
        {
          path: "$canonical",
          message: err instanceof Error ? err.message : "Failed to canonicalize legal payload",
        },
      ],
    };
  }

  return { ok: true, data: clean };
}

/**
 * Serializes a validated ComponentLegalPayload into its single canonical UTF-8 JSON form.
 */
export function canonicalizeComponentLegalPayload(payloadInput: unknown): string {
  const validated = validateComponentLegalPayload(payloadInput);
  if (!validated.ok) {
    throw new Error(
      `LEGAL_PAYLOAD_INVALID: ${validated.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`
    );
  }
  return serializeCanonicalJsonV12(validated.data);
}

/**
 * Computes the deterministic SHA-256 digest of the complete canonical legal payload.
 * Excludes signatures, timestamps, UUIDs, and randomness.
 */
export function computeComponentLegalDigest(
  payloadInput: unknown
): CanonicalDigestResult {
  const validated = validateComponentLegalPayload(payloadInput);
  if (!validated.ok) {
    throw new Error(
      `LEGAL_PAYLOAD_INVALID: ${validated.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`
    );
  }
  return computeCanonicalSha256(validated.data);
}
