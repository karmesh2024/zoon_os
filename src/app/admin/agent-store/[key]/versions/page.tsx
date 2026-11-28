'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
  History, RotateCcw, CheckCircle2, Clock, AlertTriangle,
  ChevronRight, ArrowRight, Layers, RefreshCw, ShieldCheck,
  Tag, User, GitMerge, Sparkles
} from 'lucide-react';

interface Version {
  id: string;
  version_number: number;
  config_snapshot: Record<string, any>;
  change_summary?: string;
  change_type: string;
  changed_by?: string;
  change_source?: string;
  deployed_at: string;
  rolled_back_at?: string;
  is_current: boolean;
}

const CHANGE_TYPE_CONFIG: Record<string, { label: string; color: string }> = {
  initial:           { label: 'إنشاء أولي',  color: 'text-indigo-400' },
  full_update:       { label: 'تحديث كامل',  color: 'text-blue-400' },
  sop_update:        { label: 'تحديث SOP',   color: 'text-amber-400' },
  keywords_update:   { label: 'تحديث كلمات', color: 'text-teal-400' },
  tools_update:      { label: 'تحديث أدوات', color: 'text-purple-400' },
  guardrails_update: { label: 'تحديث حوكمة', color: 'text-orange-400' },
  status_change:     { label: 'تغيير حالة',  color: 'text-green-400' },
  rollback:          { label: 'استعادة',      color: 'text-red-400' },
};

