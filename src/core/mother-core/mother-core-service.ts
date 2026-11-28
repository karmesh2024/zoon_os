/**
 * Zoon Enterprise AI OS v3.1 — Mother Core Central Service
 * Sovereign Control, Trust, Licensing, Fleet, Data Governance & Commercial Engine
 */

import {
  DeveloperCompany,
  DeveloperLicense,
  EntitlementGrant,
  CoreProductRelease,
  DeploymentNodeRecord,
  CommercialSettlementRecord,
  MotherCoreStats,
  LicenseStatus,
  PlanType,
} from './types';
import {
  DataContributionPolicyContract,
  MotherCoreEntitlementContract,
  FeatureKey,
  DataClass,
  validateEntitlementContract,
  validateDataContributionPolicy,
} from './constitutional-contracts';
import { CrlRevocationService, KillSwitchLevel, RevokedEntry } from './crl-revocation-service';
import { RuntimeEnforcementGate, RuntimeEvaluationResult } from './runtime-enforcement-gate';

type MotherCoreListener = () => void;

const STORAGE_KEY_MOTHER_CORE = 'zoon_mother_core_store_v3';

export class MotherCoreService {
  private static developersMap: Map<string, DeveloperCompany> = new Map();
  private static licensesMap: Map<string, DeveloperLicense> = new Map();
  private static releasesMap: Map<string, CoreProductRelease> = new Map();
  private static deploymentsMap: Map<string, DeploymentNodeRecord> = new Map();
  private static settlementsMap: Map<string, CommercialSettlementRecord> = new Map();
  private static dataPoliciesMap: Map<string, DataContributionPolicyContract> = new Map();

  private static listeners: Set<MotherCoreListener> = new Set();
  private static isInitialized = false;

