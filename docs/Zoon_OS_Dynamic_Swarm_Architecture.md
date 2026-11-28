# ⬡ المعمارية التقنية والتنفيذية الصارمة لأنظمة Zoon OS (إصدار التدقيق والكود الفعلي V5.0)
> **المخطط المعماري الشامل، سجل الثغرات الميكانيكية، وخطة الإصلاح التنفيذي للكود الفعلي لضمان تطابق المعمارية النظرية مع الواقع التشغيلي.**

---

> [!CAUTION]
> **التشخيص الهندسي المباشر للفجوة الحالية:**
> كشف الفحص الدقيق للكود (`task-decomposer.ts`, `universal-agent.ts`, `reflection-gate.ts`) عن وجود **فجوة بين التصميم النظري والتنفيذ الفعلي**، إلى جانب **تراجعات صامتة (Silent Regressions)** تسببت في قطع سياق البيانات بين الوكلاء وتلويث ذاكرة SMITH التجريبية. تشمل هذه الوثيقة الحلول التفصيلية لإغلاق الفجوات وإصلاح الكود مباشرة.

---

## 1. سجل الثغرات والأخطاء البرمجية المكتشفة في الكود الفعلي (Code Defect Registry)

### 🔴 1.1 انقطاع تمرير السياق بين الوكلاء في مسار الـ DAG (`task-decomposer.ts`)
- **السبب الجذري:** بعد التحول إلى `adaptiveExecute` بدل `executeWithSharding` (التي أصبحت كوداً ميتاً)، ضاع المنطق الفعلي الذي كان يدمج مخرجات الوكيل السابق (`previousResults`) في سياق الوكيل التالي في التسلسل.
- **النتيجة:** الوكيل `reports` يعمل بعد `researcher` بدون استلام مخرجاته، فيرجع تقارير فاضية أو يستدعي أدوات بدون بيانات.
- **التصحيح البرمجي:** إعادة حقن `previousResults` داخل `adaptiveExecute` وتغذية نتائج الوكلاء المكتملة في `state.sharedContextBuffer` وفي الـ Context الممرر.

### 🔴 1.2 تلويث ذاكرة SMITH التجريبية بأرقام Credit مكسورة (`task-decomposer.ts`)
- **السبب الجذري:** متغيرات `criticalSteps` و `totalSteps` تعود بقيمة صفر دائمًا في مسار `adaptiveExecute` لأنها كانت تُحسب داخل الدالة الميتة فقط.
- **النتيجة:** `speedup` يظل دائماً = 1، و `spawn_added_value` تظل دائماً = `false`، ويتم حفظ traces ملوثة في قاعدة البيانات وتغذية ذاكرة SMITH بأرقام تقييم خاطئة.
- **التصحيح البرمجي:** حساب `criticalSteps` (طول أطول مسار في الـ DAG) و `totalSteps` مباشرة من نتيجة `dagAnalyzer`.

### 🔴 1.3 إلغاء قرار الموديل والاستراتيجية الديناميكية في `llmAnalyze`
- **السبب الجذري:** دالة `llmAnalyze` تقرأ `parsed.strategy` من الـ LLM، ثم تعيد كائناً ثابتاً: `strategy: "sequential"` بالشرط الصلب.
- **النتيجة:** تعطيل التنفيذ المتوازي (Parallel Execution) بالكامل وإجبار كل السروب على العمل تسلسلياً حتى لو كانت المهام مستقلة.
- **التصحيح البرمجي:** اعتماد `parsed.strategy || 'sequential'` ديناميكياً.

### 🔴 1.4 كسر حارس "المخرج الفاضي" في `reflection-gate.ts`
- **السبب الجذري:** السطر `if (!text || text.length < 20) text = JSON.stringify(res);` يحول النتائج الفارغة إلى JSON stringify يزيد عن 100 حرف.
- **النتيجة:** مرور النتائج الفارغة كـ `hasMinimumContent = true` وفشل الحظر التلقائي للتقارير الفارغة.
- **التصحيح البرمجي:** إلغاء `JSON.stringify` واستخدام Structured Output Type-Checking أو التحقق من وجود نصوص حقيقية ذات معنى.

### 🔴 1.5 تصادم المفاتيح عند تكرار نفس الوكيل في DAG (`task-decomposer.ts`)
- **السبب الجذري:** استخدام `dagResults.get(subtask.suggestedAgent)` بدلاً من `subtask.id`.
- **النتيجة:** إذا اشتغل وكيلا أبحاث (`researcher`) في مهام مختلفة، يطمس الثاني نتيجة الأول وتتضخم أرقام النجاح كذباً.
- **التصحيح البرمجي:** ربط النتائج بـ `task.id` الفريد لكل مهمة.

