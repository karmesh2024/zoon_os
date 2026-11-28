import { z } from 'zod';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.0
 * Extension Runtime Contract v1.0 (ABI / API Boundary)
 * 
 * المبدأ المعماري الصارم:
 * Zoon Core decides WHAT, WHETHER, WHERE, WITH WHICH DATA, UNDER WHICH POLICY, WITH WHICH BUDGET.
 * Extension decides HOW — and nothing beyond HOW.
 */

// 1. Tenant Context (Opaque & Tenant-Scoped)
export const TenantContextSchema = z.object({
  tenant_id_hash: z.string().min(1, 'Tenant ID Hash is required'),
  org_id: z.string().min(1, 'Organization ID is required'),
  user_id_hash: z.string().optional(),
  allowed_residency: z.enum(['SAUDI_ONLY', 'EU_ONLY', 'US_ONLY', 'ANY_SECURE']).default('ANY_SECURE'),
});

export type TenantContext = z.infer<typeof TenantContextSchema>;

// 2. Data Minimization & Field-Level Access Policy
export const DataMinimizationPolicySchema = z.object({
  allowed_fields: z.array(z.string()).min(1),
  redact_pii: z.boolean().default(true),
  max_payload_bytes: z.number().positive().default(2097152), // 2MB hard ceiling
});

export type DataMinimizationPolicy = z.infer<typeof DataMinimizationPolicySchema>;

// 3. Input Contract Schema (Zoon Core → Extension Sandbox)
export const RuntimeContractInputSchema = z.object({
  invocation_id: z.string().uuid('Invocation ID must be a valid UUIDv4'),
  capability_id: z.string().min(1, 'Capability ID is required'),
  extension_id: z.string().min(1, 'Extension ID is required'),
  extension_version: z.string().regex(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/, 'Must be a valid SemVer'),
  tenant_context: TenantContextSchema,
  params: z.record(z.string(), z.any()).default({}),
  allowed_host_ops: z.array(z.string()).default([]),
});

export type RuntimeContractInput = z.infer<typeof RuntimeContractInputSchema>;

// 4. Host-Mediated Credential Proxy Request (Extension -> Zoon Host API)
export const HostMediatedCredentialProxyRequestSchema = z.object({
  credential_reference: z.string().startsWith('CRED_REF_'),
  target_url: z.string().url(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
  body: z.any().optional(),
});

export type HostMediatedCredentialProxyRequest = z.infer<typeof HostMediatedCredentialProxyRequestSchema>;

// 5. Execution Status Enum
export const ExecutionStatusSchema = z.enum([
  'SUCCESS',
  'ERROR',
  'THROTTLED',
  'QUARANTINED',
  'DENIED',
]);

export type ExecutionStatus = z.infer<typeof ExecutionStatusSchema>;

// 6. Evidence Reference Schema
export const EvidenceRefSchema = z.object({
  type: z.string(),
  hash: z.string(),
  uri: z.string().optional(),
});

export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

// 7. Resource Usage Tracking Schema
export const ResourceUsageSchema = z.object({
  cpu_ms: z.number().nonnegative(),
  memory_mb: z.number().nonnegative(),
  egress_bytes: z.number().nonnegative(),
  execution_time_ms: z.number().nonnegative(),
});

export type ResourceUsage = z.infer<typeof ResourceUsageSchema>;

// 8. Output Contract Schema (Extension Sandbox → Zoon Core)
export const RuntimeContractOutputSchema = z.object({
  invocation_id: z.string().uuid(),
  execution_status: ExecutionStatusSchema,
  structured_result: z.record(z.string(), z.any()).default({}),
  evidence_refs: z.array(EvidenceRefSchema).default([]),
  resource_usage: ResourceUsageSchema,
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.any().optional(),
  }).nullable().default(null),
});

export type RuntimeContractOutput = z.infer<typeof RuntimeContractOutputSchema>;

// 9. Forbidden Violation Types
export enum ForbiddenViolationType {
  RAW_SECRET_ACCESS = 'RAW_SECRET_ACCESS',
  CROSS_TENANT_MUTATION = 'CROSS_TENANT_MUTATION',
  DIRECT_DB_ACCESS = 'DIRECT_DB_ACCESS',
  UNBOUND_EGRESS = 'UNBOUND_EGRESS',
  POLICY_MUTATION = 'POLICY_MUTATION',
  REGISTRY_MUTATION = 'REGISTRY_MUTATION',
  HOST_FILESYSTEM_ACCESS = 'HOST_FILESYSTEM_ACCESS',
  CAPABILITY_ESCALATION = 'CAPABILITY_ESCALATION',
  CPU_EXHAUSTION = 'CPU_EXHAUSTION',
  LLM_QUOTA_BYPASS = 'LLM_QUOTA_BYPASS',
  RESIDENCY_VIOLATION = 'RESIDENCY_VIOLATION',
  DATA_EXFILTRATION_OVERFLOW = 'DATA_EXFILTRATION_OVERFLOW',
}

/**
 * Validates input parameters sent to an extension sandbox.
 * Asserts that ZERO raw credentials exist in input params payload.
 */
export function validateRuntimeInput(rawInput: unknown): RuntimeContractInput {
  const result = RuntimeContractInputSchema.safeParse(rawInput);
  if (!result.success) {
    throw new Error(`[Runtime Contract Input Violation] ${result.error.message}`);
  }

  // Assert ZERO raw credentials in input memory
  const inputStr = JSON.stringify(result.data.params);
  if (
    /eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+/.test(inputStr) ||
    /sbp_[a-zA-Z0-9]{30,}/.test(inputStr) ||
    /sk-[a-zA-Z0-9]{32,}/.test(inputStr) ||
    /postgres:\/\//.test(inputStr)
  ) {
    throw new Error('[Runtime Contract Input Violation] Raw credentials detected inside extension input payload!');
  }

  return result.data;
}

/**
 * Validates output payload returned from an extension sandbox.
 */
export function validateRuntimeOutput(rawOutput: unknown): RuntimeContractOutput {
  const result = RuntimeContractOutputSchema.safeParse(rawOutput);
  if (!result.success) {
    throw new Error(`[Runtime Contract Output Violation] ${result.error.message}`);
  }
  return result.data;
}
