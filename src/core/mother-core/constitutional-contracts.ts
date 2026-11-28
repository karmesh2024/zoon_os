/**
 * Zoon Enterprise AI OS v3.1 — Sovereign Constitutional Contracts
 * Powered by Zod Strict Validation Schemas
 *
 * File Path: src/core/mother-core/constitutional-contracts.ts
 */

import { z } from 'zod';

// ── FEATURE KEYS ENUM ──────────────────────────────────────────────
export const FeatureKeySchema = z.enum([
  'AGENT_ENGINE',
  'WORKFLOW_ENGINE',
  'CONNECTOR_SDK',
  'SWARM_GOVERNANCE',
  'MARKETPLACE_PUBLISH',
  'ZOON_MODEL_API',
  'SKILL_STUDIO',
  'EVALUATION_TOOLS',
  'ENTERPRISE_DEPLOY',
  'AUDIT_BROKER',
  'DATA_GOVERNANCE_ENGINE',
]);
export type FeatureKey = z.infer<typeof FeatureKeySchema>;

// ── CONTRACT 1: SOVEREIGN ENTITLEMENT CONTRACT ────────────────────
export const MotherCoreEntitlementContractSchema = z.object({
  contract_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  developer_id: z.string().min(1),
  company_name: z.string().min(1),
  license_status: z.enum(['PENDING', 'ACTIVE', 'GRACE', 'SUSPENDED', 'EXPIRED', 'REVOKED']),
  plan_tier: z.enum(['FREE', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'PARTNER']),
  signed_offline_token: z.string(), // Ed25519 Signed JWT
  token_ttl_hours: z.number().int().min(1).max(2160),
  entitlements: z.array(
    z.object({
      feature_key: FeatureKeySchema,
      is_enabled: z.boolean(),
      quota_limit: z.number().int().positive().optional(),
      quota_used: z.number().int().nonnegative().optional(),
      notes: z.string().optional(),
    })
  ),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  grace_period_days: z.number().int().nonnegative().default(0),
}).strict();

export type MotherCoreEntitlementContract = z.infer<typeof MotherCoreEntitlementContractSchema>;

// ── CONTRACT 2: DEVELOPER PLATFORM CONTRACT ────────────────────────
export const DeveloperPlatformContractSchema = z.object({
  developer_id: z.string().min(1),
  schema_version: z.literal('3.1'),
  developer_type: z.enum([
    'INDIVIDUAL',
    'FREELANCER',
    'STARTUP',
    'SOFTWARE_COMPANY',
    'ENTERPRISE_PARTNER',
  ]),
  // Measured in micro-units (integer math)
  ai_credits_micro: z.number().int().nonnegative(),
  execution_credits: z.number().int().nonnegative(),
  deployment_credits: z.number().int().nonnegative(),
  exported_packages: z.array(
    z.object({
      package_id: z.string().uuid(),
      package_name: z.string().min(1),
      version: z.string().regex(/^\d+\.\d+\.\d+$/), // SemVer
      sha256_hash: z.string().length(64),
      ed25519_signature: z.string().min(1),
      exported_at: z.string().datetime(),
      product_license_ttl_days: z.number().int().positive(),
    })
  ),
}).strict();

export type DeveloperPlatformContract = z.infer<typeof DeveloperPlatformContractSchema>;

