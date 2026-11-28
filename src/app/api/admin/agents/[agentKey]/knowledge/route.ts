/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent Knowledge Sources API
 * /api/admin/agents/[agentKey]/knowledge
 * ═══════════════════════════════════════════════════════════════
 *
 * GET  → جلب جميع مصادر قاعدة المعرفة المرتبطة بالوكيل
 * POST → ربط مصادر قاعدة معرفة جديدة بالوكيل (4 أنواع)
 *        supabase_vector | db_connector | external_url | file_upload
 *
 * التدفق عند file_upload:
 *   1. المستخدم يرفع الملف عبر /api/admin/agents/[agentKey]/knowledge/upload
 *   2. النظام يخزنه في Supabase Storage → 'agent-knowledge-files'
 *   3. يُسجَّل في zoon_agent_knowledge_sources بـ status='pending'
 *   4. Background Job يقرأ الملف → يولّد embeddings → يخزنها في agent_memory
 *   5. يُحدَّث processing_status إلى 'embedded'
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { z } from 'zod';

// ── Zod Schema لمصدر المعرفة الواحد ──────────────────────────────────────

const TableAccessSchema = z.object({
  name: z.string().min(1),
  operations: z.array(z.enum(['read', 'aggregate'])).min(1),
  allowed_columns: z.array(z.string()).optional(),
  row_filter: z.string().optional(),
});

const KnowledgeSourceSchema = z.discriminatedUnion('source_type', [
  // النوع 1: RAG على agent_memory
  z.object({
    source_type: z.literal('supabase_vector'),
    label: z.string().min(2).max(128),
    description: z.string().optional(),
    operations: z.array(z.enum(['read', 'search'])).default(['read', 'search']),
    sort_order: z.number().int().default(1),
    config: z.object({
      scope: z.enum(['agent', 'team', 'global']).default('agent'),
      memory_types: z.array(z.string()).optional(),
      top_k: z.number().int().min(1).max(20).default(5),
      similarity_threshold: z.number().min(0.5).max(1.0).default(0.75),
      embedding_model: z.string().default('gemini-embedding-2'),
    }),
  }),

  // النوع 2: استعلام SQL مباشر
  z.object({
    source_type: z.literal('db_connector'),
    label: z.string().min(2).max(128),
    description: z.string().optional(),
    operations: z.array(z.enum(['read', 'aggregate'])).min(1),
    sort_order: z.number().int().default(2),
    config: z.object({
      connection_id: z.string().min(1),
      tables: z.array(TableAccessSchema).min(1, 'يجب تحديد جدول واحد على الأقل'),
    }),
  }),

  // النوع 3: رابط خارجي
  z.object({
    source_type: z.literal('external_url'),
    label: z.string().min(2).max(128),
    description: z.string().optional(),
    operations: z.array(z.enum(['read'])).default(['read']),
    sort_order: z.number().int().default(3),
    config: z.object({
      url: z.string().url('الرابط يجب أن يكون URL صالح'),
      refresh_interval_hours: z.number().int().min(1).max(720).default(24),
      store_as_memory: z.boolean().default(true),
      memory_scope: z.enum(['agent', 'team']).default('agent'),
    }),
  }),

  // النوع 4: رفع ملف
  z.object({
    source_type: z.literal('file_upload'),
    label: z.string().min(2).max(128),
    description: z.string().optional(),
    operations: z.array(z.enum(['read', 'search'])).default(['read', 'search']),
    sort_order: z.number().int().default(4),
    storage_path: z.string().min(1, 'مسار الملف في Storage مطلوب'),
    config: z.object({
      original_filename: z.string(),
      file_size_bytes: z.number().int().positive(),
      mime_type: z.string(),
      chunk_size: z.number().int().min(128).max(2048).default(512),
      chunk_overlap: z.number().int().min(0).max(256).default(64),
      embedding_model: z.string().default('gemini-embedding-2'),
      memory_scope: z.enum(['agent', 'team']).default('agent'),
    }),
  }),
]);

