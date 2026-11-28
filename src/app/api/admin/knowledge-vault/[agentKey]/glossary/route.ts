/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Business Glossary API Route
 * 📁 /api/admin/knowledge-vault/[agentKey]/glossary
 * ═══════════════════════════════════════════════════════════════
 * GET    → جلب قائمة مصطلحات القاموس التجاري للوكيل
 * POST   → إضافة مصطلح تجاري جديد للقاموس
 * PATCH  → تعديل مصطلح تجاري أو تفعيل/تجميد
 * DELETE → حذف مصطلح من القاموس
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';

// بث إشارة إبطال الكاش شبه الفوري بين عقد السرب
async function broadcastCacheInvalidation(db: any, agentKey: string) {
  try {
    agentConfigCache.invalidate(agentKey);
    await db.rpc('notify_agent_cache_invalidation', { p_agent_key: agentKey });
  } catch (err: any) {
    console.warn('[Glossary API] Notice broadcasting cache invalidation:', err?.message);
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const db = supabaseServiceRole as any;

    const { data, error } = await db
      .from('business_glossary')
      .select('*')
      .eq('agent_key', agentKey)
      .order('updated_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ success: true, items: data || [] });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const body = await req.json();
    const { term, synonyms, mapsToTable, mapsToColumn, queryType, aggregationFn, defaultFilter } = body;

    if (!term || !mapsToTable || !mapsToColumn) {
      return NextResponse.json(
        { success: false, error: 'المصطلح (term)، الجدول المستهدف (mapsToTable)، والعمود (mapsToColumn) حقول إجباريّة' },
        { status: 400 }
      );
    }

    const db = supabaseServiceRole as any;
    const payload = {
      agent_key: agentKey,
      term: term.trim(),
      synonyms: Array.isArray(synonyms) ? synonyms.map((s: string) => s.trim()) : [term.trim()],
      maps_to_table: mapsToTable.trim(),
      maps_to_column: mapsToColumn.trim(),
      query_type: queryType || 'aggregate',
      aggregation_fn: aggregationFn || 'SUM',
      default_filter: defaultFilter ? defaultFilter.trim() : null,
      is_active: true,
      created_by: 'admin',
    };

    const { data, error } = await db.from('business_glossary').insert(payload).select().single();
    if (error) throw error;

    await broadcastCacheInvalidation(db, agentKey);

    // تسجيل الحدث بـ Audit Log
    await db.from('knowledge_vault_audit_log').insert({
      agent_key: agentKey,
      action: 'sop_updated',
      actor: 'admin',
      details: { item: 'business_glossary_add', term: payload.term, table: payload.maps_to_table },
    }).catch(() => {/* non-blocking */});

    return NextResponse.json({ success: true, item: data, message: 'تم إضافة المصطلح للقاموس التجاري بنجاح' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const body = await req.json();
    const { itemId, isActive, term, synonyms, mapsToTable, mapsToColumn, queryType, aggregationFn, defaultFilter } = body;

    if (!itemId) {
      return NextResponse.json({ success: false, error: 'معرف المصطلح itemId مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;
    const updateData: any = {};

    if (typeof isActive === 'boolean') updateData.is_active = isActive;
    if (term) updateData.term = term.trim();
    if (Array.isArray(synonyms)) updateData.synonyms = synonyms.map((s: string) => s.trim());
    if (mapsToTable) updateData.maps_to_table = mapsToTable.trim();
    if (mapsToColumn) updateData.maps_to_column = mapsToColumn.trim();
    if (queryType) updateData.query_type = queryType;
    if (aggregationFn) updateData.aggregation_fn = aggregationFn;
    if (typeof defaultFilter !== 'undefined') updateData.default_filter = defaultFilter ? defaultFilter.trim() : null;

    const { data, error } = await db
      .from('business_glossary')
      .update(updateData)
      .eq('id', itemId)
      .select()
      .single();

    if (error) throw error;

    await broadcastCacheInvalidation(db, agentKey);

    return NextResponse.json({ success: true, item: data, message: 'تم تحديث المصطلح التجاري بنجاح' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get('itemId');

    if (!itemId) {
      return NextResponse.json({ success: false, error: 'معرف المصطلح itemId مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;
    const { error } = await db.from('business_glossary').delete().eq('id', itemId);

    if (error) throw error;

    await broadcastCacheInvalidation(db, agentKey);

    return NextResponse.json({ success: true, message: 'تم حذف المصطلح التجاري وإرسال إشارة إبطال الكاش' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}