// ── CONTRACT 3: PRODUCT MARKETPLACE CONTRACT ────────────────────────
export const ProductMarketplaceContractSchema = z.object({
  asset_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  developer_id: z.string().min(1),
  asset_type: z.enum([
    'AGENT',
    'WORKFLOW',
    'SKILL',
    'CONNECTOR',
    'CAPABILITY',
    'BUSINESS_SOLUTION',
  ]),
  certification_level: z.enum([
    'COMMUNITY',
    'VERIFIED',
    'CERTIFIED',
    'ENTERPRISE_CERTIFIED',
  ]),
  marketplace_status: z.enum([
    'DRAFT',
    'SUBMITTED',
    'SECURITY_REVIEW',
    'CERTIFIED',
    'PUBLISHED',
    'SUSPENDED',
    'DEPRECATED',
    'REVOKED',
  ]),
  pricing_model: z.enum(['FREE', 'ONE_TIME', 'MONTHLY_SUBSCRIPTION', 'USAGE_BASED']),
  // Smallest currency unit (integer math - halalas / cents)
  price_smallest_unit: z.number().int().nonnegative(),
  currency: z.enum(['SAR', 'USD', 'EUR']),
  // Dynamic Config-driven revenue split
  revenue_share_config: z
    .object({
      developer_pct: z.number().min(0).max(100),
      platform_pct: z.number().min(0).max(100),
    })
    .refine((c) => c.developer_pct + c.platform_pct === 100, {
      message: 'Developer percentage and Platform percentage must sum to 100%',
    }),
  refund_policy_days: z.number().int().nonnegative().default(7),
  tax_category: z.string().optional(),
}).strict();

export type ProductMarketplaceContract = z.infer<typeof ProductMarketplaceContractSchema>;

// ── CONTRACT 4: CUSTOMER DEPLOYMENT CONTRACT ────────────────────────
// Strict Telemetry schema - rejects any unexpected PII fields automatically
export const DeploymentTelemetrySchema = z
  .object({
    heartbeat_status: z.enum(['ONLINE', 'OFFLINE', 'DEGRADED']),
    telemetry_health_score: z.number().min(0).max(100),
    active_agents_count: z.number().int().nonnegative(),
    active_workflows_count: z.number().int().nonnegative(),
    error_rate_pct: z.number().min(0).max(100),
  })
  .strict();

export type DeploymentTelemetry = z.infer<typeof DeploymentTelemetrySchema>;

export const CustomerDeploymentContractSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  customer_id: z.string().min(1), // Anonymous Internal ID — No PII
  product_id: z.string().min(1),
  environment: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX']),
  installed_zoon_version: z.string().min(1),
  product_license_expires_at: z.string().datetime(),
  grace_period_days: z.number().int().nonnegative().default(30),
  telemetry: DeploymentTelemetrySchema,
}).strict();

export type CustomerDeploymentContract = z.infer<typeof CustomerDeploymentContractSchema>;

// ── CONTRACT 5: DATA CONTRIBUTION & TRIAL POLICY CONTRACT ────────
export const DataClassSchema = z.enum([
  'SYNTHETIC_DEMO',
  'DEVELOPER_TEST_BENCH',
  'ACADEMY_EVALUATION_TRACE',
  'ANONYMIZED_TELEMETRY',
  'REAL_BUSINESS_PRODUCTION',
]);
export type DataClass = z.infer<typeof DataClassSchema>;

export const AnonymizationLevelSchema = z.enum([
  'NONE',
  'PSEUDONYMIZED',
  'FULL_ANONYMIZATION',
  'DIFFERENTIAL_PRIVACY',
]);
export type AnonymizationLevel = z.infer<typeof AnonymizationLevelSchema>;

export const DataContributionPolicyContractSchema = z.object({
  policy_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  tenant_id: z.string().min(1),
  developer_id: z.string().optional(),
  trial_mode: z.enum(['SYNTHETIC_DEMO', 'DEVELOPER_TEST_DATA', 'REAL_BUSINESS_OPT_IN']),
  allow_academy_evaluation_use: z.boolean().default(false),
  allow_model_fine_tuning: z.boolean().default(false),
  anonymization_level: AnonymizationLevelSchema.default('FULL_ANONYMIZATION'),
  data_retention_days: z.number().int().min(1).max(365).default(30),
  opt_in_timestamp: z.string().datetime().optional(),
  opt_in_business_signer: z.string().optional(),
  opt_in_connection_signer: z.string().optional(),
}).strict();

