/**
 * Zoon Enterprise OS — Phase M3.0 Trust Contract Freeze
 * Immutable Constitutional Contracts for Artifact Trust & Capability Supply Chain
 *
 * File Path: src/core/mother-core/artifact-trust-contracts.ts
 *
 * CONSTITUTIONAL DECLARATIONS:
 * 1. M3.0 does not implement artifact trust. M3.0 defines the immutable constitutional contracts
 *    upon which artifact trust will be implemented.
 * 2. Canonical JSON is the content identity. SHA-256 identifies the content.
 *    Ed25519 proves trusted issuance. ZIP distributes. Registry governs lifecycle.
 *    Runtime verifies before execution.
 * 3. Separation of Trust Lifecycle:
 *    Developer Identity ≠ Developer License ≠ Developer Entitlement ≠
 *    Artifact Identity ≠ Artifact Certification ≠ Artifact Revocation ≠
 *    Customer Authorization ≠ Runtime Execution
 * 4. Signer Authority Rule:
 *    `signer_authority` MUST be 'ZOON_CERTIFICATION_AUTHORITY'. Developer identity does NOT
 *    issue Zoon Certification signatures.
 * 5. Strictly Forbidden in Artifact Payload:
 *    `customer_id`, `tenant_id`, `connection_id`, `credential_ref`, `api_key`, `db_password`,
 *    or any customer runtime credentials.
 */

import { z } from 'zod';

// ── PROHIBITED CUSTOMER KEYS LIST ───────────────────────────────────
export const PROHIBITED_CUSTOMER_KEYS = [
  'customer_id',
  'tenant_id',
  'connection_id',
  'credential_ref',
  'api_key',
  'db_password',
  'customer_secret',
  'auth_token',
] as const;

export type ProhibitedCustomerKey = typeof PROHIBITED_CUSTOMER_KEYS[number];

// ── CONTRACT 1: ARTIFACT IDENTITY ──────────────────────────────────
export const ArtifactTypeSchema = z.enum([
  'AGENT',
  'WORKFLOW',
  'CONNECTOR',
  'CAPABILITY_PACK',
]);
export type ArtifactType = z.infer<typeof ArtifactTypeSchema>;

export const ArtifactIdentitySchema = z.object({
  artifact_id: z.string().min(1), // URN format, e.g., "urn:zoon:artifact:agent:sales-bot"
  version: z.string().regex(/^\d+\.\d+\.\d+$/), // SemVer string
  content_digest: z.string().length(64), // SHA-256 digest of Canonical JSON
  artifact_type: ArtifactTypeSchema,
  title: z.string().min(1),
  description: z.string().optional(),
}).strict();

export type ArtifactIdentity = z.infer<typeof ArtifactIdentitySchema>;

// ── CONTRACT 2: ARTIFACT CONTENT (CANONICAL DEFINITION) ─────────────
export const AbstractDataRequirementSchema = z.object({
  capability_urn: z.string().min(1), // Abstract requirement, e.g., "supplier.read"
  required_permissions: z.array(z.string()),
  is_optional: z.boolean().default(false),
}).strict();

export type AbstractDataRequirement = z.infer<typeof AbstractDataRequirementSchema>;

export const ArtifactContentSchema = z.object({
  agents: z.array(
    z.object({
      agent_id: z.string().min(1),
      agent_name: z.string().min(1),
      agent_role: z.string().min(1),
      system_prompt: z.string(),
      version: z.string().regex(/^\d+\.\d+\.\d+$/),
      tools: z.array(z.string()).default([]),
    })
  ).default([]),
  workflows: z.array(
    z.object({
      workflow_id: z.string().min(1),
      workflow_name: z.string().min(1),
      nodes: z.array(z.record(z.string(), z.unknown())),
      edges: z.array(z.record(z.string(), z.unknown())),
      version: z.string().regex(/^\d+\.\d+\.\d+$/),
    })
  ).default([]),
  swarms: z.array(
    z.object({
      swarm_id: z.string().min(1),
      swarm_name: z.string().min(1),
      topology_type: z.enum(['HIERARCHIAL', 'SEQUENTIAL', 'CONSENSUS_NETWORK', 'HUB_SPOKE']),
      agent_ids: z.array(z.string()),
      governance_rules: z.record(z.string(), z.unknown()),
    })
  ).default([]),
  skills: z.array(
    z.object({
      skill_id: z.string().min(1),
      skill_name: z.string().min(1),
      instructions: z.string(),
    })
  ).default([]),
  tools: z.array(
    z.object({
      tool_id: z.string().min(1),
      tool_name: z.string().min(1),
      parameters_schema: z.record(z.string(), z.unknown()),
    })
  ).default([]),
  policies: z.array(
    z.object({
      policy_id: z.string().min(1),
      policy_type: z.string(),
      rules: z.record(z.string(), z.unknown()),
    })
  ).default([]),
  data_requirements: z.array(AbstractDataRequirementSchema).default([]),
  dependencies: z.array(z.string()).default([]),
}).strict();

