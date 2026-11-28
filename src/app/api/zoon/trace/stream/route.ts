// @ts-nocheck
/**
 * Execution Trace SSE Endpoint — Zoon OS 3.0
 * ════════════════════════════════════════════
 * GET /api/zoon/trace/stream?sessionId=xxx
 *
 * يُرسل أحداث Trace لحظية بـ Server-Sent Events (SSE) دون الحاجة لـ WebSocket.
 * الـ Client يستمع ويُحدّث الـ Execution Trace UI مباشرة أثناء تنفيذ السرب.
 *
 * أنواع الأحداث المُرسَلة:
 *   trace_step    — كل خطوة من خطوات الوكيل
 *   swarm_start   — بداية تنفيذ السرب
 *   swarm_end     — اكتمال السرب (success/failed)
 *   agent_start   — بداية تشغيل وكيل بعينه
 *   agent_end     — انتهاء تشغيل وكيل بعينه
 *   error         — خطأ في التنفيذ
 */

import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TraceEvent Bus — Singleton في نطاق العملية
// يربط بين API الذي يُنفّذ السرب وقناة SSE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

type TraceEventType =
  | 'swarm_start'
  | 'swarm_end'
  | 'agent_start'
  | 'agent_end'
  | 'trace_step'
  | 'routing_decision'
  | 'template_match'
  | 'error'
  | 'heartbeat';

export interface TraceEvent {
  type: TraceEventType;
  sessionId: string;
  timestamp: string;
  data: {
    agent?: string;
    displayName?: string;
    avatarEmoji?: string;
    role?: string;
    action?: string;
    status?: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
    durationMs?: number;
    confidence?: number;
    source?: string;
    reasoning?: string;
    templateName?: string;
    agents?: string[];
    level?: number;
    output?: any;
    error?: string;
    totalAgents?: number;
    completedAgents?: number;
  };
}

// Singleton bus لتمرير الأحداث بين requests مختلفة
class TraceEventBus {
  private listeners = new Map<string, Set<(event: TraceEvent) => void>>();

  subscribe(sessionId: string, handler: (event: TraceEvent) => void): () => void {
    if (!this.listeners.has(sessionId)) {
      this.listeners.set(sessionId, new Set());
    }
    this.listeners.get(sessionId)!.add(handler);

    // إرجاع دالة لإلغاء الاشتراك
    return () => {
      const handlers = this.listeners.get(sessionId);
      if (handlers) {
        handlers.delete(handler);
        if (handlers.size === 0) this.listeners.delete(sessionId);
      }
    };
  }

  emit(event: TraceEvent) {
    const handlers = this.listeners.get(event.sessionId);
    if (handlers) {
      handlers.forEach((handler) => {
        try { handler(event); } catch (e) {}
      });
    }
  }

  hasListeners(sessionId: string): boolean {
    return (this.listeners.get(sessionId)?.size ?? 0) > 0;
  }
}

// Export للاستخدام من universal-agent.ts وtask-decomposer.ts
export const traceEventBus = globalThis.__traceEventBus ??= new TraceEventBus();
declare global {
  var __traceEventBus: TraceEventBus;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SSE Endpoint Handler
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get('sessionId');
  const historyMode = searchParams.get('history') === 'true';

  if (!sessionId) {
    return new Response('sessionId مطلوب', { status: 400 });
  }

  // وضع التاريخ: جلب الـ trace من DB بدلاً من SSE مباشر
  if (historyMode) {
    const { data } = await supabase
      .from('zoon_orchestration_traces')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(1);

    return Response.json(data?.[0] ?? null);
  }

  // SSE Stream
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      // دالة لإرسال حدث SSE
      const sendEvent = (event: TraceEvent) => {
        try {
          const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch (e) {
          // الـ Controller مُغلق
        }
      };

      // إرسال رسالة ترحيب
      sendEvent({
        type: 'heartbeat',
        sessionId,
        timestamp: new Date().toISOString(),
        data: { status: 'pending', action: 'connected' }
      });

      // الاشتراك في أحداث السرب
      unsubscribe = traceEventBus.subscribe(sessionId, sendEvent);

      // Heartbeat كل 15 ثانية لمنع انقطاع الاتصال
      const heartbeatInterval = setInterval(() => {
        try {
          sendEvent({
            type: 'heartbeat',
            sessionId,
            timestamp: new Date().toISOString(),
            data: { action: 'ping' }
          });
        } catch (e) {
          clearInterval(heartbeatInterval);
        }
      }, 15000);

      // تنظيف عند إغلاق الاتصال
      req.signal.addEventListener('abort', () => {
        clearInterval(heartbeatInterval);
        if (unsubscribe) unsubscribe();
        try { controller.close(); } catch (e) {}
      });
    },

    cancel() {
      if (unsubscribe) unsubscribe();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
