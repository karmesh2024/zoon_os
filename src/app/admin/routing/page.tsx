'use client';

import React, { useState } from 'react';
import { Play, Zap, Database, Cpu, CheckCircle2, RefreshCw, Sparkles, Layers, ShieldCheck } from 'lucide-react';

interface RoutingResult {
  input: string;
  cleanInput: string;
  wordCount: number;
  decision: {
    agentKey: string;
    displayName: string;
    avatarEmoji: string;
    role: string;
    confidence: number;
    source: 'fast_path' | 'template_match' | 'rule_match' | 'fallback';
    reasoning: string;
    template?: { id: string; name: string; agents: any[] } | null;
  };
  latencyMs: number;
  cacheStats: Record<string, { hits: number; ttlRemainingMs: number }>;
}

const SAMPLE_PROMPTS = [
  'أريد تقرير مشتريات شهري مفصل',
  'كم كمية بضاعة المخزون المتبقية في فرع الإسكندرية؟',
  'ابحث عن أحدث أسعار الذهب والدولار في السوق العالمي',
  '25 * 4 + 100',
  'أنا بحاجة لمساعدة لمعرفة الوكلاء المتاحين',
  'تقرير مالي شامل لجميع المبيعات والأرباح',
];

export default function RoutingPlaygroundPage() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RoutingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTest = async (testInput?: string) => {
    const textToTest = testInput || input;
    if (!textToTest.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/routing/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: textToTest }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشل اختبار التوجيه');
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 dir-rtl p-6 md:p-10 font-sans">
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <Zap className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-300 via-purple-300 to-pink-300 bg-clip-text text-transparent">
              Routing Playground — مختبر التوجيه الديناميكي
            </h1>
          </div>
          <p className="text-slate-400 text-sm mt-1.5">
            اختبار فوري لمحرك التوجيه الديناميكي لـ Zoon OS 3.0 والكاش بدون تنفيذ السرب بالكامل.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> DB Cache: Active
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs font-semibold">
            v3.0 Engine
          </span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Form & Sample Prompts */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl shadow-xl">
            <label className="block text-sm font-medium text-slate-300 mb-3 flex items-center justify-between">
              <span>أدخل الجملة المراد اختبار توجيهها:</span>
              <span className="text-xs text-slate-500">{input.trim().split(/\s+/).filter(Boolean).length} كلمة</span>
            </label>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="مثال: أريد تقرير مشتريات شهري مفصل..."
              rows={4}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm leading-relaxed"
            />

            <button
              onClick={() => handleTest()}
              disabled={loading || !input.trim()}
              className="mt-4 w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-semibold flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  جارِ تحليل التوجيه والكاش...
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  اختبار التوجيه الآن
                </>
              )}
            </button>

            {error && (
              <div className="mt-4 p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm flex items-center gap-2">
                ⚠️ {error}
              </div>
            )}
          </div>

          {/* Sample Prompts */}
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              نماذج طلبات سريعة للاختبار:
            </h3>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setInput(prompt);
                    handleTest(prompt);
                  }}
                  className="text-xs bg-slate-800/60 hover:bg-indigo-600/20 hover:border-indigo-500/40 border border-slate-700/60 text-slate-300 hover:text-indigo-300 rounded-lg px-3 py-2 text-right transition-all"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Decision Results */}
        <div className="lg:col-span-6 space-y-6">
          {result ? (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl shadow-xl space-y-6 animate-in fade-in duration-300">
              {/* Agent Badge & Result Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="text-3xl p-3 bg-slate-950 rounded-xl border border-slate-800 shadow-inner">
                    {result.decision.avatarEmoji}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-100">{result.decision.displayName}</h2>
                    <p className="text-xs text-slate-400 font-mono">Key: {result.decision.agentKey} | Role: {result.decision.role}</p>
                  </div>
                </div>

                <div className="text-left">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                    result.decision.source === 'fast_path'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                      : result.decision.source === 'template_match'
                      ? 'bg-purple-500/10 border-purple-500/30 text-purple-400'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  }`}>
                    {result.decision.source === 'fast_path' && <Zap className="w-3.5 h-3.5" />}
                    {result.decision.source === 'template_match' && <Layers className="w-3.5 h-3.5" />}
                    {result.decision.source === 'rule_match' && <ShieldCheck className="w-3.5 h-3.5" />}
                    {result.decision.source}
                  </span>
                  <p className="text-[10px] text-slate-500 mt-1">السرعة: {result.latencyMs} ms</p>
                </div>
              </div>

              {/* Confidence Meter */}
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1.5 font-medium">
                  <span>نسبة الثقة في التوجيه:</span>
                  <span className="text-indigo-400 font-bold">{Math.round(result.decision.confidence * 100)}%</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className="bg-gradient-to-r from-indigo-500 to-purple-500 h-full transition-all duration-500"
                    style={{ width: `${Math.round(result.decision.confidence * 100)}%` }}
                  />
                </div>
              </div>

              {/* Reasoning */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4">
                <span className="text-xs font-semibold text-slate-400 block mb-1">سبب قرار التوجيه:</span>
                <p className="text-xs text-slate-300 leading-relaxed">{result.decision.reasoning}</p>
              </div>

              {/* Swarm Template Info (If Matched) */}
              {result.decision.template && (
                <div className="bg-purple-950/30 border border-purple-500/30 rounded-xl p-4">
                  <div className="flex items-center gap-2 text-purple-300 text-xs font-bold mb-2">
                    <Layers className="w-4 h-4" />
                    تم تطابق قالب السرب: {result.decision.template.name}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {result.decision.template.agents.map((ag: any, i: number) => (
                      <span key={i} className="text-[11px] bg-purple-900/40 text-purple-200 border border-purple-500/30 px-2.5 py-1 rounded-md">
                        {ag.key || ag.agent_key} ({ag.role_in_swarm || `L${ag.level ?? 0}`})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Cache Stats */}
              <div className="border-t border-slate-800 pt-4">
                <h4 className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-emerald-400" />
                  حالة الـ In-Memory Cache المباشرة:
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {Object.entries(result.cacheStats).map(([key, stat]) => (
                    <div key={key} className="bg-slate-950 border border-slate-800 p-2.5 rounded-lg">
                      <div className="font-mono text-indigo-400 font-bold">{key}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Hits: {stat.hits} | TTL: {Math.round(stat.ttlRemainingMs / 1000)}s</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/30 border border-dashed border-slate-800 rounded-2xl p-12 text-center text-slate-500 h-full flex flex-col items-center justify-center">
              <Cpu className="w-12 h-12 stroke-1 mb-3 text-slate-600 animate-pulse" />
              <p className="text-sm font-medium">أدخل طلباً أو اختر نموذجاً لمشاهدة تحليل التوجيه المباشر</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
