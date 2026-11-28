/**
 * /api/admin/knowledge-vault/[agentKey]/documents
 * GET    → جلب قائمة المستندات
 * POST   → رفع مستند جديد + 768D Vector + تسجيل في سجل التغييرات
 * PATCH  → تعديل مستند + إعادة الفهرسة 0ms + تسجيل
 * DELETE → حذف مستند + إبطال الكاش + تسجيل
 */
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { generateEmbedding, embeddingToPostgres } from '@/core/memory/embeddings';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';

async function logAudit(db: any, agentKey: string, action: string, details: Record<string, any>, actor = 'admin') {
  try {
    await db.from('knowledge_vault_audit_log').insert({ agent_key: agentKey, action, actor, details });
  } catch { /* لا يعيق العملية الأساسية */ }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const db = supabaseServiceRole as any;

    const { data, error } = await db
      .from('knowledge_vault')
      .select('id, title, content, file_type, version, is_active, conflict_status, created_at, updated_at')
      .eq('role_key', agentKey)
      .order('updated_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ success: true, documents: data || [] });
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
    const formData = await req.formData();
    const file  = formData.get('file') as File | null;
    const title = (formData.get('title') as string) || file?.name || 'مستند معرفي جديد';

    if (!file) {
      return NextResponse.json({ success: false, error: 'لم يتم إرفاق أي ملف' }, { status: 400 });
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'md';
    let textContent = await file.text();
    if (!textContent || textContent.trim().length < 5) {
      textContent = `[مستند معرفي: ${title}] - تم رفع المستند لـ ${agentKey}`;
    }

    const embedding   = await generateEmbedding(textContent.trim(), 'RETRIEVAL_DOCUMENT');
    const pgVectorStr = embeddingToPostgres(embedding);

    const db      = supabaseServiceRole as any;
    const payload = {
      layer: 'role', role_key: agentKey, title,
      content: textContent.trim(), file_type: ext,
      embedding: pgVectorStr, chunk_index: 0, chunk_total: 1,
      version: 1, is_active: true, conflict_status: 'clean',
      created_by: 'kv_direct_upload', updated_at: new Date().toISOString(),
    };

    const { data, error } = await db.from('knowledge_vault').insert(payload).select().single();
    if (error) throw error;

    agentConfigCache.invalidate(agentKey);

    await logAudit(db, agentKey, 'doc_uploaded', { docId: data.id, fileName: file.name, title, size: textContent.length });
    await logAudit(db, agentKey, 'cache_invalidated', { reason: 'doc_uploaded', docId: data.id });

    return NextResponse.json({ success: true, document: data, message: 'تم رفع المستند وتوليد متجهات 768D بنجاح' });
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
    const { docId, isActive, content, title } = body;

    if (!docId) {
      return NextResponse.json({ success: false, error: 'معرف المستند docId مطلوب' }, { status: 400 });
    }

    const db         = supabaseServiceRole as any;
    const updateData: any = { updated_at: new Date().toISOString() };

    if (typeof isActive === 'boolean') updateData.is_active = isActive;
    if (title)   updateData.title   = title;

    if (content && typeof content === 'string') {
      updateData.content   = content.trim();
      const embedding      = await generateEmbedding(content.trim(), 'RETRIEVAL_DOCUMENT');
      updateData.embedding = embeddingToPostgres(embedding);
    }

    const { data, error } = await db.from('knowledge_vault').update(updateData).eq('id', docId).select().single();
    if (error) throw error;

    agentConfigCache.invalidate(agentKey);

    const action = typeof isActive === 'boolean' ? 'doc_toggled' : 'sop_updated';
    await logAudit(db, agentKey, action, { docId, isActive, titleChanged: !!title, contentChanged: !!content });
    await logAudit(db, agentKey, 'cache_invalidated', { reason: action, docId });

    return NextResponse.json({ success: true, document: data, message: 'تم تحديث المستند وإعادة توليد المتجهات' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey }  = await params;
    const { searchParams } = new URL(req.url);
    const docId = searchParams.get('docId');

    if (!docId) {
      return NextResponse.json({ success: false, error: 'معرف المستند docId مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;

    // جلب عنوان المستند قبل الحذف للسجل
    const { data: docInfo } = await db.from('knowledge_vault').select('title').eq('id', docId).single();

    const { error } = await db.from('knowledge_vault').delete().eq('id', docId);
    if (error) throw error;

    agentConfigCache.invalidate(agentKey);

    await logAudit(db, agentKey, 'doc_deleted', { docId, title: docInfo?.title });
    await logAudit(db, agentKey, 'cache_invalidated', { reason: 'doc_deleted', docId });

    return NextResponse.json({ success: true, message: 'تم حذف المستند وإبطال كاش الوكيل' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}
