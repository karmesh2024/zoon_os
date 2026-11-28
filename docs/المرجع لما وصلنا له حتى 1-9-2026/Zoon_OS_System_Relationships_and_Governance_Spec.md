# Zoon Enterprise AI OS v3.1.4
## وثيقة المعمارية الإجمالية وعلاقات الطبقات والدستور الحاكم (System Relationships, Visual Flow & Governance Spec)

**تاريخ التوثيق:** 10 سبتمبر 2026  
**الإصدار المعماري:** v3.1.4 / Master Blueprint  
**الهدف:** توثيق العلاقات البنائية والحاكمة بين أطراف ونطاقات نظام Zoon OS (المستخدم النهائي، بيئة الأعمال المؤسسية، منظومة المطورين، ونواة نظام التشغيل)، مع عرض مخططات الاتصال البصري، ومصفوفة سلطة القرار، والقواعد الدستورية الصارمة.

---

# 1. طبقات ونطاقات المنظومة الأربعة (The 4 System Planes)

تتكون منصة **Zoon Enterprise AI OS v3.1.4** من أربع طبقات معمارية مستقلة مفصولة الدومينات:

```text
========================================================================================
                          ZOON ENTERPRISE AI OS v3.1.4 PLANES
========================================================================================
 👤 1. USER PLANE                 │ 🏛️ 2. BUSINESS CONTROL PLANE (BD-CONNECT)
 ── واجهة المستخدم النهائي        │ ── طبقة حوكمة الأعمال والتفويضات المؤسسية
──────────────────────────────────┼─────────────────────────────────────────────────────
 🛠️ 3. DEVELOPER ECOSYSTEM PLANE  │ ⚙️ 4. PLATFORM CORE PLANE
 ── بيئة المطورين وبناء القدرات   │ ── نواة نظام التشغيل والحسم ومحرك الـ Sandbox
========================================================================================
```

---

# 2. العلاقات الثلاث المحورية ووجهات الطبقات (The 3 Pivot Relationships)

```text
┌──────────────┐     العلاقة 1     ┌────────────────────────┐     العلاقة 2     ┌──────────────────┐
│  End-User    │ ───────────────► │ Business Control Plane │ ───────────────► │ Developer Ecosystem│
│ (User Plane) │ ◄─────────────── │      (BD-CONNECT)      │ ◄─────────────── │  (Capabilities)  │
└──────────────┘                  └────────────────────────┘                  └──────────────────┘
                                              │                                        │
                                              │               العلاقة 3                │
                                              └────────────────────────────────────────┘
                                                                  │
                                                                  ▼
                                                      ┌──────────────────────┐
                                                      │ Zoon OS System Core  │
                                                      │ (Registry & Sandbox) │
                                                      └──────────────────────┘
```

---

## 2.1 العلاقة الأولى: بين المستخدم النهائي (User) ووجهته ── ورابطه بـ البيزنس دومين (Business Domain) ووجهته

### 🎯 وجهة المستخدم النهائي (End-User Destination):
- **الهدف:** إنجاز المهام التشغيلية المعقدة والاستعلام عن البيانات واتخاذ القرارات عبر **مساعد الذكاء الاصطناعي المؤسسي (End-User AI Workspace)**.
- **التجربة:** التفاعل باللغة الطبيعية (Natural Language Chat & Workspaces)، واستلام إجابات موثوقة ومثبتة برمجياً بنسبة 100% مع قائمة المصادر ودليل التدقيق المالي والتشغيلي (Verifiable Lineage & Audit Trail).

### 🏛️ وجهة البيزنس دومين (Business Domain Destination):
- **الهدف:** الحفاظ على السيادة الكاملة وحماية بيانات المؤسسة (Data Sovereignty)، وتحديد من يحق له الوصول وبأي شروط عبر **مركز التحكم بالاتصالات (BD-CONNECT)** وتفعيل الوكلاء المؤسسيين واستخدام الـ **Knowledge Vault**.

### 🔗 الرابط والقواعد الحاكمة بينهما (User ⇄ Business Domain Boundary):

