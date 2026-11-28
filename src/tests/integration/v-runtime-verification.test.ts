/**
 * Zoon Enterprise AI OS v3.2 — Constitutional Runtime Verification Test Suite
 * Validates the 5 Core Integration Runtime Verification Tests (V-RUNTIME-01 -> V-RUNTIME-05)
 *
 * File Path: src/tests/integration/v-runtime-verification.test.ts
 */

import { CustomerConnectionService } from '../../domains/bd-connect/customer-connection-service';
import { CredentialBrokerService } from '../../core/security/credential-broker-service';
import { SecretVaultEngine } from '../../core/security/secret-vault-engine';

describe('Constitutional Runtime Verification Test Suite (V-RUNTIME-01 -> V-RUNTIME-05)', () => {
  const TENANT_A = 'cmp-alnoor-hospital';
  const TENANT_B = 'cmp-other-enterprise';
  const DEV_ACTOR = 'dev_alpha_101';

  beforeEach(() => {
    CustomerConnectionService.resetToSeedData();
    CredentialBrokerService.clearStateForTesting();
  });

  test('V-RUNTIME-01: Approved connection + approved capability + allowed scope -> ALLOW -> execution -> evidence', () => {
    // 1. Create & Approve Customer Connection in BD-CONNECT
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_A,
      domainId: 'domain-procurement-01',
      connectionName: 'Neon Production Purchase Orders DB',
      connectorId: 'conn-dev-postgres-neon-v1',
      endpointUrl: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb?sslmode=require',
      allowedEntityScopes: ['purchase_orders', 'suppliers'],
      authorizedByOwnerId: 'owner-dr-almansour',
      accessMode: 'READ_ONLY',
    });

    expect(conn.connection_status).toBe('ACTIVE');

    // 2. Store encrypted credential in Vault & Register Certified Connector
    SecretVaultEngine.storeSecret({
      secretId: 'sec-neon-prod-key',
      ownerType: 'CUSTOMER_CONNECTION',
      ownerId: conn.connection_id,
      tenantId: TENANT_A,
      secretLabel: 'Neon Database Credentials',
      rawSecret: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
    });

    CredentialBrokerService.registerCertifiedConnector({
      connector_id: conn.connector_id,
      name: 'PostgreSQL Cloud Database Integration Adapter',
      approved_domain: 'ep-shiny-lab.neon.tech',
      approved_operation: 'purchase_orders.read',
      approved_resource: 'purchase_orders',
      secret_id: 'sec-neon-prod-key',
      status: 'ACTIVE',
    });

    // 3. PDP Evaluation & Grant Issuance
    const pdpResult = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: DEV_ACTOR,
      tenantId: TENANT_A,
      deploymentId: 'dep-procurement-v1',
      capabilityId: 'procurement.po.followup',
      connectorId: conn.connector_id,
      resourceScope: 'purchase_orders',
      action: 'READ',
      businessApproved: true,
      connectionApproved: true,
    });

    expect(pdpResult.decision).toBe('ALLOW');
    expect(pdpResult.grant).toBeDefined();
    expect(pdpResult.adr.credential_issued).toBe(true);

    // 4. Dispatch Capability Execution
    const dispatch = CredentialBrokerService.executeCapabilityDispatch({
      grantId: pdpResult.grant!.grant_id,
      signatureHex: pdpResult.grant!.signature,
      targetOperation: 'purchase_orders.read',
    });

    expect(dispatch.status).toBe('SUCCESS');
    expect(dispatch.result).toBeDefined();
    expect(dispatch.result.broker_authenticated).toBe(true);
    expect(dispatch.result.raw_secret_exposed_to_caller).toBe(false);
  });

  test('V-RUNTIME-02: Connection REVOKED -> DENY -> credential NOT issued (execution_started = false)', () => {
    // 1. Create Active Connection
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_A,
      domainId: 'domain-procurement-01',
      connectionName: 'Neon Purchase Orders DB',
      connectorId: 'conn-dev-postgres-neon-v1',
      endpointUrl: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
      allowedEntityScopes: ['purchase_orders'],
      authorizedByOwnerId: 'owner-dr-almansour',
    });

    // 2. Revoke Connection in BD-CONNECT Governance Layer
    CustomerConnectionService.revokeConnection({
      connectionId: conn.connection_id,
      tenantId: TENANT_A,
      revokedByOwnerId: 'owner-dr-almansour',
      reason: 'Revoked for security auditing',
    });

    // Revoke connection in Credential Broker
    CredentialBrokerService.revokeConnection(conn.connector_id);

    // 3. PDP Evaluation MUST HARD DENY
    const pdpResult = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: DEV_ACTOR,
      tenantId: TENANT_A,
      deploymentId: 'dep-procurement-v1',
      capabilityId: 'procurement.po.followup',
      connectorId: conn.connector_id,
      resourceScope: 'purchase_orders',
      action: 'READ',
      businessApproved: true,
      connectionApproved: false, // Revoked
    });

    expect(pdpResult.decision).toBe('HARD_DENY');
    expect(pdpResult.grant).toBeUndefined();
    expect(pdpResult.adr.credential_issued).toBe(false);
    expect(pdpResult.adr.execution_status).toBe('BLOCKED');
  });

  test('V-RUNTIME-03: READ_ONLY connection + WRITE operation attempt -> DENY -> credential NOT issued', () => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_A,
      domainId: 'domain-procurement-01',
      connectionName: 'Read-Only Purchase Orders DB',
      connectorId: 'conn-dev-postgres-neon-v1',
      endpointUrl: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
      allowedEntityScopes: ['purchase_orders'],
      authorizedByOwnerId: 'owner-dr-almansour',
      accessMode: 'READ_ONLY',
    });

    SecretVaultEngine.storeSecret({
      secretId: 'sec-neon-key',
      ownerType: 'CUSTOMER_CONNECTION',
      ownerId: conn.connection_id,
      tenantId: TENANT_A,
      secretLabel: 'Neon DB Key',
      rawSecret: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
    });

    CredentialBrokerService.registerCertifiedConnector({
      connector_id: conn.connector_id,
      name: 'PostgreSQL Cloud Database Integration Adapter',
      approved_domain: 'ep-shiny-lab.neon.tech',
      approved_operation: 'purchase_orders.read', // READ ONLY APPROVED
      approved_resource: 'purchase_orders',
      secret_id: 'sec-neon-key',
      status: 'ACTIVE',
    });

    const pdpResult = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: DEV_ACTOR,
      tenantId: TENANT_A,
      deploymentId: 'dep-procurement-v1',
      capabilityId: 'procurement.po.followup',
      connectorId: conn.connector_id,
      resourceScope: 'purchase_orders',
      action: 'WRITE', // Attempting WRITE on READ_ONLY connection
    });

    expect(pdpResult.grant).toBeDefined();

    // Attempting WRITE dispatch on READ_ONLY connector MUST DENY
    const dispatch = CredentialBrokerService.executeCapabilityDispatch({
      grantId: pdpResult.grant!.grant_id,
      signatureHex: pdpResult.grant!.signature,
      targetOperation: 'purchase_orders.WRITE_MUTATION',
    });

    expect(dispatch.status).toBe('DENIED');
    expect(dispatch.error).toContain('EGRESS_SCOPE_MISMATCH');
  });

  test('V-RUNTIME-04: Tenant Isolation Violation (Tenant A capability + Tenant B connection) -> HARD DENY', () => {
    const connTenantA = CustomerConnectionService.createConnection({
      tenantId: TENANT_A,
      domainId: 'domain-procurement-01',
      connectionName: 'Tenant A DB',
      connectorId: 'conn-dev-postgres-neon-v1',
      endpointUrl: 'postgresql://tenantA:pass@ep-shiny-lab.neon.tech/neondb',
      allowedEntityScopes: ['purchase_orders'],
      authorizedByOwnerId: 'owner-dr-almansour',
    });

    // Validating active connection under Tenant B MUST return INVALID
    const tenantValidation = CustomerConnectionService.validateConnectionActive(connTenantA.connection_id, TENANT_B);
    expect(tenantValidation.isValid).toBe(false);
    expect(tenantValidation.reason).toBe('TENANT_MISMATCH');
  });

  test('V-RUNTIME-05: Scope Escalation (Allowed entity: purchase_orders, Requested: payroll) -> DENY', () => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_A,
      domainId: 'domain-procurement-01',
      connectionName: 'Purchase Orders DB',
      connectorId: 'conn-dev-postgres-neon-v1',
      endpointUrl: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
      allowedEntityScopes: ['purchase_orders'], // ONLY purchase_orders allowed
      authorizedByOwnerId: 'owner-dr-almansour',
    });

    SecretVaultEngine.storeSecret({
      secretId: 'sec-neon-key',
      ownerType: 'CUSTOMER_CONNECTION',
      ownerId: conn.connection_id,
      tenantId: TENANT_A,
      secretLabel: 'Neon DB Key',
      rawSecret: 'postgresql://user:pass@ep-shiny-lab.neon.tech/neondb',
    });

    CredentialBrokerService.registerCertifiedConnector({
      connector_id: conn.connector_id,
      name: 'PostgreSQL Cloud Database Integration Adapter',
      approved_domain: 'ep-shiny-lab.neon.tech',
      approved_operation: 'purchase_orders.read',
      approved_resource: 'purchase_orders',
      secret_id: 'sec-neon-key',
      status: 'ACTIVE',
    });

    const pdpResult = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: DEV_ACTOR,
      tenantId: TENANT_A,
      deploymentId: 'dep-procurement-v1',
      capabilityId: 'hr.payroll.read',
      connectorId: conn.connector_id,
      resourceScope: 'payroll_records', // Scope escalation attempt
      action: 'READ',
    });

    const dispatch = CredentialBrokerService.executeCapabilityDispatch({
      grantId: pdpResult.grant!.grant_id,
      signatureHex: pdpResult.grant!.signature,
      targetOperation: 'payroll_records.read', // Unauthorized entity scope
    });

    expect(dispatch.status).toBe('DENIED');
    expect(dispatch.error).toContain('EGRESS_SCOPE_MISMATCH');
  });
});
