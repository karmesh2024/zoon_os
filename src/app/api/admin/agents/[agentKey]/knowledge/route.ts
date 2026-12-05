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

function mutationBlocked() {
  return NextResponse.json(
    {
      success: false,
      code: "CANONICAL_AGENT_OWNERSHIP_REQUIRED",
      error: "تعديل مصادر المعرفة متوقف حتى ربط الوكيل بعضوية مشروع موثوقة وتطبيق صلاحيات Mother Core.",
    },
    { status: 503 }
  );
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await authorizeDatabaseAdmin(req);
  const denied = deny(auth);
  if (denied) return denied;

  try {
    const { agentKey } = await params;
    const db = getSupabaseAdmin();
    const { data: agent, error: agentError } = await db
      .from("zoon_agents")
      .select("id, agent_key, display_name, role")
      .eq("agent_key", agentKey)
      .maybeSingle();

    if (agentError) {
      return NextResponse.json({ success: false, code: "AGENT_LOOKUP_FAILED" }, { status: 500 });
    }
    if (!agent?.id) {
      return NextResponse.json({ success: false, code: "AGENT_NOT_FOUND" }, { status: 404 });
    }

    const { data: sources, error } = await db
      .from("zoon_agent_knowledge_sources")
      .select("id, source_type, label, description, operations, sort_order, config, storage_path, processing_status, is_active")
      .eq("agent_id", agent.id)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) {
      return NextResponse.json({ success: false, code: "KNOWLEDGE_SOURCE_READ_FAILED" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      agent: { id: agent.id, key: agent.agent_key, name: agent.display_name, role: agent.role },
      sources: sources ?? [],
      count: sources?.length ?? 0,
    });
  } catch {
    return NextResponse.json({ success: false, code: "KNOWLEDGE_API_UNAVAILABLE" }, { status: 503 });
  }
}

export async function POST(req: NextRequest, _context: RouteContext) {
  const auth = await authorizeDatabaseAdmin(req);
  const denied = deny(auth);
  if (denied) return denied;
  return mutationBlocked();
}

export async function DELETE(req: NextRequest, _context: RouteContext) {
  const auth = await authorizeDatabaseAdmin(req);
  const denied = deny(auth);
  if (denied) return denied;
  return mutationBlocked();
}