  public static subscribe(listener: MotherCoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notify() {
    this.listeners.forEach((l) => {
      try {
        l();
      } catch {
        // ignore errors
      }
    });
  }

  /**
   * Initializes seed data and syncs with localStorage if available.
   */
  public static init() {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.seedDefaults();
    this.syncFromLocalStorage();
  }

  private static seedDefaults() {
    // 1. Default Developer Companies
    const dev1: DeveloperCompany = {
      developer_id: 'dev_alpha_101',
      company_name: 'شركة حلول البرمجيات المتقدمة (Alpha Dev Corp)',
      contact_email: 'dev@alphacorp.sa',
      status: 'ACTIVE',
      created_at: '2026-08-01T10:00:00Z',
      public_key_ed25519: 'ed25519_pk_alpha_9942a',
      website_url: 'https://alphacorp.dev',
    };
    const dev2: DeveloperCompany = {
      developer_id: 'dev_beta_202',
      company_name: 'شركة تقنيات المستقبل للحلول المؤسسية (Beta Tech)',
      contact_email: 'info@betatech.sa',
      status: 'ACTIVE',
      created_at: '2026-08-15T12:00:00Z',
      public_key_ed25519: 'ed25519_pk_beta_8831b',
      website_url: 'https://betatech.sa',
    };
    this.developersMap.set(dev1.developer_id, dev1);
    this.developersMap.set(dev2.developer_id, dev2);

    // 2. Default Licenses & Entitlements
    const lic1: DeveloperLicense = {
      license_id: 'lic-alpha-2026-001',
      developer_id: 'dev_alpha_101',
      company_name: dev1.company_name,
      plan_type: 'DEVELOPER_ENTERPRISE',
      status: 'ACTIVE',
      issued_at: '2026-08-01T10:00:00Z',
      expires_at: '2027-08-01T10:00:00Z',
      max_customer_deployments: 50,
      active_deployments_count: 3,
      license_token: 'zoon_lic_tok_alpha_9942_enterprise',
      entitlements: [
        { entitlement_id: 'ent-1', feature_key: 'AGENT_ENGINE', is_enabled: true, quota_limit: 100 },
        { entitlement_id: 'ent-2', feature_key: 'WORKFLOW_ENGINE', is_enabled: true, quota_limit: 50 },
        { entitlement_id: 'ent-3', feature_key: 'CONNECTOR_SDK', is_enabled: true },
        { entitlement_id: 'ent-4', feature_key: 'CORE_CAPABILITIES_API', is_enabled: true },
        { entitlement_id: 'ent-5', feature_key: 'SWARM_GOVERNANCE', is_enabled: true },
        { entitlement_id: 'ent-6', feature_key: 'AUDIT_BROKER', is_enabled: true },
      ],
    };

    const lic2: DeveloperLicense = {
      license_id: 'lic-beta-2026-002',
      developer_id: 'dev_beta_202',
      company_name: dev2.company_name,
      plan_type: 'DEVELOPER_STANDARD',
      status: 'ACTIVE',
      issued_at: '2026-08-15T12:00:00Z',
      expires_at: '2027-02-15T12:00:00Z',
      max_customer_deployments: 10,
      active_deployments_count: 1,
      license_token: 'zoon_lic_tok_beta_8831_standard',
      entitlements: [
        { entitlement_id: 'ent-10', feature_key: 'AGENT_ENGINE', is_enabled: true, quota_limit: 20 },
        { entitlement_id: 'ent-11', feature_key: 'WORKFLOW_ENGINE', is_enabled: true, quota_limit: 10 },
        { entitlement_id: 'ent-12', feature_key: 'CONNECTOR_SDK', is_enabled: true },
        { entitlement_id: 'ent-13', feature_key: 'CORE_CAPABILITIES_API', is_enabled: true },
        { entitlement_id: 'ent-14', feature_key: 'SWARM_GOVERNANCE', is_enabled: false, notes: 'يتطلب ترقية إلى خطة ENTERPRISE' },
        { entitlement_id: 'ent-15', feature_key: 'AUDIT_BROKER', is_enabled: true },
      ],
    };
    this.licensesMap.set(lic1.license_id, lic1);
    this.licensesMap.set(lic2.license_id, lic2);

    // 3. Default Core Product Releases
    const rel1: CoreProductRelease = {
      release_id: 'rel-zoon-v3.1.4',
      product_name: 'Zoon Sovereign Enterprise AI OS',
      version: 'v3.1.4',
      release_type: 'LTS',
      release_notes: 'إصدار الدعم طويل الأجل لحوكمة اتصالات الأنظمة المؤسسية وبوابة BD-CONNECT مع دعم V3.1',
      released_at: '2026-09-01T00:00:00Z',
      sha256_checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      is_current_lts: true,
      download_url: 'https://releases.zoon-os.internal/v3.1.4/zoon-core-v3.1.4.tar.gz',
    };
    this.releasesMap.set(rel1.release_id, rel1);

    // 4. Default Fleet Deployments
    const dep1: DeploymentNodeRecord = {
      deployment_id: 'dep-ghannam-procurement',
      developer_id: 'dev_alpha_101',
      customer_id: 'cust-ghannam-const',
      customer_name: 'شركة الغنام للمقاولات',
      zoon_version: 'v3.1.4',
      environment: 'PRODUCTION',
      installed_at: '2026-08-10T09:00:00Z',
      last_heartbeat_at: new Date().toISOString(),
      status: 'ONLINE',
      active_agents_count: 4,
      active_connections_count: 2,
      telemetry_health_score: 98,
    };
    this.deploymentsMap.set(dep1.deployment_id, dep1);

    // 5. Default Commercial Settlements
    const set1: CommercialSettlementRecord = {
      settlement_id: 'set-2026-08-alpha',
      developer_id: 'dev_alpha_101',
      company_name: dev1.company_name,
      billing_period: '2026-08',
      total_active_licenses: 3,
      gross_revenue_sar: 120000,
      zoon_platform_share_pct: 20,
      zoon_share_amount_sar: 24000,
      developer_share_amount_sar: 96000,
      payment_status: 'SETTLED',
      generated_at: '2026-09-01T00:00:00Z',
    };
    this.settlementsMap.set(set1.settlement_id, set1);

    // 6. Default Data Contribution Policies (V3.1)
    const pol1: DataContributionPolicyContract = {
      policy_id: 'pol-ghannam-prod-optin',
      schema_version: '3.1',
      tenant_id: 'cust-ghannam-const',
      developer_id: 'dev_alpha_101',
      trial_mode: 'REAL_BUSINESS_OPT_IN',
      allow_academy_evaluation_use: true,
      allow_model_fine_tuning: false,
      anonymization_level: 'FULL_ANONYMIZATION',
      data_retention_days: 90,
      opt_in_timestamp: '2026-08-10T10:00:00Z',
      opt_in_business_signer: 'إدارة سلاسل الإمداد — شركة الغنام',
      opt_in_connection_signer: 'فريق أمن المعلومات وIT Services',
    };
    this.dataPoliciesMap.set(pol1.policy_id, pol1);
  }

  private static syncToLocalStorage() {
    if (typeof window === 'undefined') return;
    try {
      const data = {
        developers: Array.from(this.developersMap.values()),
        licenses: Array.from(this.licensesMap.values()),
        releases: Array.from(this.releasesMap.values()),
        deployments: Array.from(this.deploymentsMap.values()),
        settlements: Array.from(this.settlementsMap.values()),
        dataPolicies: Array.from(this.dataPoliciesMap.values()),
      };
      localStorage.setItem(STORAGE_KEY_MOTHER_CORE, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  private static syncFromLocalStorage() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MOTHER_CORE);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed.developers) {
        this.developersMap.clear();
        parsed.developers.forEach((d: DeveloperCompany) => this.developersMap.set(d.developer_id, d));
      }
      if (parsed.licenses) {
        this.licensesMap.clear();
        parsed.licenses.forEach((l: DeveloperLicense) => this.licensesMap.set(l.license_id, l));
      }
      if (parsed.releases) {
        this.releasesMap.clear();
        parsed.releases.forEach((r: CoreProductRelease) => this.releasesMap.set(r.release_id, r));
      }
      if (parsed.deployments) {
        this.deploymentsMap.clear();
        parsed.deployments.forEach((dep: DeploymentNodeRecord) => this.deploymentsMap.set(dep.deployment_id, dep));
      }
      if (parsed.settlements) {
        this.settlementsMap.clear();
        parsed.settlements.forEach((s: CommercialSettlementRecord) => this.settlementsMap.set(s.settlement_id, s));
      }
      if (parsed.dataPolicies) {
        this.dataPoliciesMap.clear();
        parsed.dataPolicies.forEach((p: DataContributionPolicyContract) => this.dataPoliciesMap.set(p.policy_id, p));
      }
    } catch {
      // ignore
    }
  }

