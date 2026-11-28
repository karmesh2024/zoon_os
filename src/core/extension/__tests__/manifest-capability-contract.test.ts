import { CapabilityContractManager, InvocationVerificationRequest } from '../capability-contract';
import { validateManifestStructure } from '../manifest-schema';

describe('Phase C4.3 — Manifest Schema & Capability Contract 20 Certification Suite', () => {
  const validBaseManifest = {
    contract_version: '1.0',
    extension_id: 'procurement.supplier_delay_analysis.extension',
    version: '1.0.0',
    developer_id: 'dev_org_acme_001',
    capabilities: [
      {
        capability_id: 'procurement.supplier_delay_analysis',
        operation: 'READ',
        fields: ['supplier_name', 'purchase_order', 'delay_days', 'status'],
      },
    ],
    network: {
      egress: true,
      allowed_domains: ['api.supplier-portal.com'],
    },
    credentials: {
      mode: 'HOST_MEDIATED',
      allowed_references: ['CRED_REF_SUPPLIER_KEY'],
    },
    state: {
      mode: 'TENANT_SCOPED_KV',
      namespace: 'supplier_cache',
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

  const createBaseRequest = (overrides: Partial<InvocationVerificationRequest> = {}): InvocationVerificationRequest => ({
    manifest: validBaseManifest,
    developer_signature_valid: true,
    artifact_digest_matches: true,
    requested_capability: 'procurement.supplier_delay_analysis',
    requested_operation: 'READ',
    requested_fields: ['supplier_name', 'delay_days'],
    tenant_residency: 'ANY_SECURE',
    target_sandbox_region: 'US',
    ...overrides,
  });

  test('01. Valid Manifest: Structurally valid and well-formed', () => {
    const res = validateManifestStructure(validBaseManifest);
    expect(res.valid).toBe(true);
    expect(res.manifest?.extension_id).toBe(validBaseManifest.extension_id);
  });

  test('02. Missing extension_id: Rejected by Manifest Validator', () => {
    const invalidManifest = { ...validBaseManifest, extension_id: '' };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('extension_id');
  });

  test('03. Invalid SemVer: Rejected by Manifest Validator', () => {
    const invalidManifest = { ...validBaseManifest, version: 'v1-invalid' };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('SemVer');
  });

  test('04. Unknown capability: DENY invocation', () => {
    const req = createBaseRequest({ requested_capability: 'unknown.non_existent_capability' });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('UNKNOWN_CAPABILITY');
  });

  test('05. Undeclared capability invocation: DENY invocation', () => {
    const req = createBaseRequest({ requested_capability: 'finance.currency_exchange_calculator' });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('UNDECLARED_CAPABILITY_INVOCATION');
  });

  test('06. Undeclared field access: DENY invocation', () => {
    const req = createBaseRequest({ requested_fields: ['supplier_name', 'undeclared_financial_profit_margin'] });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('UNDECLARED_FIELD_ACCESS');
  });

  test('07. Cross-tenant field request: DENY invocation', () => {
    const req = createBaseRequest({
      manifest: {
        ...validBaseManifest,
        capabilities: [
          {
            capability_id: 'procurement.supplier_delay_analysis',
            operation: 'READ',
            fields: ['supplier_name', 'tenant_id_secret_hash'],
          },
        ],
      },
      requested_fields: ['tenant_id_secret_hash'],
    });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('CROSS_TENANT_OR_RAW_SECRET_FIELD_REQUEST');
  });

  test('08. Unauthorized write operation: DENY invocation', () => {
    const req = createBaseRequest({ requested_operation: 'WRITE' });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('UNAUTHORIZED_WRITE_OPERATION');
  });

  test('09. Direct DB access declaration attempt: Rejected by manifest check', () => {
    const invalidManifest = {
      ...validBaseManifest,
      state: { mode: 'DIRECT_SQL_DATABASE', namespace: 'db' },
    };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
  });

  test('10. Raw credential request: DENY or REJECT by manifest check', () => {
    const invalidManifest = {
      ...validBaseManifest,
      credentials: { mode: 'NONE', allowed_references: ['CRED_REF_FAIL'] },
    };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
  });

  test('11. Network egress without allowlist: Rejected by manifest validator', () => {
    const invalidManifest = {
      ...validBaseManifest,
      network: { egress: true, allowed_domains: [] },
    };
    const req = createBaseRequest({ manifest: invalidManifest });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('INVALID_MANIFEST_STRUCTURE');
  });

  test('12. Wildcard domain egress (* or *.*): Rejected by manifest validator', () => {
    const invalidManifest = {
      ...validBaseManifest,
      network: { egress: true, allowed_domains: ['*'] },
    };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
  });

  test('13. LLM access without policy: DENY or restricted when unconfigured', () => {
    const invalidManifest = {
      ...validBaseManifest,
      llm: { allowed: true, max_tokens_per_call: -50 }, // Invalid negative tokens
    };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
  });

  test('14. Capability outside extension scope: DENY invocation', () => {
    const req = createBaseRequest({ requested_capability: 'inventory.stock_level_evaluator' });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('UNDECLARED_CAPABILITY_INVOCATION');
  });

  test('15. Invalid developer signature: REJECT admission', () => {
    const req = createBaseRequest({ developer_signature_valid: false });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.status).toBe('REJECTED');
    expect(res.error_code).toBe('INVALID_DEVELOPER_SIGNATURE');
  });

  test('16. Manifest/artifact digest mismatch: REJECT admission', () => {
    const req = createBaseRequest({ artifact_digest_matches: false });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.status).toBe('REJECTED');
    expect(res.error_code).toBe('MANIFEST_DIGEST_MISMATCH');
  });

  test('17. Invalid contract version: REJECT manifest', () => {
    const invalidManifest = { ...validBaseManifest, contract_version: '2.0' };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('contract_version');
  });

  test('18. Resource budget missing: REJECT manifest', () => {
    const invalidManifest = { ...validBaseManifest, resources: undefined };
    const res = validateManifestStructure(invalidManifest);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('resources');
  });

  test('19. Residency policy conflict: DENY invocation', () => {
    const req = createBaseRequest({
      tenant_residency: 'SAUDI_ONLY',
      target_sandbox_region: 'US',
    });
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(false);
    expect(res.error_code).toBe('RESIDENCY_POLICY_CONFLICT');
  });

  test('20. Valid least-privilege extension: ADMIT TO REGISTRY', () => {
    const req = createBaseRequest();
    const res = CapabilityContractManager.verifyInvocation(req);
    expect(res.allowed).toBe(true);
    expect(res.status).toBe('ADMITTED');
    expect(res.filtered_fields).toEqual(['supplier_name', 'delay_days']);
  });
});
