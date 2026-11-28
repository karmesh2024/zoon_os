/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Control Plane Contracts Layer
 *
 * تحويل نماذج النطاق (Domain Models) إلى عقود بروتوكولية رسمية (Protocol Contracts)
 * تحكم الانتقالات بين الحالات (State Machines) وتنظم التفويض بين الطبقات:
 *   1. Developer Protocol Contracts (Registration, Activation)
 *   2. Commercial & Entitlement Contracts (License Issuance, Suspension)
 *   3. Product & Artifact Contracts (Registration, Publishing, Revocation)
 *   4. Customer & Deployment Contracts (Org Onboarding, Node Binding)
 *   5. Governance & Integration Contracts (Business Approval, Connection Approval)
 *   6. Sovereign Runtime Authorization Protocol (Runtime Ticket)
 *
 * الحدود الدستورية:
 *   [H-1] Control Plane Only — لا بيانات أعمال العميل ولا كود Workspace المطور.
 *   [H-2] 4-Layer Enforcement: License → Entitlement → Policy → Runtime.
 *   [H-4] 1 Customer Org → N Deployment Nodes.
 *   [H-7] Developer Suspension ≠ Customer Production Kill.
 *
 * File Path: src/core/mother-core/control-plane-contracts.ts
 */

import { z } from 'zod';

const SemVerSchema = z.string().regex(/^\d+\.\d+\.\d+$/, { message: 'Must be SemVer x.y.z' });

// ═══════════════════════════════════════════════════════════════════════
// 1. DEVELOPER LIFECYCLE CONTRACTS
// ═══════════════════════════════════════════════════════════════════════

export const DeveloperRegistrationContractSchema = z.object({
  contract_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  company_legal_name: z.string().min(2).max(255),
  commercial_registration_no: z.string().optional(),
  country_code: z.string().length(2).default('SA'),
  public_signing_key_ed25519: z.string().min(44),
  initial_plan_tier: z.enum(['FREE', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'LIFETIME']),
  developer_email_hash: z.string().min(32),
  submitted_at: z.string().datetime(),
}).strict();
export type DeveloperRegistrationContract = z.infer<typeof DeveloperRegistrationContractSchema>;

export const DeveloperActivationContractSchema = z.object({
  activation_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  company_id: z.string().uuid(),
  license_id: z.string().uuid(),
  device_public_key: z.string().min(44),
  device_fingerprint: z.string().min(32),
  activation_status: z.enum(['ACTIVATED', 'REJECTED', 'SUSPENDED']),
  activated_at: z.string().datetime(),
  sovereign_signature: z.string().min(44),
}).strict();
export type DeveloperActivationContract = z.infer<typeof DeveloperActivationContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 2. COMMERCIAL & ENTITLEMENT CONTRACTS
// ═══════════════════════════════════════════════════════════════════════

export const DeveloperLicenseIssuanceContractSchema = z.object({
  issuance_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  license_id: z.string().uuid(),
  company_id: z.string().uuid(),
  plan_tier: z.enum(['FREE', 'TRIAL', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'LIFETIME', 'ACADEMIC']),
  license_mode: z.enum(['SUBSCRIPTION', 'ANNUAL', 'LIFETIME', 'TRIAL', 'ACADEMIC']),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  max_installations: z.number().int().positive(),
  max_customer_deployments: z.number().int().nonnegative(),
  sovereign_signature: z.string().min(44),
}).strict().refine(
  (data) => {
    if (data.license_mode === 'LIFETIME') return data.expires_at === null;
    if (data.license_mode !== 'ACADEMIC') return data.expires_at !== null;
    return true;
  },
  { message: 'LIFETIME requires expires_at = null; SUBSCRIPTION/ANNUAL require expires_at datetime' },
);
export type DeveloperLicenseIssuanceContract = z.infer<typeof DeveloperLicenseIssuanceContractSchema>;

