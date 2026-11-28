/**
 * Zoon Enterprise AI OS v3.3 — Phase 0.5 Productionization Hardening Contract
 *
 * Purpose: يثبّت القرارات المعمارية السبعة الحرجة قبل بناء أي Production Database
 *          أو Native Desktop Packaging. هذا الملف هو مرجع الحقيقة الوحيد
 *          لقواعد Identiy → License → Entitlement → Installation → Deployment → Enforcement.
 *
 * Constitutional Rules Enforced:
 *   [H-1] Mother Core = Control Plane فقط — لا بيانات Customer أو Developer Workspace.
 *   [H-2] License → Entitlement → Policy → Runtime Enforcement (4-layer enforcement).
 *   [H-3] expires_at يدعم NULL للترخيص مدى الحياة (LIFETIME mode).
 *   [H-4] Customer Organization ≠ Deployment (1 org → many deployments).
 *   [H-5] Developer Installation = Device Identity (مستقل عن License).
 *   [H-6] Developer Desktop = Productized Shell (وليس مجرد Next.js in Tauri).
 *   [H-7] Developer License Suspension ≠ Customer Runtime Kill (منفصلان).
 *
 * File Path: src/core/mother-core/productionization-hardening-contract.ts
 */

import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════
// [H-1] MOTHER CORE BOUNDARY — NO CUSTOMER DATA, NO WORKSPACE DATA
// ═══════════════════════════════════════════════════════════════════════

/**
 * Validates that a given object does NOT contain any keys that represent
 * Customer Business Data or Developer Workspace Data.
 * Mother Core knows WHO is authorized and WHAT they can do —
 * NOT the content of what they built or their customer's operational data.
 */
const FORBIDDEN_CUSTOMER_DATA_KEYS = [
  'business_prompt', 'customer_prompt', 'workflow_content', 'agent_definition',
  'swarm_config', 'skill_code', 'tool_code', 'customer_memory', 'business_transaction',
  'erp_data', 'crm_record', 'employee_record', 'invoice_data', 'procurement_record',
  'workspace_files', 'developer_notes', 'raw_api_key', 'raw_password', 'raw_secret',
] as const;

export function assertMotherCoreBoundary(input: unknown): { allowed: boolean; violationKey?: string } {
  if (typeof input !== 'object' || input === null) return { allowed: true };
  for (const key of FORBIDDEN_CUSTOMER_DATA_KEYS) {
    if (key in (input as Record<string, unknown>)) {
      return { allowed: false, violationKey: key };
    }
  }
  return { allowed: true };
}

// ═══════════════════════════════════════════════════════════════════════
// [H-2] 4-LAYER ENFORCEMENT CHAIN: License → Entitlement → Policy → Runtime
// ═══════════════════════════════════════════════════════════════════════

/** الطبقة 1: License — من هو صاحب الحق التجاري/القانوني؟ */
export const H2_LicenseLayerSchema = z.object({
  license_id: z.string().uuid(),
  holder_id: z.string().min(1),           // developer_id أو customer_org_id
  holder_type: z.enum(['DEVELOPER', 'CUSTOMER_ORG', 'PARTNER']),
  plan_tier: z.enum(['FREE', 'TRIAL', 'FREELANCER', 'PROFESSIONAL', 'ENTERPRISE', 'LIFETIME', 'ACADEMIC']),
  license_status: z.enum(['ACTIVE', 'TRIAL', 'GRACE_PERIOD', 'SUSPENDED', 'REVOKED', 'EXPIRED']),
  issued_at: z.string().datetime(),
  // [H-3] يدعم NULL للـ LIFETIME licenses
  expires_at: z.string().datetime().nullable(),
  license_mode: z.enum(['SUBSCRIPTION', 'ANNUAL', 'LIFETIME', 'TRIAL', 'ACADEMIC']),
  sovereign_signature: z.string().min(1),  // Ed25519 signed by Mother Core Root Key
}).strict();
export type H2_LicenseLayer = z.infer<typeof H2_LicenseLayerSchema>;

