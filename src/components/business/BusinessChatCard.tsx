'use client';

/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 BusinessChatCard (P8 — Strict Typed Rebuild)
 * 📁 src/components/business/BusinessChatCard.tsx
 *
 * يستورد DecisionTrace مباشرة من contracts.ts — لا any — لا تعريف موازٍ.
 * ═══════════════════════════════════════════════════════════════════
 */

import React, { useState } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { DecisionTrace } from '@/core/mts/contracts';
import { DecisionTraceModal } from './DecisionTraceModal';
import {
  buildDecisionTraceViewModel,
  type DecisionTraceViewModel,
} from '@/core/mts/ui-contracts';
import {
  UI_STATE_LABELS,
  type UIState,
} from '@/core/mts/ui-state-machine';

export interface BusinessChatCardProps {
  /** DecisionTrace المجمد — من contracts.ts — لا any */
  trace: DecisionTrace | null;
  /** حالة الواجهة الحالية — من State Machine */
  uiState: UIState;
  /** callback عند ضغط "تنفيذ" */
  onExecute?: () => void;
  /** callback عند ضغط "إعادة" */
  onReset?: () => void;
}

export function BusinessChatCard({
  trace,
  uiState,
  onExecute,
  onReset,
}: BusinessChatCardProps) {
  const [showTraceModal, setShowTraceModal] = useState(false);

  const stateConfig = UI_STATE_LABELS[uiState] ?? UI_STATE_LABELS['EMPTY'];
  const vm: DecisionTraceViewModel | null = trace
    ? buildDecisionTraceViewModel(trace)
    : null;

  return (
    <>
      <Card
        dir="rtl"
        className="bg-slate-900/90 border-slate-800 text-slate-100 shadow-xl max-w-2xl w-full"
      >
        {/* ── Header ─────────────────────────────────────────────── */}
        <CardHeader className="flex flex-row items-start justify-between pb-3 gap-4">
          <div className="space-y-1 flex-1">
            <CardTitle className="text-lg font-semibold text-emerald-400 flex items-center gap-2">
              🎯 {vm?.intentTitle ?? stateConfig.label}
            </CardTitle>
            <p className="text-sm text-slate-400">
              {vm?.intentDescription ?? stateConfig.description}
            </p>
          </div>
          <UIStateBadge uiState={uiState} decision={trace?.decision} />
        </CardHeader>

        {/* ── Content ────────────────────────────────────────────── */}
        <CardContent className="space-y-3 pt-1 text-sm">

          {/* مصدر البيانات */}
          {vm && (
            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-2">
              <div className="flex items-start gap-2 text-xs text-slate-400">
                <span className="shrink-0">📊 المعنى التجاري:</span>
                <span className="text-slate-200">{vm.intentDescription}</span>
              </div>
              <div className="flex items-start gap-2 text-xs text-slate-400">
                <span className="shrink-0">🗄 المصدر:</span>
                <Badge
                  variant="outline"
                  className="border-slate-700 text-slate-300 text-xs font-normal"
                >
                  {vm.dataSourceLabel}
                </Badge>
              </div>
              {vm.periodDisplay && (
                <div className="flex items-start gap-2 text-xs text-slate-400">
                  <span className="shrink-0">🗓 الفترة:</span>
                  <span className="text-slate-200 font-mono">{vm.periodDisplay}</span>
                </div>
              )}
              {vm.evidenceSummary.totalCount > 0 && (
                <div className="flex items-start gap-2 text-xs text-slate-400">
                  <span className="shrink-0">📋 الأدلة:</span>
                  <span
                    className={
                      vm.evidenceSummary.contradictingCount > 0
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }
                  >
                    {vm.evidenceSummary.businessLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Loader */}
          {stateConfig.showLoader && (
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <span className="animate-pulse">⏳</span>
              <span>{stateConfig.description}</span>
            </div>
          )}

          {/* حالة BLOCKED — سبب الرفض بلغة أعمال */}
          {uiState === 'BLOCKED' && vm && (
            <div className="p-3 rounded-md bg-rose-950/40 border border-rose-800/40">
              <p className="text-xs text-rose-400 font-medium mb-1">سبب الرفض:</p>
              <p className="text-sm text-rose-300">{vm.governanceReason}</p>
            </div>
          )}

          {/* حالة SUCCEEDED — عدد النتائج */}
          {uiState === 'SUCCEEDED' && vm && vm.resultCount !== null && (
            <div className="p-3 rounded-md bg-emerald-950/30 border border-emerald-800/30">
              <p className="text-sm text-emerald-300">
                ✅ تم استرداد{' '}
                <span className="font-bold text-emerald-400">{vm.resultCount}</span>{' '}
                {vm.resultCount === 1 ? 'سجل' : 'سجلات'} بنجاح
              </p>
            </div>
          )}

          {/* حالة STALE / SCHEMA_CHANGED / SEMANTIC_CHANGED */}
          {(uiState === 'STALE' ||
            uiState === 'SCHEMA_CHANGED' ||
            uiState === 'SEMANTIC_CHANGED') && (
            <div className="p-3 rounded-md bg-amber-950/30 border border-amber-800/30">
              <p className="text-sm text-amber-300">⚠️ {stateConfig.description}</p>
            </div>
          )}
        </CardContent>

        {/* ── Footer ─────────────────────────────────────────────── */}
        <CardFooter className="flex items-center justify-between pt-4 border-t border-slate-800/60">
          <div className="flex items-center gap-2">
            {/* زر "لماذا؟" — متاح فقط إذا كان هناك trace */}
            {trace && (
              <Button
                variant="outline"
                size="sm"
                className="border-slate-700 hover:bg-slate-800 text-slate-300 text-xs"
                onClick={() => setShowTraceModal(true)}
              >
                لماذا؟ 🔍
              </Button>
            )}

            {/* زر إعادة */}
            {onReset && (
              <Button
                variant="ghost"
                size="sm"
                className="text-slate-500 hover:text-slate-300 text-xs"
                onClick={onReset}
              >
                إعادة
              </Button>
            )}
          </div>

          {/* زر "تنفيذ" — فقط عند READY */}
          {uiState === 'READY' && onExecute && (
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-md font-medium"
              onClick={onExecute}
            >
              تنفيذ 🚀
            </Button>
          )}
        </CardFooter>
      </Card>

      {/* ── Decision Trace Modal ──────────────────────────────────── */}
      {showTraceModal && (
        <DecisionTraceModal
          trace={trace}
          onClose={() => setShowTraceModal(false)}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────
// UIStateBadge — يُعرض قرار الحوكمة + حالة الواجهة معاً
// ─────────────────────────────────────────────────────────────────

function UIStateBadge({
  uiState,
  decision,
}: {
  uiState: UIState;
  decision?: string;
}) {
  if (uiState === 'READY' || decision === 'ALLOW') {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shrink-0">
        جاهز للتنفيذ 🟢
      </Badge>
    );
  }
  if (uiState === 'REQUIRES_CONFIRMATION' || decision === 'ASK') {
    return (
      <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 shrink-0">
        يتطلب توضيحاً ❓
      </Badge>
    );
  }
  if (uiState === 'BLOCKED' || decision === 'REFUSE') {
    return (
      <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20 shrink-0">
        تم الرفض ⛔
      </Badge>
    );
  }
  if (uiState === 'RUNNING' || uiState === 'DISCOVERING' || uiState === 'VALIDATING') {
    return (
      <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 shrink-0 animate-pulse">
        جارٍ المعالجة ⏳
      </Badge>
    );
  }
  if (uiState === 'SUCCEEDED') {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shrink-0">
        مكتمل ✅
      </Badge>
    );
  }
  if (
    uiState === 'STALE' ||
    uiState === 'SCHEMA_CHANGED' ||
    uiState === 'SEMANTIC_CHANGED'
  ) {
    return (
      <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 shrink-0">
        يحتاج مراجعة ⚠️
      </Badge>
    );
  }
  return null;
}
