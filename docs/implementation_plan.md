# 📋 خطة التنفيذ — Zoon OS 3.0 (v2.0 محدّث)
## بعد جلسة المراجعة التقنية الكاملة

> **الإصدار:** v2.0 — يتضمن كل التحديثات من النقاشات التقنية  
> **تاريخ الإنشاء:** 10 أغسطس 2026  
> **الزمن الإجمالي:** ~12 أسبوع (4 مراحل / 24 مهمة)

---

## ⚠️ القرارات النهائية المُعتمَدة

> [!IMPORTANT]
> هذه القرارات نهائية بعد النقاش التقني — أي تغيير يحتاج اجتماعاً جديداً.

| القرار | الاختيار النهائي | السبب |
| :--- | :--- | :--- |
| `graph.ts` | **ثابت إلى الأبد** | LangGraph StateGraph لا يُولَّد ديناميكياً |
| WorkflowBuilder | **وضعان: بسيط + متقدم** | تبسيط كامل يُفقد ميزة DAG المعقد |
| AI Builder | **Level 1-3 فقط** | Level 4-5 يحتاج مهندساً |
| Cache Layer | **In-Memory + متغير بيئي TTL** | Redis في المرحلة 4 عند الحاجة |
| Execution Trace | **Polling في المرحلة 1.7 → SSE في المرحلة 2** | الأسرع إلى القيمة |
| Fast Path vs Template | **Fast Path للجمل ≤3 كلمات → Template → LLM** | تجنب تعارض Fast Path مع Templates |
| Hard Guard | **طبقتان: Zod + Runtime في universal-agent.ts** | طبقة Zod وحدها غير كافية |
| Test Agent | **إلزامي قبل النشر** | وكيل غير مختبر في Production خطير |

---

## 🗄️ SQL Migration الكامل — تُنفذه في Supabase الآن

