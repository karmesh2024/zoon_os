/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Registered Saved Database Connections API
 * /api/admin/database/connections
 * ═══════════════════════════════════════════════════════════════
 *
 * GET    → جلب قائمة ملفات الاتصالات المحفوظة بالمنظومة (Supabase, Neon, Custom DSN...)
 * POST   → حفظ أو تحديث ملف تعريف اتصال مشفر بمزود جديد
 * DELETE → حذف ملف تعريف اتصال مخصص
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { z } from 'zod';
import {
  enforceProjectScoping,
  resolveAllowedTenantScopes,
} from '@/domains/developer-platform/project-ownership-governance';
import { sanitizeConnectionRecord } from '@/lib/database/resolve-server-dsn';

// ── GET: جلب الاتصالات المحفوظة (بيانات وصفية آمنة بدون DSN أو كلمات مرور) ──

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawProjectId = searchParams.get('projectId') || req.headers.get('x-project-id');
    const projectId = rawProjectId ? decodeURIComponent(rawProjectId) : null;
    const includeSystem = searchParams.get('includeSystem') !== 'false';

    const { data, error } = await (supabaseServiceRole as any)
      .from('zoon_database_connections')
      .select('connection_id, connection_name, db_engine, host, port, db_name, username, ssl_mode, is_system, scope, project_id, organization_id, allowed_tenant_scopes, created_at, updated_at')
      .order('created_at', { ascending: true });

    let conns: any[] = [];
    if (error) {
      // إذا لم يكن الجدول قيد التشغيل بعد، نُرجع بيانات وصفية تأسيسية بدون أي DSN أو أسرار
      conns = [
        {
          connection_id: 'supabase_primary',
          connection_name: 'Supabase Production ERP Database (الرئيسية)',
          db_engine: 'postgresql',
          host: process.env.SUPABASE_DB_HOST || 'managed-supabase-pooler',
          port: '6543',
          db_name: 'postgres',
          username: 'managed_server_credential',
          has_credentials: Boolean(process.env.DIRECT_URL || process.env.DATABASE_URL),
          ssl_mode: 'require',
          is_system: true,
          scope: 'GLOBAL_SYSTEM_CATALOG',
        },
        {
          connection_id: 'odoo_erp_community',
          connection_name: 'Odoo ERP Dev (JSON-RPC)',
          db_engine: 'odoo',
          host: 'odoo.company.internal',
          port: '8069',
          db_name: 'odoo_production',
          username: 'odoo_service_user',
          has_credentials: false,
          ssl_mode: 'disable',
          is_system: true,
          scope: 'GLOBAL_SYSTEM_CATALOG',
        },
        {
          connection_id: 'neon_test_db',
          connection_name: 'Neon Test DB — Sales & Purchasing',
          db_engine: 'postgresql',
          host: process.env.NEON_DB_HOST || 'managed-neon-postgres',
          port: '5432',
          db_name: process.env.NEON_DB_NAME || 'neondb',
          username: 'managed_server_credential',
          has_credentials: Boolean(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL),
          ssl_mode: 'require',
          is_system: true,
          scope: 'GLOBAL_SYSTEM_CATALOG',
        },
      ];
    } else {
      conns = Array.isArray(data) ? [...data] : [];
      if (!conns.some((c: any) => c.connection_id === 'odoo_erp_community' || c.db_engine === 'odoo')) {
        conns.push({
          connection_id: 'odoo_erp_community',
          connection_name: 'Odoo ERP Dev (JSON-RPC)',
          db_engine: 'odoo',
          host: 'odoo.company.internal',
          port: '8069',
          db_name: 'odoo_production',
          username: 'odoo_service_user',
          has_credentials: false,
          ssl_mode: 'disable',
          is_system: true,
          scope: 'GLOBAL_SYSTEM_CATALOG',
        });
      }
    }

    let scopedConns = conns;
    if (projectId && projectId.trim() !== '') {
      scopedConns = enforceProjectScoping(conns, projectId.trim(), {
        allowSystemCatalog: includeSystem,
      });
    }

    // 🔒 تصفية نهائية إلزامية: عدم إرجاع custom_dsn أو أي أسرار للمتصفح
    const safeConnections = scopedConns.map((c: any) => ({
      ...sanitizeConnectionRecord(c),
      has_credentials: c.has_credentials ?? true,
    }));

    return NextResponse.json({
      success: true,
      count: safeConnections.length,
      connections: safeConnections,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `فشل جلب الاتصالات المحفوظة: ${err.message}` },
      { status: 500 }
    );
  }
}

