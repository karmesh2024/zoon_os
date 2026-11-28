/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Memory Eligibility & Authority Tiers
 * 📁 src/core/mts/memory-eligibility.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🛑 Memory Eligibility Policy:
 * User answers can correct Zoon in runtime context, but do NOT automatically
 * become Company Semantic Memory unless explicitly approved by AUTHORIZED/APPROVED authority.
 */

import { MemoryAuthorityLevel } from './contracts';

export interface AuthorityEvaluation {
  authorityLevel: MemoryAuthorityLevel;
  canPromoteToCompanyMemory: boolean;
  requiresDomainOwnerSignoff: boolean;
  description_ar: string;
}

export function evaluateAuthorityLevel(role: string, isDomainOwner: boolean = false): AuthorityEvaluation {
  const normalizedRole = role.toLowerCase().trim();

  if (isDomainOwner || normalizedRole.includes('admin') || normalizedRole.includes('hr_director') || normalizedRole.includes('business_owner')) {
    return {
      authorityLevel: 'APPROVED',
      canPromoteToCompanyMemory: true,
      requiresDomainOwnerSignoff: false,
      description_ar: 'مستوى اعتماد كامل — يُحفظ في ذاكرة المؤسسة الدلالية فوراً'
    };
  }

  if (normalizedRole.includes('hr_manager') || normalizedRole.includes('supervisor')) {
    return {
      authorityLevel: 'AUTHORIZED',
      canPromoteToCompanyMemory: false,
      requiresDomainOwnerSignoff: true,
      description_ar: 'مستوى مصرح — يرفع التعريف كـ Candidate Memory متطلبة لاعتماد مالك المجال'
    };
  }

  return {
    authorityLevel: 'LOW_AUTHORITY',
    canPromoteToCompanyMemory: false,
    requiresDomainOwnerSignoff: false,
    description_ar: 'مستوى منخفض (مستخدم عادي) — يُستخدم للتصحيح المؤقت داخل الجلسة فقط (Suggestion Only)'
  };
}
