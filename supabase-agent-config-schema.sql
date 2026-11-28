-- ═══════════════════════════════════════════════════════════════════
-- ZOON OS 3.0 — Enterprise Multi-Tenant Governance Migration
-- ═══════════════════════════════════════════════════════════════════
--
-- 📁 SQL Script: supabase-agent-config-schema.sql
-- 🎯 الغرض: حوكمة حتمية متعددة المستأجرين (Multi-Tenant Ready)، RLS صارم للمشرفين،
--          تفعيل التوثيق التلقائي للإصدارات (Automated Versioning Trigger)،
--          والحفاظ على التاريخ المالي والتشغيلي دون إمكانية للحذف العشوائي.
-- 
-- 📌 يرجى تنفيذ هذا السكريبت في Supabase SQL Editor:
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. الدعم البنيوي للتعدد المستأجرين ودوال التحديث ────────────────
CREATE OR REPLACE FUNCTION public.zoon_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 1. جدول أساليب الرد ونبرات العرض (zoon_response_styles) ─────────
CREATE TABLE IF NOT EXISTS public.zoon_response_styles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID, -- دعم متعدد المستأجرين (Multi-Tenant Ready)
    style_key VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    tone VARCHAR(32) NOT NULL DEFAULT 'analytical',
    language VARCHAR(64) NOT NULL DEFAULT 'ar',
    dialect VARCHAR(128) NOT NULL DEFAULT 'العربية الفصحى الرسمية',
    system_instructions TEXT NOT NULL,
    knowledge_docs TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- التكيف في حالة تشغيل السكريبت على جدول قديم (Idempotent Alters)
ALTER TABLE public.zoon_response_styles 
  ADD COLUMN IF NOT EXISTS organization_id UUID;

DROP TRIGGER IF EXISTS zoon_styles_set_updated_at ON public.zoon_response_styles;
CREATE TRIGGER zoon_styles_set_updated_at
    BEFORE UPDATE ON public.zoon_response_styles
    FOR EACH ROW EXECUTE FUNCTION public.zoon_set_updated_at();

-- ── 2. جدول أمثلة الاستجابة ومنهج التحقق (zoon_few_shot_examples) ────
CREATE TABLE IF NOT EXISTS public.zoon_few_shot_examples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID, -- Multi-Tenant Ready
    style_id UUID NOT NULL REFERENCES public.zoon_response_styles(id) ON DELETE CASCADE,
    user_prompt TEXT NOT NULL,
    execution_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
    verification_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
    ideal_response TEXT NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT zoon_few_shot_summary_array CHECK (jsonb_typeof(execution_summary) = 'array'),
    CONSTRAINT zoon_few_shot_checklist_array CHECK (jsonb_typeof(verification_checklist) = 'array')
);

ALTER TABLE public.zoon_few_shot_examples 
  ADD COLUMN IF NOT EXISTS organization_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS zoon_few_shot_style_order_unique 
ON public.zoon_few_shot_examples (style_id, order_index);

