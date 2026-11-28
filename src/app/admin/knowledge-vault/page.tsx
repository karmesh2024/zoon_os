'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { AgentSelector }              from '@/components/knowledge-vault/AgentSelector';
import { KnowledgeCards }             from '@/components/knowledge-vault/KnowledgeCards';
import { ConflictBanner }             from '@/components/knowledge-vault/ConflictBanner';
import { RagSettingsPanel }           from '@/components/knowledge-vault/RagSettingsPanel';
import { KnowledgeAssetManager }      from '@/components/knowledge-vault/KnowledgeAssetManager';
import { KnowledgeAnalyticsDashboard} from '@/components/knowledge-vault/KnowledgeAnalyticsDashboard';
import { KnowledgeChangeLog }         from '@/components/knowledge-vault/KnowledgeChangeLog';
import { BusinessGlossaryEditor }     from '@/components/knowledge-vault/BusinessGlossaryEditor';
import { AlertCircle, Brain, RefreshCw, ShieldCheck, Library, BarChart2, Clock, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface KnowledgeDoc {
  id: string; title: string; content: string; version: number;
  file_type: string; conflict_status: string;
  is_active?: boolean; updated_at?: string;
}

interface KnowledgeVaultData {
  agent: string;
  status: 'clean' | 'warning' | 'blocked';
  sources: {
    hardCode: { tools: string[]; maxRecords: number; requiresApproval: boolean; minThreshold: number };
    roleDB: { sop: string; guardrail_rules: string; rag_threshold: number; current_version: number };
    knowledgeDocs: KnowledgeDoc[];
    globalRules: { antiHallucination: string; compliance: string; financial: string };
  };
  conflicts: Array<{
    severity: 'warning' | 'blocked';
    globalExcerpt: string; roleExcerpt: string; recommendation: string;
    detectedBy?: 'regex' | 'semantic' | 'llm';
  }>;
  ragSettings: { currentThreshold: number; recommendedThreshold: number; needsUpdate: boolean };
}

type ActiveTab = 'governance' | 'assets' | 'glossary' | 'analytics' | 'changelog';

const TABS: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
  { id: 'governance', label: 'حوكمة المعرفة والتعارضات', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'assets',     label: 'إدارة أصول المستندات',    icon: <Library   className="w-4 h-4" /> },
  { id: 'glossary',   label: 'القاموس التجاري والأمثلة', icon: <BookOpen  className="w-4 h-4" /> },
  { id: 'analytics',  label: 'التحليلات والمؤشرات',     icon: <BarChart2 className="w-4 h-4" /> },
  { id: 'changelog',  label: 'سجل التغييرات',           icon: <Clock     className="w-4 h-4" /> },
];