  // ── DEVELOPER COMPANIES & LICENSING ────────────────────────────

  public static listDeveloperCompanies(): DeveloperCompany[] {
    this.init();
    return Array.from(this.developersMap.values());
  }

  public static registerDeveloperCompany({
    companyName,
    contactEmail,
    planType = 'DEVELOPER_STANDARD',
    websiteUrl,
  }: {
    companyName: string;
    contactEmail: string;
    planType?: PlanType;
    websiteUrl?: string;
  }): { company: DeveloperCompany; license: DeveloperLicense } {
    this.init();
    const devId = `dev_${Math.floor(100 + Math.random() * 900)}_${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    const company: DeveloperCompany = {
      developer_id: devId,
      company_name: companyName,
      contact_email: contactEmail,
      status: 'ACTIVE',
      created_at: now,
      public_key_ed25519: `ed25519_pk_${devId}_${Math.floor(1000 + Math.random() * 9000)}`,
      website_url: websiteUrl,
    };
    this.developersMap.set(devId, company);

    const license = this.issueLicense({
      developerId: devId,
      planType,
      durationDays: 365,
    });

    this.syncToLocalStorage();
    this.notify();
    return { company, license };
  }

  public static listLicenses(): DeveloperLicense[] {
    this.init();
    return Array.from(this.licensesMap.values());
  }

  public static getLicenseByDeveloperId(developerId: string): DeveloperLicense | undefined {
    this.init();
    return Array.from(this.licensesMap.values()).find((l) => l.developer_id === developerId);
  }

  public static validateLicenseToken(licenseToken: string): { isValid: boolean; license?: DeveloperLicense; reason?: string } {
    this.init();
    const lic = Array.from(this.licensesMap.values()).find((l) => l.license_token === licenseToken);
    if (!lic) return { isValid: false, reason: 'INVALID_TOKEN' };
    if (lic.status !== 'ACTIVE') return { isValid: false, reason: `LICENSE_STATUS_${lic.status}` };
    if (new Date(lic.expires_at).getTime() < Date.now()) return { isValid: false, reason: 'LICENSE_EXPIRED' };
    return { isValid: true, license: lic };
  }

  public static issueLicense({
    developerId,
    planType,
    durationDays = 365,
    maxDeployments,
  }: {
    developerId: string;
    planType: PlanType;
    durationDays?: number;
    maxDeployments?: number;
  }): DeveloperLicense {
    this.init();
    const dev = this.developersMap.get(developerId);
    const companyName = dev ? dev.company_name : 'Developer Company';

    const now = new Date();
    const expires = new Date(now.getTime() + durationDays * 86400000);
    const licenseId = `lic-${developerId.substring(0, 8)}-${Date.now().toString(36)}`;
    const isEnterprise = planType === 'DEVELOPER_ENTERPRISE' || planType === 'DIRECT_ENTERPRISE';

    const entitlements: EntitlementGrant[] = [
      { entitlement_id: 'ent-1', feature_key: 'AGENT_ENGINE', is_enabled: true, quota_limit: isEnterprise ? 100 : 20 },
      { entitlement_id: 'ent-2', feature_key: 'WORKFLOW_ENGINE', is_enabled: true, quota_limit: isEnterprise ? 50 : 10 },
      { entitlement_id: 'ent-3', feature_key: 'CONNECTOR_SDK', is_enabled: true },
      { entitlement_id: 'ent-4', feature_key: 'CORE_CAPABILITIES_API', is_enabled: true },
      { entitlement_id: 'ent-5', feature_key: 'SWARM_GOVERNANCE', is_enabled: isEnterprise, notes: isEnterprise ? undefined : 'تتطلب خطة ENTERPRISE' },
      { entitlement_id: 'ent-6', feature_key: 'AUDIT_BROKER', is_enabled: true },
    ];

    const license: DeveloperLicense = {
      license_id: licenseId,
      developer_id: developerId,
      company_name: companyName,
      plan_type: planType,
      status: 'ACTIVE',
      issued_at: now.toISOString(),
      expires_at: expires.toISOString(),
      entitlements,
      max_customer_deployments: maxDeployments || (isEnterprise ? 50 : 10),
      active_deployments_count: 0,
      license_token: `zoon_lic_tok_${licenseId}`,
    };

    this.licensesMap.set(licenseId, license);
    this.syncToLocalStorage();
    this.notify();
    return license;
  }

  public static updateLicenseStatus(licenseId: string, status: LicenseStatus): DeveloperLicense {
    this.init();
    const lic = this.licensesMap.get(licenseId);
    if (!lic) throw new Error(`License not found: ${licenseId}`);
    lic.status = status;
    this.licensesMap.set(licenseId, lic);
    this.syncToLocalStorage();
    this.notify();
    return lic;
  }

  // ── DATA CONTRIBUTION POLICIES (V3.1) ─────────────────────────────

  public static listDataContributionPolicies(): DataContributionPolicyContract[] {
    this.init();
    return Array.from(this.dataPoliciesMap.values());
  }

  public static registerDataContributionPolicy(
    policy: DataContributionPolicyContract
  ): DataContributionPolicyContract {
    this.init();
    const validation = validateDataContributionPolicy(policy);
    if (!validation.success) {
      throw new Error(`Data Contribution Policy validation failed: ${validation.error}`);
    }
    this.dataPoliciesMap.set(policy.policy_id, validation.data!);
    this.syncToLocalStorage();
    this.notify();
    return validation.data!;
  }

  // ── RUNTIME ENFORCEMENT & EVALUATION (4-LAYER CHAIN) ─────────────

  public static evaluateRuntimeCapability({
    developerId,
    tenantId,
    deploymentId,
    featureKey,
    dataClass,
  }: {
    developerId: string;
    tenantId: string;
    deploymentId?: string;
    featureKey: FeatureKey;
    dataClass: DataClass;
  }): RuntimeEvaluationResult {
    this.init();
    const devLic = this.getLicenseByDeveloperId(developerId);
    const dataPolicy = Array.from(this.dataPoliciesMap.values()).find((p) => p.tenant_id === tenantId);

    let licenseContract: MotherCoreEntitlementContract | undefined = undefined;
    if (devLic) {
      licenseContract = {
        contract_id: devLic.license_id,
        schema_version: '3.1',
        developer_id: devLic.developer_id,
        company_name: devLic.company_name,
        license_status: devLic.status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED',
        plan_tier: devLic.plan_type.includes('ENTERPRISE') ? 'ENTERPRISE' : 'PROFESSIONAL',
        signed_offline_token: devLic.license_token || 'ed25519_jwt_token_sample',
        token_ttl_hours: 24,
        entitlements: devLic.entitlements.map((e) => ({
          feature_key: e.feature_key as FeatureKey,
          is_enabled: e.is_enabled,
          quota_limit: e.quota_limit,
          quota_used: 0,
        })),
        issued_at: devLic.issued_at,
        expires_at: devLic.expires_at,
        grace_period_days: 30,
      };
    }

    return RuntimeEnforcementGate.evaluateExecution({
      developer_id: developerId,
      tenant_id: tenantId,
      deployment_id: deploymentId,
      feature_key: featureKey,
      data_class: dataClass,
      license_contract: licenseContract,
      data_policy_contract: dataPolicy,
    });
  }

  // ── CRL & EMERGENCY KILL SWITCH MANAGEMENT ───────────────────────

  public static listRevocations(): RevokedEntry[] {
    return CrlRevocationService.listRevocations();
  }

  public static triggerEmergencyKillSwitch({
    targetId,
    level,
    reason,
  }: {
    targetId: string;
    level: KillSwitchLevel;
    reason: string;
  }): RevokedEntry {
    const entry = CrlRevocationService.revokeTarget({ targetId, level, reason });
    this.notify();
    return entry;
  }

  // ── CORE PRODUCT RELEASES ─────────────────────────────────────────

  public static listProductReleases(): CoreProductRelease[] {
    this.init();
    return Array.from(this.releasesMap.values()).sort(
      (a, b) => new Date(b.released_at).getTime() - new Date(a.released_at).getTime()
    );
  }

  public static registerProductRelease({
    productName = 'Zoon Sovereign Enterprise AI OS',
    version,
    releaseType = 'STABLE',
    releaseNotes,
    downloadUrl,
  }: {
    productName?: string;
    version: string;
    releaseType?: 'STABLE' | 'BETA' | 'LTS';
    releaseNotes: string;
    downloadUrl?: string;
  }): CoreProductRelease {
    this.init();
    const relId = `rel-zoon-${version.toLowerCase()}`;
    const release: CoreProductRelease = {
      release_id: relId,
      product_name: productName,
      version,
      release_type: releaseType,
      release_notes: releaseNotes,
      released_at: new Date().toISOString(),
      download_url: downloadUrl || `https://releases.zoon-os.internal/${version}/zoon-core-${version}.tar.gz`,
      sha256_checksum: `sha256_${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`,
      is_current_lts: releaseType === 'LTS',
    };

