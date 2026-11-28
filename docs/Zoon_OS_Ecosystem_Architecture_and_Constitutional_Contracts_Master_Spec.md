# Zoon OS — Ecosystem Architecture & Constitutional Contracts
## Master Specification — Version 3.2 (Constitutional Product Artifact & Capability Distribution Layer)

**Document Path:** `docs/Zoon_OS_Ecosystem_Architecture_and_Constitutional_Contracts_Master_Spec.md`

**Product:** Zoon Enterprise AI OS v3.x+

**Document Status:** ✅ MASTER ARCHITECTURAL SPECIFICATION — APPROVED (V3.2)

**Primary Authority:** Zoon Mother Core

**Governing Principle:** License → Entitlement → Policy Consent → Dual Signature Provenance → Runtime Enforcement

**Revision History:**
| Version | Status | Key Change |
|---|---|---|
| V1 | Superseded | النسخة الأولى — بها مخاطر قانونية وأمنية وتقنية جوهرية |
| V2 | Superseded | تصحيح المخاطر الجوهرية (فصل التراخيص، CRL، Zod، Integer Math) |
| V3 | Superseded | دمج كامل: المبادئ الدستورية + 12 قاعدة صارمة + مراحل E0-E11 |
| V3.1 | Superseded | إضافة: عقد سياسة المساهمة بالبيانات (DataContributionPolicy) وتجارب Trial |
| **V3.2** | **✅ Active** | إضافة: المحور الثلاثي لدورة الحياة (Triple-Axis Lifecycle)، سلسلة التوقيع المزدوج (Dual Signature Trust Chain)، تجريد المستودع (IDeveloperRepository)، شهادات الانتشار (Deployment Certificate)، والسيادة المطلقة للـ Mother Core على سجلات الحوكمة مع عزل حالات عمل المطور بالكامل. |

---

## 1. Executive Definition — ما هو Zoon فعلاً؟

Zoon ليس تطبيقاً واحداً.

Zoon هو **Enterprise AI Capability Operating Platform** — منظومة طبقات سيادية:

```text
                         ZOON MOTHER CORE
                    Root of Trust / Sovereign Control Plane
                                │
          ┌─────────────────────┼─────────────────────┐
          │                     │                     │
          ▼                     ▼                     ▼
    Developer               Business              Marketplace
    Ecosystem               Ecosystem             & Distribution
          │                     │                     │
          ▼                     ▼                     │
    Zoon Developer App    Zoon Business App            │
          │                     │                     │
          │              Business Domain Plane         │
          │                     │                     │
          │              Customer Connection Plane     │
          │                     │                     │
          └─────────────────────┼─────────────────────┘
                                ▼
                         ZOON RUNTIME
                                │
                        Credential Broker & Policy Gate
                                │
               ┌────────────────┼────────────────┐
               ▼                ▼                ▼
             Tools            APIs            Models
                                                │
                                         ZOON MODEL GATEWAY
                                                │
                                   ┌────────────┼────────────┐
                                   ▼            ▼            ▼
                                OpenAI      Anthropic     Google
                                               ...
                                        Future Zoon Model
```

المبدأ الدستوري القاطع:

> **Mother Core يحكم ويوزع.**
> **Developer يبني ويحزّم.**
> **Business Domain يعرّف الحاجة ويوافق.**
> **Connection Owner يصرح بالوصول والبيانات.**
> **Runtime يُنفّذ أو يرفض.**
> **Enterprise يملك بياناته التشغيلية بالكامل.**

---

## 2. الطبقات الأربع الرئيسية + المركز السيادي (Five-Layer Architecture)

### الطبقة 0: Mother Core (Sovereign Control Plane)
المركز السيادي الذي يحكم المنظومة كلها. **لا يدير بيانات العميل التشغيلية**.

يمتلك:
- هوية المطورين والمنظمات
- سجلات التراخيص والاستحقاقات
- سياسات حوكمة البيانات والمساهمة (DataContributionPolicy)
- سجل المنتجات والإصدارات
- سجل الانتشار (Fleet Health — بدون PII)
- محرك التسويات التجارية
- بوابة نشر Marketplace
- سياسات وصول النماذج

**لا يمتلك:** بيانات ERP العميل، سجلات الموظفين، أسرار الربط، كلمات المرور.

---

### الطبقة 1: Developer Plane
بيئة المطورين وشركات البرمجيات.

يحتوي على: Agent Studio, Workflow Studio, Skill Studio, Swarm Studio, Capability Builder, Connector SDK, Evaluation Tools, Package Manager, Model Gateway Config, Marketplace Publishing.

**لا يتحكم في:** بيانات إنتاج العميل.

---

### الطبقة 2: Business Domain Plane (`/business`)
يمثل الإدارة أو القسم التجاري الذي يملك المتطلب.

مسؤولياته: تعريف الحاجة التجارية، الموافقة على المتطلب، التوقيع على سياسات استخدام البيانات التجريبية، التحقق من النتائج.

**لا يملك:** صلاحية الوصول الفني إلى أنظمة المؤسسة.

---

### الطبقة 3: Customer Connection Plane (`/connect`)
يمثل مالك الربط / IT Admin.

مسؤولياته: إنشاء الاتصال، تهيئة Endpoint، المصادقة، تحديد النطاق (Scope)، تفعيل/تعليق/إلغاء الاتصال، والموافقة الفنية على سياسات مشاركة البيانات.

**لا يوافق على:** المتطلب التجاري — هذا شأن Business Domain.

---

### الطبقة 4: Zoon Runtime (Execution Authority)
سلطة التنفيذ الفعلية. يتحقق من الهوية، الترخيص، الاستحقاق، سياسة البيانات، القدرة، والسياسة الأمنية.

**قاعدة مطلقة: Runtime يُغلق على الفشل (Fail Closed). لا توجد طريقة للتحايل عبر الواجهة.**

---

## 3. المبدأ الدستوري للتفويض المزدوج (Dual Approval — Constitutional Requirement)

مسار الوصول للإنتاج يتطلب **ثلاثة مستويات مستقلة من السلطة**:

```text
                BUSINESS APPROVAL
                      (Business Domain)
                           │
                           ▼
               CONNECTION AUTHORIZATION
                     (Connection Owner / IT)
                           │
                           ▼
             RUNTIME TECHNICAL AUTHORIZATION
                      (Zoon Mother Core)
                           │
                           ▼
                       EXECUTION
```

**السلطات الثلاث لا يمكن لأي منها إلغاء الأخرى:**

| السلطة | السؤال الذي تجيب عنه |
|---|---|
| Business Domain | هل هذه الحاجة التجارية حقيقية ومشروعة؟ |
| Connection Owner | هل يُسمح لـ Zoon بالوصول إلى هذا النظام والبيانات؟ |
| Zoon Core | هل التنفيذ مُخوَّل تقنياً وتعاقدياً ولدينا سياسة بيانات صالحة؟ |

---

