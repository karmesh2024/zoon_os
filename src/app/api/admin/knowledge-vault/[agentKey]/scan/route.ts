/**
 * /api/admin/knowledge-vault/[agentKey]/scan
 * POST → تشغيل فحص التعارضات يدوياً وتسجيل النتيجة في سجل التغييرات
 */
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { scanConflicts } from '@/core/knowledge/conflict-scanner';
import { getHardCodeMatrix } from '@/core/knowledge/hard-code-loader';
import { getGlobalConstitution } from '@/core/knowledge/global-constitution';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  const startTime = Date.now();
  try {
    const { agentKey } = await params;
    const db = supabaseServiceRole as any;

    // جلب SOP من DB
    const { data: roleData } = await db
      .from('agent_metadata_catalog')
      .select('sop, guardrail_rules, rag_threshold')
      .eq('agent_key', agentKey)
      .maybeSingle();

    const roleDirective = roleData?.sop || roleData?.guardrail_rules || '';
    const hardCode = getHardCodeMatrix(agentKey);
    const globalRules = getGlobalConstitution();

    // تشغيل الفاحص
    const conflicts = await scanConflicts({
      roleDirective,
      globalConstitution: globalRules.fullText || '',
      hardCodeConstraints: hardCode,
    });

    const hasBlocked = conflicts.some((c) => c.severity === 'blocked');
    const hasWarning = conflicts.some((c) => c.severity === 'warning');
    const overallStatus = hasBlocked ? 'blocked' : hasWarning ? 'warning' : 'clean';
    const durationMs = Date.now() - startTime;

    // تسجيل في سجل التغييرات
    await db.from('knowledge_vault_audit_log').insert({
      agent_key: agentKey,
      action: 'conflict_scan',
      actor: 'manual_trigger',
      details: {
        status: overallStatus,
        conflictsFound: conflicts.length,
        blocked: conflicts.filter((c) => c.severity === 'blocked').length,
        warnings: conflicts.filter((c) => c.severity === 'warning').length,
        durationMs,
        sopLength: roleDirective.length,
        tiers: conflicts.map((c) => (c as any).detectedBy || 'regex'),
      },
    });

    return NextResponse.json({
      success: true,
      status: overallStatus,
      conflicts,
      durationMs,
      message: `✅ تم الفحص في ${durationMs}ms — وجد ${conflicts.length} تعارض`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
