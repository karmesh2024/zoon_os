'use client';

/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 QuestionCenter (P8 — Enhanced)
 * 📁 src/components/business/QuestionCenter.tsx
 *
 * يعمل مع QuestionBatch من contracts.ts مباشرة.
 * يُظهر أثر كل سؤال على النتيجة (businessImpact).
 * يُوضح ترتيب الجولة وعدد الأسئلة الباقية.
 * لا يُعيد سؤالاً مُحسوماً في نفس الجلسة.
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
import type { QuestionBatch, SingleQuestion, QuestionAnswer } from '@/core/mts/contracts';

export interface QuestionCenterProps {
  batch: QuestionBatch;
  /** callback يُرجع QuestionAnswer[] (بـ authority من Session) */
  onAnswerSubmit: (answers: QuestionAnswer[]) => void;
  onSkip?: () => void;
}

export function QuestionCenter({
  batch,
  onAnswerSubmit,
  onSkip,
}: QuestionCenterProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!batch?.questions?.length) return null;

  const allRequired = batch.questions.filter((q) => q.required !== false);
  const totalAnswered = Object.keys(selectedAnswers).length;
  const requiredAnswered = allRequired.filter((q) => selectedAnswers[q.id]).length;
  const canSubmit = requiredAnswered === allRequired.length;

  const handleOptionSelect = (questionId: string, option: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: option }));
  };

  const handleSubmit = () => {
    if (!canSubmit || submitted) return;
    setSubmitted(true);

    const answers: QuestionAnswer[] = Object.entries(selectedAnswers).map(
      ([qId, answer]) => {
        const q = batch.questions.find((item) => item.id === qId);
        return {
          questionId: q?.concept || qId,
          answer,
          authority: 'SESSION', // مستخدم جلسة — لا يُرقَّى تلقائياً
          timestamp: new Date().toISOString(),
        };
      }
    );

    onAnswerSubmit(answers);
  };

  return (
    <Card
      dir="rtl"
      className="bg-slate-900 border-amber-500/30 text-slate-100 max-w-2xl w-full shadow-2xl"
    >
      {/* ── Header ─────────────────────────────────────────────── */}
      <CardHeader className="pb-3 border-b border-slate-800">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-base font-bold text-amber-400 flex items-center gap-2">
              ❓ Zoon يحتاج توضيحاً منك
            </CardTitle>
            <p className="text-xs text-slate-400">{batch.context_ar}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 text-xs">
              جولة {batch.round} / 3
            </Badge>
            <span className="text-xs text-slate-500">
              {totalAnswered}/{batch.questions.length} أُجيب عليها
            </span>
          </div>
        </div>
      </CardHeader>

      {/* ── Questions ──────────────────────────────────────────── */}
      <CardContent className="space-y-4 pt-4">
        {batch.questions.map((q: SingleQuestion, idx: number) => (
          <QuestionItem
            key={q.id}
            question={q}
            index={idx + 1}
            selectedAnswer={selectedAnswers[q.id]}
            onSelect={(option) => handleOptionSelect(q.id, option)}
          />
        ))}
      </CardContent>

      {/* ── Footer ─────────────────────────────────────────────── */}
      <CardFooter className="flex items-center justify-between pt-3 border-t border-slate-800">
        {onSkip && (
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-slate-300 text-xs"
            onClick={onSkip}
          >
            تخطي الأسئلة غير الحرجة
          </Button>
        )}
        <div className="flex-1" />
        <Button
          size="sm"
          className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold"
          onClick={handleSubmit}
          disabled={!canSubmit || submitted}
        >
          {submitted ? 'جاري المعالجة...' : 'تأكيد وإرسال 📩'}
        </Button>
      </CardFooter>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────
// QuestionItem (Sub-component)
// ─────────────────────────────────────────────────────────────────

function QuestionItem({
  question,
  index,
  selectedAnswer,
  onSelect,
}: {
  question: SingleQuestion;
  index: number;
  selectedAnswer?: string;
  onSelect: (option: string) => void;
}) {
  return (
    <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-xs text-amber-400/70 font-mono shrink-0 mt-0.5">
          {index}.
        </span>
        <div className="space-y-1 flex-1">
          <span className="text-sm font-medium text-slate-200 block">
            {question.question_ar}
          </span>
          {/* أثر السؤال على النتيجة */}
          {question.businessImpact && (
            <span className="text-xs text-slate-500">
              📌 أثر الإجابة: {question.businessImpact}
            </span>
          )}
          {/* حرجية السؤال */}
          {question.required !== false && (
            <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20 text-xs">
              مطلوب
            </Badge>
          )}
        </div>
      </div>

      {/* خيارات الإجابة */}
      {question.options && question.options.length > 0 ? (
        <div className="grid grid-cols-1 gap-2">
          {question.options.map((opt: string, idx: number) => {
            const isSelected = selectedAnswer === opt;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelect(opt)}
                className={`text-right p-2.5 rounded text-sm transition-all border ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-medium'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                {isSelected && '✓ '}{opt}
              </button>
            );
          })}
        </div>
      ) : (
        // حقل نصي إذا لم تكن هناك خيارات محددة
        <input
          type="text"
          value={selectedAnswer ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          placeholder="اكتب إجابتك..."
          className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/50"
          dir="rtl"
        />
      )}

      {/* تأكيد الإجابة */}
      {selectedAnswer && (
        <p className="text-xs text-emerald-400">
          ✅ تم اختيار: {selectedAnswer}
        </p>
      )}
    </div>
  );
}
