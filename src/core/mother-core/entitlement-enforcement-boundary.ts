/**
 * Zoon Enterprise AI OS — Entitlement Enforcement Boundary (M1)
 *
 * المصدر السيادي القاطع لإنفاذ الاستحقاقات والتراخيص قبل بدء أي عملية تشغيلية.
 * يضمن نموذج Fail-Closed ويمنع تجاوز الواجهة (UI Bypass) عند الاستدعاء المباشر للدوال والـ APIs.
 *
 * File Path: src/core/mother-core/entitlement-enforcement-boundary.ts
 */

import { developerService, FeatureKey, DeveloperStatus, LicenseStatus } from '@/services/mother-core';

export type EntitlementScopeKey =
  | 'AGENT_ENGINE'
  | 'WORKFLOW_ENGINE'
  | 'SWARM_ENGINE'
  | 'CONNECTOR_SDK'
  | 'CORE_CAPABILITIES_API'
  | 'AUDIT_BROKER'
  | 'MULTI_TENANT_API'
  | 'ADVANCED_ANALYTICS'
  | 'MARKETPLACE_PUBLISH'
  | 'EXPORT_ENGINE'
  | 'ZOON_MODEL';

export interface EntitlementEnforcementRequest {
  developer_id: string;
  scope_key: EntitlementScopeKey;
  action_name: string;
}

export interface EntitlementEnforcementResult {
  decision: 'ALLOW' | 'DENY';
  authority: 'ZOON_MOTHER_CORE';
  developer_id: string;
  scope_key: EntitlementScopeKey;
  reason?: string;
  execution_started: boolean;
  evaluated_at: string;
}

export class EntitlementEnforcementError extends Error {
  public readonly result: EntitlementEnforcementResult;

  constructor(result: EntitlementEnforcementResult) {
    super(`[MOTHER_CORE_ENFORCEMENT_DENIED] ${result.scope_key}: ${result.reason}`);
    this.name = 'EntitlementEnforcementError';
    this.result = result;
  }
}

export class EntitlementEnforcementBoundary {
  /**
   * تقييم صريح ومباشر لاستحقاق المطور قبل تنفيذ العملية.
   * خالي من أي محاكاة — يستعلم البيانات من System of Record (Supabase).
   */
  public static async evaluateDeveloperEntitlement(
    req: EntitlementEnforcementRequest
  ): Promise<EntitlementEnforcementResult> {
    const evaluatedAt = new Date().toISOString();

    // 1. جلب بيانات المطور وتراخيصها من Supabase
    const dev = await developerService.getById(req.developer_id);

    if (!dev) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        developer_id: req.developer_id,
        scope_key: req.scope_key,
        reason: 'DEVELOPER_NOT_FOUND',
        execution_started: false,
        evaluated_at: evaluatedAt,
      };
    }

    // 2. التحقق من حالة الشركة/المطور
    if (dev.status !== 'ACTIVE') {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        developer_id: req.developer_id,
        scope_key: req.scope_key,
        reason: `DEVELOPER_${dev.status}`,
        execution_started: false,
        evaluated_at: evaluatedAt,
      };
    }

    // 3. البحث عن الترخيص النشط
    const activeLicense = dev.mc_developer_licenses?.find(
      (lic) => lic.status === 'ACTIVE'
    );

    if (!activeLicense) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        developer_id: req.developer_id,
        scope_key: req.scope_key,
        reason: 'LICENSE_SUSPENDED_OR_MISSING',
        execution_started: false,
        evaluated_at: evaluatedAt,
      };
    }

    // 4. التحقق من تاريخ انتهاء الصلاحية
    if (activeLicense.expires_at && new Date(activeLicense.expires_at).getTime() < Date.now()) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        developer_id: req.developer_id,
        scope_key: req.scope_key,
        reason: 'LICENSE_EXPIRED',
        execution_started: false,
        evaluated_at: evaluatedAt,
      };
    }

    // 5. التحقق الجوهري من الخاصية/الاستحقاق المطلوب (Feature Key Check)
    const grants = activeLicense.mc_entitlement_grants || [];
    
    // خريطة مطابقة المفاتيح (Mapping EXPORT_ENGINE & SWARM_ENGINE -> FeatureKeys)
    let targetFeatureKey: FeatureKey = req.scope_key as FeatureKey;
    if (req.scope_key === 'SWARM_ENGINE') targetFeatureKey = 'SWARM_GOVERNANCE';
    if (req.scope_key === 'EXPORT_ENGINE') targetFeatureKey = 'CORE_CAPABILITIES_API';

    const entitlement = grants.find((g) => g.feature_key === targetFeatureKey);

    if (!entitlement || !entitlement.is_enabled) {
      return {
        decision: 'DENY',
        authority: 'ZOON_MOTHER_CORE',
        developer_id: req.developer_id,
        scope_key: req.scope_key,
        reason: `ENTITLEMENT_NOT_GRANTED_${targetFeatureKey}`,
        execution_started: false,
        evaluated_at: evaluatedAt,
      };
    }

    // تم اجتياز جميع البوابات بنجاح
    return {
      decision: 'ALLOW',
      authority: 'ZOON_MOTHER_CORE',
      developer_id: req.developer_id,
      scope_key: req.scope_key,
      execution_started: true,
      evaluated_at: evaluatedAt,
    };
  }

  /**
   * دالة الإنفاذ القاسي — ترمي EntitlementEnforcementError فوراً إذا رُفض الاستحقاق.
   * تُستخدم في الخدمات والـ APIs لمنع تجاوز الواجهة (UI Bypass Protection).
   */
  public static async assertDeveloperEntitlement(
    req: EntitlementEnforcementRequest
  ): Promise<EntitlementEnforcementResult> {
    const res = await this.evaluateDeveloperEntitlement(req);
    if (res.decision === 'DENY') {
      throw new EntitlementEnforcementError(res);
    }
    return res;
  }
}