1. **مبدأ `User asks WHAT, Business Domain defines BOUNDARIES`:**
   - المستخدم النهائي يحدد **الغاية والمهمة** باللغة الطبيعية.
   - البيزنس دومين يحدد **الحدود والسياسات والأدوار المسموحة** لهذا المستخدم (`User Role Policies` & `Tenant RLS`).

2. **لا ملكية للمستخدم على السياسات (Zero User Policy Authority):**
   - المستخدم النهائي لا يملك أي صلاحية لتعديل سياسة، أو منح تفويض اتصال، أو كشف مفتاح سري، أو تجاوز سقف الصلاحية المحدد له.

3. **الحوكمة المباشرة بالـ FORCE RLS:**
   - كل طلب ينفذه المستخدم يتم تقييده على مستوى قاعدة البيانات PostgreSQL بـ `app.current_tenant` ورقم الجلسة المشفر، بحيث يُحظر مطلقاً وصول العميل لبيانات أي مؤسسة أخرى حتى لو حاول العبث بـ URL أو API.

---

## 2.2 العلاقة الثانية: بين البيزنس دومين (Business Domain) والديفلوبر (Developer) ووجهته

### 🏛️ وجهة البيزنس دومين (Business Domain Destination):
- الاستفادة من الامتدادات والقدرات والموصلات الذكية القادمة من المتجر (`Marketplace Registry`) دون إدخال كود خبيث أو المخاطرة بتسريب البيانات خارج نطاق المؤسسة.

### 🛠️ وجهة الديفلوبر (Developer Ecosystem Destination):
- بناء وتجميع واختبار واعتماد امتدادات وقدرات برمجة مجردة (Connectors, Code Tools, Skills, Declarative Agents, Workflows, Swarm Teams) في **منصة المطورين (`/developer`)** وتوقيع المانفيست ونشرها لمتجر المنصة.

### 🔗 الرابط والقواعد الحاكمة بينهما (Business Domain ⇄ Developer Boundary):

> **الشعار الدستوري المحوري:**  
> **"Developer builds capabilities & publishes to registry. Enterprise customer configures connections, sets scopes, authorizes access, and revokes credentials exclusively via BD-CONNECT."**

1. **مبدأ `INSTALLATION ≠ CUSTOMER AUTHORIZATION` (الفصل الدستوري التام):**
   - مطور القدرة يُعرف الـ `Connector` أو الـ `Tool` في بيئة المطور الساندبوكس ويختبرها على بيانات افتراضية.
   - عند اكتشاف القدرة في مشروع المطور أو تثبيتها في المتجر، **لا تملك القدرة ولا المطور أي صلاحية وصول لبيانات العميل الحقيقي**.
   - التفويض يتم **حصرياً وبشكل منفصل 100% داخل BD-CONNECT** من قبل صاحب العمل الحقيقي (Business Owner)، حيث يُدخل صاحب العمل المفاتيح السرية الحقيقية (مثل SAP OData OAuth2) ويحدد نطاق الجداول المسموحة.

2. **الإلغاء والتعطيل الفوري بأقل من ثانية واحدة (Sub-Second Instant Revocation):**
   - لو قام صاحب العمل بإلغاء تفويض موصل أو سحب اعتماد قدرة من BD-CONNECT، تلتزم المنظومة بإيقاف وقطع التنفيذ فوراً في أقل من ثانية واحدة (< 1s) على مستوى محرك الـ Registry والموصلات الشبكية.

3. **عدم وصول المطور للمفاتيح الحقيقية (Raw Secrets Isolation):**
   - المطور لا يرى مطلقاً أي كلمة مرور أو Token أو API Key يخص العميل. البيانات السرية تُدار حصرياً بواسطة **Credential Broker** في نواة المنظومة وتُحقن مشفرة في رأس الطلب الشبكي أثناء التنفيذ فقط.

---

## 2.3 العلاقة الثالثة: بين الديفلوبر (Developer) والنواة (Zoon Platform Core) ووجهته

### 🛠️ وجهة الديفلوبر (Developer Destination):
- بيئة تفاعلية عالية الكفاءة (Developer Portal & DX) تقدم 6 بناة متخصصين لبناء القدرات، واختبارها محلياً في الساندبوكس واستخراج ملف المانفيست وتوقيعه رقمياً بنمطه القياسي.

