**# Zoon Enterprise AI OS v3.1.4**

**# الرؤية المعمارية الشاملة، فصل طبقات الأعمال والمنصة وDeveloper Ecosystem، الوضع الراهن، وخارطة الطريق التنفيذية**

Zoon Enterprise AI OS v3.1.4

Zoon Master Vision & Management Decision Document
الوثيقة: Zoon Master Vision & Architecture Roadmap
الإصدار: v2.0 — Final Management & Architectural Baseline
الغرض: وثيقة مرجعية مشتركة لمؤسسي Zoon، إدارة المنتجات، Platform Engineering، Security، Engineering، Developer Platform، والفرق المسؤولة عن تشغيل المنصة.
الحالة: FINAL MANAGEMENT REVIEW & SIGN-OFF BASELINE
تاريخ الإعداد: 1 سبتمبر 2026
تصنيف الوثيقة: Strategic Vision + Architecture Baseline + Engineering Roadmap + Production Readiness Gates
Executive Summary & Final Management Position


MANAGEMENT STATUS

✅ Core Runtime Foundation — Verified
✅ Deterministic Registry & Binding — Verified
✅ Runtime Adapter — Verified
✅ DB Agent Management — Verified
✅ DB Skill / Tool Policy — Verified
✅ DB Routing — Verified
✅ DB Workflow / Pipeline Persistence — Verified

🟡 Business Builder Experience — In Progress
🟡 Full Business WHAT → Capability Resolution — Next Architectural Focus
🟡 Full Customer E2E Experience — Pending

⏳ Developer Ecosystem — Strategic Next Layer
⏳ Marketplace — Strategic Next Layer  


**## 0. الملخص التنفيذي**
. الملخص التنفيذي

Zoon لا ينبغي أن يُبنى باعتباره مجرد مجموعة من Agents، ولا Chatbot، ولا Agent Builder منفرد.

الرؤية النهائية هي أن يصبح Zoon:

AI Operating Layer + Governance Platform + Developer Ecosystem

طبقة ذكاء وتشغيل وحوكمة قابلة للتركيب فوق أنظمة المؤسسات والأنظمة البرمجية التي تملكها شركات Developer Ecosystem.

وتقوم الرؤية على فصل واضح بين أربع طبقات استخدام وملكية:

Zoon Platform Owner / Platform Core
يملك الدستور الأمني، Runtime، IAM، Governance، Certification، Sandbox، Marketplace، Platform APIs والبنية المشتركة.

Developer Ecosystem
شركات البرمجيات والمطورون المعتمدون الذين يبنون Extensions وConnectors وCapabilities وAgents وSkills وTools وHandlers وWorkflows لأنظمتهم أو لأسواقهم، ضمن حدود Zoon.

Customer Business Organization
المؤسسة العميلة التي تدير Business Domains والمصطلحات والسياسات والعمليات والاستثناءات والموافقات وبيانات أعمالها، وتستخدم القدرات دون الحاجة لبناء Agents أو Runtime.

Business Users
المستخدمون الذين يتعاملون مع Zoon من خلال Chat وReports وProcesses وApprovals وQuestion Center وEvidence وDecision Trace وغيرها، دون الحاجة إلى معرفة أي Agent أو Tool أو Handler نُفذ خلف الطلب.

القاعدة الاستراتيجية الأساسية:

Business Configuration is Dynamic; Platform Constitution is Controlled.

والقاعدة الثانية:

LLM = Advisory; Registry + Policy + Binding = Authority.

والنتيجة المستهدفة:

BUSINESS DECIDES WHAT
        ↓
ZOON RESOLVES HOW
        ↓
DEVELOPER PROVIDES SAFE HOW-IMPLEMENTATION
        ↓
PLATFORM OWNER GOVERNS THE BOUNDARIES
        ↓
CUSTOMER OWNS CUSTOMER DATA

1. المشكلة الاستراتيجية التي يحلها Zoon

1.1 مشكلة Customer Organization

المؤسسة لديها أنظمة قائمة مثل:

ERP
HR
CRM
Finance
Procurement
Databases
APIs
Documents

لكنها لا تريد بناء بنية Agent Runtime بنفسها.

هي تريد أن تدير أعمالها من خلال:

HR
Finance
Sales
Procurement
Operations

وتحت كل Domain تدير:

Terms
Concepts
Definitions
Policies
Metrics
Processes
Exceptions
Schedules
Expected Outcomes
Approvals
Business Rules

المؤسسة إذن تفكر بلغة:

WHAT DO WE NEED?

وليس:

WHICH AGENT?
WHICH SKILL?
WHICH TOOL?
WHICH HANDLER?
WHICH PROVIDER?

2. Business User ليس Agent Builder

المستخدم التجاري يريد مثلاً:

"اعمل تقريراً عن الموظفين المتأخرين خلال الشهر، صنف الأسباب، وحدد الحالات التي تحتاج إلى اعتماد المدير."

أو:

"اعرض أوامر الشراء التي تجاوزت الزمن المتوقع، وحدد الموردين الذين تكرر تأخرهم."

ويجب أن يعرض له Zoon:

Answer
Evidence
Decision Trace
Approval State
Process Status

ولا يفترض أن يعرف:

AgentRuntimeBinding
Agent Key
Handler ID
Provider
IR Plan
MTS-01

إلا في أدوات التشخيص والإدارة المخولة فقط.

3. مشكلة شركات البرمجيات — Developer Ecosystem

شركة ERP/CRM/HR/Finance تملك معرفة عميقة بنظامها وبياناتها، لكنها لا تريد بناء منصة AI كاملة من الصفر.

Zoon توفر لها:

Developer Portal
Extension SDK
Capability SDK
Agent SDK
Skill SDK
Workflow SDK
Connector SDK
Handler Studio
Sandbox
Testing
Certification
Publishing
Marketplace
Observability

وبذلك تستطيع شركة برمجيات أن تضيف طبقة AI إلى منتجها دون بناء منصة Agent كاملة.

4. مشكلة Zoon نفسها

إذا أصبح كل شيء قابلاً للتعديل من أي واجهة، ستظهر:

Forks
Hardcoded Exceptions
Inconsistent Policies
Hidden Runtime Paths
Security Drift

لذلك Zoon تفصل بين:

Configurable

و:

Executable Code

وتفصل بين:

Business Flexibility

و:

Platform Authority

5. الرؤية النهائية — Zoon كـ AI Operating Layer

Zoon ليست بديلاً للأنظمة، بل طبقة Intelligence + Governance + Orchestration حولها:

BUSINESS SYSTEMS
ERP / HR / CRM / Finance / Databases / APIs
                  │
                  ▼
        ZOON CONNECTOR LAYER
                  │
                  ▼
       ZOON EXECUTION PLATFORM
                  │
        ┌─────────┼─────────┐
        ▼         ▼         ▼
   CAPABILITIES  AGENTS   WORKFLOWS
        │         │         │
        └─────────┼─────────┘
                  ▼
       BUSINESS CONTROL PLANE
                  │
                  ▼
           BUSINESS USERS

6. النموذج الطبقي النهائي

┌──────────────────────────────────────────────────────────────┐
│                       ZOON PLATFORM OWNER                    │
│ Constitution • IAM • Security • Runtime • Governance         │
│ Certification • Sandbox • Marketplace • Billing • APIs       │
└───────────────────────────────┬──────────────────────────────┘
                                │
             ┌──────────────────┴──────────────────┐
             │                                     │
┌────────────▼────────────┐           ┌────────────▼────────────┐
│   DEVELOPER ECOSYSTEM   │           │ CUSTOMER ORGANIZATION   │
│ SDK / Sandbox / Ext.    │           │ Business Control Plane  │
│ Agents / Skills         │           │ Domains / Policies      │
│ Tools / Handlers        │           │ Processes / Approvals   │
│ Connectors / Workflows  │           │ Metrics / Data          │
└────────────┬────────────┘           └────────────┬────────────┘
             │                                     │
             └─────────────────┬───────────────────┘
                               ▼
                        BUSINESS USERS
                  Chat / Reports / Approvals
                   Evidence / Trace / Tasks

7. ملكية ومسؤولية الطبقات

7.1 Zoon Platform Owner

يمتلك:

Platform Core
Security Constitution
Runtime
IAM
Tenant Isolation
Production Execution Boundary
Sandbox Infrastructure
Certification Authority
Marketplace
Billing / Metering Infrastructure
Global Governance
Platform APIs

ويملك الحق في:

Who can build
Who can publish
Which capabilities are enabled
Which handlers are certified
Which organizations can participate
Which APIs are available
Which security level applies
Which marketplace items are visible

7.2 Developer Ecosystem

يمتلك:

Extension Designs
Agent Packages
Skill Packages
Tool Definitions
Handlers
Connectors
Workflow Definitions
Templates
Industry Packages

ولا يمتلك افتراضياً:

Customer Credentials
Customer Data
Global Platform Constitution
Global Security Policy

7.3 Customer Organization

تمتلك:

Business Domains
Business Terms
Concepts
Definitions
Policies
Metrics
Processes
Exceptions
Schedules
Expected Outcomes
Approvals
Business Rules
Business Data
Customer Credentials
Customer-local Configuration
Customer-local Bindings

7.4 Business User

يستهلك:

Chat
Reports
Processes
Approvals
Question Center
Evidence
Decision Trace
Notifications
Dashboards
Tasks

8. Business Domain Model

يجب اعتماد Business Domain كطبقة مستقلة تماماً عن Agents.

أمثلة:

HR
Finance
Sales
Procurement
Operations

كل Domain يمكن أن يحتوي:

Terms
Concepts
Definitions
Policies
Metrics
Processes
Exceptions
Schedules
Expected Outcomes
Approvals

مثال HR

HR
├── Employees
├── Attendance
├── Leave
├── Overtime
├── Recruitment
├── Payroll
└── Performance

ثم:

Working Hours
Late Threshold
Attendance Policy
Approval Escalation
Overtime Definition

مدير الموارد البشرية لا ينشئ:

hr-attendance-agent

مباشرة.

بل يعرف:

Business Policy
Business Terms
Expected Outcomes
Approvals

والمنصة تحدد كيف يُنفذ الطلب.

9. القاعدة الدستورية للكيانات

يجب تثبيت هذه القاعدة في Architecture وCode وProduct:

Capability
≠ Agent
≠ Role
≠ Skill
≠ Tool
≠ Handler
≠ Provider
≠ Workflow
≠ Connector

والتعريفات:

Entity

تعريف

Capability

عقد وظيفي لما يمكن للنظام فعله

Agent

كيان ذكي ينفذ مهمة ضمن سياق

Role

سياسة وصلاحيات الوكيل

Skill

معرفة وتعليمات إجرائية

Workflow

تسلسل تنفيذ إجرائي حتمي

Tool

قدرة تنفيذية منفردة

Handler

الكود الذي ينفذ Tool

Connector

بوابة اتصال بالنظام الخارجي

Provider

خدمة تنفيذ/نموذج/بنية خارجية

Binding

قرار ربط حتمي يسمح بالتنفيذ

10. Skill / Workflow / Tool / Handler

Skill

Skill = Procedural Knowledge

مثال:

راجع سياسة المشتريات.
تحقق من الحد المالي.
تحقق من الاستثناءات.
حدد الحاجة إلى موافقة.

Skill ليست كوداً تنفيذياً.

Workflow / Pipeline

Workflow = Deterministic Process Execution

مثال:

Load Purchase Orders
        ↓
Validate Date Range
        ↓
Check Late Orders
        ↓
Aggregate Supplier History
        ↓
Apply Business Rule
        ↓
Create Approval Request

Tool

Tool = One Executable Capability

أمثلة:

inventory.read
supplier.history
purchase_order.list
approval.create

Handler

Handler = Actual Executable Implementation

أمثلة:

inventory-fetcher
sap-purchase-order-reader
oracle-payroll-reader

11. Skill ليست Tool وليست Handler

النموذج الصحيح:

Skill
  ↓
Requests / binds Tools
  ↓
Tool Definition
  ↓
Policy / Tool Gate
  ↓
Registered Handler
  ↓
Execution

Skill تصف كيف نتعامل مع المهمة، لكنها ليست سلطة أمنية ولا تنشئ كوداً تنفيذياً.

12. DB-Driven Configuration

العناصر التي ينبغي أن تكون قابلة للتغيير من DB/UI، ضمن السياسات:

Agent
Capability Assignment
Skill SOP
Tool Description
Tool JSON Schema
Routing Rule
Workflow Definition
Tenant Scope
Business Policy

أما:

Platform Constitution
Platform Security Guards
Registered Handler Implementations
Core Runtime
Credential Broker
Critical Execution Controls

فتبقى محكومة بواسطة Platform Engineering.

13. Handler Studio وSandbox

نعم، يجب أن يكون Handler Studio جزءاً رسمياً من Developer Ecosystem في الرؤية النهائية.

لكن:

Sandbox ≠ Production Runtime

المسار:

Developer
   ↓
Handler Studio
   ↓
Sandbox Build
   ↓
Synthetic / Test Dataset
   ↓
Security Scan
   ↓
Contract Tests
   ↓
Runtime Tests
   ↓
Performance / Timeout Tests
   ↓
Review
   ↓
Certification
   ↓
Signed Artifact
   ↓
Marketplace
   ↓
Production Execution Boundary

هذا يفتح مساراً حقيقياً لتوسيع قدرات Zoon، مع إبقاء حدود الإنتاج تحت سيطرة المنصة.

14. Production Isolation Boundary

حماية Sandbox وحدها غير كافية.

الـHandler المعتمد سيعمل في Production على بيانات حقيقية، لذلك يجب أن تكون بيئة التشغيل الإنتاجية نفسها محكومة:

Certified Handler
      ↓
Scoped Execution Identity
      ↓
Connector-specific Permissions
      ↓
Credential Broker
      ↓
Network / Egress Allowlist
      ↓
Resource Limits
      ↓
Audit
      ↓
Kill / Revocation Control

المطلوب هنا هو تثبيت الحد الأمني والوظيفي، وليس اختيار تقنية microVM/container/WASM بعينها منذ الآن.

15. Credential Isolation

الـHandler لا ينبغي أن يحمل:

DB Password
ERP Password
API Secret
Customer Token

بل:

Handler
   ↓
Connector Runtime
   ↓
Credential / Secret Broker
   ↓
Customer System

16. Marketplace — اقتصاد Extensions

Marketplace ليس مجرد متجر ملفات.

الهدف:

Package Registry
+
Certification
+
Licensing
+
Installation
+
Versioning
+
Metering
+
Revenue Share
+
Revocation

مثال:

SAP Procurement Intelligence Pack

قد يحتوي:

Connector
Capabilities
Handlers
Skills
Agent Template
Workflows
Reports

لكن:

Customer Configuration
Customer Credentials
Customer Bindings
Customer Data

تظل ضمن بيئة العميل.

17. Developer Ecosystem كطبقة استراتيجية كاملة

Developer Ecosystem ليست Feature صغيرة.

المطور المعتمد يستطيع:

Discover
Design
Build
Test
Certify
Publish
Version
Observe
Monetize

ويستطيع بناء:

Agents
Capabilities
Skills
Tools
Handlers
Connectors
Workflows
Extensions
Industry Packages

وتحتفظ Zoon بسلطة فتح وإغلاق القدرات لكل Developer Organization.

18. Agent Design Studio

يستطيع Developer رسم:

Agent
  ↓
Capabilities
  ↓
Skills
  ↓
Tools
  ↓
Workflow
  ↓
Policies
  ↓
Connectors

وتنتج المنصة Artifact قابلاً للفحص والإصدار.

لا يمكن لهذا الاستوديو تعديل Platform Constitution.

