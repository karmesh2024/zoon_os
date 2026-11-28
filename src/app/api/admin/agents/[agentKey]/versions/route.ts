/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent Versions API
 * /api/admin/agents/[agentKey]/versions
 * ═══════════════════════════════════════════════════════════════
 * GET  → تاريخ إصدارات الوكيل
 * POST → Rollback لإصدار سابق
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { routingDBLoader } from '@/core/routing/db-loader';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  const { agentKey } = await params;
  try {
    const db = supabaseServiceRole as any;

    const { data: versions, error } = await db
      .from('agent_versions')
      .select('id, version_number, config_snapshot, change_summary, change_type, changed_by, change_source, deployed_at, rolled_back_at, is_current')
      .eq('agent_key', agentKey)
      .order('version_number', { ascending: false });

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (!versions?.length) return NextResponse.json({ success: false, error: `لا يوجد تاريخ إصدارات للوكيل "${agentKey}"` }, { status: 404 });

    return NextResponse.json({ success: true, agentKey, versions });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  const { agentKey } = await params;
  try {
    const { versionNumber, reason } = await req.json();
    if (!versionNumber) {
      return NextResponse.json({ success: false, error: 'رقم الإصدار المستهدف مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;

    // جلب الـ Snapshot المستهدف
    const { data: targetVersion, error: fetchErr } = await db
      .from('agent_versions')
      .select('config_snapshot, version_number')
      .eq('agent_key', agentKey)
      .eq('version_number', versionNumber)
      .single();

    if (fetchErr || !targetVersion) {
      return NextResponse.json({ success: false, error: `الإصدار ${versionNumber} غير موجود` }, { status: 404 });
    }

    const snapshot = targetVersion.config_snapshot;
    if (!snapshot) {
      return NextResponse.json({ success: false, error: 'لا يوجد snapshot لهذا الإصدار' }, { status: 400 });
    }

    // استعادة الـ Snapshot — فقط الحقول الآمنة
    const safeFields: Record<string, any> = {};
    const ALLOWED_RESTORE_FIELDS = [
      'display_name', 'description', 'avatar_emoji', 'agent_color',
      'role', 'maturity_level', 'status',
      'routing_keywords', 'routing_threshold',
      'allowed_tools', 'forbidden_tools', 'guardrail_rules',
      'default_model', 'max_steps', 'show_in_store', 'category',
    ];
    for (const field of ALLOWED_RESTORE_FIELDS) {
      if (snapshot[field] !== undefined) safeFields[field] = snapshot[field];
    }
    safeFields.updated_at = new Date().toISOString();

    // تطبيق الاستعادة
    const { error: updateErr } = await db
      .from('agent_metadata_catalog')
      .update(safeFields)
      .eq('agent_key', agentKey);

    if (updateErr) {
      return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
    }

    // تسجيل عملية الـ Rollback في agent_versions
    const { data: latest } = await db
      .from('agent_versions')
      .select('version_number')
      .eq('agent_key', agentKey)
      .order('version_number', { ascending: false })
      .limit(1)
      .single();

    const newVersionNumber = (latest?.version_number || 0) + 1;

    await db.from('agent_versions').insert({
      agent_key: agentKey,
      version_number: newVersionNumber,
      config_snapshot: snapshot,
      change_summary: reason || `Rollback إلى الإصدار ${versionNumber}`,
      change_type: 'rollback',
      changed_by: 'admin',
      change_source: 'manual',
      is_current: true,
    });

    // تحديث is_current على الإصدارات القديمة
    await db.from('agent_versions')
      .update({ is_current: false })
      .eq('agent_key', agentKey)
      .neq('version_number', newVersionNumber);

    // إبطال الكاش
    routingDBLoader.invalidateCache();

    return NextResponse.json({
      success: true,
      agentKey,
      rolledBackTo: versionNumber,
      newVersion: newVersionNumber,
      message: `تم استعادة الوكيل "${agentKey}" إلى الإصدار ${versionNumber} بنجاح (إصدار جديد: v${newVersionNumber})`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