```sql
-- ═══════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — SQL Migration v3
-- تُنفَّذ يدوياً في Supabase SQL Editor
-- تاريخ: 10 أغسطس 2026
-- ═══════════════════════════════════════════════════════════════

-- ═══════════════════════════════════
-- الجدول 1: agent_metadata_catalog
-- كتالوج موحد لكل وكلاء النظام
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS agent_metadata_catalog (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- التعريف الأساسي
    agent_key            TEXT NOT NULL UNIQUE,
    display_name         TEXT NOT NULL,
    description          TEXT,

    -- الشخصية المرئية (مستوحاة من Swift)
    avatar_url           TEXT,                    -- رابط صورة الوكيل
    avatar_emoji         TEXT DEFAULT '🤖',       -- إيموجي احتياطي
    agent_color          TEXT DEFAULT '#6366f1',  -- لون مميز للبطاقة

    -- الحالة والنشر
    status               TEXT DEFAULT 'draft' CHECK (status IN (
        'active',    -- منشور ويعمل
        'draft',     -- قيد التطوير
        'testing',   -- في وضع الاختبار
        'archived'   -- متوقف
    )),
    version_major        INTEGER DEFAULT 1,
    version_minor        INTEGER DEFAULT 0,
    -- version_badge: v{version_major}.{version_minor}

    -- الدور والنضج
    role                 TEXT NOT NULL CHECK (role IN (
        'data_fetcher',   -- يجلب بيانات فقط — لا يكتب
        'synthesizer',    -- يحلل ويكتب تقارير
        'researcher',     -- بحث خارجي
        'executor',       -- ينفذ أفعالاً في DB
        'orchestrator',   -- يُنسق وكلاء
        'guardian',       -- يراقب ويُقيّم
        'system'          -- وكيل نظام دائم (مثل الدليل)
    )),
    maturity_level       INTEGER DEFAULT 1 CHECK (maturity_level BETWEEN 1 AND 5),

    -- مصدر الإنشاء
    source               TEXT DEFAULT 'manual' CHECK (source IN (
        'ai_generated', 'manual', 'template', 'hybrid'
    )),
    ai_generated_config  JSONB,   -- ما ولّده AI Builder الأصلي
    manual_override      JSONB,   -- تعديلات يدوية — تأخذ الأولوية

    -- التوجيه
    routing_keywords     TEXT[] DEFAULT '{}',
    routing_threshold    FLOAT DEFAULT 0.70,

    -- الحوكمة (Hard + Soft)
    allowed_tools        TEXT[] DEFAULT '{}',
    forbidden_tools      TEXT[] DEFAULT '{}',
    guardrail_rules      JSONB DEFAULT '{}',

    -- نموذج LLM
    default_model        TEXT DEFAULT 'gemini-flash',
    max_steps            INTEGER DEFAULT 5,

    -- إعدادات العرض
    is_system_agent      BOOLEAN DEFAULT FALSE,   -- يعمل دائماً (مثل System Agent)
    show_in_store        BOOLEAN DEFAULT TRUE,    -- يظهر في Agent Store
    category             TEXT,                    -- 'procurement', 'sales', 'inventory'

    -- Versioning
    current_version      INTEGER DEFAULT 1,

    -- Meta
    is_active            BOOLEAN DEFAULT TRUE,
    created_by           TEXT,
    template_id          UUID,
    created_at           TIMESTAMPTZ DEFAULT NOW(),
    updated_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_catalog_keywords  ON agent_metadata_catalog USING GIN(routing_keywords);
CREATE INDEX IF NOT EXISTS idx_catalog_role      ON agent_metadata_catalog(role, is_active);
CREATE INDEX IF NOT EXISTS idx_catalog_status    ON agent_metadata_catalog(status) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_catalog_category  ON agent_metadata_catalog(category) WHERE show_in_store = TRUE;

-- ═══════════════════════════════════
-- الجدول 2: routing_rules
-- قواعد التوجيه الديناميكية
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS routing_rules (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name           TEXT NOT NULL,

    rule_type      TEXT NOT NULL CHECK (rule_type IN (
        'keyword', 'pattern', 'threshold',
        'swarm_limit', 'fast_path', 'semantic'
    )),

    agent_key      TEXT REFERENCES agent_metadata_catalog(agent_key) ON DELETE CASCADE,
    keywords       TEXT[] DEFAULT '{}',

    -- كيف تُطابق الكلمات؟
    match_mode     TEXT DEFAULT 'any' CHECK (match_mode IN (
        'any',    -- يكفي keyword واحد
        'all',    -- يجب أن تتطابق كلها
        'exact',  -- الجملة كاملة
        'min_2'   -- يجب 2 على الأقل
    )),

    -- وزن القاعدة في قرار التوجيه
    weight         FLOAT DEFAULT 1.0,

    regex_pattern  TEXT,
    threshold      FLOAT,
    config         JSONB DEFAULT '{}',
    is_active      BOOLEAN DEFAULT TRUE,
    priority       INT DEFAULT 0,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routing_agent    ON routing_rules(agent_key) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_routing_priority ON routing_rules(rule_type, priority DESC) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_routing_keywords ON routing_rules USING GIN(keywords);

-- ═══════════════════════════════════
-- الجدول 3: swarm_templates
-- قوالب السرب — WorkflowBuilder يُولدها
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS swarm_templates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    description         TEXT,

    -- التوجيه للـ Template
    trigger_keywords    TEXT[] DEFAULT '{}',
    trigger_patterns    TEXT[] DEFAULT '{}',
    min_word_count      INTEGER DEFAULT 3,   -- لا يُفعَّل للجمل القصيرة جداً

    is_hybrid           BOOLEAN DEFAULT FALSE,

    -- تعريف الوكلاء في DAG
    agents              JSONB NOT NULL DEFAULT '[]',
    -- [
    --   {"key":"purchasing","level":0,"required":true,"role_in_swarm":"data_provider"},
    --   {"key":"researcher","level":0,"required":false,"role_in_swarm":"external_data"},
    --   {"key":"reports","level":1,"depends_on":["purchasing"],"role_in_swarm":"synthesizer"}
    -- ]

    execution_strategy  TEXT DEFAULT 'auto' CHECK (execution_strategy IN (
        'parallel', 'sequential', 'auto', 'adaptive'
    )),
    max_agents          INT DEFAULT 3,
    cost_tier           TEXT DEFAULT 'balanced' CHECK (cost_tier IN (
        'cheap', 'balanced', 'premium'
    )),
    estimated_duration_s INTEGER,  -- تقدير مدة التنفيذ بالثواني

    -- مصدر الإنشاء
    created_by          TEXT DEFAULT 'manual' CHECK (created_by IN (
        'manual', 'workflow_builder', 'ai_builder', 'system'
    )),

    -- إحصاءات الاستخدام
    usage_count         INTEGER DEFAULT 0,
    success_count       INTEGER DEFAULT 0,
    avg_duration_ms     INTEGER DEFAULT 0,

    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_templates_keywords ON swarm_templates USING GIN(trigger_keywords);
CREATE INDEX IF NOT EXISTS idx_templates_active   ON swarm_templates(is_active, usage_count DESC);

-- ═══════════════════════════════════
-- الجدول 4: agent_versions
-- تاريخ كل تعديل على الوكيل
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS agent_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_key       TEXT REFERENCES agent_metadata_catalog(agent_key) ON DELETE CASCADE,
    version_number  INT NOT NULL,
    config_snapshot JSONB NOT NULL,   -- نسخة كاملة من التكوين
    change_summary  TEXT,
    change_type     TEXT CHECK (change_type IN (
        'initial', 'sop_update', 'keywords_update',
        'tools_update', 'guardrails_update',
        'status_change', 'full_update', 'rollback'
    )),
    changed_by      TEXT,
    change_source   TEXT CHECK (change_source IN ('ai_generated', 'manual', 'template')),
    deployed_at     TIMESTAMPTZ DEFAULT NOW(),
    rolled_back_at  TIMESTAMPTZ,
    is_current      BOOLEAN DEFAULT FALSE,

    UNIQUE(agent_key, version_number)
);

CREATE INDEX IF NOT EXISTS idx_versions_agent   ON agent_versions(agent_key, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_versions_current ON agent_versions(agent_key) WHERE is_current = TRUE;

-- Trigger: ينشئ version عند أي تعديل على الوكيل
CREATE OR REPLACE FUNCTION create_agent_version()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE agent_versions SET is_current = FALSE
    WHERE agent_key = NEW.agent_key AND is_current = TRUE;

    INSERT INTO agent_versions (
        agent_key, version_number, config_snapshot,
        change_type, changed_by, is_current
    ) VALUES (
        NEW.agent_key,
        COALESCE((
            SELECT MAX(version_number) FROM agent_versions
            WHERE agent_key = NEW.agent_key
        ), 0) + 1,
        row_to_json(NEW)::jsonb,
        'full_update',
        COALESCE(NEW.created_by, 'system'),
        TRUE
    );

    NEW.current_version := COALESCE((
        SELECT MAX(version_number) FROM agent_versions
        WHERE agent_key = NEW.agent_key
    ), 1);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_agent_updated
AFTER UPDATE ON agent_metadata_catalog
FOR EACH ROW
WHEN (OLD.* IS DISTINCT FROM NEW.*)
EXECUTE FUNCTION create_agent_version();

-- ═══════════════════════════════════
-- الجدول 5: routing_decisions
-- سجل كل قرارات التوجيه (Audit Log)
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS routing_decisions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id        TEXT NOT NULL,

    -- الطلب
    user_input_hash   TEXT,          -- hash للخصوصية (لا نحفظ النص)
    word_count        INTEGER,

    -- القرار
    selected_strategy TEXT NOT NULL,
    primary_agent     TEXT REFERENCES agent_metadata_catalog(agent_key),
    swarm_template_id UUID REFERENCES swarm_templates(id),
    confidence        FLOAT,
    reasoning         TEXT,

    -- مصدر القرار
    decision_source   TEXT NOT NULL CHECK (decision_source IN (
        'fast_path',
        'template_match',   -- جديد — Template يسبق LLM
        'llm_router',
        'cache_hit',
        'fallback_hardcoded'
    )),

    -- أداء
    latency_ms        INTEGER,
    cache_hit         BOOLEAN DEFAULT FALSE,
    agents_spawned    INTEGER DEFAULT 1,

    -- مستويات التنفيذ
    execution_trace   JSONB,   -- [{node, status, durationMs}, ...]

    -- النتيجة
    was_successful    BOOLEAN,
    error_message     TEXT,
    user_feedback     TEXT CHECK (user_feedback IN ('correct', 'wrong', 'partial')),

    created_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decisions_session ON routing_decisions(session_id);
CREATE INDEX IF NOT EXISTS idx_decisions_created ON routing_decisions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_agent   ON routing_decisions(primary_agent, was_successful);
CREATE INDEX IF NOT EXISTS idx_decisions_source  ON routing_decisions(decision_source);

-- ═══════════════════════════════════
-- الجدول 6: agent_test_runs
-- نتائج اختبارات Test Agent قبل النشر
-- ═══════════════════════════════════
CREATE TABLE IF NOT EXISTS agent_test_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_key       TEXT REFERENCES agent_metadata_catalog(agent_key) ON DELETE CASCADE,
    tested_by       TEXT NOT NULL,   -- userId الذي اختبر

    -- الاختبار
    test_input      TEXT NOT NULL,   -- الطلب الاختباري
    test_mode       TEXT DEFAULT 'simulation' CHECK (test_mode IN (
        'simulation',   -- لا يكتب في DB
        'sandbox'       -- يكتب في DB تجريبية
    )),

    -- النتيجة
    selected_agent  TEXT,
    strategy_used   TEXT,
    response_preview TEXT,       -- أول 500 حرف من الرد
    latency_ms      INTEGER,
    was_successful  BOOLEAN,
    error_message   TEXT,

    -- قرار المختبر
    test_verdict    TEXT CHECK (test_verdict IN ('approved', 'rejected', 'needs_review')),
    verdict_note    TEXT,

    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_runs_agent ON agent_test_runs(agent_key, created_at DESC);

-- ═══════════════════════════════════════════════════
-- Seed Data — الوكلاء الحاليون (7 وكلاء)
-- ═══════════════════════════════════════════════════
INSERT INTO agent_metadata_catalog
(agent_key, display_name, description, role, maturity_level,
 avatar_emoji, agent_color, status, category,
 routing_keywords, allowed_tools, forbidden_tools, source, show_in_store)
VALUES
-- 1. وكيل المحاسبة
('accounting', 'وكيل المحاسبة المالية',
 'يجلب البيانات المالية: مبيعات، إيرادات، مصروفات، أرباح من قاعدة البيانات',
 'data_fetcher', 2,
 '💰', '#10b981', 'active', 'finance',
 ARRAY['مالي','مبيعات','حسابات','إيرادات','مصروفات','أرباح','ديون'],
 ARRAY['get_real_data','query_builder'],
 ARRAY['web_search','pdf_generator','deep_research'],
 'manual', TRUE),

-- 2. وكيل البحث
('researcher', 'وكيل البحث والاستخبارات',
 'يبحث في الإنترنت ويجمع بيانات السوق، الأسعار، والمعلومات الخارجية',
 'researcher', 2,
 '🔍', '#3b82f6', 'active', 'research',
 ARRAY['بحث','انترنت','سوق','أسعار','عالمياً','ابحث','تحقق'],
 ARRAY['web_search','deep_research','get_real_data'],
 ARRAY['pdf_generator'],
 'manual', TRUE),

-- 3. وكيل التقارير
('reports', 'وكيل التقارير والتحليل',
 'يُنشئ تقارير تحليلية شاملة، يدمج نتائج الوكلاء ويُنتج PDF احترافية',
 'synthesizer', 3,
 '📊', '#8b5cf6', 'active', 'analytics',
 ARRAY['تقرير','تحليل','ملخص','مقارنة','إنشاء','احصاء'],
 ARRAY['text_report','pdf_generator','native_chart'],
 ARRAY['get_real_data','web_search'],
 'manual', TRUE),

-- 4. وكيل المخزون
('inventory', 'وكيل المخزون والمستودعات',
 'يجلب بيانات المخزون، الكميات، حركة البضاعة، والتنبيه عند نقص المخزون',
 'data_fetcher', 2,
 '📦', '#f59e0b', 'active', 'inventory',
 ARRAY['مخزون','مستودع','بضاعة','كميات','مواد','جرد','أصناف'],
 ARRAY['get_real_data','get_inventory'],
 ARRAY['pdf_generator','web_search','deep_research'],
 'manual', TRUE),

-- 5. وكيل المشتريات
('purchasing', 'وكيل المشتريات',
 'يجلب بيانات الموردين، عروض الأسعار، وأوامر الشراء',
 'data_fetcher', 2,
 '🛒', '#ef4444', 'active', 'procurement',
 ARRAY['مشتريات','موردون','شراء','عروض أسعار','موردين','توريد'],
 ARRAY['get_real_data'],
 ARRAY['pdf_generator','web_search','deep_research'],
 'manual', TRUE),

-- 6. SMITH (وكيل تنفيذ الكود)
('smith', 'SMITH — وكيل الكود والحسابات',
 'يكتب وينفذ الكود، يُجري الحسابات المعقدة في Sandbox آمن',
 'executor', 4,
 '⚡', '#1d4ed8', 'active', 'engineering',
 ARRAY['كود','برمجة','احسب','python','حساب','run','تنفيذ'],
 ARRAY['code_execution','calculator'],
 ARRAY['get_real_data','web_search','pdf_generator'],
 'manual', TRUE),

-- 7. System Agent (وكيل الدليل — مستوحى من Swift)
('system_guide', 'دليل Zoon OS الذكي',
 'يُساعد المستخدم في اكتشاف الوكلاء المتاحين واختيار الأنسب لمهمته',
 'system', 1,
 '🧭', '#64748b', 'active', 'system',
 ARRAY['مساعدة','دليل','وكلاء','ماذا','أريد','أحتاج','ما هي'],
 ARRAY['list_agents','recommend_agent'],
 ARRAY['get_real_data','web_search','pdf_generator'],
 'manual', FALSE);   -- لا يظهر في Store — دائماً موجود

-- ═══════════════════════════════════════════════════
-- Seed — Routing Rules (مع match_mode + weight)
-- ═══════════════════════════════════════════════════
INSERT INTO routing_rules (name, rule_type, agent_key, keywords, match_mode, weight, priority)
VALUES
-- مشتريات (أعلى وزن — كلمة تخصصية)
('مطابقة المشتريات الأساسية', 'keyword', 'purchasing',
 ARRAY['مشتريات','موردون','موردين','توريد'], 'any', 1.5, 10),
('مطابقة المشتريات الثانوية', 'keyword', 'purchasing',
 ARRAY['شراء','عروض أسعار'], 'any', 0.8, 5),

-- محاسبة
('مطابقة المحاسبة الأساسية', 'keyword', 'accounting',
 ARRAY['مالي','مبيعات','حسابات','إيرادات'], 'any', 1.2, 10),
('مطابقة محاسبة ثانوية', 'keyword', 'accounting',
 ARRAY['أرباح','ديون','فواتير'], 'any', 0.9, 5),

-- بحث
('مطابقة البحث', 'keyword', 'researcher',
 ARRAY['بحث','انترنت','سوق','أسعار','عالمياً'], 'any', 1.0, 10),

-- تقارير (min_2 لمنع التفعيل العشوائي)
('مطابقة التقارير', 'keyword', 'reports',
 ARRAY['تقرير','تحليل','ملخص','مقارنة'], 'min_2', 1.0, 10),
('تقرير بسيط', 'keyword', 'reports',
 ARRAY['تقرير'], 'exact', 0.6, 3),

-- مخزون
('مطابقة المخزون', 'keyword', 'inventory',
 ARRAY['مخزون','مستودع','بضاعة','جرد'], 'any', 1.2, 10),

-- كود
('مطابقة SMITH', 'keyword', 'smith',
 ARRAY['كود','برمجة','احسب','python','تنفيذ'], 'any', 1.0, 10),

-- دليل النظام
('مطابقة الدليل', 'keyword', 'system_guide',
 ARRAY['مساعدة','دليل','ماذا','وكلاء'], 'any', 0.7, 3);

-- ═══════════════════════════════════════════════════
-- Seed — Swarm Templates (مع min_word_count)
-- ═══════════════════════════════════════════════════
INSERT INTO swarm_templates
(name, description, trigger_keywords, min_word_count, is_hybrid, agents,
 execution_strategy, max_agents, cost_tier, created_by)
VALUES
-- Template 1: التقرير الهجين الكلاسيكي
('سرب التقرير الهجين',
 'بحث خارجي + بيانات داخلية + تقرير نهائي — للطلبات التحليلية المعقدة',
 ARRAY['مقارنة','لدينا','بياناتنا','وسوق','تقرير هجين'],
 4,
 TRUE,
 '[
   {"key":"researcher","level":0,"required":true,"role_in_swarm":"external_data"},
   {"key":"accounting","level":0,"required":false,"role_in_swarm":"internal_data"},
   {"key":"reports","level":1,"depends_on":["researcher","accounting"],"role_in_swarm":"synthesizer"}
 ]'::jsonb,
 'auto', 3, 'premium', 'system'),

-- Template 2: تقرير مشتريات داخلي
('سرب تقرير المشتريات',
 'جلب بيانات المشتريات ثم إعداد التقرير — للطلبات الداخلية',
 ARRAY['تقرير مشتريات','مشتريات شهرية','تقرير الموردين','تحليل مشتريات'],
 3,
 FALSE,
 '[
   {"key":"purchasing","level":0,"required":true,"role_in_swarm":"data_provider"},
   {"key":"reports","level":1,"depends_on":["purchasing"],"role_in_swarm":"synthesizer"}
 ]'::jsonb,
 'sequential', 2, 'balanced', 'system'),

-- Template 3: تقرير مخزون
('سرب تقرير المخزون',
 'جلب بيانات المخزون + تقرير تحليلي',
 ARRAY['تقرير مخزون','مخزون شهري','حالة المستودع','تحليل المخزون'],
 3,
 FALSE,
 '[
   {"key":"inventory","level":0,"required":true,"role_in_swarm":"data_provider"},
   {"key":"reports","level":1,"depends_on":["inventory"],"role_in_swarm":"synthesizer"}
 ]'::jsonb,
 'sequential', 2, 'balanced', 'system'),

-- Template 4: بحث سوقي مع تقرير
('سرب البحث السوقي',
 'بحث خارجي ثم تقرير استشاري — للقرارات الاستثمارية',
 ARRAY['هل أشتري','توقعات','تحليل السوق','سعر','أيهما أفضل'],
 4,
 FALSE,
 '[
   {"key":"researcher","level":0,"required":true,"role_in_swarm":"market_analyst"},
   {"key":"reports","level":1,"depends_on":["researcher"],"role_in_swarm":"advisor"}
 ]'::jsonb,
 'sequential', 2, 'balanced', 'system'),

-- Template 5: تقرير مالي شامل
('سرب التقرير المالي الشامل',
 'محاسبة + مخزون + مشتريات ← تقرير مالي متكامل',
 ARRAY['تقرير مالي شامل','ربع سنوي','نهاية الشهر','ملخص مالي كامل'],
 4,
 TRUE,
 '[
   {"key":"accounting","level":0,"required":true,"role_in_swarm":"financial_data"},
   {"key":"inventory","level":0,"required":true,"role_in_swarm":"inventory_data"},
   {"key":"purchasing","level":0,"required":true,"role_in_swarm":"procurement_data"},
   {"key":"reports","level":1,"depends_on":["accounting","inventory","purchasing"],"role_in_swarm":"synthesizer"}
 ]'::jsonb,
 'parallel', 4, 'premium', 'system');

-- ═══════════════════════════════════════════════════
-- Seed — Initial Version للوكلاء
-- ═══════════════════════════════════════════════════
INSERT INTO agent_versions (agent_key, version_number, config_snapshot, change_type, changed_by, is_current)
SELECT
    agent_key,
    1,
    row_to_json(agent_metadata_catalog)::jsonb,
    'initial',
    'system',
    TRUE
FROM agent_metadata_catalog;

-- ═══════════════════════════════════════════════════
-- RLS Policies (أمان على مستوى الصف)
-- ═══════════════════════════════════════════════════
ALTER TABLE agent_metadata_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE routing_rules          ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_templates        ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_versions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE routing_decisions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_test_runs        ENABLE ROW LEVEL SECURITY;

-- السماح للنظام بالقراءة الكاملة (Service Role)
CREATE POLICY "service_role_all" ON agent_metadata_catalog TO service_role USING (TRUE);
CREATE POLICY "service_role_all" ON routing_rules          TO service_role USING (TRUE);
CREATE POLICY "service_role_all" ON swarm_templates        TO service_role USING (TRUE);
CREATE POLICY "service_role_all" ON agent_versions         TO service_role USING (TRUE);
CREATE POLICY "service_role_all" ON routing_decisions      TO service_role USING (TRUE);
CREATE POLICY "service_role_all" ON agent_test_runs        TO service_role USING (TRUE);

-- قراءة عامة للـ Store (Active agents فقط)
CREATE POLICY "public_read_active" ON agent_metadata_catalog
FOR SELECT USING (status = 'active' AND show_in_store = TRUE);
```