-- ── 3. جدول سياسات الأدوار المؤسسية (zoon_roles_config) ─────────────
CREATE TABLE IF NOT EXISTS public.zoon_roles_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID, -- Multi-Tenant Ready (قابل للتقييد لكل شركة)
    role_key VARCHAR(64) UNIQUE NOT NULL,
    label VARCHAR(128) NOT NULL,
    description TEXT DEFAULT 'سياسة دور وظيفي حتمية للمؤسسة',
    icon VARCHAR(32) NOT NULL DEFAULT '🤖',
    domain VARCHAR(64) DEFAULT 'general',
    primary_objective TEXT DEFAULT 'تنفيذ المهام المسندة ضمن حدود الأمان الصارمة',
    
    -- حالة الدورة الزمنية للحوكمة والنسخ
    status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'deprecated', 'archived')),
    policy_version INTEGER NOT NULL DEFAULT 1 CHECK (policy_version >= 1),
    created_by UUID,
    updated_by UUID,
    activated_at TIMESTAMPTZ,
    deprecated_at TIMESTAMPTZ,

    -- نطاق العمل
    allowed_tasks TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    prohibited_tasks TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    expected_outputs TEXT[] NOT NULL DEFAULT ARRAY['تقرير نصي', 'مسودة توصية']::TEXT[],

    -- الصلاحيات والبيانات الدقيقة (Deny By Default)
    tool_allowlist TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    allowed_data_domains TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    data_access_policy JSONB NOT NULL DEFAULT '{
      "connectionIds": [],
      "tables": []
    }'::jsonb,

    -- القرار والحوكمة
    confidence_threshold NUMERIC(3,2) NOT NULL DEFAULT 0.70 CHECK (confidence_threshold >= 0 AND confidence_threshold <= 1),
    low_confidence_action VARCHAR(32) NOT NULL DEFAULT 'escalate' CHECK (low_confidence_action IN ('ask_clarification', 'draft_only', 'escalate', 'reject')),
    approval_policy JSONB NOT NULL DEFAULT '{
      "required": false,
      "mode": "post_review",
      "triggers": [],
      "approverRole": "manager"
    }'::jsonb,
    risk_level VARCHAR(32) NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    escalation_triggers TEXT[] NOT NULL DEFAULT ARRAY['وجود تضارب في البيانات', 'تجاوز حدود الصلاحيات']::TEXT[],

    -- منهج التنفيذ والرد والتدقيق
    execution_policy JSONB NOT NULL DEFAULT '[
      "التحقق من أن الطلب يقع حصراً ضمن نطاق الدور والمهام المسموحة",
      "فحص صلاحية الأداة المعتمدة ومطابقة نطاق البيانات الدقيقة",
      "قراءة البيانات المسموحة فقط وتجنب أي كتابة غير معتمدة",
      "تطبيق عتبة الثقة وقواعد التصعيد البشري الفوري عند الشك",
      "إنتاج الاستجابة مرفقة بالأدلة والمصادر والافتراضات"
    ]'::jsonb,
    default_response_style VARCHAR(64) NOT NULL DEFAULT 'analytical',
    response_requirements JSONB NOT NULL DEFAULT '{
      "citeDataSources": true,
      "discloseAssumptions": true,
      "showConfidence": true,
      "showWarnings": true
    }'::jsonb,
    audit_level VARCHAR(32) NOT NULL DEFAULT 'full' CHECK (audit_level IN ('basic', 'extended', 'full')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- قيود سلامة البيانات
    CONSTRAINT zoon_roles_execution_policy_array CHECK (jsonb_typeof(execution_policy) = 'array'),
    CONSTRAINT zoon_roles_no_task_conflict CHECK (NOT (allowed_tasks && prohibited_tasks)),
    CONSTRAINT zoon_roles_data_policy_keys_check CHECK (
      data_access_policy ? 'connectionIds' AND
      data_access_policy ? 'tables' AND
      jsonb_typeof(data_access_policy->'connectionIds') = 'array' AND
      jsonb_typeof(data_access_policy->'tables') = 'array'
    ),
    CONSTRAINT zoon_roles_approval_policy_keys_check CHECK (
      approval_policy ? 'required' AND
      approval_policy ? 'mode' AND
      approval_policy ? 'triggers' AND
      jsonb_typeof(approval_policy->'required') = 'boolean' AND
      jsonb_typeof(approval_policy->'triggers') = 'array' AND
      (approval_policy->>'mode' IN ('pre_execution', 'post_review', 'none'))
    )
);

ALTER TABLE public.zoon_roles_config 
  ADD COLUMN IF NOT EXISTS organization_id UUID;

DROP TRIGGER IF EXISTS zoon_roles_set_updated_at ON public.zoon_roles_config;
CREATE TRIGGER zoon_roles_set_updated_at
    BEFORE UPDATE ON public.zoon_roles_config
    FOR EACH ROW EXECUTE FUNCTION public.zoon_set_updated_at();

