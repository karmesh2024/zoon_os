-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — File Upload Knowledge Source Patch
-- إضافة النوع الرابع (file_upload) لجدول قاعدة المعرفة
--
-- يُنفَّذ هذا الملف بعد تنفيذ: supabase-knowledge-sources-migration.sql
-- الغرض: إضافة دعم رفع الملفات (PDF / DOCX / TXT) كمصدر للمعرفة
--
-- تسلسل التنفيذ:
--   Step 1: supabase-knowledge-sources-migration.sql  ← الجدول الأساسي
--   Step 2: هذا الملف                                ← إضافة file_upload + Storage
-- ═══════════════════════════════════════════════════════════════════════════


-- ────────────────────────────────────────────────────────────────────────────
-- A. إنشاء Supabase Storage Bucket للملفات
--    الحجم: 50 MB حد أقصى للملف الواحد
--    الصلاحية: خاص (ليس عاماً) — المشرفون فقط
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'agent-knowledge-files',
    'agent-knowledge-files',
    false,
    52428800,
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


-- ────────────────────────────────────────────────────────────────────────────
-- B. سياسات RLS للـ Storage Bucket
-- ────────────────────────────────────────────────────────────────────────────

-- رفع الملفات: المصادق عليهم فقط
CREATE POLICY "knowledge_files_insert"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'agent-knowledge-files');

-- قراءة الملفات: المصادق عليهم فقط
CREATE POLICY "knowledge_files_select"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (bucket_id = 'agent-knowledge-files');

-- حذف الملفات: المصادق عليهم فقط
CREATE POLICY "knowledge_files_delete"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'agent-knowledge-files');


-- ────────────────────────────────────────────────────────────────────────────
-- C. تحديث قيد source_type لإضافة 'file_upload' كنوع رابع
--    (يتطلب حذف القيد القديم وإعادة إنشائه)
-- ────────────────────────────────────────────────────────────────────────────

-- حذف القيد القديم
ALTER TABLE public.zoon_agent_knowledge_sources
    DROP CONSTRAINT IF EXISTS knowledge_source_type_check;

-- إعادة إنشاء القيد مع النوع الرابع
ALTER TABLE public.zoon_agent_knowledge_sources
    ADD CONSTRAINT knowledge_source_type_check
        CHECK (source_type IN (
            'supabase_vector',  -- RAG على agent_memory (vector search)
            'db_connector',     -- استعلام SQL مباشر (read/aggregate)
            'external_url',     -- رابط خارجي (يُجلب ويُعالج)
            'file_upload'       -- ملف PDF/DOCX يُرفع لـ Storage ثم يُحوَّل لـ embedding
        ));


-- ────────────────────────────────────────────────────────────────────────────
-- D. إضافة عمود storage_path لتتبع مسار الملف في Supabase Storage
--    يُستخدم فقط عند source_type = 'file_upload'
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.zoon_agent_knowledge_sources
    ADD COLUMN IF NOT EXISTS storage_path TEXT DEFAULT NULL;

-- قيد: storage_path يجب أن يكون موجوداً فقط عند file_upload
ALTER TABLE public.zoon_agent_knowledge_sources
    ADD CONSTRAINT knowledge_storage_path_check
        CHECK (
            (source_type = 'file_upload' AND storage_path IS NOT NULL)
            OR
            (source_type != 'file_upload')
        );


-- ────────────────────────────────────────────────────────────────────────────
-- E. إضافة عمود processing_status لتتبع حالة معالجة الملف
--    pending → processing → embedded → failed
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.zoon_agent_knowledge_sources
    ADD COLUMN IF NOT EXISTS processing_status TEXT DEFAULT 'ready';

ALTER TABLE public.zoon_agent_knowledge_sources
    ADD CONSTRAINT knowledge_processing_status_check
        CHECK (processing_status IN (
            'ready',       -- المصدر جاهز (لـ vector/db/url)
            'pending',     -- الملف رُفع وينتظر المعالجة
            'processing',  -- قيد التحويل لـ embeddings
            'embedded',    -- تم التحويل وتخزين الـ embeddings في agent_memory
            'failed'       -- فشل المعالجة
        ));


-- ────────────────────────────────────────────────────────────────────────────
-- F. تحديث الـ View ليشمل الأعمدة الجديدة (حذف قديم لمنع خطأ تغيير ترتيب الأعمدة)
-- ────────────────────────────────────────────────────────────────────────────

DROP VIEW IF EXISTS public.v_agent_knowledge_summary CASCADE;

CREATE VIEW public.v_agent_knowledge_summary AS
SELECT
    a.id            AS agent_id,
    a.agent_key,
    a.display_name  AS agent_name,
    a.role          AS agent_role,
    ks.id           AS source_id,
    ks.source_type,
    ks.label        AS source_label,
    ks.description  AS source_description,
    ks.operations,
    ks.config,
    ks.storage_path,
    ks.processing_status,
    ks.is_active,
    ks.sort_order,
    ks.created_at
FROM public.zoon_agents a
LEFT JOIN public.zoon_agent_knowledge_sources ks
    ON ks.agent_id = a.id AND ks.is_active = true
ORDER BY a.agent_key, ks.sort_order;


-- ────────────────────────────────────────────────────────────────────────────
-- G. مثال config لـ file_upload
-- ────────────────────────────────────────────────────────────────────────────

/*
مثال السجل الكامل عند رفع ملف PDF:

INSERT INTO public.zoon_agent_knowledge_sources (
    agent_id,
    source_type,
    label,
    description,
    config,
    storage_path,
    processing_status,
    operations,
    sort_order
) VALUES (
    '<AGENT_UUID>',
    'file_upload',
    'دليل السياسات المالية (PDF)',
    'ملف PDF يحتوي قواعد ومعايير الحوكمة المالية للشركة',
    '{
        "original_filename": "financial_policies_2025.pdf",
        "file_size_bytes": 2048000,
        "mime_type": "application/pdf",
        "page_count": 45,
        "chunk_size": 512,
        "chunk_overlap": 64,
        "embedding_model": "gemini-embedding-2",
        "memory_scope": "agent"
    }'::jsonb,
    'agent-knowledge-files/<AGENT_UUID>/financial_policies_2025.pdf',
    'pending',
    ARRAY['read', 'search'],
    4
);
*/


-- ────────────────────────────────────────────────────────────────────────────
-- H. فهرس للبحث السريع عن الملفات التي تحتاج معالجة (للـ Background Job)
-- ────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_knowledge_sources_pending_files
    ON public.zoon_agent_knowledge_sources (agent_id, processing_status)
    WHERE source_type = 'file_upload' AND processing_status = 'pending';

COMMENT ON COLUMN public.zoon_agent_knowledge_sources.storage_path IS
'مسار الملف في Supabase Storage. يُستخدم فقط عند source_type = file_upload';

COMMENT ON COLUMN public.zoon_agent_knowledge_sources.processing_status IS
'حالة معالجة الملف: ready | pending | processing | embedded | failed';