---

## 🔴 المرحلة 1: الأساس (أسابيع 1-3)
### "فك التوجيه من الكود + حراسة Runtime"

---

### المهمة 1.1 — تنفيذ SQL Migration (3 أيام)

**الملف:** `db/migrations/v3_metadata_engine.sql` (الكود أعلاه)

**خطوات التنفيذ:**
1. افتح Supabase SQL Editor
2. انسخ الـ SQL كاملاً وشغّله
3. تحقق: 6 جداول + Trigger + 7 وكلاء + 5 Templates

**معيار النجاح:** استعلام `SELECT COUNT(*) FROM agent_metadata_catalog;` يُعيد 7.

---

### المهمة 1.2 — Cache Layer + Fallback (2 يوم)

#### [NEW] `src/core/config/routing-cache.ts`
```typescript
class ZoonCache {
  private store = new Map<string, { data: any; expiresAt: number; hits: number }>();
  private readonly TTL: number;

  constructor() {
    // متغير بيئي للمرونة في الإنتاج
    this.TTL = parseInt(process.env.CACHE_TTL_ROUTING || '300') * 1000;
  }

  async get<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const cached = this.store.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      cached.hits++;
      return cached.data;
    }
    const data = await loader();
    this.store.set(key, { data, expiresAt: Date.now() + this.TTL, hits: 0 });
    return data;
  }

  invalidate(key: string) { this.store.delete(key); }
  invalidateAll() { this.store.clear(); }
}

export const zoonCache = new ZoonCache();
```

