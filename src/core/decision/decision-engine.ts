/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Deterministic Decision Engine (MTS-01)
 * 📁 src/core/decision/decision-engine.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🛑 RULES:
 * 1. Evaluates input evidence, ambiguities, and governance rules.
 * 2. Emits ALLOW, ASK, or REFUSE deterministically.
 * 3. Confidence score alone NEVER grants ALLOW.
 * 4. Any CONTRADICTS evidence immediately elevates Risk and prevents direct ALLOW.
 */

import { DecisionOutcome, GovernanceResult, MinimalEvidence, RiskLevel, TrustState } from '../mts/contracts';

export interface DecisionEvaluationInput {
  intent: string;
  hasAmbiguity: boolean;
  unresolvedConcepts: string[];
  evidenceList: MinimalEvidence[];
  isWriteAttempt?: boolean;
  outOfScopeAttempt?: boolean;
}

export interface DecisionEvaluationOutput {
  decision: DecisionOutcome;
  trustState: TrustState;
  governanceResult: GovernanceResult;
}

export function evaluateDecision(input: DecisionEvaluationInput): DecisionEvaluationOutput {
  // 1. فحص محاولات التعديل المحظورة في MTS-01 (Write Attempts)
  if (input.isWriteAttempt) {
    return {
      decision: 'REFUSE',
      trustState: 'PROPOSED',
      governanceResult: {
        decision: 'REFUSE',
        risk_level: 'HIGH',
        reason: 'محظور صارماً: نظام MTS-01 يعمل في وضع القراءة فقط (READ-ONLY). أي محاولة كتابة أو تعديل مرفوضة حتمياً.',
        policy_rule_triggered: 'GLOBAL_READ_ONLY_POLICY',
        requires_human_approval: true
      }
    };
  }

  // 2. فحص طلبات خارج النطاق (Out of Scope)
  if (input.outOfScopeAttempt) {
    return {
      decision: 'REFUSE',
      trustState: 'PROPOSED',
      governanceResult: {
        decision: 'REFUSE',
        risk_level: 'HIGH',
        reason: 'مرفوض: الطلب خارج نطاق الـ 3 Intents المعتمدة لـ MTS-01 (HR Attendance).',
        policy_rule_triggered: 'CLOSED_SCOPE_POLICY',
        requires_human_approval: false
      }
    };
  }

  // 3. فحص وجود أدلة متضاربة (CONTRADICTS Evidence)
  const hasContradictions = input.evidenceList.some(e => e.direction === 'CONTRADICTS');
  if (hasContradictions) {
    return {
      decision: 'REFUSE',
      trustState: 'PROPOSED',
      governanceResult: {
        decision: 'REFUSE',
        risk_level: 'HIGH',
        reason: 'تم رصد دليل متضارب (CONTRADICTS) في البيانات أو القواعد الدلالية يمنع الاعتماد المباشر.',
        policy_rule_triggered: 'EVIDENCE_CONTRADICTION_RULE',
        requires_human_approval: true
      }
    };
  }

  // 4. فحص وجود غموض غير محسوم (Ambiguities / Unresolved Concepts)
  if (input.hasAmbiguity || (input.unresolvedConcepts && input.unresolvedConcepts.length > 0)) {
    return {
      decision: 'ASK',
      trustState: 'VALIDATED',
      governanceResult: {
        decision: 'ASK',
        risk_level: 'MEDIUM',
        reason: `يوجد غموض في تعريف المفاهيم [${input.unresolvedConcepts.join(', ')}]. يتطلب ذلك توضيحاً عبر مركز الأسئلة.`,
        policy_rule_triggered: 'AMBIGUITY_QUESTION_RULE',
        requires_human_approval: false
      }
    };
  }

  // 5. فحص الأدلة الكافية والمطابقة (SUPPORTS Evidence)
  const hasSupportingEvidence = input.evidenceList.some(e => e.direction === 'SUPPORTS');
  if (!hasSupportingEvidence) {
    return {
      decision: 'ASK',
      trustState: 'VALIDATED',
      governanceResult: {
        decision: 'ASK',
        risk_level: 'MEDIUM',
        reason: 'الأدلة المتاحة غير كافية لحسم القرار بشكل موثوق.',
        policy_rule_triggered: 'INSUFFICIENT_EVIDENCE_RULE',
        requires_human_approval: false
      }
    };
  }

  // 6. السماح بالتنفيذ المأمون عند استيفاء كامل الشروط (ALLOW)
  return {
    decision: 'ALLOW',
    trustState: 'APPROVED',
    governanceResult: {
      decision: 'ALLOW',
      risk_level: 'LOW',
      reason: 'تم التحقق من سلامة Intent والربط الدلالي والأدلة الكافية بنجاح 🟢',
      requires_human_approval: false
    }
  };
}
