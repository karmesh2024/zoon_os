-- ═══════════════════════════════════════════════════════════════════════════
-- Zoon OS — Saved Database Connections + Secret References
-- Credentials are encrypted server-side and never stored in this SQL file.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.zoon_connection_secrets (
    secret_ref      UUID PRIMARY KEY,
    provider        TEXT NOT NULL,
    key_version     TEXT NOT NULL,
    nonce           TEXT NOT NULL,
    ciphertext      TEXT NOT NULL,
    auth_tag        TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.zoon_connection_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zoon_connection_secrets FROM anon, authenticated;
GRANT ALL ON public.zoon_connection_secrets TO service_role;

CREATE TABLE IF NOT EXISTS public.zoon_database_connections (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id         TEXT UNIQUE NOT NULL,
    connection_name       TEXT NOT NULL,
    db_engine             TEXT NOT NULL DEFAULT 'postgresql',
    host                  TEXT,
    port                  TEXT,
    db_name               TEXT,
    username              TEXT,
    -- Legacy compatibility only. New writes must keep this NULL.
    custom_dsn            TEXT,
    secret_ref            UUID,
    ssl_mode              TEXT DEFAULT 'require',
    is_active             BOOLEAN NOT NULL DEFAULT true,
    is_system             BOOLEAN NOT NULL DEFAULT false,
    scope                 TEXT,
    project_id            TEXT,
    organization_id       TEXT,
    allowed_tenant_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe additive upgrade for installations created by the previous schema.
ALTER TABLE public.zoon_database_connections
    ADD COLUMN IF NOT EXISTS secret_ref UUID,
    ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS scope TEXT,
    ADD COLUMN IF NOT EXISTS project_id TEXT,
    ADD COLUMN IF NOT EXISTS organization_id TEXT,
    ADD COLUMN IF NOT EXISTS allowed_tenant_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN IF NOT EXISTS custom_dsn TEXT;

-- Existing installations may have custom_dsn NOT NULL. New records use secret_ref.
ALTER TABLE public.zoon_database_connections
    ALTER COLUMN custom_dsn DROP NOT NULL;

DO $
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_zoon_db_connections_secret_ref'
          AND conrelid = 'public.zoon_database_connections'::regclass
    ) THEN
        ALTER TABLE public.zoon_database_connections
            ADD CONSTRAINT fk_zoon_db_connections_secret_ref
            FOREIGN KEY (secret_ref)
            REFERENCES public.zoon_connection_secrets(secret_ref)
            ON DELETE SET NULL;
    END IF;
END;
$;

CREATE INDEX IF NOT EXISTS idx_zoon_db_connections_project
    ON public.zoon_database_connections(project_id);
CREATE INDEX IF NOT EXISTS idx_zoon_db_connections_organization
    ON public.zoon_database_connections(organization_id);

-- The application resolves secrets only through its server-side Secret Provider.
ALTER TABLE public.zoon_database_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS authenticated_access_db_connections
    ON public.zoon_database_connections;
REVOKE ALL ON public.zoon_database_connections FROM anon, authenticated;
GRANT ALL ON public.zoon_database_connections TO service_role;

-- Updated-at trigger
CREATE OR REPLACE FUNCTION public.update_zoon_db_connections_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zoon_db_connections_updated_at
    ON public.zoon_database_connections;
CREATE TRIGGER trg_zoon_db_connections_updated_at
    BEFORE UPDATE ON public.zoon_database_connections
    FOR EACH ROW
    EXECUTE FUNCTION public.update_zoon_db_connections_updated_at();

-- Stable saved profiles: connection metadata persists; credentials are supplied
-- by server environment for system profiles or by secret_ref for custom profiles.
INSERT INTO public.zoon_database_connections
    (connection_id, connection_name, db_engine, host, port, db_name, username,
     ssl_mode, is_system, scope)
VALUES
    ('supabase_primary', 'Supabase Production ERP Database (الرئيسية)',
     'postgresql', NULL, '6543', 'postgres', NULL, 'require', true, 'GLOBAL_SYSTEM_CATALOG'),
    ('neon_test_db', 'Neon Test DB — Sales & Purchasing',
     'postgresql', NULL, '5432', 'neondb', NULL, 'require', true, 'GLOBAL_SYSTEM_CATALOG')
ON CONFLICT (connection_id) DO UPDATE
SET connection_name = EXCLUDED.connection_name,
    db_engine = EXCLUDED.db_engine,
    ssl_mode = EXCLUDED.ssl_mode,
    is_system = true,
    scope = EXCLUDED.scope;

-- IMPORTANT:
-- 1. Never put DSNs, passwords, tokens, or private keys in this file or Git.
-- 2. Local development requires ZOON_SECRET_PROVIDER=local-development and
--    ZOON_LOCAL_SECRET_ENCRYPTION_KEY (base64-encoded 32-byte key) in an
--    untracked local environment file. Generate a fresh key locally; do not
--    paste it into chat or commit it.
-- 3. LocalDevelopmentConnectionSecretProvider is disabled in production.
--    Production requires a separately reviewed KMS/HSM/Vault provider adapter.
-- 4. Legacy custom_dsn values are migrated server-side to encrypted secrets
--    when the local provider is configured. Do not read or expose custom_dsn
--    from client code or API responses.
-- 5. No authenticated-user RLS policy is created here. Connection management
--    is available only through authenticated, server-authorized API routes.