19. Capability Resolution Engine — البوابة الأهم بعد C3.2

من أهم الفجوات بين Core الحالي والمنتج النهائي تحويل:

WHAT

إلى:

CAPABILITY

مثال:

"اعرض الموردين الذين تأخروا بشكل متكرر."

يجب أن يصل إلى Capability قابلة للتنفيذ، مثل:

procurement.supplier_delay_analysis

ثم:

Routing
→ Agent Eligibility
→ Deterministic Binding
→ Execution

يمكن للـLLM أن يساعد في فهم اللغة، لكنه لا يملك السلطة النهائية.

20. عقد Capability Resolution المقترح

Business Request
+
Domain Context
+
User Authorization
+
Business Policies
        ↓
Candidate Capabilities
        ↓
Capability Validation
        ↓
Deterministic Resolution
        ↓
Resolved Capability
        ↓
Routing
        ↓
Agent Registry
        ↓
Binding

القاعدة:

LLM = Advisory
Registry + Policy + Binding = Authority

21. C3.3 — Capability Resolution + DB-Driven Routing

لا ينبغي أن تكون C3.3 مجرد قراءة:

routing_rules

بل:

C3.3-A Capability Resolution
C3.3-B DB-Driven Routing
C3.3-C Explainable Resolution Trace

وتتضمن:

Capability Candidate Discovery
Domain-aware Filtering
Business Rule Evaluation
Routing Rule Evaluation
LLM Advisory Hint
Deterministic Resolution
Versioned Rules
Traceable Decision
Rollback-safe Activation

لكل Routing Rule:

routing_rule_id
routing_rule_version
priority
active
scope
tenant_scope
effective_from
created_by

22. C3.4 — Workflow / Swarm Persistence

يجب نقل:

Workflow Definition

إلى DB.

مع الفصل عن:

Execution Instance

الأول Configuration، والثاني Runtime State.

23. C3.5 — Customer Business Builder

Business Builder ليس Developer IDE.

العميل يحتاج:

Choose Domain
Define Terms
Define Policies
Configure Business Rules
Choose Capability
Configure Process
Configure Approvals
Publish Business Configuration

ولا يحتاج:

Write Handler
Write Runtime Code
Modify MTS
Modify Core Router
Modify Platform Security

24. C3.6 — Business E2E

سيناريو القبول:

Business Admin
      ↓
Create Business Domain
      ↓
Define Terms / Policies / Processes
      ↓
Install Capability Pack
      ↓
Configure Business Rules
      ↓
Business User asks WHAT
      ↓
Capability Resolution
      ↓
Routing
      ↓
Agent Registry
      ↓
Deterministic Binding
      ↓
Live Revalidation
      ↓
Runtime Adapter
      ↓
Certified Handler / Connector
      ↓
Customer System
      ↓
Evidence
      ↓
Approval
      ↓
Business Result

25. Multi-Tenant Privacy Constitution

قبل التوسع في Developer Ecosystem على نطاق واسع يجب تثبيت:

Platform
Organization
Developer Organization
Customer Organization
Environment
User
Role
Data Scope

والقرار:

Developer A ≠ Developer B
Customer A ≠ Customer B
Development ≠ Staging ≠ Production

ويجب أن يتم تمرير سياق المستأجر من الهوية الموثقة عبر الطبقات، وليس الاعتماد على tenant_id يرسله العميل. OWASP يوصي بربط tenant context بالجلسة الموثقة وتمريره عبر جميع الطبقات، مع عزل DB/cache/storage والموارد المشتركة واختبارات Cross-Tenant صريحة. citeturn982431search0turn982431search5

26. Database Isolation

النموذج يمكن أن يكون Hybrid:

Shared Tables + Strict RLS
          ↓
Higher Isolation Tier
          ↓
Separate Schema / Database

ويحدد اختيار المستوى وفق:

Security
Compliance
Data Sensitivity
Customer Size
Operational Complexity

Supabase توضح أن RLS توفر granular authorization داخل PostgreSQL، لكنها يجب أن تعمل مع grants والسياسات، مع اختبار عمليات القراءة والكتابة صراحة. citeturn982431search2turn982431search3

27. Secret Boundary

يجب ألا تخرج الأسرار من بيئة الخادم الموثوقة.

Supabase تؤكد أن secret/service keys لا يجب كشفها في frontend لأنها تتجاوز RLS، ويجب إبقاؤها في backend أو في مكونات server-side موثوقة. citeturn982431search1turn982431search4

28. Trace Privacy Governance

Decision Trace قد يحتوي:

User Request
Business Context
Tool Results
Identifiers
Policy Decisions
Execution Metadata

لذلك يجب تحديد:

Trace Ownership
Trace Retention
Trace Visibility
Trace Redaction
Cross-Tenant Access
Developer Trace Visibility
Customer Trace Visibility

القاعدة المقترحة:

Developer:
Extension Diagnostics only

Customer:
Business Evidence + Authorized Decision Trace

Platform Security:
Full governed audit when authorized

ولا يجوز أن تصبح Trace قناة لاستنتاج Customer Data.

29. Artifact Revocation Lifecycle

Certification ليست نهاية دورة الحياة.

DRAFT
   ↓
SANDBOX_TESTING
   ↓
SUBMITTED
   ↓
SECURITY_REVIEW
   ↓
CERTIFIED
   ↓
PUBLISHED
   ↓
MONITORED
   ↓
DEPRECATED
   ↓
REVOKED

ويجب أن تدعم المنصة:

Artifact Signature
Dependency Scan
Version Attestation
Certification Record
Revocation Record
Kill Switch

الهدف هو إيقاف إصدار منشور إذا اكتُشفت فيه ثغرة أو مشكلة supply chain.

30. Contract Evolution / Compatibility

قبل انتشار SDK وMarketplace يجب تعريف:

Contract Version
Compatibility Policy
Deprecation Policy
Migration Window
Minimum Supported Version
Breaking Change Policy

ويجب أن تحتفظ Artifacts وBindings بنسخة العقود والسياسات المستخدمة وقت الإنشاء.

31. Trusted Metering — بنية تحتية لاحقة

لا نحتاج بناء اقتصاد Billing كامل في C3.

لكن يجب تصميم instrumentation من الآن بحيث يمكن لاحقاً قياس الاستهلاك المنسوب إلى:

Platform
Developer Organization
Customer Organization
Artifact
Capability
Handler
Connector
Execution

ويمكن أن يشمل:

Execution Count
Connector Calls
Compute Time
Model Usage
Data Volume
Premium Capability Usage

ويجب أن يكون القياس تحت سيطرة المنصة لا Artifact نفسه.

32. Business Configuration Boundary

يجب منع تحول Business Rules تدريجياً إلى DSL تنفذ كوداً.

مسموح:

Data
Rules
Thresholds
Conditions
Policies
Approvals
Schedules
Exceptions

غير مسموح:

Arbitrary Code
Runtime Injection
Dynamic Handler Logic
Platform Security Overrides

33. الوضع الراهن — بناءً على تقارير التنفيذ

تنبيه منهجي: الحالة التالية هي تجميع لتقارير التنفيذ والاختبارات التي قدمها الفريق خلال هذه الدورة، وليست تدقيقاً مستقلاً جديداً للـrepository.

C2.0

بحسب التقارير:

Security Hardening
Default Deny
Fail-Closed DAG
Circular Dependency Blocking
Cache Isolation
DecisionTrace
Approval Enforcement
Production Mock Controls
Execution Evidence
Trace Correlation

C2.1

بحسب التقارير:

Agent Identity
Agent Role Contracts
Agent Registration
Eligible Candidate Resolution
Deterministic Selection
AgentRuntimeBinding
Lifecycle
Idempotency
Tenant Scope
Pre-Execution Revalidation
DB Persistence

مع Persistence في:

zoon_agent_bindings

C2.2

بحسب التقارير:

Binding Guard
Live Revalidation
Atomic ACTIVE → EXECUTING
Exact Agent Handle Resolution
Timeout Handling
Execution Lifecycle
Execution Idempotency
No Rebinding
No Silent Fallback

C3.1

بحسب التقارير:

Agent Manager
    ↓
Admin API
    ↓
zoon_agents
    ↓
SupabaseAgentRegistry
    ↓
Deterministic Binding

C3.2

بحسب التقارير:

Skill = DB SSOT
Tool Definition = DB
Handler Boundary = Platform / Certified Code
No Dynamic Executable Upload
No Skill Silent Fallback
INVALID_HANDLER_ID
Tool Gate Intersection
Live DB Configuration

34. الوضع الحالي مقابل الهدف النهائي

                         FINAL VISION
                              │
               ┌──────────────┼──────────────┐
               │              │              │
          PLATFORM        DEVELOPER       CUSTOMER
               │          ECOSYSTEM       BUSINESS
               │              │              │
               ▼              ▼              ▼
             CORE           C4             C3
               │
        C2.0 / C2.1 / C2.2
               │
        ✅ FOUNDATION

أي أن المشروع ليس في البداية، لكنه لم يصبح بعد Platform Economy.

35. خارطة المراحل

المرحلة

الحالة

الهدف

C2.0

✅

Core Security Hardening

C2.1

✅

Registry / Binding / Persistence

C2.2

✅

Runtime Adapter

C3.0

✅

Runtime Wiring Audit

C3.1

✅

Agent DB/API Control

C3.2-PRE

✅

Skill/Tool Sentinels

C3.2

✅

Skill/Tool Policy

C3.3

⏳

Capability Resolution + Routing

C3.4

⏳

Workflow / Swarm

C3.5

⏳

Business Builder

C3.6

⏳

Business E2E

C4

⏳

Developer Ecosystem

C5

⏳

Marketplace Economy

36. خطة التنفيذ النهائية

A — Core Foundation

C2.0
C2.1
C2.2

الهدف:

Secure Agent Runtime

B — Business Control Plane

C3.0
C3.1
C3.2
C3.3
C3.4
C3.5
C3.6

الهدف:

Business organization can configure and use Zoon without writing platform code.

C — Developer Platform

C4.0 Developer Identity & Organizations
C4.1 Developer Portal
C4.2 SDKs
C4.3 Handler Studio / Sandbox
C4.4 Connector SDK
C4.5 Agent Design Studio
C4.6 Certification / Revocation
C4.7 Publishing / Versioning
C4.8 Developer Observability

الهدف:

Software companies can build and distribute capabilities over Zoon.

D — Marketplace Economy

C5.0 Marketplace Core
C5.1 Package Registry
C5.2 Certification
C5.3 Licensing
C5.4 Trusted Metering
C5.5 Points / Revenue Share
C5.6 Installation
C5.7 Update / Rollback
C5.8 Revocation

الهدف:

Zoon becomes a governed extension economy.

37. ترتيب الأولويات

1. Capability Resolution + Routing
2. Business Control Plane
3. Multi-Tenant / IAM / Secrets / Trace Governance
4. Developer Portal + SDK
5. Handler Studio + Production Isolation
6. Certification + Revocation
7. Marketplace + Metering + Revenue Share

38. Go / No-Go Gates

C3.3

Go:

WHAT
→ Capability
→ Routing
→ Explainable Decision

No-Go:

Hidden LLM Authority
Parallel Legacy Routing
Non-deterministic Resolution

C3.6

يجب إثبات:

Business User
→ WHAT
→ Result

مع:

Evidence
Approval
Trace

C4

لا يفتح Production Developer Ecosystem على نطاق واسع قبل:

Developer Isolation
Customer Data Isolation
Sandbox Isolation
Production Execution Boundary
Credential Boundary
Trace Privacy

C5

لا يبدأ الاقتصاد واسع النطاق قبل:

Certification
Installation
Versioning
Rollback
Revocation
Trusted Metering

39. Acceptance Matrix للرؤية النهائية

Business

Business Admin creates Domain
        ↓
Configures Terms / Policies
        ↓
Business User asks WHAT
        ↓
Capability Resolution
        ↓
Business Result

Developer

Developer creates Extension
        ↓
Sandbox
        ↓
Tests
        ↓
Certification
        ↓
Marketplace

Customer

Customer installs Extension
        ↓
Connects own system
        ↓
Uses own credentials
        ↓
Runs against own data

Security

Developer A cannot read Developer B
Developer cannot read Customer Data
Customer A cannot read Customer B
Business Admin cannot break Constitution
Uncertified Handler cannot run in Production

40. المثال الكامل — AcmeERP

شركة ERP اسمها:

AcmeERP

تنضم إلى Developer Ecosystem.

تبني:

AcmeERP Connector
Purchase Order Capability
Purchase Order Handler
Procurement Skill
Procurement Agent Template
Late Order Workflow

وتنشر:

Acme Procurement Intelligence Pack v1.0

بعد Certification.

العميل يشتري الحزمة.

مدير المشتريات يحدد:

Late Order = > 5 days
Approval Threshold = > $10,000
Repeat Delay = >= 3 occurrences

المستخدم يقول:

"اعرض أوامر الشراء المتأخرة، حدد الموردين المتكرر تأخرهم، وجهز طلب موافقة للمدير المالي."

Zoon تنفذ:

Business Request
    ↓
Capability Resolution
    ↓
Routing
    ↓
Agent Registry
    ↓
Deterministic Binding
    ↓
Live Revalidation
    ↓
Acme Connector
    ↓
Certified Handler
    ↓
Customer ERP
    ↓
Evidence
    ↓
Approval
    ↓
Business Result

المستخدم لم يحتج إلى معرفة أي Agent تم اختياره.

41. ما الذي لا نريد فعله

Business Builder ≠ Developer IDE
LLM ≠ Authorization
Marketplace ≠ Credential Channel
Business Domain ≠ Agent
Skill ≠ Tool
Tool ≠ Handler
Workflow Definition ≠ Execution Instance
Certification ≠ Permanent Trust
Sandbox ≠ Production
Configuration ≠ Arbitrary Code

42. القرارات الإدارية المطلوبة

يُطلب اعتماد:

Zoon كـ AI Operating Layer + Governance Platform + Developer Ecosystem.

النموذج الطبقي Platform / Developer / Customer Business / Business User.

Developer Ecosystem كطبقة استراتيجية كاملة، وليس Feature محدودة.

Handler Studio + Sandbox ضمن Developer Platform.

Marketplace كاقتصاد Extensions.

Business Domain كطبقة مستقلة عن Agents.

Business User لا يحتاج معرفة Agents.

Skill / Workflow / Tool / Handler ككيانات مستقلة.

Multi-Tenant Privacy Constitution كبوابة قبل التوسع الكبير.

Capability Resolution + Routing كأولوية تالية.

Production Handler Isolation كشرط قبل توسيع Runtime للكود الخارجي.

Certification + Revocation كـLifecycle دائم.

Contract Evolution كجزء من Developer Platform.

Trusted Metering كبنية تحتية مستقبلية لا كمشروع Monetization مبكر.

Trace Privacy Governance كشرط أساسي.

43. قرارات Platform Engineering

IAM hierarchy.

Organization / DeveloperOrg / CustomerOrg / Environment.

RLS Matrix.

Cross-Tenant Negative Tests.

Credential / Secret Boundary.

Production Execution Isolation.

Artifact Registry.

Artifact Signing.

Certification Pipeline.

Revocation / Kill Switch.

Contract Compatibility.

Developer / Customer Audit.

Trace Privacy Controls.

Metering Instrumentation.

منع أي API أو Extension من تجاوز Gateway أو Platform Constitution.

