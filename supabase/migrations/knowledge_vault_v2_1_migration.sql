-- ═══════════════════════════════════════════════════════════════════
-- ZOON OS 3.0 — Knowledge Vault v2.1 Migration
-- 📁 supabase/migrations/knowledge_vault_v2_1_migration.sql
-- 🎯 Purpose: Unified Knowledge Vault Table, HNSW Vector Indexing (768D), RLS & Adaptive RAG Search
-- ═══════════════════════════════════════════════════════════════════

-- 0. إضافة عمود rag_threshold لجدول agent_metadata_catalog إذا لم يكن موجوداً
ALTER TABLE public.agent_metadata_catalog 
ADD COLUMN IF NOT EXISTS rag_threshold FLOAT DEFAULT 0.75;

-- 1. التأكد من تفعيل إضافة pgvector في schema extensions
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- 2. إنشاء جدول knowledge_vault الرئيسي
CREATE TABLE IF NOT EXISTS public.knowledge_vault (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- التصنيف الهرمي
  layer           TEXT        NOT NULL 
                  CHECK (layer IN ('global', 'role', 'schema')),
  role_key        TEXT,
  
  -- المحتوى والمستند
  title           TEXT        NOT NULL,
  content         TEXT        NOT NULL,
  file_type       TEXT        DEFAULT 'md' 
                  CHECK (file_type IN ('md', 'txt', 'pdf', 'json')),
  
  -- RAG Embedding — 768 بُعداً لـ Gemini (text-embedding-004)
  embedding       extensions.vector(768),
  chunk_index     INT         DEFAULT 0,
  chunk_total     INT         DEFAULT 1,
  
  -- الحوكمة والتعارض
  version         INT         DEFAULT 1,
  is_active       BOOLEAN     DEFAULT true,
  conflict_status TEXT        DEFAULT 'clean' 
                  CHECK (conflict_status IN ('clean', 'warning', 'blocked')),
  conflict_detail JSONB,
  
  -- التتبع الزمني
  created_by      TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

-- 3. إنشاء فهرس المتجهات الحصين HNSW بدلاً من ivfflat (أسرع كموناً وأعلى دقة)
CREATE INDEX IF NOT EXISTS idx_knowledge_embedding_hnsw 
ON public.knowledge_vault 
USING hnsw (embedding extensions.vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- 4. إنشاء الفهارس التركيبية للاستعلامات السريعة
CREATE INDEX IF NOT EXISTS idx_knowledge_role_layer 
ON public.knowledge_vault(role_key, layer, is_active);

CREATE INDEX IF NOT EXISTS idx_knowledge_conflict 
ON public.knowledge_vault(conflict_status) 
WHERE conflict_status != 'clean';

-- 5. تفعيل Row Level Security (RLS)
ALTER TABLE public.knowledge_vault ENABLE ROW LEVEL SECURITY;

-- سياسات الوصول الآمنة
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow read access to knowledge_vault for authenticated users') THEN
        CREATE POLICY "Allow read access to knowledge_vault for authenticated users" 
        ON public.knowledge_vault FOR SELECT TO authenticated, service_role USING (true);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow full manage to knowledge_vault for service_role') THEN
        CREATE POLICY "Allow full manage to knowledge_vault for service_role" 
        ON public.knowledge_vault FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
END $$;

-- 6. إنشاء دالة RAG التكيفية (Adaptive Threshold Search Function)
CREATE OR REPLACE FUNCTION public.search_knowledge_vault_adaptive(
  p_query_embedding extensions.vector(768),
  p_role_key        TEXT    DEFAULT NULL,
  p_layer           TEXT    DEFAULT 'role',
  p_threshold       FLOAT   DEFAULT 0.70,
  p_fallback_threshold FLOAT DEFAULT 0.55,
  p_top_k           INT     DEFAULT 5
)
RETURNS TABLE (
  id              UUID,
  title           TEXT,
  content         TEXT,
  similarity      FLOAT,
  conflict_status TEXT,
  used_fallback   BOOLEAN
)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_count INT;
BEGIN
  -- المحاولة الأولى بالعتبة الأساسية
  RETURN QUERY
  SELECT 
    kv.id,
    kv.title,
    kv.content,
    (1 - (kv.embedding <=> p_query_embedding))::FLOAT AS similarity,
    kv.conflict_status,
    false AS used_fallback
  FROM public.knowledge_vault kv
  WHERE 
    kv.is_active = true
    AND kv.layer = p_layer
    AND (p_role_key IS NULL OR kv.role_key = p_role_key)
    AND (1 - (kv.embedding <=> p_query_embedding)) >= p_threshold
  ORDER BY kv.embedding <=> p_query_embedding
  LIMIT p_top_k;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  -- التراجع التكيفي المرن إذا كانت النتائج أقل من نتيجتين
  IF v_count < 2 AND p_fallback_threshold < p_threshold THEN
    RETURN QUERY
    SELECT 
      kv.id,
      kv.title,
      kv.content,
      (1 - (kv.embedding <=> p_query_embedding))::FLOAT AS similarity,
      kv.conflict_status,
      true AS used_fallback
    FROM public.knowledge_vault kv
    WHERE 
      kv.is_active = true
      AND kv.layer = p_layer
      AND (p_role_key IS NULL OR kv.role_key = p_role_key)
      AND (1 - (kv.embedding <=> p_query_embedding)) >= p_fallback_threshold
      AND (1 - (kv.embedding <=> p_query_embedding)) < p_threshold
    ORDER BY kv.embedding <=> p_query_embedding
    LIMIT (p_top_k - v_count);
  END IF;
END;
$$;

-- 7. تحديث عتبات RAG للأدوار الحساسة في agent_metadata_catalog
UPDATE public.agent_metadata_catalog 
SET rag_threshold = 0.75,
    updated_at = NOW()
WHERE category IN ('finance', 'accounting', 'inventory') 
   OR role IN ('data_fetcher', 'synthesizer');
