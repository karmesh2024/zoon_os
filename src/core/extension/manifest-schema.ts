import { z } from 'zod';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.3
 * Extension Manifest Schema (`extension.manifest.json`)
 * 
 * المبدأ المعماري الصارم:
 * Manifest is an Immutable, Deterministically Verifiable Contract enforcing Least Privilege.
 */

// 1. Capability Declaration Schema
export const CapabilityDeclarationSchema = z.object({
  capability_id: z.string().min(1, 'Capability ID is required'),
  operation: z.enum(['READ', 'WRITE', 'EXECUTE']),
  fields: z.array(z.string()).default([]),
});

export type CapabilityDeclaration = z.infer<typeof CapabilityDeclarationSchema>;

// 2. Network Declaration Schema
export const NetworkDeclarationSchema = z.object({
  egress: z.boolean().default(false),
  allowed_domains: z.array(z.string()).default([]),
}).refine(
  (data) => {
    // If egress is true, allowed_domains must NOT be empty
    if (data.egress && data.allowed_domains.length === 0) return false;
    // If egress is false, allowed_domains must be empty
    if (!data.egress && data.allowed_domains.length > 0) return false;
    // Disallow wildcard domain egress (* or *.*)
    if (data.allowed_domains.some(d => d === '*' || d === '*.*' || d.startsWith('*'))) return false;
    return true;
  },
  { message: 'Network Egress violation: Wildcard domains (*) or unallowed egress domains forbidden!' }
);

export type NetworkDeclaration = z.infer<typeof NetworkDeclarationSchema>;

// 3. Credentials Declaration Schema
export const CredentialsDeclarationSchema = z.object({
  mode: z.enum(['HOST_MEDIATED', 'NONE']).default('NONE'),
  allowed_references: z.array(z.string().startsWith('CRED_REF_')).default([]),
}).refine(
  (data) => {
    if (data.mode === 'NONE' && data.allowed_references.length > 0) return false;
    return true;
  },
  { message: 'Credentials violation: References provided when mode is NONE' }
);

export type CredentialsDeclaration = z.infer<typeof CredentialsDeclarationSchema>;

// 4. State Declaration Schema
export const StateDeclarationSchema = z.object({
  mode: z.enum(['TENANT_SCOPED_KV', 'NONE']).default('NONE'),
  namespace: z.string().default(''),
});

export type StateDeclaration = z.infer<typeof StateDeclarationSchema>;

// 5. LLM Declaration Schema
export const LLMDeclarationSchema = z.object({
  allowed: z.boolean().default(false),
  max_tokens_per_call: z.number().positive().max(128000).optional(),
});

export type LLMDeclaration = z.infer<typeof LLMDeclarationSchema>;

// 6. Resource Budget Schema
export const ResourceBudgetSchema = z.object({
  max_cpu_ms: z.number().positive().max(10000, 'Max CPU timeout is 10000ms'),
  max_memory_mb: z.number().positive().max(512, 'Max Memory limit is 512MB'),
  max_payload_bytes: z.number().positive().max(2097152, 'Max payload size is 2MB (2097152 bytes)'),
});

export type ResourceBudget = z.infer<typeof ResourceBudgetSchema>;

// 7. Full Extension Manifest Schema
export const ExtensionManifestSchema = z.object({
  contract_version: z.literal('1.0', { message: 'Contract version must be exactly 1.0' }),
  extension_id: z.string().min(1, 'Extension ID is required'),
  version: z.string().regex(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/, 'Version must be valid SemVer (e.g., 1.0.0)'),
  developer_id: z.string().min(1, 'Developer ID is required'),
  capabilities: z.array(CapabilityDeclarationSchema).min(1, 'At least one capability must be declared'),
  network: NetworkDeclarationSchema,
  credentials: CredentialsDeclarationSchema,
  state: StateDeclarationSchema,
  llm: LLMDeclarationSchema,
  resources: ResourceBudgetSchema,
});

export type ExtensionManifest = z.infer<typeof ExtensionManifestSchema>;

/**
 * Validates a raw JSON manifest against the strict Zod schema.
 */
export function validateManifestStructure(rawManifest: unknown): { valid: boolean; manifest?: ExtensionManifest; error?: string } {
  const result = ExtensionManifestSchema.safeParse(rawManifest);
  if (!result.success) {
    const issues = result.error.issues || [];
    const formattedError = issues.length > 0
      ? issues.map(e => `${e.path.join('.')}: ${e.message}`).join(' | ')
      : result.error.message;
    return { valid: false, error: formattedError };
  }
  return { valid: true, manifest: result.data };
}