44. الحالة النهائية التي نريد الوصول إليها

                         ZOON
                    PLATFORM OWNER
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   PLATFORM CORE     DEVELOPER ECO       MARKETPLACE
        │                  │                  │
        │             Sandbox / SDK           │
        │             Extensions              │
        │             Handlers                │
        │             Connectors              │
        │             Agent Templates         │
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
                           ▼
                  CUSTOMER ORGANIZATION
                           │
                   BUSINESS CONTROL PLANE
                           │
             ┌─────────────┼─────────────┐
             │             │             │
            HR           Finance        Sales
             │
      Terms / Policies / Processes
      Metrics / Exceptions / Approvals
                           │
                           ▼
                     BUSINESS USERS

والقاعدة النهائية:

BUSINESS decides WHAT.
ZOON resolves HOW.
DEVELOPER provides HOW-implementation.
PLATFORM OWNER governs the boundaries.
CUSTOMER OWNS CUSTOMER DATA.

Appendix A — خارطة الحالات النهائية

A — CORE
├── C2.0 ✅
├── C2.1 ✅
└── C2.2 ✅

B — BUSINESS CONTROL PLANE
├── C3.0 ✅
├── C3.1 ✅
├── C3.2 ✅
├── C3.3 ⏳ Capability Resolution + Routing
├── C3.4 ⏳ Workflow / Swarm
├── C3.5 ⏳ Business Builder
└── C3.6 ⏳ Business E2E

C — DEVELOPER PLATFORM
├── C4.0 ⏳ Identity / Organizations
├── C4.1 ⏳ Developer Portal
├── C4.2 ⏳ SDK
├── C4.3 ⏳ Handler Studio / Sandbox
├── C4.4 ⏳ Connector SDK
├── C4.5 ⏳ Agent Design Studio
├── C4.6 ⏳ Certification / Revocation
├── C4.7 ⏳ Publishing / Versioning
└── C4.8 ⏳ Observability

D — MARKETPLACE ECONOMY
├── C5.0 ⏳ Marketplace Core
├── C5.1 ⏳ Package Registry
├── C5.2 ⏳ Certification
├── C5.3 ⏳ Licensing
├── C5.4 ⏳ Trusted Metering
├── C5.5 ⏳ Points / Revenue Share
├── C5.6 ⏳ Installation
├── C5.7 ⏳ Update / Rollback
└── C5.8 ⏳ Revocation




| الإضافة                       | موقعها في الخطة                                        |
| ----------------------------- | ------------------------------------------------------ |
| Production Isolation Boundary | شرط قبل Production Handler Execution                   |
| Artifact Revocation Lifecycle | جزء من Developer/Marketplace Governance                |
| Contract Evolution            | شرط قبل انتشار SDK/Marketplace                         |
| Trusted Metering              | **Infrastructure readiness الآن، Monetization لاحقاً** |
| Trace Privacy Governance      | شرط أساسي للتوسع متعدد الأطراف                         |



في المستند الحالي يوجد أحياناً انطباع أن:

C3 → C4 → C5

يعني أن كل شيء في C4 وC5 يجب أن يُبنى بالكامل قبل تجربة الإنتاج.

أنا أفضل أن تصبح الخطة:

C3
Business Productization
        ↓
Production Validation
        ↓
Privacy / IAM / Isolation Gates
        ↓
C4 Developer Ecosystem
        ↓
C5 Marketplace Economy

أي أننا لا نؤجل اختبار القيمة التجارية حتى نهاية الرحلة، ولا نبني Marketplace قبل إثبات الحلقة الأساسية:

WHAT
 ↓
Capability
 ↓
Result

وهذا يحقق هدفك الذي ذكرتَه: الوصول إلى Production بدون Over-Engineering.


التفاصبل ------------------------------------- انظر الجزء التالى  --------------------------------------------------------------------------------------->

Zoon لا ينبغي أن يُبنى في صورته النهائية باعتباره مجرد مجموعة Agents أو Chatbot أو Agent Builder. الرؤية الأوسع هي أن يصبح **\*\*AI Operating Layer\*\*** قابلاً للتركيب فوق أنظمة المؤسسات والأنظمة البرمجية التي تملكها شركات Developer Ecosystem، بحيث يفصل بوضوح بين:

1\. **\*\*Zoon Platform/Core\*\*** — ملك Zoon؛ يحتوي على الأمن والدستور والمنصة ومحركات التنفيذ والحوكمة والـMarketplace والبنية المشتركة.

2\. **\*\*Developer Ecosystem\*\*** — شركات البرمجيات والمطورون المعتمدون الذين يبنون Extensions وConnectors وHandlers وAgents وSkills وWorkflows الخاصة بأنظمتهم، ضمن Sandbox وشروط حوكمة محددة من Zoon.

3\. **\*\*Customer Business Organization\*\*** — المؤسسة التي تستخدم Zoon فوق أنظمتها وتدير مجالها التجاري ومصطلحاتها وسياساتها وعملياتها وبياناتها، دون الحاجة إلى معرفة كيفية بناء Agents.

4\. **\*\*Business Users\*\*** — المستخدمون الذين يتعاملون مع Zoon عبر Chat، Reports، Processes، Approvals، Question Center، Evidence، Decision Trace وغيرها، دون الحاجة لبناء طبقات تقنية.

النتيجة المستهدفة هي:

