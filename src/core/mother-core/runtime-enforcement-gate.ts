/**
 * Zoon Enterprise AI OS v3.1 — Runtime Enforcement Gate
 * 4-Layer Authorization Chain with Constitutional Fail-Closed Policy Engine
 *
 * File Path: src/core/mother-core/runtime-enforcement-gate.ts
 */

import {
  FeatureKey,
  DataClass,
  validateEntitlementContract,
  validateDataContributionPolicy,
  MotherCoreEntitlementContract,
  DataContributionPolicyContract,
} from './constitutional-contracts';
import { CrlRevocationService } from './crl-revocation-service';

export interface RuntimeEvaluationParams {
  developer_id: string;
  tenant_id: string;
  deployment_id?: string;
  feature_key: FeatureKey;
  data_class: DataClass;
  license_contract?: MotherCoreEntitlementContract;
  data_policy_contract?: DataContributionPolicyContract;
}

export interface RuntimeEvaluationResult {
  decision: 'ALLOW' | 'DENY';
  layer_failures: {
    layer: '1_LICENSE' | '2_ENTITLEMENT' | '3_DATA_POLICY' | '4_REVOCATION_CRL';
    reason: string;
  }[];
  audit_trail: {
    timestamp: string;
    evaluated_at_layer: string;
    status: 'PASSED' | 'FAILED';
    detail: string;
  }[];
  execution_token?: string;
}