// ── POST: حفظ أو تحديث ملف تعريف اتصال ─────────────────────────────────

const SaveConnectionSchema = z.object({
  connectionId: z.string().min(2, 'معرف الاتصال مطلوب'),
  connectionName: z.string().min(2, 'اسم الاتصال مطلوب'),
  dbEngine: z.string().default('postgresql'),
  host: z.string().optional().default(''),
  port: z.string().optional().default(''),
  dbName: z.string().optional().default(''),
  username: z.string().optional().default(''),
  customDsn: z.string().min(5, 'رابط DSN مطلوب'),
  sslMode: z.string().optional().default('require'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parseResult = SaveConnectionSchema.safeParse(body);

    if (!parseResult.success) {
      const errors = parseResult.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
      return NextResponse.json(
        { success: false, error: `بيانات غير صالحة: ${errors}` },
        { status: 400 }
      );
    }

    const { connectionId, connectionName, dbEngine, host, port, dbName, username, customDsn, sslMode } = parseResult.data;

    const headerProj = req.headers.get('x-project-id');
    const headerOrg = req.headers.get('x-organization-id');
    const rawBody: any = body;
    const projectId = rawBody.projectId || rawBody.project_id || (headerProj ? decodeURIComponent(headerProj) : null);
    const organizationId = rawBody.organizationId || rawBody.organization_id || (headerOrg ? decodeURIComponent(headerOrg) : null);

    // Cross-project mutation guard
    if (projectId) {
      const { data: existing } = await (supabaseServiceRole as any)
        .from('zoon_database_connections')
        .select('connection_id, project_id, is_system')
        .eq('connection_id', connectionId)
        .single();

      if (existing) {
        if (existing.is_system) {
          return NextResponse.json(
            { success: false, error: 'حظر أمني: لا يمكن تعديل اتصال نظام أساسي.', code: 'CANNOT_MUTATE_SYSTEM_CATALOG' },
            { status: 403 }
          );
        }
        if (existing.project_id && existing.project_id !== projectId) {
          return NextResponse.json(
            {
              success: false,
              error: `حظر أمني: ملف الاتصال يتبع المشروع (${existing.project_id}) ولا يمكن تعديله من سياق (${projectId}).`,
              code: 'CROSS_PROJECT_MUTATION_DENIED',
            },
            { status: 403 }
          );
        }
      }
    }

    const payload: any = {
      connection_id: connectionId,
      connection_name: connectionName,
      db_engine: dbEngine,
      host,
      port,
      db_name: dbName,
      username,
      custom_dsn: customDsn,
      ssl_mode: sslMode,
      updated_at: new Date().toISOString(),
    };

    if (projectId) {
      payload.project_id = projectId;
      if (organizationId) payload.organization_id = organizationId;
      payload.allowed_tenant_scopes = resolveAllowedTenantScopes(projectId, organizationId);
    }

    const { data, error } = await (supabaseServiceRole as any)
      .from('zoon_database_connections')
      .upsert(payload, { onConflict: 'connection_id' })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: `فشل حفظ الاتصال في DB: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      connection: sanitizeConnectionRecord(data),
      message: `تم حفظ وإدراج ملف الاتصال (${connectionName}) بنجاح! 💾`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}

// ── DELETE: حذف اتصال محفوظ ─────────────────────────────────────────────

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const connectionId = searchParams.get('connectionId');

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'معرف الاتصال مطلوب' }, { status: 400 });
    }

    const { error } = await (supabaseServiceRole as any)
      .from('zoon_database_connections')
      .delete()
      .eq('connection_id', connectionId);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `تم حذف ملف الاتصال (${connectionId}) بنجاح`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