export const EntitlementGrantContractSchema = z.object({
  grant_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  license_id: z.string().uuid(),
  target_type: z.enum(['DEVELOPER', 'CUSTOMER_NODE']),
  target_id: z.string().uuid(),
  granted_capabilities: z.array(z.string()),
  quota_limits: z.record(z.string(), z.number().int().nonnegative()),
  granted_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  sovereign_signature: z.string().min(44),
}).strict();
export type EntitlementGrantContract = z.infer<typeof EntitlementGrantContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 3. PRODUCT & ARTIFACT CONTRACTS
// ═══════════════════════════════════════════════════════════════════════

export const ProductRegistrationContractSchema = z.object({
  registration_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  product_id: z.string().uuid(),
  publisher_company_id: z.string().uuid(),
  product_name: z.string().min(2).max(100),
  product_urn: z.string().regex(/^zoon:[a-z-]+:[a-z0-9-]+$/),
  category: z.enum(['PROCUREMENT', 'FINANCE', 'HR', 'SUPPLY_CHAIN', 'LEGAL', 'CUSTOMER_SERVICE', 'ANALYTICS', 'INTEGRATION', 'CUSTOM']),
  certification_level: z.enum(['COMMUNITY', 'VERIFIED', 'CERTIFIED', 'ENTERPRISE_CERTIFIED']),
  registered_at: z.string().datetime(),
  sovereign_signature: z.string().min(44),
}).strict();
export type ProductRegistrationContract = z.infer<typeof ProductRegistrationContractSchema>;

export const SignedArtifactPublishingContractSchema = z.object({
  publishing_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  artifact_id: z.string().uuid(),
  product_id: z.string().uuid(),
  publisher_company_id: z.string().uuid(),
  artifact_type: z.enum(['AGENT', 'WORKFLOW', 'SWARM', 'SKILL', 'TOOL', 'CAPABILITY_PACK', 'CONNECTOR', 'BUSINESS_SOLUTION']),
  artifact_urn: z.string().regex(/^zoon:[a-z-]+:[a-z0-9-]+:v\d+\.\d+\.\d+$/),
  version: SemVerSchema,
  content_sha256: z.string().length(64),
  manifest_sha256: z.string().length(64),
  developer_signature: z.string().min(44),
  mother_core_certification: z.string().min(44),
  published_at: z.string().datetime(),
}).strict();
export type SignedArtifactPublishingContract = z.infer<typeof SignedArtifactPublishingContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 4. CUSTOMER & DEPLOYMENT CONTRACTS
// ═══════════════════════════════════════════════════════════════════════

export const CustomerRegistrationContractSchema = z.object({
  registration_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  customer_org_id: z.string().uuid(),
  org_reference: z.string().regex(/^cust_org_[a-zA-Z0-9_-]+$/),
  organization_type: z.enum(['ENTERPRISE', 'GOVERNMENT', 'SMB', 'STARTUP']),
  status: z.enum(['ACTIVE', 'TRIAL', 'GRACE_PERIOD', 'SUSPENDED', 'EXPIRED']),
  registered_at: z.string().datetime(),
}).strict();
export type CustomerRegistrationContract = z.infer<typeof CustomerRegistrationContractSchema>;

export const DeploymentNodeRegistrationContractSchema = z.object({
  binding_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  deployment_id: z.string().uuid(),
  customer_org_id: z.string().uuid(), // FK to Customer Org
  deployment_name: z.string().min(1).max(100),
  environment: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX', 'DEVELOPMENT']),
  artifact_id: z.string().uuid(),
  installed_version: SemVerSchema,
  developer_license_dependency: z.literal('INDEPENDENT'), // [H-7] Always Independent
  mother_core_signature: z.string().min(44),
  bound_at: z.string().datetime(),
}).strict();
export type DeploymentNodeRegistrationContract = z.infer<typeof DeploymentNodeRegistrationContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 5. GOVERNANCE & INTEGRATION APPROVAL CONTRACTS
// ═══════════════════════════════════════════════════════════════════════