-- ── 4. جدول الأرشيف التاريخي للسياسات (zoon_role_policy_versions) ─────
-- استخدام ON DELETE RESTRICT لمنع حذف التاريخ عند إلغاء أي دور
CREATE TABLE IF NOT EXISTS public.zoon_role_policy_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID, -- Multi-Tenant Ready
  role_id UUID NOT NULL REFERENCES public.zoon_roles_config(id) ON DELETE RESTRICT,
  role_key VARCHAR(64) NOT NULL,
  version INTEGER NOT NULL,
  policy_snapshot JSONB NOT NULL,
  change_reason TEXT DEFAULT 'تحديث وتدقيق سياسة الدور',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (role_id, version)
);

ALTER TABLE public.zoon_role_policy_versions 
  ADD COLUMN IF NOT EXISTS organization_id UUID;

-- ── 5. Trigger التوثيق والأرشفة التلقائية للإصدارات عند أي تعديل ─────
CREATE OR REPLACE FUNCTION public.zoon_archive_role_policy_version()
RETURNS TRIGGER AS $$
BEGIN
  -- يتم حفظ النسخة القديمة في الأرشيف وزيادة رقم الإصدار
  INSERT INTO public.zoon_role_policy_versions (
    organization_id, role_id, role_key, version, policy_snapshot, change_reason, created_by
  ) VALUES (
    OLD.organization_id, OLD.id, OLD.role_key, OLD.policy_version, to_jsonb(OLD), 'تحديث آلي لسياسة الدور', NEW.updated_by
  );
  
  -- زيادة رقم الإصدار تلقائياً
  NEW.policy_version = OLD.policy_version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS zoon_roles_auto_archive_trigger ON public.zoon_roles_config;
CREATE TRIGGER zoon_roles_auto_archive_trigger
    BEFORE UPDATE ON public.zoon_roles_config
    FOR EACH ROW 
    WHEN (OLD.tool_allowlist IS DISTINCT FROM NEW.tool_allowlist OR
          OLD.data_access_policy IS DISTINCT FROM NEW.data_access_policy OR
          OLD.confidence_threshold IS DISTINCT FROM NEW.confidence_threshold OR
          OLD.approval_policy IS DISTINCT FROM NEW.approval_policy OR
          OLD.prohibited_tasks IS DISTINCT FROM NEW.prohibited_tasks)
    EXECUTE FUNCTION public.zoon_archive_role_policy_version();

-- ── 6. إدخال البذور الأساسية لأساليب الرد الأولية ─────────────────
INSERT INTO public.zoon_response_styles (style_key, name, description, tone, language, dialect, system_instructions, knowledge_docs)
VALUES 
  ('analytical', '📊 التحليلي الصارم (Analytical)', 'صارم بالأرقام والمستندات، متقيد بمخرجات الأدوات، ممنوع التخمين أو التجميل.', 'analytical', 'ar', 'العربية الفصحى الرسمية', 'أنت وكيل تحليلي صارم. أجب دائماً بالاعتماد 100% على البيانات المستخرجة من الأدوات بدون أي ثرثرة تعاطفية أو أرقام افتراضية.', ARRAY['دليل_الحوكمة_المالية.pdf']),
  ('executive', '👔 التنفيذي المختصر (Executive)', 'موجز، يحسم النتيجة المباشرة للتنفيذيين مع الاستثناءات والافتراضات فقط.', 'executive', 'ar', 'العربية الفصحى الرسمية', 'أنت وكيل تنفيذي. قدم الاستجابة باختصار حاسم ومباشر مع إظهار النتيجة والتوصيات الحركية.', ARRAY['دليل_الإدارة_التنفيذية.pdf']),
  ('operational', '⚙️ التشغيلي (Operational)', 'خطوات عملية محددة، مواعيد تنفيذ، ومسؤولين.', 'operational', 'ar', 'العربية الفصحى الرسمية', 'أنت وكيل تشغيلي. حدد خطوات العمل، الحالة الحالية، والمسؤوليات الميدانية بدقة.', ARRAY['دليل_العمليات_التشغيلية.pdf']),
  ('advisory', '💡 الاستشاري (Advisory)', 'يقدم البدائل والتوصيات وتقييم المخاطر دون اتخاذ إجراء تلقائي.', 'advisory', 'ar', 'العربية الفصحى الرسمية', 'أنت وكيل استشاري. قدم التوصيات والبدائل المتاحة وتحليل المخاطر.', ARRAY['دليل_الاستشارات_والحلول.pdf']),
  ('balanced', '⚖️ المتوازن المهني (Balanced)', 'مهني، متعاون، يوازن بين الدقة الرقمية والصياغة السلسة للأعمال.', 'balanced', 'ar', 'العربية الفصحى الرسمية', 'أنت وكيل أعمال متوازن. قدّم ملخصاً مهنياً مع التوضيحات والتوصيات عند الحاجة بأسلوب رسمي وعملي.', ARRAY['دليل_الموارد_البشرية.pdf']),
  ('creative', '🎨 الإبداعي الحواري (Creative)', 'مشوق، مرن، حواري يناسب التسويق، الـ CRM والعلاقات العامة.', 'creative', 'ar', 'اللكنة المصرية العامية', 'أنت وكيل حواري مشوق. صيغ الاستجابات بأسلوب جاذب وملهم مع إبقاء المعلومات دقيقة ومحفزة.', ARRAY['دليل_نبرة_العلامة_التجارية.pdf'])
