/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Agent Registry Contracts
 * File Path: src/core/phase2/agent-registry-contracts.ts
 *
 * Single Source of Truth for the AgentRegistry query interfaces and candidate projection models.
 * Multi-Source Projection: zoon_agents + Capability Assignments + Tenant Scope Assignments.
 */

import { AgentIdentity } from '../security/canonical-agent-identity-registry';
import { CanonicalAgentRole } from '../security/canonical-agent-role-registry';
import { CapabilityId } from './capability-contracts';
import { TenantContext, UserAuthorizationContext } from './tenant-contracts';

/**
 * استعلام تقييم الأهلية المستمر لوكلاء المنظومة (EligibleAgentQuery)
 */
export interface EligibleAgentQuery {
  capabilityId: CapabilityId;
  capabilityVersion: string;
  tenantContext: TenantContext;
  securityContext: {
    securityLevel: 'strict' | 'standard';
    userAuthorization: UserAuthorizationContext;
  };
  /** مرشح استرشادي اختيار تعين بواسطة الـ Router / LLM (Advisory Hint) */
  suggestedAgentHint?: string;
}

/**
 * إسقاط مرشح مؤهل قانونياً لوكيل في السجل (EligibleAgentCandidate Projection)
 * مجمع من: zoon_agents + Capability Assignment Source + Tenant Scope Assignment Source.
 */
export interface EligibleAgentCandidate {
  /** هوية الوكيل الفريدة الصريحة (Branded String Identity) */
  identity: AgentIdentity;

  /** المعرف التسجيلي الدائم للوكيل (zoon_agents.id) */
  agent_registration_id: string;

  /** الدور الوظيفي الأمني للوكيل */
  role: CanonicalAgentRole;

  /** مفتاح التشغيل بالسرب */
  agentKey: string;

  /** الأولوية العددية الصريحة للوكيل */
  priority: number;

  /** إصدار الوكيل الدلالي (SemVer) */
  version: string;

  /** مصفوفة القدرات المصرح للوكيل بتقديمها */
  supportedCapabilities: CapabilityId[];

  /** مصفوفة نطاقات المستأجرين المصرح للوكيل بدمجها */
  allowedTenantScopes: string[];

  /** حالة تفعيل الوكيل بالسجل */
  isActive: boolean;
}

/**
 * واجهة سجل الوكلاء المعمارية (AgentRegistry Interface)
 */
export interface AgentRegistry {
  /**
   * تُرجع قائمة الوكلاء المرشحين المؤهلين قانونياً وفق كافة شروط الأمان والصلاحية.
   * تُحسَب النتائج كإسقاط مجمع ديناميكي من قاعدة البيانات.
   */
  resolveEligibleAgents(query: EligibleAgentQuery): Promise<EligibleAgentCandidate[]>;
}
