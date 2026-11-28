/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Domain Model
 * DOMAIN 1: IDENTITY
 *
 * يُعرِّف هوية جميع الكيانات التي تعرفها Mother Core:
 *   - شركات/أفراد المطورين (DeveloperCompany)
 *   - هوية المطور الفردي (DeveloperIdentity)
 *   - تسجيل جهاز المطور (DeveloperInstallation)
 *   - منظمة العميل (CustomerOrganization)
 *   - عقدة النشر الخاصة بالعميل (DeploymentNode)
 *
 * الحدود الدستورية:
 *   [H-1] Mother Core تخزن الهوية السيادية فقط — لا محتوى Workspace ولا بيانات عمليات العميل.
 *   [H-4] CustomerOrganization ≠ DeploymentNode (كيانان مستقلان: 1 Org → N Nodes).
 *   [H-5] DeveloperInstallation = Device Authority فقط (مفتاح عام + بصمة جهاز).
 *
 * File Path: src/core/mother-core/domain/identity.ts
 */

import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════
// SHARED PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════

/** تحقق من تنسيق مرجع المنظمة — لا يحتوي على PII مباشر */
const OrgReferenceSchema = z.string().regex(/^cust_org_[a-zA-Z0-9_-]+$/, {
  message: 'org_reference must be an anonymous ID: cust_org_<name>',
});

/** نسخة مشتركة من الـ SemVer */
const SemVerSchema = z.string().regex(/^\d+\.\d+\.\d+$/, { message: 'Must be SemVer x.y.z' });

// ═══════════════════════════════════════════════════════════════════════
// 1. DEVELOPER COMPANY — الكيان التجاري للمطور
// ═══════════════════════════════════════════════════════════════════════

export const DeveloperCompanyStatusSchema = z.enum([
  'UNVERIFIED',    // تسجيل أوليّ — لم يُتحقق منه بعد
  'PENDING',       // قيد المراجعة
  'VERIFIED',      // معتمد تجارياً
  'SUSPENDED',     // موقوف — Developer Plane يُحجب
  'REVOKED',       // ملغى نهائياً
]);
export type DeveloperCompanyStatus = z.infer<typeof DeveloperCompanyStatusSchema>;

export const DeveloperCompanySchema = z.object({
  company_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // Commercial Identity — لا بريد إلكتروني خام ولا اسم شخص
  legal_name: z.string().min(2).max(255),
  commercial_registration_no: z.string().optional(),
  country_code: z.string().length(2).default('SA'),
  industry_type: z.enum(['SOFTWARE', 'CONSULTANCY', 'STARTUP', 'ENTERPRISE_PARTNER', 'ACADEMIC', 'INDIVIDUAL']),
  // Sovereign Identity Key — Ed25519 Public Key من الشركة
  public_signing_key: z.string().min(44),   // Base64 Ed25519 Public Key (minimum)
  verified_status: DeveloperCompanyStatusSchema,
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
}).strict();
export type DeveloperCompany = z.infer<typeof DeveloperCompanySchema>;

// ═══════════════════════════════════════════════════════════════════════
// 2. DEVELOPER IDENTITY — الفرد داخل الشركة
// ═══════════════════════════════════════════════════════════════════════

export const DeveloperRoleSchema = z.enum([
  'OWNER',           // صاحب الحساب
  'ADMIN',           // مدير
  'LEAD_DEVELOPER',  // مطور رئيسي
  'DEVELOPER',       // مطور
  'AUDITOR',         // مدقق (قراءة فقط)
]);
export type DeveloperRole = z.infer<typeof DeveloperRoleSchema>;

export const DeveloperIdentitySchema = z.object({
  developer_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  company_id: z.string().uuid(),
  // Pseudonymized — لا بريد إلكتروني خام
  email_hash: z.string().min(32),   // SHA256 of normalized email
  role: DeveloperRoleSchema,
  license_id: z.string().uuid(),    // FK إلى Commercial License
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
  created_at: z.string().datetime(),
}).strict();
export type DeveloperIdentity = z.infer<typeof DeveloperIdentitySchema>;

// ═══════════════════════════════════════════════════════════════════════
// 3. DEVELOPER INSTALLATION — [H-5] Device Authority (ليس Workspace)
// ═══════════════════════════════════════════════════════════════════════

export const OsPlatformSchema = z.enum(['windows', 'macos', 'linux']);
export type OsPlatform = z.infer<typeof OsPlatformSchema>;

export const InstallationStatusSchema = z.enum([
  'ACTIVE',    // جهاز نشط ومعتمد
  'SUSPENDED', // موقوف مؤقتاً
  'REVOKED',   // ملغى — يجب إعادة التسجيل
  'EXPIRED',   // انتهت صلاحية التسجيل
]);
export type InstallationStatus = z.infer<typeof InstallationStatusSchema>;