\`\`\`text

Zoon Platform Owner

        │

        ├── Platform Core / Security / Governance

        ├── Marketplace / Certification / Billing

        └── Developer Platform

                │

                ├── Developer A

                │      ├── Sandbox

                │      ├── Extensions

                │      ├── Agents

                │      ├── Skills

                │      ├── Tools

                │      ├── Handlers

                │      ├── Connectors

                │      └── Workflows

                │

                └── Developer B ...

                         │

                         ▼

                Customer Organizations

                         │

                         ├── HR

                         ├── Finance

                         ├── Sales

                         ├── Procurement

                         └── Operations

                         │

                         ▼

                     Business Users

\`\`\`

القيمة الأساسية في هذه الرؤية ليست فقط أن Zoon يستطيع إنشاء Agent؛ بل أن **\*\*الشركة تستطيع تشغيل قدرات ذكية فوق أعمالها بدون إعادة بناء نظامها الحالي، وأن شركة البرمجيات تستطيع إضافة طبقة AI فوق منتجها، وأن Zoon يبقى هو طبقة الحوكمة والتنفيذ المشتركة\*\***.

**---**

**# 1. المشكلة الاستراتيجية التي نحاول حلها**

**## 1.1 المشكلة لدى المؤسسة Customer Organization**

المؤسسة لا ينبغي أن تضطر إلى التفكير في:

\- أي Agent يستخدم؟

\- أي Skill يجب إنشاؤها؟

\- أي Tool يحتاجها؟

\- أي Handler ينفذها؟

\- كيف يدار الـRuntime؟

\- كيف تتم مراقبة صلاحيات التنفيذ؟

المؤسسة تفكر في أعمالها:

\`\`\`text

HR

Finance

Sales

Procurement

Operations

...

\`\`\`

وتحت كل Domain تحتاج إلى إدارة:

\`\`\`text

Terms

Concepts

Definitions

Policies

Metrics

Processes

Exceptions

Schedules

Expected Outcomes

Approvals

\`\`\`

إذن، **\*\*Business Domain هو لغة المؤسسة\*\***، وليس لغة الكور التقني.

**## 1.2 المشكلة لدى Business User**

المستخدم النهائي لا يريد بناء Agent. هو يريد أن يقول مثلاً:

\> "اعمل تقريراً عن الموظفين المتأخرين خلال الشهر وأظهر الأسباب واعتماد المدير."

أو:

\> "ما هي أوامر الشراء المفتوحة التي تجاوزت المدة المتوقعة؟"

ويحصل على نتيجة موثقة مع:

\`\`\`text

Answer

Evidence

Decision Trace

Approval State

Process Status

\`\`\`

**## 1.3 المشكلة لدى شركات البرمجيات Developer Ecosystem**

شركة ERP أو HR أو CRM لديها معرفة عميقة بنظامها وبياناتها، لكنها لا تريد بناء منصة AI كاملة من الصفر.

هي تحتاج إلى طبقة تمكنها من:

\- تعريف Connectors لأنظمتها.

\- بناء Extensions.

\- اقتراح وتصميم Agents.

\- بناء Workflows.

\- تطوير Handlers.

\- اختبار Handlers داخل Sandbox.

\- نشرها عبر Zoon Marketplace.

\- التحكم في ما إذا كانت هذه القدرات متاحة لعملائها.

**## 1.4 المشكلة لدى Zoon نفسها**

إذا سمحت Zoon للجميع بتعديل الكور بحرية، ستتحول المنصة إلى مجموعة من الاستثناءات والـforks غير القابلة للحكم.

لذلك يجب أن تكون هناك قاعدة:

\> **\*\*Business Configuration is Dynamic; Platform Constitution is Controlled.\*\***

أي أن طبقة الأعمال قابلة للتغيير، لكن الدستور الأمني ومحرك التنفيذ الأساسي لا يصبحان قابلين للكسر من Business UI أو Developer UI.

**---**

**# 2. الرؤية الأساسية: Zoon كطبقة تشغيل AI فوق الأنظمة**

Zoon النهائي يجب أن يعمل كطبقة فوق الأنظمة الموجودة، وليس كبديل لها:

\`\`\`text

Business Systems

ERP / HR / CRM / Finance / Databases / APIs

                │

                ▼

        Zoon Connector Layer

                │

                ▼

       Zoon Execution Platform

                │

       ┌────────┼────────┐

       ▼        ▼        ▼

  Capabilities  Agents  Workflows

       │        │        │

       └────────┼────────┘

                ▼

       Business Control Plane

                │

                ▼

         Business Users

\`\`\`

هذا يجعل Zoon **\*\*طبقة Intelligence + Governance + Orchestration\*\*** حول الأنظمة القائمة.

**---**

**# 3. الطبقات الأربع المقترحة في النموذج النهائي**

**## 3.1 الطبقة الأولى — Zoon Platform Core**

هذه ملك Zoon ومحمية بواسطة فريق Platform Engineering.

تحتوي على:

\`\`\`text

Agents Runtime

Capability Engine

Roles & Security

Tools

Handlers

Skills Runtime

Swarms

Routing Engine

Connectors Runtime

Providers

Execution Runtime

Evidence / Tracing

Governance

Sandbox Infrastructure

Marketplace Infrastructure

IAM / Tenant Isolation

\`\`\`

هذه الطبقة لا يجب أن تُدار من Business UI بشكل مباشر.

**---**

**## 3.2 الطبقة الثانية — Developer Ecosystem**

هذه هي الطبقة التي تجعل Zoon منتجاً قابلاً للتوسع وليس منتجاً مغلقاً.

المطور المعتمد يستطيع إنشاء:

\`\`\`text

Agents

Agent Templates

Capabilities

Skills

Tools Definitions

Handlers

Connectors

Workflows

Routing Packages

Extensions

\`\`\`

لكن ضمن الحدود التالية:

\`\`\`text

Platform Constitution

        ↓

Developer Permissions

        ↓

Sandbox / Certification

        ↓

Marketplace Publication

        ↓

Customer Installation

\`\`\`

المطور لا يملك حق تخفيض الحماية أو الوصول إلى Customer Data لمجرد أنه طور Extension.

**---**

**## 3.3 الطبقة الثالثة — Customer Business Control Plane**

هذه مملوكة للمؤسسة العميلة.

تدير:

\`\`\`text

Business Domains

Terms

Concepts

Definitions

Policies

Metrics

Processes

Exceptions

Schedules

Expected Outcomes

Approvals

Business Rules

Assignments

Business Configuration

\`\`\`

المؤسسة تستخدم Agents وCapabilities التي توفرها Zoon أو Developer Ecosystem، لكنها ليست مطالبة بتصميم الكور التقني.

مثلاً مدير الموارد البشرية ينشئ Domain:

\`\`\`text

HR

\`\`\`

ثم يعرف:

\`\`\`text

Working Hours

Late Threshold

Attendance Policy

Approval Escalation

Overtime Definition

\`\`\`

ولا يحتاج إلى إنشاء \`hr-attendance-agent\` بنفسه.

**---**

**## 3.4 الطبقة الرابعة — Business User Experience**

المستخدم النهائي يتعامل مع:

\`\`\`text

Chat

Reports

Processes

Approvals

Question Center

Evidence

Decision Trace

Notifications

Tasks

Dashboards

\`\`\`

هذه الطبقة تعرض اللغة التجارية، وليس البنية الداخلية للـAgents.

**---**

**# 4. المبدأ المعماري الدستوري**

يجب الحفاظ على الفصل:

\`\`\`text

Capability

≠

Agent

≠

Role

≠

Skill

≠

Tool

≠

Handler

≠

Provider

≠

Workflow

\`\`\`

والصيغة العملية الأكثر أهمية هي:

\`\`\`text

Skill       = التوجيه والمعرفة الإجرائية

Workflow    = التنفيذ الإجرائي الحتمي

Tool        = قدرة تنفيذية منفردة

Handler     = الكود الذي ينفذ القدرة

Agent       = كيان ذكي يجمع سياقاً وقدرات ومهاماً

Capability  = عقد وظيفي لما يمكن للنظام فعله

\`\`\`

**## مثال**

Skill:

\> عند طلب تقرير مخزون، افحص أولاً فترة التقرير، ثم استدعِ بيانات المخزون، ثم تحقق من الاستثناءات، ثم جهز النتيجة.

Workflow:

\`\`\`text

Load Inventory

   ↓

Validate Dates

   ↓

Aggregate

   ↓

Check Exceptions

   ↓

Generate Report

\`\`\`

Tool:

\`\`\`text

inventory.read

\`\`\`

Handler:

\`\`\`text

inventory-fetcher

\`\`\`

أي أن Skill ليست هي Tool، وTool ليست هي Handler.

**---**

**# 5. ماذا يعني أن Skill أصبحت DB-Driven؟**

بعد C3.2 أصبح الاتجاه المعتمد:

\`\`\`text

Skill

├── SOP

├── Metadata

├── Instructions

└── Tool Bindings

\`\`\`

محفوظة في DB، بينما التنفيذ البرمجي الفعلي للـHandler يبقى محصناً في Platform Code.

هذا يعني أن Business Admin أو Developer ليس لديه الحق في رفع TypeScript/Python وتشغيله مباشرة باعتباره Skill.

بل:

\`\`\`text

Skill in DB

      ↓

Tool Definitions in DB

      ↓

Tool Gate

      ↓

Registered Platform Handler

\`\`\`

وهذا الفصل هو الذي يسمح بالتنوع دون تحويل Zoon إلى بيئة تنفيذ غير موثوقة.

**---**

**# 6. نموذج Handler Sandbox المقترح**

هذه النقطة استراتيجية ويمكنها فتح اقتصاداً جديداً لـZoon، بشرط تنفيذها بشكل صحيح.

**## 6.1 الفكرة**

نعم، يمكن في الرؤية النهائية السماح للمطور ببناء Handler من واجهة خاصة مثل:

\`\`\`text

Zoon Developer Handler Studio

\`\`\`

لكن **\*\*الـSandbox ليست Production Runtime\*\***.

المسار:

\`\`\`text

Developer

   ↓

Handler Studio

   ↓

Sandbox Build

   ↓

Synthetic/Test Dataset

   ↓

Security Scan

   ↓

Policy Tests

   ↓

Runtime Tests

   ↓

Human / Automated Review

   ↓

Certification

   ↓

Marketplace

\`\`\`

**## 6.2 ما الذي يستطيع المطور بناءه؟**

يمكن أن يطور مثلاً:

\`\`\`text

SAP Purchase Order Handler

Oracle HR Handler

Payroll Reconciliation Handler

CRM Lead Scoring Handler

Inventory Forecast Handler

\`\`\`

ثم يختبره في Sandbox.

**## 6.3 ما الذي يمنع الاختراق؟**

الـSandbox يجب أن يكون:

\`\`\`text

Isolated Runtime

CPU/Memory Limits

Timeouts

Restricted Network

Restricted Secrets

Controlled File Access

No Production Credentials

No Arbitrary Customer Data

Audit Logs

\`\`\`

ولا يصبح Handler قابلاً للاستخدام في Production إلا بعد Certification.

**---**
Sandbox is a Development & Certification Environment.

Sandbox approval does NOT grant unrestricted Production privileges.

A Certified Handler may execute in Production only through
the Zoon Production Execution Boundary with:
- scoped permissions
- connector-specific access
- secret brokering
- execution limits
- auditability
- revocation capability

**# 7. Marketplace والاقتصاد القائم على الـExtensions**

يمكن لـZoon أن يتحول من منتج مغلق إلى **\*\*Platform Economy\*\***.

المطور يبيع:

\`\`\`text

Handler

Connector

Agent Package

Skill Package

Workflow

Capability Package

Industry Extension

\`\`\`

مثال:

\`\`\`text

SAP Procurement Intelligence Pack

\`\`\`

يتكون من:

\`\`\`text

Connector

Capabilities

Handlers

Skills

Agent Template

Workflows

Reports

\`\`\`

ويشتريه عميل.

لكن الـArtifact نفسه عالمي، بينما الـBinding والـCredentials والبيانات تكون خاصة بكل عميل.

\`\`\`text

Marketplace Artifact

        ↓

Customer Installation

        ↓

Customer-local Binding

        ↓

Customer Credentials

        ↓

Customer Data

\`\`\`

**---**

**# 8. العزل والخصوصية — مبدأ غير قابل للتفاوض**

**## 8.1 قاعدة العزل**

يجب الفصل بين:

\`\`\`text

Zoon Platform

Developer Organization

Customer Organization

Environment

User

\`\`\`

أي أن:

\`\`\`text

Developer A ≠ Developer B

Customer A ≠ Customer B

Development ≠ Staging ≠ Production

\`\`\`

**## 8.2 Data Plane مقابل Control Plane**

**### Control Plane**

يحمل:

\`\`\`text

Agents

Capabilities

Skills

Tools

Handlers Metadata

Bindings

Policies

Marketplace

Licensing

Developer Configuration

\`\`\`

**### Data Plane**

يحمل:

\`\`\`text

HR Data

Finance Data

ERP Data

Sales Data

Documents

Transactions

Customer Operational Data

\`\`\`

يجب ألا يؤدي امتلاك المطور لمشروع Extension إلى امتلاكه بيانات Customer Data.

**## 8.3 قاعدة قاعدة البيانات**

العزل يجب أن يكون على مستوى قاعدة البيانات نفسها، لا في UI فقط.

في PostgreSQL/Supabase، يجب استخدام Row Level Security للصفوف الحساسة، مع grants مناسبة، واختبارات explicit allow/deny لكل عملية حساسة. Supabase يوصي بتفعيل RLS على الجداول المكشوفة واختبار سياسات القراءة والكتابة، كما يحذر من كشف service-role/secret keys للواجهة لأنها تتجاوز RLS. citeturn877223search0turn877223search1

**## 8.4 استراتيجية العزل**

يمكن أن يكون النموذج النهائي Hybrid:

\`\`\`text

Shared DB + Strict RLS

        ↓

Higher Isolation Tier

        ↓

Dedicated Schema / Database

\`\`\`

الاختيار يكون حسب متطلبات العميل والتنظيم والامتثال وحجم البيانات. هذا يتفق مع نماذج العزل متعددة المستأجرين التي تميز بين Shared Tables وSeparate Schemas وSeparate Databases. citeturn877223search3

**---**

**# 9. Credential Isolation**

لا ينبغي للـHandler أن يحمل:

\`\`\`text

DB Password

ERP Password

API Secret

Customer Token

\`\`\`

بل:

\`\`\`text

Handler

  ↓

Zoon Connector Runtime

  ↓

Credential / Secret Vault

  ↓

Customer System

\`\`\`

وهذا يفصل الكود القابل للتوزيع عن أسرار العميل.

**---**

**# 10. Ownership Model**

**## Zoon Platform Owner**

يمتلك:

\`\`\`text

Platform Core

Security Constitution

Runtime

Marketplace

Certification

Billing

Global Governance

Sandbox Infrastructure

Platform APIs

\`\`\`

**## Developer Ecosystem**

يمتلك:

\`\`\`text

Extension Code

Agent Packages

Skill Packages

Handlers

Connectors

Workflows

Templates

\`\`\`

**## Customer Organization**

يمتلك:

\`\`\`text

Business Data

Business Policies

Business Domains

Credentials

Business Configuration

Customer-local Bindings

\`\`\`

**## Business User**

يستهلك:

\`\`\`text

AI Services

Reports

Processes

Approvals

Answers

Evidence

\`\`\`

**---**

**# 11. ما تم بناؤه حتى الآن — الوضع الراهن**

هذه الحالة مبنية على تقارير التنفيذ التي قدمها الفريق في هذه الدورة، وليست تدقيقاً مستقلاً للـrepository.

**## C2.0 — Core Hardening**

**\*\*الوضع المعلن:\*\*** مغلق ومثبت.

تم العمل على:

\`\`\`text

Default Deny Authorization

Fail-Closed DAG

Circular Dependency Blocking

Cache Isolation

Authentic DecisionTrace

Approval Enforcement

Production Mock Controls

Execution Evidence

Trace Correlation

\`\`\`

**## C2.1 — Agent Registry & Deterministic Binding**

**\*\*الوضع المعلن:\*\*** مغلق ومثبت حتى Real Supabase Acceptance.

تم بناء:

\`\`\`text

Canonical Agent Identity

Agent Roles

Agent Registration

Eligible Agent Candidates

Deterministic Selection

AgentRuntimeBinding

Binding Lifecycle

Idempotency

Tenant Scope

Pre-Execution Revalidation

DB Persistence

\`\`\`

تم كذلك إدخال \`zoon\_agent\_bindings\` لحفظ Binding بشكل مستمر.

**## C2.2 — Agent Runtime Adapter**

**\*\*الوضع المعلن:\*\*** مغلق ومثبت.

تم بناء:

\`\`\`text

Binding Guard

Live Revalidation

Atomic ACTIVE → EXECUTING

Exact Agent Handle Resolution

Timeout Handling

Execution Lifecycle

Execution Idempotency

No Rebinding

No Silent Fallback

\`\`\`

النتيجة المعمارية:

\`\`\`text

Selection ≠ Binding ≠ Execution

\`\`\`

**## C3.1 — Agent Business Control Wiring**

**\*\*الوضع المعلن:\*\*** مغلق ومثبت.

تم ربط:

\`\`\`text

Agent Manager UI

      ↓

Admin API

      ↓

zoon\_agents

      ↓

SupabaseAgentRegistry

      ↓

Deterministic Binding

\`\`\`

وأصبح الهدف المعلن هو **\*\*ZERO REDEPLOY\*\*** عند إضافة Agent أو تعطيله من Business/Admin layer.

**## C3.2 — Skill & Tool Policy Enforcement**

**\*\*الوضع المعلن:\*\*** مغلق ومثبت، مع اختبار Runtime حي لتعديل DB.

تم:

\`\`\`text

Skill = DB SSOT

Tool Definition = DB

Handler = Platform Code

No Dynamic Executable Upload

No Skill Silent Fallback

INVALID\_HANDLER\_ID enforcement

Tool Gate Intersection

\`\`\`

وأضيف اختبار \`C3.2-E2E-REAL\` بحسب التقرير المقدم، لإثبات أن تعديل تعريف Tool في DB ينعكس على التنفيذ الحي دون redeploy.

**---**

**# 12. معنى كل هذا في لغة بسيطة**

اليوم وصل Zoon — وفق الحالة التي قدمها الفريق — إلى مستوى يمكن فيه أن نقول:

\> **\*\*لدينا Core محصن نسبياً يستطيع اكتشاف Agent وتحديده وربطه وتنفيذه، مع Persistence في Supabase، ولدينا أول Business Control Plane حقيقي للـAgents، ولدينا Skill/Tool configuration حي من DB.\*\***

لكن هذا لا يعني بعد أن الرؤية النهائية اكتملت.

ما زالت هناك فجوة مهمة بين:

\`\`\`text

Zoon Core

\`\`\`

و:

\`\`\`text

Zoon Platform Economy

\`\`\`

أي أننا نحتاج الانتقال من **\*\*Agent Runtime\*\*** إلى **\*\*Platform Product\*\***.

**---**

**# 13. ما ينقصنا الآن حتى الرؤية النهائية**

**## C3.3 — DB-Driven Routing**

تحويل:

\`\`\`text

routing-patterns.ts

routing-config.ts

\`\`\`

من مصدر قرار تشغيلي أساسي إلى:

\`\`\`text

routing\_rules DB

     ↓

DB Routing Engine

     ↓

Unified Planner

\`\`\`

مع بقاء الـLLM في وضع Advisory، وليس صاحب القرار الأمني النهائي.

**### أهم مخاطر C3.3**

\- وجود Routing Rules قديمة تعمل بالتوازي.

\- اختلاف ترتيب الأولويات.

\- تداخل Routing مع Agent Registry.

\- صعوبة الـrollback.

\- عدم تسجيل نسخة القاعدة التي صنعت القرار.

لذلك نحتاج:

\`\`\`text

routing\_rule\_version

priority

active

scope

tenant\_scope

effective\_from

\`\`\`

وAudit للقرار.

**---**

**# 14. C3.4 — Swarm / Workflow Persistence**

الهدف هو نقل تصميم الـWorkflow من الرسم المحلي إلى عقد DB قابلة للاسترجاع:

\`\`\`text

Workflow

 ├── Nodes

 └── Edges

\`\`\`

لكن يجب عدم الخلط بين:

\`\`\`text

Workflow Definition

\`\`\`

و:

\`\`\`text

Execution Instance

\`\`\`

الأول configuration، والثاني runtime state.

**---**

**# 15. C3.5 — Business Agent Builder**

هنا تظهر واجهة العميل الحقيقية.

لكن يجب الحذر:

**\*\*Agent Builder الخاص بالعميل لا ينبغي أن يصبح Developer IDE.\*\***

العميل يحتاج مثلاً:

\`\`\`text

Choose Business Domain

Choose Capability

Assign Policy

Configure Approvals

Configure Business Terms

Publish

\`\`\`

ولا يحتاج:

\`\`\`text

Write Handler

Write Tool Runtime Code

Modify MTS

Modify Router Core

\`\`\`

**---**

**# 16. الطبقة التي ينبغي إضافتها بعد C3 — Developer Platform**

أقترح أن تصبح هذه مرحلة مستقلة رسمياً:

**# C4 — Zoon Developer Ecosystem**

وتشمل:

\`\`\`text

C4.0 Developer Identity & Organization Model

C4.1 Developer Portal

C4.2 Extension SDK

C4.3 Handler Studio / Sandbox

C4.4 Connector SDK

C4.5 Agent Design Studio

C4.6 Certification Pipeline

C4.7 Developer Deployment / Versioning

C4.8 Developer Observability

\`\`\`

**---**

**# 17. C4.0 — Developer Organization Model**

كل شركة Developer يجب أن تكون Organization مستقلة:

\`\`\`text

Developer Organization

   ├── Users

   ├── Projects

   ├── Extensions

   ├── Sandbox Environments

   ├── Published Packages

   ├── Credentials

   ├── Billing

   └── Audit

\`\`\`

ولا يجوز استخدام \`tenant\_id\` الواحد لمعالجة كل هذه المستويات بلا تمييز.

نحتاج إلى نموذج واضح مثل:

\`\`\`text

platform\_id

organization\_id

developer\_org\_id

customer\_org\_id

environment\_id

user\_id

\`\`\`

بحسب السياق.

**---**

**# 18. C4.1 — Developer Portal**

بوابة خاصة بالمطور:

\`\`\`text

My Organizations

My Extensions

Agents

Skills

Tools

Handlers

Connectors

Sandboxes

Tests

Certifications

Marketplace

Revenue

Audit

\`\`\`

**---**

**# 19. C4.2 — Extension SDK**

يجب أن يستطيع المطور استخدام SDK رسمي، وليس الوصول إلى تفاصيل الكور الداخلية.

مثلاً:

\`\`\`text

Zoon Capability SDK

Zoon Agent SDK

Zoon Connector SDK

Zoon Handler SDK

Zoon Workflow SDK

\`\`\`

كل SDK يجب أن يتعامل مع Contracts، لا مع internals غير مستقرة.

**---**

**# 20. C4.3 — Handler Studio / Sandbox**

هذه واحدة من أكثر الميزات الاستراتيجية قيمة.

**## المرحلة الأولى**

المطور يكتب/يبني Handler داخل بيئة Zoon.

**## المرحلة الثانية**

تشغيله على بيانات Synthetic.

**## المرحلة الثالثة**

تشغيل Security Tests.

**## المرحلة الرابعة**

تشغيل Contract Tests.

**## المرحلة الخامسة**

تشغيل Performance / Timeout Tests.

**## المرحلة السادسة**

Certification.

**## المرحلة السابعة**

Marketplace.

**### حالة Handler**

\`\`\`text

DRAFT

 ↓

SANDBOX\_TESTING

 ↓

SUBMITTED

 ↓

SECURITY\_REVIEW

 ↓

CERTIFIED

 ↓

PUBLISHED

 ↓

DEPRECATED

\`\`\`

ولا يتم الانتقال إلى \`PUBLISHED\` إلا بعد التحقق.

**---**

**# 21. C4.4 — Connector Ecosystem**

هذا مهم جداً لشركة Zoon.

شركة ERP تستطيع بناء:

\`\`\`text

SAP Connector

Oracle Connector

Microsoft Dynamics Connector

Custom ERP Connector

\`\`\`

وZoon يصبح طبقة موحدة فوقها.

**---**

**# 22. C4.5 — Agent Design Studio للمطورين**

هنا يمكن السماح للمطور برسم:

\`\`\`text

Agent

  ↓

Capabilities

  ↓

Skills

  ↓

Tools

  ↓

Workflow

  ↓

Policies

\`\`\`

والمنصة تنتج Definition قابلة للفحص.

لكن **\*\*لا يسمح للواجهة نفسها بتعديل Platform Constitution\*\***.

**---**

**# 23. C5 — Marketplace & Certification Economy**

بعد استقرار Developer Platform، أقترح فصل Marketplace اقتصادياً وتقنياً:

\`\`\`text

C5.0 Marketplace Core

C5.1 Package Registry

C5.2 Certification

C5.3 Licensing

C5.4 Usage Metering

C5.5 Revenue Share / Points

C5.6 Ratings / Reviews

C5.7 Customer Installation

C5.8 Updates / Rollback

\`\`\`

**## نظام النقاط**

يمكن أن يكون الـHandler أو Extension له:

\`\`\`text

Free

Points

Subscription

Enterprise License

\`\`\`

ويُحسب الاستهلاك حسب:

\`\`\`text

Execution

Volume

Connector Calls

Compute

Premium Capability

\`\`\`

لكن كل ذلك يقع في Control Plane مختلف عن Customer Data.

**---**

**# 24. نموذج النشر النهائي للـExtension**

المسار المقترح:

\`\`\`text

Developer

   ↓

Create Extension

   ↓

Sandbox

   ↓

Tests

   ↓

Certification

   ↓

Marketplace

   ↓

Customer Purchases

   ↓

Install

   ↓

Customer-local Configuration

   ↓

Customer-local Credentials

   ↓

Customer-local Binding

   ↓

Runtime

\`\`\`

وهكذا لا يصبح Marketplace بوابة تسريب بيانات.

**---**

**# 25. نموذج Business Domain النهائي**

مثال HR:

\`\`\`text

HR

├── Employees

├── Attendance

├── Leave

├── Overtime

├── Recruitment

├── Payroll

└── Performance

\`\`\`

ثم:

\`\`\`text

Terms

Concepts

Definitions

Policies

Metrics

Processes

Exceptions

Schedules

Expected Outcomes

Approvals

\`\`\`

والـBusiness Admin لا يرى بالضرورة:

\`\`\`text

AgentRuntimeBinding

MTS-01

IR

Handler internals

Provider internals

\`\`\`

بل يرى النتائج التجارية.

**---**

**# 26. العلاقة بين Business Domain وAgent**

هذا مهم جداً.

Business Domain لا يجب أن يساوي Agent.

مثلاً:

\`\`\`text

HR

\`\`\`

قد يستخدم:

\`\`\`text

hr\_attendance\_agent

hr\_policy\_agent

hr\_reporting\_agent

hr\_analytics\_agent

\`\`\`

لكن المؤسسة لا تحتاج إلى معرفة هذا التفصيل لكي تعمل.

الـDomain يقول:

\> ما الذي أحتاجه؟

والمنصة تحدد:

\> كيف سيتم تنفيذه؟

وهذا يحافظ على Separation of Concerns.

**---**

**# 27. القاعدة الذهبية للـBusiness User**

المستخدم التجاري يقول:

\`\`\`text

WHAT I WANT

\`\`\`

وليس:

\`\`\`text

WHICH AGENT / WHICH TOOL / WHICH HANDLER

\`\`\`

Zoon يجب أن تحل الثانية داخلياً.

**---**

**# 28. القاعدة الذهبية للـDeveloper Ecosystem**

المطور يقول:

\`\`\`text

HOW MY PRODUCT EXPOSES CAPABILITIES

\`\`\`

وليس:

\`\`\`text

HOW I BREAK ZOON CORE SECURITY

\`\`\`

المطور يملك مساحة بناء واسعة، لكن ليست له سلطة على Platform Constitution.

**---**

**# 29. القاعدة الذهبية لـZoon Platform Owner**

Zoon يجب أن يحتفظ بسلطة على:

\`\`\`text

Who can build

Who can publish

Which capabilities are enabled

Which handlers are certified

Which companies are allowed

Which APIs are available

Which security level applies

Which marketplace items are visible

\`\`\`

وهذا يخلق النموذج التجاري:

\`\`\`text

Zoon Platform Owner

      ↓

Controls the ecosystem

      ↓

Developer Ecosystem builds value

      ↓

Customers consume value

\`\`\`

**---**

**# 30. هل ما تم بناؤه حتى الآن كان في الاتجاه الصحيح؟**

**\*\*نعم، وبدرجة كبيرة.\*\***

لأن المراحل التي تم تنفيذها حتى الآن لم تكن مجرد إصلاح Bugs منفصلة، بل قامت بتأسيس عدة قواعد مطلوبة للرؤية:

\`\`\`text

C2.0

Security Constitution

       ↓

C2.1

Dynamic Registry + Binding + Persistence

       ↓

C2.2

Execution Boundary

       ↓

C3.1

Business Agent DB/API Control

       ↓

C3.2

DB Skill/Tool Configuration

\`\`\`

هذه السلسلة هي أساس منصة متعددة الأطراف.

ولكن **\*\*لم نكمل بعد الفصل الكامل بين الثلاثة:\*\***

\`\`\`text

Platform Engineering

Developer Ecosystem

Customer Business Control Plane

\`\`\`

ولهذا يجب تثبيت هذا الفصل قبل التوسع الكبير في UI.

**---**

**# 31. أين نحن الآن تحديداً؟**

**## الحالة الحالية**

\`\`\`text

                    ZOON

                     │

          ┌──────────┴──────────┐

          │                     │

       CORE ✅              BUSINESS 🟡

          │                     │

   C2.0 / C2.1 / C2.2       C3.1 / C3.2

          │                     │

          └──────────┬──────────┘

                     │

                  C3.3 →

                  C3.4 →

                  C3.5 →

                  C3.6 →

                     │

                     ▼

               DEVELOPER C4

                     │

                     ▼

                MARKETPLACE C5

\`\`\`

**### تم إنجازه بحسب التقارير الحالية**

\| المرحلة | الحالة المعلنة | الدور |

\|---|---|---|

\| C2.0 | ✅ مغلق | Hardening & Security |

\| C2.1 | ✅ مغلق | Registry / Binding / Persistence |

\| C2.2 | ✅ مغلق | Runtime Adapter |

\| C3.0 | ✅ منجز | Runtime Wiring Audit |

\| C3.1 | ✅ مغلق | Agent DB/API Integration |

\| C3.2-PRE | ✅ مغلق | Skill/Tool Sentinels |

\| C3.2 | ✅ مغلق | Skill/Tool Policy |

\| C3.3 | ⏳ لم يبدأ | Routing DB |

\| C3.4 | ⏳ لم يبدأ | Workflow/DAG Persistence |

\| C3.5 | ⏳ لم يبدأ | Business Agent Builder |

\| C3.6 | ⏳ لم يبدأ | Business E2E |

\| C4 | ⏳ تصميم مستقبلي | Developer Ecosystem |

\| C5 | ⏳ تصميم مستقبلي | Marketplace Economy |

**---**

**# 32. ما الذي ينقصنا تقنياً قبل أن نقول إن Zoon أصبحت Platform؟**

**## 32.1 Tenant Architecture موحدة**

يجب تعريف النموذج الرسمي:

\`\`\`text

Platform

Organization

Developer Organization

Customer Organization

Environment

User

Role

Data Scope

\`\`\`

**## 32.2 IAM مركزي**

الـIAM يجب أن يفهم:

\`\`\`text

platform admin

zoon engineer

developer admin

developer user

customer admin

business user

support

certification reviewer

marketplace admin

\`\`\`

**## 32.3 Database RLS Matrix**

ليس فقط جدول \`zoon\_agents\` و\`zoon\_agent\_bindings\`، بل كل جداول C3/C4/C5 يجب أن تكون لها سياسات عزل واضحة.

**## 32.4 Secret / Credential Layer**

خاصة مع Connectors.

**## 32.5 Environment Isolation**

\`\`\`text

dev

staging

production

sandbox

\`\`\`

**## 32.6 Versioned Artifact Model**

كل Extension يجب أن يحمل:

\`\`\`text

artifact\_id

version

publisher

certification\_status

dependencies

permissions

compatibility

\`\`\`

**## 32.7 Certification Pipeline**

قبل أن يدخل الكود إلى Production.

**## 32.8 Marketplace Install Boundary**

تثبيت Extension لا يعني منحه كل صلاحيات النظام.

**---**

**# 33. خطة التنفيذ الشاملة المقترحة**

**## المرحلة A — الحالية: Core Hardening**

\`\`\`text

C2.0 ✅

C2.1 ✅

C2.2 ✅

\`\`\`

الهدف: Runtime موثوق.

**## المرحلة B — Business Control Plane**

\`\`\`text

C3.0 ✅

C3.1 ✅

C3.2 ✅

C3.3

C3.4

C3.5

C3.6

\`\`\`

الهدف: المؤسسة تستطيع إدارة أعمالها واستخدام قدرات Zoon دون تعديل الكود.

**## المرحلة C — Developer Platform**

\`\`\`text

C4.0 Identity

C4.1 Developer Portal

C4.2 SDK

C4.3 Sandbox

C4.4 Connector SDK

C4.5 Agent Studio

C4.6 Certification

C4.7 Publishing

C4.8 Observability

\`\`\`

الهدف: شركات البرمجيات تستطيع بناء قدرات جديدة فوق Zoon.

**## المرحلة D — Marketplace Economy**

\`\`\`text

C5.0 Marketplace

C5.1 Registry

C5.2 Certification

C5.3 Licensing

C5.4 Metering

C5.5 Points / Revenue Share

C5.6 Installation

C5.7 Versioning / Rollback

\`\`\`

الهدف: Zoon تتحول إلى Ecosystem اقتصادي.

**---**

**# 34. خطة الأولويات العملية من الآن**

**## الأولوية 1 — إنهاء C3 Business Control Plane**

لا ينبغي القفز إلى Marketplace قبل اكتمال:

\`\`\`text

Routing

Workflow

Business Builder

Business E2E

\`\`\`

**## الأولوية 2 — تثبيت Multi-Tenant Constitution**

قبل دخول شركات Developer متعددة، يجب أن يكون لدينا:

\`\`\`text

Organization Isolation

Tenant Isolation

DB Isolation

Cache Isolation

Storage Isolation

Secrets Isolation

Execution Isolation

\`\`\`

وإلا سنبني Ecosystem قبل امتلاك حدوده الأمنية.

**## الأولوية 3 — بناء Developer Platform**

ثم:

\`\`\`text

Sandbox

SDK

Certification

\`\`\`

**## الأولوية 4 — Marketplace**

بعد وجود Certification وPackage Registry.

**---**

**# 35. Acceptance Matrix للرؤية النهائية**

لنعتبر Zoon قد حققت الرؤية عندما تمر الاختبارات التالية:

**## Business Layer**

\`\`\`text

Business Admin creates Domain

        ↓

Configures Terms/Policies/Processes

        ↓

Uses existing Capabilities

        ↓

No agent coding required

\`\`\`

**## Developer Layer**

\`\`\`text

Developer creates Extension

        ↓

Builds Handler in Sandbox

        ↓

Tests

        ↓

Certification

        ↓

Marketplace

\`\`\`

**## Customer Layer**

\`\`\`text

Customer installs Extension

        ↓

Connects own system

        ↓

Uses own credentials

        ↓

No access to Developer private data

\`\`\`

**## Security Layer**

\`\`\`text

Developer A cannot read Developer B

Developer cannot read Customer Data

Customer A cannot read Customer B

Business Admin cannot break Platform Constitution

Uncertified Handler cannot execute in Production

\`\`\`

**---**

**# 36. المثال الكامل الذي يلخص الرؤية**

لنفترض أن شركة ERP اسمها \`AcmeERP\` انضمت إلى Zoon Developer Ecosystem.

**### AcmeERP**

تبني:

\`\`\`text

AcmeERP Connector

Purchase Order Handler

Supplier Analysis Capability

Procurement Skill

Procurement Agent Template

\`\`\`

وتختبر الـHandler في:

\`\`\`text

Zoon Sandbox

\`\`\`

ثم يحصل على:

\`\`\`text

Certification ✅

\`\`\`

وينشر:

\`\`\`text

Acme Procurement Intelligence Pack 1.0

\`\`\`

**### شركة عميلة**

تشتري الـPack.

تربطه إلى ERP الخاص بها.

ثم مدير المشتريات يحدد:

\`\`\`text

Procurement

├── Supplier Definition

├── Approval Threshold

├── Late Purchase Rule

└── Expected Delivery Time

\`\`\`

والمستخدم يقول:

\> "أظهر أوامر الشراء المتأخرة واذكر الموردين الذين تكرر تأخرهم أكثر من ثلاث مرات، ثم جهز طلب اعتماد للمدير المالي."

ويحدث داخلياً:

\`\`\`text

Business Request

   ↓

Capability Resolution

   ↓

Agent Registry

   ↓

Deterministic Binding

   ↓

Live Revalidation

   ↓

Acme Connector / Handler

   ↓

Customer ERP

   ↓

Evidence

   ↓

Approval

   ↓

Business Result

\`\`\`

المستخدم لا يعرف أي Agent نفذ العملية ولا يحتاج لذلك.

**---**

**# 37. ما الذي يجب ألا نفعله؟**

**## لا نبني Business Builder كنسخة مصغرة من Developer IDE**

لأن هذا سيخلط:

\`\`\`text

Business Configuration

\`\`\`

مع:

\`\`\`text

Platform Engineering

\`\`\`

**## لا نجعل كل شيء Editable من UI**

هناك فرق بين:

\`\`\`text

Configurable

\`\`\`

و:

\`\`\`text

Mutable Code

\`\`\`

**## لا نسمح للـLLM بأن يصبح صاحب قرار أمني**

LLM = advisory.

Registry + Policy + Binding = authority.

**## لا نحول Marketplace إلى قناة Credentials**

Marketplace يوزع Artifacts، لا أسراراً.

**## لا نسمح للـDeveloper بأن يرى Customer Data افتراضياً**

حتى لو كان هو الذي بنى Extension.

**---**

**# 38. قرارات يجب أن يعتمدها مؤسسو Zoon الآن**

1\. **\*\*اعتماد النموذج الطبقي رسمياً:\*\*** Platform / Developer / Customer Business / Business User.

2\. **\*\*اعتماد Developer Ecosystem كطبقة مستقلة، وليس جزءاً من Business Builder.\*\***

3\. **\*\*اعتماد Handler Sandbox كجزء رسمي من استراتيجية المنصة المستقبلية.\*\***

4\. **\*\*اعتماد Marketplace كاقتصاد Extensions وليس مجرد متجر ملفات.\*\***

5\. **\*\*اعتماد Multi-Tenant Privacy Constitution قبل فتح Developer Ecosystem على نطاق واسع.\*\***

6\. **\*\*اعتماد أن Business User لا يحتاج إلى معرفة Agents.\*\***

7\. **\*\*اعتماد أن Business Domain لا يساوي Agent.\*\***

8\. **\*\*اعتماد أن Skill = Procedural Knowledge، Workflow = Deterministic Process، Tool = Executable Capability، Handler = Platform/Certified Code.\*\***

**---**

**# 39. قرارات يجب أن يعتمدها فريق البرمجة**

1\. بناء \`Organization / DeveloperOrg / CustomerOrg / Environment\` ككيانات أولية في IAM.

2\. وضع RLS Policies واختبارات cross-tenant على جميع الجداول الحساسة، وليس جداول Agent فقط. Supabase يوصي بتفعيل RLS والجمع بين grants والسياسات، مع اختبار SELECT/INSERT/UPDATE/DELETE صراحةً. citeturn877223search0

3\. فصل Credentials عن Extensions والـHandlers.

4\. تعريف Artifact Registry موحد.

5\. تعريف Certification Pipeline قبل Production Execution.

6\. تعريف Sandbox Boundary قبل السماح بإنشاء Handlers من UI.

7\. تثبيت Versioning لكل Extension/Agent/Skill/Handler/Workflow.

8\. تثبيت Audit لجميع عمليات Builder وDeveloper.

9\. منع أي API أو UI من تجاوز Platform Constitution.

10\. إضافة اختبارات Cross-Tenant Negative Tests كجزء من كل مرحلة مستقبلية، لأن العزل يجب أن يشمل DB وCache وStorage وCompute. citeturn877223search3

**---**

**# 40. الخلاصة النهائية**

الرؤية التي نتحرك نحوها ليست:

\> **\*\*"نبني نظاماً يستطيع إنشاء Agents."\*\***

بل:

\> **\*\*"نبني منصة AI Operating System تسمح لـZoon بإدارة Core محصن، وتسمح لشركات البرمجيات ببناء قدرات فوق أنظمتها، وتسمح للمؤسسات بإدارة أعمالها بلغتها، وتسمح للمستخدم النهائي باستهلاك هذه القدرات دون معرفة التعقيد الداخلي."\*\***

الصورة النهائية هي:

\`\`\`text

                        ZOON

                 PLATFORM OWNER

                        │

        ┌───────────────┼────────────────┐

        │               │                │

   PLATFORM CORE   DEVELOPER         MARKETPLACE

   & GOVERNANCE    ECOSYSTEM            ECONOMY

        │               │                │

        │          Sandbox / SDK         │

        │          Extensions            │

        │          Handlers               │

        │          Connectors             │

        └───────────────┬────────────────┘

                        │

                        ▼

               CUSTOMER ORGANIZATION

                        │

                BUSINESS CONTROL PLANE

                        │

        ┌───────────────┼────────────────┐

        │               │                │

       HR             Finance          Sales

        │

   Terms / Policies / Processes / Metrics /

   Exceptions / Approvals / Expected Outcomes

                        │

                        ▼

                 BUSINESS USERS

                        │

        Chat / Reports / Processes / Approvals

        Question Center / Evidence / Trace

\`\`\`

وبهذه الرؤية يصبح كل ما تم إنجازه في C2.0 وC2.1 وC2.2 وC3.1 وC3.2 **\*\*طبقة تأسيسية ضرورية\*\***، وليس مساراً منفصلاً عن المنتج.

لكننا الآن عند نقطة انتقال مهمة:

\`\`\`text

FROM:

Secure Agent Runtime

TO:

Zoon Platform

\`\`\`

والفاصل بين الاثنين هو بناء **\*\*Business Control Plane الكامل + Developer Ecosystem + Sandbox + Certification + Marketplace + Privacy Constitution\*\***.

**---**

**# Appendix A — خارطة الحالات المرجعية**

\`\`\`text

CORE

├── C2.0 ✅

├── C2.1 ✅

└── C2.2 ✅

BUSINESS CONTROL PLANE

├── C3.0 ✅

├── C3.1 ✅

├── C3.2 ✅

├── C3.3 ⏳

├── C3.4 ⏳

├── C3.5 ⏳

└── C3.6 ⏳

DEVELOPER ECOSYSTEM

├── C4.0 ⏳

├── C4.1 ⏳

├── C4.2 ⏳

├── C4.3 ⏳

├── C4.4 ⏳

├── C4.5 ⏳

├── C4.6 ⏳

├── C4.7 ⏳

└── C4.8 ⏳

MARKETPLACE ECONOMY

├── C5.0 ⏳

├── C5.1 ⏳

├── C5.2 ⏳

├── C5.3 ⏳

├── C5.4 ⏳

├── C5.5 ⏳

├── C5.6 ⏳

└── C5.7 ⏳

\`\`\`

**---**

**# Appendix B — المصطلحات الدستورية المقترحة**

\| المصطلح | التعريف |

\|---|---|

\| Platform Core | الكور المحمي الذي تملكه Zoon |

\| Business Control Plane | طبقة إعداد وتشغيل أعمال المؤسسة |

\| Developer Ecosystem | طبقة إنشاء Extensions بواسطة شركات البرمجيات |

\| Capability | عقد وظيفي لما يمكن للنظام فعله |

\| Agent | كيان ذكي ينفذ مهاماً ضمن سياق محدد |

\| Role | سياسة وصلاحيات الوكيل |

\| Skill | معرفة وتعليمات إجرائية |

\| Workflow | سير تنفيذ إجرائي حتمي |

\| Tool | قدرة تنفيذية محددة |

\| Handler | كود تنفيذ القدرة |

\| Connector | طبقة ربط بالنظام الخارجي |

\| Binding | قرار ربط حتمي يحكم التنفيذ |

\| Sandbox | بيئة اختبار معزولة |

\| Certification | إثبات أن Artifact مؤهل للنشر |

\| Marketplace Artifact | Extension موزع عبر Marketplace |

\| Customer Installation | نسخة/إعداد محلي للعميل |

\| Customer Data Plane | البيانات التشغيلية الخاصة بالعميل |

\| Control Plane | إدارة السياسات والتكوين والهوية والحالة |

**---**

**# Appendix C — مراجع خارجية هندسية**

\- Supabase — Row Level Security and database authorization: https\://supabase.com/docs/guides/database/postgres/row-level-security

\- Supabase — Securing your data: https\://supabase.com/docs/guides/database/secure-data

\- OWASP — Multi-Tenant Security Cheat Sheet: https\://cheatsheetseries.owasp.org/cheatsheets/Multi\_Tenant\_Security\_Cheat\_Sheet.html

---

# FINAL MANAGEMENT & ARCHITECTURAL REVIEW ADDENDUM v2.0

---

# 0. قرار الإدارة المطلوب

القرار المطلوب ليس الموافقة على «Agent Builder» كمنتج منفرد، بل اعتماد Zoon كمنصة متعددة الطبقات لها ثلاثة ملاك وظيفيين واضحين فوق Core مشترك:

1. **Zoon Platform Owner:** يملك الدستور، الأمن، Runtime، Marketplace، Certification، IAM، سياسات المنصة، والبنية المشتركة.
2. **Developer Ecosystem:** شركات البرمجيات والمطورون الذين يضيفون قدرات وConnectors وExtensions فوق أنظمة عملائهم، ضمن حدود Zoon.
3. **Customer Business Organization:** المؤسسات التي تضبط أعمالها وDomains وسياساتها وبياناتها، وتستهلك القدرات دون أن تتحول إلى فريق Platform Engineering.

ويضاف إلى ذلك **Business User** كمستخدم استهلاكي نهائي وليس كطبقة بناء تقنية.

**القرار الاستراتيجي:**

```text
Zoon is not an Agent Builder.
Zoon is an AI Operating Layer + Governance Platform + Developer Ecosystem.
```

---

# 1. الرؤية النهائية في جملة واحدة

> **Zoon هي طبقة تشغيل ذكاء اصطناعي وحوكمة فوق أنظمة المؤسسات، تجعل المؤسسة تعبّر عمّا تريد إنجازه بلغة الأعمال، وتجعل شركات البرمجيات تعبّر عن قدرات أنظمتها من خلال Extensions آمنة وقابلة للتوزيع، بينما يحتفظ Zoon بالسيطرة على الدستور الأمني والتنفيذ والاعتماد والاقتصاد والمنظومة المشتركة.**

هذه الرؤية متسقة مع المستند الأساسي الذي يعرّف Zoon كـ AI Operating Layer وليس مجرد Chatbot أو Agent Builder. fileciteturn2file0L17-L27

---

# 2. المشكلة التي نحاول حلها

## 2.1 مشكلة المؤسسة

المؤسسة لديها ERP/HR/CRM/Finance/Databases/APIs، لكنها لا تريد أن تبني Runtime للـAgents. هي تريد أن تقول:

```text
WHAT I WANT
```

وليس:

```text
WHICH AGENT
WHICH SKILL
WHICH TOOL
WHICH HANDLER
```

مثال:

> «أريد معرفة الموظفين الذين تجاوزوا حد التأخير خلال الشهر، وتصنيف الأسباب، وإرسال الحالات التي تحتاج موافقة المدير.»

المنصة هي التي تتكفل داخلياً بسلسلة:

```text
Business Intent
 → Domain Context
 → Capability Resolution
 → Routing
 → Agent Eligibility
 → Deterministic Binding
 → Tool Gate
 → Handler / Connector
 → Evidence
 → Approval
 → Business Result