#### [NEW] `src/core/config/routing-fallback.ts`
```typescript
// احتياطي حتمي — لا يُحذف أبداً
export const HARDCODED_FALLBACK_RULES = [
  { agent_key: 'accounting',  keywords: ['مالي','مبيعات'], weight: 1.2, match_mode: 'any' },
  { agent_key: 'researcher',  keywords: ['بحث','انترنت'], weight: 1.0, match_mode: 'any' },
  { agent_key: 'reports',     keywords: ['تقرير','تحليل'], weight: 1.0, match_mode: 'min_2' },
  { agent_key: 'inventory',   keywords: ['مخزون','مستودع'], weight: 1.2, match_mode: 'any' },
  { agent_key: 'purchasing',  keywords: ['مشتريات','موردون'], weight: 1.5, match_mode: 'any' },
];
```

---

### المهمة 1.3 — Runtime Hard Guard (1 يوم) ← **جديد من النقاش**

#### [MODIFY] `src/core/swarm/universal-agent.ts`
```typescript
// طبقة الحماية الثانية — تعمل عند التشغيل لا الإنشاء فقط
const ROLE_ABSOLUTE_FORBIDDEN: Record<string, string[]> = {
  'data_fetcher': ['web_search', 'deep_research'],
  'researcher':   ['pdf_generator'],
  'synthesizer':  ['get_real_data', 'get_inventory', 'web_search'],
  'system':       ['get_real_data', 'pdf_generator', 'code_execution'],
};

function enforceRuntimeGuard(role: string, allowedTools: string[]): string[] {
  const forbidden = ROLE_ABSOLUTE_FORBIDDEN[role] || [];
  const filtered = allowedTools.filter(t => !forbidden.includes(t));
  if (filtered.length !== allowedTools.length) {
    logger.warn(`[Security Runtime] أدوات محظورة أُزيلت للدور: ${role}`);
  }
  return filtered;
}
```

