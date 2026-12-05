// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { authorizeDatabaseAdmin } from '@/lib/database/require-database-admin';


// GET: Ø¬Ù„Ø¨ Ø¬Ù…ÙŠØ¹ Ù†Ø³Ø® Ø§Ù„Ø³ÙŠØ³ØªÙ… Ø¨Ø±ÙˆÙ…Ø¨Øª
export async function GET(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ error: 'غير مصرح بإدارة برومبتات النظام.', code: auth.code }, { status: auth.status });
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('system_prompts')
      .select('*')
      .order('version', { ascending: false });

    if (error) {
      console.error('Error fetching prompts:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data ?? []);
  } catch (error: any) {
    console.error('Error fetching prompts:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST: Ø¥Ø¶Ø§ÙØ© Ù†Ø³Ø®Ø© Ø¬Ø¯ÙŠØ¯Ø© Ù…Ù† Ø§Ù„Ø¨Ø±ÙˆÙ…Ø¨Øª
export async function POST(req: NextRequest) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ error: 'غير مصرح بإدارة برومبتات النظام.', code: auth.code }, { status: auth.status });
  try {
    const body = await req.json();
    const { content, note, created_by } = body;

    // Ø¬Ù„Ø¨ Ø±Ù‚Ù… Ø¢Ø®Ø± Ù†Ø³Ø®Ø©
    const { data: lastPrompt } = await getSupabaseAdmin()
      .from('system_prompts')
      .select('version')
      .order('version', { ascending: false })
      .limit(1)
      .single();

    const nextVersion = ((lastPrompt as any)?.version || 0) + 1;

    const { data, error } = await getSupabaseAdmin()
      .from('system_prompts')
      .insert({
        version: nextVersion,
        content,
        note: note || null,
        created_by: auth.userId,
        is_active: false
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating prompt:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error('Error creating prompt:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