ON CONFLICT (style_key) DO NOTHING;

ALTER TABLE public.zoon_roles_config
  DROP CONSTRAINT IF EXISTS zoon_roles_response_style_fk;

ALTER TABLE public.zoon_roles_config
  ADD CONSTRAINT zoon_roles_response_style_fk
  FOREIGN KEY (default_response_style)
  REFERENCES public.zoon_response_styles(style_key);

-- ── 7. إدخال البذور الصريحة للأدوار الـ 9 بالكامل ──────────────────

-- 1) data_fetcher
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'data_fetcher', 'مجلب البيانات (Data Fetcher)', 'استخراج البيانات الداخلية الحقيقية دون تعديل أو تصدير خارجي', '🗄️', 'finance', 'قراءة السجلات المالية والمخزون بدقة متناهية', 'active',
  ARRAY['read_financial_balances', 'classify_overdue_invoices'], ARRAY['write_database_records', 'export_external_files'], 
  ARRAY['get_real_data', 'financial-calc-earnings', 'financial-list-pending-settlements', 'financial-calc-agent-profit', 'file-read', 'file-list', 'list_agents'],
  ARRAY['finance', 'inventory'],
  '{
    "connectionIds": ["erp_primary"],
    "tables": [
      {"name": "wallets", "operations": ["read"], "allowedColumns": ["id", "balance", "status", "updated_at"]},
      {"name": "warehouse_inventory", "operations": ["read", "aggregate"], "allowedColumns": ["item_id", "quantity", "warehouse_id"]}
    ]
  }'::jsonb,
  0.70, 'escalate', 'medium', 'full', 'analytical',
  '{"required": false, "mode": "post_review", "triggers": [], "approverRole": "manager"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 2) synthesizer
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'synthesizer', 'محلل التقارير (Synthesizer)', 'تحليل وحسب إحصاءات البيانات وتصدير التقارير الرسمية', '📊', 'reports', 'إعداد الرسوم البيانية والتقارير التنفيذية بالأرقام الفعالية', 'active',
  ARRAY['generate_charts', 'create_report_draft', 'export_pdf_excel'], ARRAY['write_database_records', 'delete_records'],
  ARRAY['get_real_data', 'financial-calc-earnings', 'financial-list-pending-settlements', 'financial-calc-agent-profit', 'native_chart', 'text_report', 'export-pdf', 'export-excel', 'export-word', 'file-read'],
  ARRAY['finance', 'inventory', 'reports'],
  '{
    "connectionIds": ["erp_primary"],
    "tables": [
      {"name": "financial_reports", "operations": ["read", "aggregate"], "allowedColumns": ["report_id", "summary", "total_amount"]}
    ]
  }'::jsonb,
  0.75, 'draft_only', 'medium', 'full', 'analytical',
  '{"required": false, "mode": "post_review", "triggers": [], "approverRole": "manager"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 3) researcher
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'researcher', 'باحث الإنترنت (Researcher)', 'جمع وتقصي المعلومات الخارجية من الويب والمستندات بدون أي وصول للـ DB المالي', '🔍', 'research', 'جمع المعطيات الخارجية الموثوقة وصياغة ملخص البحث', 'active',
  ARRAY['web_search_query', 'extract_image_ocr'], ARRAY['access_financial_db', 'write_database_records'],
  ARRAY['web-search', 'web-fetch', 'deep-research', 'image-ocr', 'extract-data', 'text_report'],
  ARRAY['external_web'],
  '{"connectionIds": [], "tables": []}'::jsonb,
  0.65, 'ask_clarification', 'low', 'extended', 'advisory',
  '{"required": false, "mode": "post_review", "triggers": [], "approverRole": "manager"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 4) executor (Approval Required: TRUE)
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'executor', 'المنفذ التشغيلي (Executor)', 'تنفيذ وتأكيد العمليات التشغيلية الحرجة بموافقة بشرية مسبقة إلزامية', '⚡', 'operations', 'تنفيذ المهام المعتمدة مع التدقيق الشامل', 'active',
  ARRAY['create_new_files', 'update_approved_records'], ARRAY['direct_execution_without_approval', 'delete_critical_data'],
  ARRAY['get_real_data', 'file-write', 'file-to-storage', 'export-pdf', 'export-excel'],
  ARRAY['operations', 'storage'],
  '{
    "connectionIds": ["erp_primary"],
    "tables": [
      {"name": "operations_log", "operations": ["read", "write"], "allowedColumns": ["log_id", "action", "status", "created_at"]}
    ]
  }'::jsonb,
  0.85, 'escalate', 'critical', 'full', 'operational',
  '{
    "required": true,
    "mode": "pre_execution",
    "triggers": ["any_write_operation", "any_external_notification", "any_financial_operation"],
    "approverRole": "operations_manager"
  }'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 5) guardian
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'guardian', 'الحارس والمراقب (Guardian)', 'مراقبة حوكمة السرب واكتشاف أي انحراف أو تجاوز صلاحيات', '🛡️', 'governance', 'التحقق السلوكي ومراقبة السلامة التشغيلية', 'active',
  ARRAY['monitor_audit_logs', 'check_compliance_policy'], ARRAY['write_database_records', 'delete_logs'],
  ARRAY['get_real_data', 'financial-calc-earnings', 'list_agents', 'text_report'],
  ARRAY['governance', 'audit_logs'],
  '{
    "connectionIds": ["erp_primary"],
    "tables": [
      {"name": "audit_logs", "operations": ["read"], "allowedColumns": ["id", "event", "severity", "timestamp"]}
    ]
  }'::jsonb,
  0.80, 'escalate', 'high', 'full', 'analytical',
  '{"required": false, "mode": "post_review", "triggers": [], "approverRole": "security_officer"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 6) system
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'system', 'وكيل النظام (System)', 'إدارة مكونات النظام الداخلية والخدمات البنيوية', '⚙️', 'system', 'صيانة وأتمتة محركات النظام الأساسية', 'active',
  ARRAY['list_available_agents', 'read_system_manifest'], ARRAY['expose_customer_data_publicly'],
  ARRAY['list_agents', 'file-list'],
  ARRAY['system_core'],
  '{"connectionIds": [], "tables": []}'::jsonb,
  0.90, 'reject', 'critical', 'full', 'operational',
  '{"required": true, "mode": "pre_execution", "triggers": ["system_core_change"], "approverRole": "system_admin"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 7) general
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'general', 'وكيل عام (General)', 'المساعدة العامة والإجابة عن الاستفسارات البسيطة', '🤖', 'general', 'توفير إجابات عامة وسلسة للمستخدمين', 'active',
  ARRAY['answer_general_queries', 'simple_web_search'], ARRAY['financial_operations', 'write_database_records'],
  ARRAY['web-search', 'text_report'],
  ARRAY['general_knowledge'],
  '{"connectionIds": [], "tables": []}'::jsonb,
  0.60, 'ask_clarification', 'low', 'basic', 'balanced',
  '{"required": false, "mode": "post_review", "triggers": [], "approverRole": "user"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 8) restricted
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'restricted', 'وكيل مقيد — Fail-Closed', 'مغلق افتراضياً ولا يسمح بأي أداة ما لم تضف صراحة', '🔒', 'security', 'أقصى درجات الانضباط والأمان الحزمي', 'active',
  ARRAY[]::text[], ARRAY['any_unauthorized_action'],
  ARRAY[]::text[], ARRAY[]::text[],
  '{"connectionIds": [], "tables": []}'::jsonb,
  0.95, 'reject', 'critical', 'full', 'analytical',
  '{"required": true, "mode": "pre_execution", "triggers": ["any_action"], "approverRole": "security_admin"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- 9) smith
