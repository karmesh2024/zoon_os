/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Domain Model
 * DOMAIN 3: PRODUCT
 *
 * يُعرِّف دورة حياة المنتجات والحزم الموقعة داخل Mother Core:
 *   - المنتج نفسه (Product)
 *   - الإصدار (ProductRelease)
 *   - الحزمة الموقعة (SignedArtifact)
 *   - نسخة الحزمة (ArtifactVersion)
 *   - إلغاء الحزمة (ArtifactRevocation)
 *
 * الحدود الدستورية:
 *   المطور لا يبيع وصولاً — بل ينتج Artifact موقعة.
 *   Mother Core تعرف ما نُشر وما أُلغي — لا تعرف محتوى الـ Agent الداخلي.
 *   [H-7] ArtifactRevocationNotice هو الوحيد الذي يستطيع إيقاف Customer Runtime.
 *
 * File Path: src/core/mother-core/domain/product.ts
 */

import { z } from 'zod';

const SemVerSchema = z.string().regex(/^\d+\.\d+\.\d+$/, { message: 'Must be SemVer x.y.z' });

// ═══════════════════════════════════════════════════════════════════════
// 1. PRODUCT — تعريف المنتج (مستقل عن الإصدارات)
// ═══════════════════════════════════════════════════════════════════════

export const ProductCategorySchema = z.enum([
  'PROCUREMENT',    // إدارة المشتريات
  'FINANCE',        // المالية والمحاسبة
  'HR',             // الموارد البشرية
  'SUPPLY_CHAIN',   // سلسلة التوريد
  'LEGAL',          // القانونية والامتثال
  'CUSTOMER_SERVICE', // خدمة العملاء
  'ANALYTICS',      // التحليلات
  'INTEGRATION',    // موصلات التكامل
  'CUSTOM',         // مخصص للعميل
]);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

export const ProductCertificationStatusSchema = z.enum([
  'COMMUNITY',           // مجتمعي — بدون مراجعة رسمية
  'VERIFIED',            // تم التحقق من الهوية
  'CERTIFIED',           // شهادة Zoon الرسمية
  'ENTERPRISE_CERTIFIED', // شهادة مؤسسية متقدمة
]);
export type ProductCertificationStatus = z.infer<typeof ProductCertificationStatusSchema>;

export const ProductSchema = z.object({
  product_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  publisher_company_id: z.string().uuid(),
  product_name: z.string().min(2).max(100),
  product_urn: z.string().regex(/^zoon:[a-z-]+:[a-z0-9-]+$/, {
    message: 'product_urn must match pattern: zoon:<category>:<name>',
  }),
  category: ProductCategorySchema,
  certification_status: ProductCertificationStatusSchema,
  description_hash: z.string().length(64).optional(), // SHA256 لوصف المنتج — لا نصوص خام
  is_marketplace_listed: z.boolean().default(false),
  created_at: z.string().datetime(),
}).strict();
export type Product = z.infer<typeof ProductSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 2. PRODUCT RELEASE — إصدار المنتج
// ═══════════════════════════════════════════════════════════════════════

export const ReleaseChannelSchema = z.enum([
  'STABLE',            // مستقر — للإنتاج
  'BETA',              // تجريبي — للمختارين
  'DEV_PREVIEW',       // معاينة مبكرة — للمطورين
  'ENTERPRISE_PRIVATE', // خاص — لعملاء محددين
]);
export type ReleaseChannel = z.infer<typeof ReleaseChannelSchema>;

export const ProductReleaseSchema = z.object({
  release_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  product_id: z.string().uuid(),
  publisher_company_id: z.string().uuid(),
  version: SemVerSchema,
  release_channel: ReleaseChannelSchema,
  // متطلبات التشغيل
  minimum_zoon_runtime: SemVerSchema.default('3.3.0'),
  // الحزمة المرتبطة بهذا الإصدار
  artifact_id: z.string().uuid(),
  content_sha256: z.string().length(64),
  // التوقيع المزدوج — المطور ثم Mother Core
  developer_signature: z.string().min(1),
  mother_core_certification: z.string().min(1),
  // حالة الإصدار
  is_current_stable: z.boolean().default(false),
  is_deprecated: z.boolean().default(false),
  deprecation_reason: z.string().optional(),
  published_at: z.string().datetime(),
}).strict();
export type ProductRelease = z.infer<typeof ProductReleaseSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 3. SIGNED ARTIFACT — الحزمة الموقعة
//    المطور ينتج Artifact — وليس "Agent" أو "App" مباشرة
// ═══════════════════════════════════════════════════════════════════════