```

## 2.2 مشكلة شركات البرمجيات

شركة ERP أو CRM لا تريد بناء منصة Agent كاملة، لكنها تملك معرفة عميقة بأنظمتها. Zoon تمنحها طبقة تساعدها على:

- تعريف Connectors.
- كشف Capabilities.
- بناء Agent Templates.
- صياغة Skills وWorkflows.
- بناء Handlers داخل بيئة Sandbox محكومة.
- اختبار Extensions.
- الحصول على Certification.
- نشرها في Marketplace.
- إدارة الإصدارات والتوزيع التجاري.

المستند الأساسي يضع هذه المسؤوليات ضمن Developer Ecosystem ويؤكد أن امتلاك Extension لا يمنح المطور Customer Data. fileciteturn2file0L319-L375

## 2.3 مشكلة Zoon

إذا أصبحت كل طبقة قابلة للتعديل بلا حدود، ستتحول Zoon إلى مجموعة forks وexceptions. لذلك:

> **Business Configuration is Dynamic; Platform Constitution is Controlled.**

هذه ليست عبارة تسويقية؛ بل مبدأ فصل صلاحيات.

---

# 3. النموذج الطبقي النهائي

نوصي باعتماد النموذج التالي رسمياً:

```text
┌─────────────────────────────────────────────────────────────┐
│                    ZOON PLATFORM OWNER                    │
│ Constitution • IAM • Security • Runtime • Marketplace      │
│ Certification • Billing • Governance • Platform APIs       │
└──────────────────────────────┬──────────────────────────────┘
                               │
             ┌─────────────────┴─────────────────┐
             │                                   │