---

### المهمة 1.4 — تحديث `orchestrator.ts` (3 أيام)

#### [MODIFY] `src/core/swarm/nodes/orchestrator.ts`
- إزالة `import ROUTING_KEYWORDS` من `routing-config.ts`
- قراءة من `agent_metadata_catalog` + `routing_rules` عبر Cache
- تطبيق `match_mode` + `weight` في حساب النتيجة
- Fallback إلى `HARDCODED_FALLBACK_RULES`

---

### المهمة 1.5 — إصلاح ترتيب Fast Path → Template → LLM (1 يوم) ← **جديد**

#### [MODIFY] `src/core/swarm/nodes/unified-planner.ts`

الترتيب الجديد:
```typescript
async function decide(state: ZoonState) {
  const wordCount = state.userMessage.split(/\s+/).length;

  // [1] Fast Path — للجمل القصيرة الحتمية فقط (≤3 كلمات)
  if (wordCount <= 3) {
    const fastResult = await checkFastPath(state.userMessage);
    if (fastResult?.confident) return fastResult;
  }

  // [2] Template Match — قبل LLM دائماً (من Cache ← 1ms)
  const template = await matchSwarmTemplate(state.userMessage);
  if (template && wordCount >= template.min_word_count) {
    return { strategy: 'swarm_template', template, source: 'template_match' };
  }

  // [3] LLM Analysis — فقط إذا لم يُقرر أحد
  return await llmAnalyze(state);
}
```