export const ArtifactTypeSchema = z.enum([
  'AGENT',           // وكيل ذكي
  'WORKFLOW',        // مسار عمل
  'SWARM',           // سرب من الوكلاء
  'SKILL',           // مهارة قابلة للتركيب
  'TOOL',            // أداة منفصلة
  'CAPABILITY_PACK', // حزمة قدرات متكاملة
  'CONNECTOR',       // موصل تكامل
  'BUSINESS_SOLUTION', // حل أعمال متكامل
]);
export type ArtifactType = z.infer<typeof ArtifactTypeSchema>;

export const ArtifactGovernanceStateSchema = z.enum([
  'ACTIVE',    // نشط وقابل للتشغيل
  'SUSPENDED', // موقوف مؤقتاً
  'REVOKED',   // ملغى — يجب إيقاف جميع النسخ المنشورة
  'RETIRED',   // متقاعد — يعمل لكن لا يُنصح باستخدامه
]);
export type ArtifactGovernanceState = z.infer<typeof ArtifactGovernanceStateSchema>;

export const SignedArtifactSchema = z.object({
  artifact_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  product_id: z.string().uuid(),
  publisher_company_id: z.string().uuid(),
  artifact_type: ArtifactTypeSchema,
  artifact_urn: z.string().regex(/^zoon:[a-z-]+:[a-z0-9-]+:v\d+\.\d+\.\d+$/, {
    message: 'artifact_urn must match: zoon:<type>:<name>:v<semver>',
  }),
  version: SemVerSchema,
  // ختم التكامل — توقيع مزدوج
  content_sha256: z.string().length(64),
  manifest_sha256: z.string().length(64),
  developer_signature: z.object({
    algorithm: z.literal('Ed25519'),
    key_id: z.string().min(1),       // معرّف مفتاح المطور المسجل في Mother Core
    signature: z.string().min(44),   // Base64 Ed25519 signature
  }),
  mother_core_certification: z.object({
    cert_id: z.string().uuid(),
    certified_at: z.string().datetime(),
    sovereign_signature: z.string().min(44),
  }).optional(),
  governance_state: ArtifactGovernanceStateSchema.default('ACTIVE'),
  // ما لا يوجد هنا: محتوى الـ Agent JSON، الـ Workflow definition، الـ Prompt template
  published_at: z.string().datetime(),
}).strict();
export type SignedArtifact = z.infer<typeof SignedArtifactSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 4. ARTIFACT REVOCATION — [H-7] الإلغاء الصريح للحزمة
//    الوحيد الذي يستطيع إيقاف Customer Runtime بشكل مشروع
// ═══════════════════════════════════════════════════════════════════════

export const RevocationCauseSchema = z.enum([
  'SECURITY_BREACH_CONFIRMED',        // اختراق أمني مؤكد وموثق
  'LEGAL_COURT_ORDER',                // أمر قضائي رسمي
  'ARTIFACT_CRITICAL_VULNERABILITY',  // ثغرة أمنية حرجة (CVE)
  'REGULATORY_MANDATE',               // متطلب تنظيمي/حكومي
  'CUSTOMER_REQUESTED',               // طلب العميل نفسه
  'DEVELOPER_VOLUNTARY',              // المطور سحب الحزمة طوعاً
]);
export type RevocationCause = z.infer<typeof RevocationCauseSchema>;