┌────────────▼────────────┐          ┌───────────▼────────────┐
│   DEVELOPER ECOSYSTEM   │          │ CUSTOMER ORGANIZATION  │
│ SDK • Sandbox • Ext.    │          │ Business Control Plane │
│ Handlers • Connectors   │          │ Domains • Policies    │
│ Agents • Skills         │          │ Processes • Metrics   │
│ Workflows • Marketplace │          │ Approvals • Data      │
└────────────┬────────────┘          └───────────┬────────────┘
             │                                   │
             └────────────────┬──────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │    BUSINESS USER  │
                    │ Chat • Reports    │
                    │ Processes • Q&A   │
                    │ Evidence • Trace  │
                    └───────────────────┘
```

الطبقات الثلاث الوظيفية المهمة هي إذن:

```text
Platform Engineering / Core
Developer Ecosystem
Customer Business Control Plane
```

أما Business User فهو consumer وليس صاحب Runtime.

---

# 4. ملكية كل طبقة

## 4.1 Zoon Platform Owner

يمتلك:

```text
Platform Core
Security Constitution
Runtime
IAM
Tenant Isolation
Execution Infrastructure
Sandbox Infrastructure
Certification
Marketplace
Billing
Global Governance
Platform APIs
```

وله الحق في فتح وإغلاق قدرات المنصة أمام شركات Developer Ecosystem.

## 4.2 Developer Ecosystem

يمتلك:

```text
Extension Designs
Agent Packages
Skill Packages
Tool Definitions
Handlers
Connectors
Workflow Definitions
Templates
Industry Packages
```

لكن لا يمتلك:

```text
Customer Credentials
Customer Data
Platform Constitution
Global Security Policy
```

## 4.3 Customer Organization

تمتلك:

```text
Business Domains
Business Terms
Concepts
Definitions
Policies
Metrics
Processes
Exceptions
Schedules
Expected Outcomes
Approvals
Business Data
Customer Credentials
Customer-local Configuration
Customer-local Bindings
```

## 4.4 Business User

يستهلك:

```text
Chat
Reports
Processes
Approvals
Question Center
Evidence
Decision Trace
Notifications
Dashboards
```

ولا يحتاج إلى معرفة تفاصيل Agents أو Handlers.

---

# 5. Business Domain — المجال الحقيقي للمؤسسة

يجب اعتماد هذه الكيانات كطبقة أعمال مستقلة:

```text
HR
Finance
Sales
Procurement
Operations
```

وكل Domain يمكنه امتلاك:

```text
Terms
Concepts
Definitions
Policies
Metrics
Processes
Exceptions
Schedules
Expected Outcomes
Approvals
```

هذه الطبقة لا تبني Agents. هي تحدد **معنى الأعمال وقواعدها**.

## مثال: HR

```text
HR
├── Employees
├── Attendance
├── Leave
├── Overtime
├── Recruitment
├── Payroll
└── Performance
```

ثم:

```text
Attendance Policy
Late Threshold = 15 min
Work Hours = 08:00–16:00
Approval Escalation = HR Manager → Director
```

المؤسسة لا تضطر إلى معرفة أي Agent سينفذ ذلك.

---

# 6. القاعدة الدستورية للكيانات التقنية

يجب تثبيت هذه المعادلة في كل وثائق المنتج والكود:

```text
Capability
≠ Agent
≠ Role
≠ Skill
≠ Tool
≠ Handler
≠ Provider
≠ Workflow
≠ Connector
```

والتعريف العملي:

| الكيان | وظيفته |
|---|---|
| Capability | عقد لما يستطيع النظام فعله |
| Agent | كيان ذكي ينفذ مهاماً ضمن سياق |
| Role | سياسة وصلاحيات |
| Skill | معرفة وتعليمات إجرائية |
| Workflow | تسلسل تنفيذي حتمي |
| Tool | قدرة تنفيذية منفردة |
| Handler | الكود الذي ينفذ Tool |
| Connector | بوابة اتصال بالنظام الخارجي |
| Provider | البنية التي توفر خدمة تنفيذ/نموذج |
| Binding | القرار الحتمي الذي يسمح بالتنفيذ |

---

# 7. Skill وWorkflow وTool وHandler — الحدود النهائية

هذه النقطة مهمة جداً في تصميم المنتج.

## Skill

```text
Skill = HOW TO THINK / HOW TO OPERATE
```

مثلاً:

```text
راجع سياسة المشتريات.
حدد الحد المالي.
تحقق من الاستثناءات.
حدد ما يحتاج موافقة.
```

Skill ليست Runtime Code.

## Workflow / Pipeline

```text
Workflow = HOW THE SYSTEM EXECUTES A DETERMINISTIC PROCESS
```

مثال:

```text
Load Purchase Orders
        ↓
Validate Date Range
        ↓
Check Late Orders
        ↓
Aggregate Supplier History
        ↓
Apply Business Rule
        ↓
Create Approval Request
```

## Tool

```text
Tool = ONE EXECUTABLE CAPABILITY
```

مثال:

```text
inventory.read
supplier.history
purchase_order.list
approval.create
```

## Handler

```text
Handler = THE ACTUAL EXECUTABLE IMPLEMENTATION
```

مثلاً:

```text
inventory-fetcher
sap-purchase-order-reader
oracle-payroll-reader
```

وهنا يتضح أن Skill يمكن أن تطلب مجموعة Tools، لكن لا يمكنها اختراع Handler جديد من نفسها.

---

# 8. لماذا هذا الفصل مهم تجارياً؟

لأنه يعطي Zoon ثلاث درجات من المرونة:

```text
Business Flexibility
        ↑
Skill / Workflow / Configuration
        ↑
Tool Definitions
        ↑
Certified Handlers / Connectors
        ↑
Platform Constitution
```

أي أن المرونة تتوسع كلما اقتربنا من طبقة الأعمال، بينما تكون السلطة التنفيذية الأكثر حساسية قرب Platform Core.

---

# 9. الوضع الراهن — ماذا بنينا فعلاً؟

بحسب تقارير الفريق الحالية، تم الوصول إلى نقطة مهمة جداً:

```text
C2.0 ✅
Security Hardening

C2.1 ✅
Registry + Deterministic Binding + Persistence

C2.2 ✅
Runtime Adapter

C3.1 ✅
Business Agent DB/API Control

