# DHA-01 First-Capability Wizard — UX Contract
## Vertical Slice: CG-1042 / `procurement.po.followup` / READ_ONLY

**Document ID:** ZOON-UX-DHA01-WIZARD-V1  
**Date:** 15 September 2026  
**Status:** SPECIFICATION FOR IMPLEMENTATION — Vertical Slice Only  
**Scope:** Developer Workspace → `/developer` → First-Capability Entry  

---

## 1. المبدأ الدستوري الأساسي للـ Wizard

```
GUIDANCE ≠ AUTHORITY
```

| الطبقة | الدور | ما لا يحق لها |
| :--- | :--- | :--- |
| **First-Capability Wizard** | Product Guidance Layer — توجيه المطور خطوة بخطوة | لا تقرر ما هو مسموح، لا تتجاوز Core |
| **Developer Workspace** | بيئة البناء والاختبار المعزولة | لا وصول لبيانات العميل الإنتاجية |
| **Zoon Core** | السلطة الوحيدة للتفويض والحوكمة | لا يُستبدل ولا يُتجاوز بأي Wizard |

```text
              ZOON CORE
         Authority / Policy
                ▲
                │  enforces
                │
     ┌──────────┴──────────┐
     │                     │
Developer Workspace     Business Plane
     ▲
     │  guides to
     │
First-Capability Wizard
     │
     ▼
  Developer
```

---

## 2. الفرق الجوهري: HOW-first مقابل WHAT-first

### ❌ الوضع الحالي (HOW-first)

```text
Developer يفتح /developer
         ↓
يرى: Connector / Tool / Skill / Agent / Workflow / Swarm
         ↓
يفكر: "أبدأ من أين؟ ماذا أختار لـ CG-1042؟"
         ↓
CONFUSION
```

### ✅ الهدف (WHAT-first)

```text
Developer يفتح /developer
         ↓
يرى: "ما المتطلب التجاري الذي تريد تنفيذه؟"
         ↓
يختار/يُدخل: CG-1042
         ↓
Wizard يفهم WHAT
         ↓
Wizard يقترح HOW (فقط بعد فهم WHAT)
         ↓
Developer يبني بثقة
```

---

## 3. مواصفة خطوات الـ Wizard الـ 8 (Vertical Slice — CG-1042 فقط)

> [!NOTE]
> **تثبيت النطاق**: الـ 8 خطوات الحالية تجمع `Certify & Publish` في خطوة واحدة (Step 8). هذا قرار مقصود لخدمة هدف **First Successful Capability** بأقصر وأسرع مسار للمطور، وليس لبناء نظام Onboarding ضخم أو معقد.


### STEP 1 — Business Requirement Entry
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🎯  First Capability                                  │
│                                                        │
│  What business need are you solving?                   │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │  📋 Capability Gap Request ID                    │  │
│  │  e.g., CG-1042                                   │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  Or describe it:                                       │
│  ┌──────────────────────────────────────────────────┐  │
│  │  "I need to..."                                  │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│                          [ Continue → ]                │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يقبل Gap ID (مثل `CG-1042`) أو وصفًا حرًا
- يستدعي Business Domain Service لجلب تفاصيل الفجوة
- يعرض الملخص للتأكيد

**ما لا يفعله Wizard:**
- لا يسأل عن نوع القدرة (Connector/Tool/Agent/...)
- لا يعرض architecture options بعد

**ما يقرره Core:**
- التحقق من أن Gap ID موجودة ومفتوحة للتطوير

---

### STEP 2 — Requirement Understanding
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  📋 CG-1042 — Procurement Follow-up                    │
│                                                        │
│  Business Objective:                                   │
│  ─────────────────────────────────────────────────     │
│  Enable follow-up on Purchase Orders (PO) status      │
│  and details from procurement systems                  │
│                                                        │
│  What you need to build:                               │
│  ✓ READ access to Purchase Order data                  │
│  ✓ Operation: procurement.po.followup                  │
│  ✓ Access scope: READ_ONLY                             │
│  ✓ Risk classification: LOW                            │
│                                                        │
│  This is NOT:                                          │
│  ✗ Write / modify PO data                              │
│  ✗ Access financial settlement data                    │
│                                                        │
│  Does this match what you want to build?               │
│              [ Yes, Continue → ]   [ Edit ]            │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يعرض WHAT بلغة عمل واضحة (لا تقنية)
- يوضح ما هو في نطاق المهمة وما هو خارجها
- يطلب تأكيدًا صريحًا

