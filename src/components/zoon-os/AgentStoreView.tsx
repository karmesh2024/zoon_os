'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Bot, Zap, CheckCircle2, Clock, Archive, FlaskConical,
  RefreshCw, Search, Filter, ChevronRight, Play,
  Settings, Eye, ToggleLeft, ToggleRight, Star, Cpu,
  AlertTriangle, PackageCheck, Layers, ShieldCheck, Sparkles
} from 'lucide-react';
import AgentTestSandboxModal from './admin/AgentTestSandboxModal';
import { AgentBuilderWizardModal } from './admin/AgentBuilderWizardModal';
import { AgentDetailsModal } from './admin/AgentDetailsModal';

// ── Types ────────────────────────────────────────────────────────
export interface StoreAgent {
  agent_key: string;
  display_name: string;
  description?: string;
  avatar_emoji: string;
  avatar_url?: string;
  agent_color: string;
  status: 'active' | 'draft' | 'testing' | 'archived';
  role: string;
  category: string;
  maturity_level: number;
  version_major: number;
  version_minor: number;
  version_label: string;
  total_versions: number;
  show_in_store: boolean;
  is_system_agent: boolean;
  allowed_tools: string[];
  routing_keywords: string[];
  source: 'manual' | 'ai_generated' | 'template' | 'hybrid';
  default_model: string;
  last_test?: { was_successful: boolean; test_verdict: string; created_at: string } | null;
}

export interface StoreStats {
  total: number;
  active: number;
  draft: number;
  testing: number;
  archived: number;
  ai_generated: number;
}