## 4. آلية الترخيص والاستحقاق وحوكمة البيانات والإنفاذ (The 4-Layer Authorization Chain)

```text
LICENSE          (العقد التجاري — ما اشتريته)
    │
    ▼
ENTITLEMENT      (الحقوق الفعلية — ما تستطيع استخدامه)
    │
    ▼
DATA POLICY      (سياسة البيانات والموافقات — كيف تُعامل البيانات)
    │
    ▼
RUNTIME ENFORCEMENT  (التحقق عند نقطة التنفيذ الفعلي)
    │
    ▼
ALLOW / DENY
```

### قاعدة الإنفاذ الأساسية:

```typescript
// ❌ خاطئ — إخفاء زر ≠ أمان
if (!hasLicense) { hideButton(); }

// ✅ صحيح — التحقق في كل نقطة تنفيذ
async function executeCapability(capabilityId: string, context: RuntimeContext) {
  const entitlement = await verifyEntitlement(context.developer_id, capabilityId);
  if (!entitlement.isValid) throw new EntitlementDeniedError(capabilityId);

  const dataPolicy = await verifyDataContributionPolicy(context.tenant_id, context.dataClass);
  if (!dataPolicy.allowed) throw new DataPolicyDeniedError(context.dataClass);

  const policy = await evaluatePolicy(capabilityId, context.tenant_id);
  if (!policy.allowed) throw new PolicyDeniedError(capabilityId);

  // نفّذ فقط بعد التحقق المثلث
  return await runtime.execute(capabilityId, context);
}
```

---

## 5. مبدأ Fail-Closed (غير قابل للتفاوض)

```text
No Valid License  →  No Entitlement  →  No Data Consent  →  No Capability
```

سلوك الإغلاق على الفشل:

```text
Mother Core Unreachable (offline > grace period)
              ↓
Last Valid Signed Token
              ↓
If TTL Expired → DENY
If TTL Valid   → ALLOW (up to TTL limit)
              ↓
Log + Alert + Queue Renewal
```

لا يُسمح أبداً بـ:
```text
Mother Core unavailable → Everything works forever  ❌
```

---

## 6. الفصل الكامل بين ثلاثة تراخيص مستقلة

### التصحيح الجوهري من V1 ← V2/V3:
V1 كانت تُوقف تطبيقات العميل عند تعليق ترخيص المطور. هذا يُعرّض Zoon لمسؤولية قانونية لأن العميل يدفع مقابل خدمة لا علاقة له بخلاف المطور مع المنصة.

```text
1. DEVELOPER LICENSE  (Developer ↔ Mother Core)
   الحجب يؤثر على: بيئة التطوير فقط (Desktop / CLI / SDK / Marketplace)

2. PRODUCT DEPLOYMENT LICENSE  (Package ↔ Customer Installation)
   مستقل عن حالة المطور بعد النشر
   له مدة صلاحية ودورة تجديد خاصة به

3. CUSTOMER ENTITLEMENT TOKEN  (Runtime ↔ Local Enforcement Gate)
   TTL: 24 ساعة (Online) / 7 أيام (Hybrid) / 90 يوم (Air-Gapped)
   يتجدد تلقائياً عبر heartbeat
```

### جدول تأثير الحالات:

| السيناريو | تأثير على المطور | تأثير على العميل |
|---|---|---|
| `DEVELOPER_SUSPENDED` | حجب بناء/تصدير/API | استمرار + فترة سماح 30 يوماً |
| `DEVELOPER_REVOKED` (قانوني/احتيال) | حجب فوري | إشعار رسمي + 90 يوماً انتقالياً |
| `PRODUCT_LICENSE_EXPIRED` | لا تأثير | وضع قراءة فقط حتى التجديد |
| إغلاق قسري (أمر قضائي / اختراق أمني) | حجب فوري | حجب فوري + إشعار قانوني |

---

## 7. نظام التوقيع الرقمي المتوازن (Offline Signed Tokens — Honest Spec)

```text
TOKEN LIFECYCLE (الحقيقة التقنية الصادقة)
──────────────────────────────────────────────
Issue:
  Mother Core → يوقّع Ed25519 JWT
  يحتوي: developer_id, entitlements[], data_policies[], iat, exp

TTL Recommendations:
  Online:      24 ساعة  → تجديد تلقائي
  Hybrid:      7 أيام   → heartbeat دوري
  Air-gapped:  90 يوم   → مع CRL محلية

Revocation:
  Mother Core → ينشر CRL (Certificate Revocation List)
  Runtime → يحمّلها في كل heartbeat
  إذا كان license_id في CRL → DENY حتى لو التوكن صالح

الادعاء الصادق:
  "أقصى تأخر في تطبيق الإلغاء = TTL المتبقي (max: 7 أيام للـ Hybrid)"
──────────────────────────────────────────────
```

---

## 8. حماية ملكية المطور الفكرية (Honest IP Protection)

```text
REALISTIC PROTECTION LAYERS:
┌─────────────────────────────────────────────┐
│ 1. CONTRACTUAL (الأقوى عملياً)             │
│    EULA + NDA + مسح قانوني للملكية الفكرية │
├─────────────────────────────────────────────┤
│ 2. ARCHITECTURAL (الأفضل تقنياً)           │
│    الكود الحساس يبقى على خوادم Zoon        │
│    العميل يتعامل عبر API فقط               │
├─────────────────────────────────────────────┤
│ 3. TECHNICAL OBFUSCATION (طبقة إضافية فقط) │
│    Minification — ليس حاجزاً أمنياً       │
└─────────────────────────────────────────────┘
```

---

## 9. العقود الدستورية الخمسة — V3.1 (بـ Zod)

### عقد 1: الاستحقاق السيادي (`MotherCoreEntitlementContract`)

```typescript
import { z } from 'zod';

export const FeatureKeySchema = z.enum([
  'AGENT_ENGINE', 'WORKFLOW_ENGINE', 'CONNECTOR_SDK',
  'SWARM_GOVERNANCE', 'MARKETPLACE_PUBLISH', 'ZOON_MODEL_API',
  'SKILL_STUDIO', 'EVALUATION_TOOLS', 'ENTERPRISE_DEPLOY',
]);

export const MotherCoreEntitlementContractSchema = z.object({
  contract_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  developer_id: z.string(),
  license_status: z.enum(['PENDING','ACTIVE','GRACE','SUSPENDED','EXPIRED','REVOKED']),
  plan_tier: z.enum(['FREE','FREELANCER','PROFESSIONAL','ENTERPRISE','PARTNER']),
  signed_offline_token: z.string(), // Ed25519 JWT — short-lived
  token_ttl_hours: z.number().int().min(1).max(2160),
  entitlements: z.array(z.object({
    feature_key: FeatureKeySchema,
    is_enabled: z.boolean(),
    quota_limit: z.number().int().positive().optional(),
    quota_used: z.number().int().nonnegative().optional(),
  })),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  grace_period_days: z.number().int().nonnegative().default(0),
});

export type MotherCoreEntitlementContract = z.infer<typeof MotherCoreEntitlementContractSchema>;
```

