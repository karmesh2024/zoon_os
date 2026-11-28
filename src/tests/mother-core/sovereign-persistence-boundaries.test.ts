/**
 * Unit Tests for Gate 2 (E1-E4 Sovereign Persistence & Boundary Stores)
 * Tests Zero-PII Enforcement, Secret Vault Reference Isolation, and Cross-Domain Boundaries.
 *
 * Path: src/tests/mother-core/sovereign-persistence-boundaries.test.ts
 */

import {
  MotherCoreSovereignStore,
  DeveloperWorkspaceStore,
  BusinessDomainStore,
  ConnectIntegrationStore,
} from '../../core/mother-core/sovereign-repository-service';
import { ConnectionStoreRecord } from '../../core/mother-core/sovereign-store-schema';
import { DeveloperLicenseRecord, DeveloperEntitlementRecord } from '../../core/mother-core/constitutional-contracts';

describe('Gate 2 — E1-E4 Sovereign Persistence & Boundary Stores', () => {
  const validUuid1 = '11111111-2222-4333-a444-555555555555';
  const validUuid2 = '22222222-3333-4444-b555-666666666666';
  const isoNow = new Date().toISOString();

  test('1. E1 Mother Core Sovereign Store accepts valid sovereign licenses & entitlements', () => {
    const validLicense: DeveloperLicenseRecord = {
      license_id: validUuid1,
      schema_version: '3.2',
      developer_id: 'dev_zoon_77',
      company_name: 'Zoon Software Corp',
      plan_tier: 'PROFESSIONAL',
      license_status: 'ACTIVE',
      issued_at: isoNow,
      expires_at: isoNow,
      ed25519_signature: 'ed25519_dev_lic_sig',
    };

    MotherCoreSovereignStore.saveDeveloperLicense(validLicense);
    const loaded = MotherCoreSovereignStore.getDeveloperLicense(validUuid1);
    expect(loaded).toBeDefined();
    expect(loaded?.company_name).toBe('Zoon Software Corp');
  });

  test('2. E1 Mother Core Sovereign Store REJECTS operational PII payloads', () => {
    const piiPayload: any = {
      license_id: validUuid2,
      schema_version: '3.2',
      developer_id: 'dev_zoon_77',
      company_name: 'Zoon Software Corp',
      plan_tier: 'PROFESSIONAL',
      license_status: 'ACTIVE',
      issued_at: isoNow,
      expires_at: isoNow,
      ed25519_signature: 'sig',
      purchase_orders: [{ po_number: 'PO-991', amount: 450000 }],
    };

    expect(() => {
      MotherCoreSovereignStore.saveDeveloperLicense(piiPayload);
    }).toThrow('CONSTITUTIONAL_VIOLATION [E0]');
  });

  test('3. E2 Developer Workspace Store maintains isolated workspace drafts', () => {
    const draftAgent = {
      agent_id: 'ag-draft-proc-01',
      name: 'مسودة وكيل التدقيق',
      system_prompt: 'أنت وكيل مسودة لم يجهز للتصدير بعد',
    };

    DeveloperWorkspaceStore.saveDraft('dev_zoon_77', 'ag-draft-proc-01', draftAgent);
    const loaded = DeveloperWorkspaceStore.getDraft('dev_zoon_77', 'ag-draft-proc-01');
    expect(loaded).toBeDefined();
    expect(loaded.name).toBe('مسودة وكيل التدقيق');
  });

  test('4. E3 Business Domain Store accepts intent and REJECTS ERP transactions', () => {
    const validRequirement = {
      requirement_id: 'req-po-followup',
      domain_name: 'Procurement Domain',
      capability_needed: 'Followup Overdue Purchase Orders',
    };

    BusinessDomainStore.saveBusinessRequirement('procurement-domain', validRequirement);
    expect(BusinessDomainStore.getBusinessRequirement('procurement-domain')).toBeDefined();

    const invalidTransaction = {
      requirement_id: 'req-po-followup',
      invoice_amount: 1250000,
      employee_salary: 35000,
    };

    expect(() => {
      BusinessDomainStore.saveBusinessRequirement('procurement-domain', invalidTransaction);
    }).toThrow('BUSINESS_STORE_DENIED');
  });

  test('5. E4 Connect Integration Store accepts Vault references and REJECTS raw secrets', () => {
    const validConn: ConnectionStoreRecord = {
      connection_id: validUuid1,
      schema_version: '3.2',
      customer_org_id: 'cust_org_acme_10',
      tenant_id: 'tenant_acme',
      connection_name: 'SAP ERP Integration Endpoint',
      integration_method: 'REST_API',
      endpoint_url: 'https://erp.acme.com/api/v1',
      scope: ['procurement.read'],
      credential_reference: 'cred_ref_vault_9901',
      status: 'AUTHORIZED',
      created_by: 'admin_acme',
      approved_by: 'connection_owner_acme',
      approved_at: isoNow,
    };

    ConnectIntegrationStore.saveConnection(validConn);
    const loaded = ConnectIntegrationStore.getConnection(validUuid1);
    expect(loaded).toBeDefined();
    expect(loaded?.credential_reference).toBe('cred_ref_vault_9901');

    // Attempting raw password in connection record
    const invalidSecretConn: any = {
      ...validConn,
      connection_id: validUuid2,
      customer_password: 'raw_unencrypted_secret_123',
    };

    expect(() => {
      ConnectIntegrationStore.saveConnection(invalidSecretConn);
    }).toThrow('CONNECT_STORE_DENIED');
  });
});
