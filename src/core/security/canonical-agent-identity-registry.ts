/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Canonical Agent Identity Registry
 * 📁 src/core/security/canonical-agent-identity-registry.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * Agent Identity = من هو الوكيل (مثال: accounting, reports, researcher).
 * يختلف مفاهيمياً عن Agent Role (كيف يتصرف الوكيل أمنياً ووظيفياً).
 *
 * C2.0 Closure — 0-C:
 * - إزالة `|| 'restricted'` الصامت من getRoleForAgentIdentity
 * - إضافة resolveAgentIdentity(value: string): AgentIdentity | null
 *   لتحويل String الخارجي بأمان مع failure صريح عوضاً عن التحويل الصامت
 *
 * ملاحظة معمارية (direct_calculator):
 * - `direct_calculator → guardian` يحتاج قراراً معمارياً صريحاً قبل تثبيت C2.1 Registry.
 * - السبب: `guardian` = دور حوكمة/رقابة، بينما `direct_calculator` = منفذ حسابي.
 * - القرار المقترح: إضافة نوع `SPECIALIST` أو مراجعة دور `executor`.
 * - ⏳ PENDING: قرار معماري C2.1 قبل تثبيت الـ Registry v1.
 */

import { CanonicalAgentRole } from './canonical-agent-role-registry';

export const CANONICAL_AGENT_IDENTITIES = [
  'orchestrator',
  'researcher',
  'accounting',
  'reports',
  'notifications',
  'direct_calculator',
  'inventory',
  'general',
  'smith',
] as const;

/** Branded String Type يمنح قوة فحص TypeScript مع المرونة التامة للـ DB-driven Agent Builder */
export type AgentIdentity = string & { readonly __brand: 'AgentIdentity' };

export function makeAgentIdentity(id: string): AgentIdentity {
  return id as AgentIdentity;
}

/** خريطة ربط هويات الوكلاء بالأدوار الوظيفية المعمارية */
export const AGENT_ROLE_MAP: Record<string, CanonicalAgentRole> = {
  accounting:        'data_fetcher',
  reports:           'synthesizer',
  researcher:        'researcher',
  inventory:         'data_fetcher',
  notifications:     'executor',
  /**
   * C2.0 Closure P4 — القرار المعماري الصريح:
   * direct_calculator = executor (منفذ حسابات حتمي بدلاً من guardian).
   * التفسير المعماري: guardian يمتلك سلطة حوكمة ورفض وإقرار أمني، بينما direct_calculator
   * هو وكيل متخصص في العمليات الرياضية والحسابية المباشرة التي لا تملك سلطة الحوكمة.
   */
  direct_calculator: 'executor',
  orchestrator:      'system',
  general:           'general',
  smith:             'smith',
};

/**
 * يُرجع الدور الوظيفي لهوية وكيل مُعرَّفة مسبقاً.
 * لا يوجد fallback — إذا وصلت هوية غير معرفة فهذا خطأ في الكود.
 *
 * للتحويل الآمن من String خارجي، استخدم: `resolveAgentIdentity(value)`
 */
export function getRoleForAgentIdentity(identity: AgentIdentity | string): CanonicalAgentRole {
  return AGENT_ROLE_MAP[String(identity)];
}

/**
 * تحويل String خارجي إلى AgentIdentity مع فشل صريح.
 * يُستخدم عند استقبال بيانات خارجية (API، Delegation request، DB).
 *
 * @returns AgentIdentity إذا كانت معروفة، null إذا كانت UNKNOWN_AGENT_IDENTITY.
 */
export function resolveAgentIdentity(value: string): AgentIdentity | null {
  if (CANONICAL_AGENT_IDENTITIES.includes(value as typeof CANONICAL_AGENT_IDENTITIES[number])) {
    return makeAgentIdentity(value);
  }
  return null;
}

/**
 * نسخة صارمة تُلقي خطأ عند الفشل.
 * للمسارات الداخلية التي تضمن صحة البيانات.
 */
export function requireAgentIdentity(value: string): AgentIdentity {
  const resolved = resolveAgentIdentity(value);
  if (!resolved) {
    throw new Error(`UNKNOWN_AGENT_IDENTITY: '${value}' is not a registered Canonical Agent Identity.`);
  }
  return resolved;
}