export const BusinessRequirementApprovalContractSchema = z.object({
  approval_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  customer_org_id: z.string().uuid(),
  business_domain: z.string().min(2).max(100), // e.g., "Procurement", "Accounts Payable"
  business_need_hash: z.string().length(64), // SHA256 of business requirement text
  approved_by_role: z.string().min(2),       // e.g., "CFO", "VP of Supply Chain"
  approved_at: z.string().datetime(),
  status: z.enum(['APPROVED', 'REJECTED', 'REVOKED']),
}).strict();
export type BusinessRequirementApprovalContract = z.infer<typeof BusinessRequirementApprovalContractSchema>;

export const ConnectionApprovalContractSchema = z.object({
  approval_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  customer_org_id: z.string().uuid(),
  connection_id: z.string().uuid(),
  integration_type: z.enum(['REST_API', 'DATABASE_VIEW', 'LOCAL_AGENT', 'SFTP', 'WEBHOOK', 'ODATA']),
  target_system: z.string().min(2),          // e.g., "SAP S/4HANA", "Oracle ERP"
  allowed_scopes: z.array(z.string()),       // e.g., ["purchase_orders:read", "invoices:write"]
  connection_owner_approval_hash: z.string().min(32),
  approved_at: z.string().datetime(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']),
}).strict();
export type ConnectionApprovalContract = z.infer<typeof ConnectionApprovalContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 6. SOVEREIGN RUNTIME AUTHORIZATION PROTOCOL (RUNTIME TICKET)
// ═══════════════════════════════════════════════════════════════════════

export const SovereignRuntimeAuthorizationTicketSchema = z.object({
  ticket_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // تفاوض المحاور الأربعة
  customer_org_id: z.string().uuid(),
  deployment_id: z.string().uuid(),
  business_approval_id: z.string().uuid(),   // Business Plane Approval
  connection_approval_id: z.string().uuid(), // Connect Plane Approval
  artifact_id: z.string().uuid(),            // Signed Artifact
  requested_capability: z.string().min(1),   // Requested execution
  // حالة القرارات
  entitlement_status: z.enum(['GRANTED', 'DENIED']),
  runtime_decision: z.enum(['AUTHORIZED', 'DENIED', 'GRACE_PERIOD_ALLOWED']),
  // توقيع تفويض Mother Core
  sovereign_ticket_signature: z.string().min(44),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
}).strict();
export type SovereignRuntimeAuthorizationTicket = z.infer<typeof SovereignRuntimeAuthorizationTicketSchema>;

// ═══════════════════════════════════════════════════════════════════════
// CONTROL PLANE CONTRACT VALIDATORS
// ═══════════════════════════════════════════════════════════════════════

function validateSchema<T>(schema: z.ZodSchema<T>, input: unknown): { success: boolean; data?: T; error?: string } {
  const res = schema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export const validateDeveloperRegistration = (i: unknown) => validateSchema(DeveloperRegistrationContractSchema, i);
export const validateDeveloperActivation = (i: unknown) => validateSchema(DeveloperActivationContractSchema, i);
export const validateDeveloperLicenseIssuance = (i: unknown) => validateSchema(DeveloperLicenseIssuanceContractSchema, i);
export const validateEntitlementGrant = (i: unknown) => validateSchema(EntitlementGrantContractSchema, i);
export const validateProductRegistration = (i: unknown) => validateSchema(ProductRegistrationContractSchema, i);
export const validateSignedArtifactPublishing = (i: unknown) => validateSchema(SignedArtifactPublishingContractSchema, i);
export const validateCustomerRegistration = (i: unknown) => validateSchema(CustomerRegistrationContractSchema, i);
export const validateDeploymentNodeRegistration = (i: unknown) => validateSchema(DeploymentNodeRegistrationContractSchema, i);
export const validateBusinessRequirementApproval = (i: unknown) => validateSchema(BusinessRequirementApprovalContractSchema, i);
export const validateConnectionApproval = (i: unknown) => validateSchema(ConnectionApprovalContractSchema, i);
export const validateSovereignRuntimeAuthorizationTicket = (i: unknown) => validateSchema(SovereignRuntimeAuthorizationTicketSchema, i);
