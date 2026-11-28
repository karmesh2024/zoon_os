/**
 * Zoon Enterprise AI OS v3.2 — Real Credential Broker Security Test Suite (Phase C4.6)
 * Constitutional Negative & Positive Tests for Real Ed25519 Signatures, AES-256-GCM Vault, & TOCTOU Protection
 *
 * File Path: src/tests/security/credential-broker.test.ts
 */

import { RealCryptoEngine } from '../../core/security/real-crypto-engine';
import { SecretVaultEngine } from '../../core/security/secret-vault-engine';
import { CredentialBrokerService } from '../../core/security/credential-broker-service';

describe('Phase C4.6 — Real Credential Broker & Authorization Enforcement Gate Test Suite', () => {
  beforeEach(() => {
    CredentialBrokerService.clearStateForTesting();
  });

  test('1. Should generate real Ed25519 keypairs, sign data via node:crypto, and verify valid vs tampered signatures', () => {
    const kp = RealCryptoEngine.generateEd25519KeyPair('test_key_1');
    expect(kp.public_key_pem).toContain('BEGIN PUBLIC KEY');
    expect(kp.private_key_pem).toContain('BEGIN PRIVATE KEY');

    const sampleData = 'ZOON_CAPABILITY_TOKEN_PAYLOAD_DATA_123';
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(sampleData, kp.private_key_pem);
    expect(signatureHex.length).toBe(128); // 64-byte Ed25519 signature hex

    // Verify valid signature
    const isValid = RealCryptoEngine.verifyEd25519(sampleData, signatureHex, kp.public_key_pem, keyId);
    expect(isValid).toBe(true);

    // Verify tampered signature fails
    const isTamperedValid = RealCryptoEngine.verifyEd25519(sampleData + '_TAMPERED', signatureHex, kp.public_key_pem, keyId);
    expect(isTamperedValid).toBe(false);
  });

  test('2. Should encrypt and decrypt secret payloads using AES-256-GCM authenticated cipher', () => {
    const rawSecret = 'super_secret_db_password_99001122';
    const secretKeyHex = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    const encrypted = RealCryptoEngine.encryptAes256Gcm(rawSecret, secretKeyHex);
    expect(encrypted.cipher_text_hex).toBeDefined();
    expect(encrypted.iv_hex.length).toBe(24); // 12-byte IV in hex
    expect(encrypted.auth_tag_hex.length).toBe(32); // 16-byte AuthTag in hex
    expect(encrypted.cipher_text_hex).not.toContain(rawSecret);

    const decrypted = RealCryptoEngine.decryptAes256Gcm(encrypted, secretKeyHex);
    expect(decrypted).toBe(rawSecret);
  });

  test('3. Should evaluate Policy Decision Point (PDP) and issue Ed25519-signed ScopedCapabilityToken', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      businessApproved: true,
      connectionApproved: true,
    });

    expect(pdpRes.decision).toBe('ALLOW');
    expect(pdpRes.grant).toBeDefined();
    if (pdpRes.grant) {
      expect(pdpRes.grant.status).toBe('AVAILABLE');
      expect(pdpRes.grant.signature.length).toBe(128);
      expect(pdpRes.grant.max_invocations).toBe(1);
    }
  });

  test('4. Should HARD DENY PDP evaluation if Business or Connection approval is missing', () => {
    const pdpRes1 = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      businessApproved: false, // DENIED
      connectionApproved: true,
    });
    expect(pdpRes1.decision).toBe('HARD_DENY');
    expect(pdpRes1.grant).toBeUndefined();

    const pdpRes2 = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      businessApproved: true,
      connectionApproved: false, // DENIED
    });
    expect(pdpRes2.decision).toBe('HARD_DENY');
    expect(pdpRes2.grant).toBeUndefined();
  });

  test('5. Should HARD DENY PDP evaluation if Developer License is suspended', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      licenseStatus: 'SUSPENDED',
      businessApproved: true,
      connectionApproved: true,
    });

    expect(pdpRes.decision).toBe('HARD_DENY');
    expect(pdpRes.grant).toBeUndefined();
  });

  test('6. Should execute capability dispatch through CredentialBrokerService and return sanitized result with zero credential leakage', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
    });

    expect(pdpRes.grant).toBeDefined();
    const token = pdpRes.grant!;

    const execRes = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.read',
    });

    expect(execRes.status).toBe('SUCCESS');
    expect(execRes.result).toBeDefined();
    expect(execRes.result.data_payload.length).toBeGreaterThan(0);
    expect(execRes.result.raw_secret_exposed_to_caller).toBe(false);

    // Verify zero secret leaked in returned payload
    const payloadStr = JSON.stringify(execRes.result);
    expect(payloadStr).not.toContain('sap_live_secret_key');
  });

  test('7. Should HARD DENY dispatch replay for a consumed one-time grant (Atomic Grant Consumption)', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      maxInvocations: 1,
    });

    const token = pdpRes.grant!;

    // 1st Execution: Success
    const exec1 = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.read',
    });
    expect(exec1.status).toBe('SUCCESS');

    // 2nd Execution Replay: MUST HARD DENY
    const exec2 = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.read',
    });
    expect(exec2.status).toBe('DENIED');
    expect(exec2.error).toContain('GRANT_CONSUMED');
  });

  test('8. Should HARD DENY dispatch replay for an expired capability grant (TTL Expiration)', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
      ttlSeconds: -10, // Expired 10 seconds ago
    });

    const token = pdpRes.grant!;

    const exec = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.read',
    });

    expect(exec.status).toBe('DENIED');
    expect(exec.error).toContain('GRANT_EXPIRED');
  });

  test('9. Should HARD DENY dispatch if capability token signature is tampered or invalid', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
    });

    const token = pdpRes.grant!;
    const tamperedSignature = token.signature.replace(/a/g, 'b');

    const exec = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: tamperedSignature,
      targetOperation: 'PurchaseOrder.read',
    });

    expect(exec.status).toBe('DENIED');
    expect(exec.error).toContain('SIGNATURE_VERIFICATION_FAILED');
  });

  test('10. Should HARD DENY dispatch if target operation does not match Certified Connector approved scope', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
    });

    const token = pdpRes.grant!;

    const exec = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.DELETE_ALL', // Unauthorized Operation
    });

    expect(exec.status).toBe('DENIED');
    expect(exec.error).toContain('EGRESS_SCOPE_MISMATCH');
  });

  test('11. TOCTOU Race Condition Test (Rule 15): Should HARD DENY execution if Connection is revoked after token issuance', () => {
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
    });

    const token = pdpRes.grant!;

    // Administrator revokes connection BEFORE token dispatch
    CredentialBrokerService.revokeConnection('conn-sap-po-read');

    // Attempting to execute with previously valid token MUST HARD DENY
    const exec = CredentialBrokerService.executeCapabilityDispatch({
      grantId: token.grant_id,
      signatureHex: token.signature,
      targetOperation: 'PurchaseOrder.read',
    });

    expect(exec.status).toBe('DENIED');
    expect(exec.error).toContain('TOCTOU_RACE_REVOKED');
  });

  test('12. Should record signed AuthorizationDecisionRecord (ADR-xxxxx) with zero credential leakage', () => {
    CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: 'dev_alpha_101',
      tenantId: 'tenant-customer-101',
      deploymentId: 'dep-prod-alpha-001',
      capabilityId: 'procurement.po.read',
      connectorId: 'conn-sap-po-read',
      resourceScope: 'purchase_orders',
      action: 'READ',
    });

    const adrLogs = CredentialBrokerService.getAdrLogs();
    expect(adrLogs.length).toBeGreaterThan(0);

    const latestAdr = adrLogs[adrLogs.length - 1];
    expect(latestAdr.adr_id).toContain('ADR-');
    expect(latestAdr.pdp_decision).toBe('ALLOW');
    expect(latestAdr.credential_value).toBe('[REDACTED]');
    expect(latestAdr.signature.length).toBe(128);

    const logStr = JSON.stringify(latestAdr);
    expect(logStr).not.toContain('sap_live_secret_key');
  });
});
