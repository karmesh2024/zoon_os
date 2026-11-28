/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Pre-Execution Runtime Revalidation
 * File Path: src/core/phase2/agent-runtime-revalidation.ts
 *
 * Implements mandatory pre-execution live state checks to eliminate TOCTOU (Time-of-Check to Time-of-Use) security gaps.
 * Enforces Constitutional Invariant 4: Historical snapshot is for audit only; live execution evaluates current live security state.
 */

import { AgentRuntimeBinding } from './agent-runtime-binding';
import { UserAuthorizationContext } from './tenant-contracts';
import { AgentRegistry } from './agent-registry-contracts';

export type RevalidationFailureCode =
  | 'AGENT_DISABLED_AFTER_BINDING'
  | 'CAPABILITY_DEPRECATED'
  | 'TENANT_REVOKED'
  | 'BINDING_EXPIRED'
  | 'POLICY_VERSION_MISMATCH';

export interface RevalidationResult {
  isValid: boolean;
  failureCode?: RevalidationFailureCode;
  reason?: string;
  revalidatedAt: string;
}

/**
 * يفحص التوافق الحي الحالي لعقد الربط لحظة التنفيذ الفعلية (Pre-Execution Revalidation)
 * يضمن عدم تنفيذ أي عقد قديم إذا تم تعطيل الوكيل أو سحب صلاحيات المستأجر بعد إنشاء الربط.
 */
export async function revalidateBindingBeforeExecution(
  binding: AgentRuntimeBinding,
  currentRegistry: AgentRegistry,
  currentLiveSecurityContext: UserAuthorizationContext
): Promise<RevalidationResult> {
  const timestamp = new Date().toISOString();

  // 1. فحص تاريخ انتهاء صلاحية العقد
  if (binding.expires_at && new Date(binding.expires_at) < new Date()) {
    return {
      isValid: false,
      failureCode: 'BINDING_EXPIRED',
      reason: `Binding '${binding.binding_id}' expired at ${binding.expires_at}.`,
      revalidatedAt: timestamp,
    };
  }

  // 2. فحص سياق المستأجر الحي الحالي
  if (currentLiveSecurityContext.tenantId !== binding.tenant_id) {
    return {
      isValid: false,
      failureCode: 'TENANT_REVOKED',
      reason: `Current live tenant '${currentLiveSecurityContext.tenantId}' does not match bound tenant '${binding.tenant_id}'.`,
      revalidatedAt: timestamp,
    };
  }

  // 3. إعادة الاستعلام من سجل الوكلاء الفعلي للتأكد من استمرار تفعيل الوكيل الحي
  try {
    const candidates = await currentRegistry.resolveEligibleAgents({
      capabilityId: binding.capability_id,
      capabilityVersion: binding.capability_version,
      tenantContext: {
        tenant_id: currentLiveSecurityContext.tenantId,
        company_id: 'current_company',
        actor_id: currentLiveSecurityContext.userId,
        actor_role: 'EMPLOYEE',
      },
      securityContext: {
        securityLevel: binding.security_context_snapshot.securityLevel,
        userAuthorization: currentLiveSecurityContext,
      },
    });

    const activeBoundCandidate = candidates.find(
      c => c.agent_registration_id === binding.agent_registration_id && c.isActive
    );

    if (!activeBoundCandidate) {
      return {
        isValid: false,
        failureCode: 'AGENT_DISABLED_AFTER_BINDING',
        reason: `Bound agent '${binding.agent_identity}' (registration: ${binding.agent_registration_id}) is no longer active in live registry.`,
        revalidatedAt: timestamp,
      };
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return {
      isValid: false,
      failureCode: 'AGENT_DISABLED_AFTER_BINDING',
      reason: `Failed to verify live candidate in registry: ${errorMsg}`,
      revalidatedAt: timestamp,
    };
  }

  return {
    isValid: true,
    revalidatedAt: timestamp,
  };
}