**ما لا يفعله Wizard:**
- لا يعرض schema بعد
- لا يذكر Connector / Tool / Agent بعد

**ما يقرره Core:**
- حدود نطاق البيانات المسموح بها (READ_ONLY confirmed)

---

### STEP 3 — Developer Sandbox Connection
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🔌 Connect Your Development System                    │
│                                                        │
│  To build this capability, you need to connect         │
│  a development/test instance of your data source.      │
│                                                        │
│  ⚠️  This is a DEVELOPMENT connection only.            │
│  Your production customer data is NOT accessible here. │
│                                                        │
│  System Type:                                          │
│  ○ SAP S/4HANA       ○ Oracle                          │
│  ○ Workday           ○ Custom REST API                 │
│                                                        │
│  Dev/Test Endpoint:                                    │
│  ┌──────────────────────────────────────────────────┐  │
│  │  https://sandbox.yoursystem.dev/api               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  Auth Method:  ○ OAuth2  ○ API Key  ○ Certificate      │
│                                                        │
│           [ Test Connection ]   [ Continue → ]         │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- ينشئ `DeveloperSystemConnection` (وليس CustomerSystemConnection)
- يختبر الاتصال بالـ sandbox
- يؤكد العزل: "هذا الاتصال لبيانات التطوير فقط"

**ما لا يفعله Wizard:**
- لا يسمح بإدخال production credentials
- لا يسمح بالوصول لاتصالات العميل الموجودة

**ما يقرره Core:**
- تصنيف الاتصال كـ `DEV_SANDBOX` لا `CUSTOMER_PRODUCTION`
- العزل الصارم بين بيئتي التطوير والإنتاج

---

### STEP 4 — Data Discovery
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🔍 Discovering Available Data                         │
│                                                        │
│  Scanning your connected system for Purchase Order     │
│  objects and operations...                             │
│                                                        │
│  ✅ Found: PurchaseOrder                               │
│     Fields: PO_Number, Vendor, Amount, Status,         │
│             RequestedDate, ExpectedDelivery            │
│     Operations available: GET, LIST                    │
│                                                        │
│  Match for CG-1042:                                    │
│  ┌──────────────────────────────────────────────────┐  │
│  │  ✅ procurement.po.followup → PurchaseOrder.GET   │  │
│  │  Confidence: HIGH                                 │  │
│  │  Scope: READ_ONLY ✓                               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  No write operations needed. Risk: LOW ✓               │
│                                                        │
│                          [ Continue → ]                │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يفحص البيانات المتاحة في الـ sandbox
- يطابق automatically مع متطلبات CG-1042
- يعرض مستوى الثقة في المطابقة

**ما لا يفعله Wizard:**
- لا يعرض كل الـ objects المتاحة دفعة واحدة
- لا يربك المطور بـ objects غير ذات صلة بـ CG-1042

**ما يقرره Core:**
- تأكيد أن العملية في نطاق READ_ONLY
- تصنيف المخاطر

---

