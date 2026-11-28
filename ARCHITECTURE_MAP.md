# ARCHITECTURE_MAP — `src/core/swarm`

> **تاريخ التحليل:** 2026-08-07 | **الإصدار:** v1.0
> **نطاق التحليل:** `src/core/swarm/**` فقط (حسب طلب المستخدم)

---

## القسم 1 — نظرة عامة (Overview)

يعتمد `core/swarm` على معمارية **LangGraph-based State Machine** لتشغيل سرب من الوكلاء الذكيين (Swarm of AI Agents). الـ Graph هو العمود الفقري: يبدأ من `orchestrator` (توجيه الطلب)، يمر بـ `unified_planner` (اتخاذ القرار)، ثم ينتهي عبر مسارات: تنفيذ فوري (`direct_calculator`)، أو سرب متوازٍ (`task_decomposer` → `adaptive-executor`)، أو وكيل واحد (`dynamic_agent` → `universal-agent`). نقطة الدخول الوحيدة من خارج المجلد هي `src/app/api/zoon/route.ts` التي تستدعي `swarmGraph.invoke()`.

**عدد الملفات المحللة:** 15 ملف (14 نشط + 1 يتيم `.bak`)

**أكبر 3 Hub Files (نقاط الفشل الحرجة):**
| # | الملف | علاقات داخلة | علاقات خارجة | المخاطرة |
|---|---|---|---|---|
| 1 | `universal-agent.ts` | 4 ملفات تستورد منه | 6 ملفات يستوردها | 🔴 الأعلى — توقفه يشل النظام بالكامل |
| 2 | `graph.ts` | 1 (API route) | 9 ملفات (كل العقد) | 🔴 عالية — مركز التوجيه |
| 3 | `execution/adaptive-executor.ts` | 1 (task-decomposer) | 4 ملفات | 🟡 متوسطة — مسار السرب بالكامل |

---

## القسم 2 — جدول تلخيصي (Summary Table)

### `core/swarm/` — الجذر

| الملف | الطبقة | الدور (جملة واحدة) | يستورد من (محلي) | مُستخدَم من | نوع العلاقة |
|---|---|---|---|---|---|
| [graph.ts](src/core/swarm/graph.ts) | Orchestration | يبني ويُصدّر LangGraph StateGraph الذي يربط كل عقد الـ Swarm بالتسلسل والتوجيه الشرطي | `nodes/orchestrator`, `nodes/reflection-gate`, `nodes/parallel-executor`, `nodes/conflict-resolver`, `nodes/notifications-agent`, `nodes/planner-node`, `nodes/dynamic_node`, `nodes/task-decomposer`, `nodes/unified-planner`, `nodes/direct-calculator`, `../types/state` | `app/api/zoon/route.ts` | `imports` + `calls` |
| [universal-agent.ts](src/core/swarm/universal-agent.ts) | Execution Engine | المحرك العالمي الموحّد لتشغيل أي وكيل بالاسم مع دعم SMITH Capability Gate، أدوات ديناميكية، وذاكرة سياقية | `../types/state`, `../tools/tool-registry`, `../ai/model-provider`, `../tools/handler-registry`, `../functions/pipeline/pipeline-engine`, `../functions/library`, `../functions/orchestrator`, `../memory/context-injector`, `@/lib/supabase`, `../hooks/hook-manager` (dynamic) | `nodes/task-decomposer`, `nodes/parallel-executor`, `nodes/dynamic_node`, `execution/adaptive-executor` | `imports` + `calls` |
| [smith-router.ts](src/core/swarm/smith-router.ts) | Utility / Router | المرجع الموحّد لاكتشاف مهام SMITH والتحقق من حالتها في DB وتطبيق Fallback عند تعطيلها | `../utils/logger`, `../config/routing-patterns`, `../config/routing-config`, `@/lib/supabase` | `nodes/unified-planner` | `imports` + `reads-from` |
| [universal-agent.ts.bak](src/core/swarm/universal-agent.ts.bak) | 🗑️ Orphan | نسخة احتياطية قديمة من `universal-agent.ts` — ليست ملف TypeScript نشطاً | — | — | — |

