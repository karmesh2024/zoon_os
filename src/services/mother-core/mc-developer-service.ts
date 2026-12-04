/**
 * Mother Core — Developer Service
 * الطبقة الرسمية للتعامل مع mc_developer_companies + mc_developer_licenses + mc_entitlement_grants
 *
 * الترتيب:
 *   MotherCoreConsole (UI)
 *       ↓
 *   developerService (هنا)
 *       ↓
 *   Supabase (mc_developer_companies / mc_developer_licenses / mc_entitlement_grants)
 *       ↓
 *   mc_event_timeline (كل حدث يُسجَّل)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

// ── الأنواع الداخلية ──────────────────────────────────────────────────────

export type DeveloperType =
  | 'ENTERPRISE_COMPANY'
  | 'STANDARD_COMPANY'
  | 'CERTIFIED_FREELANCER'
  | 'ACADEMIC'
  | 'INTERNAL_PARTNER';

export type DeveloperStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_REVIEW' | 'REVOKED';
export type PlanType = 'DEVELOPER_ENTERPRISE' | 'DEVELOPER_STANDARD' | 'COMMUNITY' | 'DIRECT_ENTERPRISE';
export type LicenseStatus = 'ACTIVE' | 'SUSPENDED' | 'GRACE_PERIOD' | 'EXPIRED' | 'REVOKED';

export type FeatureKey =
  | 'AGENT_ENGINE'
  | 'WORKFLOW_ENGINE'
  | 'SWARM_GOVERNANCE'
  | 'CONNECTOR_SDK'
  | 'CORE_CAPABILITIES_API'
  | 'AUDIT_BROKER'
  | 'MULTI_TENANT_API'
  | 'ADVANCED_ANALYTICS'
  | 'MARKETPLACE_PUBLISH';

export interface EntitlementGrant {
  entitlement_id: string;
  license_id: string;
  feature_key: FeatureKey;
  is_enabled: boolean;
  scope_limit: string | null;
  granted_at: string;
  granted_by: string;
}

export interface DeveloperLicense {
  license_id: string;
  developer_id: string;
  company_name: string;
  plan_type: PlanType;
  status: LicenseStatus;
  issued_at: string;
  expires_at: string | null;
  max_deployments: number;
  max_api_calls_month: number;
  mc_entitlement_grants?: EntitlementGrant[];
}

export interface DeveloperCompany {
  developer_id: string;
  company_name: string;
  contact_email: string;
  developer_type: DeveloperType;
  status: DeveloperStatus;
  public_key_ed25519: string | null;
  website_url: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  mc_developer_licenses?: DeveloperLicense[];
}

// ── خريطة الاستحقاقات لكل خطة ────────────────────────────────────────────

const PLAN_ENTITLEMENTS: Record<PlanType, FeatureKey[]> = {
  DEVELOPER_ENTERPRISE: [
    'AGENT_ENGINE', 'WORKFLOW_ENGINE', 'SWARM_GOVERNANCE',
    'CONNECTOR_SDK', 'CORE_CAPABILITIES_API', 'AUDIT_BROKER',
    'MULTI_TENANT_API', 'ADVANCED_ANALYTICS', 'MARKETPLACE_PUBLISH',
  ],
  DEVELOPER_STANDARD: [
    'AGENT_ENGINE', 'WORKFLOW_ENGINE',
    'CONNECTOR_SDK', 'CORE_CAPABILITIES_API', 'MARKETPLACE_PUBLISH',
  ],
  COMMUNITY: ['AGENT_ENGINE', 'WORKFLOW_ENGINE'],
  DIRECT_ENTERPRISE: [
    'AGENT_ENGINE', 'WORKFLOW_ENGINE', 'SWARM_GOVERNANCE',
    'CONNECTOR_SDK', 'CORE_CAPABILITIES_API', 'AUDIT_BROKER',
  ],
};

// ── Service ───────────────────────────────────────────────────────────────

export const developerService = {

  /**
   * جلب كل المطورين مع تراخيصهم واستحقاقاتهم
   */
  async listAll(): Promise<DeveloperCompany[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_developer_companies')
      .select(`
        *,
        mc_developer_licenses (
          *,
          mc_entitlement_grants (*)
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[developerService.listAll]', error.message);
      return [];
    }
    return (data ?? []) as DeveloperCompany[];
  },

  /**
   * جلب مطور واحد بالتفصيل الكامل
   */
  async getById(developerId: string): Promise<DeveloperCompany | null> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_developer_companies')
      .select(`
        *,
        mc_developer_licenses (
          *,
          mc_entitlement_grants (*)
        )
      `)
      .eq('developer_id', developerId)
      .single();

    if (error) {
      console.error('[developerService.getById]', error.message);
      return null;
    }
    return data as DeveloperCompany;
  },

  /**
   * تسجيل مطور جديد + إصدار ترخيص + منح الاستحقاقات
   * عملية ذرية: إذا فشل أي خطوة يُسجَّل الخطأ ويُرمى
   */
  async register(params: {
    companyName: string;
    contactEmail: string;
    developerType: DeveloperType;
    planType: PlanType;
  }): Promise<{ developer: DeveloperCompany; license: DeveloperLicense }> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const developerId = `dev_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const licenseId   = `lic_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt   = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    // 1. إنشاء الشركة
    const { data: dev, error: devErr } = await client
      .from('mc_developer_companies')
      .insert({
        developer_id:   developerId,
        company_name:   params.companyName,
        contact_email:  params.contactEmail,
        developer_type: params.developerType,
        status:         'ACTIVE',
      })
      .select()
      .single();
    if (devErr) throw new Error(`[developerService.register] Developer insert failed: ${devErr.message}`);

    // 2. إصدار الترخيص
    const { data: lic, error: licErr } = await client
      .from('mc_developer_licenses')
      .insert({
        license_id:   licenseId,
        developer_id: developerId,
        company_name: params.companyName,
        plan_type:    params.planType,
        status:       'ACTIVE',
        expires_at:   expiresAt,
      })
      .select()
      .single();
    if (licErr) throw new Error(`[developerService.register] License insert failed: ${licErr.message}`);

    // 3. منح الاستحقاقات حسب الخطة
    const features = PLAN_ENTITLEMENTS[params.planType] ?? ['AGENT_ENGINE'];
    const entitlementRows = features.map((fk) => ({
      license_id:   licenseId,
      feature_key:  fk,
      is_enabled:   true,
      granted_by:   'MOTHER_CORE_ADMIN',
    }));
    const { error: entErr } = await client.from('mc_entitlement_grants').insert(entitlementRows);
    if (entErr) throw new Error(`[developerService.register] Entitlement insert failed: ${entErr.message}`);

    // 4. تسجيل الحدث في Timeline
    await logMCEvent({
      event_type:  'DEVELOPER_REGISTERED',
      entity_type: 'DEVELOPER',
      entity_id:   developerId,
      summary:     `تم تسجيل ${params.companyName} (${params.developerType}) وإصدار ترخيص ${params.planType}`,
      payload:     { developer_id: developerId, license_id: licenseId, plan_type: params.planType },
    });

    return {
      developer: dev as DeveloperCompany,
      license:   lic as DeveloperLicense,
    };
  },

  /**
   * تغيير حالة المطور (ACTIVE / SUSPENDED / REVOKED)
   */
  async updateStatus(
    developerId: string,
    newStatus: DeveloperStatus,
    reason: string
  ): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_developer_companies')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('developer_id', developerId);
    if (error) throw new Error(`[developerService.updateStatus] ${error.message}`);

    await logMCEvent({
      event_type:  `DEVELOPER_${newStatus}`,
      entity_type: 'DEVELOPER',
      entity_id:   developerId,
      summary:     `تغيير حالة المطور إلى ${newStatus}`,
      payload:     { reason, new_status: newStatus },
    });
  },

  /**
   * تغيير حالة الترخيص (ACTIVE / SUSPENDED / GRACE_PERIOD / REVOKED)
   */
  async updateLicenseStatus(
    licenseId:   string,
    developerId: string,
    newStatus:   LicenseStatus,
    reason:      string
  ): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_developer_licenses')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('license_id', licenseId);
    if (error) throw new Error(`[developerService.updateLicenseStatus] ${error.message}`);

    await logMCEvent({
      event_type:  `LICENSE_${newStatus}`,
      entity_type: 'LICENSE',
      entity_id:   licenseId,
      summary:     `تغيير حالة الترخيص إلى ${newStatus}`,
      payload:     { reason, developer_id: developerId, license_id: licenseId },
    });
  },

  /**
   * تبديل استحقاق معين ON/OFF
   */
  async toggleEntitlement(
    entitlementId: string,
    licenseId:     string,
    featureKey:    FeatureKey,
    isEnabled:     boolean
  ): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_entitlement_grants')
      .update({ is_enabled: isEnabled })
      .eq('entitlement_id', entitlementId);
    if (error) throw new Error(`[developerService.toggleEntitlement] ${error.message}`);

    await logMCEvent({
      event_type:  isEnabled ? 'ENTITLEMENT_GRANTED' : 'ENTITLEMENT_REVOKED',
      entity_type: 'ENTITLEMENT',
      entity_id:   entitlementId,
      summary:     `${featureKey} → ${isEnabled ? 'ENABLED' : 'DISABLED'}`,
      payload:     { license_id: licenseId, feature_key: featureKey, is_enabled: isEnabled },
    });
  },
};