export const DeveloperInstallationSchema = z.object({
  installation_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  company_id: z.string().uuid(),
  developer_id: z.string().uuid(),
  license_id: z.string().uuid(),
  // Device Authority — المفتاح العام للجهاز + بصمة الجهاز
  device_public_key: z.string().min(44),   // Ed25519 Public Key (Base64)
  device_fingerprint: z.string().min(32),   // SHA256 of hardware identifiers
  os_platform: OsPlatformSchema,
  app_version: SemVerSchema,
  installation_status: InstallationStatusSchema,
  // آخر تواصل مع Mother Core — Mother Core لا يعرف ما فعله المطور خلال هذا الوقت
  last_heartbeat_at: z.string().datetime().nullable(),
  // عدد الأجهزة المرخصة حسب الباقة
  max_allowed_per_license: z.number().int().positive(),
  registered_at: z.string().datetime(),
  // ما لا يوجد هنا: workspace_files, agent_definitions, skill_code, workflow_json, etc.
}).strict();
export type DeveloperInstallation = z.infer<typeof DeveloperInstallationSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 4. CUSTOMER ORGANIZATION — [H-4] كيان الشركة (مستقل عن عُقد النشر)
// ═══════════════════════════════════════════════════════════════════════

export const CustomerOrganizationStatusSchema = z.enum([
  'ACTIVE',
  'TRIAL',
  'GRACE_PERIOD',
  'SUSPENDED',
  'EXPIRED',
]);
export type CustomerOrganizationStatus = z.infer<typeof CustomerOrganizationStatusSchema>;

export const CustomerOrganizationSchema = z.object({
  customer_org_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // Anonymous Reference — لا اسم حقيقي ولا PII مباشر في Mother Core
  org_reference: OrgReferenceSchema,
  organization_type: z.enum(['ENTERPRISE', 'GOVERNMENT', 'SMB', 'STARTUP']),
  industry_sector: z.enum([
    'MANUFACTURING', 'RETAIL', 'FINANCE', 'HEALTHCARE',
    'GOVERNMENT', 'TECHNOLOGY', 'LOGISTICS', 'OTHER',
  ]).optional(),
  org_status: CustomerOrganizationStatusSchema,
  // FK إلى الترخيص التجاري للعميل (Commercial Domain)
  active_license_id: z.string().uuid().optional(),
  created_at: z.string().datetime(),
}).strict();
export type CustomerOrganization = z.infer<typeof CustomerOrganizationSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 5. DEPLOYMENT NODE — [H-4] عُقدة نشر منفصلة (1 Org → N Nodes)
// ═══════════════════════════════════════════════════════════════════════

export const DeploymentEnvironmentSchema = z.enum([
  'PRODUCTION',   // بيئة الإنتاج الفعلية
  'STAGING',      // بيئة الاختبار النهائي
  'SANDBOX',      // بيئة التطوير والاختبار المعزولة
  'DEVELOPMENT',  // بيئة التطوير الداخلية
]);
export type DeploymentEnvironment = z.infer<typeof DeploymentEnvironmentSchema>;

export const DeploymentStatusSchema = z.enum([
  'ACTIVE',        // نشط ويعمل
  'GRACE_PERIOD',  // في فترة السماح بعد انتهاء الترخيص
  'SUSPENDED',     // موقوف تجارياً
  'REVOKED',       // ملغى بأمر أمني/قانوني صريح
]);
export type DeploymentStatus = z.infer<typeof DeploymentStatusSchema>;

export const DeploymentNodeSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  // FK إلى CustomerOrganization — [H-4] الفصل الصريح
  customer_org_id: z.string().uuid(),
  // وصف بشري للعُقدة — ليس PII
  deployment_name: z.string().min(1).max(100),    // مثل: "Production EU", "Egypt Office"
  deployment_region: z.string().max(50).optional(), // مثل: "eu-west-1", "me-south-1"
  environment: DeploymentEnvironmentSchema,
  // ما الذي نُشر — FK إلى Product Domain
  artifact_id: z.string().uuid(),
  artifact_urn: z.string().min(1),    // zoon:capability:procurement-agent:v1.4.2
  installed_version: SemVerSchema,
  // حالة العُقدة
  deployment_status: DeploymentStatusSchema,
  // [H-7] الاستقلالية عن ترخيص المطور
  developer_license_dependency: z.enum(['INDEPENDENT', 'LINKED']).default('INDEPENDENT'),
  // Mother Core توقيع على هذه العُقدة
  mother_core_signature: z.string().min(1),
  deployed_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),  // NULL = لا تاريخ انتهاء محدد
  last_heartbeat_at: z.string().datetime().nullable(),
}).strict();
export type DeploymentNode = z.infer<typeof DeploymentNodeSchema>;

// ═══════════════════════════════════════════════════════════════════════
// IDENTITY DOMAIN VALIDATORS
// ═══════════════════════════════════════════════════════════════════════

function validateSchema<T>(schema: z.ZodSchema<T>, input: unknown): { success: boolean; data?: T; error?: string } {
  const res = schema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export const validateDeveloperCompany = (i: unknown) => validateSchema(DeveloperCompanySchema, i);
export const validateDeveloperIdentity = (i: unknown) => validateSchema(DeveloperIdentitySchema, i);
export const validateDeveloperInstallation = (i: unknown) => validateSchema(DeveloperInstallationSchema, i);
export const validateCustomerOrganization = (i: unknown) => validateSchema(CustomerOrganizationSchema, i);
export const validateDeploymentNode = (i: unknown) => validateSchema(DeploymentNodeSchema, i);
