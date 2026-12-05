-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — Database Connectors & Catalog Metadata Schema
-- جدول وحوكمة كتالوج قواعد البيانات والبيانات الوصفية بالجداول (Metadata)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.zoon_database_catalog_metadata (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name     TEXT        NOT NULL,
    connection_id  TEXT        NOT NULL DEFAULT 'supabase_primary',
    label_ar       TEXT        NOT NULL,
    description_ar TEXT,
    category       TEXT        NOT NULL DEFAULT 'general', 
    -- التصنيفات: finance | purchasing | warehouse | logistics | geographic | products | system | general
    
    sensitivity    TEXT        NOT NULL DEFAULT 'internal',
    -- الحساسية: public | internal | confidential | restricted
    
    tags           TEXT[]      DEFAULT ARRAY[]::TEXT[],
    is_active      BOOLEAN     NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- منع تكرار نفس اسم الجدول لنفس الاتصال
    UNIQUE (connection_id, table_name)
);

-- Trigger لتحديث updated_at تلقائياً
CREATE OR REPLACE FUNCTION public.update_db_catalog_metadata_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_db_catalog_metadata_updated_at ON public.zoon_database_catalog_metadata;
CREATE TRIGGER trg_db_catalog_metadata_updated_at
    BEFORE UPDATE ON public.zoon_database_catalog_metadata
    FOR EACH ROW
    EXECUTE FUNCTION public.update_db_catalog_metadata_updated_at();

-- RLS Policy
ALTER TABLE public.zoon_database_catalog_metadata ENABLE ROW LEVEL SECURITY;

-- Catalog metadata is accessed only through server-authorized Zoon APIs.
DROP POLICY IF EXISTS authenticated_access_db_catalog_metadata
    ON public.zoon_database_catalog_metadata;
REVOKE ALL ON public.zoon_database_catalog_metadata FROM anon, authenticated;
GRANT ALL ON public.zoon_database_catalog_metadata TO service_role;

-- Seed بيانات أولية للجداول الأساسية التأسيسية
INSERT INTO public.zoon_database_catalog_metadata 
    (connection_id, table_name, label_ar, description_ar, category, sensitivity)
VALUES
    ('supabase_primary', 'provinces', 'المحافظات والنطاقات الجغرافية', 'بيانات وسجلات المحافظات والنطاقات الإدارية الرسمية', 'geographic', 'public'),
    ('supabase_primary', 'regions', 'المناطق والمراكز الإدارية', 'بيانات المناطق والمراكز والمحافظات الفرعية', 'geographic', 'public'),
    ('supabase_primary', 'cities', 'المدن والحيّوز السكنية', 'قائمة المدن والأحياء والنطاقات التابعة للمحافظات', 'geographic', 'public'),
    ('supabase_primary', 'wallets', 'المحافظ المالية والأرصدة', 'محافظ الحسابات المعتمدة وحركاتها وأرصدتها المالية', 'finance', 'confidential'),
    ('supabase_primary', 'wallet_transactions', 'سجل حركات ومعاملات المحافظ', 'سجل جميع المعاملات والإيداعات والسحبيات المالية', 'finance', 'confidential'),
    ('supabase_primary', 'suppliers', 'سجل الموردين المعتمدين', 'قائمة الموردين المعتمدين وتفاصيل الاتصال بهم', 'purchasing', 'internal'),
    ('supabase_primary', 'supplier_financial_details', 'الحدود الائتمانية ومستحقات الموردين', 'تفاصيل الحسابات والحدود الائتمانية والمستحقات للموردين', 'finance', 'confidential'),
    ('supabase_primary', 'warehouses', 'المستودعات والمخازن الرئيسية', 'سجل وتفاصيل ومواقع المستودعات والمخازن', 'warehouse', 'internal'),
    ('supabase_primary', 'warehouse_inventory', 'جرد المواد والمنتجات في المخازن', 'كميات جرد المنتجات والمواد المتوفرة في المخازن', 'warehouse', 'internal'),
    ('supabase_primary', 'warehouse_invoices', 'فواتير ومستندات المستودعات', 'فواتير الصرف والإضافة والتوريد الخاصة بالخازن', 'warehouse', 'internal'),
    ('supabase_primary', 'product_categories', 'تصنيفات المنتجات الفرعية', 'شجرة وفئات التصنيفات الفرعية للمنتجات', 'products', 'public'),
    ('supabase_primary', 'product_main_categories', 'التصنيفات الرئيسية للمنتجات', 'التصنيفات الكبرى والقطاعات الرئيسية للمنتجات', 'products', 'public'),
    ('supabase_primary', 'purchase_orders', 'أوامر الشراء والتوريد', 'سجلات وتفاصيل وحالات أوامر الشراء والطلب', 'purchasing', 'internal'),
    ('supabase_primary', 'delivery_time_estimates', 'تقديرات ومواعيد خدمات التوصيل', 'مواعيد وتقديرات متوسط سرعة وتكلفة التوصيل', 'logistics', 'internal'),
    ('supabase_primary', 'zoon_agents', 'سجل إعدادات وكلاء المنظومة', 'سجل جميع وكلاء المنظومة المفعلين وسير أعمالهم', 'system', 'restricted'),
    ('supabase_primary', 'agent_memory', 'مستودع الذاكرة الدلالية والـ Vector Embeddings', 'تخزين الذاكرة الدلالية طويلة المدى والمتجهات', 'system', 'restricted')
ON CONFLICT (connection_id, table_name) DO UPDATE
SET 
    label_ar = EXCLUDED.label_ar,
    description_ar = EXCLUDED.description_ar,
    category = EXCLUDED.category,
    sensitivity = EXCLUDED.sensitivity;
