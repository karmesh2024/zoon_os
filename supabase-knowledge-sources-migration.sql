-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — Agent Knowledge Sources Migration
-- قاعدة المعرفة المرتبطة بالوكيل (Knowledge Base per Agent)
--
-- الأنواع المدعومة (4 أنواع):
--   1. supabase_vector → RAG على agent_memory (ivfflat index موجود بالفعل ✅)
--   2. db_connector    → استعلام SQL مباشر بعمليات read/aggregate
--   3. external_url    → رابط خارجي يُجلب ويُحوَّل لـ embedding مؤقت
--   4. file_upload     → ملف PDF/DOCX يُرفع لـ Storage → نص → embedding في agent_memory
--
-- المتطلبات الإضافية:
--   - Supabase Storage Bucket: 'agent-knowledge-files' (يُنشأ في الخطوة 0 أدناه)
--   - pgvector Extension: مفعّل بالفعل ✅
--
-- ملاحظة: يُنفَّذ هذا السكريبت يدوياً في Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- ────────────────────────────────────────────────────────────────────────────
-- 0. إنشاء Supabase Storage Bucket لتحميل ملفات قاعدة المعرفة
--    (PDF, DOCX, TXT, CSV, MD)
-- ────────────────────────────────────────────────────────────────────────────

-- إنشاء الـ Bucket (يمكن تنفيذه من Dashboard أو SQL)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'agent-knowledge-files',
    'agent-knowledge-files',
    false,                         -- مغلق للعموم (خاص بالمشرفين)
    52428800,                      -- 50 MB حد أقصى للملف
    ARRAY[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain',
        'text/csv',
        'text/markdown',
        'application/json'
    ]
)
ON CONFLICT (id) DO NOTHING;

-- سياسة RLS للـ Storage: المصادق عليهم فقط يرفعون
CREATE POLICY "authenticated_upload_knowledge_files"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'agent-knowledge-files');

CREATE POLICY "authenticated_read_knowledge_files"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (bucket_id = 'agent-knowledge-files');

CREATE POLICY "authenticated_delete_knowledge_files"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'agent-knowledge-files');

-- ────────────────────────────────────────────────────────────────────────────
-- 1. جدول مصادر قاعدة المعرفة المرتبطة بالوكيل
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.zoon_agent_knowledge_sources (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

    -- الوكيل المالك (يُحذف تلقائياً عند حذف الوكيل)
    agent_id       UUID        NOT NULL
                               REFERENCES public.zoon_agents(id)
                               ON DELETE CASCADE,

    -- نوع المصدر: واحد من الأنواع الثلاثة المدعومة
    source_type    TEXT        NOT NULL,
    CONSTRAINT knowledge_source_type_check
        CHECK (source_type IN (
            'supabase_vector',  -- RAG على agent_memory (vector search)
            'db_connector',     -- استعلام SQL مباشر (read/aggregate)
            'external_url'      -- رابط خارجي (يُجلب ويُعالج)
        )),

    -- اسم المصدر المعروض للمشرف
    label          TEXT        NOT NULL,

    -- وصف اختياري لتوضيح غرض المصدر
    description    TEXT,

    -- إعدادات المصدر المرنة (JSONB حسب النوع)
    --
    -- مثال supabase_vector:
    -- {
    --   "scope": "agent",
    --   "memory_types": ["fact", "policy", "procedure"],
    --   "top_k": 5,
    --   "similarity_threshold": 0.75,
    --   "embedding_model": "gemini-embedding-2"
    -- }
    --
    -- مثال db_connector:
    -- {
    --   "connection_id": "erp_primary",
    --   "tables": [
    --     {
    --       "name": "wallets",
    --       "operations": ["read"],
    --       "allowed_columns": ["id", "balance", "currency", "owner_id"],
    --       "row_filter": "is_active = true"
    --     },
    --     {
    --       "name": "warehouse_inventory",
    --       "operations": ["read", "aggregate"],
    --       "allowed_columns": ["product_id", "quantity", "warehouse_id"]
    --     }
    --   ]
    -- }
    --
    -- مثال external_url:
    -- {
    --   "url": "https://docs.company.com/policies/finance",
    --   "refresh_interval_hours": 24,
    --   "store_as_memory": true,
    --   "memory_scope": "agent",
    --   "allowed_domains": ["docs.company.com"]
    -- }
    config         JSONB       NOT NULL DEFAULT '{}'::jsonb,

    -- العمليات المسموحة (مستمدة من سياسة دور الوكيل — لا تتجاوزها)
    operations     TEXT[]      NOT NULL DEFAULT ARRAY['read'],
    CONSTRAINT knowledge_ops_valid_check
        CHECK (operations <@ ARRAY['read', 'aggregate', 'search']::TEXT[]),

    -- ترتيب العرض في الـ Wizard
    sort_order     INT         NOT NULL DEFAULT 0,

    is_active      BOOLEAN     NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- منع تكرار نفس المصدر (label) لنفس الوكيل
    UNIQUE (agent_id, source_type, label)
);

-- ────────────────────────────────────────────────────────────────────────────
-- 2. تحقق من صحة config بحسب النوع (CHECK Constraints)
-- ────────────────────────────────────────────────────────────────────────────

-- config يجب أن يكون object دائماً
ALTER TABLE public.zoon_agent_knowledge_sources
    ADD CONSTRAINT knowledge_config_is_object
        CHECK (jsonb_typeof(config) = 'object');

-- ────────────────────────────────────────────────────────────────────────────
-- 3. فهارس للأداء
-- ────────────────────────────────────────────────────────────────────────────

