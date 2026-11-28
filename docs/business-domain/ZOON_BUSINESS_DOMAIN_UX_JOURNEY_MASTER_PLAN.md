# 🏛️ الخطة الماستر النهائية لرحلات واجهات نطاق الأعمال (Zoon Business Domain UX Journey Master Plan v3.1)

> **إصدار الوثيقة**: 3.1.0 — الدستور المُعدَّل بعد التصحيحات الدستورية الأربعة النهائية  
> **الحالة الدستورية**: مجمد ومثبت رسمياً — لا تعديلات معمارية على النواة  
> **نطاق الضبط**: Zoon Business Plane (`/business`) + Operational Workspace + Employee Runtime  
> **المرجع البرمجي**: `src/components/business/BusinessDomainStudio.tsx` | `src/services/business-domain-service.ts`  
> **سجل التغييرات**: v3.1 — تصحيح Authorization≠Runtime | Connection Owner كسلطة قائمة على الأدوار | حدود Vault/Credential Reference | /connect كـ Enterprise Integration Plane

---

## 1. الرؤية الدستورية النهائية (Final Constitutional Vision)

```text
                         👑 ZOON MOTHER CORE
                      Root of Trust & Governance
                                │
        ┌─────────────────────── ┼───────────────────────┐
        │                        │                        │
        ▼                        ▼                        ▼
   /developer               /business                /connect
        │                        │                        │
       HOW                     WHAT                    ACCESS
   (يبني كيف؟)           (يحدد ماذا؟)        (يصرح بمن؟)
        │                        │                        │
    Developer               Business Owner     Connection Owner
                                               (Role-Based Auth)
        │                        │                        │
        └──────────────┬──────────┴────────────────────────┘
                       │
                   ZOON RUNTIME
                   (Mother Core PEP)
                       │
                       ▼
              Operational Workspace
              (/workspace/procurement)
                       │
                       ▼
                   👤 Employee
                       │
                       ▼
                   Ask Zoon
                       │
                       ▼
            Business Result + Evidence
```

### 🔐 المبدأ السيادي الحاكم:
- `/business` **هو Business Control & Governance Plane** — ليس شاشة الموظف اليومية.
- الموظف لا يدخل إلى `/business` في حالات الاستخدام العادي.
- `/business` مخصص لـ **Business Owner** و **Domain Manager** فقط.

---

## 2. الشخصيات الخمس وتجاربهن المختلفة (Business Plane Personas — 5 Distinct Journeys)

> **قاعدة أساسية**: `/business` ليست "شاشة واحدة للمستخدم"، بل هي منظومة واحدة تقدم تجارب مختلفة لكل دور.

### 👑 الشخصية A — مالك الأعمال (Business Owner)

```text
Company Home (/)
      ↓
Domain Selection (/business → Procurement)
      ↓
Define Business Need
      ↓
Define Expected Outcome
      ↓
Check Existing Capability
      ↓ [MISSING]
Identify Capability Gap (CG-1042)
      ↓
Business Need Approval (Track 1 Sign-Off)
      ↓
Integration Requirement Issued (→ /connect & /developer)
      ↓
Monitor: Connection Status | Build Status
      ↓
Business Validation (هل النتيجة صحيحة؟)
      ↓
Enable for Specialization (تفعيل للفريق)
```

**ما يراه**: المعنى التجاري فقط — الاحتياج، النتيجة المتوقعة، حالات التتبع المستقلة، موافقات الأعمال.  
**ما لا يراه**: أي تفاصيل برمجية — Agent ID، Tool ID، SQL، API Keys.

---

### 📋 الشخصية B — مدير النطاق (Domain Manager)

```text
Domain Dashboard
      ↓
Knowledge & Concepts Management
      ↓
Policy Lifecycle Management (DRAFT → ACTIVE)
      ↓
Process & Capability Mapping
      ↓
Automation Scheduling Monitor
      ↓
Business Outcomes & KPI Monitoring
      ↓
Health Score & Domain Metrics
```

