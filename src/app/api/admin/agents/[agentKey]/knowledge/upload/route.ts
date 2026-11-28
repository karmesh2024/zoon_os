/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Knowledge File Upload API
 * /api/admin/agents/[agentKey]/knowledge/upload
 * ═══════════════════════════════════════════════════════════════
 *
 * POST → يستقبل الملف → يرفعه لـ Supabase Storage
 *        ثم يُسجّله في zoon_agent_knowledge_sources بـ status='pending'
 *        ثم يُعيد storage_path للـ Wizard لإتمام ربط المصدر
 *
 * البنية في Storage:
 *   agent-knowledge-files/
 *     └── {agent_id}/
 *           └── {timestamp}_{filename}
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';

// الأنواع المدعومة للرفع
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;

    // جلب الوكيل للتحقق من وجوده والحصول على agent_id
    const { data: agent, error: agentErr } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .select('id, agent_key, display_name')
      .eq('agent_key', agentKey)
      .single();

    if (agentErr || !agent) {
      return NextResponse.json(
        { success: false, error: `الوكيل (${agentKey}) غير موجود` },
        { status: 404 }
      );
    }

    // استخراج الملف من FormData
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const label = formData.get('label') as string | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'لم يتم إرسال أي ملف' },
        { status: 400 }
      );
    }

    // التحقق من نوع الملف
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: `نوع الملف (${file.type}) غير مدعوم. الأنواع المدعومة: PDF, DOCX, TXT, CSV, MD, JSON`,
        },
        { status: 400 }
      );
    }

    // التحقق من حجم الملف
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: `حجم الملف (${(file.size / 1024 / 1024).toFixed(1)} MB) يتجاوز الحد الأقصى (50 MB)`,
        },
        { status: 400 }
      );
    }

    // بناء مسار الملف في Storage: {agent_id}/{timestamp}_{filename}
    const timestamp = Date.now();
    const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${agent.id}/${timestamp}_${safeFilename}`;

    // تحويل الملف لـ ArrayBuffer للرفع
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = new Uint8Array(arrayBuffer);

    // رفع الملف إلى Supabase Storage
    const { error: uploadErr } = await (supabaseServiceRole as any)
      .storage
      .from('agent-knowledge-files')
      .upload(storagePath, fileBuffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { success: false, error: `فشل رفع الملف: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    // تسجيل مصدر المعرفة في الجدول بـ processing_status = 'pending'
    const { data: inserted, error: dbErr } = await (supabaseServiceRole as any)
      .from('zoon_agent_knowledge_sources')
      .insert({
        agent_id: agent.id,
        source_type: 'file_upload',
        label: label || file.name,
        description: `ملف مرفوع: ${file.name}`,
        storage_path: storagePath,
        processing_status: 'pending',
        operations: ['read', 'search'],
        sort_order: 4,
        config: {
          original_filename: file.name,
          file_size_bytes: file.size,
          mime_type: file.type,
          chunk_size: 512,
          chunk_overlap: 64,
          embedding_model: 'gemini-embedding-2',
          memory_scope: 'agent',
        },
        is_active: true,
      })
      .select('id, source_type, label, storage_path, processing_status')
      .single();

    if (dbErr) {
      // لو فشل التسجيل في الـ DB، احذف الملف من Storage لتجنب الأيتام
      await (supabaseServiceRole as any)
        .storage
        .from('agent-knowledge-files')
        .remove([storagePath]);

      return NextResponse.json(
        { success: false, error: `فشل تسجيل الملف في قاعدة البيانات: ${dbErr.message}` },
        { status: 500 }
      );
    }

    // إرجاع بيانات الملف المرفوع للـ Wizard
    return NextResponse.json({
      success: true,
      sourceId: inserted.id,
      storagePath,
      label: inserted.label,
      processingStatus: 'pending',
      fileSizeBytes: file.size,
      mimeType: file.type,
      message: `تم رفع الملف (${file.name}) بنجاح. يُعالج الآن لتوليد الـ embeddings... ⏳`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع أثناء الرفع: ${err.message}` },
      { status: 500 }
    );
  }
}