// ── Constants ────────────────────────────────────────────────────
const STATUS_CONFIG = {
  active:   { label: 'نشط',    color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  draft:    { label: 'مسودة',  color: 'text-amber-400',   bg: 'bg-amber-500/10   border-amber-500/30',   icon: <Clock className="w-3.5 h-3.5" /> },
  testing:  { label: 'اختبار', color: 'text-blue-400',    bg: 'bg-blue-500/10    border-blue-500/30',    icon: <FlaskConical className="w-3.5 h-3.5" /> },
  archived: { label: 'مؤرشف', color: 'text-slate-500',   bg: 'bg-slate-500/10   border-slate-500/30',   icon: <Archive className="w-3.5 h-3.5" /> },
};

const ROLE_LABELS: Record<string, string> = {
  data_fetcher: 'جالب بيانات', synthesizer: 'محلل ومولّد', researcher: 'باحث',
  executor: 'منفذ', orchestrator: 'منسّق', guardian: 'حارس', system: 'نظام',
};

const SOURCE_CONFIG = {
  ai_generated: { label: 'AI', color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  manual:       { label: 'يدوي', color: 'text-slate-400', bg: 'bg-slate-500/10 border-slate-500/30' },
  template:     { label: 'قالب', color: 'text-blue-400',  bg: 'bg-blue-500/10 border-blue-500/30' },
  hybrid:       { label: 'هجين', color: 'text-teal-400',  bg: 'bg-teal-500/10 border-teal-500/30' },
};

// ── Stat Card Component ───────────────────────────────────────────
function StatCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-3 bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 shadow-sm`}>
      <div className={`p-2.5 rounded-lg ${color} bg-current/10`}>{icon}</div>
      <div>
        <div className="text-2xl font-bold text-zinc-100">{value}</div>
        <div className="text-xs text-zinc-400">{label}</div>
      </div>
    </div>
  );
}

// ── Maturity Stars ─────────────────────────────────────────────────
function MaturityStars({ level }: { level: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} className={`w-3 h-3 ${i <= level ? 'text-amber-400 fill-amber-400' : 'text-zinc-700'}`} />
      ))}
    </div>
  );
}

// ── Agent Card ────────────────────────────────────────────────────
function AgentCard({
  agent,
  onAction,
  onOpenDetails,
}: {
  agent: StoreAgent;
  onAction: (key: string, action: string, e?: React.MouseEvent) => void;
  onOpenDetails: (agent: StoreAgent) => void;
}) {
  const statusCfg = STATUS_CONFIG[agent.status] || STATUS_CONFIG.draft;
  const sourceCfg = SOURCE_CONFIG[agent.source] || SOURCE_CONFIG.manual;

  return (
    <div
      onClick={() => onOpenDetails(agent)}
      className="relative bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 hover:border-zinc-700 transition-all duration-200 hover:shadow-xl hover:shadow-black/40 group overflow-hidden cursor-pointer"
      style={{ borderTopColor: (agent.agent_color || '#6366f1') + '60' }}
    >
      {/* Color bar top */}
      <div className="absolute top-0 left-0 right-0 h-0.5 opacity-80" style={{ background: agent.agent_color || '#6366f1' }} />

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shadow-lg border border-white/5 overflow-hidden shrink-0"
            style={{ background: (agent.agent_color || '#6366f1') + '20' }}
          >
            {agent.avatar_url ? (
              <img src={agent.avatar_url} alt={agent.display_name} className="w-full h-full object-cover" />
            ) : (
              agent.avatar_emoji || '🤖'
            )}
          </div>
          <div>
            <h3 className="font-bold text-zinc-100 text-sm leading-tight">{agent.display_name}</h3>
            <code className="text-[10px] text-zinc-500 font-mono">{agent.agent_key}</code>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusCfg.bg} ${statusCfg.color}`}>
            {statusCfg.icon} {statusCfg.label}
          </span>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border ${sourceCfg.bg} ${sourceCfg.color}`}>
            {agent.source === 'ai_generated' && <Sparkles className="w-3 h-3" />}
            {sourceCfg.label}
          </span>
        </div>
      </div>

      {/* Info row */}
      <div className="flex items-center gap-2 text-[10px] text-zinc-400 mb-3 flex-wrap">
        <span className="flex items-center gap-1"><Cpu className="w-3 h-3 text-indigo-400" />{ROLE_LABELS[agent.role] || agent.role}</span>
        <span className="text-zinc-700">•</span>
        <span>{agent.category}</span>
        <span className="text-zinc-700">•</span>
        <span className="font-mono text-purple-400">{agent.version_label || `v${agent.version_major || 1}.${agent.version_minor || 0}`}</span>
        {agent.total_versions > 1 && (
          <span className="text-zinc-600">({agent.total_versions} إصدارات)</span>
        )}
      </div>

      {/* Maturity */}
      <div className="flex items-center justify-between mb-3">
        <MaturityStars level={agent.maturity_level || 3} />
        {agent.last_test && (
          <span className={`text-[10px] flex items-center gap-1 ${agent.last_test.was_successful ? 'text-emerald-400' : 'text-red-400'}`}>
            {agent.last_test.was_successful ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            آخر اختبار: {agent.last_test.test_verdict}
          </span>
        )}
      </div>

      {/* Keywords */}
      {agent.routing_keywords?.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-4">
          {agent.routing_keywords.slice(0, 4).map((kw) => (
            <span key={kw} className="text-[10px] bg-zinc-800/80 text-zinc-300 px-2 py-0.5 rounded-md border border-zinc-700/50">
              {kw}
            </span>
          ))}
          {agent.routing_keywords.length > 4 && (
            <span className="text-[10px] text-zinc-500">+{agent.routing_keywords.length - 4}</span>
          )}
        </div>
      )}

      {/* Tools */}
      {agent.allowed_tools?.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-4">
          {agent.allowed_tools.map((tool) => (
            <span key={tool} className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-md font-mono">
              {tool}
            </span>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-3 border-t border-zinc-800/80" onClick={e => e.stopPropagation()}>
        <button
          onClick={(e) => { e.stopPropagation(); onOpenDetails(agent); }}
          className="px-2.5 py-1.5 text-[11px] bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 rounded-xl font-semibold flex items-center justify-center gap-1 transition-all"
        >
          <Eye className="w-3.5 h-3.5" /> التفاصيل
        </button>

        {agent.status === 'draft' || agent.status === 'testing' ? (
          <button
            onClick={(e) => { e.stopPropagation(); onAction(agent.agent_key, 'publish'); }}
            className="flex-1 py-1.5 text-[11px] bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-xl font-semibold flex items-center justify-center gap-1 transition-all"
          >
            <PackageCheck className="w-3.5 h-3.5" /> نشر
          </button>
        ) : agent.status === 'active' ? (
          <button
            onClick={(e) => { e.stopPropagation(); onAction(agent.agent_key, 'archive'); }}
            className="flex-1 py-1.5 text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-xl font-semibold flex items-center justify-center gap-1 transition-all"
          >
            <Archive className="w-3.5 h-3.5" /> أرشفة
          </button>
        ) : (
          <button
            onClick={(e) => { e.stopPropagation(); onAction(agent.agent_key, 'draft'); }}
            className="flex-1 py-1.5 text-[11px] bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/30 rounded-xl font-semibold flex items-center justify-center gap-1 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" /> إعادة تفعيل
          </button>
        )}

        <button
          onClick={(e) => { e.stopPropagation(); onAction(agent.agent_key, 'test'); }}
          className="py-1.5 px-3 text-[11px] bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 rounded-xl font-semibold flex items-center gap-1 transition-all"
        >
          <Play className="w-3.5 h-3.5 fill-current" /> اختبار
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); onAction(agent.agent_key, 'edit'); }}
          title="تعديل وتحديث الوكيل في الويزرد"
          className="py-1.5 px-3 text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-xl flex items-center gap-1 transition-all"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ── Agent Store View Component ─────────────────────────────────────
export const AgentStoreView: React.FC = () => {
  const [agents, setAgents] = useState<StoreAgent[]>([]);
  const [stats, setStats] = useState<StoreStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [editingAgent, setEditingAgent] = useState<StoreAgent | null>(null);
  const [detailsAgent, setDetailsAgent] = useState<StoreAgent | null>(null);

  // جلب الوكلاء من API
  const fetchAgents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/agent-store');
      const data = await res.json();
      if (data.success) {
        setAgents(data.agents);
        setStats(data.stats);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAgents(); }, [fetchAgents]);

  const [testModalAgent, setTestModalAgent] = useState<StoreAgent | null>(null);

  // تنفيذ action على وكيل
  const handleAction = async (agentKey: string, action: string) => {
    if (action === 'test') {
      const targetAgent = agents.find(a => a.agent_key === agentKey);
      if (targetAgent) {
        setTestModalAgent(targetAgent);
      }
      return;
    }
    if (action === 'edit') {
      const targetAgent = agents.find(a => a.agent_key === agentKey);
      if (targetAgent) {
        setEditingAgent(targetAgent);
      }
      return;
    }
    setActionLoading(agentKey);
    try {
      const res = await fetch('/api/admin/agent-store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentKey, action }),
      });
      const data = await res.json();
      if (data.success) {
        setToast({ msg: data.message, type: 'success' });
        await fetchAgents();
      } else {
        setToast({ msg: data.error, type: 'error' });
      }
    } catch (e: any) {
      setToast({ msg: e.message, type: 'error' });
    } finally {
      setActionLoading(null);
      setTimeout(() => setToast(null), 3000);
    }
  };

  // فلترة الوكلاء
  const categories = ['all', ...Array.from(new Set(agents.map(a => a.category).filter(Boolean)))];
  const filtered = agents.filter(a => {
    const matchSearch = !search || a.display_name?.includes(search) || a.agent_key?.includes(search) || a.category?.includes(search);
    const matchStatus = filterStatus === 'all' || a.status === filterStatus;
    const matchCat = filterCategory === 'all' || a.category === filterCategory;
    return matchSearch && matchStatus && matchCat;
  });

  return (
    <div className="space-y-6 dir-rtl text-zinc-100 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-2xl text-sm font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-4 ${
          toast.type === 'success' ? 'bg-emerald-950 border border-emerald-500/50 text-emerald-200' : 'bg-red-950 border border-red-500/50 text-red-200'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold bg-gradient-to-r from-indigo-300 via-purple-300 to-pink-300 bg-clip-text text-transparent">
              متجر الوكلاء الذكيين (Agent Store)
            </h2>
            <p className="text-zinc-400 text-xs mt-0.5">إدارة ونشر وأرشفة ومراقبة كافة وكلاء سرب Zoon OS 3.0</p>
          </div>
        </div>
        <div className="flex gap-2">
          <a href="/admin/agent-builder" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20">
            <Sparkles className="w-4 h-4" /> وكيل جديد
          </a>
          <button onClick={fetchAgents} className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs flex items-center gap-2 transition-all border border-zinc-700">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Stats Row */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <StatCard label="إجمالي الوكلاء" value={stats.total} color="text-indigo-400" icon={<Bot className="w-4 h-4" />} />
          <StatCard label="نشط" value={stats.active} color="text-emerald-400" icon={<CheckCircle2 className="w-4 h-4" />} />
          <StatCard label="مسودة" value={stats.draft} color="text-amber-400" icon={<Clock className="w-4 h-4" />} />
          <StatCard label="اختبار" value={stats.testing} color="text-blue-400" icon={<FlaskConical className="w-4 h-4" />} />
          <StatCard label="مولّد بـ AI" value={stats.ai_generated} color="text-purple-400" icon={<Sparkles className="w-4 h-4" />} />
        </div>
      )}

      {/* Filter Options */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث باسم الوكيل، المفتاح، أو الفئة..."
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pr-10 pl-4 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
          />
        </div>

        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 px-4 text-xs text-zinc-300 focus:outline-none focus:border-indigo-500"
        >
          <option value="all">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="draft">مسودة</option>
          <option value="testing">اختبار</option>
          <option value="archived">مؤرشف</option>
        </select>

        <select
          value={filterCategory}
          onChange={e => setFilterCategory(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 px-4 text-xs text-zinc-300 focus:outline-none focus:border-indigo-500"
        >
          {categories.map(c => (
            <option key={c} value={c}>{c === 'all' ? 'كل الفئات' : c}</option>
          ))}
        </select>
      </div>

      {/* Agents Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center h-64 text-zinc-500 gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-400" />
          <span className="text-sm">جارِ تحميل متجر الوكلاء من قاعدة البيانات...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-zinc-500 gap-3 border border-dashed border-zinc-800 rounded-2xl">
          <Bot className="w-12 h-12 stroke-1" />
          <p className="text-sm">لا توجد وكلاء تطابق معايير البحث الحالية</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map(agent => (
            <div key={agent.agent_key} className={actionLoading === agent.agent_key ? 'opacity-50 pointer-events-none' : ''}>
              <AgentCard
                agent={agent}
                onAction={handleAction}
                onOpenDetails={(ag) => setDetailsAgent(ag)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Footer Info */}
      <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500">
        <span>{filtered.length} وكيل معروض من أصل {agents.length}</span>
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          Zoon OS 3.0 — Agent Store Module
        </span>
      </div>

      {/* Agent Test & Interactive Sandbox Chat Modal */}
      <AgentTestSandboxModal
        agent={testModalAgent}
        isOpen={!!testModalAgent}
        onClose={() => setTestModalAgent(null)}
        onStatusChange={fetchAgents}
      />

      {/* Agent Edit & Configuration Wizard Modal */}
      <AgentBuilderWizardModal
        isOpen={!!editingAgent}
        onClose={() => setEditingAgent(null)}
        initialAgent={editingAgent}
        onSuccess={() => {
          fetchAgents();
          setEditingAgent(null);
        }}
      />

      {/* Agent Comprehensive Details & Delete Modal */}
      <AgentDetailsModal
        agent={detailsAgent}
        isOpen={!!detailsAgent}
        onClose={() => setDetailsAgent(null)}
        onEdit={(ag) => setEditingAgent(ag)}
        onTest={(ag) => setTestModalAgent(ag)}
        onDeleted={fetchAgents}
      />
    </div>
  );
};

export default AgentStoreView;