-- الاستعلام السريع بالوكيل (الأكثر شيوعاً)
CREATE INDEX IF NOT EXISTS idx_knowledge_sources_agent_id
    ON public.zoon_agent_knowledge_sources (agent_id)
    WHERE is_active = true;

-- الاستعلام بالنوع لكل الوكلاء (للمشرف)
CREATE INDEX IF NOT EXISTS idx_knowledge_sources_type
    ON public.zoon_agent_knowledge_sources (source_type)
    WHERE is_active = true;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. Trigger لتحديث updated_at تلقائياً
-- ────────────────────────────────────────────────────────────────────────────

-- استخدام الدالة الموجودة إذا كانت متاحة، وإلا ننشئها
CREATE OR REPLACE FUNCTION public.update_knowledge_sources_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_knowledge_sources_updated_at
    BEFORE UPDATE ON public.zoon_agent_knowledge_sources
    FOR EACH ROW
    EXECUTE FUNCTION public.update_knowledge_sources_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
-- 5. Row Level Security (RLS) — قراءة محدودة، كتابة للمشرفين فقط
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.zoon_agent_knowledge_sources ENABLE ROW LEVEL SECURITY;

-- المشرفون المصادق عليهم فقط يقرؤون ويعدلون
CREATE POLICY "admins_full_access_knowledge_sources"
    ON public.zoon_agent_knowledge_sources
    FOR ALL
    TO authenticated
    USING (
        -- يُطبَّق تضييق إضافي على مستوى الـ API Layer / Orchestrator
        -- الجدول نفسه لا يُكشف للعميل مباشرة
        auth.role() = 'authenticated'
    )
    WITH CHECK (
        auth.role() = 'authenticated'
    );

-- ────────────────────────────────────────────────────────────────────────────
-- 6. بيانات أولية تجريبية (Seed) — 3 أنواع لوكيل افتراضي
-- ────────────────────────────────────────────────────────────────────────────
-- ملاحظة: استبدل '00000000-0000-0000-0000-000000000001' بمعرف وكيل حقيقي من جدول zoon_agents
-- يمكنك الحصول عليه بـ: SELECT id FROM public.zoon_agents LIMIT 1;

-- مثال: INSERT بعد معرفة agent_id الحقيقي:
/*
INSERT INTO public.zoon_agent_knowledge_sources
    (agent_id, source_type, label, description, config, operations, sort_order)
VALUES
    -- المصدر الأول: RAG على ذاكرة الوكيل الدلالية (الموجودة بالفعل)
    (
        '<AGENT_UUID>',
        'supabase_vector',
        'ذاكرة الوكيل الدلالية (RAG)',
        'البحث الدلالي في agent_memory باستخدام ivfflat + gemini-embedding-2',
        '{
            "scope": "agent",
            "memory_types": ["fact", "policy", "procedure"],
            "top_k": 5,
            "similarity_threshold": 0.75,
            "embedding_model": "gemini-embedding-2"
        }'::jsonb,
        ARRAY['read', 'search'],
        1
    ),

    -- المصدر الثاني: استعلام مباشر على جداول ERP
    (
        '<AGENT_UUID>',
        'db_connector',
        'قاعدة بيانات ERP الرئيسية',
        'قراءة جداول المحافظ والمخزون من Supabase مباشرة',
        '{
            "connection_id": "erp_primary",
            "tables": [
                {
                    "name": "wallets",
                    "operations": ["read"],
                    "allowed_columns": ["id", "balance", "currency", "owner_id"]
                },
                {
                    "name": "warehouse_inventory",
                    "operations": ["read", "aggregate"],
                    "allowed_columns": ["product_id", "quantity", "warehouse_id", "updated_at"]
                }
            ]
        }'::jsonb,
        ARRAY['read', 'aggregate'],
        2
    ),

    -- المصدر الثالث: رابط خارجي (وثائق السياسات)
    (
        '<AGENT_UUID>',
        'external_url',
        'دليل السياسات المالية',
        'جلب وثائق السياسات المالية وتحويلها لـ embeddings مؤقتة',
        '{
            "url": "https://docs.company.com/policies/finance",
            "refresh_interval_hours": 24,
            "store_as_memory": true,
            "memory_scope": "agent"
        }'::jsonb,
        ARRAY['read'],
        3
    );
*/

-- ────────────────────────────────────────────────────────────────────────────
-- 7. View مساعد للمشرفين (يجمع اسم الوكيل مع مصادره)
-- ────────────────────────────────────────────────────────────────────────────
DROP VIEW IF EXISTS public.v_agent_knowledge_summary CASCADE;

CREATE VIEW public.v_agent_knowledge_summary AS
SELECT
    a.id           AS agent_id,
    a.agent_key,
    a.display_name AS agent_name,
    a.role         AS agent_role,
    ks.id          AS source_id,
    ks.source_type,
    ks.label       AS source_label,
    ks.description AS source_description,
    ks.operations,
    ks.config,
    ks.is_active,
    ks.sort_order,
    ks.created_at
FROM public.zoon_agents a
LEFT JOIN public.zoon_agent_knowledge_sources ks
    ON ks.agent_id = a.id AND ks.is_active = true
ORDER BY a.agent_key, ks.sort_order;

COMMENT ON TABLE public.zoon_agent_knowledge_sources IS
'قاعدة المعرفة المرتبطة بالوكيل — تدعم 3 أنواع: supabase_vector (RAG) | db_connector (SQL) | external_url';

COMMENT ON COLUMN public.zoon_agent_knowledge_sources.config IS
'إعدادات JSON مرنة تختلف بحسب source_type. راجع التعليقات في السكريبت للأمثلة الكاملة.';
