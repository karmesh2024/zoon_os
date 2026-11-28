'use client';

/**
 * Zoon OS v3.1.4 — RealDataWorkspacePanel
 *
 * لوحة بيانات حقيقية مباشرة من Neon PostgreSQL للـ Workspace.
 * تستخدم /api/admin/database/query (Read-Only) عبر useRealDatabaseQuery.
 */

import React, { useState } from 'react';
import { useRealDatabaseQuery, PRESET_WORKSPACE_QUERIES, PresetQueryKey } from './useRealDatabaseQuery';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface RealDataWorkspacePanelProps {
  /** DSN مباشر للاتصال — يقع فارغاً يستخدم DATABASE_URL من الخادم */
  customUrl?: string;
  /** معرف الاتصال (للـ label فقط) */
  connectionId?: string;
  connectionName?: string;
}

const QUERY_LABELS: Record<PresetQueryKey, string> = {
  purchaseOrders:    '📋 طلبات الشراء (Purchase Orders)',
  suppliers:         '🏭 قائمة الموردين (Suppliers)',
  deliveryLogs:      '🚚 سجلات التسليم (Delivery Logs)',
  poSummaryByStatus: '📊 ملخص الطلبات حسب الحالة',
  lateSuppliers:     '⚠️ الموردون المتأخرون',
  inventorySummary:  '📦 ملخص المخزون (Inventory)',
};

