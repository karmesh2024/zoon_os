/**
 * Zoon Enterprise AI OS v3.1.4 — Mother Core Domain Types
 * Sovereign Control, Trust, Licensing & Distribution Plane
 */

export type LicenseStatus = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'REVOKED';

export type PlanType =
  | 'DEVELOPER_ENTERPRISE'
  | 'DEVELOPER_STANDARD'
  | 'COMMUNITY'
  | 'DIRECT_ENTERPRISE';

export type FeatureKey =
  | 'AGENT_ENGINE'
  | 'WORKFLOW_ENGINE'
  | 'CONNECTOR_SDK'
  | 'CORE_CAPABILITIES_API'
  | 'SWARM_GOVERNANCE'
  | 'AUDIT_BROKER';

export interface EntitlementGrant {
  entitlement_id: string;
  feature_key: FeatureKey;
  is_enabled: boolean;
  quota_limit?: number;
  notes?: string;
}

export interface DeveloperCompany {
  developer_id: string;
  company_name: string;
  contact_email: string;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  public_key_ed25519?: string;
  website_url?: string;
}

export interface DeveloperLicense {
  license_id: string;
  developer_id: string;
  company_name: string;
  plan_type: PlanType;
  status: LicenseStatus;
  issued_at: string;
  expires_at: string;
  entitlements: EntitlementGrant[];
  max_customer_deployments: number;
  active_deployments_count: number;
  license_token?: string;
}

export interface CoreProductRelease {
  release_id: string;
  product_name: string;
  version: string;
  release_type: 'STABLE' | 'BETA' | 'LTS';
  release_notes: string;
  released_at: string;
  download_url?: string;
  sha256_checksum: string;
  is_current_lts: boolean;
}

export interface DeploymentNodeRecord {
  deployment_id: string;
  developer_id?: string;
  customer_id: string;
  customer_name: string;
  zoon_version: string;
  environment: 'PRODUCTION' | 'STAGING' | 'SANDBOX';
  installed_at: string;
  last_heartbeat_at: string;
  status: 'ONLINE' | 'OFFLINE' | 'MAINTENANCE';
  active_agents_count: number;
  active_connections_count: number;
  telemetry_health_score: number;
}

export interface CommercialSettlementRecord {
  settlement_id: string;
  developer_id: string;
  company_name: string;
  billing_period: string; // e.g., "2026-09"
  total_active_licenses: number;
  gross_revenue_sar: number;
  zoon_platform_share_pct: number;
  zoon_share_amount_sar: number;
  developer_share_amount_sar: number;
  payment_status: 'PENDING' | 'SETTLED' | 'OVERDUE';
  generated_at: string;
}

export interface MotherCoreStats {
  total_registered_developers: number;
  total_active_licenses: number;
  total_fleet_deployments: number;
  total_gross_revenue_sar: number;
  total_zoon_platform_revenue_sar: number;
  active_releases_count: number;
}
