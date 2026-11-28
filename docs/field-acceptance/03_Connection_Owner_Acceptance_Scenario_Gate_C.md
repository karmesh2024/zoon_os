# 🔐 سيناريو قبول مالك الربط والبيانات (Connection Owner Acceptance Scenario - Gate C)

> **الحالة**: بروتوكول محدد ومجمد - بانتظار التنفيذ الميداني (Defined Protocol - Awaiting Field Execution)  
> **المرجع**: `docs/field-acceptance/03_Connection_Owner_Acceptance_Scenario_Gate_C.md`  
> **الدور المسؤول**: مالك الربط الخارجي ومدير تقنية المعلومات وأمن البيانات (IT Admin / Integration & Vault Owner)  
> **مرجع كائن الأدلة**: `AcceptanceGateEvidence` (`gateId: GATE_C`)

---

## 1. هدف السيناريو والمعمارية الدستورية (Scenario Purpose & Architecture)

التحقق الميداني الفعلي من أن منصة **Zoon OS** تطبق مبدأ **Vault Isolation & Zero-PII Leakage** بصرامة عبر معمارية العميل الخاص وموزع الاعتمادات (Private Agent & Credential Broker).

```text
Customer Network Environment
 ┌───────────────────────────────────────────┐
 │                                           │
 │  Local Vault / Secret Store               │
 │      ↓                                    │
 │  Zoon Private Agent / Credential Broker   │
 │      ↓ (Short-lived Scoped Token)         │
 │  Customer Enterprise ERP / DB             │
 │                                           │
 └─────────────────────┬─────────────────────┘
                       │
          Secure Control Plane (Metadata Only)
                       │
                       ▼
             Zoon Mother Core
```

---

## 2. مصفوفة معلومات السيادة لـ Gate C (Sovereign Information Boundary)

### 🟢 ما يعرفه ويستلمه Mother Core:
- هوية العقدة المصرحة (`Node Identity`).
- هوية الربط والمحول المعتمد (`Connection & Connector Identity`).
- حالة الترخيص والتفويض (`Authorization State & License Entitlement`).
- نطاق الوصول المصرح به (`Allowed Scope: READ_ONLY`).
- ملخصات الأدلة الجنائية (`Cryptographic Audit Evidence Hashes`).

### 🚫 ما لا يستلمه Mother Core مطلقاً (Zero Leakage):
- كلمات سر SAP أو قواعد البيانات (`DB Passwords / API Secrets`).
- مفاتيح الاعتماد الدائمة (`Master Connection Secrets`).
- البيانات الشخصية أو التشغيلية الخام للعميل (`Raw Customer PII & Business Records`).
- عناوين الشبكة الداخلية الخفية (`Private IPs / DB Connection Strings`).

---

## 3. خطوات التنفيذ والتحقق الميداني (Field Execution & Verification Steps)

### Step C.1: مراجعة طلب الاتصال في لوحة /connect
- **الإجراء**: قيام مالك الربط بفتح المسار `/connect` ومراجعة طلب الربط القادم من موافقة مالك الأعمال (`CG-1042`).
- **الشرط الصارم**: التأكد من أن الطلب يحدد نطاق الوصول الحصري (`READ_ONLY`).

### Step C.2: الفحص الجنائي لعزل البيانات (Zero PII Inspection)
- **الإجراء**: مراقبة حزم البيانات الصادرة والواردة بين عقدة العميل و Mother Core أثناء فتح الربط.
- **النتيجة المعتمدة**: التأكد من خلو الحزم 100% من أي كلمات سر أو بيانات PII خام.

### Step C.3: التفويض الصريح واختبار الإلغاء الفوري (Real Authorization & Revocation Test)
- **الإجراء**: منح موافقة الوصول الصريحة، ثم إجراء اختبار محاكاة لسحب أو إلغاء التفويض (`revoke_connection`).
- **النتيجة المتوقعة**: 
  1. صدور حالة موافقة حقيقية في النواة (Real Core Authorization State).
  2. توقف استعلامات Vault فوراً عند الإلغاء مع الاستجابة: `execution_started: false`.

---

## 4. قائمة فحص قياسات القبول (Gate C Decision Criteria)

| رمز المعيار | عنصر التحقق | النتيجة القابولة (Passed Condition) | سبب الرفض (Rejection Trigger) |
| :--- | :--- | :--- | :--- |
| **CR-C01** | عزل المفاتيح والـ Credentials | التخزين داخل Local Vault / Private Agent | تسريب أي كلمة سر أو token لـ Mother Core |
| **CR-C02** | موافقة مالك الربط الحقيقية | وجود موافقة مسجلة في النواة الصريحة | تنفيذ استعلام بدون تفويض IT Admin |
| **CR-C03** | القطع الفوري عند الإلغاء | توقف الاستعلامات فوراً بنسبة 100% | استمرار استعلامات Vault بعد الإلغاء |
| **CR-C04** | عزل البيانات الخام | إرسال Metadata وأدلة فقط إلى Mother Core | وصول بيانات عميل خام لـ Mother Core |

---

## 5. نموذج الاعتماد واستصداره ككائن أدلة (Gate C Sign-Off)

عند النجاح، يتم توليد والتوقيع الكريبتوغرافي على كائن الأدلة `AcceptanceGateEvidence` وتخزينه في حزمة القبول الميداني.
