import { MarketplaceService } from '../marketplace-service';
import { ExtensionRegistryManager, RegistryRecordInput } from '../../core/extension/extension-registry';

describe('Zoon Enterprise AI OS v3.1.4 — Phase C5 Marketplace Service', () => {
  const DEV_ID = 'dev_acme_org';
  const KEY_ID = 'key_acme_101';
  const EXT_ID = 'ext.procurement.delay_analyzer';
  const VERSION = '1.0.0';

  const validManifest = {
    contract_version: '1.0',
    extension_id: EXT_ID,
    version: VERSION,
    developer_id: DEV_ID,
    capabilities: [
      {
        capability_id: 'procurement.supplier_delay_analysis',
        operation: 'READ',
        fields: ['supplier_name', 'purchase_order', 'delay_days'],
      },
    ],
    network: {
      egress: false,
      allowed_domains: [],
    },
    credentials: {
      mode: 'NONE',
      allowed_references: [],
    },
    state: {
      mode: 'NONE',
      namespace: '',
    },
    llm: {
      allowed: false,
    },
    resources: {
      max_cpu_ms: 5000,
      max_memory_mb: 256,
      max_payload_bytes: 1048576,
    },
  };

  const setupRegistry = () => {
    const input: RegistryRecordInput = {
      extension_id: EXT_ID,
      version: VERSION,
      developer_id: DEV_ID,
      developer_key_id: KEY_ID,
      artifact_payload: `console.log('marketplace payload');`,
      manifest_json: validManifest,
      signature_hex: 'sig_1234567890',
    };
    ExtensionRegistryManager.registerArtifact(input);
  };

  beforeEach(() => {
    MarketplaceService.resetForTesting();
  });

  test('01: List extensions from registry', () => {
    setupRegistry();
    const list = MarketplaceService.listExtensions();

    expect(list.length).toBe(1);
    expect(list[0].extension_id).toBe(EXT_ID);
    expect(list[0].category).toBe('PROCUREMENT');
    expect(list[0].risk_level).toBe('LOW');
  });

  test('02: Search and filter extensions', () => {
    setupRegistry();

    const procList = MarketplaceService.listExtensions({ category: 'PROCUREMENT' });
    expect(procList.length).toBe(1);

    const finList = MarketplaceService.listExtensions({ category: 'FINANCE' });
    expect(finList.length).toBe(0);

    const searchList = MarketplaceService.listExtensions({ search: 'delay' });
    expect(searchList.length).toBe(1);
  });

  test('03: Install extension for tenant with consent', () => {
    setupRegistry();

    const binding = MarketplaceService.installExtensionForTenant({
      tenant_id: 'tenant_saudi_logistics',
      extension_id: EXT_ID,
      version: VERSION,
      user_id: 'admin_user_01',
      accepted_capabilities: ['procurement.supplier_delay_analysis'],
    });

    expect(binding.binding_id).toBeDefined();
    expect(binding.tenant_id).toBe('tenant_saudi_logistics');
    expect(binding.status).toBe('INSTALLED');
    expect(binding.consent_given).toBe(true);
  });

  test('04: Prevent installation of uncertified extension', () => {
    expect(() => {
      MarketplaceService.installExtensionForTenant({
        tenant_id: 'tenant_saudi_logistics',
        extension_id: 'ext.unadmitted.fake',
        version: '1.0.0',
        user_id: 'admin_user_01',
        accepted_capabilities: [],
      });
    }).toThrow(/Cannot install uncertified or inactive extension/);
  });

  test('05: Uninstall extension for tenant', () => {
    setupRegistry();

    MarketplaceService.installExtensionForTenant({
      tenant_id: 'tenant_saudi_logistics',
      extension_id: EXT_ID,
      version: VERSION,
      user_id: 'admin_user_01',
      accepted_capabilities: ['procurement.supplier_delay_analysis'],
    });

    MarketplaceService.uninstallExtensionForTenant('tenant_saudi_logistics', EXT_ID);

    const binding = MarketplaceService.getTenantBinding('tenant_saudi_logistics', EXT_ID);
    expect(binding).toBeUndefined();
  });

  test('06: List tenant installed extensions', () => {
    setupRegistry();

    MarketplaceService.installExtensionForTenant({
      tenant_id: 'tenant_saudi_logistics',
      extension_id: EXT_ID,
      version: VERSION,
      user_id: 'admin_user_01',
      accepted_capabilities: ['procurement.supplier_delay_analysis'],
    });

    const list = MarketplaceService.listTenantInstalledExtensions('tenant_saudi_logistics');
    expect(list.length).toBe(1);
    expect(list[0].extension_id).toBe(EXT_ID);
  });
});
