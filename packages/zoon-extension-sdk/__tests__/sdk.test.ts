import {
  defineConnectorManifest,
  validateManifest,
  defineCapabilitySpec,
  ConnectorManifest,
} from '../src/index';

describe('Phase P5 — Zoon Developer Extension SDK & CLI', () => {
  test('Validates a complete certified connector manifest', () => {
    const manifest: ConnectorManifest = {
      connector_id: 'conn-dev-test-sap',
      name: 'Test SAP S4HANA Extension',
      version: 'v1.0.0',
      developer_org_id: 'dev-org-sap-partners',
      system_type: 'SAP_S4HANA',
      supported_entities: ['A_Employee'],
      entry_point: 'src/index.ts',
      permissions_requested: ['READ_EMPLOYEE'],
    };

    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);

    const created = defineConnectorManifest(manifest);
    expect(created.connector_id).toBe('conn-dev-test-sap');
  });

  test('Rejects invalid connector manifests missing required fields', () => {
    const invalidManifest = {
      name: 'Incomplete Connector',
    };

    const result = validateManifest(invalidManifest as any);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Missing required field 'connector_id'");

    expect(() => {
      defineConnectorManifest(invalidManifest as any);
    }).toThrow('SDK_MANIFEST_VALIDATION_FAILED');
  });

  test('Defines an abstract business capability spec', () => {
    const spec = defineCapabilitySpec({
      capability_id: 'procurement.po.verify_sap_contract',
      name: 'Verify SAP Purchase Order Contract',
      description: 'Business capability contract for SAP PO verification',
      category: 'PROCUREMENT',
      input_schema: { po_number: 'string' },
      output_schema: { verified: 'boolean' },
    });

    expect(spec).toBeDefined();
    expect(spec.capability_id).toBe('procurement.po.verify_sap_contract');
  });
});
