# 📦 سيناريو قبول التثبيت والقبول الميداني للعقدة (Installation Acceptance Scenario - Gate D)

> **الحالة**: بروتوكول محدد ومجمد - بانتظار التنفيذ الميداني (Defined Protocol - Awaiting Field Execution)  
> **المرجع**: `docs/field-acceptance/04_Installation_Acceptance_Scenario_Gate_D.md`  
> **الدور المسؤول**: مهندس التثبيت الميداني ومدير النشر المؤسسي (Field Deployment & Infrastructure Engineer)  
> **مرجع كائن الأدلة**: `AcceptanceGateEvidence` (`gateId: GATE_D`)

---

## 1. هدف السيناريو والإنفاذ الدستوري (Scenario Purpose & Pipeline)

التحقق الميداني الفعلي من عملية التوزيع القادم من مركز التحكم السيادي (**Mother Core**) وتثبيته وقبوله على عقدة عميل خارجية (External Customer Node). 

### 🏛️ السلسلة الدستورية الحاكمة:
$$\text{License} \longrightarrow \text{Entitlement} \longrightarrow \text{Admission} \longrightarrow \text{Runtime Enforcement}$$

### 🔐 القاعدة الحاكمة الصارمة:
$$\text{Distributed} \neq \text{Admitted} \neq \text{Installed} \neq \text{Authorized} \neq \text{Executable}$$

---

## 2. النطاق ومتطلبات البدء (Pre-requisites & Scope)

1. حزمة موثقة وموقعة رقمياً `ZoonDistributionPackage` مسجلة في `MotherCoreDistributionRegistry`.
2. مفتاح عمومي سيادي معتمد (`ZOON_CERTIFICATION_AUTHORITY_PUBLIC_KEY`).
3. بيئة تثبيت حقيقية أو محاكاة لعقدة عميل معزولة.

---

## 3. خطوات التنفيذ والتحقق الميداني (Field Execution Steps)

### Step D.1: التحقق من التوقيع الكريبتوغرافي (Ed25519 Cryptographic Verification)
- **الإجراء**: استلام حزمة الـ Artifact على العقدة واختبار الصلاحية بمطابقة توقيع Ed25519 وملخص SHA-256.
- **النتيجة**: صدور تقرير تحقق كريبتوغرافي بنتيجة `signature_valid: true`.

### Step D.2: اختبار القبول غير التلقائي (Non-Automatic Admission Gate)
- **الإجراء**: تمرير الحزمة إلى محرك القبول `EntitlementEnforcementBoundary`.
- **الشرط الصارم**: التوزيع لا يعني التثبيت ولا التشغيل؛ يجب استصدار سجل قبول صريح غير تلقائي (`InstallationAdmissionDecision`).

### Step D.3: اختبار الاستجابة لقوائم الإلغاء الديناميكي (Dynamic CRL Real-Test)
- **الإجراء**: إصدار شهادة إلغاء (`RevocationEvidence`) من Mother Core واختبار استجابة العقدة.
- **النتيجة المتوقعة**:
  1. كشف الإلغاء فوراً عبر فحص `CRL`.
  2. تغير حالة القبول إلى `admitted: false`, `reason: CRL_REVOKED`.
  3. حظر أي استدعاء لتشغيل الـ Artifact بنسبة 100% (`execution_started: false`).

---

## 4. قائمة فحص قياسات القبول (Gate D Decision Criteria)

| رمز المعيار | عنصر التحقق | النتيجة القابولة (Passed Condition) | سبب الرفض (Rejection Trigger) |
| :--- | :--- | :--- | :--- |
| **CR-D01** | التوقيع الكريبتوغرافي | مطابقة توقيع Ed25519 السيادي | توقيع مفقود أو غير مطاطي للحزمة |
| **CR-D02** | قرار القبول الصريح | صدور كائن `InstallationAdmissionDecision` | التثبيت أو التشغيل التلقائي دون قرار |
| **CR-D03** | فحص قائمة الإلغاء CRL | استبعاد الـ Artifacts الملغاة بنسبة 100% | تشغيل أي حزمة مدرجة في قائمة CRL |
| **CR-D04** | الإغلاق الآمن (Fail-Closed) | منع التشغيل فوراً عند انتهاء الترخيص | السماح بالتشغيل المؤقت دون ترخيص |

---

## 5. نموذج الاعتماد واستصداره ككائن أدلة (Gate D Sign-Off)

عند الإنجاز والنجاح، يوقع المهندس المسئول رقمياً على كائن الأدلة الميدانية `AcceptanceGateEvidence` لتضمينه في حزمة التقرير الموحد.
