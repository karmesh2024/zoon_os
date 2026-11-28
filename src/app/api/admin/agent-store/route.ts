/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent Store API
 * ═══════════════════════════════════════════════════════════════
 * GET  /api/admin/agent-store        → جلب كل الوكلاء مع إحصاءاتهم
 * PATCH /api/admin/agent-store       → تغيير status وكيل (publish/archive/draft)
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { routingDBLoader } from '@/core/routing/db-loader';

export async function GET() {
  try {
    const db = supabaseServiceRole as any;

    // جلب كل الوكلاء مع عدد الإصدارات وآخر اختبار
    const { data: agents, error } = await db
      .from('agent_metadata_catalog')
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
      .order('status')
      .order('category');

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // جلب عدد الإصدارات لكل وكيل
    const { data: versionCounts } = await db
      .from('agent_versions')
      .select('agent_key, version_number')
      .order('version_number', { ascending: false });

    const versionMap: Record<string, number> = {};
    if (versionCounts) {
      for (const v of versionCounts) {
        if (!versionMap[v.agent_key]) versionMap[v.agent_key] = v.version_number;
      }
    }

    // جلب آخر اختبار لكل وكيل
    const { data: testRuns } = await db
      .from('agent_test_runs')
      .select('agent_key, was_successful, test_verdict, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    const lastTestMap: Record<string, any> = {};
    if (testRuns) {
      for (const t of testRuns) {
        if (!lastTestMap[t.agent_key]) lastTestMap[t.agent_key] = t;
      }
    }

    const enriched = agents?.map((agent: any) => ({
      ...agent,
      version_label: `v${agent.version_major}.${agent.version_minor}`,
      total_versions: versionMap[agent.agent_key] || 1,
      last_test: lastTestMap[agent.agent_key] || null,
    }));

    // إحصاءات سريعة
    const stats = {
      total: enriched?.length || 0,
      active: enriched?.filter((a: any) => a.status === 'active').length || 0,
      draft: enriched?.filter((a: any) => a.status === 'draft').length || 0,
      testing: enriched?.filter((a: any) => a.status === 'testing').length || 0,
      archived: enriched?.filter((a: any) => a.status === 'archived').length || 0,
      ai_generated: enriched?.filter((a: any) => a.source === 'ai_generated').length || 0,
    };

    return NextResponse.json({ success: true, agents: enriched, stats });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { agentKey, action, field, value } = await req.json();

    if (!agentKey) {
      return NextResponse.json({ success: false, error: 'agentKey مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;
    let updatePayload: Record<string, any> = { updated_at: new Date().toISOString() };

    if (action === 'publish') {
      updatePayload.status = 'active';
    } else if (action === 'archive') {
      updatePayload.status = 'archived';
    } else if (action === 'draft') {
      updatePayload.status = 'draft';
    } else if (action === 'testing') {
      updatePayload.status = 'testing';
    } else if (field && value !== undefined) {
      // تحديث حقل محدد (show_in_store, default_model, ...)
      updatePayload[field] = value;
    } else {
      return NextResponse.json({ success: false, error: 'action أو field مطلوب' }, { status: 400 });
    }

    const { error } = await db
      .from('agent_metadata_catalog')
      .update(updatePayload)
      .eq('agent_key', agentKey);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // إبطال الكاش لأن حالة الوكيل تغيرت
    routingDBLoader.invalidateCache();

    return NextResponse.json({
      success: true,
      agentKey,
      applied: updatePayload,
      message: `تم تحديث الوكيل "${agentKey}" بنجاح`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const agentKey = searchParams.get('agentKey');

    if (!agentKey) {
      return NextResponse.json({ success: false, error: 'رمز الوكيل (agentKey) مطلوب لعملية الحذف' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;

    // 1. حذف السجلات المرتبطة بالوكيل
    await db.from('agent_test_runs').delete().eq('agent_key', agentKey);
    await db.from('agent_versions').delete().eq('agent_key', agentKey);
    await db.from('zoon_agent_knowledge_sources').delete().eq('agent_key', agentKey);

    // 2. حذف الوكيل من agent_metadata_catalog و zoon_agents
    const { error: err1 } = await db.from('agent_metadata_catalog').delete().eq('agent_key', agentKey);
    const { error: err2 } = await db.from('zoon_agents').delete().eq('agent_key', agentKey);

    if (err1 && err2) {
      return NextResponse.json({ success: false, error: `فشل حذف الوكيل: ${err1.message || err2.message}` }, { status: 500 });
    }

    // إبطال كاش التوجيه بعد الحذف
    routingDBLoader.invalidateCache();

    return NextResponse.json({
      success: true,
      agentKey,
      message: `تم حذف الوكيل (${agentKey}) بالكامل من المنظومة وقواعد البيانات! 🗑️`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
