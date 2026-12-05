import { NextRequest, NextResponse } from "next/server";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, code: auth.code, error: auth.code },
      { status: auth.status }
    );
  }

  // The legacy handler accepted caller-supplied customDsn and could open
  // arbitrary outbound database connections. Keep it closed until it uses
  // saved connection IDs, encrypted secret resolution, and egress controls.
  return NextResponse.json(
    {
      success: false,
      code: "SECURE_CONNECTION_EXECUTION_REQUIRED",
      error: "اختبار الوكيل متوقف مؤقتاً حتى ربطه بمعرف اتصال محفوظ ومشفّر مع ضوابط منع SSRF.",
    },
    { status: 503 }
  );
}
