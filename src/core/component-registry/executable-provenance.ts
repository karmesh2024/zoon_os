import { z } from "zod";
import {
  ComponentReferenceSchema,
  Sha256HexSchema,
  ValidationResult,
} from "./component-contracts";

/**
 * ZOON — Component Registry v1.2 (P2 Executable Material & Provenance Contracts)
 *
 * Pure structural contracts representing either:
 * 1. `NOT_APPLICABLE`: declarative components with an explicit justification.
 * 2. `EXECUTABLE`: built/packaged components with complete provenance metadata
 *    (`sourceDigest`, `artifactDigest`, `builderIdentity`, `toolchainIdentity`,
 *    `buildDependencyReferences`, `provenanceAttestation`) and digest consistency
 *    enforcement.
 *
 * Does not implement any build system, CI pipeline, or artifact compiler.
 */

export const BuilderIdentitySchema = z
  .object({
    builderId: z.string().trim().min(2).max(160),
    builderType: z.enum(["DEVELOPER_WORKSTATION", "CI_RUNNER", "SOVEREIGN_BUILD_SERVICE"]),
    trustDomain: z.string().trim().min(2).max(120),
  })
  .strict();

export type BuilderIdentity = z.infer<typeof BuilderIdentitySchema>;

export const ToolchainIdentitySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    version: z.string().trim().min(1).max(64),
    digest: Sha256HexSchema.optional(),
  })
  .strict();

export type ToolchainIdentity = z.infer<typeof ToolchainIdentitySchema>;

export const BuildDependencyReferenceSchema = z
  .object({
    referenceKind: z.enum(["COMPONENT_RELEASE", "TOOLCHAIN_PACKAGE", "EXTERNAL_LOCKED_DEPENDENCY"]),
    identifier: z.string().trim().min(2).max(200),
    version: z.string().trim().min(1).max(64),
    digest: Sha256HexSchema,
    componentRef: ComponentReferenceSchema.optional(),
  })
  .strict()
  .superRefine((dep, ctx) => {
    if (dep.referenceKind === "COMPONENT_RELEASE") {
      if (!dep.componentRef) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentRef"],
          message: "COMPONENT_RELEASE build dependency requires componentRef",
        });
      } else if (!dep.componentRef.digest) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["componentRef", "digest"],
          message: "COMPONENT_RELEASE build dependency componentRef must pin digest",
        });
      } else if (dep.componentRef.digest !== dep.digest) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["digest"],
          message: "build dependency digest must match pinned componentRef.digest",
        });
      }
    }
  });

export type BuildDependencyReference = z.infer<typeof BuildDependencyReferenceSchema>;

export const ProvenanceAttestationSchema = z
  .object({
    format: z.enum(["SLSA_V1", "ZOON_PROVENANCE_V1", "IN_TOTO_V1"]),
    issuer: z.string().trim().min(2).max(160),
    subjectDigest: Sha256HexSchema,
    issuedAt: z.string().datetime({ offset: true }),
    attestationDigest: Sha256HexSchema,
    statementRef: z.string().trim().min(2).max(240).optional(),
  })
  .strict();

export type ProvenanceAttestation = z.infer<typeof ProvenanceAttestationSchema>;

export const ExecutableMaterialNotApplicableSchema = z
  .object({
    mode: z.literal("NOT_APPLICABLE"),
    componentNature: z.literal("DECLARATIVE"),
    justification: z.string().trim().min(10).max(500),
  })
  .strict();

export const ExecutableMaterialPresentSchema = z
  .object({
    mode: z.literal("EXECUTABLE"),
    sourceDigest: Sha256HexSchema,
    artifactDigest: Sha256HexSchema,
    builderIdentity: BuilderIdentitySchema,
    toolchainIdentity: ToolchainIdentitySchema,
    buildDependencyReferences: z.array(BuildDependencyReferenceSchema),
    provenanceAttestation: ProvenanceAttestationSchema,
  })
  .strict()
  .superRefine((material, ctx) => {
    if (material.provenanceAttestation.subjectDigest !== material.artifactDigest) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["provenanceAttestation", "subjectDigest"],
        message: "provenanceAttestation.subjectDigest must equal artifactDigest",
      });
    }

    const seenDeps = new Set<string>();
    for (let i = 0; i < material.buildDependencyReferences.length; i += 1) {
      const dep = material.buildDependencyReferences[i];
      const key = `${dep.referenceKind}:${dep.identifier}@${dep.version}`;
      if (seenDeps.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["buildDependencyReferences", i],
          message: `Duplicate build dependency reference '${key}'`,
        });
      }
      seenDeps.add(key);
    }
  });

export const ExecutableMaterialSchema = z.discriminatedUnion("mode", [
  ExecutableMaterialNotApplicableSchema,
  ExecutableMaterialPresentSchema,
]);

export type ExecutableMaterial = z.infer<typeof ExecutableMaterialSchema>;

export function validateExecutableMaterial(
  input: unknown
): ValidationResult<ExecutableMaterial> {
  const parsed = ExecutableMaterialSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join(".") || "$root",
        message: issue.message,
      })),
    };
  }
  return { ok: true, data: structuredClone(parsed.data) };
}
