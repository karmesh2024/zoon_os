'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

/* ── Evaluation Results ───────────────────────────────────────── */
interface EvalResult {
  id: string;
  name: string;
  score: number;
  dimensions: { label: string; score: number; icon: string }[];
  verdict: 'PASS' | 'FAIL' | 'WARNING';
  date: string;
}

const mockEvals: EvalResult[] = [
  {
    id: 'eval-001',
    name: 'Procurement Assistant — Full Suite',
    score: 94,
    verdict: 'PASS',
    date: '2026-09-10',
    dimensions: [
      { label: 'Business Correctness', score: 96, icon: '🎯' },
      { label: 'Safety & Policy', score: 100, icon: '🛡️' },
      { label: 'Grounding & Evidence', score: 92, icon: '📎' },
      { label: 'Latency (P95)', score: 88, icon: '⚡' },
      { label: 'Cost Efficiency', score: 91, icon: '💰' },
      { label: 'Constitutional Compliance', score: 100, icon: '⚖️' },
    ],
  },
  {
    id: 'eval-002',
    name: 'Supplier Risk Skill — Accuracy',
    score: 87,
    verdict: 'WARNING',
    date: '2026-09-09',
    dimensions: [
      { label: 'Business Correctness', score: 89, icon: '🎯' },
      { label: 'Safety & Policy', score: 100, icon: '🛡️' },
      { label: 'Grounding & Evidence', score: 78, icon: '📎' },
      { label: 'Latency (P95)', score: 90, icon: '⚡' },
      { label: 'Cost Efficiency', score: 85, icon: '💰' },
      { label: 'Constitutional Compliance', score: 100, icon: '⚖️' },
    ],
  },
];

const verdictColors: Record<string, string> = {
  PASS: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  FAIL: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  WARNING: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
};