### ⚙️ وجهة نواة المنظومة (Zoon Platform Core Destination):
- حراسة النظام، وحسم القدرات بدقة حتمية (Deterministic Capability Resolution)، وعزل كود المطورين داخل بيئة افتراضية صارمة (**E2B Firecracker microVM**)، وتطبيق خط الاعتماد السباعي (**7-Step Certification Pipeline**).

### 🔗 الرابط والقواعد الحاكمة بينهما (Developer ⇄ Core Boundary):

1. **مبدأ `LLM is Advisory, Registry is Authority`:**
   - نماذج الذكاء الاصطناعي (LLM) تقترح القدرات ولا تملك أي سلطة اعتماد. النواة (`Core Registry`) هي المرجع الحتمي الوحيد لمعرفة هل المكون موثوق ومعتمد ومطابق للـ SemVer والـ Manifest Hash أم لا.

2. **مبدأ `Extension ≠ Authority, Extension = Governed Executor`:**
   - امتداد المطور هو مجرد كود تنفيذي محكوم، لا يملك أي سلطة لتعديل سياسة، أو تغيير جدول RLS، أو استدعاء DB مباشر، أو الوصول لملفات النواة (`Host Files`).

3. **خط الاعتماد السباعي (7-Step Unified Admission Pipeline):**
   كل امتداد يقدمه المطور يخضع آلياً لـ 7 فحوصات صارمة قبل الاعتماد:
   - `STEP 0`: فحص حالة السحب والإلغاء (Revocation Status).
   - `STEP 1`: فحص صحة المانفيست والـ Zod Schema (C4.3).
   - `STEP 2`: فحص التوقيع الرقمي ومستوى ثقة المطور (C4.2 Ed25519).
   - `STEP 3`: القيد المباشر غير القابل للتعديل في السجل (C4.4 Registry Immutability).
   - `STEP 4`: التحليل الأمني الاستاتيكي للكود (Static Threat Analysis: حظر eval / child_process / Direct SQL).
   - `STEP 5`: مطابقة شروط الإقامة والسيادة (Residency Qualification).
   - `STEP 6`: قرار الاعتماد: **`CERTIFIED = RUNTIME_ELIGIBLE ONLY`** (الاعتماد لا يمنح أي وصول لبيانات العملاء).

4. **حرس الموارد وقاطع الدائرة (Resource Guard & Circuit Breaker):**
   - النواة تراقب استهلاك كود المطور (CPU, Memory, Timeout, Payload Size, LLM Tokens, Cost).
   - عند تجاوز الميزانية المحددة في المانفيست، يتم تفعيل الـ Circuit Breaker ونقل الامتداد فورا ً لحالة الحجر الصحي (**QUARANTINE**) بقرار من النواة وليس المطور.

---

# 3. الاتصالات البصرية والمخطط التدفق التكاملي (Visual Connections Flowchart)

## 3.1 المخطط التدفقي التفصيلي (Mermaid Diagram)

```mermaid
flowchart TD
    subgraph USER_PLANE ["👤 User Plane (المستخدم النهائي)"]
        U1[End-User Natural Language Prompt] --> U2[End-User AI Workspace / Chat]
    end

    subgraph BUSINESS_PLANE ["🏛️ Business Control Plane (BD-CONNECT)"]
        B1[Business Owner / Admin] -->|1. Set Role Policies & Tenant RLS| B2[Policy Engine & DB Allowlist]
        B1 -->|2. Authorize Connector & Add Real Credentials| B3[BD-CONNECT Credentials Vault]
    end

    subgraph DEV_PLANE ["🛠️ Developer Ecosystem Plane"]
        D1[Extension Developer] -->|Build 6 Capability Types| D2[Developer Platform /developer]
        D2 -->|Test in Dev Sandbox| D3[Manifest Generator & Ed25519 Signer]
        D3 -->|Submit Artifact| D4[7-Step Certification Pipeline]
    end

    subgraph CORE_PLANE ["⚙️ Zoon Platform Core Plane"]
        C1[Deterministic Capability Resolution] --> C2{Check Registry Authority}
        C2 -->|Verified Artifact| C3[Policy Engine & Tenant Auth Check]
        C3 -->|Authorized by BD-CONNECT| C4[Credential Broker & Network Broker]
        C4 -->|Inject Encrypted Token| C5[E2B Firecracker MicroVM Sandbox]
        C5 -->|Governed Execution| C6[External System / SAP / DB]
        C6 -->|Return Filtered Data| C7[Verifiable Lineage & Audit Trail]
    end

    U2 -->|Request Intent| C1
    B2 -->|Inject Policies| C3
    B3 -->|Supply Secrets via Broker| C4
    D4 -->|Publish Immutable Version| C2
    C7 -->|Verifiable Response| U2
```

