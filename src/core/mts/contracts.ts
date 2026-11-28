/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 HR Attendance · Frozen Contracts
 * 📁 src/core/mts/contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * ⚠️  PROVISIONAL CONTRACT FREEZE — v2.1 (With Execution Filters Integration)
 *
 * IR-SSOT: IROperation يُستورد من ir-contract.ts — لا يُعرَّف هنا مباشرة
 */

// ── IR Contract SSOT Re-export ──────────────────────────────────────
// IROperation مُعرَّف في src/core/ir/ir-contract.ts فقط
// هذا re-export للتوافق الخلفي مع الملفات التي تستورد من contracts.ts
import type { IROperation } from '../ir/ir-contract';
export type { IROperation };

export type MTS01Intent =
  | 'late_employees_by_period'
  | 'employee_lateness_count'
  | 'employees_violating_policy';

// IROperation مُعرَّف في src/core/ir/ir-contract.ts — انظر re-export أعلاه

export interface IRNode {
  id: string;
  operation: IROperation;
  params?: Record<string, unknown>;
  dependencies?: string[];
}

/**
 * 🎯 ExecutionFilters: القيود الناتجة عن الحل الدلالي والزمني وتُمرر حتمياً إلى SQL
 */
export interface ExecutionFilters {
  startDate?: string;
  endDate?: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  shiftId?: string;
  minLateMinutes?: number;
}

export interface ExecutionPlanIR {
  plan_id: string;
  plan_version: string;
  intent: MTS01Intent;
  source_db: string;
  filters?: ExecutionFilters;  // القيود التجارية المحسومة من Temporal & Semantic Resolvers
  nodes: IRNode[];
  created_at: string;
  model_version: string;
}

export type TemporalPatternType =
  | 'CURRENT_MONTH'
  | 'LAST_N_DAYS'
  | 'SPECIFIC_DATE_RANGE'
  | 'THIS_WEEK'
  | 'CURRENT_SHIFT';

export interface TemporalRule {
  pattern: TemporalPatternType;
  timezone: string;
  calendar: 'company' | 'gregorian';
  start: string;
  end: string;
  resolved_by: 'temporal_resolver';
  policy_version: string;
  raw_input: string;
}

export type EvidenceType =
  | 'SCHEMA'
  | 'SAMPLE_DATA'
  | 'RELATIONSHIP'
  | 'USER_CONFIRMATION'
  | 'BUSINESS_POLICY';

export type EvidenceDirection =
  | 'SUPPORTS'
  | 'CONTRADICTS'
  | 'INSUFFICIENT'
  | 'NEUTRAL';

export interface MinimalEvidence {
  id: string;
  source: string;
  type: EvidenceType;
  direction: EvidenceDirection;
  observed_value?: string;
  supports_decision: boolean;
  confidence?: number;
  timestamp: string;
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type DecisionOutcome = 'ALLOW' | 'ASK' | 'REFUSE';

export interface GovernanceResult {
  decision: DecisionOutcome;
  risk_level: RiskLevel;
  reason: string;
  policy_rule_triggered?: string;
  requires_human_approval: boolean;
}

export type TrustState =
  | 'PROPOSED'
  | 'VALIDATED'
  | 'CONFIRMED'
  | 'APPROVED'
  | 'TRUSTED';

export interface FieldMapping {
  business_concept: string;
  table: string;
  column: string;
  filter_value?: string;
  ambiguity_detected: boolean;
  alternatives?: string[];
}

export interface DataMapping {
  intent: MTS01Intent;
  primary_table: string;
  field_mappings: FieldMapping[];
  join_path?: string[];
  unresolved_mappings: string[];
  extracted_employee_name?: string;
  extracted_department_name?: string;
  extracted_shift_id?: string;
  extracted_min_late_minutes?: number;
}

export type MemoryAuthorityLevel =
  | 'LOW_AUTHORITY'
  | 'AUTHORIZED'
  | 'APPROVED';

export interface SingleQuestion {
  id: string;
  concept: string;
  question_ar: string;
  question_en?: string;
  impact: 'BLOCKING' | 'HIGH' | 'MEDIUM' | 'LOW';
  options?: string[];
  affects_tables?: string[];
  /** أثر الإجابة على النتيجة — يُعرض في QuestionCenter بلغة أعمال */
  businessImpact?: string;
  /** هل السؤال إجباري؟ (افتراضي: true) */
  required?: boolean;
}

export interface QuestionBatch {
  batch_id: string;
  session_id: string;
  request_id: string;
  questions: SingleQuestion[];
  round: number;
  context_ar: string;
  created_at: string;
}

export interface UserAnswer {
  batch_id: string;
  question_id: string;
  answer: string;
  authority_level: MemoryAuthorityLevel;
  answered_by: string;
  answered_at: string;
}

/**
 * QuestionAnswer: النوع المستخدم في P8 UI Layer عند إرسال الإجابات.
 * authority = 'SESSION' دائماً من الـ UI — لا ترقية تلقائية.
 */
export interface QuestionAnswer {
  questionId: string;
  answer: string;
  authority: MemoryAuthorityLevel | 'SESSION';
  timestamp: string;
}

export interface MemoryEntry {
  id: string;
  concept: string;
  definition: string;
  authority_level: MemoryAuthorityLevel;
  approved_by?: string;
  domain: string;
  tables_affected: string[];
  valid_from: string;
  valid_until?: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export type QueryResult = {
  rows: Record<string, unknown>[];
  row_count: number;
  execution_ms: number;
  sql_executed: string;
  params_used: unknown[];
};

export interface DecisionTrace {
  trace_id: string;
  request_id: string;
  session_id: string;
  intent: MTS01Intent;
  raw_input: string;
  normalized_input?: string;
  business_definition_id: string;
  data_mapping: DataMapping;
  temporal_rule: TemporalRule;
  evidence: MinimalEvidence[];
  question_batches?: QuestionBatch[];
  execution_plan: ExecutionPlanIR;
  governance_result: GovernanceResult;
  decision: DecisionOutcome;
  trust_state: TrustState;
  result?: QueryResult;
  audit_timestamp: string;
  model_version: string;
}
