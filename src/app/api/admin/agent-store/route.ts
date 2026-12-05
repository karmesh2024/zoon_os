/**
 * Zoon Agent Store API — transitional fail-closed boundary.
 *
 * Reads are restricted to a verified Zoon platform administrator.
 * Mutations remain disabled until Mother Core permissions and canonical
 * agent ownership are available; an active admin row alone is not a
 * sufficiently granular authorization decision for publish/archive/delete.
 */
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";
import { authorizeDatabaseAdmin } from "@/lib/database/require-database-admin";

function authorizationFailure(result: Awaited<ReturnType<typeof authorizeDatabaseAdmin>>) {
  if (result.ok) return null;
  return NextResponse.json(
    { success: false, error: result.code, code: result.code },
    { status: result.status }
  );
}

function mutationUnavailable() {
  return NextResponse.json(
    {
      success: false,
      code: "MOTHER_CORE_PERMISSION_MODEL_REQUIRED",
      error: "تعديل كتالوج الوكلاء متوقف مؤقتاً حتى تطبيق صلاحيات Mother Core وربط ملكية الوكيل بنطاق موثوق.",
    },
    { status: 503 }
  );
}

export async function GET(req: NextRequest) {
  const authorization = await authorizeDatabaseAdmin(req);
  const denied = authorizationFailure(authorization);
  if (denied) return denied;

  try {
    const db = getSupabaseAdmin();

    const { data: agents, error } = await db
      .from("agent_metadata_catalog")
      .select(`
        agent_key, display_name, description,
        avatar_emoji, avatar_url, agent_color,
        status, role, category,
        maturity_level, version_major, version_minor, current_version,
        show_in_store, is_system_agent,
        allowed_tools, forbidden_tools,
        routing_keywords, routing_threshold,
        source, default_model, max_steps,
        created_at, updated_at
      `)
      .order("status")
      .order("category");

    if (error) {
      return NextResponse.json({ success: false, error: "AGENT_STORE_READ_FAILED" }, { status: 500 });
    }

    const { data: versionCounts, error: versionsError } = await db
      .from("agent_versions")
      .select("agent_key, version_number")
      .order("version_number", { ascending: false });
    if (versionsError) {
      return NextResponse.json({ success: false, error: "AGENT_VERSION_READ_FAILED" }, { status: 500 });
    }

    const versionMap: Record<string, number> = {};
    for (const version of versionCounts ?? []) {
      if (!versionMap[version.agent_key]) versionMap[version.agent_key] = version.version_number;
    }

    const { data: testRuns, error: testsError } = await db
      .from("agent_test_runs")
      .select("agent_key, was_successful, test_verdict, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (testsError) {
      return NextResponse.json({ success: false, error: "AGENT_TEST_READ_FAILED" }, { status: 500 });
    }

    const lastTestMap: Record<string, any> = {};
    for (const test of testRuns ?? []) {
      if (!lastTestMap[test.agent_key]) lastTestMap[test.agent_key] = test;
    }

    const enriched = (agents ?? []).map((agent: any) => ({
      ...agent,
      version_label: `v${agent.version_major}.${agent.version_minor}`,
      total_versions: versionMap[agent.agent_key] || 1,
      last_test: lastTestMap[agent.agent_key] || null,
    }));

    const stats = {
      total: enriched.length,
      active: enriched.filter((agent: any) => agent.status === "active").length,
      draft: enriched.filter((agent: any) => agent.status === "draft").length,
      testing: enriched.filter((agent: any) => agent.status === "testing").length,
      archived: enriched.filter((agent: any) => agent.status === "archived").length,
      ai_generated: enriched.filter((agent: any) => agent.source === "ai_generated").length,
    };

    return NextResponse.json({ success: true, agents: enriched, stats });
  } catch {
    return NextResponse.json({ success: false, error: "AGENT_STORE_UNAVAILABLE" }, { status: 503 });
  }
}

export async function PATCH(req: NextRequest) {
  const authorization = await authorizeDatabaseAdmin(req);
  const denied = authorizationFailure(authorization);
  if (denied) return denied;

  // No mutation is allowed until a canonical Mother Core permission and
  // agent ownership check can be performed for the target record.
  return mutationUnavailable();
}

export async function DELETE(req: NextRequest) {
  const authorization = await authorizeDatabaseAdmin(req);
  const denied = authorizationFailure(authorization);
  if (denied) return denied;

  // Multi-table deletion is not transactionally protected and ownership is
  // not yet represented by the canonical independent Zoon identity model.
  return mutationUnavailable();
}