## 3.2 المخطط التدفقي النصي المباشر (ASCII Data & Authority Flow)

```text
 [👤 USER]               [🏛️ BUSINESS DOMAIN]            [🛠️ DEVELOPER]
    │                             │                            │
    │ 1. Asks Intent (WHAT)       │ 2. Authorizes Scope        │ 3. Builds Capability (HOW)
    │    "Calculate Payroll"      │    & Connector Credentials │    "Tool / Agent Code"
    │                             │    (via BD-CONNECT)        │    (in /developer)
    ▼                             ▼                            ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                        ⚙️ ZOON PLATFORM CORE                             │
├──────────────────────────────────────────────────────────────────────────┤
│ 4. Deterministic Capability Resolution                                   │
│    (Maps Intent ──► Certified Registry Capability)                      │
│                                                                          │
│ 5. Authorization & Tenant Isolation Check                                │
│    (Verifies BD-CONNECT Grant + FORCE RLS SQL Policy)                    │
│                                                                          │
│ 6. Credential Broker & Network Proxy                                     │
│    (Injects raw secret host-side ──► Raw secret NEVER enters Sandbox)    │
│                                                                          │
│ 7. Isolated Execution inside E2B Firecracker MicroVM                     │
│    (Enforces CPU/Memory hard limits + Resource Circuit Breaker)          │
│                                                                          │
│ 8. Lineage Tracing & Response Verification                               │
│    (Generates Audit Trail ──► Validates Field Ceiling <= 2MB)           │
└──────────────────────────────────────────────────────────────────────────┘
    │
    ▼
 [👤 VERIFIABLE RESPONSE TO USER] (100% Proven Audit Lineage)
```

---

# 4. مصفوفة السلطة والحوكمة الدستورية (Constitutional Authority Matrix)

توضح هذه المصفوفة توزيع الصلاحيات الحتمي لمنع أي تضارب أو تجاوز بين أدوار المنظومة:

| الاهتمام / القرار المعماري | 👤 المستخدم النهائي (User) | 🏛️ صاحب العمل (Business Domain) | 🛠️ المطور (Developer) | ⚙️ نواة المنظومة (Zoon Core) |
|---|:---:|:---:|:---:|:---:|
| **تحديد الهدف التشغيلي (WHAT)** | 🟢 صاحب الطلب الأصلي | 🟢 يحدد نطاق وأهداف المؤسسة | 🔴 لا يملك أي صلاحية | 🔴 منفذ محكّم فقط |
| **كتابة كود التنفيذ (HOW Code)** | 🔴 لا يكتب كود | 🔴 لا يكتب كود امتداد | 🟢 يبني الكود والـ Manifest | 🟢 يحسم مطابقة العقد |
| **التفويض على بيانات العميل** | 🔴 لا يملك تفويض | 🟢 **السلطة المطلقة عبر BD-CONNECT** | 🔴 **ممنوع صراحة وتاماً** | 🟢 يفحص RLS والتوكن |
| **المفاتيح السرية (Raw Secrets)** | 🔴 لا يراها ولا يدخلها | 🟢 يدخل المفاتيح في BD-CONNECT | 🔴 **Raw Secrets NEVER in memory** | 🟢 Credential Broker |
| **سلطة السجل والاعتماد (Registry)** | 🔴 لا يملك | 🔴 يقرر الشراء والتفعيل | 🟢 يقدم للتوقيع والتصريح | 🟢 Certification Pipeline (C4.5) |
| **حدود تشغيل الموارد (Budgets)** | 🔴 لا يراها | 🟢 يعتمد تكلفة الاستهلاك | 🔴 يحدد الميزانية المطلوبة | 🟢 Resource Guard & Breaker |
| **قطع الخدمة والحجر الصحي** | 🔴 لا يملك | 🟢 يستطيع سحب التفويض فورا ً | 🔴 لا يملك مفتاح التعطيل | 🟢 Emergency Kill-Switch (<1s) |