### STEP 5 — Implementation Recommendation
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🧩 Recommended Implementation                         │
│                                                        │
│  Recommended implementation for this requirement       │
│                                                        │
│  Based on:                                             │
│  ✓ Business requirement (CG-1042)                      │
│  ✓ Required operation (procurement.po.followup)        │
│  ✓ Discovered data (PurchaseOrder.GET)                 │
│  ✓ Risk (LOW)                                          │
│  ✓ Scope (READ_ONLY)                                   │
│                                                        │
│  Recommended Architecture:                             │
│  ┌──────────────────────────────────────────────────┐  │
│  │  🔌 Connector + 🔧 Tool                          │  │
│  │  SAP PO Read Connector + PO Follow-up Handler     │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  Reason:                                               │
│  This requirement is read-only and deterministic.      │
│  No orchestration or autonomous reasoning is required. │
│                                                        │
│  📌 Note: Recommendation ≠ Architecture Law.           │
│  Wizard guides based on WHAT, but does not alter       │
│  Core architecture rules.                              │
│                                                        │
│       [ Start Guided Build → ]                         │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يُظهر HOW توجيهيًا بناءً على تحليل الـ WHAT المكتشف (Recommendation ≠ Architecture Law)
- يوضح الأسباب التي تجعل هذا الاختيار هو الأنسب تحديدًا لـ CG-1042
- يُوجّه مباشرة لنقطة البدء الصحيحة

**ما لا يفعله Wizard:**
- لا وفرض التوصية كقانون معمار مطلق أو تغيير في صلاحيات Core
- لا يعرض كل الـ 6 أنواع بدون سياق
- لا يجبر المطور على اتخاذ قرار دون فهم

**ما يقرره Core:**
- لا شيء في هذه الخطوة — هذه خطوة guidance بحتة


---

### STEP 6 — Guided Build
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🔌 Build: SAP PO Connector                            │
│  For: CG-1042 — procurement.po.followup                │
│                                                        │
│  Pre-filled from your discovery:                       │
│  ─────────────────────────────────────────────────     │
│  System Type:    SAP S/4HANA         ✓ detected        │
│  Object:         PurchaseOrder       ✓ detected        │
│  Operation:      GET                 ✓ detected        │
│  Scope:          READ_ONLY           ✓ enforced        │
│  Dev Endpoint:   sandbox.yoursap... ✓ connected        │
│                                                        │
│  You only need to add:                                 │
│  ─────────────────────────────────────────────────     │
│  Output fields to expose:                              │
│  ☑ PO_Number   ☑ Vendor   ☑ Status                    │
│  ☑ Amount      ☑ ExpectedDelivery                     │
│  ☐ InternalNotes  (not needed for follow-up)           │
│                                                        │
│              [ Save Draft & Test → ]                   │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يملأ مسبقًا كل ما يمكن استنتاجه من الخطوات السابقة
- يطلب من المطور فقط ما لا يمكن استنتاجه آليًا
- يُبقي النطاق محدودًا بـ READ_ONLY (non-editable)

**ما لا يفعله Wizard:**
- لا يسمح بتجاوز READ_ONLY enforcement
- لا يسمح بإضافة عمليات WRITE

**ما يقرره Core:**
- schema validation
- READ_ONLY enforcement — لا يمكن تجاوزه من الـ UI

---

### STEP 7 — Test in Lab
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🧪 Test Lab — CG-1042 Connector                       │
│                                                        │
│  Test Input:                                           │
│  ┌──────────────────────────────────────────────────┐  │
│  │  {                                               │  │
│  │    "po_number": "PO-2026-00142"                  │  │
│  │  }                                               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  [ ▶ Run Test ]                                        │
│                                                        │
│  Result:                                               │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Status:    SUCCESS                              │  │
│  │  PO_Number: PO-2026-00142                        │  │
│  │  Vendor:    Acme Supplies                        │  │
│  │  Status:    PENDING_DELIVERY                     │  │
│  │  Expected:  2026-09-20                           │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ✅ Result matches CG-1042 requirement                  │
│  Business Outcome: PO follow-up data returned          │
│                                                        │
│      [ ← Adjust ]   [ Certify & Publish → ]           │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يُشغّل الاختبار في الـ sandbox المعزول
- يُقارن النتيجة بـ expected outcome من CG-1042
- يُظهر `Business Outcome Match` بوضوح (لا مجرد "SUCCESS")

**ما لا يفعله Wizard:**
- لا يستخدم بيانات عميل حقيقية في الاختبار
- لا يُعلن النجاح إذا لم تتطابق النتيجة مع CG-1042