---

### `core/swarm/nodes/` — عقد الـ Graph

| الملف | الطبقة | الدور (جملة واحدة) | يستورد من (محلي) | مُستخدَم من | نوع العلاقة |
|---|---|---|---|---|---|
| [orchestrator.ts](src/core/swarm/nodes/orchestrator.ts) | Node | عقدة البداية: تستدعي RoutingEngine لتحديد الوكيل المناسب وتسجيل قرار التوجيه | `../../utils/logger`, `../../types/state`, `../../routing` (dynamic import) | `graph.ts` | `imports` + `calls` |
| [unified-planner.ts](src/core/swarm/nodes/unified-planner.ts) | Node / Planner | يبني خطة التنفيذ (Plan) بـ Fast Path Regex أو LLM، ويقرر: وكيل واحد / سرب / حساب مباشر / sandbox | `../../utils/logger`, `../../types/state`, `../../ai/model-provider`, `../../config/routing-config`, `../../config/routing-patterns`, `../smith-router`, `../../utils/with-retry` | `graph.ts` | `imports` + `calls` |
| [task-decomposer.ts](src/core/swarm/nodes/task-decomposer.ts) | Node / Swarm | يُحلّل المهام المعقدة ويُفككها إلى مهام فرعية ثم يُشغّلها عبر `adaptive-executor` بتتبع Credit Assignment | `../../utils/logger`, `../../types/state`, `../universal-agent`, `../../ai/model-provider`, `../../memory/embeddings`, `../execution/adaptive-executor`, `../../config/routing-patterns`, `@/lib/supabase` | `graph.ts` | `imports` + `calls` |
| [direct-calculator.ts](src/core/swarm/nodes/direct-calculator.ts) | Node | ينفذ الحسابات البسيطة فورياً بـ Regex أو LLM cheap بدون Sandbox — أسرع مسار في الـ Graph | `../../types/state`, `../../ai/model-provider`, `../../tools/handler-registry`, `../../functions/library` | `graph.ts` | `imports` + `calls` |
| [dynamic_node.ts](src/core/swarm/nodes/dynamic_node.ts) | Node / Proxy | عقدة Proxy رفيعة تُعيد توجيه التنفيذ لـ `universalAgent` بناءً على `state.intent` | `../../types/state`, `../universal-agent` | `graph.ts` | `imports` + `calls` |
| [reflection-gate.ts](src/core/swarm/nodes/reflection-gate.ts) | Node / QA | يُقيّم جودة مخرجات الوكلاء، يكتشف التعارضات المالية، ويُقرر: موافقة / إيقاف HITL / تصعيد | `../../types/state`, `../../utils/logger`, `../../hooks/hook-manager` | `graph.ts` | `imports` + `calls` |
| [conflict-resolver.ts](src/core/swarm/nodes/conflict-resolver.ts) | Node / QA | يُطابق مخرجات وكلاء المحاسبة والمخازن بقواعد حتمية ويُصدر تقرير تعارض بدون LLM | `../../types/state` | `graph.ts` | `imports` + `reads-from` |
| [notifications-agent.ts](src/core/swarm/nodes/notifications-agent.ts) | Node / Output | العقدة الأخيرة — تفحص مخرجات الوكلاء وتُولّد تنبيهات ذكية (critical/warning/info) بدون LLM | `../../types/state` | `graph.ts` | `imports` + `reads-from` |
| [parallel-executor.ts](src/core/swarm/nodes/parallel-executor.ts) | Node ⚠️ Legacy | يُشغّل وكلاء accounting+inventory بالتوازي — **معطّل في graph.ts** (مُعلَّق تعليقاً)، استُبدل بـ task_decomposer | `../../types/state`, `../universal-agent` | `graph.ts` (معلّق) | `imports` |
| [planner-node.ts](src/core/swarm/nodes/planner-node.ts) | Node ⚠️ Legacy | يُولّد خطة تنفيذية بـ LLM — **معطّل في graph.ts** (مُعلَّق تعليقاً)، استُبدل بـ unified-planner | `../../types/state`, `../../ai/model-provider` | `graph.ts` (معلّق) | `imports` |

