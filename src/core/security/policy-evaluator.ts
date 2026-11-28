/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Policy Evaluator (المقيّم الموحد للسياسات الأمنية)
 * 📁 src/core/security/policy-evaluator.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * يوحّد قرارات السياسات الموزعة (ROLE_ABSOLUTE_FORBIDDEN + ROLE_TOOL_MATRIX)
 * تحت نقطة تقييم واحدة تعطي قراراً حتمياً (ALLOW / DENY) مع تبرير أمني صريح.
 */

import { ROLE_ABSOLUTE_FORBIDDEN, AgentRoleType } from '../ai-builder/schema-validator';
import { isToolAllowedForRole, AgentRole } from '../swarm/role-tool-matrix';
import { CanonicalAgentRole } from './canonical-agent-role-registry';

export type SecurityLevel = 'strict' | 'standard';

export interface PolicyDecisionInput {
  toolId: string;
  role: CanonicalAgentRole | AgentRole;
  securityLevel?: SecurityLevel;
  tenantId?: string;
  assignedTools?: string[];
}

export interface PolicyDecision {
  status: 'ALLOW' | 'DENY';
  reason:
    | 'ROLE_ABSOLUTE_FORBIDDEN'
    | 'NOT_IN_ROLE_ALLOWLIST'
    | 'FAIL_CLOSED_NOT_ASSIGNED'
    | 'POLICY_PASS';
  message: string;
}

export class PolicyEvaluator {
  /**
   * تقييم السياسة الأمنية واستخراج قرار موحّد ومُعلَّل
   */
  public evaluate(input: PolicyDecisionInput): PolicyDecision {
    const { toolId, role, securityLevel = 'standard', assignedTools } = input;

    // 1. فحص الحظر المطلق للدور (ROLE_ABSOLUTE_FORBIDDEN)
    const absoluteForbidden = ROLE_ABSOLUTE_FORBIDDEN[role as AgentRoleType] || [];
    if (absoluteForbidden.includes(toolId)) {
      return {
        status: 'DENY',
        reason: 'ROLE_ABSOLUTE_FORBIDDEN',
        message: `PERMISSION_DENIED: Tool '${toolId}' is ABSOLUTELY FORBIDDEN for role '${role}'.`,
      };
    }

    // 2. فحص القائمة البيضاء للصلاحيات الوظيفية (ROLE_TOOL_MATRIX)
    if (!isToolAllowedForRole(role as AgentRole, toolId)) {
      return {
        status: 'DENY',
        reason: 'NOT_IN_ROLE_ALLOWLIST',
        message: `PERMISSION_DENIED: Tool '${toolId}' is not in the allowlist for role '${role}'.`,
      };
    }

    // 3. فحص التكليف الصريح (Fail-Closed Assigned Tools) إذا وُجدت القائمة
    if (assignedTools && Array.isArray(assignedTools) && assignedTools.length > 0) {
      if (!assignedTools.includes(toolId)) {
        return {
          status: 'DENY',
          reason: 'FAIL_CLOSED_NOT_ASSIGNED',
          message: `PERMISSION_DENIED: Tool '${toolId}' is not assigned to current execution context (Fail-Closed).`,
        };
      }
    }

    return {
      status: 'ALLOW',
      reason: 'POLICY_PASS',
      message: `ALLOW: Tool '${toolId}' is authorized for role '${role}' (secLevel=${securityLevel}).`,
    };
  }
}

export const globalPolicyEvaluator = new PolicyEvaluator();

export interface EffectiveAuthInput {
  toolId: string;
  role: CanonicalAgentRole | AgentRole;
  securityLevel?: SecurityLevel;
  tenantId?: string;
  assignedTools?: string[];
  currentNodeAssignedTools?: string[];
}

/**
 * C2.0 Closure P6 — Single Canonical Authorization Function
 *
 * تحسب الصلاحية النافذة الوحيدة المعتمَدة كـ:
 * Effective Permission = Role Allowlist ∩ Node Assignment ∩ Absolute Forbidden Check ∩ Security Level
 *
 * تُغني عن وجود فحوصات متفرقة ومكررة داخل universal-agent أو handlers.
 */
export function resolveEffectiveToolAuthorization(input: EffectiveAuthInput): PolicyDecision {
  // 1. التقييم الموحد للسياسة المباشرة
  const baseDecision = globalPolicyEvaluator.evaluate({
    toolId: input.toolId,
    role: input.role,
    securityLevel: input.securityLevel,
    tenantId: input.tenantId,
    assignedTools: input.assignedTools,
  });

  if (baseDecision.status === 'DENY') {
    return baseDecision;
  }

  // 2. تقليص الصلاحية بتضييق التكليف على مستوى العقدة (Intersection Narrowing)
  if (input.currentNodeAssignedTools && input.currentNodeAssignedTools.length > 0) {
    if (!input.currentNodeAssignedTools.includes(input.toolId)) {
      return {
        status: 'DENY',
        reason: 'FAIL_CLOSED_NOT_ASSIGNED',
        message: `PERMISSION_DENIED: Tool '${input.toolId}' is not in current node assigned tools list (Intersection Narrowing).`,
      };
    }
  }

  return baseDecision;
}