**ما يقرره Core:**
- execution في sandbox معزول
- لا وصول لبيانات customer

---

### STEP 8 — Certify & Publish
**ما يراه المطور:**

```
┌────────────────────────────────────────────────────────┐
│  🏅 Certify & Publish                                  │
│                                                        │
│  Your capability is ready for certification:           │
│  ─────────────────────────────────────────────────     │
│  ✅ Business Requirement: CG-1042 ← matched            │
│  ✅ Scope: READ_ONLY ← enforced                        │
│  ✅ Test: PASSED in dev sandbox                        │
│  ✅ Business Outcome: PO follow-up data ← verified     │
│                                                        │
│  After publishing:                                     │
│  ─────────────────────────────────────────────────     │
│  ✅ Capability available in Zoon Registry              │
│                                                        │
│  ⚠️  Publishing does NOT mean:                         │
│  ✗ Customer can use it yet (needs BD-CONNECT auth)     │
│  ✗ Production data access                              │
│  ✗ Customer billing starts                             │
│                                                        │
│  [ ✓ Certify & Publish ]                               │
│                                                        │
│  After publishing, a Business Domain admin must        │
│  authorize this capability for specific customers      │
│  via BD-CONNECT.                                       │
└────────────────────────────────────────────────────────┘
```

**ما يفعله Wizard:**
- يُظهر checklist الشروط المكتملة
- يُوضّح صراحة ما يعنيه Publish وما لا يعنيه (`PUBLISHED ≠ CUSTOMER ACCESS`)
- يطلق طلب الاعتماد والتوثيق (initiates certification request & displays status)
- يطلق عملة النشر عند استيفاء الشروط (initiates publish action when eligible)

**ما لا يفعله Wizard:**
- لا يُنفذ Certification أو Registry Registration بنفسه (هذه مسؤولية Core/Certification Service)
- لا يمنح أي authorization للعميل
- لا ينهي مسار الـ Customer authorization

**ما يقرره Core / Certification Service:**
- التحقق الفعلي الصارم (validates) والتوقيع بـ Ed25519 على الـ manifest
- الاعتماد وإضافة الـ Capability إلى الـ Registry (certifies & registers)
- النشر وتأكيد مبدأ `PUBLISHED ≠ CUSTOMER_AUTHORIZED`


---

## 4. ما يقيسه Observer في كل خطوة

| الخطوة | Wrong Turn المحتمل | تصنيف المشكلة |
| :--- | :--- | :--- |
| STEP 1 | المطور لا يجد مكان إدخال Gap ID | UX / Missing Entry Point |
| STEP 2 | المطور لا يفهم الفرق بين WHAT يبني وما هو خارج النطاق | Concept / UX |
| STEP 3 | المطور يحاول استخدام production credentials | Concept / Security |
| STEP 4 | المطور لا يفهم نتيجة الـ Discovery | UX / Copy |
| STEP 5 | المطور يختار Agent بدل Connector لأن الـ Wizard غير واضح | UX / Conceptual |
| STEP 6 | المطور يرتبك من الحقول المملوءة مسبقًا | UX |
| STEP 7 | المطور لا يفهم أن نتيجة الاختبار ليست Business Outcome | Concept |
| STEP 8 | المطور يظن أن Publish = Customer Access | Concept / UX — Critical |

---

## 5. ما لا يجوز للـ Wizard أن يحتوي عليه

```text
❌  اختيار نوع القدرة كأول خطوة (HOW-first)
❌  عرض schema JSON كاملة بدون سياق أعمال
❌  قبول production credentials
❌  الوصول لـ Customer connections الموجودة
❌  الادعاء بأن PUBLISHED = CUSTOMER AUTHORIZED
❌  تجاوز READ_ONLY enforcement بأي طريقة
❌  إعطاء المطور impression بأن الـ Wizard هو سلطة القرار
```

---

## 6. ما يجب أن يبقى ثابتًا من Zoon Core (غير قابل للتعديل من الـ Wizard)