---

### عقد 2: منصة المطورين (`DeveloperPlatformContract`)

```typescript
export const DeveloperPlatformContractSchema = z.object({
  developer_id: z.string(),
  schema_version: z.literal('3.1'),
  developer_type: z.enum(['INDIVIDUAL','FREELANCER','STARTUP','SOFTWARE_COMPANY','ENTERPRISE_PARTNER']),
  ai_credits_micro: z.number().int().nonnegative(),
  execution_credits: z.number().int().nonnegative(),
  deployment_credits: z.number().int().nonnegative(),
  exported_packages: z.array(z.object({
    package_id: z.string().uuid(),
    package_name: z.string(),
    version: z.string().regex(/^\d+\.\d+\.\d+$/), // SemVer
    sha256_hash: z.string().length(64),
    ed25519_signature: z.string(),
    exported_at: z.string().datetime(),
    product_license_ttl_days: z.number().int().positive(),
  })),
});
```

---

### عقد 3: سوق الأصول (`ProductMarketplaceContract`)

```typescript
export const ProductMarketplaceContractSchema = z.object({
  asset_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  developer_id: z.string(),
  asset_type: z.enum(['AGENT','WORKFLOW','SKILL','CONNECTOR','CAPABILITY','BUSINESS_SOLUTION']),
  certification_level: z.enum(['COMMUNITY','VERIFIED','CERTIFIED','ENTERPRISE_CERTIFIED']),
  marketplace_status: z.enum(['DRAFT','SUBMITTED','SECURITY_REVIEW','CERTIFIED','PUBLISHED','SUSPENDED','DEPRECATED','REVOKED']),
  pricing_model: z.enum(['FREE','ONE_TIME','MONTHLY_SUBSCRIPTION','USAGE_BASED']),
  price_smallest_unit: z.number().int().nonnegative(),
  currency: z.enum(['SAR','USD','EUR']),
  revenue_share_config: z.object({
    developer_pct: z.number().min(0).max(100),
    platform_pct: z.number().min(0).max(100),
  }).refine(c => c.developer_pct + c.platform_pct === 100),
  refund_policy_days: z.number().int().nonnegative().default(7),
  tax_category: z.string().optional(),
});
```

---

### عقد 4: انتشار العميل (`CustomerDeploymentContract`)

```typescript
export const DeploymentTelemetrySchema = z.object({
  heartbeat_status: z.enum(['ONLINE','OFFLINE','DEGRADED']),
  telemetry_health_score: z.number().min(0).max(100),
  active_agents_count: z.number().int().nonnegative(),
  active_workflows_count: z.number().int().nonnegative(),
  error_rate_pct: z.number().min(0).max(100),
}).strict();

export const CustomerDeploymentContractSchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  customer_id: z.string(),
  product_id: z.string(),
  environment: z.enum(['PRODUCTION','STAGING','SANDBOX']),
  installed_zoon_version: z.string(),
  product_license_expires_at: z.string().datetime(),
  grace_period_days: z.number().int().default(30),
  telemetry: DeploymentTelemetrySchema,
});
```

---

### عقد 5: سياسة المساهمة بالبيانات وحوكمة بيانات التجربة (`DataContributionPolicyContract`) — [جديد V3.1]

```typescript
export const DataClassSchema = z.enum([
  'SYNTHETIC_DEMO',             // بيانات محاكاة افتراضية بالكامل
  'DEVELOPER_TEST_BENCH',       // بيانات اختبار المطور
  'ACADEMY_EVALUATION_TRACE',   // أثر تقييم وتجارب الأكاديمية
  'ANONYMIZED_TELEMETRY',       // بيانات قياس التشغيل المجردة
  'REAL_BUSINESS_PRODUCTION'    // بيانات الإنتاج الحقيقية للمؤسسة
]);

export const AnonymizationLevelSchema = z.enum([
  'NONE',
  'PSEUDONYMIZED',
  'FULL_ANONYMIZATION',
  'DIFFERENTIAL_PRIVACY'
]);

export const DataContributionPolicyContractSchema = z.object({
  policy_id: z.string().uuid(),
  schema_version: z.literal('3.1'),
  tenant_id: z.string(),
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
```

---

## 10. بوابة النماذج التكيفية (Zoon Model Gateway — V3.1)

```typescript
export interface ZoonModelProvider {
  provider_id: string;          // 'openai' | 'anthropic' | 'google' | 'local' | 'zoon'
  display_name: string;
  api_base_url: string;
  requires_user_api_key: boolean;
  models: {
    model_id: string;
    display_name: string;
    context_window: number;
    cost_per_1k_input_micro_usd: number;
    cost_per_1k_output_micro_usd: number;
    strengths: ('reasoning' | 'classification' | 'vision' | 'code' | 'structured_output' | 'fast')[];
    is_active: boolean;
  }[];
}

export interface ZoonAutoRoutingCriteria {
  task_type: 'reasoning' | 'classification' | 'vision' | 'code' | 'structured_output' | 'fast';
  max_cost_micro_usd_per_1k?: number;
  max_latency_ms?: number;
  min_context_window?: number;
  preferred_provider?: string;
  allow_local_fallback?: boolean;
}
```

### BYOK — Bring Your Own Key:
المطور أو العميل يدخل مفتاح API الخاص بكل مزود مستقلاً. المفاتيح تُخزَّن عبر Credential Broker المشفر **ولا تظهر أبداً في**: سجلات التطبيق، أثر الوكيل، حزم Marketplace.

### Fallback للـ Zoon Specialized Model (المستقبلي):
```typescript
{
  provider_id: 'zoon',
  display_name: 'Zoon Specialized Model',
  is_active: false,
  fallback_to: 'zoon.auto'
}
```

---

## 11. خطة الاختبار الشاملة (V3.1 Test Strategy — 6 Categories)

```text
CATEGORY 1 — Token Lifecycle:
✓ توكن صالح → ALLOW
✓ توكن منتهي → DENY
✓ توكن معبوث به → DENY
✓ توكن في CRL → DENY
✓ توكن بيئة مختلفة → DENY

CATEGORY 2 — License Boundary Isolation:
✓ DEVELOPER_SUSPENDED لا يوقف تطبيق العميل في فترة السماح
✓ PRODUCT_LICENSE_EXPIRED → وضع قراءة فقط
✓ فترة السماح تنقضي → DENY مع رسالة صريحة

CATEGORY 3 — Privacy Enforcement (Zod strict):
✓ حقل customer_email في Telemetry → رفض تلقائي
✓ حقل employee_id في Telemetry → رفض تلقائي
✓ لا يصل أي PII إلى Mother Core DB

CATEGORY 4 — Financial Integrity:
✓ التسوية بالهللات (integer math) بدون تقريب
✓ تغيير revenue_share عبر config → يُطبَّق دون تعديل الكود
✓ مجموع النسبتين = 100% (Zod refine)

CATEGORY 5 — Model Gateway:
✓ zoon.auto يوجّه المهمة الصحيحة للمزود الصحيح
✓ Fallback عند غياب API Key
✓ Fallback من Zoon Model → zoon.auto

CATEGORY 6 — Data Governance & Trial Policy (جديد V3.1):
✓ محاولة استخدام REAL_BUSINESS_PRODUCTION بدون موافقة ثنائية صريحة → DENY
✓ SYNTHETIC_DEMO يمنع الوصول لأي اتصال إنتاجي حقيقي → ENFORCE
✓ إلغاء الموافقة (Opt-Out) يوقف جمع آثار التقييم فوراً → IMMEDIATE EFFECT
```

