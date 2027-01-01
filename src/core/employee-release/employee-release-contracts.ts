import { z } from "zod";
import {
  CapabilityKeySchema,
  COMPONENT_KEY_PATTERN,
  ComponentReferenceSchema,
  ExecutionModeSchema,
  SemVerSchema,
  Sha256HexSchema,
  UuidSchema,
  ValidationResult,
} from "@/core/component-registry";
import {
  DependencyClosureRepresentationSchema,
  PROHIBITED_LEGAL_PAYLOAD_KEYS,
  PublisherIdentitySchema,
} from "@/core/component-registry/p2-index";
import type { IntegrityFailureDiagnostic, UnresolvableReasonCode } from "@/core/component-registry/p3-index";

/**
 * ZOON OS — Employee Release Package Contracts (Developer Domain)
 *
 * Architectural boundary:
 * - `EmployeeReleasePackage` is an independent entity owned by Developer Domain.
 * - It is NOT a 6th component type inside Component Registry.
 * - It composes strictly pinned Component Registry releases
 *   (`organizationId + componentType + componentKey + version + digest`) and
 *   NEVER accepts mutable references such as `latest` or bare component names.
 * - Minimal 3-state release lifecycle (distinct from Component Registry's 7 states):
 *     DRAFT -> VERIFIED -> ISSUED
 *   - No installation or runtime states belong here.
 */

export const EMPLOYEE_RELEASE_PAYLOAD_FORMAT =
  "ZOON_EMPLOYEE_RELEASE_PACKAGE_V1" as const;

export const EMPLOYEE_RELEASE_STATES = ["DRAFT", "VERIFIED", "ISSUED"] as const;
export type EmployeeReleaseState = (typeof EMPLOYEE_RELEASE_STATES)[number];
export const EmployeeReleaseStateSchema = z.enum(EMPLOYEE_RELEASE_STATES);

export const EMPLOYEE_RELEASE_ALLOWED_TRANSITIONS: Readonly<
  Record<EmployeeReleaseState, readonly EmployeeReleaseState[]>
> = {
  DRAFT: ["VERIFIED"],
  VERIFIED: ["ISSUED"],
  ISSUED: [],
};

export const EMPLOYEE_RELEASE_SLOT_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

export const EmployeeKeySchema = z
  .string()
  .trim()
  .min(2, "employeeKey must be at least 2 characters")
  .max(120, "employeeKey must not exceed 120 characters")
  .regex(
    COMPONENT_KEY_PATTERN,
    "employeeKey must match lowercase dot/dash/underscore identifier format"
  );

export const EmployeeProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    roleTitle: z.string().trim().min(2).max(120),
    responsibilitySummary: z.string().trim().min(10).max(2000),
    operatingScope: z.string().trim().min(5).max(1000),
  })
  .strict();

export type EmployeeProfile = z.infer<typeof EmployeeProfileSchema>;

/**
 * Every component binding MUST pin a concrete SemVer version AND SHA-256 digest.
 * Mutable versions like `latest` or `next` are rejected by SemVerSchema + digest requirement.
 */
export const PinnedEmployeeComponentReferenceSchema = ComponentReferenceSchema.extend({
  digest: Sha256HexSchema,
}).strict();

export type PinnedEmployeeComponentReference = z.infer<
  typeof PinnedEmployeeComponentReferenceSchema
>;

export const EmployeeComponentBindingSchema = z
  .object({
    slotKey: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(EMPLOYEE_RELEASE_SLOT_PATTERN, "slotKey must match lowercase identifier format"),
    roleInEmployee: z.string().trim().min(2).max(160),
    componentRef: PinnedEmployeeComponentReferenceSchema,
  })
  .strict();

export type EmployeeComponentBinding = z.infer<typeof EmployeeComponentBindingSchema>;

export const EmployeeCompatibilitySchema = z
  .object({
    minRegistryPayloadFormat: z.literal("ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"),
    requiredExecutionModes: z.array(ExecutionModeSchema).min(1),
    requiredCapabilities: z.array(CapabilityKeySchema).default([]),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((compat, ctx) => {
    if (
      new Set(compat.requiredExecutionModes).size !==
      compat.requiredExecutionModes.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredExecutionModes"],
        message: "requiredExecutionModes must not contain duplicates",
      });
    }
    if (
      new Set(compat.requiredCapabilities).size !==
      compat.requiredCapabilities.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredCapabilities"],
        message: "requiredCapabilities must not contain duplicates",
      });
    }
  });

export type EmployeeCompatibility = z.infer<typeof EmployeeCompatibilitySchema>;

export const EmployeePackageIdentitySchema = z
  .object({
    organizationId: UuidSchema,
    employeeKey: EmployeeKeySchema,
    version: SemVerSchema,
    previousPackageId: UuidSchema.optional(),
    previousPackageVersion: SemVerSchema.optional(),
  })
  .strict()
  .superRefine((id, ctx) => {
    if (
      (id.previousPackageId !== undefined) !==
      (id.previousPackageVersion !== undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["previousPackageId"],
        message:
          "previousPackageId and previousPackageVersion must both be provided or both omitted",
      });
    }
    if (
      id.previousPackageVersion !== undefined &&
      id.previousPackageVersion === id.version
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["version"],
        message: "New package version must differ from previousPackageVersion",
      });
    }
  });

export type EmployeePackageIdentity = z.infer<typeof EmployeePackageIdentitySchema>;

/**
 * Complete canonical legal payload for an EmployeeReleasePackage.
 * Signatures, secrets, and mutable pointers are strictly prohibited inside it.
 */