/** الطبقة 2: Entitlement — ماذا يسمح له الترخيص أن يفعل؟ */
export const H2_EntitlementLayerSchema = z.object({
  entitlement_id: z.string().uuid(),
  license_id: z.string().uuid(),
  holder_id: z.string().min(1),
  // Developer Entitlements
  developer: z.object({
    'developer.workspace': z.boolean(),
    'developer.agents.build': z.boolean(),
    'developer.workflows.build': z.boolean(),
    'developer.swarms.build': z.boolean(),
    'developer.skills.build': z.boolean(),
    'developer.tools.build': z.boolean(),
    'developer.export': z.boolean(),
    'developer.marketplace.publish': z.boolean(),
    'developer.enterprise.deploy': z.boolean(),
    'developer.byok.models': z.boolean(),
    'developer.evaluation': z.boolean(),
    max_concurrent_builds: z.number().int().nonnegative(),
    monthly_credits: z.number().int().nonnegative(),
  }).optional(),
  // Customer Entitlements
  customer: z.object({
    'customer.run': z.boolean(),
    'customer.procurement': z.boolean(),
    'customer.finance': z.boolean(),
    'customer.hr': z.boolean(),
    max_users: z.number().int().nonnegative(),
    max_concurrent_runs: z.number().int().nonnegative(),
    production_enabled: z.boolean(),
  }).optional(),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  entitlement_signature: z.string().min(1),
}).strict();
export type H2_EntitlementLayer = z.infer<typeof H2_EntitlementLayerSchema>;

/** الطبقة 3: Policy — ما السياسة التي تحكم التنفيذ؟ */
export const H2_PolicyLayerSchema = z.object({
  policy_id: z.string().uuid(),
  entitlement_id: z.string().uuid(),
  grace_period_days: z.number().int().nonnegative(),       // [H-7] لا يوقف Customer Runtime تلقائياً
  grace_period_policy: z.enum(['COMMERCIAL_GRACE', 'SECURITY_IMMEDIATE', 'REGULATORY_IMMEDIATE']),
  developer_suspension_blocks: z.array(z.enum([
    'BUILD', 'EXPORT', 'PUBLISH', 'MARKETPLACE_ACTIONS', 'NEW_DEPLOYMENTS',
  ])),
  // [H-7] Developer Suspension لا يوقف Customer Runtime إلا في هذه الحالات فقط
  customer_runtime_override_conditions: z.array(z.enum([
    'SECURITY_BREACH_CONFIRMED',
    'LEGAL_COURT_ORDER',
    'ARTIFACT_CRITICAL_VULNERABILITY',
    'REGULATORY_MANDATE',
  ])),
  created_at: z.string().datetime(),
}).strict();
export type H2_PolicyLayer = z.infer<typeof H2_PolicyLayerSchema>;

/** الطبقة 4: Runtime Enforcement — هل هذه العملية مسموحة الآن فعلاً؟ */
export const H2_RuntimeEnforcementDecisionSchema = z.object({
  request_id: z.string().uuid(),
  subject_id: z.string().min(1),
  requested_capability: z.string().min(1),
  license_status: z.enum(['ACTIVE', 'TRIAL', 'GRACE_PERIOD', 'SUSPENDED', 'REVOKED', 'EXPIRED']),
  entitlement_check: z.enum(['GRANTED', 'NOT_GRANTED', 'QUOTA_EXCEEDED']),
  policy_override: z.boolean().default(false),
  final_decision: z.enum(['ALLOW', 'DENY', 'ALLOW_WITH_WARNING']),
  denial_reason: z.string().optional(),
  // الواجهة ليست مصدر الحقيقة — Mother Core هو مصدر الحقيقة
  enforced_at: z.string().datetime(),
}).strict();
export type H2_RuntimeEnforcementDecision = z.infer<typeof H2_RuntimeEnforcementDecisionSchema>;

// ═══════════════════════════════════════════════════════════════════════
// [H-3] LICENSE MODE — SUPPORTS LIFETIME (expires_at = NULL)
// ═══════════════════════════════════════════════════════════════════════

export const H3_LicenseModeSchema = z.discriminatedUnion('license_mode', [
  z.object({
    license_mode: z.literal('SUBSCRIPTION'),
    expires_at: z.string().datetime(),        // مطلوب للـ Subscription
  }),
  z.object({
    license_mode: z.literal('ANNUAL'),
    expires_at: z.string().datetime(),        // مطلوب للـ Annual
  }),
  z.object({
    license_mode: z.literal('LIFETIME'),
    expires_at: z.null(),                     // NULL مقصود — لا تنتهي صلاحيته
  }),
  z.object({
    license_mode: z.literal('TRIAL'),
    expires_at: z.string().datetime(),        // مطلوب للـ Trial
  }),
  z.object({
    license_mode: z.literal('ACADEMIC'),
    expires_at: z.string().datetime().nullable(), // قابل لكلا الخيارين
  }),
]);
export type H3_LicenseMode = z.infer<typeof H3_LicenseModeSchema>;

