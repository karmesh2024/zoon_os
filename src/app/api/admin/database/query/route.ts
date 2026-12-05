/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Real Database Query Execution API (Read-Only)
 * POST /api/admin/database/query
 *
 * الغرض: تنفيذ استعلامات SELECT فقط من أي DSN PostgreSQL
 * (Neon / Supabase / AWS RDS) وإرجاع البيانات الحقيقية للـ Workspace.
 *
 * القيود الدستورية:
 * - READ_ONLY فقط — لا INSERT, UPDATE, DELETE, DROP
 * - يتم التحقق من النطاق عبر allowed_entity_scopes
 * - Zero plaintext secrets في المخرجات
 * ═══════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { createAdapter } from '@/core/database/adapters/connection-factory';
import { resolveServerDsn } from '@/lib/database/resolve-server-dsn';
import { authorizeDatabaseAdmin } from '@/lib/database/require-database-admin';
import { z } from 'zod';

const QuerySchema = z.object({
  /** معرف الاتصال المحفوظ (يُستخدم كـ fallback label) */
  connectionId: z.string().min(2).max(100).optional().default('supabase_primary'),
  /** استعلام SQL — SELECT فقط */
  sql: z.string().min(7, 'الاستعلام مطلوب'),
  /** مُعاملات الاستعلام الديناميكية */
  params: z.array(z.unknown()).optional().default([]),
  /** الحد الأقصى للصفوف المُعادة (حماية من الإفراط) */
  limit: z.number().int().min(1).max(500).optional().default(100),
});

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: 'غير مصرح بالاستعلام من قواعد البيانات.', code: auth.code }, { status: auth.status });

  let adapter: Awaited<ReturnType<typeof createAdapter>> | null = null;
  try {
    const body = await req.json();
    const parseResult = QuerySchema.safeParse(body);

    if (!parseResult.success) {
      const errors = parseResult.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
      return NextResponse.json(
        { success: false, error: `بيانات غير صالحة: ${errors}` },
        { status: 400 }
      );
    }

    const { connectionId, sql, params, limit } = parseResult.data;

    // ── تحديد DSN ──────────────────────────────────────────────
    const dsn = await resolveServerDsn({ connectionId });

    if (!dsn) {
      return NextResponse.json(
        { success: false, error: 'لم يُوفَّر نص الاتصال (DSN). تأكد من إعداد الاتصال المحفوظ أو مرجع السر الخاص به' },
        { status: 400 }
      );
    }

    // ── تطبيق LIMIT تلقائياً إن لم يكن موجوداً في الاستعلام ─────
    let finalSql = sql.trim();
    const lowerSql = finalSql.toLowerCase();
    if (!lowerSql.includes(' limit ')) {
      finalSql = `${finalSql} LIMIT ${limit}`;
    }

    // ── إنشاء المحول وتنفيذ الاستعلام ───────────────────────────
    adapter = await createAdapter(dsn);
    const rows = await adapter.executeReadOnly(finalSql, params as unknown[]);

    const latencyMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      connectionId,
      engine: adapter.getEngine(),
      maskedDsn: adapter.getMaskedDsn(),
      rowCount: rows.length,
      rows,
      latencyMs,
      executedAt: new Date().toISOString(),
      message: `تم جلب ${rows.length} سجل من ${adapter.getEngine()} في ${latencyMs}ms ✅`,
    });

  } catch (err: any) {
    const latencyMs = Date.now() - startTime;

    // إذا كان الخطأ READ_ONLY_VIOLATION نُخبر المستخدم بوضوح
    if (err.message?.includes('READ_ONLY_VIOLATION')) {
      return NextResponse.json(
        { success: false, error: `🔒 ${err.message}`, code: 'READ_ONLY_VIOLATION' },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'فشل تنفيذ الاستعلام على الاتصال المحفوظ.',
        latencyMs,
      },
      { status: 500 }
    );
  } finally {
    if (adapter) await adapter.disconnect().catch(() => undefined);
  }
}