**ما يراه**: نبض النطاق التشغيلي — المفاهيم، السياسات، العمليات، مقاييس الصحة، نتائج الأعمال.  
**ما لا يراه**: تفاصيل الربط الفني، الاعتمادات، الـ Handler الداخلي.

---

### 👤 الشخصية C — الموظف التشغيلي (Operational Employee)

> ⚠️ **هذه الشخصية لا تدخل `/business` في الاستخدام اليومي.**

```text
/workspace/procurement  [أو تطبيق Zoon Desktop/Mobile]
      ↓
Ask Zoon: "ما هي أوامر الشراء المتأخرة أكثر من 5 أيام؟"
      ↓
Intent Recognition → Capability Resolver
      ↓
Policy Check & Authorization (Mother Core PEP)
      ↓
Customer Connection (via Private Agent)
      ↓
Runtime Execution
      ↓
Evidence & Business Result Display
      ↓
[إذا لزم] Approval Request → My Approvals
```

**الواجهة المناسبة للموظف**:
```text
┌──────────────────────────────────────────┐
│              ZOON                         │
│        Procurement Assistant              │
├──────────────────────────────────────────┤
│                                          │
│  ماذا تريد أن تنجز؟                     │
│                                          │
│  [ Ask Zoon... ] 🔍                      │
│                                          │
├──────────────────────────────────────────┤
│ My Tasks   Approvals   Results   History │
└──────────────────────────────────────────┘
```

---

### 🔐 الشخصية D — مالك الربط (Connection Owner — Role-Based Authority)

> **قاعدة دستورية**: "Connection Owner" هو **المفهوم الدستوري**. الدور الفعلي يتحدد بحسب المؤسسة:
>
> | الدور | المسؤولية |
> | :--- | :--- |
> | IT Administrator | إعداد البنية التحتية والشبكات |
> | Integration Administrator | تكوين موصلات الأنظمة والـ APIs |
> | Security Administrator | اعتماد نطاق الوصول ومستوى الخطر |
> | Data / System Owner | منح الإذن لبيانات نطاق معين (HR/Finance/SAP) |

```text
/connect (Enterprise Integration & Connection Governance)
      ↓
Integration Requirement (قادم من /business — يحدد النطاق والخطر)
      ↓
Review Scope & Access Type (READ_ONLY / READ_WRITE / EXECUTE ?)
      ↓
Connector Type Selection:
   • Business API    • ERP Connector    • Database
   • Private Agent   • SFTP/File        • Event/Webhook
   • Message Queue   • Custom Connector • Legacy/RPA
      ↓
Vault Configuration (في Customer Vault / Credential Broker):
   Raw Secret → Customer Vault ONLY [لا يصل إلى Mother Core أبداً]
   Credential Reference → Mother Core (credential_ref = cred_8a91...)
      ↓
Connection Owner Approval (بحسب الدور المؤسسي)
      ↓
Mother Core يسجل:
   connection_id | tenant | scope | credential_ref | status | expiry
   [ولا يعرف: password | client_secret | private_key | db_password]
      ↓
Active Authorized Connection
```

---

### 💻 الشخصية E — المطور الخارجي (External Developer)

```text
/developer
      ↓
Business Requirement (CG-1042) — قادم من /business آلياً
      ↓
Wizard A: Discovery → Recommendation
      ↓
Build Handler / Agent
      ↓
Sandbox Test (C4 MicroVM)
      ↓
Evaluate Outcome Match
      ↓
Ed25519 Certification & Sign
      ↓
Publish to Registry
```

---

## 3. المستويات الثلاثة لـ `/business` (Three Usage Levels)

### المستوى الأول: إدارة الأعمال (Business Administration)

الجزء الذي يراه **Business Owner** و **Domain Manager** — هو جوهر الواجهة الحالية `BusinessDomainStudio.tsx`:

| عنصر الواجهة | الوصف | المستخدم المستهدف |
| :--- | :--- | :--- |
| **Domain Overview** | نظرة عامة على صحة النطاق ومقاييسه الرئيسية | Business Owner |
| **Specializations** | تقسيم النطاق إلى مجالات تخصصية | Domain Manager |
| **Concepts & Evidence** | المصطلحات واللوائح المستندية | Domain Manager |
| **Policies & Exceptions** | دورة حياة السياسات (DRAFT → ACTIVE) | Business Owner |
| **Processes & Capabilities** | ربط المسارات بالقدرات المطلوبة | Domain Manager |
| **Capability Gaps Journey** | رحلة CG-1042 كاملة مع حالات التتبع | Business Owner |
| **Business Approval (Track 1)** | اعتماد مالك الأعمال الدستوري | Business Owner |
| **Business Validation** | التحقق من صحة مخرجات القدرة تجارياً | Business Owner |
| **Business Outcomes & KPIs** | نتائج الأعمال المحققة والأثر المؤسسي | Domain Manager |

**ما يُمنع منعاً باتاً في هذا المستوى**:
```
❌ Agent ID / Tool ID / Skill ID
❌ Handler Code / MicroVM Logs
❌ SQL / Raw DB Schema
❌ API Keys / Credentials / Tokens
❌ Private IPs / DB Connection Strings
❌ Ed25519 / SHA-256 / Runtime technical details
```

---

### المستوى الثاني: مساحة عمل التخصص (Specialization Operational Workspace)

هذا المستوى يُعرض لـ **Domain Manager** وأعضاء الفريق المخصصين — مرتبط بتخصص معين:

```text
/business/domain/procurement/specialization/purchase-orders
      │
      ├── Enabled Capabilities List
      ├── Team Members & Roles
      ├── Active Connection Status (بدون أسرار)
      ├── Operational KPIs & Alerts
      └── Enable/Disable Capability Toggle
```

---

### المستوى الثالث: Runtime الموظف (Employee Operational Runtime)

> 🔴 **هذا المستوى منفصل تماماً عن `/business` UX-wise.**

يسكن في: `/workspace/[specialization]` أو **Zoon Desktop App** أو **Zoon Mobile App**.

---

## 4. مصفوفة تقييم الواجهة الحالية (Current UI Assessment Matrix)

| الجانب | التقييم | الملاحظة |
| :--- | :--- | :--- |
| `Company → Domain` | 🟢 **صحيح** | التدرج الهرمي معمارياً سليم |
| `Domain → Specialization` | 🟢 **صحيح** | الفصل التخصصي دقيق |
| `Business Concepts & Evidence` | 🟢 **صحيح** | مالك المعنى التجاري يحدد المصطلحات |
| `Knowledge Management` | 🟢 **صحيح** | المعرفة مستقلة عن الكود |
| `Policies & Lifecycle` | 🟢 **صحيح** | دورة حياة DRAFT → ACTIVE سليمة |
| `Processes & Capabilities` | 🟢 **صحيح** | الربط بالقدرة وليس بالـ Agent |
| `Business Need Approval` | 🟢 **صحيح** | Track 1 Sign-Off دستوري |
| `Handoff إلى Developer` | 🟢 **صحيح** | الإحالة الآلية عبر المسار |
| `Handoff إلى Connect` | 🟢 **صحيح** | Integration Requirement يصل لـ /connect |
| `Business Validation` | 🟢 **صحيح** | التحقق من المخرجات تجارياً |
| `Enable Specialization` | 🟢 **صحيح** | التفعيل يسبق وصول الموظف |
| `Employee Runtime` | 🟢 **صحيح معمارياً** | لكن يحتاج مسار مستقل في UX |
| `فصل Employee عن Admin Console` | 🟡 **يحتاج تأكيد UX** | الموظف لا يجب أن يدخل `/business` يومياً |
| `/business كـ Business Control Plane` | 🟢 **صحيح** | الواجهة تعكس هذا المبدأ |
| `/business كواجهة يومية لكل الموظفين` | 🔴 **غير صحيح** | الموظف يذهب لـ `/workspace` أو Ask Zoon |