---

# 5. القواعد الحتمية الـ 10 الحاكمة للنظام (The 10 Inviolable System Rules)

1. **Rule 1 — Triple Division of Concerns:**  
   `BUSINESS decides WHAT, ZOON Core resolves HOW, DEVELOPER provides HOW-implementation.`

2. **Rule 2 — LLM Advisory Boundary:**  
   `LLM is Advisory, Registry is Authority.` نماذج الذكاء الاصطناعي لا تملك سلطة التثبيت أو الاعتماد.

3. **Rule 3 — Strict Deny By Default:**  
   كل أداة، أو جدول بيانات، أو اتصال شبكي، أو حقل استرجاع غير مدرج صراحة في قائمة المسموحات تعتبر محظورة فوراً (`Default Deny`).

4. **Rule 4 — Raw Secrets Isolation:**  
   `Raw Secrets NEVER enter Extension Sandbox memory.` المفاتيح السرية الخاصة بالعميل لا تدخل ذاكرة ساندبوكس المطور مطلقاً.

5. **Rule 5 — Certification Non-Authorization:**  
   `Certified ≠ Authorized for Tenant Data.` اعتماد الامتداد في متجر المطور لا يعني صلاحتيه لدخول بيانات العميل.

6. **Rule 6 — Separation of Developer Project & Customer Data:**  
   `INSTALLATION ≠ CUSTOMER AUTHORIZATION.` تثبيت امتداد المطور في مشروعه لا يمنحه أي وصول لبيانات العملاء الحقيقية إلا بعد التفويض المنفرد عبر BD-CONNECT.

7. **Rule 7 — Sub-Second Instant Revocation:**  
   سحب التفويض أو إلغاء المفتاح في BD-CONNECT يقطع التنفيذ في كامل المنظومة في أقل من ثانية واحدة (< 1s).

8. **Rule 8 — Strict Tenant RLS Boundaries:**  
   عزل جداول قواعد البيانات يتم بـ `FORCE RLS` ومفتاح `app.current_tenant` لمنع أي تسريب بين العملاء (`Zero Cross-Tenant Leakage`).

9. **Rule 9 — Host-Controlled Resource Governance:**  
   التحكم في الذاكرة والـ CPU والمهلة الزمنية والتوكنز يتم بواسطة `Resource Guard` في نواة النظام، ويتم نقل المكون للحجر الصحي تلقائياً عند تجاوز الحدود.

10. **Rule 10 — Full Lineage & Non-Repudiation:**  
    كل خطوة تنفيذية يتم تسجيلها بـ Cryptographic Hash موثق ودليل تدقيق شامل قابل للمراجعة وغير قابل للتعديل.

---

**تم تحديث واعتتماد هذا التوثيق النهائي في 10 سبتمبر 2026**  
**الملفات المرجعية ذات الصلة:**
- [`2026-09-10.md`](file:///d:/karmesh_githup/zoon-os-full/docs/%D8%A7%D9%84%D9%85%D8%B1%D8%AC%D8%B9%20%D9%84%D9%85%D8%A7%20%D9%88%D8%B5%D9%84%D9%86%D8%A7%20%D9%84%D9%87%20%D8%AD%D8%AA%D9%89%201-9-2026/2026-09-10.md)
- [`Agent_Wizard_CoPilot_and_SystemConfig_Master_Spec.md`](file:///d:/karmesh_githup/zoon-os-full/docs/%D8%A7%D9%84%D9%85%D8%B1%D8%AC%D8%B9%20%D9%84%D9%85%D8%A7%20%D9%88%D8%B5%D9%84%D9%86%D8%A7%20%D9%84%D9%87%20%D8%AD%D8%AA%D9%89%201-9-2026/Agent_Wizard_CoPilot_and_SystemConfig_Master_Spec.md)
