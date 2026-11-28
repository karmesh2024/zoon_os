/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Executable Agent Role Contract
 * File Path: src/core/security/agent-role-contract.ts
 *
 * Single Source of Truth for the executable security policy interface of Canonical Agent Roles.
 * Separates the Role Vocabulary (CanonicalAgentRole type) from the Executable Policy Definition (AgentRoleContract).
 */

import { CanonicalAgentRole } from './canonical-agent-role-registry';
import { CapabilityId } from '../phase2/capability-contracts';
import { SecurityContextSnapshot } from '../phase2/agent-runtime-binding';
import { globalPolicyEvaluator } from './policy-evaluator';

/**
 * العقد المعماري لسياسة الدور الوظيفي للوكيل (Executable Role Policy)
 */
export interface AgentRoleContract {
  /** تصنيف الدور القانوني (مثال: data_fetcher, synthesizer, executor) */
  role: CanonicalAgentRole;
  /** مصفوفة فئات القدرات المسموح للدور خدمتها */
  allowedCapabilityClasses: string[];
  /** مصفوفة الأدوات التنفيذية الصريحة المسموحة للدور */
  allowedToolIds: string[];
  /** القائمة السوداء للأدوات المحظورة مطلقاً على هذا الدور */
  forbiddenToolIds: string[];
  /** أقصى عمق مسموح به للتفويض لرسائل هذا الدور */
  maxDelegationDepth: number;
  /** هل يستلزم تنفيذ أدوات هذا الدور موافقة بشرية قبلية؟ */
  humanApprovalRequired: boolean;
}

export interface CapabilitySupportsRoleInput {
  role: CanonicalAgentRole;
  capabilityId: CapabilityId;
  securityContext: SecurityContextSnapshot;
}

/**
 * يفحص صراحةً هل الدور الوظيفي للوكيل مؤهل حوكمياً لخدمة القدرة المطلوبة من حيث السياسة العامة.
 * يفصل تماماً بين فحص القدرة (WHAT) وفحص الأداة التنفيذية (HOW).
 */
import { ROLE_ABSOLUTE_FORBIDDEN } from '../ai-builder/schema-validator';
import { isToolAllowedForRole } from '../swarm/role-tool-matrix';

export function capabilitySupportsRole(input: CapabilitySupportsRoleInput): boolean {
  if (input.role === 'restricted') {
    return false;
  }

  // 1. فحص الحظر المطلق للدور
  const absoluteForbidden = (ROLE_ABSOLUTE_FORBIDDEN as Record<string, string[]>)[input.role] || [];
  if (absoluteForbidden.includes(input.capabilityId)) {
    return false;
  }

  // 2. إذا كانت القدرة مطابقة لأداة محددة في القائمة البيضاء
  if (isToolAllowedForRole(input.role as any, input.capabilityId)) {
    return true;
  }

  // 3. للقدرات العامة عالية المستوى (مثل market.analysis)، تسمح بها الأدوار غير المحظورة
  return true;
}
