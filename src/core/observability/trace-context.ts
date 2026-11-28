/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Unified Trace Context Engine
 * 📁 src/core/observability/trace-context.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * يضمن توليد trace_id فريد وموحد يرافق كافة الطبقات من العميل إلى DB.
 */

export interface TraceContext {
  trace_id: string;
  request_id: string;
  session_id: string;
  tenant_id: string;
  correlation_id: string;
}

export interface TraceEvent {
  layer: 'business' | 'capability_binding' | 'policy_gate' | 'mts_execution' | 'agent_runtime';
  event: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

export class TraceContextBuilder {
  private events: TraceEvent[] = [];

  constructor(public readonly context: TraceContext) {}

  public static create(tenantId: string, sessionId?: string): TraceContextBuilder {
    const timestamp = Date.now();
    const traceId = `trc-${timestamp}-${Math.random().toString(36).substring(2, 7)}`;
    const requestId = `req-${timestamp}`;
    const correlationId = `corr-${timestamp}`;

    return new TraceContextBuilder({
      trace_id: traceId,
      request_id: requestId,
      session_id: sessionId || `sess-${timestamp}`,
      tenant_id: tenantId,
      correlation_id: correlationId,
    });
  }

  public addEvent(layer: TraceEvent['layer'], event: string, data?: Record<string, unknown>): void {
    this.events.push({
      layer,
      event,
      timestamp: new Date().toISOString(),
      data,
    });
  }

  public getEvents(): TraceEvent[] {
    return [...this.events];
  }
}
