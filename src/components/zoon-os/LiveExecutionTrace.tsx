// @ts-nocheck
'use client';

/**
 * LiveExecutionTrace — Zoon OS 3.0
 * ═══════════════════════════════════════════════
 * يعرض تسلسل تنفيذ الوكلاء في الوقت الفعلي
 * عبر SSE (Server-Sent Events) من /api/zoon/trace/stream
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Activity, CheckCircle2, XCircle, Clock, Zap, BrainCircuit,
  GitBranch, Layers, AlertTriangle, ChevronDown, ChevronUp,
  Wifi, WifiOff
} from 'lucide-react';

// ─── أنواع البيانات ───────────────────────────────────────────────────────────

type EventStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';

interface TraceEvent {
  type: string;
  sessionId: string;
  timestamp: string;
  data: {
    agent?: string;
    displayName?: string;
    role?: string;
    action?: string;
    status?: EventStatus;
    durationMs?: number;
    confidence?: number;
    error?: string;
    totalAgents?: number;
    completedAgents?: number;
    agents?: string[];
    strategy?: string;
    reasoning?: string;
    output?: any;
  };
}

interface AgentStep {
  agent: string;
  displayName: string;
  role?: string;
  status: EventStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  error?: string;
}

interface SwarmInfo {
  status: 'idle' | 'running' | 'success' | 'failed';
  totalAgents: number;
  completedAgents: number;
  agents: string[];
  strategy?: string;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
}

// ─── إعدادات الوكلاء ──────────────────────────────────────────────────────────

const AGENT_CONFIG: Record<string, { emoji: string; color: string; bgColor: string; label: string }> = {
  accounting:     { emoji: '💰', color: 'text-emerald-600', bgColor: 'bg-emerald-50',  label: 'المحاسبة' },
  inventory:      { emoji: '📦', color: 'text-orange-600',  bgColor: 'bg-orange-50',   label: 'المخازن' },
  researcher:     { emoji: '🔍', color: 'text-blue-600',    bgColor: 'bg-blue-50',     label: 'الأبحاث' },
  reports:        { emoji: '📊', color: 'text-purple-600',  bgColor: 'bg-purple-50',   label: 'التقارير' },
  purchasing:     { emoji: '🛒', color: 'text-cyan-600',    bgColor: 'bg-cyan-50',     label: 'المشتريات' },
  smith:          { emoji: '⚙️', color: 'text-slate-600',   bgColor: 'bg-slate-100',   label: 'SMITH' },
  general:        { emoji: '🤖', color: 'text-indigo-600',  bgColor: 'bg-indigo-50',   label: 'العام' },
  task_decomposer:{ emoji: '🧩', color: 'text-violet-600',  bgColor: 'bg-violet-50',   label: 'التوزيع' },
  orchestrator:   { emoji: '🎯', color: 'text-rose-600',    bgColor: 'bg-rose-50',     label: 'المنسق' },
};

function getAgentConfig(key: string) {
  return AGENT_CONFIG[key] ?? { emoji: '🤖', color: 'text-gray-600', bgColor: 'bg-gray-50', label: key };
}

// ─── مكون خطوة الوكيل ────────────────────────────────────────────────────────

function AgentStepCard({ step, index }: { step: AgentStep; index: number }) {
  const cfg = getAgentConfig(step.agent);

  const statusIcon = {
    pending: <Clock className="w-3.5 h-3.5 text-slate-400" />,
    running: <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />,
    success: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
    failed:  <XCircle className="w-3.5 h-3.5 text-red-500" />,
    skipped: <div className="w-3.5 h-3.5 rounded-full bg-slate-200" />,
  }[step.status];

  const cardBg = {
    pending: 'bg-slate-50 border-slate-100',
    running: 'bg-indigo-50/60 border-indigo-200 shadow-md shadow-indigo-100',
    success: 'bg-white border-emerald-100',
    failed:  'bg-red-50/50 border-red-100',
    skipped: 'bg-slate-50/50 border-slate-100',
  }[step.status];

  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-xl border transition-all duration-300 ${cardBg}`}
      style={{ animationDelay: `${index * 50}ms` }}
    >
      {/* رقم الخطوة */}
      <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0">
        <span className="text-[10px] font-black text-slate-500">{index + 1}</span>
      </div>

      {/* أيقونة الوكيل */}
      <div className={`w-8 h-8 rounded-lg ${cfg.bgColor} flex items-center justify-center flex-shrink-0 text-base`}>
        {cfg.emoji}
      </div>

      {/* معلومات الوكيل */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-black ${cfg.color}`}>
            {step.displayName || cfg.label}
          </span>
          {step.role && (
            <span className="text-[9px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">
              {step.role}
            </span>
          )}
        </div>
        {step.error && (
          <p className="text-[10px] text-red-500 mt-0.5 truncate">{step.error}</p>
        )}
        {step.status === 'running' && (
          <div className="mt-1 h-0.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full animate-pulse" style={{ width: '60%' }} />
          </div>
        )}
      </div>

      {/* الحالة والمدة */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {step.durationMs !== undefined && (
          <span className="text-[10px] font-mono text-slate-400">
            {step.durationMs < 1000 ? `${step.durationMs}ms` : `${(step.durationMs/1000).toFixed(1)}s`}
          </span>
        )}
        {statusIcon}
      </div>
    </div>
  );
}

// ─── المكون الرئيسي ───────────────────────────────────────────────────────────

interface LiveExecutionTraceProps {
  sessionId: string;
  collapsed?: boolean;
  onToggle?: () => void;
}

export default function LiveExecutionTrace({
  sessionId,
  collapsed = false,
  onToggle,
}: LiveExecutionTraceProps) {
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [agentSteps, setAgentSteps] = useState<AgentStep[]>([]);
  const [swarmInfo, setSwarmInfo] = useState<SwarmInfo>({
    status: 'idle',
    totalAgents: 0,
    completedAgents: 0,
    agents: [],
  });
  const [connected, setConnected] = useState(false);
  const [isExpanded, setIsExpanded] = useState(!collapsed);
  const eventSourceRef = useRef<EventSource | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll عند وصول أحداث جديدة
  useEffect(() => {
    if (isExpanded) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [agentSteps, isExpanded]);

  // الاشتراك في SSE
  useEffect(() => {
    if (!sessionId) return;

    const es = new EventSource(`/api/zoon/trace/stream?sessionId=${sessionId}`);
    eventSourceRef.current = es;

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    const handleEvent = (e: MessageEvent, type: string) => {
      try {
        const event: TraceEvent = JSON.parse(e.data);
        setEvents(prev => [...prev.slice(-100), event]); // احتفظ بآخر 100 حدث

        switch (type) {
          case 'swarm_start':
            setSwarmInfo({
              status: 'running',
              totalAgents: event.data.totalAgents ?? 0,
              completedAgents: 0,
              agents: event.data.agents ?? [],
              strategy: event.data.strategy,
              startedAt: event.timestamp,
            });
            setAgentSteps([]);
            break;

          case 'swarm_end':
            setSwarmInfo(prev => ({
              ...prev,
              status: event.data.status === 'success' ? 'success'
                    : event.data.status === 'partial_success' ? 'success'
                    : 'failed',
              completedAgents: event.data.completedAgents ?? prev.totalAgents,
              endedAt: event.timestamp,
              durationMs: event.data.durationMs,
            }));
            break;

          case 'agent_start':
            setAgentSteps(prev => {
              const exists = prev.find(s => s.agent === event.data.agent && s.status === 'running');
              if (exists) return prev;
              return [...prev, {
                agent: event.data.agent ?? '',
                displayName: event.data.displayName ?? event.data.agent ?? '',
                role: event.data.role,
                status: 'running',
                startedAt: event.timestamp,
              }];
            });
            break;

          case 'agent_end':
            setAgentSteps(prev => prev.map(step =>
              step.agent === event.data.agent && step.status === 'running'
                ? {
                    ...step,
                    status: event.data.status === 'success' ? 'success' : 'failed',
                    endedAt: event.timestamp,
                    durationMs: event.data.durationMs,
                    error: event.data.error,
                  }
                : step
            ));
            setSwarmInfo(prev => ({
              ...prev,
              completedAgents: prev.completedAgents + (event.data.status === 'success' ? 1 : 0),
            }));
            break;
        }
      } catch (err) {}
    };

    ['swarm_start', 'swarm_end', 'agent_start', 'agent_end',
     'routing_decision', 'trace_step', 'heartbeat', 'error'].forEach(type => {
      es.addEventListener(type, (e: any) => handleEvent(e, type));
    });

    return () => {
      es.close();
      setConnected(false);
    };
  }, [sessionId]);

  // التصميم بناءً على حالة السرب
  const swarmColor = {
    idle:    'from-slate-500 to-slate-600',
    running: 'from-indigo-500 to-violet-600',
    success: 'from-emerald-500 to-teal-600',
    failed:  'from-red-500 to-rose-600',
  }[swarmInfo.status];

  const progressPercent = swarmInfo.totalAgents > 0
    ? Math.round((swarmInfo.completedAgents / swarmInfo.totalAgents) * 100)
    : 0;

  // لا تعرض شيئاً إذا لم تحدث أي أحداث بعد
  if (events.length === 0 && swarmInfo.status === 'idle') return null;

  return (
    <div
      dir="rtl"
      className="font-tajawal rounded-2xl border border-slate-200 bg-white/80 backdrop-blur-sm shadow-lg overflow-hidden transition-all duration-300"
    >
      {/* ─── رأس المكون ─────────────────────────────────────────────────── */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`w-full flex items-center justify-between p-3 bg-gradient-to-l ${swarmColor} text-white`}
      >
        <div className="flex items-center gap-2.5">
          <div className={`w-2 h-2 rounded-full ${connected ? 'bg-white animate-pulse' : 'bg-white/30'}`} />
          <BrainCircuit className="w-4 h-4" />
          <span className="text-sm font-black">
            {swarmInfo.status === 'idle'     ? 'الوكلاء جاهزون' :
             swarmInfo.status === 'running'  ? `تنفيذ السرب (${swarmInfo.completedAgents}/${swarmInfo.totalAgents})` :
             swarmInfo.status === 'success'  ? `اكتمل ✓ (${swarmInfo.totalAgents} وكيل)` :
                                               'فشل السرب ✗'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {swarmInfo.durationMs && (
            <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded-md">
              {swarmInfo.durationMs < 1000
                ? `${swarmInfo.durationMs}ms`
                : `${(swarmInfo.durationMs/1000).toFixed(1)}s`}
            </span>
          )}
          <div className="w-4 h-4 text-white/70">
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </button>

      {/* ─── شريط التقدم ────────────────────────────────────────────────── */}
      {swarmInfo.status === 'running' && (
        <div className="h-1 bg-slate-100">
          <div
            className="h-full bg-gradient-to-l from-indigo-500 to-violet-600 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* ─── محتوى قابل للطي ────────────────────────────────────────────── */}
      {isExpanded && (
        <div className="p-3 space-y-2 max-h-80 overflow-y-auto">

          {/* ملخص السرب إذا كان متعدد الوكلاء */}
          {swarmInfo.totalAgents > 1 && swarmInfo.agents.length > 0 && (
            <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100 mb-1">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest w-full mb-1">
                <GitBranch className="w-3 h-3 inline ml-1" />
                السرب — {swarmInfo.strategy || 'sequential'}
              </span>
              {swarmInfo.agents.map(agentKey => {
                const cfg = getAgentConfig(agentKey);
                return (
                  <span
                    key={agentKey}
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${cfg.bgColor} ${cfg.color}`}
                  >
                    {cfg.emoji} {cfg.label}
                  </span>
                );
              })}
            </div>
          )}

          {/* خطوات الوكلاء */}
          {agentSteps.length > 0 ? (
            <div className="space-y-1.5">
              {agentSteps.map((step, i) => (
                <AgentStepCard key={`${step.agent}-${i}`} step={step} index={i} />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 text-slate-400">
              <div className="w-4 h-4 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
              <span className="text-xs">جارٍ تحليل الطلب...</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}

// ─── Hook للاستخدام السهل من ZoonChat ────────────────────────────────────────

export function useLiveTrace(sessionId: string) {
  const [isTracking, setIsTracking] = useState(false);
  const [traceStatus, setTraceStatus] = useState<'idle' | 'running' | 'done'>('idle');

  useEffect(() => {
    if (!sessionId) return;

    const es = new EventSource(`/api/zoon/trace/stream?sessionId=${sessionId}`);

    es.addEventListener('swarm_start', () => {
      setIsTracking(true);
      setTraceStatus('running');
    });

    es.addEventListener('swarm_end', () => {
      setTraceStatus('done');
      setTimeout(() => setIsTracking(false), 3000); // نُبقي الـ UI لمدة 3 ثواني
    });

    es.addEventListener('agent_start', () => setIsTracking(true));

    return () => es.close();
  }, [sessionId]);

  return { isTracking, traceStatus };
}
