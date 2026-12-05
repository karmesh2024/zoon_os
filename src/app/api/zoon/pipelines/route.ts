import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

function denied(result: Awaited<ReturnType<typeof authorizeDatabaseAdmin>>) {
  return result.ok ? null : NextResponse.json(
    { success: false, code: result.code, error: result.code },
    { status: result.status }
  );
}

function mutationUnavailable() {
  return NextResponse.json(
    {
      success: false,
      code: "CANONICAL_PROJECT_OWNERSHIP_REQUIRED",
      error: "تعديل مسارات العمل متوقف حتى تطبيق عضوية المشروع وصلاحيات Mother Core.",
    },
    { status: 503 }
  );
}

export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  const response = denied(auth);
  if (response) return response;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("function_pipelines")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      return NextResponse.json({ success: false, code: "PIPELINE_READ_FAILED" }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const includeSystem = searchParams.get("includeSystem") !== "false";
    const pipelines = (data ?? []).filter((pipeline: any) => {
      if (pipeline.is_system === true) return includeSystem;
      return Boolean(projectId && pipeline.project_id === projectId);
    });

    return NextResponse.json(pipelines);
  } catch {
    return NextResponse.json({ success: false, code: "PIPELINE_API_UNAVAILABLE" }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  const response = denied(auth);
  if (response) return response;
  return mutationUnavailable();
}