// ═══════════════════════════════════════════════════════════════════════
// [H-4] CUSTOMER ORGANIZATION → MULTI-DEPLOYMENT MODEL
// ═══════════════════════════════════════════════════════════════════════

/**
 * شركة واحدة يمكن أن تمتلك عدة بيئات نشر (Production EU, Production Egypt, Staging, Dev)
 * Organization ≠ Deployment — فصل صارم بين الكيانين
 */
export const H4_CustomerOrganizationSchema = z.object({
  customer_org_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // No PII — anonymous org reference only
  org_reference: z.string().regex(/^cust_org_[a-zA-Z0-9_-]+$/, {
    message: 'org_reference must be a vault-safe anonymous ID starting with cust_org_',
  }),
  organization_type: z.enum(['ENTERPRISE', 'GOVERNMENT', 'SMB', 'STARTUP']),
  industry_sector: z.enum(['MANUFACTURING', 'RETAIL', 'FINANCE', 'HEALTHCARE', 'GOVERNMENT', 'TECHNOLOGY', 'OTHER']).optional(),
  org_status: z.enum(['ACTIVE', 'TRIAL', 'GRACE_PERIOD', 'SUSPENDED', 'EXPIRED']),
  created_at: z.string().datetime(),
}).strict();
export type H4_CustomerOrganization = z.infer<typeof H4_CustomerOrganizationSchema>;

export const H4_DeploymentNodeSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // Foreign Key to Organization — 1 org → many deployments
  customer_org_id: z.string().uuid(),
  deployment_name: z.string().min(1),       // e.g. "Production EU", "Egypt Office", "Staging"
  deployment_region: z.string().optional(), // e.g. "eu-west-1", "me-south-1"
  environment: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX', 'DEVELOPMENT']),
  artifact_id: z.string().uuid(),
  installed_version: z.string().regex(/^\d+\.\d+\.\d+$/),
  deployment_status: z.enum(['ACTIVE', 'GRACE_PERIOD', 'SUSPENDED', 'REVOKED']),
  // [H-7] هذا الحقل يستقل عن ترخيص المطور
  developer_license_dependency: z.enum(['INDEPENDENT', 'LINKED']).default('INDEPENDENT'),
  deployed_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  mother_core_signature: z.string().min(1),
}).strict();
export type H4_DeploymentNode = z.infer<typeof H4_DeploymentNodeSchema>;

// ═══════════════════════════════════════════════════════════════════════
// [H-5] DEVELOPER INSTALLATION — DEVICE IDENTITY (مستقل عن License)
// ═══════════════════════════════════════════════════════════════════════

/**
 * Developer License يرتبط بالشركة/الفرد.
 * Developer Installation يرتبط بالجهاز الفعلي.
 * Mother Core لا يعرف ملفات الجهاز — فقط "هذا الجهاز معتمد".
 */
export const H5_DeveloperInstallationSchema = z.object({
  installation_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  developer_id: z.string().min(1),
  license_id: z.string().uuid(),
  // Device Public Key — generated locally, registered with Mother Core
  device_public_key: z.string().min(64),   // Ed25519 Public Key (Base64)
  device_fingerprint: z.string().min(32),  // SHA256 of device hardware identifiers
  os_platform: z.enum(['windows', 'macos', 'linux']),
  app_version: z.string().regex(/^\d+\.\d+\.\d+$/),
  installation_status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED', 'EXPIRED']),
  // لحظة آخر اتصال بـ Mother Core للتحقق من الترخيص — Mother Core لا يعرف ماذا فعل المطور
  last_heartbeat_at: z.string().datetime().nullable(),
  registered_at: z.string().datetime(),
  // عدد الأجهزة المصرح بها — مثلاً Professional: max 3 devices
  max_concurrent_devices: z.number().int().positive(),
}).strict();
export type H5_DeveloperInstallation = z.infer<typeof H5_DeveloperInstallationSchema>;

// ═══════════════════════════════════════════════════════════════════════
// [H-6] DEVELOPER DESKTOP PRODUCT SHELL CONTRACT
// ═══════════════════════════════════════════════════════════════════════

/**
 * Zoon Developer Desktop هو منتج كامل وليس مجرد Next.js in Tauri.
 * هذا العقد يصف هيكل المنتج المادي الكامل.
 */
