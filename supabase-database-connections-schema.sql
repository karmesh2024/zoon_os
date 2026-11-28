-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — Registered Database Connections Management Schema
-- جدول وحوكمة ملفات تعريف اتصالات قواعد البيانات المشفرة والمحفوظة
-- ═══════════════════════════════════════════════════════════════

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

-- Seed بيانات أولية للاتصالات الأساسية التأسيسية (Supabase & Neon)
INSERT INTO public.zoon_database_connections 
    (connection_id, connection_name, db_engine, host, port, db_name, username, custom_dsn, ssl_mode)
VALUES
    ('supabase_primary', 'Supabase Production ERP Database (الرئيسية)', 'postgresql', 'aws-0-eu-central-1.pooler.supabase.com', '6543', 'postgres', 'postgres.yytjguijpbahrltqjdks', 'postgresql://postgres.yytjguijpbahrltqjdks:ZB31R4WJES6z9886@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=no-verify', 'require'),
    ('neon_test_db', 'Neon Test DB — Sales & Purchasing', 'postgresql', 'ep-shiny-lab-b251m112.c-6.eu-central-1.aws.neon.tech', '5432', 'neondb', 'neondb_owner', 'postgresql://neondb_owner:npg_dyh5VsI2mAIq@ep-shiny-lab-b251m112.c-6.eu-central-1.aws.neon.tech/neondb?sslmode=require', 'require')
ON CONFLICT (connection_id) DO UPDATE
SET 
    connection_name = EXCLUDED.connection_name,
    custom_dsn = EXCLUDED.custom_dsn,
    host = EXCLUDED.host,
    port = EXCLUDED.port,
    db_name = EXCLUDED.db_name,
    username = EXCLUDED.username;
