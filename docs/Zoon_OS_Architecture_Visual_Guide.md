# 🏛️ الدليل المعماري والتشغيلي الشامل — Zoon OS 3.0
## المهارات، الأدوات السيادية، الوكلاء، ومحرك الأسراب (Swarm Operational DAG)

---

> [!IMPORTANT]
> **المبدأ المعماري الموحد للنظام:**
> **"المهارات تُكسب المعرفة 🧠 — الأدوات تنفذ الفعل 🛠️ — الوكلاء يجمعون الهوية والتركيب 🤖 — الأسراب تنسق التنفيذ بالتوازي والتسلسل 🕸️ — والطبقة التشغيلية تضمن الحوكمة والمراقبة بدون ثغرات 🛡️"**

---

## 📐 1. المخطط البصري المعماري المحدث (Refactored System Architecture)

```mermaid
graph TD
    subgraph Layer1["1️⃣ طبقة المهارات والوعي (Skills Catalog - ai_skills)"]
        S1["🧠 m1: تحليل البيانات المالية (financial_analysis)"]
        S2["🧠 m2: إدارة حركة المخزون (inventory_context)"]
        S3["🧠 m3: صياغة التقارير الاستراتيجية (strategic_reporting)"]
    end

    subgraph Layer2["2️⃣ طبقة الأدوات السيادية (Executable Tools - ai_skill_functions)"]
        T1["🛠️ get_real_data [Permission: READ_FINANCIAL_DB]"]
        T2["🛠️ get_inventory [Permission: READ_INVENTORY_DB]"]
        T3["🛠️ pdf_generator [Permission: WRITE_STORAGE_PDF]"]
    end

    subgraph Layer3["3️⃣ طبقة الوكلاء والتركيب (Agents Catalog - agent_metadata_catalog)"]
        A1["🤖 وكيل المحاسبة (accounting)<br>📋 Model: gemini-2.5-pro"]
        A2["🤖 وكيل المخازن (inventory)<br>📋 Model: gemini-2.5-flash"]
        A3["🤖 وكيل التقارير (reports)<br>📋 Model: gemini-2.5-pro"]
    end

    %% العلاقات التركيبية (Composition & Permissions)
    A1 -.->|تركيب مهارة| S1
    A2 -.->|تركيب مهارة| S2
    A3 -.->|تركيب مهارة| S3

    A1 -.->|تصريح أداة| T1
    A2 -.->|تصريح أداة| T2
    A3 -.->|تصريح أداة| T3

    subgraph Layer4["4️⃣ طبقة التشغيل والتسلسل (Swarm Runtime Instance)"]
        START["🚀 مدخل الطلب (User Input / Session ID)"]
        
        subgraph ParallelExec["⚡ التوازي (Parallel Execution - Level 0)"]
            N1["📍 Node: accounting (Namespace: agentOutputs.accounting)"]
            N2["📍 Node: inventory (Namespace: agentOutputs.inventory)"]
        end

        GATE["🛡️ Approval Gate: موافقة المدير المالي (Human-in-the-Loop)"]
        
        subgraph SequentialExec["🔗 التسلسل (Sequential Execution - Level 1)"]
            N3["📍 Node: reports (Namespace: agentOutputs.reports)"]
        end

        AUDIT["💾 التوثيق الدائم والمراقبة (routing_decisions & metrics.ts)"]
        END["🏁 المخرج النهائي (ZoonState Response)"]
    end

    %% تدفق بيانات السرب (Data Flow)
    START --> ParallelExec
    ParallelExec -->|Shared ZoonState Context| GATE
    GATE -->|عند اعتماد الموافقة| SequentialExec
    SequentialExec --> AUDIT
    AUDIT --> END
```

---

## 🔄 2. آلية تمرير السياق والبيانات بين العُقد (Context & Data Flow)

يعتمد السرب في نسق التشغيل على كائن **سياق مشترك وحيد (`Shared ZoonState Context Object`)** يُمرر بين مراحل التنفيذ:

```typescript
export interface ZoonState {
  sessionId: string;
  userInput: string;
  iterationCount: number;
  maxIterations: number;
  
  // ★ فصل المخرجات بالـ Namespaces يمنع تعارض البيانات في التوازي ★
  agentOutputs: Record<string, {
    agentId: string;
    result: {
      status: 'success' | 'blocked' | 'error';
      text?: string;
      summary?: string;
      data?: any;
    };
    confidence: number;
    tokensUsed: number;
    duration: number;
    timestamp: string;
  }>;
  
  trace: Array<{
    timestamp: string;
    agent: string;
    action: string;
    output: any;
  }>;
}
```

