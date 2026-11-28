/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 Agent Registration Contracts
 * File Path: src/core/phase2/agent-registration-contracts.ts
 *
 * Single Source of Truth for persistent Agent Registration data models.
 * Enforces Constitutional Invariant 5: agent_registration_id === zoon_agents.id
 */

import { AgentIdentity } from '../security/canonical-agent-identity-registry';

export type AgentRegistrationStatus = 'ACTIVE' | 'DISABLED';

/**
 * عقد تسجيل الوكيل المستمر في المنظومة (Persistent Agent Registration Contract)
 * يسبق عملية الاختيار ويُستخدم لحسم التعادل والتدقيق وإعادة تشغيل الأحداث.
 */
export interface AgentRegistration {
  /**
   * المعرّف التسجيلي الدائم للوكيل.
   * Constitutional Invariant 5: agent_registration_id === zoon_agents.id
   */
  agent_registration_id: string;

  /** هوية الوكيل الفريدة الصريحة (Branded String Identity) */
  identity: AgentIdentity;

  /** مفتاح التشغيل بالسرب (اسم الوكيل بالسرب) */
  agent_key: string;

  /** إصدار الوكيل الدلالي (SemVer) */
  version: string;

  /** حالة تسجيل الوكيل بالنظام */
  status: AgentRegistrationStatus;

  /** تاريخ تسجيل الوكيل بالمشروع */
  created_at: string;

  /** تاريخ آخر تحديث لسجل الوكيل */
  updated_at?: string;
}