---

## 2. جدول إزالة الكود الصلب واستبداله بأعمدة DB الحالية (Hardcode Clean-up Matrix)

تطبيق الاستغناء عن الشروط الثابتة باستخدام الأعمدة الموجودة بالفعل في جدول `zoon_agents`:

| الحقل الصلب الحالي | الكود الحالي | الاستبدال الديناميكي من DB (`zoon_agents`) |
| :--- | :--- | :--- |
| **أسماء الوكلاء للعرض** | `AGENT_DISPLAY_NAMES` | عمود `zoon_agents.display_name` |
| **تعزيز الكلمات المفتاحية** | `agentKeywordEnhancements` | عمود `zoon_agents.keywords` |
| **وكلاء البيانات الصارمة** | `DATA_DEPENDENT_AGENTS` / `REQUIRES_VERIFIED_DATA_AGENTS` | عمود جديد: `zoon_agents.requires_verified_tools` |
| **حظر أدوات الـ PDF والتفويض** | `DATA_AGENTS_NO_PDF` / `PDF_TOOLS` | عمود جديد: `zoon_agents.blocked_tools` (Array of Strings) |
| **وكلاء المالية والرقابة** | `FINANCIAL_AGENTS` | عمود جديد: `zoon_agents.requires_hitl` |

---

## 3. المعمارية المحدثة V5.0: مخزن السياق الموحد والتحقق النمطي

```mermaid
sequenceDiagram
    autonumber
    actor User as 👤 المستخدم (UI Studio)
    participant Decomposer as 🧩 Task Decomposer (adaptiveExecute)
    participant Buffer as 💾 Shared Context Buffer (Immutable)
    participant Researcher as 🐝 researcher (Level 0)
    participant Reports as 🐝 reports (Level 1)
    participant Gate2 as 🛡️ Gate 2 Validator (Structured Check)
    participant DB as 🗄️ SMITH Episodic Memory

    User->>Decomposer: طلب التقرير المقارن
    Decomposer->>Researcher: تشغيل المستوى 0
    Researcher->>Buffer: كتابة نتائج البحث (Key: web:scrap_prices:2026) + Freeze
    
    Note over Decomposer,Reports: تمرير مخرجات Level 0 الصريحة لـ Level 1
    Decomposer->>Reports: تشغيل Level 1 وتغذية (sharedContextBuffer + previousOutputs)
    
    Reports->>Buffer: قراءة بيانات researcher وبيانات مبيعات Supabase بدون Re-fetch
    Reports->>Gate2: إرسال المخرج النمطي (Structured JSON)
    
    alt المخرج يطابق الـ Schema والمطابقة الحرفية للقيم صحيحة
        Gate2-->>Decomposer: اعتماد التقرير (Provenance: 'llm_structured')
    else الموديل أرجع نصاً قصيراً أو مفصولاً
        Gate2->>Decomposer: تفعيل التجميع الخوارزمي المباشر (Provenance: 'deterministic_fallback')
    end

    Decomposer->>DB: حفظ أرقام Credit و Traces صحيحة (Speedup حقيقي و TotalSteps دقيق)
```

---

## 4. قائمة الإصلاحات الخمسة المباشرة (Top 5 Priority Action Items)

```
┌────────────────────────────────────────────────────────────────────────┐
│ 1. إصلاح تمرير السياق بين الوكلاء المتسلسلين في adaptiveExecute         │
│    (ربط previousResults بحقل sharedContextBuffer لمنع التقارير الفاضية)│
└────────────────────────────────────────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 2. تنظيف وإزالة الكود الميت                                            │
│    (حذف executeWithSharding و executeCachedAgent لتخفيف تعقيد الملف)   │
└────────────────────────────────────────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 3. تصحيح مقاييس الـ Credit Assignment وتتبع SMITH                       │
│    (حساب totalSteps و criticalSteps المباشر من dagAnalyzer)            │
└────────────────────────────────────────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 4. إصلاح فحص المخرج الفاضي وتوحيد الـ Enums                            │
│    (حذف JSON.stringify(res) واستبدال العبارات النصية بـ Status Enum)   │
└────────────────────────────────────────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 5. تنفيـذ مخزن SharedContextBuffer والتحقق الحتمي النمطي (Structured)   │
└────────────────────────────────────────────────────────────────────────┘
```

---

> [!TIP]
> **النتيجة النهائية للمستند V5.0:**
> تم توثيق وحل جميع الأخطاء البرمجية الصامتة، وإلغاء الكود الميت، وحساب مقاييس التعلم الصحيحة لـ SMITH، وتحديد القواعد الديناميكية التي تلغي كافة الشروط الصلبة من الكود.