C3.2 ✅
DB Skill/Tool Policy
```

أي أن Zoon لم تعد مجرد مجموعة ملفات Agent؛ بل أصبح لديها Core قادر على:

```text
Discover
→ Validate
→ Select
→ Bind
→ Persist
→ Revalidate
→ Execute
```

ومن أهم ما تم إثباته حسب التقارير:

- Agent Registry يعمل مع Supabase.
- Binding محفوظ في `zoon_agent_bindings`.
- Idempotency حقيقية على مستوى التخزين.
- Tenant isolation اختُبرت.
- C2.2 يمنع إعادة الاختيار أثناء التنفيذ.
- Skills أصبحت DB-driven.
- Tool definitions يمكن تعديلها من DB.
- Handler implementation بقيت محمية في Platform Code.
- C3.1 فتح إدارة Agent من Business/Admin layer.

---

# 10. أين لم نصل بعد؟

رغم تقدم Core، ما زالت هناك فجوة بين:

```text
Secure Agent Runtime
```

وبين:

```text
Zoon Platform Product
```

وهذه الفجوة هي C3.3 وما بعدها ثم Developer Platform وMarketplace.

المستند الأساسي يصف هذه النقلة صراحة باعتبارها انتقالاً من Core محصن إلى Platform Economy. fileciteturn2file0L1225-L1249

---

# 11. أهم فجوة حالية: Capability Resolution Engine

نعتبر هذه الإضافة ذات أولوية قبل اعتبار C3.3 مجرد Routing Database.

المشكلة:

```text
User:
"اعمل لي تقريراً عن الموردين المتأخرين"
```

كيف يتحول هذا إلى:

```text
Capability = procurement.late_orders
```

ثم:

```text
Eligible Agents
```

ثم:

```text
Binding
```

ثم:

```text
Workflow / Tool / Handler
```

هذا هو **Capability Resolution Engine**.

## العقد المقترح

```text
Business Request
+ Domain Context
+ User Authorization
+ Business Rules
        ↓
Candidate Capabilities
        ↓
Deterministic Resolution
        ↓
Resolved Capability
        ↓
Routing
        ↓
Agent Registry
        ↓
Binding
```

الـLLM يمكنه اقتراح المعنى، لكنه لا يمتلك السلطة النهائية.

---

# 12. C3.3 — DB-Driven Routing + Capability Resolution

لذلك يُعاد تعريف C3.3 داخلياً إلى مسارين:

```text
C3.3-A Capability Resolution
C3.3-B DB Routing Engine
```

ولا ينبغي السماح لمسارات قديمة مثل:

```text
routing-patterns.ts
routing-config.ts
```

أن تعمل بالتوازي بعد تفعيل المسار الجديد.

كل قرار Routing يجب أن يحمل:

```text
routing_rule_id
routing_rule_version
priority
scope
tenant_scope
effective_from
active
created_by
```

ويجب تسجيل القاعدة التي صنعت القرار في Trace.

---

# 13. Business Control Plane — ما الذي يجب أن يرى المستخدم؟

## لا يرى:

```text
MTS-01
IR
Binding ID
Handler internals
Provider internals
Agent Runtime internals
```

## يرى:

```text
Business Domain
Policy
Process
Approval
Expected Outcome
Status
Evidence
Decision Trace
```

مثال شاشة HR:

```text
HR

Attendance Policy
Late Threshold: 15 min
Approval Escalation: HR Manager

Available Business Services:
✓ Attendance Analysis
✓ Late Employee Report
✓ Overtime Report
✓ Leave Analysis
```

لا حاجة لإظهار:

```text
hr-attendance-agent
postgres-handler-v4
MTS-01-plan-8732
```

إلا في طبقة تشخيصية مخولة للمختصين.

---

# 14. Developer Ecosystem — ما الذي يستطيع المطور بناءه؟

المطور يستطيع بناء:

```text
Capability Package
Agent Template
Skill Package
Tool Definition
Handler
Connector
Workflow
Routing Package
Industry Extension
```

لكن توجد طبقتان مختلفتان:

```text
Definition Layer
```

و:

```text
Executable Layer
```

## Definition Layer — قابلة للتكوين

```text
Skill SOP
Tool Description
Input Schema
Routing Metadata
Agent Metadata
Workflow Definition
```

## Executable Layer — محكومة

```text
Handler Code
Connector Runtime
Platform APIs
Credential Access
```

هذا الفصل يسمح بمنتج مرن دون فتح الكور.

---

# 15. Handler Studio — نعم، لكنه ليس Business Builder

نوصي باعتماد **Zoon Developer Handler Studio** كمنتج مستقل داخل Developer Ecosystem.

المسار:

```text
Developer
 ↓
Handler Studio
 ↓
Sandbox
 ↓
Synthetic Dataset
 ↓
Security Scan
 ↓
Contract Tests
 ↓
Performance Tests
 ↓
Certification
 ↓
Marketplace
```

لكن هناك فرق حاسم:

```text
Business UI
    ≠
Developer Studio
```

العميل يضبط الأعمال.  
المطور يطوّر التنفيذ.

---

# 16. هل Handler يمكن أن يبنى من الواجهة؟

نعم، كهدف استراتيجي، بشرط ألا يعني ذلك أن UI تشغل كوداً خاماً مباشرة.

النموذج الصحيح:

```text
Handler Studio
    ↓
Source / DSL / SDK
    ↓
Build Artifact
    ↓
Sandbox Execution
    ↓
Security Verification
    ↓
Certification
    ↓
Signed Artifact
    ↓
Production Runtime
```

والـHandler المعتمد يجب أن يعمل داخل حدود إنتاجية مستقلة أيضاً، لأن حماية Sandbox وحدها غير كافية.

نوصي مستقبلاً بعزل على مستوى العملية/الملف/الشبكة والـcredentials، مع default-deny egress، مع إمكان تقديم مستويات عزل أعلى للبيئات المنظمة. هذا يتفق مع أنماط منصات Agent الحديثة التي تفصل control plane عن execution plane وتستخدم sandboxes وcredential scoping وnetwork policies. citeturn759395search0turn759395search6turn759395search9

---

# 17. Production Handler Execution Isolation

هذه إضافة يجب اعتمادها كـP0/P1 في Developer Platform.

لا يكفي:

```text
Sandbox = Isolated
```

بل يجب أن تكون:

```text
Production Execution
= Isolated
+ Least Privilege
+ Network Allowlist
+ Credential Scoping
+ Resource Limits
+ Audit
+ Kill Switch
```

ويفضل أن تكون الـCredentials خارج الكود تماماً:

```text
Handler
 ↓
Connector Runtime
 ↓
Credential Broker / Vault
 ↓
Customer System
```

هذا يتوافق أيضاً مع أنماط المنصات متعددة المستأجرين التي تضع credential management والسياسات عند gateway/control-plane بدلاً من كشف الأسرار للكود. citeturn759395search1turn759395search8

---

# 18. Certification ليست لحظة اعتماد فقط

نقترح دورة حياة:

```text
DRAFT
 ↓
SANDBOX_TESTING
 ↓
SUBMITTED
 ↓
SECURITY_REVIEW
 ↓
CERTIFIED
 ↓
PUBLISHED
 ↓
MONITORED
 ↓
DEPRECATED / REVOKED
```

ويجب أن يكون لدى Zoon:

```text
Artifact Signature
Dependency Scan
Version Attestation
Certification Record
Revocation Record
Kill Switch
```

لأن Extension آمن اليوم قد يصبح خطراً غداً بسبب dependency vulnerability أو تغيير سلوك خارجي.

---

# 19. Marketplace — ليس مجرد متجر

Marketplace النهائي يجب أن يكون:

```text
Package Registry
+
Certification
+
Licensing
+
Installation
+
Versioning
+
Metering
+
Revenue Share
+
Revocation
```

الـArtifact المنشور عالمي، لكن:

```text
Customer Binding
Customer Credentials
Customer Configuration
Customer Data
```

تبقى محلية للعميل.

النمط:

```text
Marketplace Artifact
 ↓
Customer Installation
 ↓
Customer-local Binding
 ↓
Customer Credentials
 ↓
Customer Data
```

---

# 20. اقتصاد النقاط والـMetering

نظام النقاط ليس طبقة Billing تجميلية، بل يحتاج instrumentation منذ الآن.

يجب أن نستطيع نسبة استهلاك العملية إلى:

```text
Platform
Developer Organization
Customer Organization
Artifact
Capability
Handler
Connector
Execution
```

ومقاييس مثل:

```text
Execution Count
Connector Calls
Compute Time
Model Usage
Data Volume
Premium Capability Usage
```

ويجب أن تكون أحداث القياس قابلة للتدقيق وغير قابلة للتلاعب من Artifact نفسه.

---

# 21. Contract Evolution

قبل انتشار SDK وMarketplace يجب أن نضع:

```text
Contract Version
Compatibility Policy
Deprecation Policy
Migration Window
Minimum Supported Version
Breaking Change Policy
```

مثال:

```text
Tool Contract v2
 ↓
Compatible with Handler API v1.x
 ↓
Deprecated after 12 months
 ↓
Migration required
```

وكل Binding قديم يجب أن يحتفظ بنسخ العقود والسياسات التي أنشئ بها.

---

# 22. Evidence وDecision Trace كبيانات حساسة

Decision Trace ليس مجرد Log.
قد يحتوي:

```text
User Request
Business Context
Tool Results
Identifiers
Policy Decisions
Execution Metadata
```

لذلك يجب تعريف:

```text
Trace Ownership
Trace Retention
Trace Visibility
Trace Redaction
Cross-Tenant Access
Developer Trace Visibility
Customer Trace Visibility
```

القاعدة المقترحة:

```text
Developer sees:
    Extension diagnostics

Customer sees:
    Business Evidence / Decision Trace

Platform Security sees:
    Full governed audit when authorized
```

لا يجوز أن تصبح Trace قناة تسمح للمطور باستنتاج Customer Data.

---

# 23. Multi-Tenant Constitution

قبل فتح Developer Ecosystem على نطاق واسع، يجب تثبيت isolation على مستويات:

```text
Organization
Tenant
User
Environment
Database
Cache
Storage
Secrets
Execution
Traces
Billing
```

النموذج المقترح:

```text
platform_id
organization_id
developer_org_id
customer_org_id
environment_id
user_id
```

وهذه ليست مجرد أسماء؛ يجب أن تتحول إلى claims وpolicies فعلية في IAM وDB وruntime.

من المهم أيضاً فصل control plane وapplication/data plane؛ هذا نمط مستخدم في معماريات agentic multi-tenant الحديثة. citeturn759395search0turn759395search6

---

# 24. RLS ليس كافياً وحده

يجب أن يكون لدينا دفاع متعدد الطبقات:

```text
Identity
 ↓
Authorization
 ↓
Tenant Context
 ↓
DB RLS
 ↓
Application Checks
 ↓
Connector Scope
 ↓
Execution Isolation
```

أي أن اختراق UI لا يجب أن يعني اختراق Tenant Boundary.

---

# 25. C3 من منظور Product

C3 ليست «مزيداً من البرمجة» فقط.
هي المرحلة التي يبدأ فيها Zoon بالتحول من Engine إلى Product.

```text
C2
Secure Core

C3
Business Control Plane

C4
Developer Platform

C5
Marketplace Economy
```

وهذا يجعل C3 مرحلة Product-Architecture وليس Engineering Cleanup فقط.

---

# 26. الخطة التنفيذية بعد المراجعة

## C3.0
Runtime Wiring Audit  ✅

## C3.1
Agent Business DB/API ✅

## C3.2
Skill & Tool Policy ✅

## C3.3
Capability Resolution + DB-Driven Routing ⏳

## C3.4
Workflow / Swarm Persistence ⏳

## C3.5
Customer Business Builder ⏳

## C3.6
Business E2E ⏳

ثم:

## C4
Developer Ecosystem

```text
C4.0 Developer Identity
C4.1 Developer Portal
C4.2 SDKs
C4.3 Handler Studio / Sandbox
C4.4 Connector SDK
C4.5 Agent Design Studio
C4.6 Certification
C4.7 Publishing / Versioning
C4.8 Developer Observability
```

ثم:

## C5
Marketplace Economy

```text
C5.0 Marketplace Core
C5.1 Package Registry
C5.2 Certification
C5.3 Licensing
C5.4 Metering
C5.5 Points / Revenue Share
C5.6 Installation
C5.7 Updates / Rollback
C5.8 Revocation
```

---

# 27. إعادة تعريف C3.3 المقترحة

لا ننصح أن تكون C3.3 مجرد:

```text
Read routing_rules from DB
```

بل:

```text
C3.3 Capability Resolution & Routing
```

وتتضمن:

1. Business Intent Resolution.
2. Capability Candidate Discovery.
3. Domain-aware Filtering.
4. Routing Rule Evaluation.
5. LLM Advisory Hint.
6. Deterministic Selection.
7. Trace of the Resolution Decision.
8. Versioned Rule Snapshot.

هذه أهم مرحلة تلي C3.2 لأنها هي التي توصل «WHAT» الذي يكتبه المستخدم إلى «WHAT capability should execute».

---

# 28. Business E2E المستهدف

```text
Business Admin
   ↓
Create Business Domain
   ↓
Define Terms / Policies / Processes
   ↓
Install Capability Pack
   ↓
Configure Business Rules
   ↓
Business User asks WHAT
   ↓
Capability Resolution
   ↓
Routing
   ↓
Agent Registry
   ↓
Deterministic Binding
   ↓
Live Security Revalidation
   ↓
Runtime Adapter
   ↓
Certified Handler / Connector
   ↓
Customer System
   ↓
Evidence / Trace
   ↓
Approval if required
   ↓
Business Result
```

---

# 29. Developer E2E المستهدف

```text
Developer Company
   ↓
Developer Portal
   ↓
Create Extension
   ↓
Design Capability
   ↓
Create Skill
   ↓
Define Tools
   ↓
Build Handler
   ↓
Sandbox
   ↓
Security Tests
   ↓
Certification
   ↓
Marketplace
   ↓
Customer Installation
   ↓
Customer-local Configuration
   ↓
Customer-local Credentials
   ↓
Production Execution
```

---

# 30. مثال AcmeERP الكامل

شركة AcmeERP لديها نظام مشتريات.

المطور يبني:

```text
AcmeERP Connector
Purchase Order Capability
Purchase Order Handler
Procurement Skill
Procurement Agent Template
Late Order Workflow
```

ويبيع:

```text
Acme Procurement Intelligence Pack v1.0
```

العميل يشتريه.

مدير المشتريات يحدد:

```text
Late Order = > 5 days
Approval Threshold = > $10,000
Repeat Delay = >= 3 occurrences
```

المستخدم يقول:

> «اعرض أوامر الشراء المتأخرة، حدد الموردين المتكررين، وجهز طلب موافقة للمدير المالي.»

ولا يختار:

```text
Agent
Tool
Handler
```

بل Zoon تفعل ذلك.

---

# 31. ما الذي يجب عدم فعله

## لا نجعل Customer Agent Builder منصة برمجة

Business Builder يجب أن يضبط:

```text
Domain
Capability
Policy
Process
Approval
Outcome
```

لا:

```text
Handler Code
Runtime
MTS
Core Router
```

## لا نعطي LLM السلطة النهائية

```text
LLM = Advisory
Registry + Policy + Binding = Authority
```

## لا نسمح للـMarketplace بتمرير Credentials

Marketplace = Artifacts only.

## لا نساوي Domain مع Agent

```text
HR
  ↳ multiple Agents
```

## لا نعتبر Certification نهاية الدورة

يجب أن يوجد Revocation وKill Switch.

---

# 32. Acceptance Gates على مستوى المنتج

## Gate B — Customer Business

ينجح عندما:

```text
Business Admin creates Domain
Business Admin configures policies
Business User completes task
No Agent knowledge required
```

## Gate D — Developer

ينجح عندما:

```text
Developer creates Extension
Builds Handler in Sandbox
Passes tests
Gets certified
Publishes
```

## Gate E — Privacy

ينجح عندما:

```text
Developer A ≠ Developer B
Customer A ≠ Customer B
Developer ≠ Customer Data
Sandbox ≠ Production
```

## Gate F — Economic

ينجح عندما:

```text
Usage Metering
Licensing
Points
Revenue Share
Rollback
Revocation
```

تعمل دون المساس ببيانات العميل.

---

# 33. الحالة الحالية مقارنة بالرؤية

```text
                         FINAL VISION
                              │
               ┌──────────────┼──────────────┐
               │              │              │
          PLATFORM        DEVELOPER       CUSTOMER
               │          ECOSYSTEM       BUSINESS
               │              │              │
               ▼              ▼              ▼
             CORE           C4             C3
               │
        C2.0 / C2.1 / C2.2
               │
        ✅ FOUNDATION
