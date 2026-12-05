import { NextRequest, NextResponse } from "next/server";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

export async function DELETE(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, code: auth.code, error: auth.code },
      { status: auth.status }
    );
  }

  return NextResponse.json(
    {
      success: false,
      code: "PLUGIN_LIFECYCLE_AUTHORITY_REQUIRED",
      error: "حذف الإضافات متوقف حتى تطبيق ملكية المشروع وصلاحيات Mother Core.",
    },
    { status: 503 }
  );
}