---

### المهمة 1.6 — تحديث `task-decomposer.ts` (4 أيام)

#### [MODIFY] `src/core/swarm/nodes/task-decomposer.ts`
- قراءة `swarm_templates` من Cache
- تنفيذ `template.agents[]` مباشرة إذا وُجد تطابق
- LLM Analysis كـ Fallback فقط

---

### المهمة 1.7 — Routing Playground + Polling Trace (3 أيام)

#### [NEW] `src/app/admin/routing/page.tsx`
- حقل نص → "اختبر" → عرض:
  - القرار: وكيل / template / LLM
  - مصدر القرار: fast_path / template_match / llm
  - Cache Hit/Miss
  - **Trace مبسط بـ Polling** (يُحسَّن لـ SSE في المرحلة 2)

**معيار نجاح المرحلة 1:**
> وكيل جديد من Admin Panel → يظهر في Routing Playground → يُوجَّه الطلب بدون تعديل كود.

---

## 🟡 المرحلة 2: البناء (أسابيع 4-6)
### "WorkflowBuilder + Agent Store + Execution Trace"

---

### المهمة 2.0 — Execution Trace بـ SSE (3 أيام) ← **جديد — أولوية عالية**

#### [MODIFY] `src/app/api/zoon/route.ts`
- تحويل من JSON Response إلى SSE Stream
- كل عقدة في LangGraph تُرسل حدثاً للـ UI