### 💡 حل تعارض البيانات عند التنفيذ بالتوازي:
عند تشغيل عقدتين بالتوازي (مثل `accounting` و `inventory` في المستوى 0):
- **لا يكتب أي وكيل فوق بيانات الوكيل الآخر.**
- كل عقدة تكتب ناتجها في **نطاق خاص بها (`Namespace`)** داخل `state.agentOutputs[agentKey]`.
- عند تجميع النتائج في عقدة الاستنتاج (`reports` في المستوى 1)، يقرأ وكيل التقارير المدخلات من `state.agentOutputs.accounting` و `state.agentOutputs.inventory` معاً دون أي تعارض بياني.

---

## 🏛️ 3. التمييز الدقيق بين المكونات السبعة الأساسية

### 1) المهارات (Skills) والوراثية التركيبية (Skill Composition):
- **التعريف:** هي الدستور المعرفي (SOP Persona Guidelines) المنسقة في `ai_skills`.
- **التركيب:** العلاقة بين الوكيل والمهارات هي **Many-to-One أو Composition**؛ فالوكيل يمتلك مهارة أساسية (`parent_skill_id`) وتدعم بنية الكتالوج مصفوفة مهارات مساعدة (`composed_skills[]`) لمنح الوكيل مهارات فرعية متعددة (مثل تركيب مهارة "التحليل المالي" ومهارة "التواصل مع الموردين").

### 2) الأدوار المعمارية (Architectural Roles) vs أنواع العُقد (Node Types):
- **دور الوكيل المعماري (Architectural Role):** يُحدد سلوك الوكيل وقواعده الجبرية في الكتالوج (`data_fetcher`, `synthesizer`, `researcher`, `executor`, `guardian`).
- **نوع العقدة في السرب (Node Type):** يُحدد سلوك العقدة في رسم الـ DAG Canvas (`agent`, `approval`, `trigger`, `aggregator`, `skill`, `function`).

### 3) الأدوات السيادية (Sovereign Functions) والأدوات الداخلية:
- تُخزن جميع الأدوات في جدول `ai_skill_functions`.
- تنقسم إلى:
  - **أدوات داخلية (`is_internal: true`):** مثل `get_real_data` و `pdf_generator` برمجية بالخادم ولا يمكن تغيير كودها من الواجهة.
  - **أدوات ديناميكية (`is_internal: false`):** مثل Webhooks أو Python Scripts التي يُصممها المستخدم من بنك الوظائف.

### 4) تصاريح الأدوات (Permissions Model):
- تُعرّف التصاريح بأسماء نصية صريحة (مثل `READ_FINANCIAL_DB`, `WRITE_STORAGE_PDF`).
- تُفرض حصرياً على مستوى الخادم (Server-Side Enforcement) في `universal-agent.ts`.

### 5) التصميم (Swarm Templates) vs التشغيل والسجلات (Swarm Executions & Audit Trail):
- **`swarm_templates`**: القالب الهيكلي الثابت (Static DAG).
- **`routing_decisions`**: جدول سجلات التنفيذ والـ Audit Trail الشامل؛ يحفظ `session_id`, `primary_agent`, `decision_source`, `reasoning`, `was_successful`, `error_message` بالإضافة لـ **`execution_trace` (JSONB)** لتتبع كل خطوة داخل السرب.

### 6) بوابة الموافقة البشرية (Approval Gate):
- تُنفذ كـ **`ApprovalNode` رسمية** قابلة للسحب من شريط العُقد، وتعمل كـ **Human-in-the-Loop Gate** تعترض تسلسل السرب حتى صدور الاعتماد من المستخدم.

### 7) توجيه نماذج اللغة (LLM Routing per Agent):
- يُحدد النموذج المعتمد لكل وكيل في جدول `agent_metadata_catalog.default_model` من القائمة البيضاء:
  `['gemini-2.5-flash', 'gemini-2.5-pro', 'llama-3.3-70b', 'groq-llama']`.

---

## 🛠️ 4. الطبقة التشغيلية: معالجة الأخطاء والذاكرة والمراقبة

```mermaid
flowchart TD
    TRY["🚀 تشغيل العقدة في السرب"] --> CHECK{"هل حدث خطأ أو مهلة زمنية؟"}
    CHECK -- لا --> SUCCESS["✅ نجاح العقدة والحفظ بـ Namespace"]
    CHECK -- نعم --> RETRY{"هل عدد المحاولات < 3؟"}
    RETRY -- نعم --> BACKOFF["⏳ تأخير أسي (Exponential Backoff 1s, 2s, 4s)"] --> TRY
    RETRY -- لا --> FALLBACK{"هل يوجد Fallback Agent؟"}
    FALLBACK -- نعم --> ALT["🤖 التحويل لوكيل عادي أو استجابة طوارئ"]
    FALLBACK -- لا --> DENY["⛔ حظر وإدراج خطأ في routing_decisions DB"]
```

