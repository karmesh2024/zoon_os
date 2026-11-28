/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Knowledge Vault RAG Settings API Route
 * 📁 /api/admin/knowledge-vault/[agentKey]/rag
 * ═══════════════════════════════════════════════════════════════
 * PATCH → تحديث RAG Threshold وإبطال كاش الوكيل فورياً
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const body = await req.json();
    const { threshold } = body;

    // 1. التحقق من التواجد وصحة الرقم
    if (typeof threshold !== 'number' || threshold < 0.3 || threshold > 0.95) {
      return NextResponse.json(
        { success: false, error: 'قيمة RAG Threshold يجب أن تكون بين 0.30 و 0.95' },
        { status: 400 }
      );
    }

    const db = supabaseServiceRole as any;

    // 2. التحديث في جدول agent_metadata_catalog
    const { error } = await db
      .from('agent_metadata_catalog')
      .update({
        rag_threshold: threshold,
        updated_at: new Date().toISOString(),
      })
      .eq('agent_key', agentKey);

    if (error) {
      throw error;
    }

    // 3. الإبطال الحدثي الفوري للكاش المخبأ في الذاكرة
    agentConfigCache.invalidate(agentKey);

    // 4. تسجيل في سجل التغييرات
    await db.from('knowledge_vault_audit_log').insert({
      agent_key: agentKey,
      action: 'threshold_changed',
      actor: 'admin',
      details: { newThreshold: threshold, warning: threshold < 0.65 },
    }).catch(() => {/* non-blocking */});

    const isLow = threshold < 0.65;
    return NextResponse.json({
      success: true,
      agentKey,
      threshold,
      warning: isLow ? '⚠️ عتبة RAG منخفضة وقد تُقلل دقة الاسترجع للبيانات المالية.' : null,
    });
  } catch (error: any) {
    console.error('[KnowledgeVault RAG API] Error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'فشل تحديث RAG Threshold' },
      { status: 500 }
    );
  }
}