export type DataContributionPolicyContract = z.infer<typeof DataContributionPolicyContractSchema>;

// ── CONTRACT 6: ARTIFACT LIFECYCLE & PROVENANCE RECORD (V3.2) ──────
export const ArtifactLifecycleStateSchema = z.enum([
  'DRAFT',
  'VALIDATED',
  'BUILT',
  'VERSIONED',
  'SIGNED',
  'PUBLISHED',
]);
export type ArtifactLifecycleState = z.infer<typeof ArtifactLifecycleStateSchema>;

export const DeploymentLifecycleStateSchema = z.enum([
  'INSTALLABLE',
  'INSTALLED',
  'ENABLED',
  'RUNNING',
]);
export type DeploymentLifecycleState = z.infer<typeof DeploymentLifecycleStateSchema>;

export const GovernanceStateSchema = z.enum([
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
  'RETIRED',
]);
export type GovernanceState = z.infer<typeof GovernanceStateSchema>;

export const ModelPolicySchema = z.object({
  mode: z.enum(['gateway', 'direct', 'local']),
  strategy: z.enum(['auto', 'cost_optimized', 'latency_optimized', 'sovereign_local']),
  allowed_providers: z.array(z.string()),
  max_cost_micro_usd: z.number().int().nonnegative().default(1000),
  fallback_allowed: z.boolean().default(true),
}).strict();

export type ModelPolicy = z.infer<typeof ModelPolicySchema>;

export const ArtifactLifecycleRecordSchema = z.object({
  artifact_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  product_id: z.string().min(1),
  developer_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/), // SemVer
  artifact_state: ArtifactLifecycleStateSchema,
  governance_state: GovernanceStateSchema.default('ACTIVE'),
  content_sha256: z.string().length(64),
  manifest_sha256: z.string().length(64),
  developer_signature: z.object({
    algorithm: z.literal('Ed25519'),
    key_id: z.string().min(1),
    signature: z.string().min(1),
  }),
  mother_core_cert: z.object({
    cert_id: z.string().uuid(),
    issued_at: z.string().datetime(),
    signature: z.string().min(1),
  }).optional(),
  model_policy: ModelPolicySchema,
  source_revision: z.string().optional(),
  build_id: z.string().optional(),
  validation_evidence: z.array(z.string()).default([]),
  security_evidence: z.array(z.string()).default([]),
  created_at: z.string().datetime(),
  published_at: z.string().datetime().optional(),
}).strict();

export type ArtifactLifecycleRecord = z.infer<typeof ArtifactLifecycleRecordSchema>;

// ── CONTRACT 7: DEPLOYMENT CERTIFICATE RECORD (V3.2) ───────────────
export const DeploymentCertificateSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  artifact_id: z.string().uuid(),
  customer_id: z.string().min(1), // Anonymous ID — Zero Operational PII
  tenant_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  deployment_state: DeploymentLifecycleStateSchema,
  governance_state: GovernanceStateSchema.default('ACTIVE'),
  installed_at: z.string().datetime(),
  entitlement_id: z.string().uuid(),
  runtime_policy: z.string().min(1),
  mother_core_signature: z.string().min(1),
  expires_at: z.string().datetime().optional(),
}).strict();

export type DeploymentCertificate = z.infer<typeof DeploymentCertificateSchema>;

// ── VALIDATION HELPER FUNCTIONS ─────────────────────────────────────

