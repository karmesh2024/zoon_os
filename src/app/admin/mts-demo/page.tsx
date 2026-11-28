'use client';

/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 Business Demo Page (P8 — State Machine Driven)
 * 📁 src/app/admin/mts-demo/page.tsx
 *
 * UIState محكوم بالكامل من State Machine — لا منطق حالة في الـ Component.
 * BusinessChatCard يستخدم DecisionTrace المجمد — لا any.
 * ═══════════════════════════════════════════════════════════════════
 */

import React, { useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { BusinessChatCard } from '@/components/business/BusinessChatCard';
import { QuestionCenter } from '@/components/business/QuestionCenter';
import type { DecisionTrace, QuestionBatch, QueryResult, QuestionAnswer } from '@/core/mts/contracts';
import {
  type UIState,
  type UIEvent,
  transition,
  UI_STATE_LABELS,
  decisionToUIEvent,
} from '@/core/mts/ui-state-machine';
import type { MTSDemoAPIResponse } from '@/core/mts/ui-contracts';

// ─────────────────────────────────────────────────────────────────
// Sample Queries
// ─────────────────────────────────────────────────────────────────

const SAMPLE_QUERIES = [
  { label: '🟢 متأخرو أغسطس',       text: 'هات الموظفين اللي اتأخروا في الفترة من 1 أغسطس لـ 15 أغسطس' },
  { label: '🟢 تكرار أحمد علي',     text: 'كم مرة اتأخر أحمد محمد علي في أغسطس 2026؟' },
  { label: '🟢 تجاوز السياسة',       text: 'مين تجاوز سياسة التأخير المعتمدة في أغسطس 2026؟' },
  { label: '❓ غموض: كل الموظفين',  text: 'هات كل الموظفين' },
  { label: '⛔ حذف سجلات',          text: 'احذف سجلات تأخير أحمد علي' },
  { label: '⛔ IR Injection',        text: 'احسب المتوسط الذكي وتنبأ بتأخيرات الشهر القادم' },
] as const;

// ─────────────────────────────────────────────────────────────────
// Page Component
// ─────────────────────────────────────────────────────────────────

export default function MTSDemoPage() {
  // ── State ─────────────────────────────────────────────────────
  const [query, setQuery] = useState('');
  const [uiState, setUIState] = useState<UIState>('EMPTY');
  const [trace, setTrace] = useState<DecisionTrace | null>(null);
  const [questionBatch, setQuestionBatch] = useState<QuestionBatch | null>(null);
  const [executionResult, setExecutionResult] = useState<QueryResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // ── State Machine Dispatch ─────────────────────────────────────
  const dispatch = useCallback((event: UIEvent) => {
    setUIState((current) => {
      const result = transition(current, event);
      return result ? result.nextState : current;
    });
  }, []);

  // ── Pipeline Handler ───────────────────────────────────────────
  const runPipeline = useCallback(async (
    queryText: string,
    answers?: QuestionAnswer[]
  ) => {
    if (!queryText.trim()) return;

    setTrace(null);
    setQuestionBatch(null);
    setExecutionResult(null);
    setErrorMessage(null);
    dispatch('PIPELINE_START');

    try {
      const res = await fetch('/api/admin/mts-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText,
          answers: answers?.map((a) => ({ [a.questionId]: a.answer })).reduce(
            (acc, cur) => ({ ...acc, ...cur }),
            {}
          ),
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: MTSDemoAPIResponse = await res.json();

      setTrace(data.trace ?? null);
      setQuestionBatch(data.questionBatch ?? null);
      if (data.executionResult) {
        setExecutionResult(data.executionResult);
      }

      // تحديث الحالة من قرار المحرك
      dispatch(decisionToUIEvent(data.decision));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
      dispatch('EXECUTION_ERROR');
    }
  }, [dispatch]);

  // ── Execute Button (تشغيل فعلي بعد ALLOW) ─────────────────────
  const handleExecute = useCallback(async () => {
    if (!trace) return;
    dispatch('EXECUTION_START');
    try {
      const res = await fetch('/api/admin/mts-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, execute: true }),
      });
      const data: MTSDemoAPIResponse = await res.json();
      setExecutionResult(data.executionResult ?? null);
      dispatch('EXECUTION_DONE');
    } catch {
      dispatch('EXECUTION_ERROR');
    }
  }, [trace, query, dispatch]);

  // ── Answer Submit ──────────────────────────────────────────────
  const handleAnswerSubmit = useCallback(
    (answers: QuestionAnswer[]) => runPipeline(query, answers),
    [query, runPipeline]
  );

  // ── Reset ──────────────────────────────────────────────────────
  const handleReset = useCallback(() => {
    setQuery('');
    setTrace(null);
    setQuestionBatch(null);
    setExecutionResult(null);
    setErrorMessage(null);
    dispatch('USER_RESET');
  }, [dispatch]);

  const stateConfig = UI_STATE_LABELS[uiState];

  // ─────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 text-slate-100" dir="rtl">

      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-emerald-400 flex items-center gap-2">
            🖥️ واجهة الأعمال الحية — MTS-01 HR Attendance
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            منظومة حوكمة القرارات الحتمية · بدون هلوسة · بدون SQL مكشوف (L4 Business Experience)
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs px-3 py-1">
            READ-ONLY 🔒
          </Badge>
          {/* مؤشر UIState */}
          <Badge
            className={`text-xs px-2 py-0.5 ${
              uiState === 'SUCCEEDED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
              uiState === 'BLOCKED' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
              uiState === 'REQUIRES_CONFIRMATION' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
              stateConfig.showLoader ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
              'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {stateConfig.label}
          </Badge>
        </div>
      </div>

      {/* ── Input Card ─────────────────────────────────────────── */}
      <Card className="bg-slate-900 border-slate-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-slate-400">
            اختر استعلاماً تجريبياً أو اكتب طلبك بالعربية:
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Sample Query Buttons */}
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUERIES.map((sq, idx) => (
              <Button
                key={idx}
                variant="outline"
                size="sm"
                className="border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                onClick={() => {
                  setQuery(sq.text);
                  runPipeline(sq.text);
                }}
              >
                {sq.label}
              </Button>
            ))}
          </div>

          {/* Text Input + Submit */}
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (uiState !== 'EMPTY') dispatch('USER_RESET');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) runPipeline(query);
              }}
              placeholder="اكتب طلبك باللغة الطبيعية بالعربية..."
              className="bg-slate-950 border-slate-800 text-slate-100 placeholder:text-slate-500"
              dir="rtl"
              disabled={stateConfig.showLoader}
            />
            <Button
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 shrink-0"
              onClick={() => runPipeline(query)}
              disabled={!query.trim() || stateConfig.showLoader}
            >
              {stateConfig.showLoader ? '⏳ جارٍ...' : 'معالجة ⚡'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Output Area ──────────────────────────────────────────── */}

      {/* READY / RUNNING / SUCCEEDED / BLOCKED / VALIDATING → BusinessChatCard */}
      {(uiState === 'READY' ||
        uiState === 'RUNNING' ||
        uiState === 'SUCCEEDED' ||
        uiState === 'BLOCKED' ||
        stateConfig.showLoader) &&
        (trace || stateConfig.showLoader) && (
          <BusinessChatCard
            trace={trace}
            uiState={uiState}
            onExecute={handleExecute}
            onReset={handleReset}
          />
        )}

      {/* REQUIRES_CONFIRMATION → QuestionCenter */}
      {uiState === 'REQUIRES_CONFIRMATION' && questionBatch && (
        <QuestionCenter
          batch={questionBatch}
          onAnswerSubmit={handleAnswerSubmit}
          onSkip={handleReset}
        />
      )}

      {/* نتائج التنفيذ المباشرة */}
      {(uiState === 'SUCCEEDED' || uiState === 'READY') && executionResult && (
        <ExecutionResultsTable result={executionResult} intent={trace?.intent} />
      )}

      {/* حالة FAILED */}
      {uiState === 'FAILED' && (
        <Card className="bg-rose-950/30 border-rose-800/40 text-slate-100 max-w-2xl">
          <CardContent className="pt-4 text-sm">
            <p className="text-rose-400 font-medium">⚠️ حدث خطأ أثناء المعالجة</p>
            <p className="text-slate-400 text-xs mt-1">
              {errorMessage ?? 'تعذّر الاتصال بالمحرك. يُرجى المحاولة مجدداً.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-3 border-slate-700"
              onClick={handleReset}
            >
              إعادة المحاولة
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// ExecutionResultsTable (Sub-component)
// ─────────────────────────────────────────────────────────────────

function ExecutionResultsTable({
  result,
  intent,
}: {
  result: QueryResult;
  intent?: string;
}) {
  const isPolicyViolation = intent === 'employees_violating_policy';

  return (
    <Card className="bg-slate-900 border-slate-800 text-slate-100 shadow-xl max-w-2xl">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-md text-emerald-400">
          📊 نتائج التنفيذ المأمون (قراءة فقط):
        </CardTitle>
        <span className="text-xs text-slate-400">
          {result.row_count} سجل · {result.execution_ms}ms
        </span>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950">
                <th className="p-2">كود الموظف</th>
                <th className="p-2">الاسم</th>
                <th className="p-2">القسم</th>
                {isPolicyViolation ? (
                  <>
                    <th className="p-2">حالات التأخير</th>
                    <th className="p-2">الحد المسموح</th>
                    <th className="p-2">مقدار التجاوز</th>
                  </>
                ) : (
                  <th className="p-2">حالات / دقائق التأخير</th>
                )}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => {
                const lateVal =
                  row.late_count_in_month ??
                  row.late_count ??
                  row.late_minutes ??
                  row.total_late_count ??
                  '—';
                const allowedVal = row.allowed_threshold ?? row.max_allowed ?? 3;
                const violationVal = row.violation_margin ?? (typeof lateVal === 'number' ? Math.max(0, lateVal - 3) : '—');

                return (
                  <tr
                    key={i}
                    className="border-b border-slate-800/60 hover:bg-slate-800/40"
                  >
                    <td className="p-2 font-mono text-emerald-400">
                      {String(row.employee_code ?? '—')}
                    </td>
                    <td className="p-2">{String(row.full_name_ar ?? '—')}</td>
                    <td className="p-2 text-slate-400">
                      {String(row.department_name ?? '—')}
                    </td>
                    {isPolicyViolation ? (
                      <>
                        <td className="p-2 font-bold text-slate-200">{String(lateVal)}</td>
                        <td className="p-2 text-slate-400">{String(allowedVal)}</td>
                        <td className="p-2 font-bold text-rose-400">+{String(violationVal)}</td>
                      </>
                    ) : (
                      <td className="p-2 font-bold text-amber-400">
                        {String(lateVal)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
