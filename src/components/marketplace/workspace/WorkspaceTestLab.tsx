'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface TestRun {
  id: string;
  type: string;
  target: string;
  input: string;
  status: 'PASS' | 'FAIL' | 'RUNNING' | 'IDLE';
  latency?: number;
  result?: string;
  traceSteps: string[];
}

const testTypes = [
  { id: 'CONNECTION', label: 'Connection', icon: '🔌', color: 'bg-sky-600' },
  { id: 'KNOWLEDGE', label: 'Knowledge', icon: '🧠', color: 'bg-purple-600' },
  { id: 'TOOL', label: 'Tool', icon: '🔧', color: 'bg-emerald-600' },
  { id: 'SKILL', label: 'Skill', icon: '🧩', color: 'bg-amber-600' },
  { id: 'AGENT', label: 'Agent', icon: '🤖', color: 'bg-violet-600' },
  { id: 'WORKFLOW', label: 'Workflow', icon: '🔀', color: 'bg-orange-600' },
  { id: 'SWARM', label: 'Swarm', icon: '🕸', color: 'bg-rose-600' },
  { id: 'E2E', label: 'End-to-End', icon: '🎯', color: 'bg-indigo-600' },
];

const mockTrace: TestRun = {
  id: 'trace-001',
  type: 'AGENT',
  target: 'Procurement Assistant v2.1',
  input: 'Find overdue purchase orders for supplier ABC',
  status: 'PASS',
  latency: 1823,
  result: '{ "orders": 3, "overdue_days_avg": 7.2, "evidence": "evidence-ref-001" }',
  traceSteps: [
    '14:32:01 → [INPUT] User request received & sanitized',
    '14:32:01 → [AGENT] Procurement Assistant selected AuditReconciliationSkill',
    '14:32:02 → [SKILL] AuditReconciliationSkill invoked SearchOrdersTool',
    '14:32:02 → [TOOL] SearchOrdersTool dispatched to searchPurchaseOrders handler',
    '14:32:02 → [HANDLER] Handler executed against dev-tenant DB (dev-* scope)',
    '14:32:03 → [POLICY] Policy check: READ scope verified — PASS',
    '14:32:03 → [RESULT] 3 overdue orders found, avg delay 7.2 days',
    '14:32:03 → [EVIDENCE] Evidence token attached: evidence-ref-001',
    '14:32:03 → [SECURITY] No customer auth used — CONSTITUTIONAL PASS',
  ],
};

