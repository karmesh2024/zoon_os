# 📘 المرجع الدستوري النهائي المعماري والتشغيلي لـ Zoon OS: مسارات العمل (Workflows) والأسراب الذكية (Swarms)

> **Architectural Standard Note**:  
> *Designed and verified against AWS Agentic AI Lens guidance: AGENTPERF05, AGENTSEC04, and AGENTSEC06.*

---

## 📋 جدول المحتويات
1. [الرؤية والمعمارية الكلية المنفذة](#1-الرؤية-والمعمارية-الكلية-المنفذة)
2. [التدرج الهيكلي العام: Workflow كـ Parent Orchestrator](#2-التدرج-الهيكلي-العام-workflow-كـ-parent-orchestrator)
3. [معيار التمييز التقني: أداة أم وكيل فرعي؟ (Tool vs Sub-Agent Classification)](#3-معيار-التمييز-التقني-أداة-أم-وكيل-فرعي-tool-vs-sub-agent-classification)
4. [تصنيف التضاريس والتعاون وآليات الانتقال (Topologies, Coordination & Transition)](#4-تصنيف-التضاريس-والتعاون-وآليات-الانتقال-topologies-coordination--transition)
5. [مصمم الأسراب التشغيلية الذكية (Swarm Designer Canvas)](#5-مصمم-الأسراب-التشغيلية-الذكية-swarm-designer-canvas)
6. [الحد الفاصل الدستوري ووساطة الاعتماد (Developer vs Customer & Credential Broker)](#6-الحد-الفاصل-الدستوري-ووساطة-الاعتماد-developer-vs-customer--credential-broker)
7. [نتيجة السرب (Swarm Proposed Result) وحاكمية السلطة (Authorization vs Result)](#7-نتيجة-السرب-swarm-proposed-result-وحاكمية-السلطة-authorization-vs-result)
8. [سلسلة الحوكمة وموقع Zoon Core Policy Central Gate](#8-سلسلة-الحوكمة-وموقع-zoon-core-policy-central-gate)
9. [محرك التحقق الحتمي ذو الضوابط الثمانية (The 8-Ceiling Validator)](#9-محرك-التحقق-الحتمي-ذو-الضوابط-الثمانية-the-8-ceiling-validator)
10. [دليل الاعتماد النهائي وخطة الاختبار والتأهيل للمنتج (Real Developer Pilot)](#10-دليل-الاعتماد-النهائي-وخطة-الاختبار-والتأهيل-للمنتج-real-developer-pilot)

---

## 1. الرؤية والمعمارية الكلية المنفذة

تم تصنيف وبناء معمارية **Zoon OS** استناداً إلى أحدث الإرشادات الهندسية العالمية في **AWS Agentic AI Lens**:
* `AGENTPERF05`: تحسين أداء وتنظيم مسارات العمل والتعاون بين الوكلاء بدون استنزاف للموارد (`Orchestration Overhead`).
* `AGENTSEC04`: حماية وتوجيه أهداف الوكلاء وحظر الانحراف النصي والسيطرة على المدخلات والمخرجات.
* `AGENTSEC06`: حوكمة التنسيق وتأمين اتصالات الوكلاء المتعددين وحدود الثقة المشفرة.

تضمن المنصة أن تكون جميع عمليات الاستكشاف والتفكير متوازنة وتخضع لرقابة حتمية مركزية عبر **Zoon Core Policy Engine**.

---

## 2. التدرج الهيكلي العام: Workflow كـ Parent Orchestrator

في Zoon OS، **مسار العمل (Workflow)** هو المنسق والأب الأعلى (`Parent Orchestrator`) للعملية المؤسسية. يمكن أن يحتوي الـ Workflow على عقد شرطية، موافقات بشرية، أدوات حتمية، أو **أسراب تشغيلية (Swarms)** كـ `Composite Nodes`:

```text
                        ZOON WORKFLOW (Parent Orchestrator)
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          │                           │                           │
  Deterministic Step              Condition                   SWARM NODE
     (خطوة حتمية)               (شرط منطقي)               (عقدة سرب مركبة)
                                                                  │
                                      ┌───────────────────────────┼───────────────────────────┐
                                      │                           │                           │
                                 Agent Slot A                Agent Slot B                Agent Slot C
                                (وكيل متخصص A)              (وكيل متخصص B)              (وكيل متخصص C)
                                      │                           │                           │
                                   Skills                      Skills                      Skills
                                      │                           │                           │
                                    Tools                       Tools                       Tools
                                      │                           │                           │
                                   Handler                     Handler                     Handler
                                      │                           │                           │
                                      └─────────────┬─────────────┘                           │
                                                    ▼                                         │
                                           ZOON CORE POLICY                                   │
                                                    │                                         │
                                     ┌──────────────┼──────────────┐                          │
                                     │              │              │                          │
                                 Identity   Data & Action Scope  Security                     │
                                     │              │              │                          │
                                     └──────────────┼──────────────┘                          │
                                                    ▼                                         │
                                               Connection                                     │
                                                    │                                         │
                                             Authorized Data ◄────────────────────────────────┘
```

### 🔁 تركيبة التدفق والـ Swarm كجزء من الـ Workflow:
السرب ليس بالضرورة نهاية المسار؛ بل هو مكون استكشافي وحسابي يمكن استدعاؤه وإكمال العمل بعده:

```text
PO Created ➡ Fetch Data ➡ Condition (Amount >= $100K)
                              │
                      ┌───────┴───────┐
                      ▼               ▼
                 [PASS Swarm]   [FAST PASS Tool]
                      │               │
                      └───────┬───────┘
                              ▼
                   Executive Proposed Result
                              ▼
                     Human Approval Gate
                              ▼
                 Execution / Alternate Action
```

---

## 3. معيار التمييز التقني: أداة أم وكيل فرعي؟ (Tool vs Sub-Agent Classification)

تفرض المنصة شجرة قرار حتمية لمنع تحويل كل وظيفة إلى وكيل (تجنباً لارتفاع التكلفة والإجهاد التشغيلي `Orchestration Overhead` وفقاً لـ **AWS AGENTPERF05-BP02**):

```mermaid
flowchart TD
    Start[هل العملية سريعة وحتمية وبلا ذاكرة؟ Deterministic & Stateless] -->|نعم YES| Tool[🔧 استخدم أداة Tool]
    Start -->|لا NO| Q2{هل تحتاج العملية إلى التفكير المستقل؟ Reasoning Loop}
    Q2 -->|لا NO| Tool
    Q2 -->|نعم YES| Q3{هل تتطلب سياقاً معزولاً وتعدد خطوات ومودجاً مختلفاً؟ Independent Context & Multi-step}
    Q3 -->|نعم YES| SubAgent[🤖 استخدم وكيلاً فرعياً Sub-Agent]
    Q3 -->|لا NO| Tool
```

---

## 4. تصنيف التضاريس والتعاون وآليات الانتقال (Topologies, Coordination & Transition)

تم ضبط وتحديث التصنيف المعماري ليفصل بوضوح بين النمط الهندسي للتفريغ، نموذج التعاون، وآلية الانتقال:

```text
1. TOPOLOGY (أنماط التوزيع والمسار الهندسي)
─────────────────────────────────────────────
• Sequential (متسلسل خطي متعاقب)
• Parallel (متوازي متزامن)
• Fan-Out / Fan-In (توزيع وتجميع مقيّد)
• Conditional (شرطي تفريعي)

2. COORDINATION MODEL (نماذج التعاون والعمل الجماعي)
─────────────────────────────────────────────────
• Supervisor (نمط المشرف والمنفذين)
• Peer-to-Peer (أقران مستقلون)
• Consensus (تصويت وقرار جماعي)
• Swarm (سرب تكتيكي شامل)

3. TRANSITION MECHANISM (آلية الانتقال وتداول البيانات)
────────────────────────────────────────────────────
• Handoff (تسليم واستلام السياق الموثق برمز Ed25519)

4. SPECIAL TOPOLOGY (الشبكات المخصصة)
─────────────────────────────────
• Mesh (شبكة محكومة بجدول الصلاحيات Explicitly Governed Communication Graph)
```

> ⚠️ **دستور النمط الشبكي (Mesh Policy)**:
> `Mesh Edge ➡ Allowed Edges Policy ➡ Trust Boundary ➡ Zoon Core Enforced`.

---

## 5. مصمم الأسراب التشغيلية الذكية (Swarm Designer Canvas)

تتكون الواجهة التفاعلية `WorkspaceSwarmStudio.tsx` من العقد التالية:

```text
                 ┌────────────────────────────────┐
                 │  🎯 Swarm Coordinator Lead     │ (المنسق الرئيسي)
                 └──────────────┬─────────────────┘
                                │
                        ⚡ Fan-Out Gate (بوابة التوزيع المتوازي - حد أقصى 8)
                                │
         ┌──────────────────────┼──────────────────────┐
         ▼                      ▼                      ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ 📊 Data Fetcher │    │ 🔍 Compliance   │    │ ⚖️ Risk Calc    │ (وكلاء تنفيذيون)
└────────┬────────┘    └────────┬────────┘    └────────┬────────┘
         │                      │                      │
         └──────────────────────┼──────────────────────┘
                                │
                        📊 Fan-In Aggregator (مجمع النتائج)
                                │
                 ┌──────────────▼─────────────────┐
                 │  📋 Executive Synthesizer      │ (صانع التقرير البنيوي)
                 └──────────────┬─────────────────┘
                                │
                 ┌──────────────▼─────────────────┐
                 │  🏁 Swarm Proposed Result      │ (النتيجة المقترحة البنيوية)
                 └────────────────────────────────┘
```

---

## 6. الحد الفاصل الدستوري ووساطة الاعتماد (Developer vs Customer & Credential Broker)

المطوّر (Developer) لا يقوم بنشر المنتج أو ربطه مسبقاً بمفاتيح وبيانات العميل، وتتم عملية الربط في بيئة العميل بواسطة وسيط المفاتيح المشفر (**Zoon Credential Broker**):

```text
DEVELOPER WORKFLOW:
DESIGN ➡ BUILD ➡ VALIDATE ➡ VERSION ➡ EXPORT ➡ CERTIFY ➡ PUBLISH TO STORE

CUSTOMER TENANT WORKFLOW:
CUSTOMER DISCOVERS & INSTALLS
            ↓
ZOON BUSINESS DOMAIN / CONNECTION EXPERIENCE
            ↓
ZOON CORE
            ↓
CREDENTIAL BROKER (وسيط المفاتيح المشفر)
            ↓
CUSTOMER SYSTEM CONNECTION
            ↓
AUTHORIZED RUNTIME
```

> 📌 **القواعد الدستورية الثابتة**:
> `Certification ≠ Authorization`  
> `Installation ≠ Authorization`  
> `Connection ≠ Authorization`

---

## 7. نتيجة السرب (Swarm Proposed Result) وحاكمية السلطة (Authorization vs Result)

مخرجات السرب لا تملك أي سلطة تنفيذية تجارية مباشرة (`Result ≠ Authority`):

```text
Swarm Execution
      ↓
Proposed Structured Result (نتيجة بنيوية مقترحة فقط)
      ↓
Evidence Logging (تسجيل الأدلة والبصمة الرقمية)
      ↓
Zoon Core Policy Evaluation (فحص المطابقة للسياسات)
      ↓
Human Approval / Execution Gate (بوابة الموافقة البشرية أو التنفيذ)
      ↓
Authorized Business Action (الإجراء المؤسسي المعتمد)
```

---

## 8. سلسلة الحوكمة وموقع Zoon Core Policy Central Gate

يقوم **Zoon Core Policy Central Gate** بتطبيق الحوكمة الشاملة المسماة **Data & Action Scope Enforcement**:

```text
Agent Slot ➡ Skill Ref ➡ Tool Ref
                              │
==============================================================
🛡️ ZOON CORE POLICY CENTRAL GATE (Data & Action Scope Enforcement)
   ├── Tenant Boundary & Isolation Check
   ├── Domain & System Authority Scope
   ├── Object, Record & Data Field Masking (التجميع والحجب)
   ├── Operation & Purpose Limitation
   └── Time-Window & Resource Budget Constraints
==============================================================
                              │
                   Sandboxed Handler Execution
                              │
                    Zoon Credential Broker
                              │
                  Customer Authorized Query
```

---

## 9. محرك التحقق الحتمي ذو الضوابط الثمانية (The 8-Ceiling Validator)

يفرض محرك الفحص `WorkflowGraphValidator` 8 سقوف أمان وحوكمة لا يمكن تجاوزها:

1. **Cycle Detection (DFS Traversal)**: كشف وحظر أي حلقات دائرية مغلقة.
2. **Max Fan-Out (<= 8)**: سقف تفرع الفروع المتوازية كحد أقصى.
3. **Max Delegations (<= 25)**: سقف إجمالي نشاط التفويض بين الوكلاء.
4. **Max Sub-Swarm Depth (<= 1)**: عمق الأسراب الفرعية كصناديق سوداء.
5. **Max Iterations (<= 10)**: ميزانية التكرار للسرب والـ Consensus والـ Supervisor.
6. **Max Token Budget (<= 100,000)**: سقف الوحدات الذكية المعالجة.
7. **Context Payload Limit (<= 32KB)**: حد حمولة البيانات بين الوكلاء المربوطة بتوقيع `Ed25519`.
8. **Timeout & Fallback Config**: وجود زمن أقصى واستراتيجية تعويض وتراجع لكل وكيل وفرع وسرب.

---

## 10. دليل الاعتماد النهائي وخطة الاختبار والتأهيل للمنتج (Real Developer Pilot)

بهذا المستند، تُعتبر المعمارية الهيكلية لـ **Workflows & Swarms** مغلقة ومستقرة دستورياً بالكامل في Zoon OS.

### 🚀 الانتقال من المعمارية إلى التأهيل والتنفيذ (Product Pipeline):

```text
BUILD ➡ TEST ➡ VALIDATE ➡ EVALUATE ➡ VERSION ➡ EXPORT ➡ CERTIFY ➡ PUBLISH ➡ REAL DEVELOPER PILOT
```

تتجه كافة الجهود البرمجية الآن لإثبات خط ومسار المنتج كاملاً من محرر المطوّر وحتى التثبيت والتشغيل الحي لدى العميل، مع مراقبة أداء التنفيذ المتوازي وزمن الاستجابة باستمرار.