export const H6_DeveloperDesktopCapabilitySchema = z.object({
  // Core Studios
  agent_studio: z.boolean(),
  workflow_studio: z.boolean(),
  swarm_studio: z.boolean(),
  skill_builder: z.boolean(),
  tool_builder: z.boolean(),
  // Model Integration
  model_gateway: z.boolean(),
  byok_support: z.boolean(),
  local_model_support: z.boolean(),
  // Build & Distribution
  evaluation_runner: z.boolean(),
  artifact_builder: z.boolean(),
  artifact_signer: z.boolean(),         // Ed25519 local signing
  marketplace_submission: z.boolean(),
  // Mother Core Bridge
  license_sync: z.boolean(),
  entitlement_check: z.boolean(),
  update_channel: z.boolean(),
  // Offline Support
  offline_sandbox: z.boolean(),         // Local execution without internet
  local_workspace_persistence: z.boolean(),
}).strict();

export const H6_DeveloperDesktopShellContractSchema = z.object({
  contract_version: z.literal('3.3'),
  product_name: z.literal('Zoon Developer Desktop'),
  storage_strategy: z.enum(['LOCAL_FIRST', 'CLOUD_SYNC', 'LOCAL_ONLY']).default('LOCAL_FIRST'),
  // تخزين محلي — Mother Core لا يعرف محتوى Workspace
  local_storage_paths: z.object({
    workspace: z.string().min(1),      // e.g. %APPDATA%\ZoonDesktop\workspaces
    keyring: z.enum(['WINDOWS_CREDENTIAL_MANAGER', 'MACOS_KEYCHAIN', 'LINUX_SECRET_SERVICE']),
    cache: z.string().min(1),
  }),
  // ربط المطور بـ Mother Core — للترخيص والتحديثات فقط
  mother_core_bridge: z.object({
    sync_scope: z.array(z.enum(['LICENSE', 'ENTITLEMENT', 'ARTIFACT_PUBLISH', 'UPDATE_CHANNEL', 'REVOCATION'])),
    offline_ttl_hours: z.number().int().positive().default(72), // يعمل offline لـ 72 ساعة
    reconnect_required_for: z.array(z.enum(['EXPORT', 'PUBLISH', 'COMMERCIAL_DEPLOY', 'LICENSE_REFRESH'])),
  }),
  capabilities: H6_DeveloperDesktopCapabilitySchema,
}).strict();
export type H6_DeveloperDesktopShellContract = z.infer<typeof H6_DeveloperDesktopShellContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// [H-7] DEVELOPER LICENSE SUSPENSION ≠ CUSTOMER RUNTIME KILL
// ═══════════════════════════════════════════════════════════════════════

/**
 * هذا هو الفصل الدستوري الحرج بين:
 * - الوضع التجاري للمطور (Developer Commercial Status)
 * - استمرارية تشغيل بيئة العميل (Customer Runtime Continuity)
 */
export const H7_DeveloperSuspensionEffectSchema = z.object({
  suspension_id: z.string().uuid(),
  developer_id: z.string().min(1),
  suspension_reason: z.enum([
    'LICENSE_EXPIRED',
    'PAYMENT_OVERDUE',
    'POLICY_VIOLATION',
    'VOLUNTARY_PAUSE',
    'SECURITY_BREACH',
    'LEGAL_ORDER',
  ]),
  // ما الذي يُحجب على المطور فوراً
  developer_plane_blocks: z.object({
    build: z.boolean().default(true),
    export: z.boolean().default(true),
    publish: z.boolean().default(true),
    marketplace_actions: z.boolean().default(true),
    new_customer_deployments: z.boolean().default(true),
    artifact_updates: z.boolean().default(true),
  }),
  // ما الذي لا يُوقف تلقائياً على العملاء الحاليين
  customer_runtime_continuity: z.object({
    existing_deployments_continue: z.boolean().default(true),
    grace_period_days: z.number().int().nonnegative(),      // قابل للسياسة — ليس ثابتاً
    grace_period_policy: z.enum(['COMMERCIAL_GRACE', 'SECURITY_IMMEDIATE', 'REGULATORY_IMMEDIATE']),
    // Customer Runtime يُوقف فقط بأمر صريح منفصل
    requires_explicit_revocation_notice: z.boolean().default(true),
  }),
  effective_at: z.string().datetime(),
  sovereign_signature: z.string().min(1),
}).strict();
export type H7_DeveloperSuspensionEffect = z.infer<typeof H7_DeveloperSuspensionEffectSchema>;

