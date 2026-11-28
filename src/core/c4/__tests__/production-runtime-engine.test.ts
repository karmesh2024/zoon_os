import { C4ProductionRuntimeEngine, RealCredentialBroker } from '../production-runtime-engine';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';

describe('Phase P6 — C4 Production Runtime Engine & Ephemeral Credential Broker', () => {
  const TENANT_ID = 'cmp-alnoor-hospital';
  let connectionId: string;

  beforeAll(() => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_ID,
      domainId: 'domain-hr-01',
      connectionName: 'اختبار الاتصال التشغيلي C4',
      connectorId: 'conn-dev-sap-hr-v2',
      endpointUrl: 'https://sap-test.alnoor.sa/',
      allowedEntityScopes: ['A_Employee'],
      authorizedByOwnerId: 'owner-dr-almansour',
    });
    connectionId = conn.connection_id;
  });

  test('Issues short-lived ephemeral token for active customer connection', () => {
    const token = RealCredentialBroker.issueEphemeralToken(connectionId, TENANT_ID);
    expect(token).toBeDefined();
    expect(token.connection_id).toBe(connectionId);
    expect(token.tenant_id).toBe(TENANT_ID);
    expect(token.ephemeral_token_value).toMatch(/^eph_sess_/);
    expect(token.secret_hash_masked).toContain('SECURED-VAULT');
  });

  test('Sanitizes sensitive secret keys from outputs and logs', () => {
    const rawData = {
      user: 'admin',
      password: 'SuperSecretPassword123!',
      api_key: 'sk_live_998877665544',
      status: 'OK',
    };

    const sanitized = RealCredentialBroker.sanitizeOutput(rawData);
    expect(sanitized.password).toBe('●●●●●●●●-REDACTED');
    expect(sanitized.api_key).toBe('●●●●●●●●-REDACTED');
    expect(sanitized.status).toBe('OK');
  });

  test('Executes sandboxed request with resource metrics and sanitized outputs', async () => {
    const res = await C4ProductionRuntimeEngine.executeInSandbox({
      request_id: 'req-test-001',
      tenant_id: TENANT_ID,
      connection_id: connectionId,
      connector_id: 'conn-dev-sap-hr-v2',
      capability_id: 'hr.attendance.calculate_tardiness',
      payload: { period: '2026-09' },
    });

    expect(res.status).toBe('SUCCESS');
    expect(res.execution_time_ms).toBeGreaterThan(0);
    expect(res.memory_used_mb).toBeGreaterThan(0);
    expect(res.output).toBeDefined();
  });

  test('Cutoff Propagation: Revoking customer connection blocks sandbox execution instantly (< 1s)', async () => {
    // Revoke connection
    CustomerConnectionService.revokeConnection({
      connectionId,
      tenantId: TENANT_ID,
      revokedByOwnerId: 'owner-dr-almansour',
      reason: 'سحب فوري لاختبار قطع الوصول',
    });

    // Execute immediately after revocation
    const res = await C4ProductionRuntimeEngine.executeInSandbox({
      request_id: 'req-test-cutoff',
      tenant_id: TENANT_ID,
      connection_id: connectionId,
      connector_id: 'conn-dev-sap-hr-v2',
      capability_id: 'hr.attendance.calculate_tardiness',
      payload: { period: '2026-09' },
    });

    expect(res.status).toBe('BLOCKED_REVOKED');
    expect(res.error_message).toContain('CUTOFF_REVOKED');
  });
});