const SaveKnowledgeSourcesBody = z.object({
  sources: z.array(KnowledgeSourceSchema).min(1, 'يجب تحديد مصدر واحد على الأقل'),
  replaceAll: z.boolean().default(false), // إذا true يحذف القديم ويستبدله
});

// ── دالة التحقق من صيغة الـ UUID ──────────────────────────────────────────
function isValidUuid(id?: string | null): boolean {
  if (!id) return false;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);
}

// ── GET: جلب مصادر المعرفة للوكيل ────────────────────────────────────────

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;

    // 1. جلب id (UUID) للوكيل حصرياً من جدول zoon_agents
    const { data: zoonAgent } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .select('id, agent_key, display_name, role')
      .eq('agent_key', agentKey)
      .maybeSingle();

    const targetUuid = isValidUuid(zoonAgent?.id) ? zoonAgent.id : null;

    if (!targetUuid) {
      return NextResponse.json({
        success: true,
        agent: { id: agentKey, key: agentKey, name: agentKey, role: 'synthesizer' },
        sources: [],
        count: 0,
      });
    }

    // 2. جلب مصادر المعرفة بالـ UUID الصالح حصراً لمنع خطأ 500 في PostgreSQL
    const { data: sources, error: sourcesErr } = await (supabaseServiceRole as any)
      .from('zoon_agent_knowledge_sources')
      .select('*')
      .eq('agent_id', targetUuid)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (sourcesErr) {
      return NextResponse.json(
        { success: false, error: `خطأ في جلب مصادر المعرفة: ${sourcesErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      agent: {
        id: targetUuid,
        key: agentKey,
        name: zoonAgent?.display_name || agentKey,
        role: zoonAgent?.role || 'synthesizer',
      },
      sources: sources ?? [],
      count: sources?.length ?? 0,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}

// ── POST: حفظ مصادر قاعدة المعرفة للوكيل ────────────────────────────────

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const body = await req.json();

    const parseResult = SaveKnowledgeSourcesBody.safeParse(body);
    if (!parseResult.success) {
      const errors = parseResult.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
      return NextResponse.json(
        { success: false, error: `بيانات غير صالحة: ${errors}` },
        { status: 400 }
      );
    }

    const { sources, replaceAll } = parseResult.data;

    // 1. استخراج الـ UUID للوكيل من zoon_agents أو agent_metadata_catalog
    let targetUuid: string | null = null;

    const { data: zoonAgent } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .select('id')
      .eq('agent_key', agentKey)
      .maybeSingle();

    if (isValidUuid(zoonAgent?.id)) {
      targetUuid = zoonAgent.id;
    } else {
      const { data: catalogAgent } = await (supabaseServiceRole as any)
        .from('agent_metadata_catalog')
        .select('id')
        .eq('agent_key', agentKey)
        .maybeSingle();
      if (isValidUuid(catalogAgent?.id)) {
        targetUuid = catalogAgent.id;
      }
    }

    // 2. إذا لم يجد UUID، أنشئ السجل في zoon_agents فوراً واجلب الـ id الناتج
    if (!targetUuid) {
      const { data: newAgent } = await (supabaseServiceRole as any)
        .from('zoon_agents')
        .upsert({
          agent_key: agentKey,
          display_name: agentKey,
          is_active: true,
        }, { onConflict: 'agent_key' })
        .select('id')
        .maybeSingle();

      if (isValidUuid(newAgent?.id)) {
        targetUuid = newAgent.id;
      }
    }

    // 3. ضمان حتمي بوجود السجل في جدول zoon_agents بنفس الـ targetUuid لمطابقة الـ Foreign Key
    if (targetUuid) {
      await (supabaseServiceRole as any)
        .from('zoon_agents')
        .upsert({
          id: targetUuid,
          agent_key: agentKey,
          display_name: agentKey,
          is_active: true,
        }, { onConflict: 'agent_key' });
    } else {
      console.error(`[KnowledgeAPI] Error: Unable to resolve UUID for agentKey: ${agentKey}`);
      return NextResponse.json(
        { success: false, error: `تعذر إيجاد معرف صالح للوكيل (${agentKey})` },
        { status: 400 }
      );
    }

    // بناء الصفوف للإدراج
    const rows = sources.map((src, idx) => {
      const baseRow: Record<string, any> = {
        agent_id: targetUuid,
        source_type: src.source_type,
        label: src.label,
        description: src.description ?? null,
        config: src.config,
        operations: src.operations,
        sort_order: src.sort_order ?? idx + 1,
        is_active: true,
        processing_status: src.source_type === 'file_upload' ? 'pending' : 'ready',
      };
      if (src.source_type === 'file_upload') {
        baseRow.storage_path = src.storage_path;
      }
      return baseRow;
    });

    // إذا كُتب replaceAll: نحذف المصادر السابقة للوكيل
    if (replaceAll) {
      await (supabaseServiceRole as any)
        .from('zoon_agent_knowledge_sources')
        .delete()
        .eq('agent_id', targetUuid);
    } else {
      // حذف أي مصادر قديمة سابقة بنفس الـ agent_id والـ source_type لتجنب التكرار
      for (const r of rows) {
        await (supabaseServiceRole as any)
          .from('zoon_agent_knowledge_sources')
          .delete()
          .eq('agent_id', targetUuid)
          .eq('source_type', r.source_type)
          .eq('label', r.label);
      }
    }

    // إدراج الصفوف الجديدة بنجاح عبر insert المباشر
    const { data: inserted, error: insertErr } = await (supabaseServiceRole as any)
      .from('zoon_agent_knowledge_sources')
      .insert(rows)
      .select('id, source_type, label, processing_status, sort_order');

    if (insertErr) {
      console.error('[KnowledgeAPI] Error inserting knowledge sources:', insertErr);
      return NextResponse.json(
        { success: false, error: `فشل حفظ مصادر المعرفة: ${insertErr.message}` },
        { status: 500 }
      );
    }

    // إحصائيات التقرير
    const savedByType = (inserted ?? []).reduce((acc: Record<string, number>, row: any) => {
      acc[row.source_type] = (acc[row.source_type] ?? 0) + 1;
      return acc;
    }, {});

    const pendingFiles = (inserted ?? []).filter((r: any) => r.processing_status === 'pending').length;

    return NextResponse.json({
      success: true,
      agentKey,
      savedCount: inserted?.length ?? 0,
      savedByType,
      pendingEmbedding: pendingFiles,
      message: pendingFiles > 0
        ? `تم حفظ ${inserted?.length} مصدر. ${pendingFiles} ملف في انتظار التحويل لـ embeddings.`
        : `تم حفظ ${inserted?.length} مصدر معرفة للوكيل بنجاح! 🧠`,
      sources: inserted ?? [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}

// ── DELETE: حذف مصدر معرفة بالمعرف ──────────────────────────────────────

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const { sourceId } = await req.json();

    if (!sourceId) {
      return NextResponse.json(
        { success: false, error: 'sourceId مطلوب' },
        { status: 400 }
      );
    }

    // جلب الـ agent_id للتحقق من الملكية
    const { data: agent } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .select('id')
      .eq('agent_key', agentKey)
      .single();

    if (!agent) {
      return NextResponse.json(
        { success: false, error: 'الوكيل غير موجود' },
        { status: 404 }
      );
    }

    // التحقق من وجود الملف قبل حذفه من Storage
    const { data: source } = await (supabaseServiceRole as any)
      .from('zoon_agent_knowledge_sources')
      .select('storage_path, source_type')
      .eq('id', sourceId)
      .eq('agent_id', agent.id)
      .single();

    // لو كان ملفاً → احذفه من Storage أيضاً
    if (source?.source_type === 'file_upload' && source?.storage_path) {
      await (supabaseServiceRole as any)
        .storage
        .from('agent-knowledge-files')
        .remove([source.storage_path]);
    }

    // حذف السجل من الجدول
    const { error: delErr } = await (supabaseServiceRole as any)
      .from('zoon_agent_knowledge_sources')
      .delete()
      .eq('id', sourceId)
      .eq('agent_id', agent.id);

    if (delErr) {
      return NextResponse.json(
        { success: false, error: `فشل الحذف: ${delErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'تم حذف مصدر المعرفة بنجاح',
      deletedStorageFile: source?.storage_path ?? null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}