export function validateEntitlementContract(input: unknown): {
  success: boolean;
  data?: MotherCoreEntitlementContract;
  error?: string;
} {
  const res = MotherCoreEntitlementContractSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateDataContributionPolicy(input: unknown): {
  success: boolean;
  data?: DataContributionPolicyContract;
  error?: string;
} {
  const res = DataContributionPolicyContractSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateCustomerDeploymentContract(input: unknown): {
  success: boolean;
  data?: CustomerDeploymentContract;
  error?: string;
} {
  const res = CustomerDeploymentContractSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateArtifactLifecycleRecord(input: unknown): {
  success: boolean;
  data?: ArtifactLifecycleRecord;
  error?: string;
} {
  const res = ArtifactLifecycleRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateDeploymentCertificate(input: unknown): {
  success: boolean;
  data?: DeploymentCertificate;
  error?: string;
} {
  const res = DeploymentCertificateSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

// ── CONTRACT 8: EXECUTION AUTHORIZATION REQUEST (C4.7 — V3.2) ──────
export const ExecutionAuthorizationRequestSchema = z.object({
  request_id: z.string().uuid(),
  subject_id: z.string().min(1),
  subject_type: z.enum(['DEVELOPER', 'BUSINESS', 'ORGANIZATION', 'DEPLOYMENT', 'USER', 'AGENT']),
  tenant_id: z.string().min(1),
  product_id: z.string().min(1),
  artifact_id: z.string().min(1).optional(),
  deployment_id: z.string().min(1).optional(),
  environment_id: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX', 'LOCAL_DEV']),
  license_id: z.string().min(1),
  entitlement_id: z.string().min(1),
  requested_capability: z.string().min(1),
  requested_action: z.string().min(1),
  resource_scope: z.string().min(1),
  connector_id: z.string().optional(),
  resource_budget: z.object({
    requested_cpu_ms: z.number().int().nonnegative().optional(),
    requested_memory_mb: z.number().int().nonnegative().optional(),
    requested_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
  approval_context: z.object({
    business_approved: z.boolean(),
    connection_authorized: z.boolean(),
  }),
}).strict();

export type ExecutionAuthorizationRequest = z.infer<typeof ExecutionAuthorizationRequestSchema>;

// ── CONTRACT 9: SIGNED ENTITLEMENT SNAPSHOT (C4.7 — V3.2) ──────────
export const PlanLimitsSchema = z.object({
  max_agents: z.number().int().nonnegative(),
  max_workflows: z.number().int().nonnegative(),
  max_swarms: z.number().int().nonnegative(),
  max_executions_per_day: z.number().int().nonnegative(),
  max_cpu_ms_per_call: z.number().int().nonnegative(),
  max_memory_mb: z.number().int().nonnegative(),
  max_tokens_per_call: z.number().int().nonnegative(),
}).strict();

export type PlanLimits = z.infer<typeof PlanLimitsSchema>;

export const SignedEntitlementSnapshotSchema = z.object({
  snapshot_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  subject_id: z.string().min(1),
  license_id: z.string().min(1),
  product_id: z.string().min(1),
  deployment_id: z.string().min(1).optional(),
  plan_tier: z.enum(['FREE', 'TRIAL', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE']),
  license_status: z.enum(['ACTIVE', 'GRACE', 'EXPIRED', 'REVOKED', 'UNKNOWN']),
  capabilities: z.array(z.string()),
  limits: PlanLimitsSchema,
  revocation_version: z.number().int().nonnegative(),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  ed25519_signature: z.string().min(1),
}).strict();

export type SignedEntitlementSnapshot = z.infer<typeof SignedEntitlementSnapshotSchema>;

// ── CONTRACT 10: DYNAMIC USAGE METER LEDGER (C4.7 — V3.2) ──────────
export const UsageMeterLedgerSchema = z.object({
  ledger_id: z.string().uuid(),
  subject_id: z.string().min(1),
  tenant_id: z.string().min(1),
  reset_at: z.string().datetime(),
  executions_count: z.number().int().nonnegative(),
  cpu_ms_consumed: z.number().int().nonnegative(),
  memory_mb_max: z.number().int().nonnegative(),
  tokens_consumed: z.number().int().nonnegative(),
}).strict();

export type UsageMeterLedger = z.infer<typeof UsageMeterLedgerSchema>;

// ── CONTRACT 11: UNIFIED ENTITLEMENT RECORD (C4.7 — V3.2) ─────────
export const EntitlementRecordSchema = z.object({
  entitlement_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  subject_type: z.enum(['DEVELOPER', 'BUSINESS', 'ORGANIZATION', 'DEPLOYMENT', 'USER', 'AGENT']),
  subject_id: z.string().min(1),
  license_id: z.string().min(1),
  product_id: z.string().min(1),
  plan_tier: z.enum(['FREE', 'TRIAL', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE']),
  status: z.enum(['ACTIVE', 'EXPIRED', 'REVOKED', 'GRACE', 'UNKNOWN']),
  capabilities: z.array(z.string()),
  limits: PlanLimitsSchema,
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  revocation_version: z.number().int().nonnegative(),
}).strict();

export type EntitlementRecord = z.infer<typeof EntitlementRecordSchema>;

export function validateExecutionAuthorizationRequest(input: unknown): {
  success: boolean;
  data?: ExecutionAuthorizationRequest;
  error?: string;
} {
  const res = ExecutionAuthorizationRequestSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateSignedEntitlementSnapshot(input: unknown): {
  success: boolean;
  data?: SignedEntitlementSnapshot;
  error?: string;
} {
  const res = SignedEntitlementSnapshotSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

// ── CONTRACT 12: DEVELOPER LICENSE CONTEXT (C4.7-H — V3.2) ─────────
// Represents the Developer's runtime license context used by DeveloperEntitlementGate
// to authorize operations within the Developer Plane before reaching the PDP.
// Constitutional Rule: License ≠ Entitlement ≠ Runtime Enforcement
export const DeveloperDistributionRightsSchema = z.object({
  can_build: z.boolean(),
  can_export: z.boolean(),
  can_publish: z.boolean(),
  can_test_sandbox: z.boolean(),
}).strict();

export type DeveloperDistributionRights = z.infer<typeof DeveloperDistributionRightsSchema>;

export const DeveloperLicenseContextSchema = z.object({
  developer_id: z.string().min(1),
  license_id: z.string().uuid(),
  plan_tier: z.enum(['FREE', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'PARTNER']),
  license_status: z.enum(['ACTIVE', 'GRACE', 'SUSPENDED', 'EXPIRED', 'REVOKED']),
  distribution_rights: DeveloperDistributionRightsSchema,
  expires_at: z.string().datetime(),
  ed25519_signature: z.string().min(1),
}).strict();

export type DeveloperLicenseContext = z.infer<typeof DeveloperLicenseContextSchema>;

export function validateDeveloperLicenseContext(input: unknown): {
  success: boolean;
  data?: DeveloperLicenseContext;
  error?: string;
} {
  const res = DeveloperLicenseContextSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

// ── CONSTITUTIONAL 5-CONTRACT SOVEREIGN CHAIN (PHASE D) ───────────────

// 1. DEVELOPER LICENSE RECORD (Commercial & Legal Identity in Mother Core)
export const DeveloperLicenseRecordSchema = z.object({
  license_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  developer_id: z.string().min(1),
  company_name: z.string().min(1),
  plan_tier: z.enum(['FREE', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'PARTNER']),
  license_status: z.enum(['ACTIVE', 'GRACE', 'SUSPENDED', 'EXPIRED', 'REVOKED']),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  ed25519_signature: z.string().min(1),
}).strict();

export type DeveloperLicenseRecord = z.infer<typeof DeveloperLicenseRecordSchema>;

// 2. DEVELOPER ENTITLEMENT RECORD (Capability Matrix & Resource Quotas)
export const DeveloperEntitlementRecordSchema = z.object({
  entitlement_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  developer_id: z.string().min(1),
  license_id: z.string().uuid(),
  plan_tier: z.enum(['FREE', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'PARTNER']),
  capabilities: z.object({
    can_build_agents: z.boolean(),
    can_build_workflows: z.boolean(),
    can_build_swarms: z.boolean(),
    can_use_marketplace: z.boolean(),
    can_export_artifacts: z.boolean(),
    can_publish_artifacts: z.boolean(),
    can_commercial_distribution: z.boolean(),
    can_use_advanced_models: z.boolean(),
  }),
  quotas: z.object({
    max_agents: z.number().int().positive(),
    max_workflows: z.number().int().positive(),
    max_swarms: z.number().int().positive(),
  }),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  ed25519_signature: z.string().min(1),
}).strict();

export type DeveloperEntitlementRecord = z.infer<typeof DeveloperEntitlementRecordSchema>;

// 3. ARTIFACT LICENSE RECORD (Portable Product License Signed by Mother Core)
export const ArtifactLicenseRecordSchema = z.object({
  artifact_license_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  artifact_id: z.string().uuid(),
  developer_id: z.string().min(1),
  product_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  content_sha256: z.string().length(64),
  developer_signature: z.string().min(1),
  mother_core_cert_signature: z.string().min(1),
  license_type: z.enum(['PROPRIETARY', 'OPEN_SOURCE', 'COMMERCIAL', 'CUSTOMER_BOUND']),
  allowed_deployments: z.number().int().positive(),
  governance_state: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED', 'RETIRED']),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime().optional(),
}).strict();

export type ArtifactLicenseRecord = z.infer<typeof ArtifactLicenseRecordSchema>;

// 4. CUSTOMER DEPLOYMENT RECORD (Customer Instance Authority - Sovereign)
export const CustomerDeploymentRecordSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  customer_id: z.string().min(1), // Anonymous PII-free ID
  tenant_id: z.string().min(1),
  artifact_id: z.string().uuid(),
  artifact_license_id: z.string().uuid(),
  environment: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX']),
  installed_version: z.string().min(1),
  governance_state: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']),
  deployment_expires_at: z.string().datetime(),
  mother_core_signature: z.string().min(1),
}).strict();

export type CustomerDeploymentRecord = z.infer<typeof CustomerDeploymentRecordSchema>;

// 5. RUNTIME AUTHORIZATION RECORD (PDP Grant Signed Enforcement Record)
export const RuntimeAuthorizationRecordSchema = z.object({
  authorization_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  grant_id: z.string().uuid(),
  subject_id: z.string().min(1),
  tenant_id: z.string().min(1),
  requested_capability: z.string().min(1),
  resource_scope: z.string().min(1),
  decision: z.enum(['PERMIT', 'DENY']),
  decision_reason: z.string(),
  resource_budget: z.object({
    requested_cpu_ms: z.number().int().nonnegative().optional(),
    requested_memory_mb: z.number().int().nonnegative().optional(),
    requested_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  pdp_signature: z.string().min(1),
}).strict();

export type RuntimeAuthorizationRecord = z.infer<typeof RuntimeAuthorizationRecordSchema>;

// ── CONSTITUTIONAL 5-CONTRACT VALIDATOR HELPERS ──────────────────────

export function validateDeveloperLicenseRecord(input: unknown): {
  success: boolean;
  data?: DeveloperLicenseRecord;
  error?: string;
} {
  const res = DeveloperLicenseRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateDeveloperEntitlementRecord(input: unknown): {
  success: boolean;
  data?: DeveloperEntitlementRecord;
  error?: string;
} {
  const res = DeveloperEntitlementRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateArtifactLicenseRecord(input: unknown): {
  success: boolean;
  data?: ArtifactLicenseRecord;
  error?: string;
} {
  const res = ArtifactLicenseRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateCustomerDeploymentRecord(input: unknown): {
  success: boolean;
  data?: CustomerDeploymentRecord;
  error?: string;
} {
  const res = CustomerDeploymentRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateRuntimeAuthorizationRecord(input: unknown): {
  success: boolean;
  data?: RuntimeAuthorizationRecord;
  error?: string;
} {
  const res = RuntimeAuthorizationRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}



