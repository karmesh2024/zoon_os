/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent Avatar Upload API
 * /api/admin/agent-builder/upload-avatar
 * ═══════════════════════════════════════════════════════════════
 *
 * POST → يستقبل صورة الوكيل → يرفعها إلى Supabase Storage (zoon-media bucket)
 *        ثم يُعيد الـ Public URL للويزرد لحفظه في avatar_url
 *
 * البنية في Storage:
 *   zoon-media/
 *     └── agent-avatars/
 *           └── {timestamp}_{random}.png
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const BUCKET = 'zoon-media';
const FOLDER = 'agent-avatars';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ success: false, error: 'لم يتم إرسال أي ملف' }, { status: 400 });
    }

    // التحقق من نوع الملف
    if (!file.type.startsWith('image/')) {
      return NextResponse.json(
        { success: false, error: 'نوع الملف غير مدعوم. يجب أن يكون صورة (PNG, JPG, WEBP).' },
        { status: 400 }
      );
    }

    // التحقق من الحجم
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { success: false, error: `حجم الصورة (${(file.size / 1024 / 1024).toFixed(1)} MB) يتجاوز الحد (5 MB)` },
        { status: 400 }
      );
    }

    // بناء اسم الملف الفريد
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const storagePath = `${FOLDER}/${uniqueName}`;

    // تحويل الملف لـ ArrayBuffer
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = new Uint8Array(arrayBuffer);

    // رفع الصورة إلى Supabase Storage
    const { error: uploadErr } = await (supabaseServiceRole as any)
      .storage
      .from(BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: file.type,
        upsert: false,
        cacheControl: '31536000', // Cache لسنة كاملة
      });

    if (uploadErr) {
      console.error('[Avatar Upload] Storage error:', uploadErr);
      return NextResponse.json(
        { success: false, error: `فشل رفع الصورة: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    // جلب الـ Public URL
    const { data: urlData } = (supabaseServiceRole as any)
      .storage
      .from(BUCKET)
      .getPublicUrl(storagePath);

    const publicUrl: string = urlData?.publicUrl;
    if (!publicUrl) {
      return NextResponse.json({ success: false, error: 'فشل الحصول على رابط الصورة العام' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      avatarUrl: publicUrl,
      storagePath,
      message: 'تم رفع صورة الوكيل بنجاح ✅',
    });
  } catch (err: any) {
    console.error('[Avatar Upload] Unexpected error:', err);
    return NextResponse.json(
      { success: false, error: `خطأ غير متوقع: ${err.message}` },
      { status: 500 }
    );
  }
}
