'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import {
  TrendingUp, ShieldCheck, AlertTriangle, XOctagon,
  FileText, Layers, Zap, Activity,
} from 'lucide-react';

interface AnalyticsProps {
  agentKey: string;
  documents: {
    id: string;
    title: string;
    file_type: string;
    is_active: boolean;
    conflict_status: string;
    updated_at: string;
  }[];
  ragThreshold: number;
  conflicts: { severity: string }[];
}

const PIE_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

export function KnowledgeAnalyticsDashboard({
  agentKey,
  documents,
  ragThreshold,
  conflicts,
}: AnalyticsProps) {
  const totalDocs   = documents.length;
  const activeDocs  = documents.filter((d) => d.is_active).length;
  const frozenDocs  = totalDocs - activeDocs;
  const cleanDocs   = documents.filter((d) => d.conflict_status === 'clean').length;
  const warningDocs = documents.filter((d) => d.conflict_status === 'warning').length;
  const blockedDocs = documents.filter((d) => d.conflict_status === 'blocked').length;
  const healthScore = totalDocs === 0 ? 100 : Math.round((cleanDocs / totalDocs) * 100);
  const blockedConflicts = conflicts.filter((c) => c.severity === 'blocked').length;
  const warningConflicts = conflicts.filter((c) => c.severity === 'warning').length;

  // بيانات مخطط توزيع صيغ الملفات
  const formatCounts: Record<string, number> = {};
  documents.forEach((d) => {
    formatCounts[d.file_type] = (formatCounts[d.file_type] || 0) + 1;
  });
  const formatChartData = Object.entries(formatCounts).map(([name, value]) => ({ name: name.toUpperCase(), value }));

  // بيانات مخطط حالة التعارض (Pie)
  const conflictPieData = [
    { name: 'سليم', value: cleanDocs },
    { name: 'تنبيه', value: warningDocs },
    { name: 'محظور', value: blockedDocs },
  ].filter((d) => d.value > 0);

  const metricCards = [
    {
      label: 'إجمالي مستندات 768D',
      value: totalDocs,
      icon: <Layers className="w-5 h-5 text-teal-600" />,
      sub: `${activeDocs} نشط · ${frozenDocs} مجمد`,
      bg: 'bg-teal-50 border-teal-200',
      valueColor: 'text-teal-700',
    },
    {
      label: 'معدل سلامة المعرفة',
      value: `${healthScore}%`,
      icon: <ShieldCheck className="w-5 h-5 text-emerald-600" />,
      sub: `${cleanDocs} مستند سليم من ${totalDocs}`,
      bg: healthScore >= 80 ? 'bg-emerald-50 border-emerald-200' : healthScore >= 50 ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200',
      valueColor: healthScore >= 80 ? 'text-emerald-700' : healthScore >= 50 ? 'text-amber-700' : 'text-red-700',
    },
    {
      label: 'عتبة RAG الحالية',
      value: `${(ragThreshold * 100).toFixed(0)}%`,
      icon: <Activity className="w-5 h-5 text-purple-600" />,
      sub: ragThreshold >= 0.7 ? 'دقة عالية — صارمة' : ragThreshold >= 0.55 ? 'متوازنة — موصى بها' : 'تساهلية — انتبه',
      bg: 'bg-purple-50 border-purple-200',
      valueColor: 'text-purple-700',
    },
    {
      label: 'تعارضات نشطة',
      value: conflicts.length,
      icon:
        blockedConflicts > 0 ? (
          <XOctagon className="w-5 h-5 text-red-600" />
        ) : warningConflicts > 0 ? (
          <AlertTriangle className="w-5 h-5 text-amber-500" />
        ) : (
          <Zap className="w-5 h-5 text-emerald-600" />
        ),
      sub:
        conflicts.length === 0
          ? 'لا توجد تعارضات — المعرفة نظيفة ✅'
          : `${blockedConflicts} محظور · ${warningConflicts} تنبيه`,
      bg:
        blockedConflicts > 0
          ? 'bg-red-50 border-red-200'
          : warningConflicts > 0
          ? 'bg-amber-50 border-amber-200'
          : 'bg-emerald-50 border-emerald-200',
      valueColor:
        blockedConflicts > 0 ? 'text-red-700' : warningConflicts > 0 ? 'text-amber-700' : 'text-emerald-700',
    },
  ];

  return (
    <div className="space-y-5" dir="rtl">
      {/* ── بطاقات المقاييس الأربع ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metricCards.map((m, i) => (
          <div
            key={i}
            className={`border rounded-xl p-4 space-y-2 ${m.bg} flex flex-col justify-between`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">{m.label}</p>
              {m.icon}
            </div>
            <p className={`text-3xl font-extrabold ${m.valueColor}`}>{m.value}</p>
            <p className="text-[11px] text-slate-500">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* ── المخططات البيانية ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* مخطط توزيع الصيغ */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-600" />
            توزيع المستندات حسب الصيغة
          </p>
          {formatChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={formatChartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ fontSize: 11, borderRadius: 8, borderColor: '#e2e8f0' }}
                  formatter={(v) => [`${v} مستند`, 'العدد']}
                />
                <Bar dataKey="value" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-44 flex items-center justify-center text-slate-400 text-xs">
              لا توجد مستندات مرفوعة بعد
            </div>
          )}
        </div>

        {/* مخطط حالة التعارض (Pie) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            توزيع حالة سلامة المستندات
          </p>
          {conflictPieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie
                  data={conflictPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={65}
                  label={({ name, percent }) =>
                    `${name} ${((percent ?? 0) * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {conflictPieData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ fontSize: 11, borderRadius: 8 }}
                  formatter={(v) => [`${v} مستند`, '']}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-44 flex items-center justify-center text-slate-400 text-xs">
              لا توجد مستندات لتحليلها
            </div>
          )}
        </div>
      </div>

      {/* ── شريط الصحة المعرفية ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-600" />
            مؤشر صحة المعرفة الكلي للوكيل — [{agentKey}]
          </p>
          <span
            className={`text-sm font-extrabold px-3 py-1 rounded-full ${
              healthScore >= 80
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : healthScore >= 50
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {healthScore}%
          </span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-3">
          <div
            className={`h-3 rounded-full transition-all duration-700 ${
              healthScore >= 80
                ? 'bg-emerald-500'
                : healthScore >= 50
                ? 'bg-amber-400'
                : 'bg-red-500'
            }`}
            style={{ width: `${healthScore}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 mt-2">
          <span>0% — خطر</span>
          <span>50% — متوسط</span>
          <span>100% — ممتاز ✅</span>
        </div>
      </div>
    </div>
  );
}
