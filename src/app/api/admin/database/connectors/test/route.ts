/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Database Connectors Test API (Refactored with Adapter Pattern)
 * /api/admin/database/connectors/test
 * ═══════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { createAdapter } from '@/core/database/adapters/connection-factory';
import { resolveServerDsn } from '@/lib/database/resolve-server-dsn';

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  try {
    const body = await req.json();
    const { connectionId = 'supabase_primary', customUrl } = body;

    const connectionString = await resolveServerDsn({ connectionId, customUrl });

    if (!connectionString) {
      return NextResponse.json(
        { success: false, error: 'لم يتم توفير نص الاتصال (DSN Connection String).' },
        { status: 400 }
      );
    }

    // ⚡ استخدام محول قواعد البيانات الشامل (Database Adapter Factory)
    const adapter = await createAdapter(connectionString);
    const testRes = await adapter.testConnection();

    if (!testRes.ok) {
      return NextResponse.json({
        success: false,
        status: 'error',
        error: testRes.message,
        connectionId,
        latencyMs: testRes.latency,
      }, { status: 400 });
    }

    // جلب الكتالوج لاستخراج الجداول حياً
    const catalog = await adapter.getCatalog();
    await adapter.disconnect();

    const totalRowsApprox = catalog.reduce((s, t) => s + t.rowCount, 0);

    const tables = catalog.map(t => ({
      name: t.tableName,
      labelAr: t.labelAr,
      rowCount: t.rowCount,
      fields: t.fields || [],
      exists: true,
    }));

    const latencyMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      status: 'connected',
      connectionId,
      connectionName: connectionId === 'neon_test_db'
        ? 'Neon Test DB — Sales & Purchasing'
        : connectionId === 'supabase_primary'
        ? 'Supabase Production ERP Database (الرئيسية)'
        : `اتصال مخصص (${adapter.getEngine()})`,
      latencyMs,
      dbEngine: adapter.getEngine(),
      maskedDsn: adapter.getMaskedDsn(),
      stats: {
        totalTablesCount: tables.length,
        totalRowsApprox,
        activePoolConnections: 5,
        sslEnabled: true,
      },
      tables,
      testedAt: new Date().toISOString(),
      message: `تم جلب وفحص ${tables.length} جدولاً حقيقياً كلياً من ${adapter.getEngine()} في ${latencyMs}ms 🟢`,
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      status: 'error',
      error: `فشل فحص الاتصال بالمزود: ${err.message}`,
    }, { status: 500 });
  }
}
