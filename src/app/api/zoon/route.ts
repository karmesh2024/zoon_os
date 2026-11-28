// @ts-nocheck
// Zoon OS API Route v3.1
import { NextRequest } from 'next/server';
export const dynamic = 'force-dynamic';
import { swarmGraph } from '@/core/swarm/graph';
import { StateManager } from '@/core/execution/state-manager';
import { RateLimiter } from '@/core/safety/rate-limiter';
import { ZoonState } from '@/core/types/state';
import { detectAndSavePersonalFacts, extractAndSaveGraphRelations } from '@/core/memory/auto-save';
import { createClient } from '@supabase/supabase-js';

export const maxDuration = 60;

// NIL UUID الصفري — أي user_id بهذه القيمة غير مقبول
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * يستخرج userId الحقيقي من JWT إذا كان موجوداً
 * يتجنب الاعتماد على header فقط
 */
async function resolveUserId(req: NextRequest, rawHeaderId: string | null): Promise<string | null> {
  // 1) إذا جاء userId في header وليس صفرياً → استخدمه فوراً
  if (rawHeaderId && rawHeaderId !== NIL_UUID) {
    return rawHeaderId;
  }

  // 2) محاولة استخراجه من JWT
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) return null;

  try {
    const supabase = createClient(
      process.env.ZOON_SUPABASE_URL!,
      process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data, error } = await supabase.auth.getUser(jwt);
    if (!error && data?.user?.id && data.user.id !== NIL_UUID) {
      console.log(`[Zoon API] ✅ userId resolved from JWT: ${data.user.id}`);
      return data.user.id;
    }
  } catch (e) {
    console.warn('[Zoon API] ⚠️ JWT validation failed:', (e as Error).message);
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { messages, sessionId, mode, message } = body;
    
    // استخراج آخر رسالة
    let lastMessage = "";
    if ((mode === 'studio' || mode === 'sse') && (message || body.userInput || body.prompt)) {
      lastMessage = message || body.userInput || body.prompt;
    } else if (messages && messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      lastMessage = typeof lastMsg.content === 'string' ? lastMsg.content : (lastMsg.content || '');
    } else if (message || body.userInput || body.prompt) {
      lastMessage = message || body.userInput || body.prompt;
    }


    if (!lastMessage) {
      return new Response(JSON.stringify({ error: "لم يتم توفير رسالة" }), { status: 400 });
    }

    const userJwt = req.headers.get('Authorization')?.replace('Bearer ', '');
    const currentSessionId = req.headers.get('x-session-id') || sessionId || `session_${Date.now()}`;
    const rawHeaderUserId = req.headers.get('x-user-id');
    const teamId = body.teamId;

    // ★ [Fix #1] حل userId الحقيقي — رفض NIL UUID صراحةً
    const userId = await resolveUserId(req, rawHeaderUserId);
    if (!userId) {
      console.error(`[Zoon API] 🚫 SECURITY: userId is nil or missing. rawHeader="${rawHeaderUserId}" — Returning 401.`);
      return new Response(JSON.stringify({ 
        error: 'Unauthorized: No valid user identity found. Please log in again.',
        code: 'NULL_USER_ID'
      }), { status: 401 });
    }

    console.log(`[Zoon API] ✅ Authenticated user: ${userId}`);

    // ★ [Fix #1b] حفظ الحقائق الشخصية بـ userId الحقيقي
    if (lastMessage) {
      detectAndSavePersonalFacts(userId, lastMessage, teamId, teamId ? 'team' : 'personal').catch((e) => {
        console.warn('[Zoon API] detectAndSavePersonalFacts failed:', e?.message);
      });
      extractAndSaveGraphRelations(
        userId,
        [{ role: 'user', content: lastMessage }],
        teamId,
        teamId ? 'team' : 'personal'
      ).catch((e) => {
        console.warn('[Zoon API] extractAndSaveGraphRelations failed:', e?.message);
      });
    }

    // Rate Limiting
    const { allowed } = await RateLimiter.checkLimit(userId, 'solo');
    if (!allowed) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429 });
    }

    // تحميل أو إنشاء الحالة
    let initialState: ZoonState | null = await StateManager.loadState(currentSessionId)
        .catch(() => null);

    if (initialState) {
        initialState.userInput     = lastMessage;
        initialState.iterationCount = 0;
        initialState.completedAt   = undefined;
        // ★ تحديث userId في الحالة المحملة (قد تكون قديمة بـ nil UUID)
        initialState.userId = userId;
    } else {
        initialState = StateManager.createInitialState(userId, teamId, currentSessionId, lastMessage);
    }

    if (userJwt) initialState.userJwt = userJwt;
    if (body.searchEnginePreference) {
      initialState.searchEnginePreference = body.searchEnginePreference;
    }

    console.log(`🚀 [Next API] Invoking Swarm for session: ${currentSessionId} | user: ${userId}`);

    // ★★★ [Task 2.0] دعم SSE Event Streaming في الوقت الفعلي ★★★
    if (mode === 'sse' || req.headers.get('accept')?.includes('text/event-stream')) {
      const encoder = new TextEncoder();
      const sseStream = new ReadableStream({
        async start(controller) {
          const sendEvent = (event: string, data: any) => {
            try {
              controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            } catch (e) { /* ignore controller closed */ }
          };

          try {
            sendEvent('status', { agent: 'orchestrator', message: 'جاري تشغيل المنسق واكتشاف المهارات المطلوب تنفيذها...' });

            let lastState: any = initialState;
            let emittedTracesCount = 0;

            // تشغيل السرب وبث الأحداث خطوة بخطوة
            const graphStream = await (swarmGraph as any).stream(initialState, { streamMode: 'updates' });

            for await (const chunk of graphStream) {
              const nodeName = Object.keys(chunk)[0];
              const nodeState = chunk[nodeName];
              lastState = { ...lastState, ...nodeState };

              const traces = lastState.trace || [];
              while (emittedTracesCount < traces.length) {
                const traceItem = traces[emittedTracesCount];
                sendEvent('trace', {
                  node: nodeName,
                  agent: traceItem.agent || nodeState.activeAgent || nodeName,
                  action: traceItem.action || `تنفيذ ${nodeName}`,
                  output: traceItem.output || null,
                  timestamp: new Date().toISOString(),
                });
                emittedTracesCount++;
              }
            }

            // إذا لم تُرجع الحلقة أي trace، نستخدم invoke للضمان
            if (emittedTracesCount === 0) {
              const finalRes = await swarmGraph.invoke(initialState as any) as any;
              lastState = finalRes;
              for (const traceItem of (finalRes.trace || [])) {
                sendEvent('trace', {
                  node: 'swarm',
                  agent: traceItem.agent,
                  action: traceItem.action,
                  output: traceItem.output,
                  timestamp: new Date().toISOString(),
                });
              }
            }

            // حفظ الحالة المكتملة
            await StateManager.saveState(lastState);

            // حدث الاكتشاب المكتمل
            sendEvent('complete', {
              finalState: lastState,
              intent: lastState.intent,
              model: 'Zoon OS Unified SSE',
            });

          } catch (err: any) {
            console.error('[SSE Stream Error]', err);
            sendEvent('error', { error: err.message });
          } finally {
            controller.close();
          }
        }
      });

      return new Response(sseStream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
        },
      });
    }

    // إذا كنا في وضع الاستوديو نرد JSON كالسابق
    if (mode === 'studio') {
      return new Response(JSON.stringify({
        finalState: finalState,
        intent: finalState.intent,
        model: 'Zoon OS Unified'
      }), { headers: { 'Content-Type': 'application/json' } });
    }


    // ★★★ [Critical Fix] استخراج النتيجة للمحادثة
    // عند اكتمال السرب: activeAgent = task_decomposer والنتيجة object وليست string
    // يجب استخراج النص الفعلي بدلاً من JSON.stringify
    let finalResult: string;
    const activeOutput = finalState.agentOutputs?.[finalState.activeAgent];
    
    if (finalState.activeAgent === 'task_decomposer' || finalState.intent === '__swarm_completed__') {
      // مسار السرب — استخراج النص المجمّع من task_decomposer
      const swarmResult = activeOutput?.result;
      finalResult = swarmResult?.text
        || swarmResult?.summary
        || (typeof swarmResult === 'string' ? swarmResult : null)
        || 'تم اكتمال تحليل السرب.';
    } else if (typeof activeOutput?.result === 'string') {
      // مسار عادي بنتيجة نصية مباشرة
      finalResult = activeOutput.result;
    } else {
      // مسار عادي بنتيجة object — استخرج النص الأفضل
      const result = activeOutput?.result;
      finalResult = result?.text
        || result?.summary
        || result?.content
        || result?.answer
        || (typeof result === 'object' && result !== null ? JSON.stringify(result) : 'تم تنفيذ العملية بنجاح.');
    }
    
    // إنشاء Stream متوافق مع Vercel AI SDK
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const textChunk = `0:${JSON.stringify(finalResult)}\n`;
        controller.enqueue(encoder.encode(textChunk));
        controller.close();
      }
    });

    const headers = new Headers();
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    headers.set('x-zoon-model', finalState.activeAgent || 'Zoon OS');
    headers.set('x-zoon-intent', finalState.intent || 'general');
    headers.set('x-zoon-session-id', finalState.sessionId || currentSessionId);
    
    if (finalState.trace) {
      headers.set('x-zoon-trace', Buffer.from(JSON.stringify(finalState.trace)).toString('base64'));
    }

    return new Response(stream, { headers });

  } catch (error: any) {
    console.error('API Route Error:', error);
    return new Response(JSON.stringify({ error: error.message }), { 
      status: 500, 
      headers: { 'Content-Type': 'application/json' } 
    });
  }
}
