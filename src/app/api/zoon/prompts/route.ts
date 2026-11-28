// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { createClient } from '@supabase/supabase-js';

const getSupabase = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.ZOON_SUPABASE_URL || "", process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY || "");

// GET: Ø¬Ù„Ø¨ Ø¬Ù…ÙŠØ¹ Ù†Ø³Ø® Ø§Ù„Ø³ÙŠØ³ØªÙ… Ø¨Ø±ÙˆÙ…Ø¨Øª
export async function GET() {
  try {
    const { data, error } = await getSupabase()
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
  try {
    const body = await req.json();
    const { content, note, created_by } = body;

    // Ø¬Ù„Ø¨ Ø±Ù‚Ù… Ø¢Ø®Ø± Ù†Ø³Ø®Ø©
    const { data: lastPrompt } = await getSupabase()
      .from('system_prompts')
      .select('version')
      .order('version', { ascending: false })
      .limit(1)
      .single();

    const nextVersion = ((lastPrompt as any)?.version || 0) + 1;

    const { data, error } = await getSupabase()
      .from('system_prompts')
      .insert({
        version: nextVersion,
        content,
        note: note || null,
        created_by: created_by || null,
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

