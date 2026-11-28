// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature } from '@/core/webhooks/security';
import { processWebhookEvent, WebhookPayload } from '@/core/webhooks/webhook-processor';

/**
 * POST /api/webhook
 * نقطة استقبال أحداث خارجية (ERP, Delivery, System Alerts)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const signature = req.headers.get('x-webhook-signature');
    const userId = req.headers.get('x-user-id') || body.userId;

    if (!userId) {
      return NextResponse.json({ error: 'userId مطلوب' }, { status: 400 });
    }

    // التحقق من التوقيع (يُتجاوز في التطوير تلقائياً)
    const isValid = await verifyWebhookSignature(body, signature, userId);
    if (!isValid) {
      return NextResponse.json({ error: 'توقيع غير صالح' }, { status: 401 });
    }

    const payload: WebhookPayload = {
      event: body.event,
      data: body.data || {},
      timestamp: body.timestamp || new Date().toISOString(),
      source: body.source,
    };

    if (!payload.event) {
      return NextResponse.json({ error: 'حقل event مطلوب' }, { status: 400 });
    }

    // تشغيل الوكيل في الخلفية (fire-and-forget)
    processWebhookEvent(userId, payload);

    return NextResponse.json({
      success: true,
      message: `تم استلام الحدث: ${payload.event}`,
    });

  } catch (err: any) {
    console.error('[Webhook API] ❌ خطأ:', err.message);
    return NextResponse.json({ error: 'خطأ داخلي في المعالج' }, { status: 500 });
  }
}