#### [MODIFY] `src/core/swarm/graph.ts`
- إضافة `onTrace` callback لكل عقدة

#### [MODIFY] `src/components/zoon-os/ZoonArtifactStudio.tsx`
- استقبال SSE events وعرض Trace Panel:
```
🧠 Zoon OS يفكر...
├─ ⚡ Orchestrator → Template "سرب التقارير" (Cache Hit)
├─ 📋 Task Decomposer → 2 وكلاء: [purchasing → reports]
├─ ⚡ Level 0: purchasing (1.2s)
├─ ⏳ Level 1: reports (ينتظر...) → 2.1s
├─ 🛡️ Reflection Gate → ✅
└─ ✅ جاهز (4.1s إجمالاً)
```

---

### المهمة 2.1 — WorkflowBuilder (وضعان: بسيط + متقدم) (4 أيام)

#### [MODIFY] `src/components/zoon-os/WorkflowBuilder.tsx`

**الوضع البسيط (للمديرين):**
```
START → [اختر وكيلاً] → [اختر وكيلاً] → INTELLIGENT → END
```

**الوضع المتقدم (للمهندسين):**
```
ReactFlow كامل مع DAG + dependsOn + ApprovalNode
```

---

### المهمة 2.2 — Approval Node في WorkflowBuilder (2 يوم)

إضافة `ApprovalNode` في `nodeTypes` (وضع متقدم فقط).

---

### المهمة 2.3 — ربط WorkflowBuilder بـ `swarm_templates` (3 أيام)

#### [NEW] `src/app/api/admin/swarm-templates/route.ts`
- `GET` + `POST` + `DELETE`
- دالة `buildDAGFromCanvas(nodes, edges)` → JSON Template

---

### المهمة 2.4 — Agent Store UI (مُحسَّن بأفكار Swift) (4 أيام)

#### [NEW] `src/app/admin/agent-store/page.tsx`

**ما يجب أن يُعرض (مستوحى من Swift):**
```
بطاقة الوكيل:
┌─────────────────────────┐
│ 🤖 [avatar_emoji]       │
│ وكيل المشتريات          │
│ ●Active    v1.0         │
│ [تعديل] [اختبار] [تشغيل]│
└─────────────────────────┘
```

**فلتر:** الفئة (procurement/finance/inventory) + الحالة + المستوى

---

### المهمة 2.5 — Test Agent قبل النشر (3 أيام) ← **جديد من Swift**

#### [NEW] `src/components/zoon-os/admin/AgentTestRunner.tsx`

```
[Test Mode] لأي وكيل في Draft:
1. المستخدم يكتب طلباً اختبارياً
2. النظام يُنفذ في وضع Simulation (لا يكتب في DB)
3. يعرض: الوكيل المُختار، الزمن، الرد المُولَّد
4. زر "موافق للنشر" → يُغيّر status إلى 'active'
5. زر "رفض" → يبقى 'draft'
```

#### [NEW] `src/app/api/admin/agents/[key]/test/route.ts`

---

### المهمة 2.6 — Agent Store الوضعان (Docked + Full-Screen) (2 يوم)

#### [MODIFY] `src/components/zoon-os/ZoonArtifactStudio.tsx`
- زر "وضع الدرج" → يُقلّص الاستوديو لشريط جانبي 350px
- وضع Full-Screen للمهام المعقدة (الوضع الحالي)

---

## 🟡 المرحلة 2B: ميزات Swift المتبقية (أسبوع 7)

---

### المهمة 2B.1 — System Agent (وكيل الدليل) (3 أيام) ← **جديد من Swift**

**الوكيل `system_guide` موجود في DB.** يجب بناء:
- أداة `list_agents` تقرأ من `agent_metadata_catalog`
- أداة `recommend_agent` تُطابق طلب المستخدم بـ routing_keywords
- يعمل دائماً عند الطلبات الغامضة

---

### المهمة 2B.2 — Logs UI (Audit Log) (3 أيام) ← **جديد من Swift**

#### [NEW] `src/app/admin/logs/page.tsx`

جدول من `routing_decisions`:
```
الوقت | الوكيل | المصدر | الزمن | النتيجة | تفاصيل
──────────────────────────────────────────────────
5د    | purchasing | template | 3.2s | ✅     | عرض →
15د   | reports    | llm      | 8.1s | ✅     | عرض →
```

