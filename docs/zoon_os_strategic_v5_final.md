# 🧠 Zoon OS — التقرير الاستراتيجي المحدّث النهائي
## الإصدار 5.0 — بعد المراجعة التقنية الكاملة

> **إصدار التقرير:** v5.0 — مُحدَّث بعد جلسة المراجعة التقنية  
> **تاريخ الإصدار:** 10 أغسطس 2026  
> **التغييرات عن v4.0:**
> - ✅ إضافة Cache Layer للـ DB Routing Rules
> - ✅ توضيح: WorkflowBuilder → `swarm_templates` فقط (لا LangGraph)
> - ✅ تحديد AI Builder بـ Level 1-3 صراحة
> - ✅ إضافة `agent_versions` + `match_mode` + `weight`
> - ✅ Schema Validation مع Zod لـ AI Builder
> - ✅ نموذج التكلفة مع مسارات النمو
> - ✅ خطة Load Testing + Monitoring كاملة

---

## 📋 فهرس المحتويات

1. [الوضع الحالي — الحقيقة الكاملة](#1-الوضع-الحالي)
2. [تحليل الفجوات المُصحَّح](#2-تحليل-الفجوات)
3. [البنية المعمارية المُحدَّثة](#3-البنية-المعمارية)
4. [جداول DB المحدّثة والكاملة](#4-جداول-db)
5. [Cache Layer — ضرورة لا ترف](#5-cache-layer)
6. [AI Builder المُقيَّد (Level 1-3 فقط)](#6-ai-builder)
7. [نموذج التكلفة مع النمو](#7-نموذج-التكلفة)
8. [Load Testing + Monitoring](#8-load-testing)
9. [خارطة الطريق التنفيذية المُصحَّحة](#9-خارطة-الطريق)

---

## 1. الوضع الحالي

### 1.1 ما يعمل بامتياز ✅

| الميزة | الملف | مستوى النضج |
| :--- | :--- | :--- |
| DB-Driven Agent Boot | `universal-agent.ts` | 🟢 ممتاز |
| Multi-Level DAG (Level 0+1) | `adaptive-executor.ts` | 🟢 ممتاز |
| Anti-Hallucination Guards | `universal-agent-roles.ts` | 🟢 متقدم فريد |
| Reflection Gate + HITL | `reflection-gate.ts` | 🟢 متقدم |
| Multi-LLM Circuit Breaker | `model-provider.ts` | 🟢 ممتاز |
| 3-Level Memory | `context-injector.ts` | 🟢 ممتاز |
| Pipeline Engine من DB | `pipeline-loader.ts` v2 | 🟢 يعمل |
| LangGraph 9 عقد | `graph.ts` | 🟢 متقدم |

### 1.2 الفجوات الداخلية الحقيقية ❌

| المشكلة | السبب | الأثر |
| :--- | :--- | :--- |
| التوجيه مُشفَّر في الكود | `routing-config.ts` ثوابت TypeScript | وكيل جديد = إعادة نشر |
| WorkflowBuilder منفصل عن Swarm | `graph.ts` ثابت Hardcoded | المصمم البصري لا يتحكم في السرب |
| لا Metadata Catalog مركزي | المعرفة موزعة في كود + DB | لا مصدر واحد لقدرات الوكيل |
| لا Agent Store | الوكلاء في DB بدون واجهة عرض | كل مستخدم يبدأ من الصفر |
| لا Maturity Model | لا تصنيف رسمي | المستخدم لا يعرف ما يتوقعه |
| لا Load Testing | لا قياس أداء | النشر في Production بدون ضمانات |
| لا Monitoring | لا تتبع Latency | الأخطاء تُكتشف من المستخدم |

---

## 2. تحليل الفجوات المُصحَّح

### 2.1 جدول المقارنة مع Swift (النهائي)

| المعيار | Zoon OS الحالية | Swift Studio | Zoon OS 3.0 |
| :--- | :---: | :---: | :---: |
| **DB-Driven Agents** | ✅ | ⚠️ | ✅ |
| **Anti-Hallucination** | ✅ | ❌ | ✅ |
| **Multi-LLM Fallback** | ✅ | ❌ | ✅ |
| **Reflection Gate** | ✅ | ❌ | ✅ |
| **سرعة بناء وكيل** | ❌ أيام | ✅ ساعات | ✅ 30-60 دقيقة |
| **Metadata Catalog** | ❌ موزع | ✅ مركزي | ✅ مركزي |
| **Agent Store** | ❌ | ✅ | ✅ |
| **Maturity Model** | ❌ | ✅ 5 مستويات | ✅ 5 مستويات |
| **HITL مرئي** | ❌ | ✅ | ✅ |
| **Cache Layer للـ Routing** | ❌ | غير معلوم | ✅ |
| **Load Testing** | ❌ | غير معلوم | ✅ |
| **Schema Validation** | ❌ | غير معلوم | ✅ |
| **Monitoring + Alerting** | ❌ | غير معلوم | ✅ |

---

## 3. البنية المعمارية المُحدَّثة

### 3.1 المبدأ الجوهري المُصحَّح

> [!IMPORTANT]
> **تصحيح حرج من v4.0:**  
> `WorkflowBuilder` لا يُولد `graph.ts` ديناميكياً — هذا **مستحيل تقنياً** مع LangGraph StateGraph.  
> الصواب: `WorkflowBuilder` يُولد `swarm_templates` في DB ← `task-decomposer.ts` يقرأها ← `graph.ts` يبقى ثابتاً إلى الأبد.

```mermaid
graph TD
    subgraph CORRECT["✅ المنهج الصحيح"]
        WB["WorkflowBuilder\n(ReactFlow Canvas)"]
        ST["swarm_templates\n(Supabase DB)"]
        TD["task-decomposer.ts\nيقرأ Template المناسب"]
        G["graph.ts\nثابت — LangGraph StateGraph"]
        
        WB -->|"يُولد JSON Template"| ST
        TD -->|"يقرأ من DB"| ST
        G -->|"يُشغّل"| TD
    end

    subgraph WRONG["❌ المنهج الخاطئ (تم إلغاؤه)"]
        WB2["WorkflowBuilder"]
        G2["graph.ts ديناميكي"]
        WB2 -->|"مستحيل مع LangGraph"| G2
    end

    style CORRECT fill:#1c4532,color:#fff
    style WRONG fill:#63171b,color:#fff
```

### 3.2 المعمارية الكاملة المُحدَّثة

```mermaid
graph TB
    subgraph UI["🖥️ Dual-Mode UI Layer"]
        AI_B["🤖 AI Builder\nLevel 1-3 فقط ⚠️"]
        WB["🎨 WorkflowBuilder\nيُولد swarm_templates"]
        AS["🏪 Agent Store"]
        RP["🎮 Routing Playground"]
        MON["📊 Monitoring Dashboard"]
    end

    subgraph CACHE["⚡ Cache Layer (جديد - ضروري)"]
        RC["RoutingRulesCache\nIn-Memory 5 دقائق TTL"]
        SC["SwarmTemplatesCache\nIn-Memory 5 دقائق TTL"]
        MC["MetadataCatalogCache\nIn-Memory 10 دقائق TTL"]
    end

    subgraph META["📚 Metadata Engine"]
        AMC["agent_metadata_catalog"]
        RR["routing_rules\n+ match_mode + weight"]
        ST["swarm_templates"]
        AV["agent_versions"]
    end

    subgraph ENGINE["🧠 Dynamic Swarm Engine"]
        ORC["Orchestrator\n← من Cache → DB"]
        UP["Unified Planner\n← Fast Path من Cache"]
        TD["Task Decomposer\n← swarm_templates من Cache"]
        UA["Universal Agent\n← Catalog من Cache"]
        RG["Reflection Gate + HITL"]
    end

    subgraph GUARDS["🛡️ Sovereign Guardrails"]
        RBG["Role-Based Guards\nمحافظ عليها 100%"]
        AH["Anti-Hallucination"]
        CB2["Circuit Breaker Gemini↔Groq"]
    end

    subgraph INFRA["🔧 Infrastructure"]
        LT["k6 Load Testing"]
        PR["Prometheus Metrics"]
        AL["Alerting Webhooks"]
    end

    UI --> CACHE
    CACHE --> META
    CACHE --> ENGINE
    ENGINE --> GUARDS
    INFRA -.->|"يراقب"| ENGINE

    style UI fill:#1c1c2e,color:#fff
    style CACHE fill:#2d6a4f,color:#fff
    style META fill:#16213e,color:#fff
    style ENGINE fill:#0f3460,color:#fff
    style GUARDS fill:#533483,color:#fff
    style INFRA fill:#3d405b,color:#fff
```

---

## 4. جداول DB المحدّثة والكاملة

### 4.1 `agent_metadata_catalog` (مُحدَّث)

```sql
CREATE TABLE agent_metadata_catalog (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- التعريف الأساسي
    agent_key            TEXT NOT NULL UNIQUE,
    display_name         TEXT NOT NULL,
    description          TEXT,
    
    -- الدور والنضج
    role                 TEXT NOT NULL CHECK (role IN (
        'data_fetcher', 'synthesizer', 'researcher',
        'executor', 'orchestrator', 'guardian'
    )),
    maturity_level       INTEGER DEFAULT 1 CHECK (maturity_level BETWEEN 1 AND 5),
    
    -- مصدر الإنشاء (جديد - لحل Conflict بين AI و Manual)
    source               TEXT DEFAULT 'manual' CHECK (source IN (
        'ai_generated', 'manual', 'template', 'hybrid'
    )),
    ai_generated_config  JSONB,   -- ما ولّده AI Builder
    manual_override      JSONB,   -- ما عدّله المهندس يدوياً
    -- القاعدة: manual_override || ai_generated_config = التكوين النهائي

    -- التوجيه
    routing_keywords     TEXT[] DEFAULT '{}',
    routing_threshold    FLOAT DEFAULT 0.70,
    
    -- الحوكمة
    allowed_tools        TEXT[] DEFAULT '{}',
    forbidden_tools      TEXT[] DEFAULT '{}',
    guardrail_rules      JSONB DEFAULT '{}',
    
    -- إعدادات النموذج
    default_model        TEXT DEFAULT 'gemini-flash',
    max_steps            INTEGER DEFAULT 5,
    
    -- Versioning
    current_version      INTEGER DEFAULT 1,
    
    -- Meta
    is_active            BOOLEAN DEFAULT TRUE,
    created_by           TEXT,
    template_id          UUID,
    created_at           TIMESTAMPTZ DEFAULT NOW(),
    updated_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_catalog_keywords  ON agent_metadata_catalog USING GIN(routing_keywords);
CREATE INDEX idx_catalog_role      ON agent_metadata_catalog(role, is_active);
CREATE INDEX idx_catalog_maturity  ON agent_metadata_catalog(maturity_level) WHERE is_active = TRUE;
```

---

### 4.2 `routing_rules` (مُحدَّث بـ match_mode + weight)

```sql
CREATE TABLE routing_rules (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name           TEXT NOT NULL,
    
    rule_type      TEXT NOT NULL CHECK (rule_type IN (
        'keyword', 'pattern', 'threshold',
        'swarm_limit', 'fast_path', 'semantic'
    )),
    
    agent_key      TEXT REFERENCES agent_metadata_catalog(agent_key) ON DELETE CASCADE,
    keywords       TEXT[] DEFAULT '{}',
    
    -- جديد: كيف تُطابق الكلمات؟
    match_mode     TEXT DEFAULT 'any' CHECK (match_mode IN (
        'any',    -- يكفي keyword واحد ← الافتراضي
        'all',    -- يجب أن تتطابق كلها ← للحالات الدقيقة
        'exact',  -- الجملة كاملة ← للأوامر المحددة
        'min_2'   -- يجب 2 على الأقل ← للتحقق من النية
    )),
    
    -- جديد: وزن القاعدة في قرار التوجيه النهائي
    weight         FLOAT DEFAULT 1.0,
    -- مثال: 'مشتريات' weight=1.5 يتفوق على 'شراء' weight=0.8

    regex_pattern  TEXT,
    threshold      FLOAT,
    config         JSONB DEFAULT '{}',
    is_active      BOOLEAN DEFAULT TRUE,
    priority       INT DEFAULT 0,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_routing_agent  ON routing_rules(agent_key) WHERE is_active = TRUE;
CREATE INDEX idx_routing_type   ON routing_rules(rule_type, priority DESC) WHERE is_active = TRUE;
```

---

### 4.3 `swarm_templates` (مُحدَّث)

```sql
CREATE TABLE swarm_templates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    description         TEXT,
    
    trigger_keywords    TEXT[] DEFAULT '{}',
    trigger_patterns    TEXT[] DEFAULT '{}',
    
    is_hybrid           BOOLEAN DEFAULT FALSE,
    
    -- تعريف الوكلاء + ترتيبهم في DAG
    agents              JSONB NOT NULL DEFAULT '[]',
    -- مثال:
    -- [
    --   {"key": "researcher", "level": 0, "required": true},
    --   {"key": "accounting", "level": 0, "required": false},
    --   {"key": "reports",    "level": 1, "depends_on": ["researcher", "accounting"]}
    -- ]
    
    execution_strategy  TEXT DEFAULT 'auto' CHECK (execution_strategy IN (
        'parallel', 'sequential', 'auto', 'adaptive'
    )),
    max_agents          INT DEFAULT 3,
    cost_tier           TEXT DEFAULT 'balanced' CHECK (cost_tier IN (
        'cheap', 'balanced', 'premium'
    )),
    
    -- مصدر الإنشاء
    created_by          TEXT DEFAULT 'manual' CHECK (created_by IN (
        'manual', 'workflow_builder', 'ai_builder', 'system'
    )),
    
    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMPTZ DEFAULT NOW()
);
```

---

### 4.4 `agent_versions` (جديد — للتراجع عن التغييرات)

```sql
CREATE TABLE agent_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_key       TEXT REFERENCES agent_metadata_catalog(agent_key) ON DELETE CASCADE,
    
    version_number  INT NOT NULL,
    
    -- نسخة كاملة من تكوين الوكيل عند هذا الإصدار
    config_snapshot JSONB NOT NULL,
    
    -- ما الذي تغير؟
    change_summary  TEXT,        -- "تعديل SOP + إضافة keyword مشتريات"
    change_type     TEXT CHECK (change_type IN (
        'initial', 'sop_update', 'keywords_update',
        'tools_update', 'guardrails_update', 'full_update', 'rollback'
    )),
    
    -- من فعل التغيير؟
    changed_by      TEXT,        -- 'ai_builder' | userId | 'system'
    change_source   TEXT CHECK (change_source IN ('ai_generated', 'manual', 'template')),
    
    -- حالة النشر
    deployed_at     TIMESTAMPTZ DEFAULT NOW(),
    rolled_back_at  TIMESTAMPTZ,          -- NULL = نشطة، وقت = متراجع عنها
    is_current      BOOLEAN DEFAULT FALSE  -- الإصدار الحالي المُطبَّق
);

CREATE INDEX idx_versions_agent   ON agent_versions(agent_key, version_number DESC);
CREATE INDEX idx_versions_current ON agent_versions(agent_key) WHERE is_current = TRUE;

-- Trigger: عند أي تعديل على agent_metadata_catalog → أنشئ version جديد
CREATE OR REPLACE FUNCTION create_agent_version()
RETURNS TRIGGER AS $$
BEGIN
    -- أوقف current على الإصدار القديم
    UPDATE agent_versions
    SET is_current = FALSE
    WHERE agent_key = NEW.agent_key AND is_current = TRUE;
    
    -- أنشئ إصدار جديد
    INSERT INTO agent_versions (agent_key, version_number, config_snapshot, is_current)
    VALUES (
        NEW.agent_key,
        COALESCE((SELECT MAX(version_number) FROM agent_versions WHERE agent_key = NEW.agent_key), 0) + 1,
        row_to_json(NEW)::jsonb,
        TRUE
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_agent_updated
AFTER UPDATE ON agent_metadata_catalog
FOR EACH ROW EXECUTE FUNCTION create_agent_version();
```

---

### 4.5 `routing_decisions` (للتعلم + Audit Trail)

```sql
CREATE TABLE routing_decisions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id        TEXT NOT NULL,
    user_input        TEXT NOT NULL,
    
    selected_strategy TEXT NOT NULL,
    primary_agent     TEXT,
    confidence        FLOAT NOT NULL,
    reasoning         TEXT,
    
    -- من أين جاء القرار؟
    decision_source   TEXT NOT NULL CHECK (decision_source IN (
        'fast_path', 'cache_hit', 'db_rules', 'llm_router', 'fallback_hardcoded'
    )),
    
    -- أداء
    latency_ms        INT,
    cache_hit         BOOLEAN DEFAULT FALSE,
    
    -- النتيجة
    swarm_template_id UUID REFERENCES swarm_templates(id),
    was_successful    BOOLEAN,
    user_feedback     TEXT,  -- 'correct' | 'wrong' | null
    
    created_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_decisions_session ON routing_decisions(session_id);
CREATE INDEX idx_decisions_created ON routing_decisions(created_at DESC);
CREATE INDEX idx_decisions_success ON routing_decisions(was_successful, primary_agent);
```

---

## 5. Cache Layer — ضرورة لا ترف

> [!WARNING]
> **بدون Cache Layer:** كل طلب يُضيف 50-100ms من قراءة Supabase للـ routing rules.  
> **مع Cache Layer:** القراءة من الذاكرة في < 1ms.

### 5.1 تنفيذ `RoutingRulesCache`

```typescript
// src/core/config/routing-cache.ts

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  hitCount: number;
}

class ZoonCache {
  private store = new Map<string, CacheEntry<any>>();
  
  async get<T>(
    key: string, 
    loader: () => Promise<T>,
    ttlSeconds: number = 300  // افتراضي: 5 دقائق
  ): Promise<T> {
    const cached = this.store.get(key);
    
    if (cached && Date.now() < cached.expiresAt) {
      cached.hitCount++;
      return cached.data as T;
    }
    
    const data = await loader();
    this.store.set(key, {
      data,
      expiresAt: Date.now() + (ttlSeconds * 1000),
      hitCount: 0
    });
    return data;
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  invalidatePattern(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  getStats() {
    const stats: Record<string, number> = {};
    this.store.forEach((entry, key) => {
      stats[key] = entry.hitCount;
    });
    return stats;
  }
}

// Singleton — مشترك عبر كل العقد
export const zoonCache = new ZoonCache();
```

### 5.2 استخدام الـ Cache في `orchestrator.ts`

```typescript
// src/core/swarm/nodes/orchestrator.ts

import { zoonCache } from '../../config/routing-cache';
import { HARDCODED_FALLBACK_RULES } from '../../config/routing-fallback'; // ضروري

async function loadRoutingRules() {
  return zoonCache.get(
    'routing_rules:all',
    async () => {
      const { data, error } = await supabase
        .from('routing_rules')
        .select('agent_key, keywords, match_mode, weight, rule_type')
        .eq('is_active', true)
        .order('weight', { ascending: false });
      
      if (error || !data?.length) {
        // ⚠️ Fallback إلى القواعد الثابتة إذا DB فارغة
        logger.warn('[Orchestrator] DB routing_rules فارغة — استخدام Fallback الثابت');
        return HARDCODED_FALLBACK_RULES;
      }
      return data;
    },
    300 // TTL: 5 دقائق
  );
}

// الـ Fallback الثابت (يجب أن يظل موجوداً دائماً)
// src/core/config/routing-fallback.ts
export const HARDCODED_FALLBACK_RULES = [
  { agent_key: 'accounting',  keywords: ['مالي','مبيعات','حسابات'], weight: 1.0, match_mode: 'any' },
  { agent_key: 'researcher',  keywords: ['بحث','انترنت','سوق'],      weight: 1.0, match_mode: 'any' },
  { agent_key: 'reports',     keywords: ['تقرير','تحليل','ملخص'],    weight: 1.0, match_mode: 'any' },
  { agent_key: 'inventory',   keywords: ['مخزون','مستودع','بضاعة'],  weight: 1.0, match_mode: 'any' },
  { agent_key: 'purchasing',  keywords: ['مشتريات','موردون','شراء'],  weight: 1.0, match_mode: 'any' },
];
```

### 5.3 آلية `match_mode` في التوجيه

```typescript
// src/core/config/routing-engine.ts

function matchKeywords(
  userInput: string,
  rule: { keywords: string[]; match_mode: string; weight: number }
): number {
  const normalizedInput = userInput.toLowerCase();
  const matches = rule.keywords.filter(kw => 
    normalizedInput.includes(kw.toLowerCase())
  );

  switch (rule.match_mode) {
    case 'any':
      return matches.length > 0 ? rule.weight : 0;
    case 'all':
      return matches.length === rule.keywords.length ? rule.weight : 0;
    case 'min_2':
      return matches.length >= 2 ? rule.weight : 0;
    case 'exact':
      return rule.keywords.some(kw => normalizedInput === kw.toLowerCase())
        ? rule.weight * 2  // bonus للـ exact match
        : 0;
    default:
      return matches.length > 0 ? rule.weight : 0;
  }
}
```

---

## 6. AI Builder المُقيَّد (Level 1-3 فقط)

> [!IMPORTANT]
> **تصحيح من v4.0:** AI Builder يبني Level 1-3 فقط.  
> Level 4-5 يتطلب مهندساً — الـ Swarm المعقد والـ Autonomous Reasoning لا يُولَّدان تلقائياً.

### 6.1 حدود AI Builder الواضحة

```
✅ يبني AI Builder:
  • Level 1: وكيل Q&A بسيط (SOP + keywords فقط)
  • Level 2: وكيل يقرأ من DB (data_fetcher + get_real_data)
  • Level 3: وكيل يقرأ ويكتب (بعد Human Approval)

❌ لا يبنيه AI Builder:
  • Level 4: Swarm Orchestrator (يحتاج تصميم DAG + WorkflowBuilder)
  • Level 5: Sovereign Autonomous (يحتاج 1000+ تشغيل + تعلم ذاتي)
```

### 6.2 Schema Validation بـ Zod (إلزامي)

```typescript
// src/core/ai-builder/schema-validator.ts
import { z } from 'zod';

const AgentConfigSchema = z.object({
  agent_key: z.string()
    .min(3, 'المفتاح قصير جداً')
    .max(50, 'المفتاح طويل جداً')
    .regex(/^[a-z_]+$/, 'snake_case فقط — لا مسافات لا أرقام'),
  
  display_name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  
  role: z.enum([
    'data_fetcher', 'synthesizer', 'researcher',
    'executor', 'orchestrator', 'guardian'
  ]),
  
  // ⚠️ AI Builder لا يبني أكثر من Level 3
  maturity_level: z.number().int().min(1).max(3, 
    'AI Builder يبني Level 1-3 فقط. Level 4-5 يتطلب مهندساً.'
  ),
  
  routing_keywords: z.array(z.string().min(2)).min(1).max(20),
  
  allowed_tools: z.array(z.string()),
  forbidden_tools: z.array(z.string()),
  
  sop: z.string()
    .min(50, 'SOP قصير جداً — يجب أن يكون وصفاً كاملاً')
    .max(5000),
  
  source: z.literal('ai_generated'),
});

type AgentConfig = z.infer<typeof AgentConfigSchema>;

// تحقق من Guardrails
function validateGuardrails(config: AgentConfig): void {
  const violations: string[] = [];

  if (config.role === 'data_fetcher' && config.allowed_tools.includes('web_search'))
    violations.push('data_fetcher لا يسمح له بـ web_search');
  
  if (config.role === 'researcher' && config.allowed_tools.includes('get_real_data'))
    violations.push('researcher لا يصل للبيانات الداخلية');
  
  if (config.role === 'synthesizer' && 
      !config.allowed_tools.some(t => ['text_report', 'pdf_generator', 'native_chart'].includes(t)))
    violations.push('synthesizer يجب أن يملك أداة مخرجات (text_report أو pdf_generator)');

  if (violations.length > 0)
    throw new Error(`انتهاك Guardrails:\n${violations.join('\n')}`);
}

// الدالة النهائية للحفظ الآمن
export async function validateAndSave(rawConfig: unknown): Promise<AgentConfig> {
  // 1. التحقق من Schema
  const parsed = AgentConfigSchema.parse(rawConfig);
  
  // 2. التحقق من Guardrails
  validateGuardrails(parsed);
  
  // 3. التحقق من عدم تكرار agent_key
  const { data: existing } = await supabase
    .from('agent_metadata_catalog')
    .select('agent_key')
    .eq('agent_key', parsed.agent_key)
    .single();
  
  if (existing) throw new Error(`agent_key "${parsed.agent_key}" موجود مسبقاً`);
  
  // 4. الحفظ الآمن
  await supabase.from('agent_metadata_catalog').insert({
    ...parsed,
    ai_generated_config: parsed,  // حفظ النسخة الأصلية
    source: 'ai_generated'
  });

  // 5. إبطال الـ Cache
  zoonCache.invalidate('metadata_catalog:all');
  
  return parsed;
}
```

---

## 7. نموذج التكلفة مع النمو

> [!WARNING]
> **تصحيح مهم من v4.0:** Groq Free Tier مؤقت ويتغير. خطط على أساس Paid Plans دائماً.

### 7.1 تكلفة التشغيل الشهري (3 سيناريوهات)

| المكوّن | 1K طلب/يوم | 5K طلب/يوم | 10K طلب/يوم |
| :--- | :--- | :--- | :--- |
| **Gemini Flash** ($0.075/M token) | ~$80 | ~$350 | ~$700 |
| **Groq** (Paid: ~$0.05/M token) | ~$30 | ~$120 | ~$240 |
| **Tavily Search** (Pro: $50 flat) | $50 | $200 | $400 |
| **Supabase Pro** | $25 | $25 | $100 |
| **Monitoring (Grafana Cloud)** | $0 (Free) | $20 | $50 |
| **Buffer للـ Spikes (20%)** | ~$37 | ~$143 | ~$298 |
| **─────── الإجمالي ───────** | **~$222/شهر** | **~$858/شهر** | **~$1,788/شهر** |

### 7.2 استراتيجية التكلفة

```
التوصية:
• الآن (Phase A): خطط على $250/شهر
• عند 5K طلب/يوم: راجع وقيّم ($900/شهر)
• عند 10K طلب/يوم: تفاوض Enterprise ($1,500-2,000/شهر)

توفير التكلفة:
• استخدام Gemini Flash (الأرخص) للمهام البسيطة
• Groq لـ Fallback + الطلبات السريعة
• Cache Layer يقلل API calls بـ 40-60%
• Direct Calculator للحسابات (لا LLM إطلاقاً)
```

---

## 8. Load Testing + Monitoring

### 8.1 Load Testing Plan (k6)

```javascript
// tests/load/k6-load-test.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

export const options = {
  stages: [
    { duration: '2m',  target: 10 },  // رفع تدريجي لـ 10 مستخدمين
    { duration: '5m',  target: 50 },  // استقرار على 50 مستخدم
    { duration: '2m',  target: 100 }, // ذروة الحمل
    { duration: '2m',  target: 0 },   // تهبيط
  ],
  thresholds: {
    http_req_duration: ['p(95)<15000'],  // 95% أقل من 15 ثانية
    http_req_failed:   ['rate<0.01'],    // أقل من 1% فشل
    errors:            ['rate<0.05'],    // أقل من 5% أخطاء منطقية
  },
};

const TEST_CASES = [
  'تقرير عن المبيعات الشهرية',
  'كم عدد الطلبات المعلقة؟',
  'أريد مقارنة مخزون الخردة بالسوق',  // Hybrid Swarm
  'ما آخر أسعار النفط؟',               // Researcher
  '25 × 4 + 100',                       // Direct Calculator
];

export default function () {
  const msg = TEST_CASES[Math.floor(Math.random() * TEST_CASES.length)];
  
  const res = http.post(
    'http://localhost:3000/api/zoon',
    JSON.stringify({ message: msg, userId: 'load-test-user' }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '20s' }
  );

  const success = check(res, {
    'status is 200':         (r) => r.status === 200,
    'has response':          (r) => r.body.length > 0,
    'not error response':    (r) => !r.body.includes('"error"'),
    'latency < 15s':         (r) => r.timings.duration < 15000,
  });

  errorRate.add(!success);
  sleep(1);
}
```

**تشغيل الاختبار:**
```bash
# تثبيت k6
winget install k6 --id k6.k6

# تشغيل اختبار خفيف (للتطوير)
k6 run --vus 5 --duration 30s tests/load/k6-load-test.js

# اختبار كامل قبل النشر
k6 run tests/load/k6-load-test.js

# الهدف: p95 < 15s, error rate < 1%
```

### 8.2 Monitoring Stack

```typescript
// src/core/monitoring/metrics.ts

interface RequestMetric {
  sessionId: string;
  agentKey: string;
  strategy: string;
  durationMs: number;
  success: boolean;
  cacheHit: boolean;
  llmTokens?: number;
  timestamp: string;
}

class ZoonMetrics {
  private readonly ALERT_THRESHOLD_MS = 15000;
  private readonly ALERT_WEBHOOK = process.env.ALERT_WEBHOOK_URL;

  // تسجيل كل طلب
  record(metric: RequestMetric): void {
    // 1. Console Log منظم (للـ Grafana Loki / CloudWatch)
    console.log(JSON.stringify({
      type: 'REQUEST_METRIC',
      ...metric
    }));

    // 2. تنبيه إذا تجاوز الحد
    if (metric.durationMs > this.ALERT_THRESHOLD_MS) {
      this.alert(`⚠️ طلب بطيء: ${metric.durationMs}ms | Agent: ${metric.agentKey}`);
    }

    // 3. حفظ في routing_decisions للتحليل
    this.saveToDb(metric).catch(console.error);
  }

  private async alert(message: string): Promise<void> {
    if (!this.ALERT_WEBHOOK) return;
    await fetch(this.ALERT_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message })
    });
  }

  private async saveToDb(metric: RequestMetric): Promise<void> {
    await supabase.from('routing_decisions').insert({
      session_id:     metric.sessionId,
      user_input:     '',  // لا تحفظ النص الكامل للخصوصية
      selected_strategy: metric.strategy,
      primary_agent:  metric.agentKey,
      confidence:     1.0,
      latency_ms:     metric.durationMs,
      cache_hit:      metric.cacheHit,
      was_successful: metric.success,
      decision_source: metric.cacheHit ? 'cache_hit' : 'db_rules'
    });
  }
}

export const zoonMetrics = new ZoonMetrics();
```

**استخدام في `graph.ts`:**
```typescript
// في بداية ونهاية كل طلب
const startTime = Date.now();
const result = await swarmGraph.invoke(initialState);
zoonMetrics.record({
  sessionId: state.sessionId,
  agentKey:  state.intent || 'unknown',
  strategy:  state.planType || 'unknown',
  durationMs: Date.now() - startTime,
  success:   !result.error,
  cacheHit:  state.routingCacheHit || false,
  timestamp: new Date().toISOString()
});
```

---

## 9. خارطة الطريق التنفيذية المُصحَّحة

### 9.1 الجدول الزمني الواقعي

```mermaid
gantt
    title Zoon OS 3.0 — خارطة الطريق المُصحَّحة
    dateFormat YYYY-MM-DD
    
    section 🔴 المرحلة 1: الأساس (3 أسابيع)
    إنشاء جداول DB (4 جداول)             :crit, a1, 2026-08-11, 3d
    Seed Data من الوكلاء الحاليين         :a2, after a1, 1d
    Cache Layer (ZoonCache)               :crit, a3, after a1, 2d
    Fallback Rules في الكود               :crit, a4, after a3, 1d
    تحديث Orchestrator لقراءة Catalog     :a5, after a4, 3d
    تحديث UnifiedPlanner لقراءة Rules     :a6, after a5, 3d
    تحديث TaskDecomposer لقراءة Templates :crit, a7, after a6, 4d
    Routing Playground UI                 :a8, after a7, 3d
    
    section 🟡 المرحلة 2: البناء (3 أسابيع)
    Approval Node في WorkflowBuilder      :b1, 2026-09-01, 3d
    ربط WorkflowBuilder بـ swarm_templates:b2, after b1, 4d
    ربط tool_routing_rules بـ buildSOP()  :b3, after b1, 2d
    Agent Store UI                        :b4, after b2, 4d
    Maturity Badge في الواجهة             :b5, after b4, 2d
    
    section 🟢 المرحلة 3: التميز (4 أسابيع)
    Schema Validator (Zod)                :c1, 2026-09-22, 2d
    AI Agent Builder Conversational       :c2, after c1, 7d
    k6 Load Testing Setup                 :c3, after c1, 3d
    Monitoring Stack (ZoonMetrics)        :c4, after c3, 3d
    Alert Webhooks (Slack/Email)          :c5, after c4, 2d
    Template Export/Import                :c6, after c2, 4d
    agent_versions Trigger + UI           :c7, after c6, 3d
```

### 9.2 قائمة المهام المرتبة (الأولوية القصوى أولاً)

| # | المهمة | الملفات المتأثرة | الزمن | الأولوية |
| :--- | :--- | :--- | :--- | :--- |
| 1 | إنشاء 4 جداول DB في Supabase | — | 3 أيام | 🔴 عاجل |
| 2 | Seed Data من الوكلاء الحاليين | SQL Migration | 1 يوم | 🔴 عاجل |
| 3 | **Cache Layer** `ZoonCache` | `routing-cache.ts` (جديد) | 2 يوم | 🔴 عاجل |
| 4 | **Fallback Rules** في الكود | `routing-fallback.ts` (جديد) | 1 يوم | 🔴 عاجل |
| 5 | تحديث `orchestrator.ts` | `nodes/orchestrator.ts` | 3 أيام | 🔴 عاجل |
| 6 | تحديث `unified-planner.ts` | `nodes/unified-planner.ts` | 3 أيام | 🔴 عاجل |
| 7 | تحديث `task-decomposer.ts` | `nodes/task-decomposer.ts` | 4 أيام | 🔴 عاجل |
| 8 | Routing Playground UI | `app/admin/routing/` | 3 أيام | 🟡 مهم |
| 9 | Approval Node في WorkflowBuilder | `WorkflowBuilder.tsx` | 3 أيام | 🟡 مهم |
| 10 | ربط WB بـ `swarm_templates` | `WorkflowBuilder.tsx` + API | 4 أيام | 🟡 مهم |
| 11 | Agent Store UI | `AgentStore.tsx` + API | 4 أيام | 🟡 مهم |
| 12 | Schema Validator (Zod) | `ai-builder/schema-validator.ts` | 2 يوم | 🟡 مهم |
| 13 | AI Builder Conversational | `AgentBuilderChat.tsx` + API | 7 أيام | 🟢 تحسين |
| 14 | k6 Load Testing | `tests/load/` | 3 أيام | 🟢 تحسين |
| 15 | Monitoring Stack | `core/monitoring/metrics.ts` | 3 أيام | 🟢 تحسين |
| 16 | `agent_versions` Trigger + Rollback UI | DB + `AgentVersions.tsx` | 3 أيام | 🟢 تحسين |

### 9.3 مقاييس النجاح

| المقياس | الهدف | الأداة |
| :--- | :--- | :--- |
| Latency p95 | < 15s | k6 + ZoonMetrics |
| Error Rate | < 1% | k6 |
| Cache Hit Rate | > 70% | ZoonCache.getStats() |
| Routing Accuracy | > 90% | routing_decisions.was_successful |
| Agent Build Time | < 60 دقيقة (Level 1-2) | Manual Measurement |
| DB Query Time | < 50ms | Supabase Dashboard |

---

## 10. الملخص التنفيذي

```
Zoon OS 3.0 = 

  [حافظ عليه بالكامل]
  ✅ LangGraph 9 عقد (graph.ts ثابت إلى الأبد)
  ✅ Anti-Hallucination Guards (ميزتك الفريدة)
  ✅ Multi-LLM Circuit Breaker
  ✅ Reflection Gate + Conflict Resolver

  [أضفه في المرحلة 1]
  🔴 Cache Layer → أمام كل قراءة DB
  🔴 Fallback Rules في الكود → إذا DB فارغة
  🔴 agent_metadata_catalog → كتالوج موحد
  🔴 routing_rules + match_mode + weight → توجيه دقيق
  🔴 swarm_templates → WorkflowBuilder يُولدها, TaskDecomposer يقرأها
  🔴 agent_versions → تراجع آمن

  [أضفه في المرحلة 2]
  🟡 Approval Node في WorkflowBuilder
  🟡 ربط WorkflowBuilder بـ swarm_templates فعلياً
  🟡 Agent Store UI

  [أضفه في المرحلة 3]
  🟢 AI Builder (Level 1-3) + Zod Validation
  🟢 k6 Load Testing
  🟢 ZoonMetrics + Alerting

  [لا تبنيه أبداً تلقائياً]
  ❌ WorkflowBuilder يُولد graph.ts ديناميكي — مستحيل
  ❌ AI Builder يبني Level 4-5 — يحتاج مهندساً
```

---

> **تنبيه هام:** هذا التقرير (v5.0) هو المرجع المعتمد للتطوير. أي قرار خارج هذا التقرير يجب مناقشته وتوثيقه قبل التنفيذ.

**الإصدار:** 5.0 (بعد المراجعة التقنية الكاملة) | **10 أغسطس 2026**
