/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Global Constitution Dynamic Rules API Route
 * 📁 /api/admin/knowledge-vault/constitution
 * ═══════════════════════════════════════════════════════════════
 * GET  → جلب قواعد الدستور العام المعتمدة بـ Supabase
 * POST → إضافة/تحديث قاعدة بالدستور العام وإرسال إشارة إبطال الكاش
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';

export async function GET() {
  try {
    const db = supabaseServiceRole as any;
    const { data, error } = await db
      .from('global_constitution_rules')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw error;
    return NextResponse.json({ success: true, rules: data || [] });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { ruleKey, title, category, content, severity = 'blocked', isActive = true } = body;

    if (!ruleKey || !content) {
      return NextResponse.json(
        { success: false, error: 'مفتاح القاعدة (ruleKey) والمحتوى (content) حقول إجبارية' },
        { status: 400 }
      );
    }

    const db = supabaseServiceRole as any;
    const payload = {
      rule_key: ruleKey.trim(),
      title: title ? title.trim() : 'قاعدة دستور عام',
      category: category || 'anti_hallucination',
      content: content.trim(),
      severity,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await db
      .from('global_constitution_rules')
      .upsert(payload, { onConflict: 'rule_key' })
      .select()
      .single();

    if (error) throw error;

    // إبطال الكاش العام
    agentConfigCache.invalidate('global');

    // تسجيل الحدث في سجل التدقيق
    await db.from('knowledge_vault_audit_log').insert({
      agent_key: 'global',
      action: 'sop_updated',
      actor: 'super_admin',
      details: { item: 'global_constitution_update', ruleKey, category },
    }).catch(() => {/* non-blocking */});

    return NextResponse.json({
      success: true,
      rule: data,
      message: 'تم حفظ وتحديث قاعدة الدستور العام بنجاح بـ Supabase DB',
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}
