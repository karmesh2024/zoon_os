import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

function denied(result: Awaited<ReturnType<typeof authorizeDatabaseAdmin>>) {
  return result.ok ? null : NextResponse.json(
    { success: false, code: result.code, error: result.code },
    { status: result.status }
  );
}

export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  const response = denied(auth);
  if (response) return response;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("zoon_plugins")
      .select("*")
      .order("installed_at", { ascending: false });
    if (error) {
      return NextResponse.json({ success: false, code: "PLUGIN_READ_FAILED" }, { status: 500 });
    }
    return NextResponse.json(data ?? []);
  } catch {
    return NextResponse.json({ success: false, code: "PLUGIN_API_UNAVAILABLE" }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  const response = denied(auth);
  if (response) return response;

  return NextResponse.json(
    {
      success: false,
      code: "PLUGIN_LIFECYCLE_AUTHORITY_REQUIRED",
      error: "تثبيت الإضافات أو تعديلها متوقف حتى اعتماد صلاحيات دورة حياة الإضافات ومصدرها.",
    },
    { status: 503 }
  );
}
