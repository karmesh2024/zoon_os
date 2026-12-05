import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

type RouteContext = { params: Promise<{ agentKey: string }> };

function deny(result: Awaited<ReturnType<typeof authorizeDatabaseAdmin>>) {
  return result.ok ? null : NextResponse.json(
    { success: false, code: result.code, error: result.code },
    { status: result.status }
  );
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await authorizeDatabaseAdmin(req);
  const denied = deny(auth);
  if (denied) return denied;

  try {
    const { agentKey } = await params;
    const { data, error } = await getSupabaseAdmin()
      .from("agent_versions")
      .select("id, version_number, config_snapshot, change_summary, change_type, changed_by, change_source, deployed_at, rolled_back_at, is_current")
      .eq("agent_key", agentKey)
      .order("version_number", { ascending: false });

    if (error) {
      return NextResponse.json({ success: false, code: "AGENT_VERSION_READ_FAILED" }, { status: 500 });
    }
    if (!data?.length) {
      return NextResponse.json({ success: false, code: "AGENT_VERSION_HISTORY_NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ success: true, agentKey, versions: data });
  } catch {
    return NextResponse.json({ success: false, code: "AGENT_VERSION_API_UNAVAILABLE" }, { status: 503 });
  }
}

export async function POST(req: NextRequest, _context: RouteContext) {
  const auth = await authorizeDatabaseAdmin(req);
  const denied = deny(auth);
  if (denied) return denied;

  // Rollback changes executable agent configuration. It remains disabled
  // until Mother Core permission checks and canonical agent ownership exist.
  return NextResponse.json(
    {
      success: false,
      code: "MOTHER_CORE_PERMISSION_MODEL_REQUIRED",
      error: "استعادة إصدار سابق متوقفة حتى تطبيق صلاحيات Mother Core وملكية الوكيل الموثوقة.",
    },
    { status: 503 }
  );
}
