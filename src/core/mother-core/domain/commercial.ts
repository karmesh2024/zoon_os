/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Domain Model
 * DOMAIN 2: COMMERCIAL
 *
 * يُعرِّف النسيج التجاري الكامل لـ Mother Core:
 *   - نموذج الباقات والتراخيص (License + LicenseMode)
 *   - طبقة الاستحقاقات (Entitlement)
 *   - سياسة التشغيل والتعليق (SuspensionPolicy)
 *   - الاشتراكات والتجارب (Subscription, Trial)
 *   - التسويات التجارية (CommercialSettlement)
 *
 * الحدود الدستورية:
 *   [H-2] 4-Layer Enforcement: License → Entitlement → Policy → Runtime
 *   [H-3] LicenseMode.LIFETIME يدعم expires_at = null
 *   [H-7] Developer Suspension ≠ Customer Runtime Kill
 *   المبدأ التجاري: revenue_share هي CommercialPolicy وليست ثابتة في Kernel
 *
 * File Path: src/core/mother-core/domain/commercial.ts
 */

import { z } from 'zod';

const SemVerSchema = z.string().regex(/^\d+\.\d+\.\d+$/, { message: 'Must be SemVer x.y.z' });

// ═══════════════════════════════════════════════════════════════════════
// 1. LICENSE — الطبقة الأولى: من هو صاحب الحق التجاري/القانوني؟
// ═══════════════════════════════════════════════════════════════════════

export const LicenseTierSchema = z.enum([
  'FREE',         // بدون رسوم — قدرات محدودة
  'TRIAL',        // تجريبي — مدة محددة
  'FREELANCER',   // مطور مستقل
  'PROFESSIONAL', // شركة تطوير
  'ENTERPRISE',   // شريك مؤسسي
  'LIFETIME',     // رخصة دائمة بدون تاريخ انتهاء
  'ACADEMIC',     // رخصة أكاديمية/بحثية
]);
export type LicenseTier = z.infer<typeof LicenseTierSchema>;

export const LicenseModeSchema = z.enum([
  'SUBSCRIPTION', // اشتراك شهري/سنوي — expires_at مطلوب
  'ANNUAL',       // سنوي — expires_at مطلوب
  'LIFETIME',     // دائم — expires_at = null
  'TRIAL',        // تجريبي — expires_at مطلوب
  'ACADEMIC',     // أكاديمي — expires_at اختياري
]);
export type LicenseMode = z.infer<typeof LicenseModeSchema>;

export const LicenseStatusSchema = z.enum([
  'ACTIVE',        // نشط وسارٍ
  'TRIAL',         // في مرحلة التجربة
  'GRACE_PERIOD',  // انتهت الصلاحية لكن في فترة سماح
  'SUSPENDED',     // موقوف تجارياً
  'REVOKED',       // ملغى نهائياً
  'EXPIRED',       // انتهت الصلاحية
]);
export type LicenseStatus = z.infer<typeof LicenseStatusSchema>;

export const LicenseHolderTypeSchema = z.enum([
  'DEVELOPER',     // ترخيص مطور
  'CUSTOMER_ORG',  // ترخيص شركة عميل
  'PARTNER',       // ترخيص شريك
]);
export type LicenseHolderType = z.infer<typeof LicenseHolderTypeSchema>;

export const DeveloperLicenseSchema = z.object({
  license_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  holder_type: LicenseHolderTypeSchema,
  holder_id: z.string().uuid(),     // company_id أو customer_org_id
  plan_tier: LicenseTierSchema,
  license_mode: LicenseModeSchema,
  license_status: LicenseStatusSchema,
  issued_at: z.string().datetime(),
  // [H-3] NULL للـ LIFETIME — discriminated بواسطة license_mode
  expires_at: z.string().datetime().nullable(),
  // توقيع Mother Core السيادي بالمفتاح الجذر
  sovereign_signature: z.string().min(1),
  // إصدار هذا الترخيص — لدعم التحديثات
  license_version: SemVerSchema.default('1.0.0'),
  created_at: z.string().datetime(),
}).strict().refine(
  (data) => {
    // [H-3] LIFETIME يجب أن يكون expires_at = null
    if (data.license_mode === 'LIFETIME') return data.expires_at === null;
    // باقي الأوضاع يجب أن يكون لها expires_at
    if (data.license_mode !== 'ACADEMIC') return data.expires_at !== null;
    return true; // ACADEMIC اختياري
  },
  { message: 'LIFETIME licenses must have expires_at = null; SUBSCRIPTION/ANNUAL/TRIAL require expires_at' },
);
export type DeveloperLicense = z.infer<typeof DeveloperLicenseSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 2. ENTITLEMENT — الطبقة الثانية: ماذا يسمح هذا الترخيص بفعله؟
// ═══════════════════════════════════════════════════════════════════════

