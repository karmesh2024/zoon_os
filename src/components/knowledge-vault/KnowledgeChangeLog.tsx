'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Upload, Trash2, ToggleLeft, SlidersHorizontal, FileText,
  ShieldCheck, Zap, RefreshCw, Clock, CheckCircle2, XOctagon, AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface AuditLog {
  id: string;
  agent_key: string;
  action: string;
  actor: string;
  details: Record<string, any>;
  created_at: string;
}

const ACTION_META: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  doc_uploaded:       { icon: <Upload className="w-3.5 h-3.5" />,           label: 'رفع مستند جديد',       color: 'bg-teal-50 text-teal-700 border-teal-200' },
  doc_deleted:        { icon: <Trash2 className="w-3.5 h-3.5" />,           label: 'حذف مستند',            color: 'bg-red-50 text-red-700 border-red-200' },
  doc_toggled:        { icon: <ToggleLeft className="w-3.5 h-3.5" />,       label: 'تغيير حالة مستند',     color: 'bg-slate-100 text-slate-700 border-slate-300' },
  threshold_changed:  { icon: <SlidersHorizontal className="w-3.5 h-3.5" />,label: 'تعديل عتبة RAG',       color: 'bg-purple-50 text-purple-700 border-purple-200' },
  sop_updated:        { icon: <FileText className="w-3.5 h-3.5" />,         label: 'تحديث SOP الوكيل',     color: 'bg-blue-50 text-blue-700 border-blue-200' },
  conflict_scan:      { icon: <ShieldCheck className="w-3.5 h-3.5" />,      label: 'فحص التعارضات',        color: 'bg-amber-50 text-amber-700 border-amber-200' },
  cache_invalidated:  { icon: <Zap className="w-3.5 h-3.5" />,              label: 'إبطال الكاش (0ms)',    color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

function ScanResultBadge({ details }: { details: Record<string, any> }) {
  if (details?.status === 'clean') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
        <CheckCircle2 className="w-2.5 h-2.5" /> سليم
      </span>
    );
  }
  if (details?.status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-medium">
        <XOctagon className="w-2.5 h-2.5" /> {details.blocked} محظور
      </span>
    );
  }
  if (details?.status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium">
        <AlertTriangle className="w-2.5 h-2.5" /> {details.warnings} تنبيه
      </span>
    );
  }
  return null;
}

function formatRelativeTime(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `منذ ${diff} ثانية`;
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  return `منذ ${Math.floor(diff / 86400)} يوم`;
}

export function KnowledgeChangeLog({ agentKey }: { agentKey: string }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{ status: string; conflicts: number; durationMs: number } | null>(null);

  const fetchLogs = useCallback(async () => {
    if (!agentKey) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/audit`);
      const json = await res.json();
      if (res.ok && json.success) setLogs(json.logs || []);
    } catch { /* صامت */ } finally {
      setLoading(false);
    }
  }, [agentKey]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleManualScan = async () => {
    setScanning(true);
    setScanResult(null);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/scan`, { method: 'POST' });
      const json = await res.json();
      if (res.ok && json.success) {
        setScanResult({ status: json.status, conflicts: json.conflicts?.length || 0, durationMs: json.durationMs });
        toast.success(json.message || 'تم الفحص بنجاح');
        fetchLogs();
      } else {
        toast.error(json.error || 'فشل الفحص');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* ── شريط التحكم ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-600" />
            سجل التغييرات — [{agentKey}]
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            آخر 50 حدث · من عدّل ماذا ومتى · نتائج فحوصات التعارضات
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* زر الفحص اليدوي */}
          <Button
            onClick={handleManualScan}
            disabled={scanning}
            className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold gap-2 h-9"
            size="sm"
          >
            <ShieldCheck className={`w-4 h-4 ${scanning ? 'animate-pulse' : ''}`} />
            {scanning ? 'جاري فحص التعارضات...' : 'اختبار التعارض يدوياً 🔍'}
          </Button>

          <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading} className="gap-1 text-xs h-9">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* ── نتيجة الفحص الأخير ── */}
      {scanResult && (
        <div className={`p-4 rounded-xl border text-sm font-semibold flex items-center gap-3 ${
          scanResult.status === 'clean'
            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
            : scanResult.status === 'blocked'
            ? 'bg-red-50 border-red-300 text-red-800'
            : 'bg-amber-50 border-amber-300 text-amber-800'
        }`}>
          {scanResult.status === 'clean' ? <CheckCircle2 className="w-5 h-5" /> : scanResult.status === 'blocked' ? <XOctagon className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          <span>
            نتيجة الفحص:{' '}
            <strong>
              {scanResult.status === 'clean' ? 'سليم — لا تعارضات ✅' : `${scanResult.conflicts} تعارض مكتشف`}
            </strong>
            {' · '}تم في <span className="font-mono">{scanResult.durationMs}ms</span>
          </span>
        </div>
      )}

      {/* ── جدول السجل ── */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-12 rounded-lg bg-slate-100 animate-pulse" />)}
        </div>
      ) : logs.length === 0 ? (
        <div className="py-16 text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-xl space-y-2">
          <Clock className="w-10 h-10 mx-auto opacity-20 text-teal-500" />
          <p className="text-sm font-medium text-slate-500">لا توجد أحداث مسجّلة بعد</p>
          <p className="text-xs text-slate-400">قم برفع مستند أو تشغيل فحص يدوي لبدء تتبع التغييرات</p>
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => {
            const meta = ACTION_META[log.action] || {
              icon: <Clock className="w-3.5 h-3.5" />,
              label: log.action,
              color: 'bg-slate-100 text-slate-600 border-slate-200',
            };

            return (
              <div
                key={log.id}
                className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-start gap-3 hover:border-slate-300 hover:bg-slate-50/60 transition-all shadow-xs"
              >
                {/* أيقونة النوع */}
                <span className={`mt-0.5 flex-shrink-0 p-1.5 rounded-lg border text-xs ${meta.color}`}>
                  {meta.icon}
                </span>

                {/* المحتوى */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="font-semibold text-xs text-slate-800">{meta.label}</span>

                    {/* تفاصيل الحدث */}
                    {log.action === 'conflict_scan' && <ScanResultBadge details={log.details} />}
                    {log.action === 'doc_uploaded' && log.details?.fileName && (
                      <span className="text-[10px] font-mono bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded border border-teal-200">
                        {log.details.fileName}
                      </span>
                    )}
                    {log.action === 'threshold_changed' && log.details?.newThreshold && (
                      <span className="text-[10px] font-mono bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded border border-purple-200">
                        {(log.details.newThreshold * 100).toFixed(0)}%
                      </span>
                    )}
                    {log.action === 'conflict_scan' && log.details?.durationMs && (
                      <span className="text-[10px] font-mono text-slate-400">
                        ⏱ {log.details.durationMs}ms
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[11px] text-slate-400">
                      👤 {log.actor}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      🕒 {formatRelativeTime(log.created_at)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300">
                      {new Date(log.created_at).toLocaleString('ar-EG')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