export const EmployeeReleaseLegalPayloadSchema = z
  .object({
    payloadFormat: z.literal(EMPLOYEE_RELEASE_PAYLOAD_FORMAT),
    packageIdentity: EmployeePackageIdentitySchema,
    publisherIdentity: PublisherIdentitySchema,
    employeeProfile: EmployeeProfileSchema,
    componentBindings: z.array(EmployeeComponentBindingSchema).min(1),
    dependencyClosure: DependencyClosureRepresentationSchema,
    compatibility: EmployeeCompatibilitySchema,
  })
  .strict()
  .superRefine((payload, ctx) => {
    if (
      payload.publisherIdentity.organizationId !==
      payload.packageIdentity.organizationId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["publisherIdentity", "organizationId"],
        message:
          "publisherIdentity.organizationId must match packageIdentity.organizationId",
      });
    }

    const seenSlots = new Set<string>();
    const seenComponentIds = new Map<string, { version: string; digest: string }>();
    for (let i = 0; i < payload.componentBindings.length; i += 1) {
      const binding = payload.componentBindings[i];
      if (seenSlots.has(binding.slotKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentBindings", i, "slotKey"],
          message: `Duplicate slotKey '${binding.slotKey}'`,
        });
      }
      seenSlots.add(binding.slotKey);

      const ref = binding.componentRef;
      const compIdKey = `${ref.organizationId}:${ref.componentType}:${ref.componentKey}`;
      const existing = seenComponentIds.get(compIdKey);
      if (
        existing &&
        (existing.version !== ref.version || existing.digest !== ref.digest)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentBindings", i, "componentRef"],
          message: `Conflicting version or digest for component '${compIdKey}'`,
        });
      }
      seenComponentIds.set(compIdKey, { version: ref.version, digest: ref.digest });
    }
  });

export type EmployeeReleaseLegalPayload = z.infer<
  typeof EmployeeReleaseLegalPayloadSchema
>;

export const EmployeeReleaseDraftInputSchema = z
  .object({
    employeeKey: EmployeeKeySchema,
    version: SemVerSchema,
    publisherKey: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/, "Invalid publisherKey format"),
    publisherDisplayName: z.string().trim().min(2).max(160).optional(),
    previousPackageId: UuidSchema.optional(),
    previousPackageVersion: SemVerSchema.optional(),
    employeeProfile: EmployeeProfileSchema,
    componentBindings: z.array(EmployeeComponentBindingSchema).min(1),
    compatibility: EmployeeCompatibilitySchema,
  })
  .strict();

export type EmployeeReleaseDraftInput = z.infer<typeof EmployeeReleaseDraftInputSchema>;

export interface ComponentBindingVerificationItem {
  readonly slotKey: string;
  readonly referenceKey: string;
  readonly pinnedDigest: string;
  readonly status:
    | "VERIFIED"
    | "UNRESOLVABLE_REFERENCE"
    | "CONTENT_UNAVAILABLE"
    | "DIGEST_MISMATCH"
    | "DEPENDENCY_CLOSURE_FAILED";
  readonly reasonCode?: UnresolvableReasonCode | string;
  readonly diagnosticCategory?: IntegrityFailureDiagnostic["category"];
  readonly message: string;
  readonly resolvedReleaseId?: string;
  readonly resolvedLifecycleState?: string;
  readonly trustLevel?: string | null;
}

export interface EmployeeReleaseVerificationEvidence {
  readonly format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1";
  readonly verifiedAt: string;
  readonly overallStatus: "VERIFIED" | "FAILED";
  readonly bindingResults: readonly ComponentBindingVerificationItem[];
  readonly dependencyClosureDigest: string | null;
  readonly transitiveReferenceCount: number;
  readonly computedPackageDigest: string | null;
}

export function canTransitionEmployeeReleaseState(
  from: EmployeeReleaseState,
  to: EmployeeReleaseState
): boolean {
  return EMPLOYEE_RELEASE_ALLOWED_TRANSITIONS[from].includes(to);
}

export function sanitizeEmployeeReleasePayload(
  payload: EmployeeReleaseLegalPayload
): EmployeeReleaseLegalPayload {
  const packageIdentity = { ...payload.packageIdentity };
  if (packageIdentity.previousPackageId === undefined) {
    delete packageIdentity.previousPackageId;
  }
  if (packageIdentity.previousPackageVersion === undefined) {
    delete packageIdentity.previousPackageVersion;
  }

  const publisherIdentity = { ...payload.publisherIdentity };
  if (publisherIdentity.displayName === undefined) {
    delete publisherIdentity.displayName;
  }

  const compatibility = { ...payload.compatibility };
  if (compatibility.notes === undefined) {
    delete compatibility.notes;
  }

  const sortedBindings = [...payload.componentBindings].sort((a, b) =>
    a.slotKey < b.slotKey ? -1 : a.slotKey > b.slotKey ? 1 : 0
  );

  return {
    ...payload,
    packageIdentity,
    publisherIdentity,
    componentBindings: sortedBindings,
    compatibility,
  };
}

export function validateEmployeeReleaseLegalPayload(
  input: unknown
): ValidationResult<EmployeeReleaseLegalPayload> {
  if (input && typeof input === "object") {
    const prohibitedTop: string[] = [];
    for (const key of Object.keys(input as Record<string, unknown>)) {
      if (PROHIBITED_LEGAL_PAYLOAD_KEYS.has(key)) {
        prohibitedTop.push(key);
      }
    }
    if (prohibitedTop.length > 0) {
      return {
        ok: false,
        issues: prohibitedTop.map((key) => ({
          path: key,
          message: `Prohibited signature or secret field '${key}' must not enter EmployeeReleasePackage legal payload`,
        })),
      };
    }
  }

  const parsed = EmployeeReleaseLegalPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join(".") || "$root",
        message: issue.message,
      })),
    };
  }

  return { ok: true, data: sanitizeEmployeeReleasePayload(structuredClone(parsed.data)) };
}
