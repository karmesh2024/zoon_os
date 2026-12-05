-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — Registered Database Connections Management Schema
-- جدول وحوكمة ملفات تعريف اتصالات قواعد البيانات
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.zoon_database_connections (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id   TEXT        UNIQUE NOT NULL,
    connection_name TEXT        NOT NULL,
    db_engine       TEXT        NOT NULL DEFAULT 'postgresql',
    host            TEXT,
    port            TEXT,
    db_name         TEXT,
    username        TEXT,
    custom_dsn      TEXT        NOT NULL,
    ssl_mode        TEXT        DEFAULT 'require',
    is_active       BOOLEAN     DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Trigger لتحديث updated_at
CREATE OR REPLACE FUNCTION public.update_zoon_db_connections_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zoon_db_connections_updated_at ON public.zoon_database_connections;
CREATE TRIGGER trg_zoon_db_connections_updated_at
    BEFORE UPDATE ON public.zoon_database_connections
    FOR EACH ROW
    EXECUTE FUNCTION public.update_zoon_db_connections_updated_at();

-- RLS Policy
ALTER TABLE public.zoon_database_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_access_db_connections"
    ON public.zoon_database_connections
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- لا توجد بيانات اتصال افتراضية أو كلمات مرور داخل المستودع.
-- لا تُضف PostgreSQL DSN أو كلمة مرور إلى هذا الملف أو إلى Git.
-- يجب توفير اتصال الاختبار Neon عبر NEON_TEST_DATABASE_URL في بيئة محلية
-- غير متعقبة (مثل ملف .env.local مستثنى من Git)، ثم تمريره من الخادم فقط
-- إلى طبقة إدارة الأسرار/الاتصالات. لا تعرضه للمتصفح ولا تخزنه في سجل Git.
-- اتصال Supabase يُدار من إعدادات Zoon البيئية المنفصلة، وليس من Seed SQL.
-- ملاحظة: custom_dsn حقل legacy؛ يجب ألا يُملأ من واجهة العميل أو يُكشف
-- عبر API. يلزم نقل قيمه إلى Secret Broker قبل اعتماد هذا الجدول إنتاجياً.
