'use client';

/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 DecisionTraceModal (P8 — Rebuild)
 * 📁 src/components/business/DecisionTraceModal.tsx
 *
 * طبقتان بصريتان:
 * 1. Business View — افتراضي — بلغة أعمال واضحة
 * 2. Technical Details — قابلة للتوسيع — للمختص المصرح له
 * ═══════════════════════════════════════════════════════════════════
 */

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DecisionTrace } from '@/core/mts/contracts';
import {
  buildDecisionTraceViewModel,
  type DecisionTraceViewModel,
} from '@/core/mts/ui-contracts';

export interface DecisionTraceModalProps {
  trace: DecisionTrace | null;
  onClose: () => void;
}

export function DecisionTraceModal({ trace, onClose }: DecisionTraceModalProps) {
  const [showTechnical, setShowTechnical] = useState(false);

  if (!trace) return null;

  const vm: DecisionTraceViewModel = buildDecisionTraceViewModel(trace);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent
        dir="rtl"
        className="max-w-2xl bg-slate-900 border-slate-800 text-slate-100 max-h-[85vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-emerald-400 flex items-center gap-2">
            📜 لماذا اتخذ Zoon هذا القرار؟
          </DialogTitle>
          <p className="text-xs text-slate-500">
            معرف التتبع: {trace.trace_id ?? 'TRC-MTS-01'}
          </p>
        </DialogHeader>

        {/* ── Business View ──────────────────────────────────────── */}
        <div className="space-y-3 mt-3 text-sm">

          {/* 1. الطلب الأصلي */}
          <TraceRow
            icon="📝"
            label="طلبك"
            content={<p className="text-slate-200 font-medium">{vm.rawInput}</p>}
          />

          {/* 2. ما فهمناه */}
          <TraceRow
            icon="🎯"
            label="ما فهمناه"
            content={
              <div className="space-y-1">
                <p className="text-slate-200 font-medium">{vm.intentTitle}</p>
                <p className="text-slate-400 text-xs">{vm.intentDescription}</p>
              </div>
            }
          />

          {/* 3. الفترة الزمنية */}
          {vm.periodDisplay && (
            <TraceRow
              icon="🗓"
              label="الفترة الزمنية"
              content={
                <div className="space-y-1">
                  <p className="text-slate-200 font-medium font-mono">{vm.periodDisplay}</p>
                  <p className="text-xs text-emerald-400/70">{vm.periodResolutionNote}</p>
                </div>
              }
            />
          )}

          {/* 4. مصدر البيانات */}
          <TraceRow
            icon="🗄"
            label="مصدر البيانات"
            content={<p className="text-slate-300">{vm.dataSourceLabel}</p>}
          />

          {/* 5. الأدلة */}
          <TraceRow
            icon="📊"
            label="الأدلة"
            content={
              <div className="space-y-2">
                <p className="text-slate-300 font-medium">{vm.evidenceSummary.businessLabel}</p>
                <div className="space-y-1">
                  {vm.evidenceSummary.businessItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <span>{item.isPositive ? '✅' : '⚠️'}</span>
                      <span className="text-slate-400">{item.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            }
          />

          {/* 6. قرار الحوكمة */}
          <TraceRow
            icon="⚖️"
            label="قرار الحوكمة"
            content={
              <div className="space-y-1">
                <DecisionBadge decision={trace.decision} label={vm.decisionLabel} />
                <p className="text-slate-400 text-xs mt-1">{vm.governanceReason}</p>
              </div>
            }
          />

          {/* 7. النتيجة (إذا اكتمل التنفيذ) */}
          {vm.executionCompleted && (
            <TraceRow
              icon="📈"
              label="النتائج"
              content={
                <p className="text-slate-200">
                  تم استرداد{' '}
                  <span className="font-bold text-emerald-400">{vm.resultCount}</span>{' '}
                  {vm.resultCount === 1 ? 'سجل' : 'سجلات'}
                </p>
              }
            />
          )}
        </div>

        {/* ── Technical Details Toggle ──────────────────────────── */}
        <div className="mt-4 border-t border-slate-800 pt-3">
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-slate-300 text-xs w-full justify-start"
            onClick={() => setShowTechnical((v) => !v)}
          >
            {showTechnical ? '▲' : '▼'} عرض التفاصيل التقنية{' '}
            <span className="mr-1 text-slate-600">(للمختص المصرح له)</span>
          </Button>

          {showTechnical && (
            <div className="mt-3 space-y-2 text-xs font-mono">
              <TechRow label="Intent ID" value={vm._technical.intent} />
              <TechRow label="Business Definition" value={vm._technical.business_definition_id} />
              <TechRow
                label="Temporal Pattern"
                value={`${vm._technical.temporal_rule?.pattern} → ${vm._technical.temporal_rule?.start?.substring(0, 10)} ↔ ${vm._technical.temporal_rule?.end?.substring(0, 10)}`}
              />
              <TechRow
                label="Data Mapping"
                value={JSON.stringify(vm._technical.data_mapping?.field_mappings ?? [], null, 0)}
              />
              {vm._technical.execution_plan?.filters && (
                <TechRow
                  label="SQL Parameters"
                  value={JSON.stringify(
                    Object.fromEntries(
                      Object.entries(vm._technical.execution_plan.filters).filter(
                        ([, v]) => v !== undefined && v !== null
                      )
                    ),
                    null,
                    2
                  )}
                />
              )}
              <TechRow
                label="Evidence Raw"
                value={`${vm._technical.evidence?.length ?? 0} evidence objects`}
              />
              <TechRow
                label="Model Version"
                value={vm._technical.model_version ?? '—'}
              />
              <TechRow
                label="Trace ID"
                value={vm._technical.trace_id}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────
// Sub-components (Internal)
// ─────────────────────────────────────────────────────────────────

function TraceRow({
  icon,
  label,
  content,
}: {
  icon: string;
  label: string;
  content: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 p-3 rounded-md bg-slate-950/70 border border-slate-800/80">
      <div className="text-lg w-6 shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-500 mb-1 font-semibold">{label}</p>
        {content}
      </div>
    </div>
  );
}

function TechRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="p-2 rounded bg-slate-950 border border-slate-800/60">
      <span className="text-slate-500">{label}: </span>
      <span className="text-emerald-400/80 break-all">{value ?? '—'}</span>
    </div>
  );
}

function DecisionBadge({
  decision,
  label,
}: {
  decision: string;
  label: string;
}) {
  if (decision === 'ALLOW') {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
        {label}
      </Badge>
    );
  }
  if (decision === 'ASK') {
    return (
      <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">
        {label}
      </Badge>
    );
  }
  return (
    <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20">
      {label}
    </Badge>
  );
}
