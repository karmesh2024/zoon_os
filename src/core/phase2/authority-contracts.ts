/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Authority Resolution & Permission Matrix
 * 📁 src/core/phase2/authority-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Authority Resolution Rules:
 *   Technical authority ≠ Business authority
 *   Platform Engineer ❌ لا يعتمد المعنى التجاري
 *   HR Employee       ❌ لا يعتمد التغيير النهائي للمؤسسة (Suggest only)
 *   HR Manager        ✓ يعتمد المفاهيم المحددة في نطاق HR
 *   HR Director       ✓ يعتمد التغييرات عالية الأثر (High Impact)
 */

import { BusinessRole, TenantContext } from './tenant-contracts';

export type BusinessAction =
  | 'SUGGEST'
  | 'EDIT'
  | 'CONFIRM'
  | 'APPROVE'
  | 'PUBLISH'
  | 'SUSPEND'
  | 'ROLLBACK';

export interface AuthorityRule {
  action: BusinessAction;
  allowed_roles: BusinessRole[];
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  approval_required: boolean;
}

/**
 * Permission Matrix المعتمدة في Phase 2.
 * تحدد أدوار الأعمال المسموح لها بإجراء كل فعل صراحةً.
 */
export const AUTHORITY_PERMISSION_MATRIX: Record<BusinessAction, AuthorityRule> = {
  SUGGEST: {
    action: 'SUGGEST',
    allowed_roles: ['EMPLOYEE', 'HR_MANAGER', 'HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'LOW',
    approval_required: false,
  },
  EDIT: {
    action: 'EDIT',
    allowed_roles: ['HR_MANAGER', 'HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'LOW',
    approval_required: false,
  },
  CONFIRM: {
    action: 'CONFIRM',
    allowed_roles: ['HR_MANAGER', 'HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'MEDIUM',
    approval_required: false,
  },
  APPROVE: {
    action: 'APPROVE',
    allowed_roles: ['HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'HIGH',
    approval_required: true,
  },
  PUBLISH: {
    action: 'PUBLISH',
    allowed_roles: ['HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'HIGH',
    approval_required: true,
  },
  SUSPEND: {
    action: 'SUSPEND',
    allowed_roles: ['HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'HIGH',
    approval_required: true,
  },
  ROLLBACK: {
    action: 'ROLLBACK',
    allowed_roles: ['HR_DIRECTOR', 'DOMAIN_ARCHITECT'],
    risk_level: 'HIGH',
    approval_required: true,
  },
};

export interface AuthorityCheckResult {
  isAllowed: boolean;
  action: BusinessAction;
  actor_role: BusinessRole;
  reason: string;
}

/**
 * التحقق من صلاحية إجراء فعل أعمال بناءً على الـ Permission Matrix الصارمة.
 */
export function checkAuthority(
  actor_role: BusinessRole,
  action: BusinessAction,
  ctx: TenantContext
): AuthorityCheckResult {
  const rule = AUTHORITY_PERMISSION_MATRIX[action];

  if (!rule) {
    return {
      isAllowed: false,
      action,
      actor_role,
      reason: `الفعل [${action}] غير معروف في Permission Matrix.`,
    };
  }

  // منع خاص: Platform Engineer لا يعتمد المعنى التجاري (Technical authority ≠ Business authority)
  if (actor_role === 'PLATFORM_ENGINEER' && (action === 'APPROVE' || action === 'PUBLISH')) {
    return {
      isAllowed: false,
      action,
      actor_role,
      reason: 'محظور صارماً: Platform Engineer لا يملك الاعتماد التجاري (Business Authority).',
    };
  }

  const isRoleAllowed = rule.allowed_roles.includes(actor_role);

  if (!isRoleAllowed) {
    return {
      isAllowed: false,
      action,
      actor_role,
      reason: `الدور [${actor_role}] غير مصرح له بإجراء الفعل [${action}] للمؤسسة [${ctx.tenant_id}].`,
    };
  }

  return {
    isAllowed: true,
    action,
    actor_role,
    reason: `الفعل [${action}] مصرح به للدور [${actor_role}].`,
  };
}

// ── TTFTA Audit Events (تسجيل الوقت من أول محاولة) ─────────────

export type OnboardingEventType =
  | 'ONBOARDING_STARTED'
  | 'DOMAIN_CREATED'
  | 'KNOWLEDGE_UPLOADED'
  | 'QUESTIONS_STARTED'
  | 'QUESTION_ANSWERED'
  | 'SEMANTIC_APPROVED'
  | 'PROCESS_CREATED'
  | 'CAPABILITY_BOUND'
  | 'VALIDATION_PASSED'
  | 'FIRST_RUN'
  | 'TRUSTED_AUTOMATION';

export interface OnboardingAuditEvent {
  event_id: string;
  event_type: OnboardingEventType;
  tenant_id: string;
  domain_id: string;
  actor_id: string;
  trace_id: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}
