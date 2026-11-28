import { CustomerConnectionService } from '../customer-connection-service';

describe('Phase P3 — BD-CONNECT Customer System Connection Boundary', () => {
  const TENANT_ID = 'cmp-alnoor-hospital';

  test('Lists certified connectors registered in Developer Plane', () => {
    const connectors = CustomerConnectionService.listAvailableConnectors();
    expect(connectors.length).toBeGreaterThan(0);
    const sapConnector = connectors.find(c => c.system_type === 'SAP_S4HANA');
    expect(sapConnector).toBeDefined();
    expect(sapConnector?.certified).toBe(true);
  });

  test('Customer creates and authorizes a new SAP system connection', () => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_ID,
      domainId: 'domain-hr-01',
      connectionName: 'اتصال خادم SAP HR الفرعي',
      connectorId: 'conn-dev-sap-hr-v2',
      endpointUrl: 'https://sap-sub.alnoor.sa/rfc/',
      allowedEntityScopes: ['A_Employee'],
      authorizedByOwnerId: 'owner-dr-almansour',
      durationDays: 180,
    });

    expect(conn).toBeDefined();
    expect(conn.connection_status).toBe('ACTIVE');
    expect(conn.tenant_id).toBe(TENANT_ID);
    expect(conn.connector_id).toBe('conn-dev-sap-hr-v2');

    const validation = CustomerConnectionService.validateConnectionActive(conn.connection_id, TENANT_ID);
    expect(validation.isValid).toBe(true);
  });

  test('Instant revocation sets status to REVOKED and terminates access', () => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_ID,
      domainId: 'domain-hr-01',
      connectionName: 'اتصال Oracle EBS المؤقت',
      connectorId: 'conn-dev-oracle-ebs-v3',
      endpointUrl: 'https://oracle.alnoor.sa/ebs',
      allowedEntityScopes: ['PO_HEADERS_ALL'],
      authorizedByOwnerId: 'owner-dr-almansour',
    });

    const revoked = CustomerConnectionService.revokeConnection({
      connectionId: conn.connection_id,
      tenantId: TENANT_ID,
      revokedByOwnerId: 'owner-dr-almansour',
      reason: 'انتهاء فترة الفحص المؤقتة ومراجعة المخاطر',
    });

    expect(revoked.connection_status).toBe('REVOKED');
    expect(revoked.revoked_at).toBeDefined();
    expect(revoked.revoked_by).toBe('owner-dr-almansour');

    const validation = CustomerConnectionService.validateConnectionActive(conn.connection_id, TENANT_ID);
    expect(validation.isValid).toBe(false);
    expect(validation.reason).toBe('CONNECTION_STATUS_REVOKED');
  });

  test('Constitutional Boundary: Developer is strictly prohibited from accessing Customer Connection', () => {
    const conn = CustomerConnectionService.createConnection({
      tenantId: TENANT_ID,
      domainId: 'domain-hr-01',
      connectionName: 'اتصال Workday المباشر',
      connectorId: 'conn-dev-workday-hcm-v1',
      endpointUrl: 'https://workday.alnoor.sa/api',
      allowedEntityScopes: ['Workers'],
      authorizedByOwnerId: 'owner-dr-almansour',
    });

    expect(() => {
      CustomerConnectionService.assertDeveloperAccessDenied(conn.connection_id, 'dev-org-cloud-integrators');
    }).toThrow('CONSTITUTIONAL_VIOLATION');
  });
});