```

الوضع الحالي بحسب تقارير الفريق:

```text
CORE
C2.0 ✅
C2.1 ✅
C2.2 ✅

BUSINESS
C3.0 ✅
C3.1 ✅
C3.2 ✅
C3.3 ⏳
C3.4 ⏳
C3.5 ⏳
C3.6 ⏳

DEVELOPER
C4 ⏳

MARKETPLACE
C5 ⏳
```

أي أن المشروع **ليس في البداية**، لكنه أيضاً **لم يصبح بعد Platform Economy**.

---

# 34. ترتيب الأولويات الذي نوصي باعتماده

### الأولوية 1 — Capability Resolution + Routing

لأنها حلقة «WHAT → Capability».

### الأولوية 2 — Business Domain & Business Builder

حتى تظهر قيمة المنتج للمؤسسة.

### الأولوية 3 — Multi-Tenant / IAM / Secrets / Trace Privacy

قبل التوسع في Developer Ecosystem.

### الأولوية 4 — Developer Portal + SDK

### الأولوية 5 — Handler Sandbox + Production Isolation

### الأولوية 6 — Certification + Revocation

### الأولوية 7 — Marketplace + Metering + Revenue Share

---

# 35. الأسئلة التي يجب أن تحسمها الإدارة

1. هل Zoon رسمياً Platform أم يبقى Product مغلقاً؟
2. هل Developer Ecosystem جزء من استراتيجية الإيرادات؟
3. هل Handler Studio سيكون منتجاً داخلياً للمطورين أم جزءاً من Marketplace؟
4. هل نريد السماح لشركات البرمجيات ببناء Agents لأنظمتها؟ **التوصية: نعم.**
5. هل نريد Marketplace من البداية عالمياً أم بشكل curated؟ **التوصية: curated أولاً.**
6. هل توجد مستويات Isolation مدفوعة؟ **التوصية: نعم.**
7. هل Zoon تملك Certification Authority؟ **التوصية: نعم.**
8. هل يمكن للمطور رؤية Customer Trace؟ **التوصية: فقط Diagnostics مجمعة ومصرح بها، وليس Customer Data.**

---

# 36. الأسئلة التي يجب أن يحسمها الفريق الهندسي

1. كيف سيكون Capability Resolution Engine؟
2. ما SSOT النهائي لكل Entity؟
3. ما IAM hierarchy بين platform/developer/customer؟
4. ما Database isolation strategy؟
5. ما Production execution isolation technology؟
6. كيف تُدار Credentials؟
7. ما Artifact signing model؟
8. ما Revocation mechanism؟
9. ما Contract compatibility policy؟
10. كيف تُقاس الاستخدامات تجارياً؟
11. كيف يحافظ Trace على الخصوصية؟
12. كيف يُمنع أي extension من الالتفاف حول Gateway؟

---

# 37. خلاصة تنفيذية شديدة الوضوح

نحن **لا نبني الآن Agents فقط**.

نحن انتهينا من بناء الأساس الذي يجعل Agent Execution قابلاً للحكم.

الانتقال الحالي هو:

```text
FROM
Secure Agent Runtime

TO
Zoon Business Platform

THEN
TO
Zoon Developer Platform

THEN
TO
Zoon Marketplace Economy
```

وهذا يعني أن C2.0/C2.1/C2.2 لم تكن أعمالاً منفصلة عن المنتج؛ بل كانت **طبقة الأساس التي تجعل المنتج النهائي ممكناً**.

---

# 38. الخلاصة المعمارية النهائية

الصورة النهائية التي يجب أن يعتمدها المؤسسون:

```text
                         ZOON
                    PLATFORM OWNER
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   PLATFORM CORE     DEVELOPER ECO        MARKETPLACE
        │                  │                  │
        │             Sandbox / SDK          │
        │             Extensions             │
        │             Handlers               │
        │             Connectors             │
        │             Agent Templates        │
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
                           ▼
                  CUSTOMER ORGANIZATION
                           │
                   BUSINESS CONTROL PLANE
                           │
           ┌───────────────┼───────────────┐
           │               │               │
          HR             Finance          Sales
           │
     Terms / Policies / Processes
     Metrics / Exceptions / Approvals
                           │
                           ▼
                     BUSINESS USERS
                           │
             Chat / Reports / Processes
             Approvals / Evidence / Trace
```

والقاعدة النهائية:

```text
BUSINESS decides WHAT.
ZOON resolves HOW.
DEVELOPER provides HOW-implementation.
PLATFORM OWNER governs the boundaries.
CUSTOMER OWNS CUSTOMER DATA.
```

---

# Appendix A — خارطة المراحل النهائية

```text
A — CORE
    C2.0 ✅
    C2.1 ✅
    C2.2 ✅

B — BUSINESS CONTROL PLANE
    C3.0 ✅
    C3.1 ✅
    C3.2 ✅
    C3.3 ⏳ Capability Resolution + Routing
    C3.4 ⏳ Workflow / Swarm Persistence
    C3.5 ⏳ Business Builder
    C3.6 ⏳ Business E2E

C — DEVELOPER PLATFORM
    C4.0 ⏳ Identity / Organizations
    C4.1 ⏳ Developer Portal
    C4.2 ⏳ SDK
    C4.3 ⏳ Handler Studio / Sandbox
    C4.4 ⏳ Connector SDK
    C4.5 ⏳ Agent Design Studio
    C4.6 ⏳ Certification / Revocation
    C4.7 ⏳ Publishing / Versioning
    C4.8 ⏳ Observability

D — MARKETPLACE ECONOMY
    C5.0 ⏳ Marketplace Core
    C5.1 ⏳ Package Registry
    C5.2 ⏳ Certification
    C5.3 ⏳ Licensing
    C5.4 ⏳ Metering
    C5.5 ⏳ Points / Revenue Share
    C5.6 ⏳ Installation
    C5.7 ⏳ Update / Rollback
    C5.8 ⏳ Revocation
```

---
Appendix B — SSOT & Editability Matrix

Entity

SSOT

Customer Business UI

Developer UI

Platform Controlled

Business Domain

Customer DB

✅

❌

Boundary only

Agent Registration

Registry / DB

Limited

✅

✅

Capability Definition

Capability Registry

Limited

✅

✅

Skill SOP

DB

✅

✅ according to scope

Guarded

Tool Definition

DB

Limited

✅

Guarded

Tool Handler

Platform / Certified Artifact

❌

Certification path

✅

Workflow Definition

DB

✅

✅

Guarded

Routing Rule

DB

✅/Admin

✅ according to scope

Guarded

Credentials

Vault / Secret Store

❌

❌

✅

Binding

DB Snapshot

❌

❌

✅

Execution Evidence

Audit Store

Read-only

Limited

✅


# Appendix B — المصطلحات الدستورية المقترحة

| المصطلح | التعريف |
|---|---|
| Platform Core | الكور المحمي الذي تملكه Zoon |
| Business Control Plane | طبقة إعداد وتشغيل أعمال المؤسسة |
| Developer Ecosystem | طبقة إنشاء Extensions بواسطة شركات البرمجيات |
| Capability | عقد وظيفي لما يمكن للنظام فعله |
| Agent | كيان ذكي ينفذ مهاماً ضمن سياق محدد |
| Role | سياسة وصلاحيات الوكيل |
| Skill | معرفة وتعليمات إجرائية |
| Workflow | سير تنفيذ إجرائي حتمي |
| Tool | قدرة تنفيذية محددة |
| Handler | كود تنفيذ القدرة |
| Connector | طبقة ربط بالنظام الخارجي |
| Binding | قرار ربط حتمي يحكم التنفيذ |
| Sandbox | بيئة اختبار معزولة |
| Certification | إثبات أن Artifact مؤهل للنشر |
| Marketplace Artifact | Extension موزع عبر Marketplace |
| Customer Installation | نسخة/إعداد محلي للعميل |
| Customer Data Plane | البيانات التشغيلية الخاصة بالعميل |
| Control Plane | إدارة السياسات والتكوين والهوية والحالة |

Appendix C — Risk Register

Risk

Priority

Required Gate

Cross-tenant data leakage

P0

Multi-Tenant Constitution

Production Handler escape

P0

Production Isolation

Uncertified code execution

P0

Certification

LLM authority leak

P0

Capability Resolution

Credential exposure

P0

Secret Boundary

Trace data leakage

P0

Trace Privacy

Extension supply-chain vulnerability

P1

Artifact Security / Revocation

Contract breaking changes

P1

Contract Evolution

Metering tampering

P1

Trusted Metering

Business DSL becoming executable code

P1

Business Configuration Boundary

Hidden parallel routing paths

P1

C3.3 Routing Gate

Workflow/runtime state confusion

P1

C3.4 Workflow Gate

Appendix D — Management Decision Matrix

القرار

الموقف المقترح

Zoon Platform أم Agent Builder؟

Platform

Developer Ecosystem

جزء استراتيجي كامل

Business Builder

Business Configuration فقط

Business User

لا يحتاج معرفة Agents

Handler Studio

نعم، جزء من Developer Platform

Arbitrary Production Code

بعد Production Isolation + Certification

Marketplace

نعم كاقتصاد Extensions

Global Security Override من Developer

ممنوع

LLM as Authority

ممنوع

Multi-Tenant Constitution

بوابة إلزامية قبل التوسع الكبير

Capability Resolution

أولوية C3.3

Trusted Metering

Infrastructure readiness first; monetization later

Trace access for Developer

Diagnostics محدودة ومصرح بها

Revocation

جزء دائم من Artifact Lifecycle

Appendix E — Production Readiness Gates

Gate P0 — Security & Isolation

Tenant Isolation
DB RLS
Cache Isolation
Storage Isolation
Secrets Isolation
Trace Isolation
Execution Isolation
Cross-Tenant Tests

Gate P1 — Capability Resolution

WHAT → Capability
Deterministic Resolution
Versioned Routing
Explainable Decision
No Hidden LLM Authority

Gate P2 — Developer Runtime

Sandbox
Certification
Artifact Signing
Production Isolation
Credential Scoping
Revocation
Audit

Gate P3 — Marketplace

Package Registry
Certification
Installation
Versioning
Rollback
Revocation
Trusted Metering

Appendix F — External Engineering References & Further Reading

Supabase

Row Level Security

https://supabase.com/docs/guides/database/postgres/row-level-security

مرجع لتصميم RLS والسياسات والـgrants واختبارات allow/deny.

Securing your data

https://supabase.com/docs/guides/database/secure-data

مرجع لحدود Data API، RLS، المفاتيح السرية، والاتصال الآمن.

Securing your API

https://supabase.com/docs/guides/api/securing-your-api

مرجع إضافي لـgrants، RLS، dedicated schemas، وفحوصات الطلبات.

API Keys

https://supabase.com/docs/guides/getting-started/api-keys

مرجع للتمييز بين publishable keys وsecret keys وحدود استخدامها.

OWASP

Multi-Tenant Security Cheat Sheet

https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html

مرجع لعزل tenant context، DB، cache، storage، API، onboarding/offboarding، والمراقبة.

Authorization Regression Testing Cheat Sheet

https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Regression_Testing_Cheat_Sheet.html

مرجع لاختبارات authorization وCross-Tenant Boundary Tests.

Appendix G — Final Architectural Principles

1. Business Domain ≠ Agent
2. Business User ≠ Agent Builder
3. Capability ≠ Agent
4. Skill ≠ Tool
5. Tool ≠ Handler
6. Handler ≠ Credential
7. Workflow Definition ≠ Execution Instance
8. Marketplace Artifact ≠ Customer Data
9. Developer Ownership ≠ Customer Data Ownership
10. LLM Hint ≠ Authorization
11. Sandbox Certification ≠ Production Permission
12. Configuration ≠ Arbitrary Code
13. Binding ≠ Selection
14. Selection ≠ Execution
15. Snapshot ≠ Current Live Authorization
16. RLS ≠ Complete Security by itself
17. Certification ≠ Permanent Trust
18. Monetization ≠ Early Architectural Priority

Appendix H — Final Management Sign-Off

القرار المطلوب

تعتمد الإدارة هذه الوثيقة كـ:

Zoon Master Vision & Architecture Roadmap — Final Management Baseline

وتعتمد معها المبادئ التالية:

Strategic

Zoon = AI Operating Layer + Governance Platform + Developer Ecosystem

Product

Business User says WHAT.
Zoon resolves HOW.

Developer

Developer provides HOW-implementation
within Zoon-controlled boundaries.

Security

Platform Constitution is controlled.
Business Configuration is dynamic.

Data

Customer owns Customer Data.
Developer does not inherit Customer Data access.

Runtime

Selection ≠ Binding ≠ Execution

Ecosystem

Build
→ Sandbox
→ Certify
→ Publish
→ Install
→ Execute
→ Observe
→ Revoke when necessary

Immediate Engineering Direction

C3.3 = Capability Resolution + Routing
        ↓
C3.4 = Workflow / Swarm Persistence
        ↓
C3.5 = Customer Business Builder
        ↓
C3.6 = Full Business E2E
        ↓
C4   = Developer Ecosystem
        ↓
C5   = Marketplace Economy

FINAL EXECUTIVE STATEMENT

الرؤية النهائية لـZoon ليست:

"نظاماً يستطيع إنشاء Agents."

بل:

منصة AI Operating System تمكّن Zoon من إدارة Core محمي، وتمكّن شركات البرمجيات من بناء قدرات وExtensions فوق أنظمتها، وتمكّن المؤسسات من إدارة أعمالها بلغتها دون معرفة التعقيد الداخلي، وتمنح المستخدم النهائي نتائج قابلة للتفسير والتدقيق، بينما تحتفظ Zoon بالسيطرة على الدستور الأمني والتنفيذ والاعتماد والاقتصاد والعزل.

الانتقال الحالي هو:

FROM
Secure Agent Runtime

TO
Zoon Business Platform

THEN
Zoon Developer Platform

THEN
Zoon Marketplace Economy

والقرار التنفيذي الحالي:

إكمال C3.3 Capability Resolution + Routing قبل التوسع الكبير، مع تثبيت بوابات Privacy / IAM / Secrets / Production Execution Isolation / Trace Governance كمتطلبات إلزامية قبل فتح Developer Ecosystem Production على نطاق واسع.

END OF ZOON MASTER VISION & ARCHITECTURE ROADMAP v2.0
---

# Appendix E — مراجع وملاحظات هندسية

- المستند الأصلي المقدم للمراجعة هو المصدر الأساسي لصياغة الرؤية والطبقات والـroadmap. fileciteturn2file0L17-L27
- فصل Business Control Plane عن Developer Ecosystem وعن Platform Core مثبت في المستند الأصلي. fileciteturn2file0L271-L315
- نموذج Handler Sandbox ومسار Certification موجودان بالفعل في الرؤية الأصلية، وتم هنا رفعهما إلى متطلبات إنتاجية إضافية. fileciteturn2file0L1537-L1603
- AWS توصي في معماريات agentic متعددة المستأجرين بالفصل بين control plane وapplication/data concerns وبتمرير tenant context وسياسات العزل عبر الطبقات. citeturn759395search0turn759395search4
- معماريات حديثة أخرى تؤكد على فصل أدوات وcredentials عن مساحة الـagent وعلى تشغيل الكود ضمن بيئات معزولة. citeturn759395search6turn759395search8