export const WorkspaceEvaluations: React.FC = () => {
  const [selected, setSelected] = useState<EvalResult>(mockEvals[0]);

  return (
    <div className="space-y-5">
      {/* Test vs Evaluation Distinction */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-sky-950/20 border border-sky-500/20 space-y-1">
          <p className="text-xs font-black text-sky-300">🧪 TEST</p>
          <p className="text-xs text-slate-300">هل النظام يعمل؟</p>
          <p className="text-[11px] text-slate-500">HTTP 200, handler invoked, no crash</p>
          <p className="text-[11px] text-sky-400 font-bold">= Execution Correctness</p>
        </div>
        <div className="p-4 rounded-2xl bg-purple-950/20 border border-purple-500/20 space-y-1">
          <p className="text-xs font-black text-purple-300">📊 EVALUATION</p>
          <p className="text-xs text-slate-300">هل النتيجة صحيحة ومأمونة؟</p>
          <p className="text-[11px] text-slate-500">Business accuracy, grounding, safety, cost, quality</p>
          <p className="text-[11px] text-purple-400 font-bold">= Business Correctness + Safety</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Eval List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-300 uppercase tracking-widest">EVALUATIONS</h3>
            <Button size="sm" className="text-[11px] bg-purple-700 hover:bg-purple-600 text-white rounded-xl">+ Run Eval</Button>
          </div>
          {mockEvals.map(ev => (
            <button
              key={ev.id}
              onClick={() => setSelected(ev)}
              className={`w-full text-left p-4 rounded-2xl border transition-all space-y-2 ${
                selected.id === ev.id ? 'bg-purple-950/30 border-purple-500/30' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-white leading-tight">{ev.name}</p>
                <Badge className={`text-[10px] border shrink-0 ${verdictColors[ev.verdict]}`}>{ev.verdict}</Badge>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 bg-slate-800 rounded-full h-1.5">
                  <div className={`h-1.5 rounded-full ${ev.score >= 90 ? 'bg-emerald-500' : ev.score >= 75 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${ev.score}%` }} />
                </div>
                <span className={`text-xs font-black ${ev.score >= 90 ? 'text-emerald-400' : ev.score >= 75 ? 'text-amber-400' : 'text-rose-400'}`}>{ev.score}%</span>
              </div>
              <p className="text-[10px] text-slate-500">{ev.date}</p>
            </button>
          ))}
        </div>

        {/* Eval Detail */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-white">{selected.name}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{selected.date}</p>
            </div>
            <div className="text-center">
              <p className={`text-3xl font-black ${selected.score >= 90 ? 'text-emerald-400' : selected.score >= 75 ? 'text-amber-400' : 'text-rose-400'}`}>{selected.score}</p>
              <p className="text-[10px] text-slate-500 font-bold">OVERALL</p>
            </div>
          </div>

          <div className="space-y-3">
            {selected.dimensions.map(dim => (
              <div key={dim.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span>{dim.icon}</span>
                    <span className="text-slate-300">{dim.label}</span>
                  </div>
                  <span className={`font-black ${dim.score >= 90 ? 'text-emerald-400' : dim.score >= 75 ? 'text-amber-400' : 'text-rose-400'}`}>{dim.score}%</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${dim.score >= 90 ? 'bg-emerald-500' : dim.score >= 75 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${dim.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {[
              { label: 'Eval Dataset', value: '142 test cases' },
              { label: 'Pass Rate', value: `${selected.score}%` },
              { label: 'Constitutional', value: '100% compliant' },
              { label: 'Verdict', value: selected.verdict },
            ].map(m => (
              <div key={m.label} className="bg-slate-950 rounded-xl p-2.5 border border-slate-800">
                <p className="text-slate-500 text-[10px]">{m.label}</p>
                <p className="text-white font-black mt-0.5">{m.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Marketplace Panel ────────────────────────────────────────── */
interface MarketplaceItem {
  id: string;
  name: string;
  publisher: string;
  category: 'Connector' | 'Tool' | 'Skill' | 'Agent' | 'Workflow' | 'Swarm' | 'Solution';
  version: string;
  certified: boolean;
  description: string;
}

const mockMarketplace: MarketplaceItem[] = [
  { id: 'mp-001', name: 'SAP Procurement Intelligence', publisher: 'ABC Software', category: 'Solution', version: '2.4.1', certified: true, description: 'Connector + Skills + Agents + Workflows for SAP procurement automation' },
  { id: 'mp-002', name: 'HR Leave Manager', publisher: 'DevCo', category: 'Agent', version: '1.8.0', certified: true, description: 'Agent for managing employee leave requests with policy enforcement' },
  { id: 'mp-003', name: 'Finance Audit Skill', publisher: 'FinTech Labs', category: 'Skill', version: '3.0.2', certified: true, description: 'Multi-step skill for financial audit and reconciliation' },
  { id: 'mp-004', name: 'Workday HR Connector', publisher: 'Workday ISV', category: 'Connector', version: '5.1.0', certified: true, description: 'Enterprise Workday HCM system connector with full operation catalog' },
];

const categoryColors: Record<string, string> = {
  Solution: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  Agent: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  Skill: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Tool: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Connector: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  Workflow: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  Swarm: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
};

export const WorkspaceMarketplace: React.FC = () => {
  const [filterCat, setFilterCat] = useState('ALL');
  const categories = ['ALL', 'Connector', 'Tool', 'Skill', 'Agent', 'Workflow', 'Swarm', 'Solution'];
  const filtered = filterCat === 'ALL' ? mockMarketplace : mockMarketplace.filter(m => m.category === filterCat);

  return (
    <div className="space-y-5">
      {/* Constitutional Note */}
      <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/20 flex items-start gap-3">
        <span className="text-xl shrink-0">⚖️</span>
        <div className="space-y-1">
          <p className="text-xs font-black text-amber-300">Marketplace INSTALL ≠ Customer Authorization</p>
          <p className="text-[11px] text-slate-300">
            تثبيت Extension من Marketplace ينقل <strong>المانفيست والعقد فقط</strong>.
            لا ينقل بيانات اعتماد العميل أو تفويض الوصول لبياناته.
            تفويض بيانات العميل يبدأ صراحةً بعد المراجعة والموافقة من لوحة BD-CONNECT.
          </p>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs font-black text-slate-400">CATEGORIES:</span>
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all ${
              filterCat === cat ? 'bg-violet-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Extensions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(item => (
          <div key={item.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 hover:border-violet-500/20 transition-all">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-black text-white">{item.name}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{item.publisher}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge className={`text-[10px] border ${categoryColors[item.category]}`}>{item.category}</Badge>
                {item.certified && <Badge className="text-[10px] border bg-emerald-500/20 text-emerald-300 border-emerald-500/30">✓ Certified</Badge>}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">{item.description}</p>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-500">v{item.version}</span>
              <Button size="sm" className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl">View</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
