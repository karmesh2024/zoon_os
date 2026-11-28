/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Swarm Template Import / Export API
 * ═══════════════════════════════════════════════════════════════
 * GET  /api/admin/swarm-templates/export        → تصدير قوالب الأسراب كملف JSON تنزيلي
 * POST /api/admin/swarm-templates/export       → استيراد قوالب من ملف JSON وحفظها في DB
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { routingDBLoader } from '@/core/routing/db-loader';

export async function GET() {
  try {
    const db = supabaseServiceRole as any;
    const { data: templates, error } = await db
      .from('swarm_templates')
      .select('name, description, trigger_keywords, agents, execution_strategy, is_hybrid, min_word_count, cost_tier, is_active');

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    const exportPayload = {
      version: '3.0',
      exported_at: new Date().toISOString(),
      system: 'Zoon OS Swarm Engine',
      templates_count: templates?.length || 0,
      templates: templates || [],
    };

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="zoon_swarm_templates_${Date.now()}.json"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const templatesToImport = Array.isArray(body) ? body : (body.templates || [body]);

    if (!templatesToImport.length) {
      return NextResponse.json({ success: false, error: 'ملف JSON لا يحتوي على قوالب أسراب صالحة' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;
    let importedCount = 0;
    const errors: string[] = [];

    for (const t of templatesToImport) {
      if (!t.name) continue;

      const payload = {
        name: t.name,
        description: t.description || `استيراد من ملف JSON`,
        trigger_keywords: t.trigger_keywords || [t.name],
        agents: t.agents || [],
        execution_strategy: t.execution_strategy || 'auto',
        is_hybrid: t.is_hybrid || false,
        min_word_count: t.min_word_count || 3,
        created_by: 'template_import',
        is_active: t.is_active !== false,
        updated_at: new Date().toISOString(),
      };

      const { data: existing } = await db
        .from('swarm_templates')
        .select('id')
        .eq('name', t.name)
        .single();

      if (existing) {
        await db.from('swarm_templates').update(payload).eq('id', existing.id);
      } else {
        await db.from('swarm_templates').insert(payload);
      }
      importedCount++;
    }

    // إبطال الكاش
    routingDBLoader.invalidateCache();

    return NextResponse.json({
      success: true,
      importedCount,
      message: `تم استيراد ${importedCount} قالب سرب وحفظها في قاعدة البيانات بنجاح 🚀`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