/** استحقاقات المطور — تحدد ما يستطيع المطور بناءه ونشره */
export const DeveloperCapabilitiesSchema = z.object({
  'developer.workspace': z.boolean(),
  'developer.agents.build': z.boolean(),
  'developer.workflows.build': z.boolean(),
  'developer.swarms.build': z.boolean(),
  'developer.skills.build': z.boolean(),
  'developer.tools.build': z.boolean(),
  'developer.evaluation': z.boolean(),
  'developer.sandbox.run': z.boolean(),
  'developer.export': z.boolean(),
  'developer.marketplace.publish': z.boolean(),
  'developer.marketplace.commercial': z.boolean(),
  'developer.enterprise.deploy': z.boolean(),
  'developer.byok.models': z.boolean(),
  'developer.local.models': z.boolean(),
}).strict();
export type DeveloperCapabilities = z.infer<typeof DeveloperCapabilitiesSchema>;

export const DeveloperQuotasSchema = z.object({
  max_installations: z.number().int().positive(),      // عدد أجهزة المطور المرخصة
  max_concurrent_builds: z.number().int().nonnegative(),
  max_artifacts_per_month: z.number().int().nonnegative(),
  max_marketplace_listings: z.number().int().nonnegative(),
  max_customer_deployments: z.number().int().nonnegative(),
  monthly_credits: z.number().int().nonnegative(),
}).strict();
export type DeveloperQuotas = z.infer<typeof DeveloperQuotasSchema>;

export const DeveloperEntitlementSchema = z.object({
  entitlement_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  license_id: z.string().uuid(),
  holder_id: z.string().uuid(),
  plan_tier: LicenseTierSchema,
  capabilities: DeveloperCapabilitiesSchema,
  quotas: DeveloperQuotasSchema,
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  entitlement_signature: z.string().min(1),
}).strict();
export type DeveloperEntitlement = z.infer<typeof DeveloperEntitlementSchema>;

/** استحقاقات العميل — تحدد ما تستطيع المؤسسة تشغيله */
export const CustomerCapabilitiesSchema = z.object({
  'customer.runtime': z.boolean(),
  'customer.procurement': z.boolean(),
  'customer.finance': z.boolean(),
  'customer.hr': z.boolean(),
  'customer.inventory': z.boolean(),
  'customer.custom': z.boolean(),
}).strict();
export type CustomerCapabilities = z.infer<typeof CustomerCapabilitiesSchema>;

export const CustomerQuotasSchema = z.object({
  max_users: z.number().int().positive(),
  max_concurrent_runs: z.number().int().positive(),
  max_active_agents: z.number().int().positive(),
  max_workflow_executions_per_day: z.number().int().positive(),
}).strict();
export type CustomerQuotas = z.infer<typeof CustomerQuotasSchema>;

export const CustomerEntitlementSchema = z.object({
  entitlement_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  license_id: z.string().uuid(),
  customer_org_id: z.string().uuid(),
  deployment_id: z.string().uuid(),
  capabilities: CustomerCapabilitiesSchema,
  quotas: CustomerQuotasSchema,
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime().nullable(),
  entitlement_signature: z.string().min(1),
}).strict();
export type CustomerEntitlement = z.infer<typeof CustomerEntitlementSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 3. SUSPENSION POLICY — [H-7] سياسة التعليق (Developer ≠ Customer)
// ═══════════════════════════════════════════════════════════════════════

export const SuspensionReasonSchema = z.enum([
  'LICENSE_EXPIRED',
  'PAYMENT_OVERDUE',
  'POLICY_VIOLATION',
  'VOLUNTARY_PAUSE',
  'SECURITY_BREACH',
  'LEGAL_ORDER',
]);
export type SuspensionReason = z.infer<typeof SuspensionReasonSchema>;

export const GracePeriodPolicySchema = z.enum([
  'COMMERCIAL_GRACE',    // سماح تجاري — قابل للتخصيص (30/60/90 يوم)
  'SECURITY_IMMEDIATE',  // أمني — فوري (0 ساعة)
  'REGULATORY_IMMEDIATE', // تنظيمي — فوري
]);
export type GracePeriodPolicy = z.infer<typeof GracePeriodPolicySchema>;

