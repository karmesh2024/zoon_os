import { DeveloperPortalService } from '../developer-portal';

describe('Zoon Enterprise AI OS v3.1.4 — Phase C4.9 Developer Portal Backend', () => {
  const DEV_A = 'dev_alpha_101';
  const DEV_B = 'dev_beta_202';
  const PUBLIC_KEY_HEX_A = 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0';
  const PUBLIC_KEY_HEX_A2 = 'b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef01';
  const PUBLIC_KEY_HEX_B = 'f6e5d4c3b2a109876543210fedcba9876543210fedcba9876543210fedcba98';

  const validManifest = {
    contract_version: '1.0',
    extension_id: 'ext.procurement.delay_analyzer',
    version: '1.0.0',
    developer_id: DEV_A,
    capabilities: [
      {
        capability_id: 'procurement.supplier_delay_analysis',
        operation: 'READ',
        fields: ['supplier_name', 'purchase_order', 'delay_days', 'status'],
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

  const validArtifactPayload = `
    const ctx = getExtensionContext();
    ctx.data.read('purchase_orders', { fields: ['id', 'status'] });
  `;

  beforeEach(() => {
    DeveloperPortalService.resetForTesting();
  });

  // TEST 01
  test('01: Developer project creation (PASS)', () => {
    const project = DeveloperPortalService.createProject(DEV_A, 'Procurement Suite', 'AI-driven logistics & vendor analysis');

    expect(project.id).toBeDefined();
    expect(project.developer_id).toBe(DEV_A);
    expect(project.name).toBe('Procurement Suite');
  });

  // TEST 02
  test('02: Project ownership isolation (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');

    // Dev A can access
    const retrieved = DeveloperPortalService.getProject(DEV_A, projA.id);
    expect(retrieved.id).toBe(projA.id);

    // Dev B cannot access
    expect(() => {
      DeveloperPortalService.getProject(DEV_B, projA.id);
    }).toThrow(/ACCESS DENIED/);
  });

  // TEST 03
  test('03: Key creation (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const key = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit', 'extension:read'], PUBLIC_KEY_HEX_A);

    expect(key.key_id).toBeDefined();
    expect(key.developer_id).toBe(DEV_A);
    expect(key.status).toBe('ACTIVE');
    expect(key.scopes).toContain('extension:submit');
  });

  // TEST 04
  test('04: Key rotation (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const oldKey = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    const newKey = DeveloperPortalService.rotateKey(DEV_A, oldKey.key_id, PUBLIC_KEY_HEX_A2);

    expect(newKey.key_id).not.toBe(oldKey.key_id);
    expect(newKey.status).toBe('ACTIVE');

    // Old key validation should now fail for action
    const oldValid = DeveloperPortalService.validateKeyForAction(DEV_A, oldKey.key_id, 'extension:submit');
    expect(oldValid).toBe(false);
  });

  // TEST 05
  test('05: Key revocation (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const key = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    DeveloperPortalService.revokeKey(DEV_A, key.key_id, 'Compromised developer workstation');

    const keyValid = DeveloperPortalService.validateKeyForAction(DEV_A, key.key_id, 'extension:submit');
    expect(keyValid).toBe(false);
  });

  // TEST 06
  test('06: Revoked key submission (DENY)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const key = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    DeveloperPortalService.revokeKey(DEV_A, key.key_id, 'Revoked for testing');

    const submission = DeveloperPortalService.submitExtension({
      developer_id: DEV_A,
      key_id: key.key_id,
      project_id: projA.id,
      extension_id: 'ext.test.revoked-key',
      version: '1.0.0',
      manifest_json: validManifest,
      artifact_payload: validArtifactPayload,
    });

    expect(submission.status).toBe('REJECTED');
  });

  // TEST 07
  test('07: Extension submission (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const key = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    const submission = DeveloperPortalService.submitExtension({
      developer_id: DEV_A,
      key_id: key.key_id,
      project_id: projA.id,
      extension_id: validManifest.extension_id,
      version: validManifest.version,
      manifest_json: validManifest,
      artifact_payload: validArtifactPayload,
    });

    expect(submission.status).toBe('RUNTIME_ELIGIBLE');
    expect(submission.certification_report?.certified).toBe(true);
  });

  // TEST 08
  test('08: Invalid manifest submission (DENY)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const key = DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    const invalidManifest = { ...validManifest, extension_id: '' }; // Empty extension_id fails manifest check

    const submission = DeveloperPortalService.submitExtension({
      developer_id: DEV_A,
      key_id: key.key_id,
      project_id: projA.id,
      extension_id: 'ext.invalid.manifest',
      version: '1.0.0',
      manifest_json: invalidManifest,
      artifact_payload: validArtifactPayload,
    });

    expect(submission.status).toBe('REJECTED');
    expect(submission.certification_report?.certified).toBe(false);
  });

  // TEST 09
  test('09: Certification bypass attempt (HARD DENY)', () => {
    expect(() => {
      DeveloperPortalService.selfCertify(DEV_A, 'ext.bypass.attempt');
    }).toThrow(/403 HARD DENY/);
  });

  // TEST 10
  test('10: Registry mutation attempt (HARD DENY)', () => {
    expect(() => {
      DeveloperPortalService.directMutateRegistry(DEV_A, { extension_id: 'ext.fake' });
    }).toThrow(/403 HARD DENY/);
  });

  // TEST 11
  test('11: Tenant binding attempt (HARD DENY)', () => {
    expect(() => {
      DeveloperPortalService.requestTenantBinding(DEV_A, 'ext.procurement.delay-analyzer', 'tenant_saudi_logistics');
    }).toThrow(/403 HARD DENY/);
  });

  // TEST 12
  test('12: Customer-data access attempt (HARD DENY)', () => {
    expect(() => {
      DeveloperPortalService.accessCustomerData(DEV_A, 'tenant_enterprise_01');
    }).toThrow(/403 HARD DENY/);
  });

  // TEST 13
  test('13: Cross-developer project access (DENY)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    const keyB = DeveloperPortalService.createKey(DEV_B, DeveloperPortalService.createProject(DEV_B, 'Proj B', 'B desc').id, ['extension:submit'], PUBLIC_KEY_HEX_B);

    // Dev B trying to submit to Dev A's project
    expect(() => {
      DeveloperPortalService.submitExtension({
        developer_id: DEV_B,
        key_id: keyB.key_id,
        project_id: projA.id, // Belongs to Dev A
        extension_id: 'ext.test.cross',
        version: '1.0.0',
        manifest_json: validManifest,
        artifact_payload: validArtifactPayload,
      });
    }).toThrow(/ACCESS DENIED/);
  });

  // TEST 14
  test('14: Audit trail integrity (PASS)', () => {
    const projA = DeveloperPortalService.createProject(DEV_A, 'Project Alpha', 'Alpha desc');
    DeveloperPortalService.createKey(DEV_A, projA.id, ['extension:submit'], PUBLIC_KEY_HEX_A);

    try {
      DeveloperPortalService.requestTenantBinding(DEV_A, 'ext.test', 'tenant_123');
    } catch {
      // Expected HARD DENY
    }

    const auditLogs = DeveloperPortalService.getAuditLogs(DEV_A);
    expect(auditLogs.length).toBeGreaterThanOrEqual(3);

    const hardDenyEntry = auditLogs.find((l) => l.action === 'REQUEST_TENANT_BINDING');
    expect(hardDenyEntry).toBeDefined();
    expect(hardDenyEntry?.status).toBe('HARD_DENY');
  });

  // TEST 15
  test('15: E2E Developer → Submission → Certification → Registry (PASS)', () => {
    // 1. Dev A registers project
    const project = DeveloperPortalService.createProject(DEV_A, 'E2E Logistics Suite', 'Full E2E flow');

    // 2. Dev A generates API key
    const key = DeveloperPortalService.createKey(DEV_A, project.id, ['extension:submit', 'extension:read'], PUBLIC_KEY_HEX_A);

    // 3. Dev A submits Extension
    const submission = DeveloperPortalService.submitExtension({
      developer_id: DEV_A,
      key_id: key.key_id,
      project_id: project.id,
      extension_id: validManifest.extension_id,
      version: validManifest.version,
      manifest_json: validManifest,
      artifact_payload: validArtifactPayload,
      target_residency_region: 'SAUDI_LOCAL',
    });

    // 4. Verify Submission Status & Certification Pipeline integration
    expect(submission.status).toBe('RUNTIME_ELIGIBLE');
    expect(submission.certification_report?.certified).toBe(true);

    // 5. Query Portal Registry Status
    const regStatus = DeveloperPortalService.getRegistryStatus(DEV_A, validManifest.extension_id, validManifest.version);
    expect(regStatus.registered).toBe(true);
    expect(regStatus.record?.extension_id).toBe(validManifest.extension_id);
    expect(regStatus.record?.status).toBe('ACTIVE');
  });
});
