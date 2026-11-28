/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Question Engine (Batch Questions & Unknown Resolver)
 * 📁 src/core/question/question-engine.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Aggregates ambiguities into a single structured QuestionBatch.
 * Limits rounds to 3 max; after 3 rounds returns REQUIRES_CONFIRMATION or REFUSE.
 */

import { QuestionBatch, SingleQuestion, UserAnswer } from '../mts/contracts';
import { evaluateAuthorityLevel } from '../mts/memory-eligibility';
import { getSessionMemory, saveToSessionMemory } from './session-memory';

export interface QuestionEngineConfig {
  sessionId: string;
  requestId: string;
  userRole?: string;
  isDomainOwner?: boolean;
}

export class QuestionEngine {
  private sessionId: string;
  private requestId: string;
  private userRole: string;
  private isDomainOwner: boolean;

  constructor(config: QuestionEngineConfig) {
    this.sessionId = config.sessionId;
    this.requestId = config.requestId;
    this.userRole = config.userRole || 'employee';
    this.isDomainOwner = !!config.isDomainOwner;
  }

  buildBatchQuestion(unresolvedConcepts: string[], contextAr: string, round: number = 1): QuestionBatch | null {
    if (!unresolvedConcepts || unresolvedConcepts.length === 0) {
      return null;
    }

    const sessionMem = getSessionMemory(this.sessionId);

    // تصفية الأسئلة التي سبق الإجابة عليها في نفس الجلسة
    const filteredConcepts = unresolvedConcepts.filter(c => !sessionMem.has(c));

    if (filteredConcepts.length === 0) {
      return null;
    }

    // إذا تجاوزت الجولات 3 جولات → عدم الاستمرار في التخمين
    if (round > 3) {
      console.warn(`[QuestionEngine] Exceeded max rounds (3). Halting clarification.`);
      return null;
    }

    const questions: SingleQuestion[] = filteredConcepts.map((concept, idx) => ({
      id: `q_${this.requestId}_${idx + 1}`,
      concept,
      question_ar: `يرجى تحديد المعنى المقصود بـ [${concept}] لتطبيق التقرير بشكل صحيح:`,
      impact: idx === 0 ? 'BLOCKING' : 'HIGH',
      options: [
        `الموظفون النشطون فقط (ACTIVE)`,
        `جميع الموظفين بما فيهم المستقيلون`,
        `الموظفون المتواجدون على رأس العمل اليوم`
      ],
      affects_tables: ['hr_employee_master', 'hr_attendance']
    }));

    return {
      batch_id: `batch_${Date.now()}`,
      session_id: this.sessionId,
      request_id: this.requestId,
      questions,
      round,
      context_ar: contextAr || 'وجد النظام نقاط دلالية غير محسومة تتطلب تأكيدك المباشر:',
      created_at: new Date().toISOString()
    };
  }

  processUserAnswer(userAnswer: UserAnswer): { savedInSession: boolean; memoryEligibility: string } {
    const authEval = evaluateAuthorityLevel(this.userRole, this.isDomainOwner);

    // 1. حفظ في ذاكرة الجلسة دائماً للتأثير اللحظي (Runtime Effect)
    saveToSessionMemory(userAnswer.batch_id, userAnswer.question_id, userAnswer.answer);

    // 2. تقييم هل تصلح للذاكرة المؤسسية الدائمة (Company Semantic Memory)
    return {
      savedInSession: true,
      memoryEligibility: authEval.description_ar
    };
  }
}
