/**
 * /api/admin/knowledge-vault/[agentKey]/audit
 * GET  → جلب سجل التغييرات للوكيل
 * POST → تسجيل حدث جديد في السجل
 */
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const db = supabaseServiceRole as any;

    const { data, error } = await db
      .from('knowledge_vault_audit_log')
      .select('*')
      .eq('agent_key', agentKey)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return NextResponse.json({ success: true, logs: data || [] });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;
    const body = await req.json();
    const { action, actor = 'admin', details = {} } = body;

    if (!action) {
      return NextResponse.json({ success: false, error: 'action مطلوب' }, { status: 400 });
    }

    const db = supabaseServiceRole as any;
    const { data, error } = await db
      .from('knowledge_vault_audit_log')
      .insert({ agent_key: agentKey, action, actor, details })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, log: data });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