| القاعدة | تطبيقها |
| :--- | :--- |
| `DeveloperConnection ≠ CustomerConnection` | Core enforces — Wizard shows read-only label |
| `READ_ONLY scope for CG-1042` | Core enforces — Wizard cannot allow WRITE |
| `PUBLISHED ≠ CUSTOMER_AUTHORIZED` | Core enforces — Wizard must communicate this |
| `Sandbox isolation` | Core enforces — Wizard cannot connect to production |
| `Ed25519 Signing on Certify` | Core enforces — Wizard triggers, doesn't bypass |
| `Business Outcome Match required` | DHA-01 criterion — Wizard shows match/mismatch |

---

## 7. المخرجات المتوقعة من بناء هذا الـ Wizard

### تأثير على DHA-01

بعد بناء هذا الـ Wizard، **DHA-01 يصبح**:

> هل يستطيع مطور حقيقي، باستخدام **هذا الـ Guided Experience تحديدًا**، تحويل CG-1042 إلى Capability صحيحة؟

بدلًا من:

> هل يستطيع المطور اكتشاف Zoon بنفسه؟

### تأثير على Wrong Turns

Wrong Turns ستُقاس الآن **داخل الـ Wizard** وليس بين الـ 17 section:

```text
كم خطوة تطلبت توضيحًا؟
أي خطوة أربكت المطور؟
هل STEP 8 أوصل الرسالة: PUBLISHED ≠ CUSTOMER ACCESS؟
```

### تأثير على Business Outcome

الـ Wizard يُظهر صراحة `Business Outcome Match` في STEP 7. هذا يجعل AC-13 قابلًا للقياس الفعلي.

---

## 8. نطاق التنفيذ المطلوب الآن

> [!IMPORTANT]
> **نبني فقط الـ Vertical Slice لـ CG-1042.** لا نبني Wizard عام لكل أنواع Capabilities. لا نبني 14 خطوة. نبني 8 خطوات لهذا المتطلب تحديدًا، ونراقب المطور، ثم نقرر ما يُعمّم.

### الملفات التي تحتاج تعديلًا أو إنشاءً

| الملف | التغيير | النوع |
| :--- | :--- | :--- |
| `src/components/marketplace/workspace/FirstCapabilityWizard.tsx` | مكون جديد — الـ 8 خطوات | **NEW** |
| `src/components/marketplace/DeveloperPortalDashboard.tsx` | إضافة "Start First Capability" CTA في HOME tab | **MODIFY** |
| `src/components/marketplace/workspace/DeveloperProductWorkspace.tsx` | إضافة entry point من داخل الـ workspace | **MODIFY** |

### ما لا يتغير

```text
✓  Zoon Core — لا تعديل
✓  CapabilityResolver — لا تعديل  
✓  BusinessDomainService — لا تعديل
✓  capability-contract.ts — لا تعديل
✓  golden-vertical-browser-e2e.test.ts — لا تعديل
✓  الاختبارات الـ 77/77 — لا تعديل
```

---

## 9. معيار نجاح الـ Wizard نفسه (Guided Competence)

```text
DHA-01 PASS = 
  Real Developer
  + Wizard guides without engineering help
  + Developer can explain WHAT was built and WHY (Guided Competence, not guided clicking)
  + No wrong turn requires Core knowledge
  + Business Outcome Match confirmed
  + PUBLISHED ≠ CUSTOMER ACCESS understood
  + No boundary violation
  + No engineering intervention
```

> 💡 **Guided Competence**: بعد انتهاء المسار، يجب أن يكون المطور قادرًا على شرح لماذا كان Connector + Tool هو الاختيار الصحيح لـ CG-1042، مما يثبت أن الـ Guided Experience بنى فهمًا حقيقيًا وليس مجرد نقرات متتالية.


وإذا فشل الـ Wizard في توصيل أي خطوة → ذلك دليل محدد قابل للإصلاح.

---

*تاريخ المواصفة: 15 سبتمبر 2026 — مواصفة بناء Vertical Slice لـ CG-1042 فقط*