export type ArtifactContent = z.infer<typeof ArtifactContentSchema>;

// ── CONTRACT 3: ARTIFACT PROVENANCE ─────────────────────────────────
export const ArtifactProvenanceSchema = z.object({
  builder_id: z.string().min(1), // Developer ID
  project_id: z.string().min(1),
  build_id: z.string().uuid(),
  built_at: z.string().datetime(),
  source_revision: z.string().optional(),
  builder_environment: z.string().default('ZOON_DEVELOPER_PLATFORM'),
}).strict();

export type ArtifactProvenance = z.infer<typeof ArtifactProvenanceSchema>;

// ── CONTRACT 4: ARTIFACT SIGNATURE ──────────────────────────────────
export const ArtifactSignatureSchema = z.object({
  algorithm: z.literal('Ed25519'),
  key_id: z.string().min(1),
  signature: z.string().min(1), // Hex or Base64 signature
  signed_digest: z.string().length(64), // Must match content_digest
  signed_at: z.string().datetime(),
  signer_authority: z.literal('ZOON_CERTIFICATION_AUTHORITY'), // Strictly Zoon Authority
}).strict();

export type ArtifactSignature = z.infer<typeof ArtifactSignatureSchema>;

// ── CONTRACT 5: ARTIFACT CERTIFICATION ──────────────────────────────
export const CertificationStatusSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'VALIDATING',
  'CERTIFIED',
  'REJECTED',
  'REVOKED',
]);
export type CertificationStatus = z.infer<typeof CertificationStatusSchema>;

export const ArtifactCertificationSchema = z.object({
  certification_id: z.string().uuid(),
  artifact_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  content_digest: z.string().length(64),
  status: CertificationStatusSchema,
  issued_at: z.string().datetime().optional(),
  expires_at: z.string().datetime().optional(),
  checks_passed: z.array(z.string()).default([]),
  certification_signature: ArtifactSignatureSchema.optional(),
}).strict();

export type ArtifactCertification = z.infer<typeof ArtifactCertificationSchema>;

// ── CONTRACT 6: ARTIFACT REVOCATION ─────────────────────────────────
export const RevocationStatusSchema = z.enum(['ACTIVE', 'REVOKED']);
export type RevocationStatus = z.infer<typeof RevocationStatusSchema>;

export const ArtifactRevocationSchema = z.object({
  revocation_id: z.string().uuid(),
  artifact_id: z.string().min(1),
  content_digest: z.string().length(64),
  status: RevocationStatusSchema,
  revoked_at: z.string().datetime().optional(),
  revocation_reason: z.string().optional(),
  revoked_by: z.string().optional(),
}).strict();

export type ArtifactRevocation = z.infer<typeof ArtifactRevocationSchema>;

// ── CONTRACT 7: ARTIFACT COMPATIBILITY ──────────────────────────────
export const ArtifactCompatibilitySchema = z.object({
  zoon_core_min_version: z.string().min(1),
  zoon_core_max_version: z.string().optional(),
  supported_runtimes: z.array(z.string()).default(['NODE_V20', 'ZOON_DESKTOP_V1']),
}).strict();

export type ArtifactCompatibility = z.infer<typeof ArtifactCompatibilitySchema>;

// ── CONTRACT 8: ARTIFACT TRUST DECISION ─────────────────────────────
export const TrustDecisionEnumSchema = z.enum(['ALLOW', 'DENY']);
export type TrustDecisionEnum = z.infer<typeof TrustDecisionEnumSchema>;