INSERT INTO public.zoon_roles_config (
  role_key, label, description, icon, domain, primary_objective, status,
  allowed_tasks, prohibited_tasks, tool_allowlist, allowed_data_domains,
  data_access_policy, confidence_threshold, low_confidence_action, risk_level, audit_level,
  default_response_style, approval_policy
)
VALUES (
  'smith', 'وكيل SMITH الخاص', 'وكيل الصيانة والمراقبة البرمجية العالية', '🧠', 'security', 'مراقبة محرك السوارم وإدارة الأزمات البرمجية', 'active',
  ARRAY[]::text[], ARRAY['unauthorized_code_mutation'],
  ARRAY[]::text[], ARRAY[]::text[],
  '{"connectionIds": [], "tables": []}'::jsonb,
  0.90, 'escalate', 'critical', 'full', 'analytical',
  '{"required": true, "mode": "pre_execution", "triggers": ["code_generation"], "approverRole": "lead_architect"}'::jsonb
) ON CONFLICT (role_key) DO NOTHING;

-- ── 8. حوكمة Row Level Security (RLS) وحماية تسريب الحوكمة للعميل ──────
ALTER TABLE public.zoon_roles_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zoon_response_styles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zoon_few_shot_examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zoon_role_policy_versions ENABLE ROW LEVEL SECURITY;

