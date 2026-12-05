// @ts-nocheck
/**
 * Webhook Processor v2.0 — Supabase Edition
 * ════════════════════════════════════════════
 * ✅ محوّل من Prisma → Supabase ليتوافق مع zoon-os-full
 * يتلقى أحداث خارجية (ERP, Delivery, Alerts) ويشغّل وكيلاً مستقلاً
 */

import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createClient } from '@supabase/supabase-js';
import { triggerZoonAgent } from './trigger-agent';

// ✅ Supabase service client بدلاً من Prisma
const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

const google = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
});

export interface WebhookPayload {
  event: string;              // مثال: 'delivery.delayed', 'erp.order.created'
  data: Record<string, any>;  // بيانات الحدث
  timestamp: string;
  source?: string;            // مصدر الحدث: 'erp', 'delivery', 'system'
}

/**
 * معالج الـ Webhook الرئيسي
 * يتلقى الحدث → يبني prompt → يشغّل وكيل Zoon مستقل في الخلفية
 */
export async function processWebhookEvent(
  userId: string,
  payload: WebhookPayload
): Promise<void> {
  throw new Error('ZOON_WEBHOOK_EXECUTION_AUTHORITY_REQUIRED');
  console.info(`[Zoon Webhook] 🔔 مستخدم ${userId} | حدث: ${payload.event} | مصدر: ${payload.source || 'unknown'}`);

  const agentPrompt = buildPromptFromEvent(payload);

  // تشغيل الوكيل في الخلفية بدون انتظار (fire-and-forget)
  triggerZoonAgent(userId, agentPrompt).catch(err =>
    console.error('[Webhook] فشل تشغيل الوكيل:', err)
  );
}

/**
 * بناء prompt واضح للوكيل بناءً على نوع الحدث
 * يمكن توسيع القائمة لأي نظام ERP
 */
function buildPromptFromEvent(payload: WebhookPayload): string {
  const eventMessages: Record<string, (data: Record<string, any>) => string> = {
    // ── أحداث التوصيل ────────────────────────────────────────────
    'delivery.delayed': (d) =>
      `تنبيه: المندوب [${d.driverName}] متأخر عن التسليم منذ ${d.minutesDelayed} دقيقة.
       رقم الطلب: ${d.orderId}. الموقع: ${d.location || 'غير معروف'}.
       المطلوب: تحليل الوضع واقتراح إجراء مناسب.`,

    'order.failed': (d) =>
      `فشل تسليم الطلب رقم ${d.orderId} للعميل ${d.customerName}.
       السبب: ${d.reason}.
       المطلوب: اقتراح حل فوري وتجهيز تقرير للإدارة.`,

    // ── أحداث ERP ────────────────────────────────────────────────
    'erp.order.created': (d) =>
      `طلب جديد في نظام ERP: رقم ${d.orderId} بقيمة ${d.amount}.
       العميل: ${d.customerName}. المنتجات: ${d.items?.length || 0} صنف.
       المطلوب: التحقق من المخزون وتأكيد الطلب.`,

    'erp.payment.received': (d) =>
      `دفعة واردة: ${d.amount} من ${d.customerName} لفاتورة ${d.invoiceId}.
       المطلوب: تحديث السجل المالي وإشعار الفريق.`,

    'erp.stock.low': (d) =>
      `تحذير: مخزون المنتج [${d.productName}] وصل ${d.currentStock} وحدة (الحد الأدنى: ${d.minStock}).
       المطلوب: اقتراح طلب شراء عاجل.`,

    // ── تنبيهات النظام ───────────────────────────────────────────
    'system.alert': (d) =>
      `تنبيه نظام: ${d.message}. المستوى: ${d.severity}.
       المطلوب: اتخاذ الإجراء المناسب فوراً.`,
  };

  const builder = eventMessages[payload.event];
  if (builder) return builder(payload.data);

  // Fallback لأي حدث غير مسجل
  return `ورد حدث من النظام: "${payload.event}".
    البيانات: ${JSON.stringify(payload.data, null, 2)}.
    يرجى تقييم الموقف واتخاذ الإجراء المناسب.`;
}

/**
 * استرجاع المهارات النشطة من Supabase (بدلاً من Prisma)
 * تُستخدم لتزويد الوكيل المستقل بأدواته
 */
export async function getActiveSkillsFromDB(userId: string) {
  const { data, error } = await supabase
    .from('zoon_skills')
    .select('name, description, input_schema, type')
    .eq('is_active', true)
    .limit(20);

  if (error) {
    console.warn('[Webhook] لم يتمكن من جلب المهارات:', error.message);
    return [];
  }

  return data || [];
}
