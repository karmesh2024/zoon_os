// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';
import { authorizeDatabaseAdmin } from '@/lib/database/require-database-admin';


// PATCH: تفعيل نسخة محددة من البرومبت
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeDatabaseAdmin(req);
  if (!auth.ok) return NextResponse.json({ error: 'غير مصرح بتفعيل برومبت النظام.', code: auth.code }, { status: auth.status });
  const { id } = await params;

  try {
    // 1. إلغاء تفعيل جميع النسخ أولاً
    const { error: deactivateError } = await getSupabaseAdmin()
      .from('system_prompts')
      .update({ is_active: false } as any)
      .eq('is_active', true);

    if (deactivateError) throw deactivateError;

    // 2. تفعيل النسخة المطلوبة
    const { error: activateError } = await getSupabaseAdmin()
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