export const RealDataWorkspacePanel: React.FC<RealDataWorkspacePanelProps> = ({
  customUrl,
  connectionId = 'neon_test_db',
  connectionName = 'Neon Test DB',
}) => {
  const [selectedPreset, setSelectedPreset] = useState<PresetQueryKey>('purchaseOrders');
  const [customSql, setCustomSql] = useState('');
  const [viewMode, setViewMode] = useState<'PRESET' | 'CUSTOM'>('PRESET');

  const { data, loading, error, runQuery, reset } = useRealDatabaseQuery({
    customUrl,
    connectionId,
    limit: 100,
  });

  const handleRunPreset = async () => {
    reset();
    const sql = PRESET_WORKSPACE_QUERIES[selectedPreset];
    const result = await runQuery(sql.trim());
    if (result) {
      toast.success(`✅ تم جلب ${result.rowCount} سجل من ${result.engine} في ${result.latencyMs}ms`);
    }
  };

  const handleRunCustom = async () => {
    if (!customSql.trim()) {
      toast.error('يرجى كتابة استعلام SQL');
      return;
    }
    reset();
    const result = await runQuery(customSql.trim());
    if (result) {
      toast.success(`✅ تم جلب ${result.rowCount} سجل في ${result.latencyMs}ms`);
    }
  };

  // استخراج أعمدة الجدول من أول سجل
  const columns = data?.rows?.[0] ? Object.keys(data.rows[0]) : [];

  return (
    <div className="space-y-4 text-slate-100" dir="rtl">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xl">🐘</span>
          <div>
            <h3 className="text-sm font-black text-white">بيانات حقيقية مباشرة — {connectionName}</h3>
            <p className="text-[11px] text-slate-400">Read-Only · PostgreSQL Adapter · SSL Enforced</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setViewMode('PRESET')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              viewMode === 'PRESET'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
            }`}
          >
            📋 استعلامات جاهزة
          </button>
          <button
            onClick={() => setViewMode('CUSTOM')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              viewMode === 'CUSTOM'
                ? 'bg-purple-600 text-white border-purple-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
            }`}
          >
            ⌨️ استعلام مخصص
          </button>
        </div>
      </div>

      {/* ── Preset Queries ─────────────────────────────────────── */}
      {viewMode === 'PRESET' && (
        <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
          <label className="text-xs font-bold text-slate-300 block">اختر الاستعلام الجاهز:</label>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PRESET_WORKSPACE_QUERIES) as PresetQueryKey[]).map(key => (
              <button
                key={key}
                onClick={() => setSelectedPreset(key)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  selectedPreset === key
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-900/30'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-300'
                }`}
              >
                {QUERY_LABELS[key]}
              </button>
            ))}
          </div>

          {/* SQL Preview */}
          <div className="bg-slate-950 rounded-xl border border-slate-800 p-3">
            <p className="text-[10px] text-slate-500 mb-1 font-mono uppercase">SQL Preview (Read-Only)</p>
            <pre className="text-[11px] text-emerald-300 font-mono whitespace-pre-wrap leading-relaxed">
              {PRESET_WORKSPACE_QUERIES[selectedPreset].trim()}
            </pre>
          </div>

          <Button
            onClick={handleRunPreset}
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl gap-2 shadow-lg shadow-emerald-900/30"
          >
            {loading ? '⏳ جاري الاستعلام...' : '⚡ تنفيذ الاستعلام وجلب البيانات الحقيقية'}
          </Button>
        </div>
      )}

      {/* ── Custom SQL ─────────────────────────────────────────── */}
      {viewMode === 'CUSTOM' && (
        <div className="p-4 bg-slate-900 rounded-2xl border border-purple-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-purple-300">استعلام SQL مخصص (SELECT فقط):</label>
            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px]">
              🔒 READ_ONLY ENFORCED
            </Badge>
          </div>
          <textarea
            rows={5}
            value={customSql}
            onChange={(e) => setCustomSql(e.target.value)}
            placeholder="SELECT * FROM purchase_orders WHERE status = 'PENDING' LIMIT 20"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-emerald-300 font-mono focus:outline-none focus:border-purple-500 resize-none"
            dir="ltr"
          />
          <Button
            onClick={handleRunCustom}
            disabled={loading || !customSql.trim()}
            className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl gap-2"
          >
            {loading ? '⏳ جاري الاستعلام...' : '⚡ تنفيذ الاستعلام المخصص'}
          </Button>
        </div>
      )}

      {/* ── Error Banner ──────────────────────────────────────── */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-xs text-red-300 flex items-start gap-3">
          <span className="text-red-400 text-base shrink-0">⚠️</span>
          <div>
            <p className="font-bold text-red-300 mb-1">خطأ في الاتصال أو تنفيذ الاستعلام:</p>
            <p className="font-mono">{error}</p>
            <p className="text-[10px] text-slate-500 mt-2">
              تحقق من صحة DSN في .env.local أو اختبر الاتصال من Developer Workspace أولاً.
            </p>
          </div>
        </div>
      )}

      {/* ── Results Table ─────────────────────────────────────── */}
      {data && data.success && (
        <div className="space-y-3">
          {/* Stats Bar */}
          <div className="flex items-center justify-between p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs">
            <div className="flex items-center gap-3">
              <span className="text-emerald-400 font-bold">🟢 {data.rowCount} سجل حقيقي</span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-400 font-mono">{data.engine}</span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-400 font-mono">{data.latencyMs}ms</span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-500 font-mono text-[10px]">{data.maskedDsn}</span>
            </div>
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
              LIVE DATA
            </Badge>
          </div>

          {/* Table */}
          {columns.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-slate-800">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800">
                    {columns.map(col => (
                      <th
                        key={col}
                        className="px-3 py-2.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, i) => (
                    <tr
                      key={i}
                      className={`border-b border-slate-900 transition-colors ${
                        i % 2 === 0 ? 'bg-slate-950' : 'bg-slate-950/50'
                      } hover:bg-slate-900`}
                    >
                      {columns.map(col => (
                        <td
                          key={col}
                          className="px-3 py-2 text-slate-300 font-mono whitespace-nowrap max-w-[200px] truncate"
                        >
                          {row[col] === null || row[col] === undefined
                            ? <span className="text-slate-600 italic">null</span>
                            : String(row[col])
                          }
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.rowCount === 0 && (
            <div className="p-6 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800 text-xs">
              ✨ الاستعلام نجح لكن لا توجد بيانات — الجداول فارغة أو الشرط لم يطابق أي سجل.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