export const WorkspaceTestLab: React.FC = () => {
  const [selectedTestType, setSelectedTestType] = useState('AGENT');
  const [testInput, setTestInput] = useState('Find overdue purchase orders for supplier ABC');
  const [isRunning, setIsRunning] = useState(false);
  const [lastRun, setLastRun] = useState<TestRun | null>(null);
  const [activeTraceId, setActiveTraceId] = useState<string | null>(null);

  const handleRun = () => {
    setIsRunning(true);
    setLastRun(null);
    setTimeout(() => {
      setLastRun(mockTrace);
      setActiveTraceId(mockTrace.id);
      setIsRunning(false);
    }, 2000);
  };

  return (
    <div className="space-y-5">
      {/* Test Type Selector */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div>
          <h3 className="text-sm font-black text-white">🧪 Test Lab — What do you want to test?</h3>
          <p className="text-xs text-slate-400 mt-0.5">اختر نوع المكون الذي تريد اختباره في بيئة الساندبوكس المعزولة</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {testTypes.map(t => (
            <button
              key={t.id}
              onClick={() => setSelectedTestType(t.id)}
              className={`p-3 rounded-2xl border text-xs font-bold transition-all flex flex-col items-center gap-1.5 ${
                selectedTestType === t.id
                  ? `${t.color} text-white border-transparent shadow-lg scale-105`
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-white'
              }`}
            >
              <span className="text-2xl">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Test Execution Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Input */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div>
            <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest">INPUT</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">اكتب البيانات التجريبية للاختبار</p>
          </div>
          <textarea
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-600 font-mono resize-none focus:outline-none focus:border-violet-500 min-h-[120px]"
            value={testInput}
            onChange={e => setTestInput(e.target.value)}
            placeholder="Enter test input..."
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Expected: Orders older than 5 days</span>
            </div>
          </div>

          <Button
            onClick={handleRun}
            disabled={isRunning}
            className={`w-full font-black text-sm rounded-xl transition-all ${
              isRunning ? 'bg-slate-700 text-slate-400' : 'bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-900/40'
            }`}
          >
            {isRunning ? '⏳ Executing in Sandbox...' : '▶ Execute in Sandbox'}
          </Button>

          {/* Constitutional note */}
          <p className="text-[10px] text-slate-600 text-center">
            جميع التنفيذات تجري في بيئة المطور المعزولة (<code className="font-mono">dev-*</code>) — لا يمكن الوصول لبيانات العميل
          </p>
        </div>

        {/* Result */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest">RESULT</h4>
          {isRunning && (
            <div className="flex flex-col items-center justify-center py-8 space-y-3">
              <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400 animate-pulse">Running {selectedTestType} in sandbox...</p>
            </div>
          )}
          {!isRunning && !lastRun && (
            <div className="flex flex-col items-center justify-center py-8 text-slate-600 space-y-2">
              <span className="text-3xl">🔬</span>
              <p className="text-xs">اضغط Execute لبدء الاختبار</p>
            </div>
          )}
          {lastRun && !isRunning && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Execution', value: '✓ Correct', color: 'text-emerald-400' },
                  { label: 'Evidence', value: '✓ Present', color: 'text-emerald-400' },
                  { label: 'Policy', value: '✓ Passed', color: 'text-emerald-400' },
                  { label: 'Auth', value: '✓ No Customer Auth', color: 'text-emerald-400' },
                  { label: 'Latency', value: `${lastRun.latency}ms`, color: 'text-sky-400' },
                  { label: 'Status', value: lastRun.status, color: 'text-emerald-400' },
                ].map(item => (
                  <div key={item.label} className="bg-slate-950 rounded-xl p-2 border border-slate-800">
                    <p className="text-[10px] text-slate-500">{item.label}</p>
                    <p className={`text-xs font-black ${item.color}`}>{item.value}</p>
                  </div>
                ))}
              </div>
              <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] text-emerald-400">
                {lastRun.result}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Trace Viewer */}
      {lastRun && (
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                🔎 Execution Trace
                <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">#{lastRun.id}</Badge>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">سلسلة التنفيذ الكاملة: Input → Agent → Skill → Tool → Handler → Data → Result</p>
            </div>
          </div>

          <div className="bg-slate-950 rounded-2xl border border-slate-800 p-4 space-y-1 font-mono text-[11px]">
            {lastRun.traceSteps.map((step, i) => {
              const isPass = step.includes('PASS') || step.includes('PASS');
              const isPolicy = step.includes('POLICY') || step.includes('SECURITY');
              const isResult = step.includes('RESULT') || step.includes('EVIDENCE');
              return (
                <div key={i} className={`${
                  isPass ? 'text-emerald-400' : isPolicy ? 'text-amber-400' : isResult ? 'text-sky-400' : 'text-slate-400'
                }`}>
                  {step}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {[
              { label: 'Latency', value: `${lastRun.latency}ms`, icon: '⚡' },
              { label: 'Tool Calls', value: '2', icon: '🔧' },
              { label: 'Policy Checks', value: '1 PASS', icon: '🛡️' },
              { label: 'Customer Auth', value: 'NONE', icon: '✅' },
            ].map(m => (
              <div key={m.label} className="bg-slate-950 rounded-xl p-3 border border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span>{m.icon}</span>
                  <span className="text-slate-500 text-[10px]">{m.label}</span>
                </div>
                <p className="text-white font-black mt-1">{m.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