---

### `core/swarm/execution/` — محرك التنفيذ

| الملف | الطبقة | الدور (جملة واحدة) | يستورد من (محلي) | مُستخدَم من | نوع العلاقة |
|---|---|---|---|---|---|
| [adaptive-executor.ts](src/core/swarm/execution/adaptive-executor.ts) | Execution Engine | ينفذ السرب بمستويات DAG مع LRU Cache وAbortSignal لمنع التنفيذ المزدوج وتحديد المهلة | `../../types/state`, `../universal-agent`, `./dag-analyzer`, `./lru-cache`, `../../utils/logger`, `../../config/routing-config` | `nodes/task-decomposer` | `imports` + `calls` |
| [dag-analyzer.ts](src/core/swarm/execution/dag-analyzer.ts) | Utility | يُحوّل قائمة وكلاء + تبعياتهم من DB إلى مستويات تنفيذية مرتّبة (Kahn's Topological Sort) | `../../utils/logger`, `@/lib/supabase` | `execution/adaptive-executor`, `tests/swarm/adaptive-dag.test.ts` | `imports` + `reads-from` |
| [lru-cache.ts](src/core/swarm/execution/lru-cache.ts) | Utility | كلاس LRU Cache مع TTL لتخزين نتائج الوكلاء الفرعيين ومنع Memory Leak | — (لا استيرادات محلية) | `execution/adaptive-executor`, `tests/swarm/adaptive-dag.test.ts` | `imports` |

---

## القسم 3 — الرسوم البيانية (Mermaid Diagrams)

### 3.1 — الرسم العالي المستوى: تدفق الـ Graph

```mermaid
flowchart TD
    API["🌐 api/zoon/route.ts\n(نقطة الدخول الوحيدة)"]

    subgraph GRAPH["core/swarm/graph.ts — LangGraph StateGraph"]
        direction TB
        START_NODE(["▶ START"])
        ORC["orchestrator"]
        UP["unified_planner"]
        DC["direct_calculator"]
        TD["task_decomposer"]
        DA["dynamic_agent"]
        REF["reflection"]
        CR["conflict_resolver"]
        NOTIF["notifications"]
        END_NODE(["⏹ END"])

        START_NODE --> ORC
        ORC --> UP
        UP -->|"canAnswerDirectly=true"| DC
        UP -->|"isComplex=true"| TD
        UP -->|"single agent"| DA
        UP -->|"iterationCount≥max"| END_NODE
        TD -->|"__swarm_completed__"| REF
        TD -->|"simple task"| DA
        TD -->|"__swarm_failed__"| END_NODE
        DC --> REF
        DA --> REF
        REF -->|"approved"| NOTIF
        REF -->|"conflict_detected"| CR
        REF -->|"stop_for_approval"| END_NODE
        REF -->|"delegating"| UP
        CR --> REF
        NOTIF --> END_NODE
    end

    API -->|"swarmGraph.invoke()"| START_NODE

    style API fill:#4f46e5,color:#fff
    style ORC fill:#dc2626,color:#fff
    style UP fill:#dc2626,color:#fff
    style TD fill:#dc2626,color:#fff
```

---

### 3.2 — الرسم التفصيلي: علاقات الاستيراد بين ملفات core/swarm

```mermaid
flowchart TD
    subgraph ROOT["core/swarm/ — الجذر"]
        GRAPH["graph.ts\n(StateGraph Builder)"]
        UA["universal-agent.ts\n(Universal Engine)"]
        SR["smith-router.ts\n(SMITH Logic SSoT)"]
    end

    subgraph NODES["core/swarm/nodes/"]
        ORC_N["orchestrator.ts"]
        UP_N["unified-planner.ts"]
        TD_N["task-decomposer.ts"]
        DC_N["direct-calculator.ts"]
        DYN["dynamic_node.ts"]
        REF_N["reflection-gate.ts"]
        CR_N["conflict-resolver.ts"]
        NOTIF_N["notifications-agent.ts"]
        PL_N["planner-node.ts\n⚠️ legacy/معطل"]
        PE_N["parallel-executor.ts\n⚠️ legacy/معطل"]
    end

    subgraph EXEC["core/swarm/execution/"]
        AE["adaptive-executor.ts\n(DAG Engine)"]
        DAG["dag-analyzer.ts\n(Kahn Sort)"]
        LRU["lru-cache.ts\n(Cache)"]
    end

    subgraph ORPHAN["🗑️ Orphaned / Unused"]
        BAK["universal-agent.ts.bak\n(نسخة احتياطية قديمة)"]
    end

    subgraph EXTERNAL["تبعيات خارج core/swarm (مستوردة)"]
        TYPES["../types/state"]
        AI["../ai/model-provider"]
        CONFIG_R["../config/routing-config"]
        CONFIG_P["../config/routing-patterns"]
        TOOLS_R["../tools/tool-registry"]
        TOOLS_H["../tools/handler-registry"]
        LIB["../functions/library"]
        ORCH_F["../functions/orchestrator"]
        PIPE["../functions/pipeline/pipeline-engine"]
        MEM_CI["../memory/context-injector"]
        MEM_EM["../memory/embeddings"]
        HOOKS["../hooks/hook-manager"]
        LOGGER["../utils/logger"]
        ROUTING["../routing (RoutingEngine)"]
        SUPA["@/lib/supabase"]
    end

    %% Graph imports all nodes
    GRAPH --> ORC_N & UP_N & TD_N & DC_N & DYN & REF_N & CR_N & NOTIF_N
    GRAPH -.->|"معلّق/legacy"| PL_N & PE_N

    %% Node → universal-agent
    DYN --> UA
    PE_N --> UA
    TD_N --> UA
    AE --> UA

    %% Nodes → external
    ORC_N -.->|"dynamic import"| ROUTING
    UP_N --> SR
    UP_N --> AI & CONFIG_R & CONFIG_P
    TD_N --> AE
    TD_N --> AI & MEM_EM & SUPA
    DC_N --> AI & TOOLS_H & LIB
    REF_N --> HOOKS
    CR_N --> TYPES
    NOTIF_N --> TYPES
    PL_N --> AI

    %% universal-agent → external
    UA --> TOOLS_R & AI & TOOLS_H & PIPE & LIB & ORCH_F & MEM_CI & SUPA
    UA -.->|"dynamic import"| HOOKS

    %% smith-router → external
    SR --> LOGGER & CONFIG_P & CONFIG_R & SUPA

    %% execution layer
    AE --> DAG & LRU & LOGGER & CONFIG_R

    %% Hub styling
    classDef hub fill:#dc2626,color:#fff,stroke:#991b1b,stroke-width:2px
    classDef legacy fill:#92400e,color:#fff,stroke:#78350f,stroke-dasharray:5 5
    classDef orphan fill:#374151,color:#9ca3af,stroke:#4b5563,stroke-dasharray:8 3
    classDef external fill:#1e3a5f,color:#93c5fd,stroke:#1e40af

    class UA,GRAPH,AE hub
    class PL_N,PE_N legacy
    class BAK orphan
    class TYPES,AI,CONFIG_R,CONFIG_P,TOOLS_R,TOOLS_H,LIB,ORCH_F,PIPE,MEM_CI,MEM_EM,HOOKS,LOGGER,ROUTING,SUPA external
```

---

## القسم 4 — ملاحظات معمارية (Architectural Notes)

### 4.1 — الدورات الدائرية المحتملة (Circular Dependencies)

| الملفان | طبيعة الدورة | الخطورة |
|---|---|---|
| `graph.ts` ← `nodes/orchestrator.ts` → `../../routing` → ؟ | `orchestrator` يستخدم **dynamic import** لـ `routing` لتجنب الدورة الدائرية — الحل موجود بالفعل | 🟢 محلولة |
| `universal-agent.ts` ← `task-decomposer.ts` → `adaptive-executor.ts` → `universal-agent.ts` | **دورة فعلية ثلاثية:** `task-decomposer` يستورد `adaptive-executor` الذي يستورد `universal-agent` الذي يُستورد من `task-decomposer` | 🔴 **خطر — لاحظ هذا!** |

> [!CAUTION]
> **الدورة الثلاثية الحرجة:** `task-decomposer.ts` ← `adaptive-executor.ts` ← `universal-agent.ts` ← `task-decomposer.ts`
> هذه الدورة لا تُسبب خطأ في وقت التشغيل حالياً لأن Node.js يتعامل مع دورات CommonJS/ESM عبر تقييم جزئي للوحدات، لكنها خطر كامن عند إعادة هيكلة أي من هذه الملفات. الحل: استخدام dynamic import في `adaptive-executor` لاستدعاء `universal-agent`.

---

### 4.2 — التكرار الوظيفي (Duplication)

| المشكلة | الملفات المتورطة | الاقتراح |
|---|---|---|
| منطق **SMITH detection** مكرر في 3 أماكن قبل إنشاء `smith-router.ts` | `task-decomposer.ts`, `unified-planner.ts` (قد تحتوي بقايا) | ✅ **تم حل جزء منه** بإنشاء `smith-router.ts` — تحقق من أي بقايا |
| **التنفيذ المتوازي** موجود في ملفين: `parallel-executor.ts` (legacy) و `adaptive-executor.ts` (الجديد) | `nodes/parallel-executor.ts`, `execution/adaptive-executor.ts` | 🗑️ احذف `parallel-executor.ts` — وظيفته نُسخت بالكامل |
| **Planner** موجود في ملفين: `planner-node.ts` (legacy) و `unified-planner.ts` (الجديد) | `nodes/planner-node.ts`, `nodes/unified-planner.ts` | 🗑️ احذف `planner-node.ts` — مُعطَّل صراحةً في `graph.ts` |

---

### 4.3 — الملفات اليتيمة (Orphaned Files)

| الملف | النوع | التقييم |
|---|---|---|
| `universal-agent.ts.bak` | نسخة احتياطية يدوية | 🗑️ **Dead File** — لا يُستورد من أي مكان، ليس ملف TS نشطاً، آمن للحذف |
| `nodes/parallel-executor.ts` | Legacy Node | ⚠️ **Semi-Orphan** — مُستورد في `graph.ts` لكن مُعلَّق بتعليق. يُوصى بالحذف |
| `nodes/planner-node.ts` | Legacy Node | ⚠️ **Semi-Orphan** — مُستورد في `graph.ts` لكن مُعلَّق بتعليق. يُوصى بالحذف |

---

### 4.4 — ملاحظات أداء وبنية

> [!NOTE]
> **`universal-agent.ts`** هو الملف الأثقل في المجلد (47KB، 879 سطر). يُؤدي مسؤوليات متعددة: SMITH Gate، تحميل الأدوات، استدعاء AI، إدارة الذاكرة، وتسجيل الـ Trace. يُوصى بتقسيمه مستقبلاً إلى طبقات منفصلة.

> [!TIP]
> **`execution/lru-cache.ts`** لا يستورد أي شيء — هو الوحيد الذي يمكن نقله لمكتبة `utils/` بدون أي تعديل.

> [!IMPORTANT]
> **نقطة دخول النظام الوحيدة** هي `src/app/api/zoon/route.ts`. أي اختبار للـ Swarm يجب أن يمر منها أو يستدعي `swarmGraph.invoke()` مباشرة.