export const SuspensionEffectSchema = z.object({
  suspension_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  holder_id: z.string().uuid(),
  suspension_reason: SuspensionReasonSchema,
  // ما يُحجب على المطور فوراً عند التعليق
  developer_plane_blocks: z.object({
    build: z.boolean().default(true),
    export: z.boolean().default(true),
    publish: z.boolean().default(true),
    marketplace_actions: z.boolean().default(true),
    new_customer_deployments: z.boolean().default(true),
    artifact_updates: z.boolean().default(true),
  }),
  // [H-7] Customer Runtime يستمر مستقلاً — يتطلب أمر صريح منفصل للإيقاف
  customer_runtime_continuity: z.object({
    existing_deployments_continue: z.boolean().default(true),
    grace_period_days: z.number().int().nonnegative(), // سياسة — ليست قيمة ثابتة
    grace_period_policy: GracePeriodPolicySchema,
    requires_explicit_revocation: z.boolean().default(true),
  }),
  effective_at: z.string().datetime(),
  sovereign_signature: z.string().min(1),
}).strict();
export type SuspensionEffect = z.infer<typeof SuspensionEffectSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 4. COMMERCIAL SETTLEMENT — [مبدأ تجاري] Revenue Share كـ Policy
// ═══════════════════════════════════════════════════════════════════════

/** سياسة توزيع العائدات — ليست ثابتة في الـ Kernel، قابلة للإصدارات */
export const RevenueSharePolicySchema = z.object({
  policy_id: z.string().uuid(),
  policy_version: SemVerSchema,
  developer_share_pct: z.number().min(0).max(100),
  platform_share_pct: z.number().min(0).max(100),
  applies_to_tiers: z.array(LicenseTierSchema),
  effective_from: z.string().datetime(),
  effective_until: z.string().datetime().nullable(),
}).strict().refine(
  (p) => p.developer_share_pct + p.platform_share_pct === 100,
  { message: 'developer_share_pct + platform_share_pct must equal 100' },
);
export type RevenueSharePolicy = z.infer<typeof RevenueSharePolicySchema>;

export const SettlementStatusSchema = z.enum([
  'PENDING',   // لم يُسوَّ بعد
  'SETTLED',   // تمت التسوية
  'DISPUTED',  // متنازع عليه
  'WAIVED',    // تم التنازل عنه
]);
export type SettlementStatus = z.infer<typeof SettlementStatusSchema>;

export const CommercialSettlementSchema = z.object({
  settlement_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  publisher_company_id: z.string().uuid(),
  customer_org_id: z.string().uuid(),
  artifact_id: z.string().uuid(),
  billing_period: z.string().regex(/^\d{4}-\d{2}$/, { message: 'billing_period must be YYYY-MM' }),
  // القياسات الاستهلاكية فقط — لا بيانات محتوى
  execution_credits_consumed: z.number().nonnegative(),
  gross_amount_smallest_unit: z.number().int().nonnegative(), // بالهللة/سنت
  currency: z.enum(['SAR', 'USD', 'EUR']),
  // سياسة التوزيع المطبقة — مرجع وليس قيمة مضمنة
  revenue_share_policy_id: z.string().uuid(),
  developer_amount_smallest_unit: z.number().int().nonnegative(),
  platform_amount_smallest_unit: z.number().int().nonnegative(),
  settlement_status: SettlementStatusSchema,
  settlement_notes: z.string().optional(),
  created_at: z.string().datetime(),
  settled_at: z.string().datetime().optional(),
}).strict();
export type CommercialSettlement = z.infer<typeof CommercialSettlementSchema>;

// ═══════════════════════════════════════════════════════════════════════
// COMMERCIAL DOMAIN VALIDATORS
// ═══════════════════════════════════════════════════════════════════════

function validateSchema<T>(schema: z.ZodSchema<T>, input: unknown): { success: boolean; data?: T; error?: string } {
  const res = schema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export const validateDeveloperLicense = (i: unknown) => validateSchema(DeveloperLicenseSchema, i);
export const validateDeveloperEntitlement = (i: unknown) => validateSchema(DeveloperEntitlementSchema, i);
export const validateCustomerEntitlement = (i: unknown) => validateSchema(CustomerEntitlementSchema, i);
export const validateSuspensionEffect = (i: unknown) => validateSchema(SuspensionEffectSchema, i);
export const validateRevenueSharePolicy = (i: unknown) => validateSchema(RevenueSharePolicySchema, i);
export const validateCommercialSettlement = (i: unknown) => validateSchema(CommercialSettlementSchema, i);
