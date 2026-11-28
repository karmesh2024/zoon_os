import crypto from 'crypto';
import { ExtensionRegistryManager, RegistryRecord } from '../core/extension/extension-registry';
import { DeveloperTrustManager } from '../core/extension/developer-trust';
import { ExtensionManifest } from '../core/extension/manifest-schema';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C5
 * Marketplace Service & Domain Backend
 * 
 * المبدأ المعماري الصارم:
 * Tenant Consent & Installation ≠ Automatic Execution Authority.
 * Installed extensions remain governed by Invocation-time Policy & Sandbox Isolation!
 */

export type ExtensionCategory = 'PROCUREMENT' | 'LOGISTICS' | 'FINANCE' | 'AI_ANALYTICS' | 'GENERAL';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface MarketplaceExtensionSummary {
  extension_id: string;
  version: string;
  name: string;
  description: string;
  publisher_id: string;
  publisher_name: string;
  trust_tier: 'COMMUNITY' | 'VERIFIED' | 'ENTERPRISE' | 'INTERNAL';
  category: ExtensionCategory;
  risk_level: RiskLevel;
  capabilities_count: number;
  capabilities_summary: string[];
  registered_at: string;
  status: 'ACTIVE' | 'REVOKED' | 'DEPRECATED';
  manifest_json: unknown;
  icon?: string;
}

export interface TenantExtensionBinding {
  binding_id: string;
  tenant_id: string;
  extension_id: string;
  installed_version: string;
  status: 'INSTALLED' | 'DISABLED' | 'SUSPENDED';
  granted_capabilities: string[];
  installed_at: string;
  installed_by_user_id: string;
  consent_given: boolean;
  consent_timestamp: string;
}

export interface TenantConsentRequest {
  tenant_id: string;
  extension_id: string;
  version: string;
  user_id: string;
  accepted_capabilities: string[];
}

export class MarketplaceService {
  private static tenantBindings: Map<string, TenantExtensionBinding> = new Map(); // bindingKey: `${tenantId}:${extensionId}`

  private static makeBindingKey(tenantId: string, extensionId: string): string {
    return `${tenantId}:${extensionId}`;
  }

  // --- 1. MARKETPLACE CATALOG & SEARCH ---

  static listExtensions(filter?: {
    category?: ExtensionCategory;
    search?: string;
    trust_tier?: string;
  }): MarketplaceExtensionSummary[] {
    const rawRecords: RegistryRecord[] = Array.from(
      (ExtensionRegistryManager as any).registry.values()
    );

    const summaries: MarketplaceExtensionSummary[] = [];

    for (const record of rawRecords) {
      if (record.status !== 'ACTIVE') continue;

      const manifest = record.manifest_json as ExtensionManifest;
      const capabilities = manifest?.capabilities || [];

      // Determine category from extension_id or manifest
      let category: ExtensionCategory = 'GENERAL';
      if (record.extension_id.includes('procurement')) category = 'PROCUREMENT';
      else if (record.extension_id.includes('logistics')) category = 'LOGISTICS';
      else if (record.extension_id.includes('finance')) category = 'FINANCE';
      else if (record.extension_id.includes('ai') || record.extension_id.includes('delay')) category = 'AI_ANALYTICS';

      // Determine risk level based on network/credentials/capabilities
      let riskLevel: RiskLevel = 'LOW';
      if (manifest?.network?.egress) riskLevel = 'HIGH';
      if (manifest?.credentials?.mode === 'HOST_MEDIATED') riskLevel = 'MEDIUM';
      if (capabilities.some((c) => c.operation === 'WRITE' || c.operation === 'EXECUTE')) riskLevel = 'HIGH';

      const summary: MarketplaceExtensionSummary = {
        extension_id: record.extension_id,
        version: record.version,
        name: record.extension_id.split('.').pop()?.replace(/[-_]/g, ' ').toUpperCase() || record.extension_id,
        description: `Enterprise AI extension for ${category.toLowerCase()} operations.`,
        publisher_id: record.developer_id,
        publisher_name: `Verified Org (${record.developer_id})`,
        trust_tier: 'VERIFIED',
        category,
        risk_level: riskLevel,
        capabilities_count: capabilities.length,
        capabilities_summary: capabilities.map((c) => `${c.operation}: ${c.capability_id}`),
        registered_at: record.registered_at,
        status: record.status,
        manifest_json: record.manifest_json,
      };

      // Filter checks
      if (filter?.category && summary.category !== filter.category) continue;
      if (filter?.search) {
        const query = filter.search.toLowerCase();
        const matchesName = summary.name.toLowerCase().includes(query);
        const matchesId = summary.extension_id.toLowerCase().includes(query);
        if (!matchesName && !matchesId) continue;
      }
      if (filter?.trust_tier && summary.trust_tier !== filter.trust_tier) continue;

      summaries.push(summary);
    }

    return summaries;
  }

  static getExtensionDetails(extensionId: string, version?: string): MarketplaceExtensionSummary | undefined {
    const list = this.listExtensions();
    return list.find((item) => item.extension_id === extensionId && (!version || item.version === version));
  }

  // --- 2. TENANT INSTALLATION & CONSENT ---

  static installExtensionForTenant(request: TenantConsentRequest): TenantExtensionBinding {
    const { tenant_id, extension_id, version, user_id, accepted_capabilities } = request;

    // Check if extension exists in Registry
    const record = ExtensionRegistryManager.getArtifactRecord(extension_id, version);
    if (!record || record.status !== 'ACTIVE') {
      throw new Error(`[MarketplaceService 🚨] Cannot install uncertified or inactive extension ${extension_id}@${version}`);
    }

    const key = this.makeBindingKey(tenant_id, extension_id);
    const now = new Date().toISOString();

    const binding: TenantExtensionBinding = {
      binding_id: `bind_${crypto.randomBytes(6).toString('hex')}`,
      tenant_id,
      extension_id,
      installed_version: version,
      status: 'INSTALLED',
      granted_capabilities: accepted_capabilities,
      installed_at: now,
      installed_by_user_id: user_id,
      consent_given: true,
      consent_timestamp: now,
    };

    this.tenantBindings.set(key, binding);
    return binding;
  }

  static uninstallExtensionForTenant(tenantId: string, extensionId: string): void {
    const key = this.makeBindingKey(tenantId, extensionId);
    this.tenantBindings.delete(key);
  }

  static getTenantBinding(tenantId: string, extensionId: string): TenantExtensionBinding | undefined {
    const key = this.makeBindingKey(tenantId, extensionId);
    return this.tenantBindings.get(key);
  }

  static listTenantInstalledExtensions(tenantId: string): TenantExtensionBinding[] {
    return Array.from(this.tenantBindings.values()).filter((b) => b.tenant_id === tenantId);
  }

  static resetForTesting(): void {
    this.tenantBindings.clear();
    ExtensionRegistryManager.resetForTesting();
    DeveloperTrustManager.resetForTesting();
  }
}