export default function AgentVersionsPage() {
  const params = useParams();
  const agentKey = params?.key as string;

  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [rolling, setRolling] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<Version | null>(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [confirmRollback, setConfirmRollback] = useState(false);

  const fetchVersions = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/agents/${agentKey}/versions`);
      const data = await res.json();
      if (data.success) setVersions(data.versions);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (agentKey) fetchVersions(); }, [agentKey]);

  const handleRollback = async () => {
    if (!selectedVersion) return;
    setRolling(true);
    try {
      const res = await fetch(`/api/admin/agents/${agentKey}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionNumber: selectedVersion.version_number, reason }),
      });
      const data = await res.json();
      if (data.success) {
        setToast({ msg: data.message, type: 'success' });
        setSelectedVersion(null);
        setConfirmRollback(false);
        setReason('');
        await fetchVersions();
      } else {
        setToast({ msg: data.error, type: 'error' });
      }
    } catch (e: any) {
      setToast({ msg: e.message, type: 'error' });
    } finally {
      setRolling(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const currentVersion = versions.find(v => v.is_current);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 dir-rtl p-6 md:p-10 font-sans">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold flex items-center gap-2 animate-in fade-in ${
          toast.type === 'success' ? 'bg-emerald-900 border border-emerald-500/50 text-emerald-200' : 'bg-red-900 border border-red-500/50 text-red-200'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
          <a href="/admin/agent-store" className="hover:text-slate-300 transition-colors">Agent Store</a>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-300 font-mono">{agentKey}</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-indigo-400">الإصدارات</span>
        </div>

        <div className="flex items-center justify-between border-b border-slate-800 pb-5 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <History className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-100">تاريخ الإصدارات</h1>
              <p className="text-slate-400 text-sm font-mono mt-0.5">{agentKey}</p>
            </div>
          </div>
          {currentVersion && (
            <div className="text-right">
              <div className="text-xs text-slate-400">الإصدار الحالي</div>
              <div className="text-lg font-bold text-indigo-400">v{currentVersion.version_number}</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Versions Timeline */}
          <div className="lg:col-span-7 space-y-3">
            {loading ? (
              <div className="flex items-center justify-center h-40 text-slate-500">
                <RefreshCw className="w-6 h-6 animate-spin mr-2" /> جارِ التحميل...
              </div>
            ) : versions.length === 0 ? (
              <div className="text-center text-slate-500 py-20">لا يوجد تاريخ إصدارات</div>
            ) : (
              versions.map((v, idx) => {
                const typeConfig = CHANGE_TYPE_CONFIG[v.change_type] || { label: v.change_type, color: 'text-slate-400' };
                const isSelected = selectedVersion?.id === v.id;
                const snapshot = v.config_snapshot || {};
                return (
                  <div
                    key={v.id}
                    onClick={() => !v.is_current && setSelectedVersion(isSelected ? null : v)}
                    className={`relative border rounded-xl p-4 transition-all duration-200 cursor-pointer group ${
                      v.is_current
                        ? 'border-indigo-500/50 bg-indigo-950/30 cursor-default'
                        : isSelected
                        ? 'border-amber-500/50 bg-amber-950/20'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                    }`}
                  >
                    {/* Version number badge */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold font-mono ${v.is_current ? 'text-indigo-400' : 'text-slate-300'}`}>
                          v{v.version_number}
                        </span>
                        {v.is_current && (
                          <span className="text-[10px] bg-indigo-500/20 border border-indigo-500/30 text-indigo-400 px-2 py-0.5 rounded-full font-semibold">
                            ● الحالي
                          </span>
                        )}
                        <span className={`text-[10px] font-medium ${typeConfig.color}`}>{typeConfig.label}</span>
                        {v.change_source === 'ai_generated' && (
                          <span className="text-[10px] text-purple-400 flex items-center gap-0.5">
                            <Sparkles className="w-3 h-3" /> AI
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {new Date(v.deployed_at).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* Snapshot preview */}
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                      <span className="truncate">👤 {snapshot.display_name || '—'}</span>
                      <span>🎭 {snapshot.role || '—'}</span>
                      <span>📊 {snapshot.status || '—'}</span>
                    </div>

                    {v.change_summary && (
                      <p className="text-[10px] text-slate-500 mt-1.5 truncate">💬 {v.change_summary}</p>
                    )}

                    {!v.is_current && (
                      <div className={`absolute left-3 top-1/2 -translate-y-1/2 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'}`}>
                        <RotateCcw className="w-4 h-4 text-amber-400" />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Rollback Panel */}
          <div className="lg:col-span-5">
            <div className="sticky top-6">
              {selectedVersion ? (
                <div className="bg-amber-950/20 border border-amber-500/30 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2 text-amber-400 font-semibold">
                    <RotateCcw className="w-5 h-5" /> استعادة الإصدار {selectedVersion.version_number}
                  </div>

                  {/* Diff preview */}
                  <div className="bg-slate-950/60 rounded-xl p-4 space-y-2 text-xs">
                    <div className="text-slate-400 font-semibold mb-2 flex items-center gap-1.5">
                      <GitMerge className="w-3.5 h-3.5" /> معاينة التغييرات:
                    </div>
                    {currentVersion && (
                      <>
                        <div className="flex gap-2">
                          <span className="text-slate-500 w-20 shrink-0">الحالي:</span>
                          <span className="text-slate-300">{currentVersion.config_snapshot?.display_name}</span>
                        </div>
                        <div className="flex gap-2">
                          <span className="text-amber-500 w-20 shrink-0">بعد الاستعادة:</span>
                          <span className="text-amber-300">{selectedVersion.config_snapshot?.display_name}</span>
                        </div>
                        <div className="border-t border-slate-800 pt-2 mt-2">
                          <div className="flex gap-2">
                            <span className="text-slate-500 w-20 shrink-0">الدور:</span>
                            <span className={selectedVersion.config_snapshot?.role !== currentVersion.config_snapshot?.role ? 'text-amber-300' : 'text-slate-400'}>
                              {selectedVersion.config_snapshot?.role}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-slate-500 w-20 shrink-0">الحالة:</span>
                            <span className={selectedVersion.config_snapshot?.status !== currentVersion.config_snapshot?.status ? 'text-amber-300' : 'text-slate-400'}>
                              {selectedVersion.config_snapshot?.status}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Reason */}
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">سبب الاستعادة (اختياري):</label>
                    <input
                      value={reason}
                      onChange={e => setReason(e.target.value)}
                      placeholder="مثال: الإصدار الجديد به خطأ في الأدوات..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {!confirmRollback ? (
                    <button
                      onClick={() => setConfirmRollback(true)}
                      className="w-full py-2.5 rounded-xl bg-amber-600/30 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 text-sm font-semibold flex items-center justify-center gap-2 transition-all"
                    >
                      <RotateCcw className="w-4 h-4" /> استعادة إلى v{selectedVersion.version_number}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs text-center text-amber-400 font-semibold">⚠️ هل أنت متأكد؟ هذا سيغيّر إعدادات الوكيل الحالي.</div>
                      <div className="flex gap-2">
                        <button
                          onClick={handleRollback}
                          disabled={rolling}
                          className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
                        >
                          {rolling ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          تأكيد الاستعادة
                        </button>
                        <button
                          onClick={() => setConfirmRollback(false)}
                          className="px-3 py-2 rounded-xl bg-slate-800 text-slate-400 text-xs transition-all hover:bg-slate-700"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => { setSelectedVersion(null); setConfirmRollback(false); }}
                    className="w-full text-xs text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    إلغاء الاختيار
                  </button>
                </div>
              ) : (
                <div className="bg-slate-900/30 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-slate-500">
                  <History className="w-10 h-10 stroke-1 mx-auto mb-3 text-slate-600" />
                  <p className="text-sm">اختر إصداراً من القائمة لعرض تفاصيله والاستعادة إليه</p>
                </div>
              )}

              {/* Info box */}
              <div className="mt-4 bg-slate-900/40 border border-slate-800 rounded-xl p-4 text-xs text-slate-400 space-y-2">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> آمان الاستعادة
                </div>
                <p>• الاستعادة تُنشئ إصداراً جديداً (لا تحذف القديم)</p>
                <p>• يُلغى الكاش تلقائياً بعد الاستعادة</p>
                <p>• الحقول المستعادة: الاسم، الدور، الأدوات، الكلمات المفتاحية، الحالة</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
