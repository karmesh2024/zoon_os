/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Database Catalog & Metadata API (Refactored with Adapter Pattern)
 * /api/admin/database/catalog
 * ═══════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { authorizeDatabaseAdmin } from '@/lib/database/require-database-admin';
import { createAdapter } from '@/core/database/adapters/connection-factory';
import { resolveServerDsn } from '@/lib/database/resolve-server-dsn';
import { z } from 'zod';

// ── GET: جلب الكتالوج الكامل للجداول بواسطة Database Adapter Pattern ─────────

export async function GET(req: NextRequest) {
  const startTime = Date.now();
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: 'غير مصرح بإدارة كتالوج قواعد البيانات.', code: auth.code }, { status: auth.status });
  try {
    const { searchParams } = new URL(req.url);
    const connectionId = searchParams.get('connectionId') || 'supabase_primary';
    const connectionName = searchParams.get('connectionName') || 'قاعدة البيانات';
    const filterCategory = searchParams.get('category');
    const search = searchParams.get('search')?.toLowerCase() || '';

    // 1. جلب البيانات الوصفية المخزنة من Supabase DB
    const { data: savedMeta } = await (getSupabaseAdmin() as any)
      .from('zoon_database_catalog_metadata')
      .select('*')
      .eq('connection_id', connectionId);

    const metaMap = new Map<string, any>();
    if (savedMeta && Array.isArray(savedMeta)) {
      savedMeta.forEach(m => metaMap.set(m.table_name, m));
    }

    // 2. تحديد DSN الاتصال المستهدف على الخادم حصراً
    const connectionString = await resolveServerDsn({ connectionId });

    if (!connectionString) {
      return NextResponse.json({ success: false, error: 'نص الاتصال DSN غير متوفر' }, { status: 400 });
    }

    // ⚡ استخدام محول قواعد البيانات الشامل (Database Adapter Factory)
    const adapter = await createAdapter(connectionString);
    const rawCatalog = await adapter.getCatalog();
    await adapter.disconnect();

    // 3. دمج الجداول الحقيقية مع البيانات الوصفية والـ Metadata
    let catalog = rawCatalog.map(t => {
      const meta = metaMap.get(t.tableName);
      return {
        tableName: t.tableName,
        labelAr: meta?.label_ar || t.labelAr || t.tableName,
        descriptionAr: meta?.description_ar || `جدول ${t.tableName} في قاعدة البيانات (${connectionName})`,
        category: meta?.category || t.category || 'general',
        sensitivity: meta?.sensitivity || t.sensitivity || 'internal',
        defaultOperations: meta?.default_operations || ['read', 'aggregate'],
        tags: meta?.tags || [],
        rowCount: t.rowCount,
        hasData: t.rowCount > 0,
        fields: t.fields || [],
        isMetadataCustomized: !!meta,
      };
    });

    // 4. تطبيق التصفية والفلترة
    if (filterCategory && filterCategory !== 'all') {
      catalog = catalog.filter(t => t.category === filterCategory);
    }

    if (search) {
      catalog = catalog.filter(t =>
        t.tableName.toLowerCase().includes(search) ||
        t.labelAr.toLowerCase().includes(search) ||
        t.descriptionAr.toLowerCase().includes(search)
      );
    }

    // 5. حساب إحصائيات الكتالوج الكلية
    const totalTables = rawCatalog.length;
    const populatedTables = rawCatalog.filter(t => t.rowCount > 0).length;
    const emptyTables = totalTables - populatedTables;
    const totalRowsApprox = rawCatalog.reduce((s, t) => s + t.rowCount, 0);

    const categoriesCount = catalog.reduce((acc: Record<string, number>, item) => {
      acc[item.category] = (acc[item.category] || 0) + 1;
      return acc;
    }, {});

    const latencyMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      latencyMs,
      connectionId,
      engine: adapter.getEngine(),
      stats: {
        totalTables,
        populatedTables,
        emptyTables,
        totalRowsApprox,
        categoriesCount,
      },
      catalog,
      count: catalog.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'تعذر جلب كتالوج قواعد البيانات من الاتصال المحفوظ.' },
      { status: 500 }
    );
  }
}

// ── POST: حفظ وتحديث البيانات الوصفية لجدول معين ──────────────────────────

const UpdateTableMetadataSchema = z.object({
  connectionId: z.string().default('supabase_primary'),
  tableName: z.string().min(1, 'اسم الجدول مطلوب'),
  labelAr: z.string().min(2, 'التسمية العربية مطلوبة'),
  descriptionAr: z.string().optional().default(''),
  category: z.enum(['finance', 'purchasing', 'warehouse', 'logistics', 'geographic', 'products', 'system', 'general']).default('general'),
  sensitivity: z.enum(['public', 'internal', 'confidential', 'restricted']).default('internal'),
  defaultOperations: z.array(z.string()).optional().default(['read', 'aggregate']),
  tags: z.array(z.string()).optional().default([]),
});

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: 'غير مصرح بتعديل كتالوج قواعد البيانات.', code: auth.code }, { status: auth.status });
  try {
    const body = await req.json();
    const parseResult = UpdateTableMetadataSchema.safeParse(body);

    if (!parseResult.success) {
      const errors = parseResult.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
      return NextResponse.json(
        { success: false, error: `بيانات غير صالحة: ${errors}` },
        { status: 400 }
      );
    }

    const { connectionId, tableName, labelAr, descriptionAr, category, sensitivity, defaultOperations, tags } = parseResult.data;

    const payload = {
      connection_id: connectionId,
      table_name: tableName,
      label_ar: labelAr,
      description_ar: descriptionAr,
      category,
      sensitivity,
      default_operations: defaultOperations,
      tags,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await (supabaseServiceRole as any)
      .from('zoon_database_catalog_metadata')
      .upsert(payload, { onConflict: 'connection_id,table_name' })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: `فشل حفظ البيانات الوصفية: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      tableName,
      metadata: data,
      message: `تم حفظ البيانات الوصفية للجدول (${labelAr}) بنجاح! 🗂️`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}
