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

  // Upload is intentionally disabled until agent ownership and tenant-scoped
  // Storage paths/policies are backed by canonical Zoon memberships.
  return NextResponse.json(
    {
      success: false,
      code: "CANONICAL_AGENT_OWNERSHIP_REQUIRED",
      error: "رفع ملفات معرفة الوكلاء متوقف حتى تطبيق ملكية الوكيل وسياسات Storage المقيدة بالمشروع.",
    },
    { status: 503 }
  );
}
