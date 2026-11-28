/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Deterministic Selection Engine
 * File Path: src/core/phase2/deterministic-selector.ts
 *
 * Pure Platform Selector Algorithm (No side effects, no DB queries).
 * Enforces the Constitutional 4-Metric Tie-Break:
 *   Winner = Priority DESC -> Compatible Version DESC -> Lexical Identity ASC -> Agent Registration ID ASC
 */

import { EligibleAgentCandidate } from './agent-registry-contracts';
import { AgentSelectionEvidence, CandidateRankingAudit, RejectedCandidateAudit } from './agent-runtime-binding';

export type SemVerPolicy = 'EXACT' | 'MINOR_COMPATIBLE' | 'ANY_RELEASE';

/**
 * دالة مقارنة توافق النسخ الدلالية (SemVer Comparison Pure Function)
 * تُرجع boolean فقط دون رمي Exceptions
 */
export function isVersionCompatible(
  requiredVersion: string,
  candidateVersion: string,
  policy: SemVerPolicy = 'MINOR_COMPATIBLE'
): boolean {
  if (policy === 'ANY_RELEASE') return true;
  if (policy === 'EXACT') return requiredVersion === candidateVersion;

  // فحص توافق Minor / Patch المعياري
  const reqParts = requiredVersion.split('.').map(n => parseInt(n, 10) || 0);
  const candParts = candidateVersion.split('.').map(n => parseInt(n, 10) || 0);

  // اختلاف الإصدار الرئيسي Major Version mismatch -> غير متوافق
  if (reqParts[0] !== candParts[0]) return false;

  // إذا كانت نسخة المرشح أقل من النسخة المطلوبة -> غير متوافق
  if (candParts[1] < reqParts[1]) return false;
  if (candParts[1] === reqParts[1] && candParts[2] < reqParts[2]) return false;

  return true;
}

/**
 * دالة التأكيد الصارم لتوافق النسخ التي ترمي Exception صريح عند الفشل
 */
export function assertVersionCompatible(
  requiredVersion: string,
  candidateVersion: string,
  policy: SemVerPolicy = 'MINOR_COMPATIBLE'
): void {
  if (!isVersionCompatible(requiredVersion, candidateVersion, policy)) {
    throw new Error(
      `VERSION_MISMATCH: Candidate version '${candidateVersion}' does not satisfy required constraint '${requiredVersion}'.`
    );
  }
}

export interface SelectionResult {
  winnerCandidate: EligibleAgentCandidate;
  evidence: AgentSelectionEvidence;
}

/**
 * دالة الاختيار الحتمية الرياضية النظيفة 100% (Pure Deterministic Selector)
 * لا تقرأ قاعدة البيانات، لا تُحدث أعراضاً جانبية، ولا تتأثر بترتيب عناصر المصفوفة المدخلة.
 */
export function selectWinner(
  candidates: EligibleAgentCandidate[],
  policyVersion: string = '1.0.0',
  rejectedCandidatesLog: RejectedCandidateAudit[] = []
): SelectionResult {
  if (!candidates || candidates.length === 0) {
    throw new Error('AGENT_CAPABILITY_GAP: Cannot select a winner from an empty candidates pool.');
  }

  // فرز نسخ المصفوفة طبقاً للترتيب الصارم المعماري الرباعي (Immutable Pure Ordering)
  const sorted = [...candidates].sort((a, b) => {
    // Metric 1: Priority DESC
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }

    // Metric 2: Compatible Version DESC (SemVer)
    if (b.version !== a.version) {
      return b.version.localeCompare(a.version, undefined, { numeric: true, sensitivity: 'base' });
    }

    // Metric 3: Identity Lexical ASC (مثال: 'accounting' < 'reports')
    const identityCompare = String(a.identity).localeCompare(String(b.identity));
    if (identityCompare !== 0) {
      return identityCompare;
    }

    // Metric 4: Agent Registration ID ASC (zoon_agents.id)
    return String(a.agent_registration_id).localeCompare(String(b.agent_registration_id));
  });

  const winner = sorted[0];
  const tieBreakApplied = candidates.length > 1 && candidates[0].priority === candidates[1]?.priority;

  let tieBreakMetric: 'priority_desc' | 'version_desc' | 'identity_asc' | 'agent_registration_id_asc' = 'priority_desc';
  if (tieBreakApplied) {
    if (candidates[0].version !== candidates[1].version) {
      tieBreakMetric = 'version_desc';
    } else if (String(candidates[0].identity) !== String(candidates[1].identity)) {
      tieBreakMetric = 'identity_asc';
    } else {
      tieBreakMetric = 'agent_registration_id_asc';
    }
  }

  const ranking: CandidateRankingAudit[] = sorted.map(c => ({
    identity: String(c.identity),
    agent_registration_id: c.agent_registration_id,
    priority: c.priority,
    version: c.version,
    eligible: true,
  }));

  const evidence: AgentSelectionEvidence = {
    evaluatedCandidatesCount: candidates.length + rejectedCandidatesLog.length,
    rejectedCandidates: rejectedCandidatesLog,
    winner: String(winner.identity),
    winning_registration_id: winner.agent_registration_id,
    ranking,
    winningReason: `Selected strictly via 4-metric deterministic selection policy v${policyVersion}.`,
    tieBreakApplied,
    tieBreakMetric,
    selection_policy_version: policyVersion,
    evaluatorTimestamp: new Date().toISOString(),
  };

  return {
    winnerCandidate: winner,
    evidence,
  };
}