---

## 5. آلات الحالات المستقلة الأربعة (Four Independent State Machines)

### 5.1 الحالات الأربع المستقلة

```text
 ┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
 │ BUSINESS NEED STATE  │   │   CAPABILITY STATE   │   │   CONNECTION STATE   │
 ├──────────────────────┤   ├──────────────────────┤   ├──────────────────────┤
 │ • DRAFT              │   │ • MISSING            │   │ • NOT_REQUIRED       │
 │ • SUBMITTED          │   │ • REQUESTED          │   │ • REQUIRED           │
 │ • APPROVED           │   │ • IN_DEVELOPMENT     │   │ • PENDING            │
 │ • REJECTED           │   │ • VALIDATING         │   │ • APPROVED           │
 │ • CANCELLED          │   │ • CERTIFIED          │   │ • REJECTED           │
 │                      │   │ • AVAILABLE          │   │ • REVOKED            │
 │                      │   │ • DEPRECATED         │   │                      │
 └──────────────────────┘   └──────────────────────┘   └──────────────────────┘
```

### 5.2 التصحيح الدستوري: Authorization Decision ≠ Runtime State

> 🔴 **قاعدة دستورية حرجة — يُمنع خلط قرار التفويض بحالة التشغيل.**

```text
 ┌───────────────────────────┐        ┌──────────────────────────┐
 │  AUTHORIZATION DECISION   │        │      RUNTIME STATE       │
 │   (Mother Core PEP)       │        │    (Execution Engine)    │
 ├───────────────────────────┤        ├──────────────────────────┤
 │                           │        │                          │
 │  • ALLOW ──────────────── │──────► │  • NOT_STARTED           │
 │  • DENY  ──────────────── │──────► │  • RUNNING               │
 │                           │        │  • COMPLETED             │
 │  [قرار لحظي لا يُخزن]    │        │  • FAILED                │
 │  [يصدر من Mother Core]    │        │  • TIMED_OUT             │
 │                           │        │                          │
 └───────────────────────────┘        └──────────────────────────┘

العلاقة الصحيحة:

  Authorization = ALLOW  →  Execution Starts  →  Runtime = RUNNING
  Authorization = DENY   →  Execution Blocked →  Runtime = NOT_STARTED
                                                  + DenyEvidence صادر

العلاقة الخاطئة (ممنوعة):
  ❌ AUTHORIZED كحالة Runtime
  ❌ DENIED كحالة Runtime
  ❌ ALLOW = RUNNING (لأن ALLOW قد يتبعه فشل في التنفيذ)
  ❌ DENY = FAILED  (لأن FAILED يعني بدأ ثم فشل)
```

**المثال الدستوري التوضيحي**:
```text
سيناريو: طلب موظف غير مصرح له
  Authorization Decision = DENY
  DenyEvidence = { reason: "policy:read_only", actor: "emp_007", ts: "..." }
  Runtime State = NOT_STARTED  ← لم تبدأ أي عملية تنفيذ

سيناريو: طلب موظف مصرح له لكن النظام البعيد تعطل
  Authorization Decision = ALLOW
  Runtime State = FAILED        ← بدأت لكن فشلت في التنفيذ
```

> ⚠️ **القاعدة الكاملة للحالات المستقلة**:
> ```
> Business Need APPROVED ≠ Connection APPROVED ≠ Capability CERTIFIED
> Authorization ALLOW ≠ Runtime RUNNING
> Authorization DENY  ≠ Runtime FAILED
> ```
> كل قرار يصدر من سلطته الحصرية المخصصة ولا يُفسَّر كحالة في نظام آخر.

---

## 6. بطاقة رحلة الأعمال لـ CG-1042 (Business Journey Card)

تتحول ثغرة القدرة من صف في جدول إلى **كائن رحلة تفاعلي**:

```text
┌──────────────────────────────────────────────────────────────────┐
│ 🎯 احتياج أعمال: متابعة وتصعيد أوامر الشراء المتأخرة            │
│ رمز الثغرة: CG-1042                                              │
├──────────────────────────────────────────────────────────────────┤
│ 🏢 النطاق: إدارة المشتريات والتوريد                              │
│ 📌 التخصص: أوامر الشراء (Purchase Orders)                        │
│ 🛡️ مستوى المخاطرة: LOW                                           │
│ 🔒 نطاق الوصول المصرح: READ_ONLY                                 │
├──────────────────────────────────────────────────────────────────┤
│ 🧩 القدرة المستهدفة (URN): procurement.po.followup               │
│ 📊 النتيجة المتوقعة: قائمة أوامر الشراء المتأخرة + أدلة جنائية   │
├──────────────────────────────────────────────────────────────────┤
│ 🚦 شريط تتبع الحالات المستقلة:                                   │
│   موافقة الأعمال:      [🟢 APPROVED]          (Business Owner)  │
│   حالة بناء القدرة:    [🔵 IN_DEVELOPMENT]    (في /developer)   │
│   حالة الربط والوصول:  [🟡 PENDING]           (في /connect)     │
│   حالة التشغيل:        [⚪ NOT_STARTED]        (ينتظر ALLOW)     │
│   ──────────────────────────────────────────────────────────    │
│   ⚠️  Authorization Decision صادر من Mother Core فقط لحظة الطلب │
├──────────────────────────────────────────────────────────────────┤
│ 🔘 [ طلب توفير القدرة البرمجية ]   (وليس "Build Agent")          │
└──────────────────────────────────────────────────────────────────┘
```

---

## 7. خارطة الشاشات النهائية لـ `/business` (Final Screen Map)

```text
/business
 │
 ├── 🏠 Company Business Home
 │        ├── Registered Domains (HR, Procurement, Finance, Logistics...)
 │        ├── Company Health Overview
 │        └── Active Live Connections (Live Sync Bar)
 │
 ├── 📂 Domain Control (/business/[domainId])
 │        ├── BD-PV.1 Production Validation Banner
 │        ├── Sidebar: Domain List
 │        └── Domain Workspace:
 │             ├── KPI Bar (Objects / Concepts / Policies / Processes / Automations)
 │             ├── Tab 1: تخصصات الأقسام (Specializations)
 │             ├── Tab 2: الكائنات المؤسسية (Business Objects & Source Mappings)
 │             ├── Tab 3: المفاهيم والأدلة (Concepts & Document Evidence)
 │             ├── Tab 4: السياسات والاستثناءات (Policies — DRAFT → ACTIVE)
 │             ├── Tab 5: العمليات والقدرات (Processes & Capabilities)
 │             ├── Tab 6: الأتمتة النشطة (Active Automations)
 │             ├── Tab 7: الاعتمادات التنفيذية (Executive Approvals)
 │             ├── Tab 8: نتائج الأعمال (Business Outcomes & KPIs)
 │             └── Tab 9: رحلة سجل الثغرات (Capability Gaps Journey Cards)
 │
 └── 🔒 ما لا يوجد هنا (ABSENT BY DESIGN):
          ├── Agent ID / Tool ID / Skill ID
          ├── Handler Code / MicroVM details
          ├── SQL / API Keys / DB Credentials
          └── Employee runtime chat interface
```

---

## 8. مسار الموظف المنفصل (Employee Runtime — Separate Path)

```text
/workspace/procurement    ← مسار الموظف الحقيقي
      │
      └── Operational Dashboard
               │
               ├── Ask Zoon (Natural Language)
               ├── My Tasks
               ├── Pending Approvals
               ├── Recent Results
               └── Evidence History
```

أو عبر **Zoon Desktop App** أو **Zoon Mobile App** بعد مرحلة التوزيع.

---

## 9. الخطوات التنفيذية القادمة (Implementation Roadmap — No Architecture Changes)

