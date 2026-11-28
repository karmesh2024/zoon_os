# 🧠 Zoon OS — التقرير الاستراتيجي النهائي
## الوضع الحالي · الفجوات · رؤية AI-Builds-AI · خارطة الطريق

> **إصدار التقرير:** v4.0 — نهائي موسّع  
> **تاريخ الإصدار:** 10 أغسطس 2026  
> **المرجع الأساسي:** الكود الفعلي في `src/core/swarm/` + تقارير المقارنة مع Swift Agent Studio  
> **الهدف:** وضع المنصة على الخريطة بدقة + الإجابة على السؤال الجوهري: هل يمكن الجمع بين التصميم اليدوي و "AI يبني AI"؟

---

## 📋 فهرس المحتويات

1. [الوضع الحالي — تشريح حقيقي](#1-الوضع-الحالي--تشريح-حقيقي)
2. [ما يعمل بامتياز ✅ وما لا يعمل ❌](#2-ما-يعمل-وما-لا-يعمل)
3. [تحليل الفجوات مع Swift](#3-تحليل-الفجوات-مع-swift)
4. [السؤال الجوهري: هل يمكن الجمع؟](#4-السؤال-الجوهري-هل-يمكن-الجمع)
5. [الرؤية الهندسية: المنصة الهجينة](#5-الرؤية-الهندسية-المنصة-الهجينة)
6. [خارطة الطريق التفصيلية](#6-خارطة-الطريق-التفصيلية)
7. [الخلاصة الاستراتيجية](#7-الخلاصة-الاستراتيجية)

---

## 1. الوضع الحالي — تشريح حقيقي

### 1.1 ما أنجزته Zoon OS فعلاً (الأرقام تتكلم)

بناءً على الكود الفعلي في المشروع وليس الادعاءات:

```
📁 src/core/swarm/
  ├── graph.ts              ← 9 عقد LangGraph StateGraph (يعمل ✅)
  ├── universal-agent.ts    ← المحرك العالمي، 780+ سطر (يعمل ✅)
  ├── smith-router.ts       ← توجيه SMITH (يعمل ✅)
  ├── nodes/
  │   ├── orchestrator.ts   ← يقرأ Pipeline من DB (يعمل ✅ بعد إصلاح v3)
  │   ├── unified-planner.ts← Fast Path + LLM routing (يعمل ✅)
  │   ├── task-decomposer.ts← DAG تفكيك + 3-Level (يعمل ✅)
  │   ├── reflection-gate.ts← كشف تعارضات مالية (يعمل ✅)
  │   ├── conflict-resolver.ts← مطابقة حتمية (يعمل ✅)
  │   ├── direct-calculator.ts← مسار سريع (يعمل ✅)
  │   ├── dynamic_node.ts   ← Proxy للـ universalAgent (يعمل ✅)
  │   └── notifications-agent.ts← تنبيهات ذكية (يعمل ✅)
  ├── execution/
  │   ├── adaptive-executor.ts← DAG + AbortSignal (يعمل ✅)
  │   ├── dag-analyzer.ts   ← Kahn's Topological Sort (يعمل ✅)
  │   └── lru-cache.ts      ← LRU + TTL (يعمل ✅)
  └── pipeline/
      ├── pipeline-loader.ts← يقرأ function_pipelines من DB (يعمل ✅ بعد v2)
      └── pipeline-matcher.ts← دعم عربي + أسباب متنوعة (يعمل ✅)
```

### 1.2 ملف المعمارية الحقيقي (7 طبقات)

```mermaid
graph TB
    subgraph L7["💾 L7: External Services"]
        G["Gemini Flash"] 
        GR["Groq Llama"]
        T["Tavily Search"]
        S["Supabase DB + Storage"]
    end

    subgraph L6["🔧 L6: Function Handlers"]
        LIB["SOVEREIGN_HANDLER_LIBRARY\n(library.ts)\n+ Pipeline Engine"]
    end

    subgraph L5["🗄️ L5: Data Sources (DB-Driven)"]
        ZA["zoon_agents\nتعريف الوكلاء"]
        SK["ai_skills + ai_skill_functions\nالمهارات + الأدوات"]
        NT["native_tools\nأدوات داخلية"]
        ZP["zoon_plugins\nإضافات"]
        FP["function_pipelines\nمسارات قابلة للتكوين"]
    end

    subgraph L4["⚙️ L4: Universal Agent Engine"]
        UA["universal-agent.ts\nيبني أي وكيل من DB\nDB → Tools → Memory → LLM → Execute"]
    end

    subgraph L3["🧠 L3: LangGraph State Machine"]
        ORC["Orchestrator\n(Pipeline Matcher v2)"]
        UP["Unified Planner\n(Fast Path + LLM)"]
        TD["Task Decomposer\n(DAG + Adaptive Executor)"]
        DC["Direct Calculator"]
        DA["Dynamic Agent"]
        RG["Reflection Gate\n(Conflict Detection)"]
        CR["Conflict Resolver"]
        NO["Notifications Agent"]
    end

    subgraph L2["🌐 L2: API Gateway"]
        API["POST /api/zoon\n(نقطة الدخول الوحيدة)"]
    end

    subgraph L1["🖥️ L1: UI Layer"]
        STUDIO["ZoonArtifactStudio.tsx\n(الواجهة الرئيسية)"]
        WB["WorkflowBuilder.tsx\n(المصمم البصري)"]
        ADMIN["لوحة الإدارة\n(Agent/Skill/Plugin Manager)"]
    end

    L1 --> L2 --> L3 --> L4 --> L5
    L4 --> L6 --> L7
    L3 --> L7

    style L1 fill:#2d3748,color:#fff
    style L2 fill:#1a365d,color:#fff
    style L3 fill:#1c4532,color:#fff
    style L4 fill:#553c9a,color:#fff
    style L5 fill:#744210,color:#fff
    style L6 fill:#63171b,color:#fff
    style L7 fill:#1a202c,color:#fff
```

---

## 2. ما يعمل وما لا يعمل

### ✅ ما يعمل بامتياز (نقاط القوة الحقيقية)

| الميزة | الملف المسؤول | مستوى النضج | الملاحظة |
| :--- | :--- | :--- | :--- |
| **DB-Driven Agent Boot** | `universal-agent.ts` | 🟢 ممتاز | كل وكيل يُبنى ديناميكياً من Supabase عند التشغيل |
| **Multi-Level DAG Execution** | `adaptive-executor.ts` | 🟢 ممتاز | Level 0 متوازٍ + Level 1+ تسلسلي |
| **Hybrid Routing** | `unified-planner.ts` | 🟢 ممتاز | Regex Fast Path → LLM → Swarm |
| **Pipeline Engine من DB** | `pipeline-loader.ts` v2 | 🟢 يعمل | يقرأ `function_pipelines` ديناميكياً |
| **Pipeline Matcher** | `pipeline-matcher.ts` v2 | 🟢 يعمل | يدعم العربية + أسباب مطابقة متنوعة |
| **Anti-Hallucination Guards** | `universal-agent-roles.ts` | 🟢 متقدم | 5 قواعد صارمة لكل دور |
| **Reflection Gate** | `reflection-gate.ts` | 🟢 متقدم | كشف تعارضات مالية + HITL قرار مستقل |
| **Multi-LLM Fallback** | `model-provider.ts` | 🟢 ممتاز | Gemini Flash ↔ Groq Circuit Breaker |
| **3-Level Memory** | `context-injector.ts` | 🟢 ممتاز | Episodic + Semantic + Knowledge Graph |
| **SOP من DB** | `universal-agent.ts` | 🟢 يعمل | SOP الوكيل يُجلب من `zoon_agents.sop` |
| **Dynamic Tool Creation** | `tool-registry.ts` | 🟢 يعمل | `createDynamicTool()` من JSON Schema في DB |
| **PDF Generation** | `library.ts` + Puppeteer | 🟢 يعمل | تقارير PDF عربية احترافية |
| **LangGraph State Machine** | `graph.ts` | 🟢 متقدم | 9 عقد + مسارات شرطية معقدة |
| **SMITH Capability Gate** | `smith-router.ts` | 🟢 يعمل | تفعيل/تعطيل من DB |

---

### ❌ ما لا يعمل أو يعمل بشكل جزئي (الفجوات الداخلية)

| المشكلة | الملف | السبب الجذري | الأثر |
| :--- | :--- | :--- | :--- |
| **التوجيه مُشفَّر في الكود** | `routing-config.ts` + `routing-patterns.ts` | `ROUTING_KEYWORDS`, `SWARM_LIMITS`, `COMPOUND_TASK_PATTERNS` كلها ثوابت TypeScript | أي وكيل جديد يحتاج تعديل كود + إعادة نشر |
| **WorkflowBuilder لا يتحكم في graph.ts** | `WorkflowBuilder.tsx` | الـ Canvas يحفظ JSON في `pipelines` لكن `graph.ts` ثابت (Hardcoded) | المصمم البصري لا يبني السرب الفعلي |
| **tool_routing_rules لا تُحقن** | `universal-agent.ts` | الحقل محفوظ في DB لكن `buildSOP()` لا يقرأه | قواعد اختيار الأدوات من الواجهة غير مُطبَّقة |
| **غياب Metadata Catalog مركزي** | غير موجود | المعرفة موزعة في كود + جداول منفصلة | لا يوجد مصدر واحد لقدرات الوكيل |
| **غياب Conversational Builder** | غير موجود | لا توجد واجهة "محادثة طبيعية" لبناء الوكيل | بناء وكيل جديد = أيام عمل هندسي |
| **غياب Maturity Model** | غير موجود | لا تصنيف رسمي لمستوى الوكيل | المستخدم لا يعرف ما يتوقعه من الوكيل |
| **غياب Agent Store** | غير موجود | الوكلاء في DB بلا واجهة عرض | كل مستخدم يبدأ من الصفر |
| **HITL غير مرئي في Builder** | `reflection-gate.ts` | `stop_for_approval` داخلي فقط | لا توجد عقدة Approval في WorkflowBuilder |
| **Fast Path Rules ثابتة** | `unified-planner.ts` | `FAST_PATH_RULES` array مُشفَّرة | لا يمكن إضافة مسار سريع جديد من الواجهة |
| **LLM Prompt لتحليل المهمة ثابت** | `task-decomposer.ts` | Prompt مُشفَّر في الكود | لا يمكن تخصيص كيفية تفكيك المهام |

---

## 3. تحليل الفجوات مع Swift

### 3.1 جدول المقارنة الشاملة النهائي

```mermaid
quadrantChart
    title موقع كل منصة على محوري القوة
    x-axis "سهولة الاستخدام منخفضة" --> "سهولة الاستخدام عالية"
    y-axis "عمق الاستقلالية منخفض" --> "عمق الاستقلالية عالٍ"
    quadrant-1 "الهدف: Zoon OS 3.0"
    quadrant-2 "حالة Swift الحالية"
    quadrant-3 "أدوات بسيطة"
    quadrant-4 "Zoon OS الحالية"
    Swift Agent Studio: [0.80, 0.40]
    Zoon OS الحالية: [0.25, 0.88]
    Zoon OS 3.0 المستهدف: [0.82, 0.92]
```

### 3.2 مقارنة تفصيلية بعد التحليل الكامل

| المعيار | Zoon OS الحالية | Swift Agent Studio | الفائز | ملاحظة |
| :--- | :---: | :---: | :---: | :--- |
| **DB-Driven Agents** | ✅ كامل | ⚠️ Metadata-Driven | Zoon | الوكلاء تُبنى كاملاً من DB |
| **Dynamic Tool Creation** | ✅ JSON Schema → Tool | ⚠️ ERP Connectors جاهزة | Zoon | أمرونة أعلى في Zoon |
| **Multi-Level DAG** | ✅ LangGraph متقدم | ⚠️ Choreography بسيط | Zoon | LangGraph أقوى |
| **Anti-Hallucination** | ✅ 5 قواعد صارمة | ❌ لا يوجد | Zoon | ميزة فريدة عالمياً |
| **Reflection + Conflict** | ✅ متقدم | ❌ لا يوجد | Zoon | |
| **Multi-LLM Fallback** | ✅ Gemini ↔ Groq | ❌ مزود واحد | Zoon | |
| **Pipeline من DB** | ✅ `function_pipelines` | ⚠️ Metadata-Driven | Zoon | |
| **سرعة بناء وكيل** | ❌ أيام | ✅ ساعات | Swift | **الفجوة الأهم** |
| **Metadata Catalog مركزي** | ❌ موزع في كود | ✅ Asset Catalog | Swift | |
| **Conversational Builder** | ❌ لا يوجد | ✅ طبيعي + ذكي | Swift | |
| **Agent Store** | ❌ لا يوجد | ✅ Pre-built Agents | Swift | |
| **Maturity Model** | ❌ لا يوجد | ✅ 5 مستويات | Swift | |
| **HITL مرئي في Builder** | ❌ داخلي فقط | ✅ Approval Node | Swift | |
| **ERP Native Connectors** | ❌ Supabase فقط | ✅ JDE/SAP/Oracle | Swift | |
| **SOC 2 Type 2** | ❌ غير مُعلن | ✅ موجود | Swift | |
| **WorkflowBuilder → Graph** | ❌ منفصلان | ⚠️ Choreography | — | كلاهما له فجوة |
| **التوجيه ديناميكي من UI** | ❌ مُشفَّر في كود | ✅ Metadata | Swift | |

---

## 4. السؤال الجوهري: هل يمكن الجمع؟

> **السؤال:** هل يمكن الجمع بين التصميم اليدوي (`WorkflowBuilder`) وبين "AI يبني AI" (Conversational Builder)؟

### الجواب القصير: **نعم — وهذا بالضبط ما يجب أن تكون عليه Zoon OS 3.0**

### 4.1 لماذا الجمع ضروري؟

```mermaid
graph LR
    subgraph USER_TYPES["أنواع المستخدمين"]
        BA["🧑‍💼 محلل الأعمال\n(Business Analyst)\nلا يعرف الكود\nيريد نتائج سريعة"]
        ENG["👨‍💻 المهندس\n(Engineer)\nيريد تحكماً كاملاً\nيبني حالات معقدة"]
        HYB["🧑‍🔬 المستخدم الهجين\n(Power User)\nيبدأ بالمحادثة\nيُدقق يدوياً"]
    end

    subgraph MODES["وضعا البناء"]
        CB["🤖 AI Builder\n(Conversational)\nسريع — ساعات\nللحالات القياسية"]
        MB["🎨 Manual Builder\n(WorkflowBuilder)\nدقيق — أيام\nللحالات المعقدة"]
        MIX["🔀 Hybrid Mode\nAI يولد → المهندس يُدقق\nالأفضل للمؤسسات"]
    end

    BA --> CB
    ENG --> MB
    HYB --> MIX

    CB --> MIX
    MIX --> MB
```

### 4.2 كيف يعمل الجمع تقنياً؟

```mermaid
flowchart TD
    START([المستخدم يريد وكيلاً جديداً]) --> CHOICE{يختار وضع البناء}
    
    CHOICE -->|AI Builder| CB_FLOW
    CHOICE -->|Manual Builder| MB_FLOW
    
    subgraph CB_FLOW["🤖 AI Builder (الوضع الجديد)"]
        CB1["المستخدم: 'أريد وكيلاً يحلل مخزون الخردة'"]
        CB2["AI يسأل 3 أسئلة توضيحية"]
        CB3["AI يُولد مسودة:\n• agent_key: 'scrap_analyst'\n• SOP (نص كامل)\n• skills: ['research', 'inventory']\n• keywords: ['خردة', 'مخزون']\n• maturity_level: 2"]
        CB4["معاينة في WorkflowBuilder\n(قابل للتعديل اليدوي)"]
        CB5["حفظ في DB مباشرة"]
        CB1 --> CB2 --> CB3 --> CB4 --> CB5
    end

    subgraph MB_FLOW["🎨 Manual Builder (الوضع الحالي + تحسينات)"]
        MB1["فتح WorkflowBuilder"]
        MB2["سحب وإفلات العقد:\nAgent + Skill + Tool + Approval"]
        MB3["ضبط الإعدادات يدوياً:\nSOP + Keywords + Thresholds"]
        MB4["اختبار فوري من الـ Canvas"]
        MB5["حفظ كـ Pipeline في DB"]
        MB1 --> MB2 --> MB3 --> MB4 --> MB5
    end

    subgraph SHARED_OUTPUT["🗄️ مخرج موحد في Supabase"]
        DB1["zoon_agents"]
        DB2["swarm_templates"]
        DB3["routing_rules"]
        DB4["agent_metadata_catalog"]
    end

    CB5 --> SHARED_OUTPUT
    MB5 --> SHARED_OUTPUT

    SHARED_OUTPUT --> ENGINE["🧠 Swarm Engine\n(graph.ts + universal-agent.ts)\nيقرأ من DB ويُنفذ"]
```

> [!IMPORTANT]
> **الفكرة المحورية:** كلا الوضعين (AI Builder والـ Manual Builder) يكتبان في **نفس الجداول** في Supabase. النتيجة النهائية مخزنة بنفس البنية، ولا فرق في التنفيذ بين وكيل بناه AI ووكيل بناه مهندس يدوياً.

---

## 5. الرؤية الهندسية: المنصة الهجينة

### 5.1 معمارية Zoon OS 3.0 الكاملة

```mermaid
graph TB
    subgraph UI["🖥️ Layer 1: Dual-Mode UI"]
        CB["🤖 AI Agent Builder\n(Conversational)\nجديد"]
        WB["🎨 WorkflowBuilder\n(Manual Canvas)\nمُحسَّن"]
        AS["🏪 Agent Store\n(Pre-built Agents)\nجديد"]
        RP["🎮 Routing Playground\n(Test & Debug)\nجديد"]
        style CB fill:#2d6a4f,color:#fff
        style AS fill:#2d6a4f,color:#fff
        style RP fill:#2d6a4f,color:#fff
    end

    subgraph META["📚 Layer 2: Metadata Engine (جديد)"]
        MC["agent_metadata_catalog\nكتالوج موحد لقدرات الوكلاء"]
        RR["routing_rules\nقواعد التوجيه الديناميكية"]
        ST["swarm_templates\nقوالب السرب"]
        MAT["maturity_levels\n5 مستويات نضج"]
        style MC fill:#1a365d,color:#fff
        style RR fill:#1a365d,color:#fff
        style ST fill:#1a365d,color:#fff
        style MAT fill:#1a365d,color:#fff
    end

    subgraph ENGINE["🧠 Layer 3: Dynamic Swarm Engine (مُحسَّن)"]
        ORC["Orchestrator\n← يقرأ routing_rules من DB"]
        UP["Unified Planner\n← يقرأ fast_path من DB"]
        TD["Task Decomposer\n← يقرأ swarm_templates من DB"]
        UA["Universal Agent\n← يقرأ agent_metadata_catalog"]
        RG["Reflection Gate + HITL\n← Approval Nodes مرئية"]
    end

    subgraph GUARDRAILS["🛡️ Layer 4: Sovereign Guardrails (مُحافظ عليه)"]
        RBG["Role-Based Guards\n5 قواعد صارمة"]
        AH["Anti-Hallucination\nمنع أرقام وهمية"]
        CB2["Circuit Breaker\nGemini ↔ Groq"]
        MEM["3-Level Memory\nEpisodic+Semantic+KG"]
    end

    subgraph DB["🗄️ Layer 5: Unified Data Layer"]
        ZA["zoon_agents"]
        SK["ai_skills + functions"]
        FP["function_pipelines"]
        NEW["routing_rules\nswarm_templates\nagent_metadata_catalog ← جديد"]
    end

    UI --> META
    META --> ENGINE
    ENGINE --> GUARDRAILS
    ENGINE --> DB
    META --> DB

    style UI fill:#1c1c2e,color:#fff
    style META fill:#16213e,color:#fff
    style ENGINE fill:#0f3460,color:#fff
    style GUARDRAILS fill:#533483,color:#fff
    style DB fill:#2d3561,color:#fff
```

### 5.2 الـ Metadata Catalog — قلب البنية الجديدة

هذا هو المكوّن المفقود الأكثر أهمية. يجمع كل ما هو موزع حالياً في مكان واحد:

```sql
-- ═══════════════════════════════════════════════════════
-- Zoon OS 3.0 — agent_metadata_catalog
-- يستبدل: routing-config.ts + universal-agent-roles.ts (جزئياً)
-- ═══════════════════════════════════════════════════════

CREATE TABLE agent_metadata_catalog (
    -- التعريف الأساسي
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_key           TEXT NOT NULL UNIQUE,        -- 'purchasing', 'reports'
    display_name        TEXT NOT NULL,               -- 'وكيل المشتريات'
    description         TEXT,                        -- وصف مفصل

    -- الدور والنضج
    role                TEXT NOT NULL CHECK (role IN (
        'data_fetcher',     -- يجلب بيانات فقط
        'synthesizer',      -- يحلل ويكتب
        'researcher',       -- بحث خارجي
        'executor',         -- ينفذ أفعالاً
        'orchestrator',     -- يُنسق وكلاء
        'guardian'          -- يراقب ويُقيّم
    )),
    maturity_level      INTEGER DEFAULT 1 CHECK (maturity_level BETWEEN 1 AND 5),

    -- قدرات التوجيه (تستبدل routing-config.ts)
    routing_keywords    TEXT[] DEFAULT '{}',         -- ['مشتريات', 'موردون']
    routing_threshold   FLOAT DEFAULT 0.70,
    embedding_vector    VECTOR(1536),                -- للبحث الدلالي

    -- قدرات الوكيل (تستبدل universal-agent-roles.ts جزئياً)
    data_sources        TEXT[] DEFAULT '{}',         -- ['financial-fetcher', 'inventory-fetcher']
    allowed_tools       TEXT[] DEFAULT '{}',         -- ['get_real_data', 'query_builder']
    forbidden_tools     TEXT[] DEFAULT '{}',         -- ['pdf_generator', 'web_search']
    
    -- قواعد الحوكمة (Guardrail Rules)
    guardrail_rules     JSONB DEFAULT '{}',          -- قواعد مخصصة لهذا الوكيل
    
    -- إعدادات متقدمة
    default_model       TEXT DEFAULT 'gemini-flash',
    max_steps           INTEGER DEFAULT 5,
    is_active           BOOLEAN DEFAULT TRUE,
    
    -- metadata
    created_by          TEXT DEFAULT 'manual',        -- 'manual' | 'ai_builder' | 'template'
    template_id         UUID,                         -- من أي Template؟
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- Index للبحث السريع
CREATE INDEX idx_catalog_keywords ON agent_metadata_catalog USING GIN(routing_keywords);
CREATE INDEX idx_catalog_active ON agent_metadata_catalog(is_active, maturity_level);
```

### 5.3 الـ Maturity Model — التصنيف الرسمي

```mermaid
graph LR
    subgraph LEVELS["نموذج النضج الخماسي لـ Zoon OS"]
        L1["Level 1\n📖 Static Q&A\nيُجيب من الذاكرة\nلا DB لا APIs\n• وقت البناء: ساعة\n• مثال: FAQ Bot"]
        L2["Level 2\n📊 Data Reader\nيقرأ من DB فقط\nلا كتابة\n• وقت البناء: يوم\n• مثال: Inventory Viewer"]
        L3["Level 3\n✍️ Action Executor\nيكتب في DB\nبعد فحص صلاحيات\n• وقت البناء: 3 أيام\n• مثال: Order Creator"]
        L4["Level 4\n🐝 Swarm Orchestrator\nيُنسق عدة وكلاء\nعبر Pipeline معقد\n• وقت البناء: أسبوع\n• مثال: Report Builder"]
        L5["Level 5\n🧠 Sovereign Autonomous\nيُفكر+يُقيّم+HITL\nLangGraph كامل\n• وقت البناء: مستمر\n• مثال: Financial Analyst"]

        L1 --> L2 --> L3 --> L4 --> L5
    end
```

**آلية الارتقاء:**
- **من Level 1 → 2:** ربط `data_source` واحد + اختبار 10 استعلامات ناجحة
- **من Level 2 → 3:** تفعيل Write Guard + موافقة مشرف + 50 عملية قراءة ناجحة
- **من Level 3 → 4:** بناء Pipeline متعدد الوكلاء + Reflection Gate نشط
- **من Level 4 → 5:** 1000+ طلب ناجح + HITL في مواقف حرجة + تحسن ذاتي موثق

---

## 6. خارطة الطريق التفصيلية

### 6.1 المراحل الثلاث

```mermaid
gantt
    title Zoon OS 3.0 — خارطة الطريق التنفيذية
    dateFormat YYYY-MM-DD
    section 🔴 المرحلة 1: الأساس (2-3 أسابيع)
    إنشاء agent_metadata_catalog          :a1, 2026-08-11, 2d
    seed البيانات من الوكلاء الحاليين      :a2, after a1, 1d
    تحديث Orchestrator لقراءة DB          :a3, after a2, 3d
    تحديث UnifiedPlanner لقراءة fast_path :a4, after a3, 3d
    إنشاء routing_rules + swarm_templates  :a5, 2026-08-14, 2d
    تحديث TaskDecomposer لقراءة Templates :a6, after a5, 4d
    Routing Playground (Test UI)          :a7, after a6, 3d

    section 🟡 المرحلة 2: البناء (3-4 أسابيع)
    إضافة maturity_level + عرضه في UI    :b1, 2026-09-01, 2d
    HITL Approval Node في WorkflowBuilder :b2, after b1, 3d
    ربط tool_routing_rules بـ buildSOP()  :b3, after b2, 3d
    ربط WorkflowBuilder بـ Swarm Engine   :b4, after b3, 5d
    بناء Agent Store (واجهة + API)        :b5, after b4, 4d

    section 🟢 المرحلة 3: التميز (4-5 أسابيع)
    AI Agent Builder (Conversational)     :c1, 2026-10-01, 7d
    Dynamic Skill Generator               :c2, after c1, 5d
    Template Export/Import                :c3, after c2, 4d
    Audit Trail + Security Headers        :c4, after c3, 4d
    Performance Optimization (< 15s)      :c5, after c4, 5d
```

---

### 6.2 المرحلة 1 — الأساس: "فك التوجيه من الكود" (2-3 أسابيع)

#### ما يجب تنفيذه:

**الخطوة 1: إنشاء `agent_metadata_catalog` في Supabase**
```sql
-- (الجدول كامل في القسم 5.2 أعلاه)
-- Seed البيانات من الوكلاء الحاليين:
INSERT INTO agent_metadata_catalog (agent_key, display_name, role, maturity_level, routing_keywords, allowed_tools, forbidden_tools) VALUES
('purchasing',  'وكيل المشتريات', 'data_fetcher',  2, ARRAY['مشتريات', 'موردون', 'شراء'],     ARRAY['get_real_data'],           ARRAY['pdf_generator', 'web_search']),
('accounting',  'وكيل المحاسبة',  'data_fetcher',  2, ARRAY['مالي', 'مبيعات', 'حسابات'],      ARRAY['get_real_data'],           ARRAY['pdf_generator']),
('researcher',  'وكيل البحث',     'researcher',    2, ARRAY['بحث', 'انترنت', 'سوق'],           ARRAY['web_search', 'deep_research'], ARRAY['get_real_data']),
('reports',     'وكيل التقارير',  'synthesizer',   3, ARRAY['تقرير', 'تحليل', 'ملخص'],        ARRAY['text_report', 'pdf_generator'], ARRAY['get_real_data']),
('inventory',   'وكيل المخزون',   'data_fetcher',  2, ARRAY['مخزون', 'مستودع', 'بضاعة'],      ARRAY['get_real_data'],           ARRAY['pdf_generator']);
```

**الخطوة 2: تحديث `orchestrator.ts` ليقرأ من Catalog**
```typescript
// بدلاً من:
import { ROUTING_KEYWORDS } from '../../config/routing-config';  // ❌

// الجديد:
const { data: catalog } = await supabase
  .from('agent_metadata_catalog')
  .select('agent_key, routing_keywords, routing_threshold')
  .eq('is_active', true);

// بناء ROUTING_KEYWORDS ديناميكياً من DB
const dynamicKeywords = Object.fromEntries(
  catalog.map(agent => [agent.agent_key, agent.routing_keywords])
);
```

**الخطوة 3: إنشاء `routing_rules` + `swarm_templates` في DB**
```sql
-- قواعد التوجيه (تستبدل routing-config.ts)
CREATE TABLE routing_rules (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name         TEXT NOT NULL,
    rule_type    TEXT NOT NULL CHECK (rule_type IN ('keyword', 'pattern', 'threshold', 'swarm_limit', 'fast_path')),
    agent_key    TEXT REFERENCES agent_metadata_catalog(agent_key),
    keywords     TEXT[] DEFAULT '{}',
    regex_pattern TEXT,
    threshold    FLOAT,
    config       JSONB DEFAULT '{}',
    is_active    BOOLEAN DEFAULT TRUE,
    priority     INT DEFAULT 0,
    created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- قوالب السرب (تستبدل منطق task-decomposer المُشفَّر)
CREATE TABLE swarm_templates (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name               TEXT NOT NULL,
    description        TEXT,
    trigger_patterns   TEXT[] DEFAULT '{}',
    trigger_keywords   TEXT[] DEFAULT '{}',
    is_hybrid          BOOLEAN DEFAULT FALSE,
    agents             JSONB NOT NULL DEFAULT '[]',
    -- مثال: [{"key":"researcher","level":0},{"key":"accounting","level":0},{"key":"reports","level":1}]
    execution_strategy TEXT DEFAULT 'auto',
    max_agents         INT DEFAULT 3,
    is_active          BOOLEAN DEFAULT TRUE,
    created_by         TEXT DEFAULT 'manual',
    created_at         TIMESTAMPTZ DEFAULT NOW()
);
```

**الخطوة 4: Routing Playground (UI للاختبار)**

واجهة بسيطة في `/admin/routing` تسمح بـ:
- إدخال نص تجريبي → رؤية قرار التوجيه فوراً
- تعديل Keywords/Patterns → اختبار فوري دون إعادة نشر
- مقارنة: "كيف كان القديم؟ كيف هو الآن؟"

---

### 6.3 المرحلة 2 — البناء: "الـ WorkflowBuilder الحقيقي" (3-4 أسابيع)

#### ما يجب تنفيذه:

**الخطوة 1: Approval Node في WorkflowBuilder**
```typescript
// نوع عقدة جديد يُضاف لـ nodeTypes
const ApprovalNode = ({ data }: NodeProps) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-rose-700 border-2 border-rose-400 text-white min-w-[180px] text-center">
    <Handle type="target" position={Position.Top} />
    <div className="flex items-center justify-center gap-2 mb-1">
      <span className="text-xl">⏸️</span>
      <span className="text-[10px] font-black uppercase opacity-70">Human Approval</span>
    </div>
    <span className="font-bold text-sm">{data?.label || 'موافقة مطلوبة'}</span>
    <div className="mt-2 text-[10px] opacity-60">{data?.approver || 'المشرف'}</div>
    <Handle type="source" position={Position.Bottom} />
  </div>
);
```

**الخطوة 2: ربط WorkflowBuilder بـ Swarm Engine**

الهدف: الرسم البصري في WorkflowBuilder يُولّد `swarm_template` في DB تقرأه `task-decomposer.ts`:

```typescript
// عند حفظ Pipeline من WorkflowBuilder:
async function saveAsSwarmTemplate(nodes: Node[], edges: Edge[]) {
  // تحليل الـ nodes والـ edges → بناء agents array
  const agents = buildAgentDAG(nodes, edges);
  // مثال: [
  //   { key: 'researcher', level: 0 },     ← يعمل بالتوازي
  //   { key: 'accounting', level: 0 },     ← يعمل بالتوازي
  //   { key: 'reports', level: 1 }         ← ينتظر Level 0
  // ]

  await supabase.from('swarm_templates').upsert({
    name: pipelineName,
    agents,
    trigger_keywords: extractKeywords(nodes),
    is_hybrid: hasParallelAndSequential(agents),
    execution_strategy: 'auto'
  });
}
```

**الخطوة 3: Agent Store UI**

```
/admin/agent-store
├── صفحة عرض كل الوكلاء المسجلين
│   ├── بطاقة لكل وكيل: الاسم + المستوى + الدور + المهارات
│   ├── فلتر: حسب الدور / المستوى / الحالة
│   └── زر "تثبيت في Pipeline" → يضيفه للـ Canvas تلقائياً
└── قسم "وكلاء مُوصى بها" (حسب الطلبات الأكثر شيوعاً)
```

---

### 6.4 المرحلة 3 — التميز: "AI يبني AI" (4-5 أسابيع)

#### الـ Conversational Agent Builder — المكوّن الأهم

```mermaid
sequenceDiagram
    participant U as 👤 المستخدم (محلل أعمال)
    participant AB as 🤖 AI Builder
    participant GEN as ⚙️ Builder Engine
    participant DB as 🗄️ Supabase

    U->>AB: "أريد وكيلاً يتابع حالة الشحنات ويُنبه عند التأخير"
    AB->>U: "هل يقرأ فقط أم يُحدّث حالة الشحنة؟"
    U->>AB: "يقرأ فقط ويُرسل إشعاراً"
    AB->>U: "ما جدول البيانات المحتوي على الشحنات؟"
    U->>AB: "جدول delivery_orders في Supabase"
    AB->>GEN: توليد config الوكيل
    GEN->>GEN: يُولد:\n• agent_key: 'shipping_tracker'\n• SOP نص كامل\n• role: 'data_fetcher'\n• maturity_level: 2\n• allowed_tools: ['get_real_data']\n• routing_keywords: ['شحنة', 'توصيل', 'تأخير']
    GEN->>U: معاينة الوكيل في WorkflowBuilder
    U->>AB: "موافق، لكن أضف مهارة البريد الإلكتروني"
    AB->>GEN: تحديث config
    GEN->>DB: INSERT في agent_metadata_catalog + zoon_agents
    DB-->>U: ✅ الوكيل جاهز في 12 دقيقة
```

#### بنية ملفات AI Builder:

```
src/
├── app/
│   └── api/
│       └── admin/
│           ├── agent-builder/
│           │   └── route.ts        ← POST: يستقبل المحادثة → يُولد config
│           └── agent-store/
│               └── route.ts        ← GET: قائمة الوكلاء الجاهزين
│
└── components/
    └── zoon-os/
        └── admin/
            ├── AgentBuilderChat.tsx     ← واجهة المحادثة
            ├── AgentPreview.tsx         ← معاينة الوكيل قبل الحفظ
            └── AgentStore.tsx           ← متجر الوكلاء
```

#### Prompt النظام لـ AI Builder:
```
أنت مساعد ذكي متخصص في بناء وكلاء AI لـ Zoon OS.
مهمتك: تحويل وصف المستخدم إلى تكوين وكيل صالح.

الوكلاء المتاحة الأدوار: data_fetcher | synthesizer | researcher | executor | orchestrator
المستويات: 1 (Q&A) | 2 (Read DB) | 3 (Write DB) | 4 (Swarm) | 5 (Autonomous)

قواعد صارمة:
- data_fetcher لا يملك أبداً: web_search, pdf_generator
- researcher لا يملك: get_real_data (البيانات الداخلية)
- synthesizer يجب أن يملك: text_report أو pdf_generator
- المستوى 3+ يتطلب موافقة بشرية (HITL)

أجب بـ JSON فقط بهذا الشكل:
{
  "agent_key": "snake_case_key",
  "display_name": "اسم بالعربية",
  "sop": "..نص SOP كامل..",
  "role": "data_fetcher",
  "maturity_level": 2,
  "routing_keywords": ["كلمة1", "كلمة2"],
  "allowed_tools": ["get_real_data"],
  "forbidden_tools": ["web_search"],
  "data_sources": ["delivery_orders"],
  "clarifying_questions": ["سؤال للمستخدم إذا احتجت توضيحاً"]
}
```

---

## 7. الخلاصة الاستراتيجية

### 7.1 الوضع الحالي (الحقيقة كاملة)

```
Zoon OS اليوم =
  ✅ محرك تنفيذ متقدم (LangGraph + Universal Agent + DAG)
+ ✅ حراسات فريدة عالمياً (Anti-Hallucination + Reflection Gate)
+ ✅ مرونة سيادية (Multi-LLM + Circuit Breaker)
- ❌ واجهة صعبة للمستخدم العادي (تحتاج مهندساً)
- ❌ توجيه مُشفَّر (يحتاج إعادة نشر عند كل تغيير)
- ❌ لا يوجد Agent Store أو Conversational Builder
```

### 7.2 Zoon OS 3.0 (الهدف خلال 3 أشهر)

```
Zoon OS 3.0 =
  ✅ كل ما في Zoon OS اليوم (محافظ 100%)
+ ✅ Metadata Catalog مركزي (يستبدل routing-config.ts)
+ ✅ WorkflowBuilder يتحكم فعلاً في Swarm Engine
+ ✅ AI Agent Builder (الوكيل في ساعات لا أيام)
+ ✅ Agent Store (وكلاء جاهزون بنقرة واحدة)
+ ✅ Maturity Model (5 مستويات واضحة)
+ ✅ HITL Approval Node (مرئي في Canvas)
+ ✅ Routing Playground (اختبار فوري)
```

### 7.3 المعادلة النهائية

```
Swift Agent Studio   = سهولة البناء + حوكمة ERP + بدون عمق استقلالي
Zoon OS الحالية      = عمق استقلالي + حراسات صارمة + بدون سهولة بناء
Zoon OS 3.0         = سهولة البناء + عمق استقلالي + حراسات صارمة
                     = المنصة السيادية الذاتية الأولى في العالم
```

> [!IMPORTANT]
> **الرسالة النهائية:** لا تتنافس مع Swift في سوقها (ERP Automation for Business Analysts). كن **الطبقة التفكيرية** (Intelligence Layer) التي تعمل **فوق** أي ERP أو نظام بيانات — بما فيها Swift نفسها. Zoon OS هي **العقل**، وأي نظام آخر هو **الجسد**.

### 7.4 قائمة المهام المرتبة حسب الأولوية

| الأولوية | المهمة | الجدول | الأثر |
| :--- | :--- | :--- | :--- |
| 🔴 **1** | إنشاء `agent_metadata_catalog` في Supabase | 2 يوم | يوحد معرفة الوكلاء في مكان واحد |
| 🔴 **2** | تحديث `orchestrator.ts` لقراءة Keywords من Catalog | 3 أيام | يُتيح إضافة وكيل جديد من الواجهة |
| 🔴 **3** | إنشاء `routing_rules` + `swarm_templates` | 2 يوم | يفك التوجيه من الكود |
| 🔴 **4** | تحديث `task-decomposer.ts` لقراءة Templates | 4 أيام | WorkflowBuilder يتحكم في Swarm |
| 🟡 **5** | Routing Playground (اختبار فوري) | 3 أيام | يُوفر feedback loop للمطورين |
| 🟡 **6** | إضافة Approval Node في WorkflowBuilder | 3 أيام | HITL مرئي في Canvas |
| 🟡 **7** | Agent Store UI | 4 أيام | وكلاء جاهزون بنقرة واحدة |
| 🟡 **8** | ربط `tool_routing_rules` بـ `buildSOP()` | 2 يوم | قواعد اختيار الأدوات من الواجهة |
| 🟢 **9** | AI Agent Builder (Conversational) | 2 أسبوع | وكيل في ساعات لا أيام |
| 🟢 **10** | Template Export/Import | 1 أسبوع | مشاركة Swarms بين المستخدمين |

---

## 📚 ملاحق

### ملحق أ: الملفات التي تحتاج تعديلاً بالترتيب

| الملف | التعديل | الأولوية | الصعوبة |
| :--- | :--- | :--- | :--- |
| `src/core/config/routing-config.ts` | استبدال بـ DB Query من `routing_rules` | 🔴 عاجل | متوسطة |
| `src/core/config/routing-patterns.ts` | استبدال بـ DB Query من `routing_rules` | 🔴 عاجل | متوسطة |
| `src/core/swarm/nodes/orchestrator.ts` | قراءة Keywords من `agent_metadata_catalog` | 🔴 عاجل | سهلة |
| `src/core/swarm/nodes/unified-planner.ts` | قراءة Fast Path من `routing_rules` | 🔴 عاجل | متوسطة |
| `src/core/swarm/nodes/task-decomposer.ts` | قراءة Swarm Templates من `swarm_templates` | 🔴 عاجل | صعبة |
| `src/core/swarm/universal-agent.ts` | قراءة Guardrails من `agent_metadata_catalog` | 🟡 مهم | متوسطة |
| `src/components/zoon-os/WorkflowBuilder.tsx` | ApprovalNode + Maturity Badge + حفظ كـ Template | 🟡 مهم | صعبة |
| `src/app/api/admin/agents/route.ts` | يكتب في `agent_metadata_catalog` أيضاً | 🟡 مهم | سهلة |

### ملحق ب: مقارنة "قبل وبعد" لتجربة بناء وكيل جديد

**قبل (الحالة الحالية):**
```
1. المطور يفتح routing-config.ts ويُضيف keywords يدوياً
2. يُضيف الوكيل في zoon_agents عبر SQL
3. يُضيف مهاراته في ai_skills + ai_skill_functions
4. يعيد بناء المشروع (npm run build)
5. يختبر ويُصحح
→ الزمن: 1-3 أيام عمل هندسي
```

**بعد (المرحلة 1 + 2):**
```
1. المستخدم يفتح /admin/agent-store → يختار وكيلاً مشابهاً كـ Template
2. يُعدّل الاسم + SOP + Keywords من الواجهة
3. يضبط الـ Routing Threshold بشريط تمرير
4. يضغط "اختبار" → يرى النتيجة فوراً
5. يضغط "نشر" → الوكيل جاهز
→ الزمن: 30-60 دقيقة
```

**بعد (المرحلة 3 — AI Builder):**
```
1. المستخدم يكتب: "أريد وكيلاً لمتابعة الشحنات المتأخرة"
2. AI يسأل سؤالين توضيحيين
3. AI يُولد الوكيل كاملاً → معاينة في WorkflowBuilder
4. المستخدم يُعدّل إذا أراد → يضغط "نشر"
→ الزمن: 10-15 دقيقة
```

---

> **تنبيه هام:** هذا التقرير مرجع حي. يُنصح بمراجعته بعد كل مرحلة تنفيذية وتحديث "الوضع الحالي" بناءً على ما أُنجز فعلاً.

**تم الإعداد:** 10 أغسطس 2026 | **الإصدار:** 4.0 (نهائي)
