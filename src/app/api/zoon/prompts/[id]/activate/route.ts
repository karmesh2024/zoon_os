// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { createClient } from '@supabase/supabase-js';

const getSupabase = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.ZOON_SUPABASE_URL || "", process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY || "");

// PATCH: تفعيل نسخة محددة من البرومبت
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // 1. إلغاء تفعيل جميع النسخ أولاً
    const { error: deactivateError } = await getSupabase()
      .from('system_prompts')
      .update({ is_active: false } as any)
      .eq('is_active', true);

    if (deactivateError) throw deactivateError;

    // 2. تفعيل النسخة المطلوبة
    const { error: activateError } = await getSupabase()
      .from('system_prompts')
      .update({ is_active: true } as any)
      .eq('id', id);

    if (activateError) throw activateError;

    return NextResponse.json({ success: true, message: 'تم تفعيل النسخة بنجاح' });
  } catch (error: any) {
    console.error('Error activating prompt:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
