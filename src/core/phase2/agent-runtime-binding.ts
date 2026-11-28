/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Agent Runtime Binding Contracts
 * File Path: src/core/phase2/agent-runtime-binding.ts
 *
 * Single Source of Truth for the AgentRuntimeBinding contract, status lifecycle matrix,
 * selection evidence audit trails, and historical security context snapshots.
 */

import { AgentIdentity } from '../security/canonical-agent-identity-registry';
import { CanonicalAgentRole } from '../security/canonical-agent-role-registry';
import { CapabilityId, CapabilityExecutionMode } from './capability-contracts';
import { UserAuthorizationContext } from './tenant-contracts';

/**
 * حالات دورة حياة عقد ربط الوكيل الحتمية
 */
export type AgentRuntimeBindingStatus =
  | 'CREATED'     // تم الإنشاء المبدئي
  | 'VALIDATED'   // تم فحص الصلاحية والأهلية بنجاح
  | 'ACTIVE'      // جاهز للتنفيذ كعقد نشط
  | 'EXECUTING'   // قيد التنفيذ داخل السرب
  | 'COMPLETED'   // اكتمل التنفيذ بنجاح
  | 'REJECTED'    // رُفض بواسطة السياسة الأمنية
  | 'EXPIRED'     // انتهت صلاحية العقد الزمانية
  | 'FAILED';     // فشل التنفيذ الفعلي

/**
 * جهة الإنشاء المنفذة لعقد الربط (Binding Authority)
 * لا يُسمح للـ LLM بالظهور كصاحب سلطة عقد (Binding Authority)
 */
export type BindingAuthority =
  | 'AGENT_REGISTRY'
  | 'SYSTEM_POLICY_ENGINE'
  | 'ADMIN_APPROVED';

/**
 * توثيق المرشح المرفوض أثناء عملية التقييم الحتمية
 */
export interface RejectedCandidateAudit {
  identity: string;
  agent_registration_id: string;
  reason:
    | 'INACTIVE'
    | 'CAPABILITY_MISMATCH'
    | 'ROLE_INCOMPATIBLE'
    | 'TENANT_SCOPE_DENIED'
    | 'SECURITY_DENIED'
    | 'VERSION_MISMATCH'
    | 'SKILL_UNAVAILABLE';
}

/**
 * توثيق ترتيب مرشح مؤهل أثناء التقييم الحتمي
 */
export interface CandidateRankingAudit {
  identity: string;
  agent_registration_id: string;
  priority: number;
  version: string;
  eligible: boolean;
}

/**
 * الدليل السلوكي والحسابي المكتمل لعملية الاختيار الحتمية وعلة كسر التعادل
 */
export interface AgentSelectionEvidence {
  /** عدد المرشحين الإجمالي الذين تم تقييمهم */
  evaluatedCandidatesCount: number;
  /** قائمة المرشحين الذين رُفضوا مع توثيق الأسباب */
  rejectedCandidates: RejectedCandidateAudit[];
  /** هوية الوكيل الفائز المختار */
  winner: string;
  /** المعرف التسجيلي الدائم للوكيل الفائز (zoon_agents.id) */
  winning_registration_id: string;
  /** قائمة ترتيب كافة المرشحين المؤهلين */
  ranking: CandidateRankingAudit[];
  /** التفسير النصي الصريح لعلة فوز هذا الوكيل */
  winningReason: string;
  /** هل تم تطبيق قاعدة كسر التعادل بين مرشحين متساويين؟ */
  tieBreakApplied: boolean;
  /** معيار حسم كسر التعادل المطبق */
  tieBreakMetric?: 'priority_desc' | 'version_desc' | 'identity_asc' | 'agent_registration_id_asc';
  /** إصدار سياسة الاختيار والتوجيه المطبقة وقت الحساب */
  selection_policy_version: string;
  /** التوقيت الزمني الحسابي لاتخاذ القرار */
  evaluatorTimestamp: string;
}

/**
 * لقطة السياق الأمني التاريخية وقت إنشاء العقد
 * تنبيه معماري: تُستخدم للتدقيق والتفتيش التاريخي فقط، بينما القرار الحي يعتمد على الحالة الأمنية الحية الحالية.
 */
export interface SecurityContextSnapshot {
  securityLevel: 'strict' | 'standard';
  userAuthorization: UserAuthorizationContext;
  permissionSnapshot: string[];
}

/**
 * عقد ربط الوكيل التنفيذي الرسمي الحتمي (AgentRuntimeBinding)
 * العقد المركزي الحامل لقرار التكليف والجاهزية للتنفيذ بالسرب
 */
export interface AgentRuntimeBinding {
  /** معرّف الربط الفريد الخاص بهذا العقد */
  binding_id: string;

  /** مفتاح منع تكرار الطلبات (Idempotency Key) */
  idempotency_key: string;

  /** القدرة المطلوبة (مثال: "market.analysis") */
  capability_id: CapabilityId;
  capability_version: string;

  /** وضع تنفيذ القدرة التقطت لقطة له (DIRECT_CORE أم AGENT_EXECUTED) */
  execution_mode: CapabilityExecutionMode;

  /** هوية الوكيل الفائز المختار (Branded String Identity) */
  agent_identity: AgentIdentity;

  /** الدور الوظيفي الأمني للوكيل (HOW) */
  agent_role: CanonicalAgentRole;

  /** مفتاح التشغيل بالسرب */
  agent_key: string;

  /** المعرف التسجيلي الدائم للوكيل الفائز (zoon_agents.id) */
  agent_registration_id: string;

  /** المستأجر صاحب العقد */
  tenant_id: string;

  /** سبب اختيار هذا الوكيل تحديداً */
  selection_reason: string;

  /** الدليل السلوكي والحسابي لعملية الاختيار وكسر التعادل */
  selection_evidence: AgentSelectionEvidence;

  /** لقطة السياق الأمني التاريخية وقت إنشاء العقد (للتدقيق فقط) */
  security_context_snapshot: SecurityContextSnapshot;

  /** إصدار السجل المعماري وقت الاختيار */
  registry_version: string;

  /** إصدار سياسة الاختيار والتوجيه المطبقة */
  policy_version: string;

  /** حالة العقد في دورة الحياة */
  status: AgentRuntimeBindingStatus;

  /** الهوية المسؤولة عن إنشاء الربط */
  created_by: BindingAuthority;

  created_at: string;
  updated_at: string;
  expires_at?: string;
}

/**
 * فحص صحة انتقالات دورة حياة العقد (Lifecycle Transition Matrix Validator)
 */
export function isValidBindingLifecycleTransition(
  currentStatus: AgentRuntimeBindingStatus,
  targetStatus: AgentRuntimeBindingStatus
): boolean {
  const allowedTransitions: Record<AgentRuntimeBindingStatus, AgentRuntimeBindingStatus[]> = {
    CREATED: ['VALIDATED', 'REJECTED', 'FAILED'],
    VALIDATED: ['ACTIVE', 'REJECTED', 'FAILED'],
    ACTIVE: ['EXECUTING', 'REJECTED', 'EXPIRED', 'FAILED'],
    EXECUTING: ['COMPLETED', 'FAILED'],
    COMPLETED: [], // حالة نهائية لا تتغير
    REJECTED: [],  // حالة نهائية لا تتغير
    EXPIRED: [],   // حالة نهائية لا تتغير
    FAILED: [],    // حالة نهائية لا تتغير
  };

  return allowedTransitions[currentStatus]?.includes(targetStatus) ?? false;
}