export const ArtifactRevocationSchema = z.object({
  revocation_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  artifact_id: z.string().uuid(),
  artifact_urn: z.string().min(1),
  // نطاق الإلغاء — كل الإصدارات أم إصدار محدد؟
  revocation_scope: z.enum(['ALL_VERSIONS', 'SPECIFIC_VERSION', 'SPECIFIC_DEPLOYMENT']),
  target_version: SemVerSchema.optional(),
  target_deployment_id: z.string().uuid().optional(),
  // السبب المشروع والموثق — [H-7] ليس "ترخيص المطور انتهى"
  revocation_cause: RevocationCauseSchema,
  revocation_evidence: z.string().min(20),  // يجب توثيق السبب بمعلومات كافية
  // مهلة التنفيذ — للطوارئ الأمنية: 0
  grace_hours_before_enforcement: z.number().int().nonnegative().default(0),
  // من أصدر الأمر
  issued_by_authority: z.enum(['MOTHER_CORE_SOVEREIGN', 'LEGAL_AUTHORITY', 'CUSTOMER_ORG', 'DEVELOPER_VOLUNTARY']),
  sovereign_signature: z.string().min(44),
  issued_at: z.string().datetime(),
  effective_at: z.string().datetime(),
}).strict();
export type ArtifactRevocation = z.infer<typeof ArtifactRevocationSchema>;

// ═══════════════════════════════════════════════════════════════════════
// 5. MODEL GATEWAY CONTRACT — abstraction قبل Zoon Intelligence Model
//    يُبقي المطور مستقلاً عن أي Provider معين
// ═══════════════════════════════════════════════════════════════════════

export const ModelProviderTypeSchema = z.enum([
  'OPENAI',          // OpenAI GPT models
  'ANTHROPIC',       // Anthropic Claude models
  'GOOGLE',          // Google Gemini/PaLM models
  'GROQ',            // Groq inference
  'OPENROUTER',      // OpenRouter aggregator
  'LOCAL',           // نماذج محلية (Ollama, LM Studio)
  'BYOK',            // مفتاح المطور الخاص
  'ZOON_INTELLIGENCE', // النموذج المستقبلي لـ Zoon
]);
export type ModelProviderType = z.infer<typeof ModelProviderTypeSchema>;

export const ModelGatewayContractSchema = z.object({
  contract_id: z.string().uuid(),
  schema_version: z.literal('3.3'),
  provider_type: ModelProviderTypeSchema,
  provider_model_id: z.string().min(1),   // e.g. "gpt-4o", "claude-3-5-sonnet", "gemini-2.0-flash"
  // حد السياق وقيود الاستخدام
  context_window_tokens: z.number().int().positive(),
  max_output_tokens: z.number().int().positive(),
  supports_function_calling: z.boolean(),
  supports_streaming: z.boolean(),
  // تسعير المزود — للقياس والفوترة فقط
  input_cost_per_1k_tokens_micro_usd: z.number().int().nonnegative(),
  output_cost_per_1k_tokens_micro_usd: z.number().int().nonnegative(),
  // حالة المزود
  is_available: z.boolean().default(true),
  is_deprecated: z.boolean().default(false),
  // Mother Core لا تمتلك مفاتيح المزود — تبقى في OS Keyring المطور
  key_storage: z.enum(['DEVELOPER_OS_KEYRING', 'CUSTOMER_VAULT', 'MOTHER_CORE_MANAGED']),
}).strict();
export type ModelGatewayContract = z.infer<typeof ModelGatewayContractSchema>;

// ═══════════════════════════════════════════════════════════════════════
// PRODUCT DOMAIN VALIDATORS
// ═══════════════════════════════════════════════════════════════════════

function validateSchema<T>(schema: z.ZodSchema<T>, input: unknown): { success: boolean; data?: T; error?: string } {
  const res = schema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

export const validateProduct = (i: unknown) => validateSchema(ProductSchema, i);
export const validateProductRelease = (i: unknown) => validateSchema(ProductReleaseSchema, i);
export const validateSignedArtifact = (i: unknown) => validateSchema(SignedArtifactSchema, i);
export const validateArtifactRevocation = (i: unknown) => validateSchema(ArtifactRevocationSchema, i);
export const validateModelGatewayContract = (i: unknown) => validateSchema(ModelGatewayContractSchema, i);
