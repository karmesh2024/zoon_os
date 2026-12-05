import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.code, code: auth.code },
      { status: auth.status }
    );
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("kg_unified_view")
      .select("id, subject, predicate, object, confidence, created_at");

    if (error) {
      return NextResponse.json({ error: "KNOWLEDGE_GRAPH_READ_FAILED" }, { status: 500 });
    }

    return NextResponse.json({ graph: data ?? [] });
  } catch {
    return NextResponse.json({ error: "KNOWLEDGE_GRAPH_UNAVAILABLE" }, { status: 503 });
  }
}