فلتر: الوكيل / مصدر القرار / النجاح / التاريخ

---

## 🟢 المرحلة 3: التميز (أسابيع 8-10)

---

### المهمة 3.1 — Schema Validator بـ Zod (2 يوم)

#### [NEW] `src/core/ai-builder/schema-validatoor.ts`
- `AgentConfigSchema` (Level max=3)
- `validateGuardrails()` يمنع انتهاك الأدوار
- `validateAndSave()`: Schema + Guardrails + DB + Cache invalidation

---

### المهمة 3.2 — AI Agent Builder (7 أيام)

#### [NEW] `src/app/api/admin/agent-builder/route.ts`
#### [NEW] `src/components/zoon-os/admin/AgentBuilderChat.tsx`
#### [NEW] `src/components/zoon-os/admin/AgentPreview.tsx`

**يبني Level 1-3 فقط.**

---

### المهمة 3.3 — k6 Load Testing (3 أيام)

#### [NEW] `tests/load/k6-load-test.js`
- Thresholds: `p95<15s`, `error_rate<1%`

---

### المهمة 3.4 — Monitoring Stack (3 أيام)

#### [NEW] `src/core/monitoring/metrics.ts`
- SSE Trace Events → `routing_decisions.execution_trace`
- Alert Webhook عند Latency > 15s

---

### المهمة 3.5 — Template Export/Import (3 أيام)

---

### المهمة 3.6 — Agent Versions Rollback UI (3 أيام)

---

## 📊 جدول التتبع الكامل (24 مهمة)

| # | المهمة | المرحلة | الزمن | الحالة | مصدر |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1.1 | SQL Migration (6 جداول + Seed) | 🔴 1 | 3 أيام | ⬜ | — |
| 1.2 | Cache Layer + Fallback | 🔴 1 | 2 يوم | ⬜ | نقاش |
| 1.3 | Runtime Hard Guard | 🔴 1 | 1 يوم | ⬜ | **جديد** |
| 1.4 | تحديث orchestrator | 🔴 1 | 3 أيام | ⬜ | — |
| 1.5 | إصلاح ترتيب Fast→Template→LLM | 🔴 1 | 1 يوم | ⬜ | **جديد** |
| 1.6 | تحديث task-decomposer | 🔴 1 | 4 أيام | ⬜ | — |
| 1.7 | Routing Playground + Polling Trace | 🔴 1 | 3 أيام | ⬜ | — |
| 2.0 | Execution Trace بـ SSE | 🟡 2 | 3 أيام | ⬜ | **جديد** |
| 2.1 | WorkflowBuilder (وضعان) | 🟡 2 | 4 أيام | ⬜ | — |
| 2.2 | Approval Node | 🟡 2 | 2 يوم | ⬜ | — |
| 2.3 | WB → swarm_templates | 🟡 2 | 3 أيام | ⬜ | — |
| 2.4 | Agent Store (Swift-inspired) | 🟡 2 | 4 أيام | ⬜ | — |
| 2.5 | Test Agent قبل النشر | 🟡 2 | 3 أيام | ⬜ | **Swift** |
| 2.6 | Docked + Full-Screen | 🟡 2 | 2 يوم | ⬜ | **Swift** |
| 2B.1 | System Agent (وكيل الدليل) | 🟡 2B | 3 أيام | ⬜ | **Swift** |
| 2B.2 | Logs UI (Audit Log) | 🟡 2B | 3 أيام | ⬜ | **Swift** |
| 3.1 | Zod Validator | 🟢 3 | 2 يوم | ⬜ | — |
| 3.2 | AI Builder Chat | 🟢 3 | 7 أيام | ⬜ | — |
| 3.3 | k6 Load Testing | 🟢 3 | 3 أيام | ⬜ | — |
| 3.4 | Monitoring Stack | 🟢 3 | 3 أيام | ⬜ | — |
| 3.5 | Template Export/Import | 🟢 3 | 3 أيام | ⬜ | — |
| 3.6 | Agent Versions Rollback UI | 🟢 3 | 3 أيام | ⬜ | — |

**الزمن الإجمالي:** ~62 يوم عمل / ~12 أسبوع

---

## ✅ معايير القبول النهائية

| المرحلة | معيار القبول |
| :--- | :--- |
| 🔴 **1** | وكيل جديد من Admin → Routing Playground → يعمل بدون كود · Template يسبق LLM · Runtime Guard يعمل |
| 🟡 **2** | WorkflowBuilder → Template → task-decomposer · Test Agent يمنع النشر غير المختبر · Execution Trace يظهر في الاستوديو |
| 🟡 **2B** | System Agent يُجيب "ما الوكلاء المتاحون؟" · Logs UI يعرض كل الطلبات مع فلتر |
| 🟢 **3** | AI Builder: وكيل Level 1-2 في < 5 دقائق · k6: p95<15s, error<1% |

---

> [!NOTE]
> **الخطوة الفورية:** تنفيذ SQL Migration (المهمة 1.1) في Supabase SQL Editor.  
> الكود كامل في هذه الخطة — انسخه مباشرة وشغّله.