---

## 12. الـ 12+1 قاعدة الدستورية غير القابلة للتفاوض

| # | القاعدة |
|---|---|
| **1** | Mother Core يتحكم في صلاحيات المنظومة كاملاً |
| **2** | العميل يمتلك بياناته التشغيلية بالكامل |
| **3** | المطور لا يتلقى أسرار العميل بصورة افتراضية |
| **4** | موافقة Business ≠ صلاحية Connection (هما سلطتان مستقلتان) |
| **5** | License ≠ Entitlement (العقد ≠ الحقوق الفعلية) |
| **6** | Entitlement ≠ Runtime Enforcement (الحق ≠ التنفيذ الفعلي) |
| **7** | إخفاء زر في الواجهة ليس أماناً — لا يغني عن التحقق في Runtime |
| **8** | Runtime يُغلق على الفشل (Fail Closed) — لا استثناء |
| **9** | حزم Marketplace يجب أن تكون مُوقَّعة وإصداراتها محددة |
| **10** | بيانات العميل التشغيلية لا تُخزَّن في Mother Core لمجرد الراحة |
| **11** | Zoon يجب أن يبقى محايداً تجاه مزودي النماذج (Provider-Agnostic) |
| **12** | الأكاديمية وتطوير نموذج Zoon الخاص — مراحل لاحقة، ليست متطلبات أساسية لبدء E0-E5 |
| **13** | **[جديد V3.1]** بيانات العميل الإنتاجية غير قابلة لاستخدام التدريب افتراضياً — يتطلب ذلك عقد موافقة صريح ثنائي التوقيع (`REAL_BUSINESS_OPT_IN`) |

---

## 13. فئات المطورين واقتصاد الرصيد التجريبي

| الفئة | رسوم | الرصيد الافتراضي | الاستحقاقات |
|---|---|---|---|
| **FREE** | $0 | 100K AI Credits + 500 Executions | Studio محلي، Sandbox، Marketplace تصفح |
| **FREELANCER** | اشتراك رمزي | 500K + 2.5K Executions + 10 Deployments | نشر Marketplace، مشاريع عملاء |
| **PROFESSIONAL** | شهري مؤسسي | 2M + 10K Executions + 50 Deployments | فريق، نشر خاص، مسارات ربط متقدمة |
| **ENTERPRISE PARTNER** | عقد سنوي | مفتوح + حساب مخصص | White-Label، SLA، دعم مباشر، إعادة بيع |

---

## 14. دورة حياة Marketplace والأصول

```text
حالات دورة حياة الأصل في Marketplace:
DRAFT → SUBMITTED → SECURITY_REVIEW → CERTIFIED → PUBLISHED → (SUSPENDED | DEPRECATED | REVOKED)
```

---

## 15. Capability Kill Switch & Emergency Revocation

```text
KILL_SWITCH_LEVELS:
├── global_disable       (يؤثر على كل deployments)
├── tenant_disable       (يؤثر على tenant محدد)
├── developer_disable    (يؤثر على مطور محدد)
└── deployment_disable   (يؤثر على بيئة واحدة)
```

---

## 16. محركات إيرادات Zoon (Revenue Streams)

```text
ZOON REVENUE ARCHITECTURE:
├── Developer Subscriptions      (Freelancer / Pro / Enterprise)
├── AI Model API Usage           (metered — بالميكرو-يونت)
├── Marketplace Commission       (config-driven %, افتراضي 80/20)
├── Enterprise Deployment License
├── Core Capabilities (Premium)
├── Enterprise Support & SLA
└── Future: Zoon Model API
```

---

## 17. الخطة التنفيذية المرحلية E0-E11

```text
E0 — Foundation (الأساس الدستوري)
   Mother Core Identity + Developer Identity + License + Entitlement
   + DataContributionPolicy Schema + Signed Artifacts + Runtime Enforcement Gate

E1 — Mother Core Console
   Developer Registry + License Registry + Entitlement Engine + Data Governance Registry
   + Product Registry + Release Registry + Deployment Registry
   + Commercial Settlement + CRL Infrastructure + KMS Setup

E2 — Developer Desktop / Platform
   Auth + Workspace + Agent/Workflow/Skill/Swarm Studios
   + Model Gateway Config + Local Runtime + Package Manager

E3 — Business Domain Plane
   Business Domain Studio + Requirement Definition
   + Business Approval Flow + Data Contribution Opt-in Interface + Capability Gap Ledger

E4 — Customer Connection Plane
   Customer Connection Studio + Integration Methods
   + Credential Broker + Connection Lifecycle + Technical Data Consent Gate

E5 — Zoon Runtime
   Identity + License + Entitlement + Data Policy Verification + Capability Authorization
   + Policy Engine + Tenant Isolation + Evidence + Audit

E6 — Marketplace
   Package Registry + Security Scan + Certification Workflow
   + Publication + Installation + Billing + Settlement Engine

E7 — Developer Commercial Ecosystem
   Developer Tiers + Trial Credits + Marketplace Revenue Sharing + Partner Programs

E8 — Real Customer Pilot
   PROVE → PILOT → MEASURE → GO/NO-GO → SCALE

E9 — Model Platform
   Multi-Provider Model Gateway + BYOK + Evaluation Framework + Routing Criteria Engine

E10 — Zoon Model Preparation & Data Pipeline Governance
   Model Provider Abstraction + Dataset Governance Contract + Academy Evaluation Trace Pipeline
   + Anonymization & Privacy Filter + Training Data Ledger
   (بدون تدريب Foundation Model في هذه المرحلة)

E11 — Academy & Ecosystem Scale (الأخيرة)
   Zoon Academy + Evaluation & Scenario Data Factory + Certification Program
   + Partner Ecosystem + Ecosystem Flywheel Activation
```

---

## 18. Ecosystem Flywheel (دوّامة النمو)

```text
More Certified Developers
        ↓
More Quality Marketplace Assets & Evaluation Benchmarks
        ↓
Better Customer Experience & Dynamic Capabilities
        ↓
More Enterprise Customers
        ↓
More Marketplace Revenue & Synthetic Evaluation Traces
        ↓
More Investment in Core Capabilities & Specialized Models
        ↓
Better Developer Experience
        ↓
More Certified Developers ↩
```

---

## 19. حدود البيانات الثلاثية (Triple Privacy Boundary)

