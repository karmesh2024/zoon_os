import { ConnectorRuntimeValidator } from '../connector-runtime-validator';
import { ProductionValidationEvidenceRegistry } from '../production-validation-evidence';

describe('BD-PV.1 Track 3 — Real Connector Runtime Boundary & Credential Security', () => {
  const TENANT_ID = 'cmp-alnoor-hospital';

  beforeEach(() => {
    ProductionValidationEvidenceRegistry.clear();
  });

  test('PV.1-CONN-01: Stage A — SAP S/4HANA Connectivity & Metadata Read Contract Validation', async () => {
    const res = await ConnectorRuntimeValidator.validateSapConnectivity('conn-sap-hr-v2', TENANT_ID);
    expect(res.status).toBe('HEALTHY');
    expect(res.stage).toBe('STAGE_A_CONNECTIVITY');
    expect(res.endpoint_identity).toContain('sap-s4hana.enterprise.local');
    expect(res.capability_contract).toBe('SAP_S4HANA_ODATA_READ_V2');
    expect(res.read_canonical_sample).toBeDefined();

    // Verify Evidence Registered
    const evs = ProductionValidationEvidenceRegistry.getEvidencesByTrack('TRACK_3_CONNECTORS', TENANT_ID);
    expect(evs.length).toBe(1);
    expect(evs[0].result).toBe('PASSED');
  });

  test('PV.1-CONN-02: Stage B — Workday HCM Read Contract Validation', async () => {
    const res = await ConnectorRuntimeValidator.validateWorkdayReadContract('conn-workday-worker-v1', TENANT_ID);
    expect(res.status).toBe('HEALTHY');
    expect(res.stage).toBe('STAGE_B_READ');
    expect(res.endpoint_identity).toContain('workday.com');
    expect(res.capability_contract).toBe('WORKDAY_REST_WORKER_READ_V1');
  });

  test('PV.1-CONN-03: Stage C — Oracle ERP Cloud Read Contract Validation', async () => {
    const res = await ConnectorRuntimeValidator.validateOracleErpReadContract('conn-oracle-01', TENANT_ID);
    expect(res.status).toBe('HEALTHY');
    expect(res.stage).toBe('STAGE_C_READ');
    expect(res.endpoint_identity).toContain('oraclecloud.com');
    expect(res.capability_contract).toBe('ORACLE_ERP_REST_PO_READ_V3');
  });

  test('PV.1-CONN-04: Credential Broker Safety — ZERO secrets, passwords, or tokens in validation result', async () => {
    const res = await ConnectorRuntimeValidator.validateSapConnectivity('conn-sap-hr-v2', TENANT_ID);
    const jsonString = JSON.stringify(res);

    expect(jsonString).not.toContain('sap-oauth-token-secret-2026');
    expect(jsonString).not.toContain('sap-client-secret-xxx');
    expect(jsonString).not.toContain('password');
    expect(jsonString).not.toContain('access_token');
    expect(jsonString).not.toContain('authorization_header');
  });

  test('PV.1-CONN-05: Unauthorized connector returns UNAUTHORIZED status and safe message without crash', async () => {
    const res = await ConnectorRuntimeValidator.validateSapConnectivity('conn-unknown-invalid', TENANT_ID);
    expect(res.status).toBe('UNAUTHORIZED');
    expect(res.safe_message).toContain('غير مسجلة لدى Credential Broker');

    const evs = ProductionValidationEvidenceRegistry.getEvidencesByTrack('TRACK_3_CONNECTORS', TENANT_ID);
    expect(evs.some(e => e.result === 'FAILED')).toBe(true);
  });
});
