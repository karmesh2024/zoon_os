-- ============================================================================
-- Zoon Enterprise AI OS v3.1.4 — Phase BD-PV.1 Track 2
-- Production Supabase Business Domain Schema & Strict RLS Multi-Tenant Isolation
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Business Domains Table
CREATE TABLE IF NOT EXISTS public.business_domains (
    id VARCHAR(64) PRIMARY KEY,
    company_id VARCHAR(64) NOT NULL,
    category VARCHAR(32) NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    owner_name VARCHAR(128) NOT NULL,
    owner_role VARCHAR(128) NOT NULL,
    health_score_pct INT DEFAULT 100,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for business_domains
ALTER TABLE public.business_domains ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only select business_domains belonging to their tenant/company
CREATE POLICY bd_tenant_isolation_select ON public.business_domains
    FOR SELECT
    USING (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'));

-- RLS Policy: Users can only insert/update/delete business_domains belonging to their tenant/company
CREATE POLICY bd_tenant_isolation_all ON public.business_domains
    FOR ALL
    USING (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'))
    WITH CHECK (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'));

-- 2. Business Objects Table (with versioning & supersedes)
CREATE TABLE IF NOT EXISTS public.business_objects (
    id VARCHAR(64) PRIMARY KEY,
    domain_id VARCHAR(64) NOT NULL REFERENCES public.business_domains(id) ON DELETE CASCADE,
    specialization_id VARCHAR(64),
    company_id VARCHAR(64) NOT NULL,
    type_code VARCHAR(64) NOT NULL,
    object_name TEXT NOT NULL,
    canonical_definition TEXT NOT NULL,
    canonical_attributes JSONB NOT NULL DEFAULT '[]'::jsonb,
    authority VARCHAR(32) NOT NULL DEFAULT 'CANONICAL',
    version INT NOT NULL DEFAULT 1,
    supersedes_version_id VARCHAR(64),
    source_mappings JSONB NOT NULL DEFAULT '[]'::jsonb,
    relationships JSONB NOT NULL DEFAULT '[]'::jsonb,
    evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    external_mapping_status VARCHAR(32) NOT NULL DEFAULT 'UNMAPPED',
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.business_objects ENABLE ROW LEVEL SECURITY;

CREATE POLICY bo_tenant_isolation_all ON public.business_objects
    FOR ALL
    USING (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'))
    WITH CHECK (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'));

-- 3. Business Owner Acceptances Table (Governance Event Evidence)
CREATE TABLE IF NOT EXISTS public.business_owner_acceptances (
    acceptance_id VARCHAR(64) PRIMARY KEY,
    company_id VARCHAR(64) NOT NULL,
    domain_id VARCHAR(64) NOT NULL REFERENCES public.business_domains(id) ON DELETE CASCADE,
    owner_actor_id VARCHAR(128) NOT NULL,
    owner_role VARCHAR(128) NOT NULL,
    decision VARCHAR(32) NOT NULL,
    accepted_scope TEXT NOT NULL,
    accepted_version INT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acceptance_note TEXT,
    evidence_reference TEXT NOT NULL,
    previous_state VARCHAR(32) NOT NULL,
    resulting_state VARCHAR(32) NOT NULL,
    authority_escalation_granted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.business_owner_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY boa_tenant_isolation_all ON public.business_owner_acceptances
    FOR ALL
    USING (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'))
    WITH CHECK (company_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id') OR company_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id'));

-- Create Tenant & Domain Indexes for Fast RLS Queries
CREATE INDEX IF NOT EXISTS idx_bd_company ON public.business_domains(company_id);
CREATE INDEX IF NOT EXISTS idx_bo_company ON public.business_objects(company_id);
CREATE INDEX IF NOT EXISTS idx_boa_company ON public.business_owner_acceptances(company_id);
ش