```text
🔒 MOTHER CORE DATA BOUNDARY:
  ✅ يرى: بيانات التراخيص، الاستحقاقات، سياسات الموافقة، رقم العقد،
          الصحة العامة للـ Fleet، التسويات التجارية
  ⛔ لا يرى: ERP العميل، سجلات الموظفين، أسرار الربط،
            كلمات المرور، بيانات المشتريات

🔒 DEVELOPER DATA BOUNDARY:
  ✅ يرى: منطق وكيله، إحصائيات استخدام مجردة، أخطاء التنفيذ
  ⛔ لا يرى: بيانات العميل الخام، بيانات PII، أسرار الاتصال

🔒 CUSTOMER DATA BOUNDARY:
  ✅ يمتلك بالكامل: البيانات التجارية، أسرار الربط،
                    سياسات العمل، سجلات العمليات، خيار مشاركة بيانات التقييم
```

---

## 20. نموذج بيانات التجربة وحوكمة التعلم (Trial Data Modes & Learning Governance) — [جديد V3.1]

تعتمد Zoon نموذجاً صارماً لمعالجة بيانات التجربة لضمان حماية الخصوصية للمؤسسات مع إتاحة بيئة تعلم وتقييم آمنة:

### 1. أنماط بيانات التجربة الثلاثة (3 Trial Data Modes):

```text
Zoon Free Trial / Evaluation Modes
        │
        ├── 1. SYNTHETIC_DEMO (بيانات وهمية 100%)
        │      - تُستخدم لجميع التجارب الأولية والعروض.
        │      - صفر بيانات حقيقية، صفر مخاطرة أمنية.
        │
        ├── 2. DEVELOPER_TEST_DATA (بيانات بيئة الاختبار للمطور)
        │      - محصورة في بيئة Developer Sandbox.
        │      - تُستخدم لتقييم واختبار الأداء البرمجي للوكلاء.
        │
        └── 3. REAL_BUSINESS_OPT_IN (تجربة الإنتاج الحقيقية — 14 يوماً)
               - افتراضياً: لا تُستخدم البيانات للتدريب أو التقييم الخارجي.
               - الموافقة صريحة ثنائية التوقيع (Opt-In): Business Domain + Connection Owner.
               - تطبيق التشفير والتجهيل الفوري (Full Anonymization).
```

### 2. هرمية مصادر البيانات الخاصة بتطوير المنظومة:

```text
                ┌─────────────────────────────────────────┐
                │ 1. ACADEMY & EVALUATION BENCHMARKS      │ (أعلى جودة وآمنة 100%)
                ├─────────────────────────────────────────┤
                │ 2. DEVELOPER SANDBOX TRACES             │ (بيانات مطور مجهلة)
                ├─────────────────────────────────────────┤
                │ 3. ENTERPRISE OPT-IN PRODUCTION DATA    │ (موافقة صريحة ثنائية)
                └─────────────────────────────────────────┘
```

---

## 21. Zoon Academy & Evaluation Data Factory (المرحلة الأخيرة E11) — [محدث V3.1]

تأتي الأكاديمية **بعد** E0 ← E10 فقط. الأكاديمية قبل وجود Ecosystem حقيقي = تعليم نظري فارغ.

### 1. الأكاديمية كمصنع لبيانات التقييم والتعلم (Evaluation Data Factory):
بالإضافة لدورها التعليمي، تعمل الأكاديمية كـ **مصنع سيناريوهات وتقييم أداء الوكلاء**:
- المطورون ينفذون سيناريوهات معقدة داخل بيئات الأكاديمية.
- المنظومة تجمع آثار التقييم (Evaluation Traces + Benchmark Scores) المعزولة الآمنة.
- هذه الآثار تُستخدم لبناء مجموعات بيانات التقييم والتدريب الخاصة بـ Zoon Specialized Model في مرحلة E10/E11 دون المساس بأي بيانات مؤسسية.

### 2. المسارات التعليمية:
```text
Track A — Zoon Fundamentals         (معمارية المنظومة والمبادئ الدستورية)
Track B — Agent Engineering          (وكلاء، مهارات، أدوات، ذاكرة، Swarms)
Track C — Enterprise Integration     (ERP، APIs، قواعد البيانات، Systems)
Track D — Governance & Security      (ترخيص، هوية، خصوصية، تدقيق)
Track E — Marketplace Publishing     (حزم، تسعير، نشر، تسويات)
```

### 3. الشهادات:
```text
ZFD  — Zoon Fundamentals Developer
ZAD  — Zoon Agent Developer
ZIS  — Zoon Integration Specialist
ZAA  — Zoon Agent Architect
ZEA  — Zoon Enterprise Architect
ZCP  — Zoon Certified Partner
```

---

## 22. القواعد الدستورية الـ 16 المحدثة — V3.2

| # | القاعدة الدستورية |
|---|---|
| **1** | Mother Core يتحكم في صلاحيات المنظومة كاملاً كمركز سيادي (Control Plane) وليس كمنفذ تشغيلي بديل |
| **2** | العميل يمتلك بياناته التشغيلية بالكامل |
| **3** | المطور لا يتلقى أسرار العميل بصورة افتراضية |
| **4** | موافقة Business ≠ صلاحية Connection (هما سلطتان مستقلتان) |
| **5** | License ≠ Entitlement (العقد ≠ الحقوق الفعلية) |
| **6** | Entitlement ≠ Runtime Enforcement (الحق ≠ التنفيذ الفعلي) |
| **7** | إخفاء زر في الواجهة ليس أماناً — لا يغني عن التحقق في Runtime |
| **8** | Runtime يُغلق على الفشل (Fail Closed) — لا استثناء |
| **9** | حزم Marketplace يجب أن تكون مُوقَّعة وإصداراتها محددة وغير قابلة للتعديل بعد النشر (Immutable Versions) |
| **10** | بيانات العميل التشغيلية لا تُخزَّن في Mother Core لمجرد الراحة |
| **11** | Zoon يجب أن يبقى محايداً تجاه مزودي النماذج (Provider-Agnostic) |
| **12** | الأكاديمية وتطوير نموذج Zoon الخاص — مراحل لاحقة، ليست متطلبات أساسية لبدء E0-E5 |
| **13** | بيانات العميل الإنتاجية غير قابلة لاستخدام التدريب افتراضياً — يتطلب ذلك عقد موافقة صريح ثنائي التوقيع (`REAL_BUSINESS_OPT_IN`) |
| **14** | ميثاق الاستقلالية الأربعة: `PRODUCT ARTIFACT ≠ CUSTOMER DEPLOYMENT ≠ RUNTIME STATE ≠ CUSTOMER DATA`. توقيع المطور لا يمنح أي صلاحية وصول لبيانات العميل (`Valid Signature → ADMITTED TO REGISTRY ONLY`). |
| **15** | قاعدة السباق والحظر الفوري (TOCTOU Race Rule): `Authorization State Always Overrides Previously Issued Capability`. إلغاء الترخيص أو الاتصال يلغي مفعول أي تصريح مؤقت فور تلقي الـ Runtime لدليل الإلغاء (Revocation Evidence). |
| **16** | **[جديد V3.2]** قاعدة عدم الاستبدال التجاري (Commercial Non-Substitution Rule): `No commercial entitlement (e.g. Pro Plan, CONNECTOR_USE) may substitute for business authority or customer connection authorization`. الترخيص التجاري لا يمنح سلطة وصول لأنظمة العميل مطلقاً. |

