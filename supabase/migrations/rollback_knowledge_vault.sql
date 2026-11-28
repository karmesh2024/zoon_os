-- ═══════════════════════════════════════════════════════════════════
-- ZOON OS 3.0 — Knowledge Vault v2.1 Rollback Script
-- 📁 supabase/migrations/rollback_knowledge_vault.sql
-- 🎯 Purpose: Safe emergency rollback for knowledge_vault migration
-- ═══════════════════════════════════════════════════════════════════

-- 1. إسقاط دالة البحث التكيفية
DROP FUNCTION IF EXISTS public.search_knowledge_vault_adaptive(extensions.vector(768), TEXT, TEXT, FLOAT, FLOAT, INT);

-- 2. إزالة سياسات الـ RLS
DROP POLICY IF EXISTS "Allow read access to knowledge_vault for authenticated users" ON public.knowledge_vault;
DROP POLICY IF EXISTS "Allow full manage to knowledge_vault for service_role" ON public.knowledge_vault;

-- 3. إسقاط الفهارس
DROP INDEX IF EXISTS public.idx_knowledge_embedding_hnsw;
DROP INDEX IF EXISTS public.idx_knowledge_role_layer;
DROP INDEX IF EXISTS public.idx_knowledge_conflict;

-- 4. إسقاط جدول knowledge_vault
DROP TABLE IF EXISTS public.knowledge_vault CASCADE;

-- 5. إرجاع عتبة rag_threshold لقيمتها الافتراضية سابقة
UPDATE public.agent_metadata_catalog 
SET rag_threshold = 0.45 
WHERE rag_threshold = 0.75;