> **القاعدة الذهبية**: لا تُعاد كتابة أي نواة. كل ما يلي هو **Vertical UX Integration** فوق النواة الموجودة.

| الأولوية | الخطوة | النطاق | قيد دستوري |
| :--- | :--- | :--- | :--- |
| **P1** | تحويل Tab 9 من جدول إلى بطاقات رحلة تفاعلية (Capability Journey Cards) | `BusinessDomainStudio.tsx` | لا مسات للنواة — UI فقط |
| **P2** | State Projection: إضافة `business_need_state`, `capability_state`, `connection_state` كـ read model | `business-domain-service.ts` | Projection فقط، لا سلطة جديدة |
| **P3** | تغيير اللغة في الواجهة: "إضافة ثغرة" → "طلب توفير قدرة" | `BusinessDomainStudio.tsx` | تعديل نصي وتوجيهي فقط |
| **P4** | بناء `/workspace/[specialization]` كـ Operational Runtime مستقل للموظف | جديد — لا يمس `/business` | مسار مستقل تماماً |
| **P5** | التحقق البرمجي الآلي بعد كل تعديل | `tsc --noEmit` + Jest Mother Core Suite | إلزامي قبل أي merge |

---

## 10. القواعد الدستورية النهائية (Constitutional Rules — v3.1 Sealed)

> هذه القواعد مغلقة ومثبتة رسمياً. أي تعديل يستلزم إعادة مراجعة كاملة للوثيقة.

### 📌 القاعدة الدستورية #1 — فصل السلطات

```text
BUSINESS       →  Business Need Approval         (يحدد WHAT)
DEVELOPER     →  Capability Implementation + Certification  (يبني HOW)
CONNECT        →  Customer Access Authorization    (يصرح ACCESS)
MOTHER CORE   →  Final Authorization & Enforcement (ينفذ ALLOW/DENY)

❌ Business → Developer Authority
❌ Developer → Customer Data Authority
❌ Connect → Capability Definition Authority
❌ LLM → Authorization Authority
```

### 📌 القاعدة الدستورية #2 — Authorization ≠ Runtime

```text
Authorization Decision  ALLOW / DENY     (Mother Core PEP — لحظي)
                              │
                              ▼
Runtime State       NOT_STARTED / RUNNING / COMPLETED / FAILED

ALLOW ≠ RUNNING
DENY  ≠ FAILED
```

### 📌 القاعدة الدستورية #3 — Vault Boundary

```text
Customer Secret  →  Customer Vault / Credential Broker  ✅
Raw Secret       →  NEVER to Mother Core                🔴 ممنوع مطلقاً
Credential Ref   →  Mother Core (credential_ref only)   ✅

Mother Core يعرف:   connection_id | tenant | scope | credential_ref | status | expiry
Mother Core لا يعرف: password | client_secret | private_key | db_password
```

### 📌 القاعدة الدستورية #4 — /connect = Enterprise Integration Plane

```text
/connect هو: Enterprise Integration & Connection Governance

أنماط التكامل المدعومة:
• Business API          • ERP Connector (SAP/Oracle)
• Database              • Private Agent
• SFTP / File           • Event / Webhook
• Message Queue         • Custom Connector
• Legacy / RPA          • SaaS Connector

❌ /connect ليس: "صفحة Database Connections" فقط
```

### 📌 القاعدة الدستورية #5 — Connection Owner كسلطة قائمة على الأدوار

```text
Connection Owner (المفهوم الدستوري)
      │
      ├── IT Administrator         (البنية التحتية والشبكات)
      ├── Integration Administrator (موصلات الأنظمة والـ APIs)
      ├── Security Administrator   (اعتماد نطاق الوصول والخطر)
      └── Data / System Owner      (إذن بيانات نطاق محدد)

الدور هو الذي يمنح الصلاحية — وليس اللقب الوظيفي.
```

---

*آخر تحديث دستوري: v3.1.0 — مُغلق ومُثبت رسمياً.*