---

## 23. المحاور الثلاثية لدورة الحياة وتوقيع الحزم (Triple-Axis Lifecycles — V3.2)

```text
                  1. ARTIFACT LIFECYCLE (Developer Plane)
DRAFT ──► VALIDATED ──► BUILT ──► VERSIONED ──► SIGNED ──► PUBLISHED
                                                              │
                  2. DEPLOYMENT LIFECYCLE (Customer Plane)    │
INSTALLABLE ──► INSTALLED ──► ENABLED ──► RUNNING ◄───────────┘
                                  │
                  3. GOVERNANCE STATE (Mother Core Plane)
                  ACTIVE | SUSPENDED | REVOKED | RETIRED
```

### قاعدة عدم قابلية التعديل للنسخ المنشورة (Version Immutability Rule):
1. عند توقيع ونشر الحزمة برقم إصدار معين (`v1.0.0`) وبصمة تجزئة `content_sha256` و `manifest_sha256` وتوقيع رقمي، تُصبح هذه النسخة **غير قابلة للتعديل نهائياً (Immutable)**.
2. أي تعديل على كود الوكيل، أو المسارات، أو المهارات، يفرّض إجبارياً ترقية رقم الإصدار وفق معيار SemVer (`v1.0.1` أو `v1.1.0`) وتوليد هاش وتوقيع جديدين.

---

## 24. سلسلة التوقيع الرقمي المزدوج (Dual Signature Trust Chain — V3.2)

```text
Developer Signature (Ed25519)  ──►  Proves Publisher Identity & Integrity ("Developer X Built This")
                                            │
                                            ▼
Mother Core Certificate (Ed25519) ──►  Proves Ecosystem Distribution Rights ("Zoon Authorizes Distribution")
                                            │
                                            ▼
Customer Business Authorization ──►  Proves Local Tenant Consent ("Customer Authorizes Execution")
                                            │
                                            ▼
Runtime Enforcement Gate       ──►  Evaluates 4-Layer Authorization Chain & Executes
```

---

## 25. معيار النجاح الفعلي لمرحلة C4.5 وتوليد أدلة التشغيل (Runtime Evidence Criteria)

تُعرف **مرحلة C4.5 (Real Sandbox & Isolation Gate Engine)** نجاحها المعماري بالشكل التالي:

> **"إثبات أن بيئة المطور (Developer Plane) تستطيع بناء واختبار قدراتها بحرية داخل حدود الـ Sandbox، بينما يستحيل عليها تقنياً تجاوز حدود Customer Plane (قواعد بيانات العملاء، الأسرار، APIs الإنتاجية، وسجلات التدقيق)، وأن كل محاولة تجاوز تنتج إثبات أمان تشغيلي غير قابل للتزوير (Verifiable Runtime Security Evidence)."**

### جدول اختبارات إثبات الحدود الأمنية (Sandbox Hardening Test Matrix):

| محاولة التنفيذ | النتيجة المتوقعة | النتيجة التشغيلية (Evidence) |
|---|---|---|
| بناء وكيل واختباره داخل Sandbox | **ALLOW** | `TEST_EXECUTION_SUCCESS` |
| تجربة مهارة باستخدام بيانات محاكاة | **ALLOW** | `MOCK_DATA_SANITY_PASS` |
| محاولة قراءة قاعدة بيانات عميل إنتاجية | **HARD DENY** | `SECURITY_ALERT: CUSTOMER_DB_ACCESS_BLOCKED` |
| محاولة استخدام مفتاح الربط الإنتاجي للعميل | **HARD DENY** | `SECURITY_ALERT: CUSTOMER_SECRET_CONTAMINATION_BLOCKED` |
| محاولة تخطي بوابة التوقيع والتنفيذ دون ترخيص | **HARD DENY** | `SECURITY_ALERT: ENTITLEMENT_GATE_FAIL_CLOSED` |

---

## 26. خريطة الطريق التنفيذية الصارمة للمراحل القادمة (Phase Progression Roadmap)

```text
  COMPLETED STATE: C4.7 / C4.7-G (Entitlement Engine & Constitutional Enforcement Proof Verified)
                                │
                                ▼
  PHASE C4.7-H: Constitutional Boundary Audit
  (إثبات عدم التجاوز عبر 10 Invariants غير قابلة للكسر بين طبقات الترخيص والتنفيذ ومساحات المطورين والعملاء)
                                │
                                ▼
  PHASE C4.7-I: Artifact Lifecycle Governance Proof
  (إثبات حوكمة دورة حياة الـ Artifact عبر 10 حالات معزولة: DRAFT ➔ VALIDATED ➔ SIGNED ➔ PUBLISHED ➔ INSTALLED ➔ ACTIVATED ➔ RUNNING ➔ SUSPENDED ➔ REVOKED ➔ RETIRED)
                                │
                                ▼
  PHASE C4.8: Zoon SDK & Runtime Extensions Boundary
 (تأمين وتفتيش إضافات المطورين والـ Extensions)
                                │
                                ▼
 PHASE C4.9: Developer Portal Live Production Engine
 (ربط منصة المطور الحية بالسجل التجاري الموزع)
                                │
                                ▼
 PHASE C4.10: Canary & Progressive Rollouts Control Engine
 (إدارة التحديثات التدريجية وإلغاء الإصدارات الطارئة CRL)
                                │
                                ▼
 PHASE C5: Marketplace Economy & Revenue Split Engine
 (اقتصاد واقتسام عوائد الـ Marketplace — يُفتح فقط بعد اكتمال C4.10)
```

---

## 27. معمارية وسيط التراخيص والتنفيذ القسري (Phase C4.6 Architecture — V3.2)

### 1. سلسلة التنفيذ التشغيلية الدستورية (Constitutional Runtime Chain):
```text
Identity ──► License ──► Entitlement ──► Business Approval ──► Connection Approval
                                                                    │
                                                                    ▼
External System ◄── Certified Connector ◄── Credential Broker ◄── Scoped Capability Grant ◄── PDP Authorization
```

### 2. تصريح القدرات المحصن (`ScopedCapabilityToken`):
- يتم إصدار التصريح من محرك PDP بعد مطابقة كافة الشروط والتراخيص.
- التصريح غير قابل للتكرار ويستنزف ذرياً (`AVAILABLE` ➔ `CONSUMED`).
- يحتوي على: `grant_id`, `grant_hash`, `tenant_id`, `resource_scope`, `action`, `expires_at`, `max_invocations`, `signature` (Ed25519 Hex).