export const ArtifactTrustDecisionSchema = z.object({
  decision: TrustDecisionEnumSchema,
  authority: z.literal('ZOON_MOTHER_CORE'),
  reason: z.string(),
  evaluated_at: z.string().datetime(),
  checks: z.object({
    signature_valid: z.boolean(),
    digest_matches: z.boolean(),
    certification_valid: z.boolean(),
    not_revoked: z.boolean(),
    customer_entitlement_valid: z.boolean(),
    no_customer_credentials_leaked: z.boolean(),
  }),
}).strict();

export type ArtifactTrustDecision = z.infer<typeof ArtifactTrustDecisionSchema>;

// ── CONTRACT 9: ARTIFACT DENY EVIDENCE ──────────────────────────────
export const ArtifactDenyEvidenceSchema = z.object({
  decision: z.literal('DENY'),
  reason: z.string(),
  authority: z.literal('ZOON_MOTHER_CORE'),
  execution_started: z.literal(false),
  credential_issued: z.literal(false),
  audit_evidence: z.literal(true),
  evaluated_at: z.string().datetime(),
  failed_check: z.string(),
}).strict();

export type ArtifactDenyEvidence = z.infer<typeof ArtifactDenyEvidenceSchema>;

// ── CONTRACT 10: ZOON ARTIFACT MANIFEST ─────────────────────────────
export const ZoonArtifactManifestSchema = z.object({
  manifest_version: z.literal('3.0'),
  identity: ArtifactIdentitySchema,
  content: ArtifactContentSchema,
  provenance: ArtifactProvenanceSchema,
  compatibility: ArtifactCompatibilitySchema,
  certification: ArtifactCertificationSchema.optional(),
  signature: ArtifactSignatureSchema.optional(),
  revocation: ArtifactRevocationSchema.optional(),
}).strict();

export type ZoonArtifactManifest = z.infer<typeof ZoonArtifactManifestSchema>;

// ── ABSTRACT SIGNING SERVICE INTERFACE ──────────────────────────────
export interface ISigningService {
  signArtifactDigest(contentDigest: string, certificationId: string): Promise<ArtifactSignature>;
  verifyArtifactSignature(signature: ArtifactSignature, contentDigest: string): Promise<boolean>;
}

// ── VALIDATION HELPER FUNCTIONS & PROHIBITED KEYS ENFORCER ─────────

/**
 * Recursively scans an object for prohibited customer credential keys.
 * Returns an array of offending key paths found.
 */
export function detectProhibitedCustomerFields(obj: unknown, currentPath = ''): string[] {
  if (!obj || typeof obj !== 'object') return [];

  const violations: string[] = [];

  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      violations.push(...detectProhibitedCustomerFields(item, `${currentPath}[${idx}]`));
    });
    return violations;
  }

  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const fieldPath = currentPath ? `${currentPath}.${key}` : key;
    
    // Check if key matches prohibited list
    if (PROHIBITED_CUSTOMER_KEYS.includes(key as ProhibitedCustomerKey)) {
      violations.push(fieldPath);
    }

    if (value && typeof value === 'object') {
      violations.push(...detectProhibitedCustomerFields(value, fieldPath));
    }
  }

  return violations;
}

export function validateArtifactIdentity(input: unknown): {
  success: boolean;
  data?: ArtifactIdentity;
  error?: string;
} {
  const res = ArtifactIdentitySchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateArtifactContent(input: unknown): {
  success: boolean;
  data?: ArtifactContent;
  error?: string;
  violations?: string[];
} {
  const violations = detectProhibitedCustomerFields(input);
  if (violations.length > 0) {
    return {
      success: false,
      error: `Prohibited customer credentials detected in artifact content: ${violations.join(', ')}`,
      violations,
    };
  }

  const res = ArtifactContentSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateArtifactSignature(input: unknown): {
  success: boolean;
  data?: ArtifactSignature;
  error?: string;
} {
  const res = ArtifactSignatureSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateZoonArtifactManifest(input: unknown): {
  success: boolean;
  data?: ZoonArtifactManifest;
  error?: string;
  violations?: string[];
} {
  const violations = detectProhibitedCustomerFields(input);
  if (violations.length > 0) {
    return {
      success: false,
      error: `Prohibited customer credentials detected in artifact manifest: ${violations.join(', ')}`,
      violations,
    };
  }

  const res = ZoonArtifactManifestSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}