### 1) معالجة الأخطاء وإعادة المحاولة (Error Handling & Retries):
- **سياسة إعادة المحاولة (Retry Policy):** 3 محاولات تلقائية عند حدوث خطأ شبكي أو مهلة زمنية مع تأخير أسي (1s, 2s, 4s).
- **الوكيل الاحتياطي (Fallback Agent):** عند فشل الوكيل الرئيسي، يُحول الطلب لوكيل طوارئ أو استجابة نصية فلاحية آمنة لمنع انهيار السرب بالكامل (Graceful Degradation).

### 2) إدارة الذاكرة (Memory Management & Persistence):
- ينقسم النظام إلى:
  - **Stateless Swarm Execution:** تشغيل السرب نفسه مستقل لكل جلسة.
  - **Zoon Memory Store:** محرك ذاكرة دائم يضم `context-injector.ts` و `auto-save.ts` لحفظ تفضيلات المستخدم واستدعائها بين المحادثات.

### 3) المراقبة والتتبع (Internal Telemetry Module - `metrics.ts`):
- وحدة `src/core/monitoring/metrics.ts` هي **Internal Telemetry Module** داخل السيرفر:
  - ترصد أزمنة التنفيذ لكل عقدة وسرب (Latency ms).
  - تُسجل الإحصاءات والأداء في جدول `agent_test_runs`.
  - ترسل تنبيهاً حياً عبر Webhook إذا تجاوز وقت تنفيذ السرب **15 ثانية**.

---

## 🔄 5. مثال تنفيذي كامل من البداية للنهاية (End-to-End Execution Trace Walkthrough)

إليك تسلسل كامل لسيناريو حقيقي يوضح كيفية عمل كل مكون في النظام من لحظة إرسال المستخدم للطلب حتى توليد النتيجة:

```
[المستخدم] 💬 يرسل الطلب: "أريد تقريراً مفصلاً عن المخزون والمالية للتسوية الأخيرة"
     │
     ▼
[Orchestrator / Task Decomposer]
  ├── 1. ينشئ كائن السياق المشترك ZoonState (Session ID: sess_9872)
  ├── 2. يطابق الطلب بـ swarm_templates من DB → يختار "سرب التقرير المالي والمخزني الشامل"
  └── 3. يبدأ السرب بـ DAG (المستوى 0 بالتوازي)
     │
     ├─────────────────────────────────────────┐
     ▼                                         ▼
[Level 0 Node: accounting]               [Level 0 Node: inventory]
  ├── يقرأ assigned_tools                   ├── يقرأ assigned_tools
  ├── يفحص RLS & [READ_FINANCIAL_DB] ✅     ├── يفحص RLS & [READ_INVENTORY_DB] ✅
  ├── يستدعي get_real_data                   ├── يستدعي get_inventory
  └── يكتب الناتج في:                       └── يكتب الناتج في:
      agentOutputs.accounting                   agentOutputs.inventory
     │                                         │
     └────────────────────┬────────────────────┘
                          ▼
             [Human Gate: ApprovalNode]
               ├── يعترض التسلسل مؤقتاً
               └── ينتظر موافقة المدير المالي (تمت الموافقة ✅)
                          │
                          ▼
             [Level 1 Node: reports]
               ├── يستلم Shared ZoonState
               ├── يقرأ agentOutputs.accounting و agentOutputs.inventory
               ├── يطبق مهارة strategic_reporting
               ├── يستدعي أداة pdf_generator [Permission: WRITE_STORAGE_PDF]
               └── يكتب الناتج في: agentOutputs.reports
                          │
                          ▼
             [Audit Trail & Metrics Engine]
               ├── يدرج سطر كامل في routing_decisions DB (Execution Trace JSONB)
               ├── يسجل زمن Latency في metrics.ts (2.8 ثانية - ممتاز ✅)
               └── يرسل الاستجابة النهائية للمستخدم مع التقرير
```

---

## 🏁 الخلاصة والنتيجة
1. **المهارات** تُبنى من صفحة المهارات لضبط المعرفة والتفكير.
2. **الأدوات** تُبنى من بنك الوظائف (أو السيرفر) لضبط التنفيذ والخدمات الخارجية.
3. **الوكلاء** يجمعون المهارة والأدوات ورقم الموديل.
4. **السرب** يربط الوكلاء برسم مرئي يتولى التنفيذ بالتوازي والتسلسل بأمان مطلق (Zero Trust / Fail-Closed).
5. **الطبقة التشغيلية** ترصد الأداء، تعالج الأخطاء بالـ Retry، وتوثق كل خطوة في قاعدة البيانات دائمياً.