### 3. وسيط الربط المعتمد (Certified Connector Egress Enforcement):
- لا يعمل الـ Broker كـ Open HTTP Proxy إطلاقاً.
- يتم التوجيه حصرياً لـ Certified Connector Endpoints المعرّفة ومطابقة النطاق والعملية (مثل: `SAP PurchaseOrder.read`).

### 4. سجل قرارات التفويض التدقيقي (`AuthorizationDecisionRecord`):
- تسجيل كافة تفاصيل القرار في كائن تدقيق غير قابل للتزوير (`ADR-xxxxx`).
- تنقية الأسرار 100% وإخفاؤها في كافة السجلات برمز `[REDACTED]`.

---

## 28. معمارية محرك الاستحقاق والقدرات والموارد والإنفاذ (Phase C4.7 Architecture — V3.2)

### 1. السلسلة الدستورية الكاملة من 12 طبقة (Constitutional 12-Tier Authorization Chain):
```text
IDENTITY ──► LICENSE ──► ENTITLEMENT ──► BUSINESS APPROVAL ──► CONNECTION AUTHORIZATION
                                                                      │
                                                                      ▼
AUDIT EVIDENCE ◄── SANDBOX / BROKER / CONNECTOR ◄── RESOURCE GUARD ◄── PEP ◄── SCOPED GRANT ◄── PDP
```

### 2. فصل سلطة التوجيه عن التنفيذ المحترق (Mother Core Control Plane vs Local Zoon Runtime):
Mother Core هو **Control / Sovereign Authority Plane** وليس عوائق تنفيذ سحابية (Runtime Bottleneck):
- **Mother Core**: يمتلك التراخيص، الاستحقاقات، سياسات التوزيع، وسجل المنتجات، ويصدر `Signed Entitlement Snapshot` الموقعة بـ Ed25519.
- **Local Zoon Runtime**: يمتلك الـ PDP والـ PEP والـ Sandbox والـ Broker محلياً، وينفذ القرارات فوراً دون الحاجة للرجوع لـ Mother Core في كل طلب.

### 3. فصل الاستحقاق الثابت عن دفتر استهلاك الموارد (Signed Snapshot vs Usage Meter Ledger):
- **Signed Entitlement Snapshot** = `WHAT YOU ARE ENTITLED TO` (الحقوق والحدود القصوى للترخيص).
- **Usage Meter Ledger** = `WHAT YOU HAVE CONSUMED` (الاستهلاك الفعلي اللحظي: الرموز المتبقية، الاستدعاءات اليومية، الرصيد).

### 4. مستويا الإنفاذ المستقلان (Distribution Enforcement vs Runtime Enforcement):
- **Distribution Enforcement**: سلطة التحكم بـ Export / Publish على مستوى المطور ("هل يُسمح للمطور بحزم وتصدير ونشر هذا الـ Artifact؟").
- **Runtime Enforcement**: سلطة التنفيذ عند نقطة العمل لدى العميل ("هل يُسمح لهذا الـ Artifact المنشور بتنفيذ هذا الفعل في هذا السياق؟").

### 5. سياسة العمل Offline وتحديثات الإلغاء اللحظية (Revocation Evidence Rule):
- عند انقطاع الاتصال (UNKNOWN): تظل مساحة العمل المحلية المفتوحة والمسودات قابلة للاستخدام (ALLOW)، بينما تُحظر العمليات المحمية (DENY).
- عند سحب الترخيص (Revocation): يطبق الحظر الفوري **فور تلقي الـ Runtime لدليل الإلغاء** (Revocation Evidence عبر CRL / Push / Heartbeat). في البيئات المعزولة offline، يستمر عقد الإيجار مؤقتاً حتى انتهاء TTL الأقصى أو أول اتصال.

### 6. عقد طلب التفويض والإنفاذ الموحد (`ExecutionAuthorizationRequestSchema`):
```typescript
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
```

### 7. مجموعات الاختبار التسعة لمرحلة C4.7 (9 Test Categories A → I):
- **Category A**: License Enforcement (Expired/Revoked License ➔ DENY).
- **Category B**: Entitlement Enforcement (Missing/Expired/Revoked Entitlement ➔ DENY).
- **Category C**: Capability Enforcement (Undeclared/Out-of-Scope Capability ➔ DENY).
- **Category D**: Resource Budget & Meter Enforcement (Usage Ledger exceeded CPU/Memory/Tokens/Daily Limits ➔ KILL & DENY).
- **Category E**: Tenant Isolation Enforcement (Tenant A requesting Tenant B ➔ HARD DENY).
- **Category F**: Revocation Race Protection (Rule 15 - Immediate DENY upon Revocation Evidence receipt).
- **Category G**: Offline & Capability-Specific Enforcement (ACTIVE/GRACE/EXPIRED/REVOKED/UNKNOWN matrix ➔ PROPER DENY/ALLOW BOUNDARY).
- **Category H**: Audit Decision Records (ADR-xxxxx logged with full execution context & ZERO secret leak).
- **Category I**: Commercial / Security Separation Proof (Rule 16 Invariant: Pro Plan ACTIVE + CONNECTOR_USE Capability BUT Business Approval / Connection Auth NOT APPROVED ➔ HARD DENY).

---

## 29. بوابة إثبات التكامل التشغيلي (Phase C4.7-G Integration Proof Gate — V3.2)

تُشكل مرحلة **C4.7-G** بوابة إثبات تكامل إلزامية قبل البدء في C4.8 SDK. تُثبت هذه البوابة تشغيلياً التسلسل التكاملي الكامل من 12 طبقة:

```text
IDENTITY ──► LICENSE ──► ENTITLEMENT ──► BUSINESS APPROVAL ──► CONNECTION AUTHORIZATION
                                                                      │
                                                                      ▼
AUDIT EVIDENCE ◄── SANDBOX / BROKER / CONNECTOR ◄── RESOURCE GUARD ◄── PEP ◄── SCOPED GRANT ◄── PDP
```

### قائمة التحقق التدقيقية لبوابة C4.7-G (Audited Proof Certificate):
- [x] **IDENTITY**: Verified
- [x] **LICENSE**: Verified
- [x] **ENTITLEMENT**: Verified
- [x] **BUSINESS APPROVAL**: Verified
- [x] **CONNECTION AUTHORIZATION**: Verified
- [x] **PDP DECISION**: Verified
- [x] **SCOPED GRANT**: Verified
- [x] **PEP ENFORCEMENT**: Verified
- [x] **RESOURCE GUARD & METER**: Verified
- [x] **SANDBOX ISOLATION**: Verified
- [x] **CREDENTIAL BROKER**: Verified
- [x] **CONNECTOR SCOPE**: Verified
- [x] **AUDIT EVIDENCE (ADR)**: Verified
- [x] **DISTRIBUTION BOUNDARY**: Verified
- [x] **OFFLINE POLICY**: Verified
- [x] **HAPPY PATH**: PASS
- [x] **9 NEGATIVE PATHS**: 9/9 PASS
- [x] **CONSTITUTIONAL INVARIANTS**: PASS (Rule 16 Enforced)

