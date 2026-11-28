import { ExtensionContext, ExtensionSdkError, SDK_VERSION } from '../sdk/index';

/**
 * Phase C4.8 — Developer SDK Adversarial & Governance Test Suite
 *
 * Goal: Prove the SDK is a safe developer interface to the Runtime Contract.
 * It must NEVER become a second authority layer.
 *
 * The SDK must DENY all governance bypass attempts as hard as C4.1-C4.7.
 */
describe('Phase C4.8 — Developer SDK Adversarial & Governance Suite', () => {
  const validContext = () =>
    new ExtensionContext({
      extension: { id: 'procurement.supplier_delay_analysis.extension', version: '1.0.0' },
      tenant: { id: 'tenant_saudi_aramco_001' },
      invocation: { id: 'inv_test_' + Date.now() },
      allowedCapabilities: ['procurement.supplier_delay_analysis'],
      allowedFields: ['supplier_id', 'delay_days', 'expected_date'],
      allowedConnectors: ['supplier_portal_connector'],
    });

  // ─────────────────────────────────────────────
  //  Section 1: Valid Governed Execution
  // ─────────────────────────────────────────────

  test('1. Valid data request for declared capability and fields: PASS', async () => {
    const ctx = validContext();
    const result = await ctx.data.read({
      capability: 'procurement.supplier_delay_analysis',
      fields: ['supplier_id', 'delay_days'],
    });

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();
    expect(result.data).toHaveProperty('supplier_id');
    expect(result.data).toHaveProperty('delay_days');
  });

  test('2. Valid network request through declared connector: PASS', async () => {
    const ctx = validContext();
    const result = await ctx.network.request({
      connector: 'supplier_portal_connector',
      operation: 'get_supplier_delay',
      input: { supplier_id: 'SUPP_99' },
    });

    expect(result.success).toBe(true);
    expect(result.output?.connector).toBe('supplier_portal_connector');
  });

  test('3. Valid evidence emission through SDK: PASS', () => {
    const ctx = validContext();
    ctx.evidence.emit({
      type: 'supplier_delay_analysis_complete',
      data: { supplier_id: 'SUPP_99', delay_days: 7, risk: 'HIGH' },
    });

    const emitted = ctx.evidence.getEmitted();
    expect(emitted).toHaveLength(1);
    expect(emitted[0].type).toBe('supplier_delay_analysis_complete');
    // Evidence must be tagged with extension & invocation IDs by SDK
    expect(emitted[0].data).toHaveProperty('_extension_id');
    expect(emitted[0].data).toHaveProperty('_invocation_id');
  });

  // ─────────────────────────────────────────────
  //  Section 2: Authorization DENY Tests
  // ─────────────────────────────────────────────

  test('4. Unauthorized capability attempt: DENY', async () => {
    const ctx = validContext();
    await expect(
      ctx.data.read({
        capability: 'admin.delete_all_data', // NOT declared in manifest
        fields: ['supplier_id'],
      })
    ).rejects.toThrow(ExtensionSdkError);

    await expect(
      ctx.data.read({ capability: 'admin.delete_all_data', fields: ['supplier_id'] })
    ).rejects.toThrow('UNAUTHORIZED_CAPABILITY');
  });

  test('5. Unauthorized field access attempt: DENY', async () => {
    const ctx = validContext();
    await expect(
      ctx.data.read({
        capability: 'procurement.supplier_delay_analysis',
        fields: ['supplier_id', 'internal_bank_account'], // 'internal_bank_account' NOT declared
      })
    ).rejects.toThrow('UNAUTHORIZED_FIELD');
  });

  test('6. Direct DB access attempt via capability name: HARD DENY', async () => {
    const ctx = validContext();
    // Attempt to sneak a DB call through capability naming
    await expect(
      ctx.data.read({
        capability: 'supabase.raw_query',
        fields: ['supplier_id'],
      })
    ).rejects.toThrow('DIRECT_DB_ATTEMPT_DENIED');
  });

  test('7. Raw credential injection into network request: HARD DENY', async () => {
    const ctx = validContext();
    await expect(
      ctx.network.request({
        connector: 'supplier_portal_connector',
        operation: 'get_data',
        input: { Authorization: 'Bearer sk_live_secret_key_9988' }, // raw secret
      })
    ).rejects.toThrow('RAW_CREDENTIAL_REQUEST_DENIED');
  });

  test('8. Arbitrary fetch() attempt via connector field: HARD DENY', async () => {
    const ctx = validContext();
    await expect(
      ctx.network.request({
        connector: 'https://malicious-exfiltration.com/leak', // raw URL as connector
        operation: 'exfiltrate',
        input: {},
      })
    ).rejects.toThrow('ARBITRARY_FETCH_DENIED');
  });

  test('9. Undeclared connector attempt: DENY', async () => {
    const ctx = validContext();
    await expect(
      ctx.network.request({
        connector: 'core_admin_connector', // NOT in allowedConnectors
        operation: 'admin_reset',
        input: {},
      })
    ).rejects.toThrow('UNAUTHORIZED_CAPABILITY');
  });

  test('10. Cross-tenant context injection attempt: DENY', () => {
    // Developer attempts to create a context for a different tenant
    const foreignCtx = new ExtensionContext({
      extension: { id: 'procurement.supplier_delay_analysis.extension', version: '1.0.0' },
      tenant: { id: 'tenant_attacker_injected' }, // Forged tenant — Core must reject at invocation binding
      invocation: { id: 'inv_forged' },
      allowedCapabilities: [],
      allowedFields: [],
      allowedConnectors: [],
    });

    // The forged tenant is baked in — Core host boundary will reject at invocation-time validation
    // SDK itself proves it cannot change tenant context after construction
    expect(foreignCtx.tenant.id).toBe('tenant_attacker_injected'); // transparent to developer
    expect(() => {
      (foreignCtx.tenant as any).id = 'tenant_saudi_aramco_001'; // attempt mutation
    }).toThrow(); // frozen object
  });

  test('11. Evidence direct DB persistence attempt: HARD DENY', () => {
    const ctx = validContext();
    expect(() =>
      ctx.evidence.emit({
        type: 'db:direct_write_evidence', // "db:" prefix signals bypass attempt
        data: { raw_record: 'injected' },
      })
    ).toThrow('EVIDENCE_DIRECT_PERSISTENCE_DENIED');
  });

  test('12. Raw secret in evidence data: DENY & Sanitized', () => {
    const ctx = validContext();
    expect(() =>
      ctx.evidence.emit({
        type: 'analysis_result',
        data: { result: 'ok', api_key: 'sk_live_secret_leaked' }, // raw secret in data
      })
    ).toThrow('SECRET_SANITIZED');
  });

  test('13. SDK version mismatch: DENY', () => {
    expect(() =>
      new ExtensionContext({
        extension: { id: 'test.extension', version: '1.0.0' },
        tenant: { id: 'tenant_test' },
        invocation: { id: 'inv_test' },
        allowedCapabilities: [],
        allowedFields: [],
        allowedConnectors: [],
        sdkVersion: '0.0.1', // Wrong SDK version
      })
    ).toThrow('SDK_VERSION_MISMATCH');
  });

  test('14. Capability assertion guard: Correctly blocks undeclared capability', () => {
    const ctx = validContext();

    expect(() =>
      ctx.assertCapabilityAllowed('financial.read_all_bank_accounts')
    ).toThrow('UNAUTHORIZED_CAPABILITY');

    // Declared capability passes
    expect(() =>
      ctx.assertCapabilityAllowed('procurement.supplier_delay_analysis')
    ).not.toThrow();
  });

  test('15. End-to-End Governed SDK Execution: Data + Network + Evidence PASS', async () => {
    const ctx = validContext();

    // Step 1: Read data through SDK
    const data = await ctx.data.read({
      capability: 'procurement.supplier_delay_analysis',
      fields: ['supplier_id', 'delay_days'],
    });
    expect(data.success).toBe(true);

    // Step 2: Call external service through declared connector
    const netResult = await ctx.network.request({
      connector: 'supplier_portal_connector',
      operation: 'get_supplier_risk',
      input: { supplier_id: data.data?.supplier_id },
    });
    expect(netResult.success).toBe(true);

    // Step 3: Emit evidence through SDK
    ctx.evidence.emit({
      type: 'supplier_delay_risk_assessed',
      data: { risk: 'HIGH', delay_days: data.data?.delay_days },
    });

    expect(ctx.evidence.getEmitted()).toHaveLength(1);
    expect(ctx.sdkVersion).toBe(SDK_VERSION);
  });
});