/** أمر الإيقاف الصريح لبيئة العميل — يجب أن يكون منفصلاً ومسبباً */
export const H7_CustomerRuntimeRevocationNoticeSchema = z.object({
  notice_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  target_deployment_id: z.string().uuid(),
  customer_org_id: z.string().uuid(),
  artifact_id: z.string().uuid(),
  // [H-7] الإيقاف يتطلب سبباً مشروعاً ومحدداً — ليس "المطور أفلس"
  revocation_cause: z.enum([
    'SECURITY_BREACH_CONFIRMED',       // اختراق أمني مؤكد
    'LEGAL_COURT_ORDER',               // أمر قضائي
    'ARTIFACT_CRITICAL_VULNERABILITY', // ثغرة أمنية حرجة في الحزمة
    'REGULATORY_MANDATE',              // متطلبات تنظيمية/حكومية
    'CUSTOMER_REQUESTED',              // طلب من العميل نفسه
  ]),
  revocation_evidence: z.string().min(10),
  grace_hours_before_shutdown: z.number().int().nonnegative().default(0), // للطوارئ الأمنية: 0
  issued_by_authority: z.enum(['MOTHER_CORE_SOVEREIGN', 'LEGAL_AUTHORITY', 'CUSTOMER_ORG']),
  sovereign_signature: z.string().min(1),
  issued_at: z.string().datetime(),
  effective_at: z.string().datetime(),
}).strict();
export type H7_CustomerRuntimeRevocationNotice = z.infer<typeof H7_CustomerRuntimeRevocationNoticeSchema>;

// ═══════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS — Phase 0.5 Hardening
// ═══════════════════════════════════════════════════════════════════════

export function validateH4CustomerOrganization(input: unknown): { success: boolean; data?: H4_CustomerOrganization; error?: string } {
  const check = assertMotherCoreBoundary(input);
  if (!check.allowed) return { success: false, error: `[H-1] Mother Core Boundary Violation: forbidden key "${check.violationKey}"` };
  const res = H4_CustomerOrganizationSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateH4DeploymentNode(input: unknown): { success: boolean; data?: H4_DeploymentNode; error?: string } {
  const check = assertMotherCoreBoundary(input);
  if (!check.allowed) return { success: false, error: `[H-1] Mother Core Boundary Violation: forbidden key "${check.violationKey}"` };
  const res = H4_DeploymentNodeSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateH5DeveloperInstallation(input: unknown): { success: boolean; data?: H5_DeveloperInstallation; error?: string } {
  const res = H5_DeveloperInstallationSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateH6DesktopShellContract(input: unknown): { success: boolean; data?: H6_DeveloperDesktopShellContract; error?: string } {
  const res = H6_DeveloperDesktopShellContractSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateH7SuspensionEffect(input: unknown): { success: boolean; data?: H7_DeveloperSuspensionEffect; error?: string } {
  const res = H7_DeveloperSuspensionEffectSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export function validateH7RevocationNotice(input: unknown): { success: boolean; data?: H7_CustomerRuntimeRevocationNotice; error?: string } {
  const check = assertMotherCoreBoundary(input);
  if (!check.allowed) return { success: false, error: `[H-1] Mother Core Boundary Violation: "${check.violationKey}"` };
  const res = H7_CustomerRuntimeRevocationNoticeSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

// ═══════════════════════════════════════════════════════════════════════
// PHASE 0.5 HARDENING CHECKLIST — All 7 rules must pass before Phase 1
// ═══════════════════════════════════════════════════════════════════════

export const PHASE_0_5_HARDENING_CHECKLIST = {
  'H-1': 'Mother Core Boundary = Control Plane Only (No Customer/Workspace Data)',
  'H-2': 'License → Entitlement → Policy → Runtime Enforcement (4-layer chain)',
  'H-3': 'License Mode supports LIFETIME (expires_at = null)',
  'H-4': 'Customer Organization ≠ Deployment (1 org → many deployment nodes)',
  'H-5': 'Developer Installation = Device Identity (registered, not workspace-aware)',
  'H-6': 'Developer Desktop = Full Product Shell (Agent/Workflow/Swarm/Artifact/Marketplace)',
  'H-7': 'Developer License Suspension ≠ Customer Runtime Kill (isolated decisions)',
} as const;

export type HardeningRuleKey = keyof typeof PHASE_0_5_HARDENING_CHECKLIST;