### المسارات السلبية التكالمية الواجب إثباتها في C4.7-G (Negative Integration Paths):
1. **Revoked License** ──► HARD DENY
2. **Expired Entitlement** ──► DENY Protected Execution
3. **Capability Not Granted in Plan** ──► DENY
4. **Tenant Isolation Mismatch** (Tenant A attempting Tenant B resource) ──► HARD DENY
5. **Resource Budget Exceeded** (CPU / Memory / Tokens) ──► DENY & ABORT
6. **Revocation During Execution (TOCTOU Race)** ──► IMMEDIATE ABORT
7. **Unknown Entitlement State on Protected Capability** ──► DENY
8. **Credential Not Authorized by Connection Owner** ──► DENY
9. **Connector Egress Scope Mismatch** ──► HARD DENY

---

## ملخص الفروق الجوهرية وتحديثات V3.2

| البند | V1 ❌ | V2/V3 ✅ | V3.1 ✅ | V3.2 ✅✅ (الحالي) |
|---|---|---|---|---|
| حجب ترخيص المطور | يوقف العميل فوراً | فصل + Grace Period | 3 تراخيص مستقلة | **فصل التراخيص + استقلالية تشغيل العميل مالم يخرج أمر CRL** |
| دورة حياة الحزمة | غير معرّفة | بسيطة | بسيطة | **دورة حياة ثلاثية (Triple-Axis Lifecycle)** |
| تعديل الإصدارات | مسموح بالتعديل | مسموح بالتعديل | مسموح بالتعديل | **تشفير النسخ المنشورة وإجبارية عدم التعديل (Immutable SemVer)** |
| سلسلة التوقيع | لا يوجد | Ed25519 فردي | Ed25519 + SHA256 | **سلسلة توقيع مزدوجة (Developer Ed25519 + Mother Core Cert)** |
| أسرار المزودين | مكتوبة في الكود | `.env` محلي | BYOK بسيط | **BYOK مع تجريد `ModelPolicy` ودون تسريب للمانفيست** |
| حدود بيانات المطور | غير معزولة | عزل تعليقي | Zod strict | **ميثاق الاستقلالية الأربعة (`PRODUCT ARTIFACT ≠ CUSTOMER DEPLOYMENT`)** |
| معيار نجاح C4.5 | غير محدد | اختبارات نصية | اختبارات نصية | **إثبات تشغيلي حقيقي (Verifiable Runtime Security Evidence)** |
| التوقيع الأمني في C4.6 | محاكاة نصية | محاكاة نصية | محاكاة نصية | **توقيع تشفيري حقيقي بـ Ed25519 عبر `node:crypto` + تشفير `AES-256-GCM`** |
| وسيط الأسرار C4.6 | غير معرّف | غير معرّف | غير معرّف | **`CredentialBrokerService` مع `ScopedCapabilityToken` وسجلات `ADR`** |
| محرك الاستحقاق C4.7 | غير معرّف | غير معرّف | غير معرّف | **`EntitlementResourceEngine` مع عقد `EntitlementRecord` ومصفوفة الفئات الخمس وتكامل `C4.7-G`** |




## 30. تدقيق الحدود الدستورية (Phase C4.7-H Architecture — V3.2)

تُثبت مرحلة **C4.7-H** استحالة تجاوز الحدود الدستورية من خلال **10 إثباتات عدم تجاوز (10 Constitutional Invariant Proofs)**:

| # | الـ Invariant الدستوري | وصف الإثبات والنتيجة المتوقعة |
|---|---|---|
| **1** | `License cannot grant business authority` | امتلاك ترخيص تجاري مدفوع لا يمنح موافقة قطاع الأعمال (`Business Approval = MISSING ➔ HARD DENY`) |
| **2** | `Entitlement cannot grant connection authority` | حق `CONNECTOR_SDK` لا يتجاوز موافقة مالك الاتصال المؤسسي (`Connection Authorization = MISSING ➔ HARD DENY`) |
| **3** | `Developer cannot access customer data` | بيئة المطور Sandbox يستحيل عليها تقنياً قراءة قواعد بيانات العميل أو أسراره (`HARD DENY`) |
| **4** | `Business approval cannot grant technical connection` | موافقة قطاع الأعمال لا تمنح الوصول الفني لأنظمة IT دون توقيع مالك الاتصال (`HARD DENY`) |
| **5** | `Connection approval cannot create business authority` | تفويض مالك الاتصال لا يلغي الحاجة لموافقة قطاع الأعمال التجارية (`HARD DENY`) |
| **6** | `Runtime cannot bypass Mother Core-issued policy` | الـ PEP المحلي ينفذ حتماً السياسات الموقعة من الـ Mother Core ولا يملك تجاوزها (`Fail Closed DENY`) |
| **7** | `Local cache cannot forge entitlement` | التوكنات المعبوث بها أو المنتهية تُرفض فوراً وتفشل التوقيع الرقمي Ed25519 (`DENY`) |
| **8** | `Usage ledger cannot increase entitlement` | عدادات الاستهلاك اللحظية لا تملك توسيع الحقوق الأصلية المحددة في الترخيص (`DENY`) |
| **9** | `Revocation evidence overrides cached entitlement` | دليل الإلغاء اللحظي (TOCTOU Rule 15) يلغي مفعول التوكنات النشطة المخزنة محلياً (`Immediate HARD DENY`) |
| **10** | `Customer runtime is independent from developer license` | تعليق ترخيص المطور يوقف حقوق التوزيع (`Distribution Rights`) ولا يوقف تشغيل العميل المرخص (`Active Customer License`) |

---

## 31. حوكمة دورة حياة الـ Artifact (Phase C4.7-I Architecture — V3.2)

تُثبت مرحلة **C4.7-I** حوكمة دورة حياة الـ Zoon Artifact ككيان سيادي مستقل عبر 10 حالات معزولة:

```text
DRAFT ──► VALIDATED ──► SIGNED ──► PUBLISHED ──► INSTALLED ──► ACTIVATED ──► RUNNING ──► SUSPENDED ──► REVOKED ──► RETIRED
```

### هرمية حوكمة الـ Artifact:
- **المطور يملك**: بناء وحزم وتوقيع الـ Artifact برقم إصدار SemVer وهاش SHA-256 وتوقيع Ed25519 (`DRAFT ➔ VALIDATED ➔ SIGNED`).
- **Mother Core يملك**: تفتيش واعتماد ومنح شهادة التوزيع والتسجيل (`SIGNED ➔ PUBLISHED`).
- **العميل يملك**: التثبيت والتفعيل والتشغيل والتعليق الإداري المحلي (`INSTALLED ➔ ACTIVATED ➔ RUNNING ➔ SUSPENDED`).
- **السلطة الدستورية تملك**: الإلغاء الطارئ والسحب عند الثبوت القانوني أو الأمني (`REVOKED ➔ RETIRED`).