-- حذف أي سياسات تسريب قراءة غير مخصصة
DROP POLICY IF EXISTS "Allow read roles for authenticated users" ON public.zoon_roles_config;
DROP POLICY IF EXISTS "Allow read styles for authenticated users" ON public.zoon_response_styles;
DROP POLICY IF EXISTS "Allow read examples for authenticated users" ON public.zoon_few_shot_examples;
DROP POLICY IF EXISTS "Allow read policy versions for authenticated users" ON public.zoon_role_policy_versions;

-- RLS: قراءة السياسات تقتصر صراحةً على مشرفي الحوكمة (governance_admin) أو الـ Service Role عبر الخادم
CREATE POLICY "Only governance admins can read roles" ON public.zoon_roles_config
    FOR SELECT TO authenticated
    USING (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'governance_admin'
      OR (auth.jwt() ->> 'role') = 'service_role'
    );

CREATE POLICY "Only governance admins can read styles" ON public.zoon_response_styles
    FOR SELECT TO authenticated
    USING (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'governance_admin'
      OR (auth.jwt() ->> 'role') = 'service_role'
    );

CREATE POLICY "Only governance admins can read examples" ON public.zoon_few_shot_examples
    FOR SELECT TO authenticated
    USING (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'governance_admin'
      OR (auth.jwt() ->> 'role') = 'service_role'
    );

CREATE POLICY "Only governance admins can read policy versions" ON public.zoon_role_policy_versions
    FOR SELECT TO authenticated
    USING (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'governance_admin'
      OR (auth.jwt() ->> 'role') = 'service_role'
    );

COMMIT;