export default function KnowledgeVaultPage() {
  const [selectedAgent, setSelectedAgent] = useState('data_fetcher');
  const [data,          setData]          = useState<KnowledgeVaultData | null>(null);
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState('');
  const [activeTab,     setActiveTab]     = useState<ActiveTab>('governance');
  const [assetDocs,     setAssetDocs]     = useState<KnowledgeDoc[]>([]);

  const fetchVaultData = useCallback(async (agentKey: string) => {
    if (!agentKey) return;
    setLoading(true);
    setError('');
    try {
      const res  = await fetch(`/api/admin/knowledge-vault/${agentKey}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (err: any) {
      setError(err?.message || 'خطأ في جلب بيانات Knowledge Vault');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAssetDocs = useCallback(async (agentKey: string) => {
    try {
      const res  = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents`);
      const json = await res.json();
      if (res.ok && json.success) setAssetDocs(json.documents || []);
    } catch { /* صامت */ }
  }, []);

  useEffect(() => {
    fetchVaultData(selectedAgent);
    fetchAssetDocs(selectedAgent);
  }, [selectedAgent, fetchVaultData, fetchAssetDocs]);

  const handleRefresh = useCallback(() => {
    fetchVaultData(selectedAgent);
    fetchAssetDocs(selectedAgent);
  }, [selectedAgent, fetchVaultData, fetchAssetDocs]);

  const statusColor =
    data?.status === 'blocked' ? 'text-red-600 bg-red-50 border-red-200' :
    data?.status === 'warning' ? 'text-amber-600 bg-amber-50 border-amber-200' :
                                 'text-emerald-600 bg-emerald-50 border-emerald-200';

  return (
    <div className="min-h-screen bg-slate-50/80 p-5 font-sans" dir="rtl">
      <div className="max-w-7xl mx-auto space-y-5">

        {/* ── رأس الصفحة ── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 rounded-lg">
              <Brain className="w-7 h-7 text-teal-600" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                Knowledge Vault
                <span className="text-xs font-normal text-slate-400">— ZOON OS 3.0 v2.1</span>
              </h1>
              <p className="text-slate-500 text-xs mt-0.5">
                حوكمة · أصول المستندات · القاموس التجاري · تحليلات · سجل تدقيق مالي كامل
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {data && (
              <span className={`text-xs px-3 py-1.5 rounded-full border font-bold ${statusColor}`}>
                {data.status === 'blocked' ? '🔴 تعارض محظور' : data.status === 'warning' ? '🟡 تنبيه' : '🟢 سليم'}
              </span>
            )}
            <AgentSelector value={selectedAgent} onChange={setSelectedAgent} />
            <Button variant="outline" size="sm" onClick={handleRefresh} disabled={loading} className="gap-2 text-xs font-semibold">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              تحديث
            </Button>
          </div>
        </div>

        {/* ── شريط التبويبات الخمسة ── */}
        <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1 shadow-sm">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === tab.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── بنر التعارضات (دائم الظهور على كل تبويب) ── */}
        {data?.conflicts && data.conflicts.length > 0 && (
          <ConflictBanner conflicts={data.conflicts} />
        )}

        {/* ── المحتوى ── */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[1,2,3].map((i) => <div key={i} className="h-80 rounded-xl bg-slate-200 animate-pulse" />)}
          </div>
        ) : error ? (
          <div className="flex items-center gap-3 text-red-600 bg-red-50 border border-red-200 p-4 rounded-xl text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        ) : data ? (
          <>
            {/* تبويب 1: حوكمة المعرفة */}
            {activeTab === 'governance' && (
              <div className="space-y-6">
                <KnowledgeCards sources={data.sources} onRefresh={handleRefresh} />
                <RagSettingsPanel
                  agent={data.agent}
                  currentThreshold={data.ragSettings.currentThreshold}
                  recommendedThreshold={data.ragSettings.recommendedThreshold}
                  needsUpdate={data.ragSettings.needsUpdate}
                  onUpdate={fetchVaultData}
                />
              </div>
            )}

            {/* تبويب 2: إدارة الأصول */}
            {activeTab === 'assets' && (
              <KnowledgeAssetManager agentKey={selectedAgent} onRefresh={handleRefresh} />
            )}

            {/* تبويب 3: القاموس التجاري والأمثلة */}
            {activeTab === 'glossary' && (
              <BusinessGlossaryEditor agentKey={selectedAgent} onRefresh={handleRefresh} />
            )}

            {/* تبويب 4: التحليلات */}
            {activeTab === 'analytics' && (
              <KnowledgeAnalyticsDashboard
                agentKey={selectedAgent}
                documents={assetDocs.map((d) => ({
                  id: d.id, title: d.title, file_type: d.file_type,
                  is_active: d.is_active ?? true,
                  conflict_status: d.conflict_status,
                  updated_at: d.updated_at ?? new Date().toISOString(),
                }))}
                ragThreshold={data.ragSettings.currentThreshold}
                conflicts={data.conflicts}
              />
            )}

            {/* تبويب 5: سجل التغييرات */}
            {activeTab === 'changelog' && (
              <KnowledgeChangeLog agentKey={selectedAgent} />
            )}
          </>
        ) : (
          <div className="text-center py-24 text-slate-400">
            <Brain className="w-16 h-16 mx-auto mb-4 opacity-20 text-teal-500" />
            <p className="text-lg font-medium text-slate-500">اختر وكيلاً لعرض المعرفة الكاملة وحالتها</p>
          </div>
        )}
      </div>
    </div>
  );
}
