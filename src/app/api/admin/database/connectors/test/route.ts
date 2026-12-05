import { NextRequest, NextResponse } from "next/server";
import { createAdapter } from "@/core/database/adapters/connection-factory";
import { resolveServerDsn } from "@/lib/database/resolve-server-dsn";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: "غير مصرح باختبار اتصالات قواعد البيانات.", code: auth.code },
      { status: auth.status }
    );
  }

  let adapter: Awaited<ReturnType<typeof createAdapter>> | null = null;
  try {
    const body = await req.json();
    const connectionId = typeof body?.connectionId === "string" ? body.connectionId : "supabase_primary";

    // The browser may send an opaque saved ID only. A DSN is never accepted here.
    const connectionString = await resolveServerDsn({ connectionId });
    if (!connectionString) {
      return NextResponse.json(
        { success: false, error: "بيانات اعتماد الاتصال غير متاحة في مخزن الأسرار أو إعدادات الخادم." },
        { status: 400 }
      );
    }

    adapter = await createAdapter(connectionString);
    const testRes = await adapter.testConnection();
    if (!testRes.ok) {
      return NextResponse.json({
        success: false,
        status: "error",
        error: "تعذر الاتصال بقاعدة البيانات. راجع إعدادات الاتصال دون مشاركة كلمة المرور.",
        connectionId,
        latencyMs: testRes.latency,
      }, { status: 400 });
    }

    const catalog = await adapter.getCatalog();
    const totalRowsApprox = catalog.reduce((sum, table) => sum + table.rowCount, 0);
    const tables = catalog.map((table) => ({
      name: table.tableName,
      labelAr: table.labelAr,
      rowCount: table.rowCount,
      fields: table.fields || [],
      exists: true,
    }));

    return NextResponse.json({
      success: true,
      status: "connected",
      connectionId,
      connectionName:
        connectionId === "neon_test_db"
          ? "Neon Test DB — Sales & Purchasing"
          : connectionId === "supabase_primary"
            ? "Supabase Production ERP Database (الرئيسية)"
            : "اتصال محفوظ (" + adapter.getEngine() + ")",
      latencyMs: Date.now() - startTime,
      dbEngine: adapter.getEngine(),
      maskedDsn: adapter.getMaskedDsn(),
      stats: { totalTablesCount: tables.length, totalRowsApprox, activePoolConnections: 1, sslEnabled: true },
      tables,
      testedAt: new Date().toISOString(),
      message: "تم اختبار الاتصال واكتشاف " + tables.length + " جدولاً من " + adapter.getEngine() + ".",
    });
  } catch {
    return NextResponse.json({
      success: false,
      status: "error",
      error: "فشل اختبار الاتصال. لم يتم إرجاع بيانات الاعتماد أو تفاصيلها.",
    }, { status: 500 });
  } finally {
    if (adapter) await adapter.disconnect().catch(() => undefined);
  }
}