    if (releaseType === 'LTS') {
      this.releasesMap.forEach((r) => {
        r.is_current_lts = false;
      });
    }

    this.releasesMap.set(relId, release);
    this.syncToLocalStorage();
    this.notify();
    return release;
  }

  // ── FLEET DEPLOYMENT REGISTRY ──────────────────────────────────────

  public static listDeploymentNodes(): DeploymentNodeRecord[] {
    this.init();
    return Array.from(this.deploymentsMap.values()).sort(
      (a, b) => new Date(b.last_heartbeat_at).getTime() - new Date(a.last_heartbeat_at).getTime()
    );
  }

  public static registerDeploymentNode({
    customerName,
    developerId,
    environment = 'PRODUCTION',
    zoonVersion = 'v3.1.4',
  }: {
    customerName: string;
    developerId?: string;
    environment?: 'PRODUCTION' | 'STAGING' | 'SANDBOX';
    zoonVersion?: string;
  }): DeploymentNodeRecord {
    this.init();
    const depId = `dep-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();

    const node: DeploymentNodeRecord = {
      deployment_id: depId,
      developer_id: developerId,
      customer_id: `cust-${Math.floor(1000 + Math.random() * 9000)}`,
      customer_name: customerName,
      zoon_version: zoonVersion,
      environment,
      installed_at: now,
      last_heartbeat_at: now,
      status: 'ONLINE',
      active_agents_count: Math.floor(1 + Math.random() * 5),
      active_connections_count: Math.floor(1 + Math.random() * 3),
      telemetry_health_score: 100,
    };

    this.deploymentsMap.set(depId, node);

    if (developerId) {
      const lic = this.getLicenseByDeveloperId(developerId);
      if (lic) {
        lic.active_deployments_count = (lic.active_deployments_count || 0) + 1;
        this.licensesMap.set(lic.license_id, lic);
      }
    }

    this.syncToLocalStorage();
    this.notify();
    return node;
  }

  // ── COMMERCIAL LEDGER & REVENUE SETTLEMENTS ────────────────────────

  public static listCommercialSettlements(): CommercialSettlementRecord[] {
    this.init();
    return Array.from(this.settlementsMap.values()).sort(
      (a, b) => new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime()
    );
  }

  public static generateCommercialSettlement({
    developerId,
    billingPeriod = '2026-09',
    grossRevenueSar,
    zoonSharePct = 20,
  }: {
    developerId: string;
    billingPeriod?: string;
    grossRevenueSar: number;
    zoonSharePct?: number;
  }): CommercialSettlementRecord {
    this.init();
    const dev = this.developersMap.get(developerId);
    const companyName = dev ? dev.company_name : 'Developer Company';

    const zoonShareAmount = Math.round((grossRevenueSar * zoonSharePct) / 100);
    const developerShareAmount = grossRevenueSar - zoonShareAmount;
    const settlementId = `set-${billingPeriod}-${developerId.substring(0, 6)}-${Math.floor(100 + Math.random() * 900)}`;
    const lic = this.getLicenseByDeveloperId(developerId);

    const settlement: CommercialSettlementRecord = {
      settlement_id: settlementId,
      developer_id: developerId,
      company_name: companyName,
      billing_period: billingPeriod,
      total_active_licenses: lic ? lic.active_deployments_count || 1 : 1,
      gross_revenue_sar: grossRevenueSar,
      zoon_platform_share_pct: zoonSharePct,
      zoon_share_amount_sar: zoonShareAmount,
      developer_share_amount_sar: developerShareAmount,
      payment_status: 'PENDING',
      generated_at: new Date().toISOString(),
    };

    this.settlementsMap.set(settlementId, settlement);
    this.syncToLocalStorage();
    this.notify();
    return settlement;
  }

  public static updateSettlementPaymentStatus(
    settlementId: string,
    status: 'PENDING' | 'SETTLED' | 'OVERDUE'
  ): CommercialSettlementRecord {
    this.init();
    const set = this.settlementsMap.get(settlementId);
    if (!set) throw new Error(`Settlement not found: ${settlementId}`);
    set.payment_status = status;
    this.settlementsMap.set(settlementId, set);
    this.syncToLocalStorage();
    this.notify();
    return set;
  }

  // ── MOTHER CORE DASHBOARD STATS ────────────────────────────────────

  public static getMotherCoreStats(): MotherCoreStats {
    this.init();
    const devs = Array.from(this.developersMap.values());
    const lics = Array.from(this.licensesMap.values());
    const deps = Array.from(this.deploymentsMap.values());
    const sets = Array.from(this.settlementsMap.values());
    const rels = Array.from(this.releasesMap.values());

    const activeLics = lics.filter((l) => l.status === 'ACTIVE').length;
    const grossRev = sets.reduce((sum, s) => sum + s.gross_revenue_sar, 0);
    const platformRev = sets.reduce((sum, s) => sum + s.zoon_share_amount_sar, 0);

    return {
      total_registered_developers: devs.length,
      total_active_licenses: activeLics,
      total_fleet_deployments: deps.length,
      total_gross_revenue_sar: grossRev,
      total_zoon_platform_revenue_sar: platformRev,
      active_releases_count: rels.length,
    };
  }
}
