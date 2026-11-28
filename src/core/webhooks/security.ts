import crypto from 'crypto';

/**
 * التحقق من صحة توقيع Webhook (HMAC) لضمان أن الطلب قادم من مصدر موثوق
 */
export async function verifyWebhookSignature(
  payload: any,
  signature: string | null,
  userId: string
): Promise<boolean> {
  // مفتاح سري للتطوير، وفي الإنتاج يُجلب من جدول user_webhooks في قاعدة البيانات
  const secretKey = process.env.WEBHOOK_SECRET || 'zoon-default-secret';

  // في بيئة التطوير نتجاوز التحقق مؤقتاً لتسهيل الاختبار
  if (process.env.NODE_ENV === 'development') {
    console.warn('⚠️ [Security] تجاوز التحقق من توقيع Webhook (وضع التطوير).');
    return true;
  }

  if (!signature) return false;

  try {
    const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);

    const expectedSignature = crypto
      .createHmac('sha256', secretKey)
      .update(payloadString)
      .digest('hex');

    // مقارنة آمنة لمنع هجمات التوقيت (Timing Attacks)
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  } catch (err) {
    console.error('❌ [Security] فشل التحقق من توقيع Webhook:', err);
    return false;
  }
}