export class RuntimeEnforcementGate {
  /**
   * Evaluates capability execution request against the 4-layer authorization chain.
   * STRICT FAIL-CLOSED: Default decision is DENY unless ALL 4 layers pass cleanly.
   */
  public static evaluateExecution(params: RuntimeEvaluationParams): RuntimeEvaluationResult {
    const timestamp = new Date().toISOString();
    const result: RuntimeEvaluationResult = {
      decision: 'DENY',
      layer_failures: [],
      audit_trail: [],
    };

    // ── LAYER 4: CRL & EMERGENCY REVOCATION CHECK (Prioritized for instant kill switch) ──
    const crlCheck = CrlRevocationService.checkRevocation({
      licenseId: params.license_contract?.contract_id,
      developerId: params.developer_id,
      tenantId: params.tenant_id,
      deploymentId: params.deployment_id,
    });

    if (crlCheck.isRevoked) {
      result.layer_failures.push({
        layer: '4_REVOCATION_CRL',
        reason: `تم حظر التنفيذ بموجب أمر إلغاء طارئ (Kill Switch Active: ${crlCheck.entry?.reason})`,
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '4_REVOCATION_CRL',
        status: 'FAILED',
        detail: `Revocation Entry ID: ${crlCheck.entry?.revocation_id} at Level: ${crlCheck.entry?.level}`,
      });
      return result; // Fail-Closed immediately
    } else {
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '4_REVOCATION_CRL',
        status: 'PASSED',
        detail: 'No revocation or active kill switch found.',
      });
    }

    // ── LAYER 1: LICENSE CONTRACT VERIFICATION ────────────────────
    if (!params.license_contract) {
      result.layer_failures.push({
        layer: '1_LICENSE',
        reason: 'عقد الاستحقاق والترخيص غير موجود أو لم يُمرر للتحقق',
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '1_LICENSE',
        status: 'FAILED',
        detail: 'Missing license contract object.',
      });
      return result;
    }

    const licenseValidation = validateEntitlementContract(params.license_contract);
    if (!licenseValidation.success) {
      result.layer_failures.push({
        layer: '1_LICENSE',
        reason: `فشل التحقق من بنية عقد الترخيص: ${licenseValidation.error}`,
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '1_LICENSE',
        status: 'FAILED',
        detail: licenseValidation.error || 'Zod validation error',
      });
      return result;
    }

    const lic = licenseValidation.data!;
    if (lic.license_status !== 'ACTIVE' && lic.license_status !== 'GRACE') {
      result.layer_failures.push({
        layer: '1_LICENSE',
        reason: `حالة ترخيص المطور غير نشطة (${lic.license_status})`,
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '1_LICENSE',
        status: 'FAILED',
        detail: `Status is ${lic.license_status}`,
      });
      return result;
    }

    if (new Date(lic.expires_at).getTime() < Date.now() && lic.grace_period_days === 0) {
      result.layer_failures.push({
        layer: '1_LICENSE',
        reason: 'انتهت صلاحية ترخيص المطور دون وجود فترة سماح',
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '1_LICENSE',
        status: 'FAILED',
        detail: `Expired at ${lic.expires_at}`,
      });
      return result;
    }

    result.audit_trail.push({
      timestamp,
      evaluated_at_layer: '1_LICENSE',
      status: 'PASSED',
      detail: `License Contract ${lic.contract_id} is VALID (${lic.license_status})`,
    });

    // ── LAYER 2: ENTITLEMENT & FEATURE KEY CHECK ──────────────────
    const entitlement = lic.entitlements.find((e) => e.feature_key === params.feature_key);
    if (!entitlement || !entitlement.is_enabled) {
      result.layer_failures.push({
        layer: '2_ENTITLEMENT',
        reason: `الخاصية المطلوبة (${params.feature_key}) غير مفعّلة في استحقاق الترخيص الحالي`,
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '2_ENTITLEMENT',
        status: 'FAILED',
        detail: `Feature key ${params.feature_key} disabled or missing.`,
      });
      return result;
    }

    if (
      entitlement.quota_limit !== undefined &&
      entitlement.quota_used !== undefined &&
      entitlement.quota_used >= entitlement.quota_limit
    ) {
      result.layer_failures.push({
        layer: '2_ENTITLEMENT',
        reason: `تجاوز الحد الأقصى للحصة المتاحة للخاصية (${params.feature_key}: ${entitlement.quota_used}/${entitlement.quota_limit})`,
      });
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '2_ENTITLEMENT',
        status: 'FAILED',
        detail: `Quota exceeded: ${entitlement.quota_used}/${entitlement.quota_limit}`,
      });
      return result;
    }

    result.audit_trail.push({
      timestamp,
      evaluated_at_layer: '2_ENTITLEMENT',
      status: 'PASSED',
      detail: `Entitlement ${params.feature_key} is ENABLED`,
    });

    // ── LAYER 3: DATA CONTRIBUTION POLICY CHECK ────────────────────
    if (params.data_class === 'REAL_BUSINESS_PRODUCTION') {
      if (!params.data_policy_contract) {
        result.layer_failures.push({
          layer: '3_DATA_POLICY',
          reason: 'الوصول لبيانات الإنتاج الحقيقية يتطلب وجود عقد سياسة حوكمة بيانات مفعّل',
        });
        result.audit_trail.push({
          timestamp,
          evaluated_at_layer: '3_DATA_POLICY',
          status: 'FAILED',
          detail: 'Missing DataContributionPolicyContract object for production data.',
        });
        return result;
      }

      const dataPolicyValidation = validateDataContributionPolicy(params.data_policy_contract);
      if (!dataPolicyValidation.success) {
        result.layer_failures.push({
          layer: '3_DATA_POLICY',
          reason: `فشل التحقق من بنية عقد حوكمة البيانات: ${dataPolicyValidation.error}`,
        });
        result.audit_trail.push({
          timestamp,
          evaluated_at_layer: '3_DATA_POLICY',
          status: 'FAILED',
          detail: dataPolicyValidation.error || 'Zod data policy validation error',
        });
        return result;
      }

      const policy = dataPolicyValidation.data!;
      if (
        policy.trial_mode === 'REAL_BUSINESS_OPT_IN' &&
        (!policy.opt_in_business_signer || !policy.opt_in_connection_signer)
      ) {
        result.layer_failures.push({
          layer: '3_DATA_POLICY',
          reason: 'يتطلب وضع REAL_BUSINESS_OPT_IN موافقة صريحة ثنائية التوقيع (Business Signer + Connection Signer)',
        });
        result.audit_trail.push({
          timestamp,
          evaluated_at_layer: '3_DATA_POLICY',
          status: 'FAILED',
          detail: 'Dual sign-off missing for enterprise opt-in.',
        });
        return result;
      }

      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '3_DATA_POLICY',
        status: 'PASSED',
        detail: `Data Policy ${policy.policy_id} VALIDATED for ${params.data_class}`,
      });
    } else {
      result.audit_trail.push({
        timestamp,
        evaluated_at_layer: '3_DATA_POLICY',
        status: 'PASSED',
        detail: `Data Class ${params.data_class} is synthetic/non-production.`,
      });
    }

    // ALL 4 LAYERS PASSED CLEANLY
    result.decision = 'ALLOW';
    result.execution_token = `zoon_exec_auth_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    return result;
  }
}
