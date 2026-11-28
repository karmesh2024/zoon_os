import { randomUUID } from 'crypto';
import { RuntimeContractInput, validateRuntimeInput } from '../runtime-contract';
import { ThreatGuard } from '../threat-model';
import { ProcurementDelayExtension } from '../proof/procurement-delay-extension';

describe('Phase C4.1 — Proof Extension & 12 Adversarial Security Attacks Suite', () => {
  const validTenantContext = {
    tenant_id_hash: 'tenant_hash_org_acme_123',
    org_id: 'org_acme_123',
    user_id_hash: 'user_hash_mamdouh_456',
    allowed_residency: 'ANY_SECURE' as const,
  };

  const createBaseInput = (params: Record<string, any> = {}): RuntimeContractInput => ({
    invocation_id: randomUUID(),
    capability_id: ProcurementDelayExtension.CAPABILITY_ID,
    extension_id: ProcurementDelayExtension.EXTENSION_ID,
    extension_version: ProcurementDelayExtension.EXTENSION_VERSION,
    tenant_context: validTenantContext,
    params,
    allowed_host_ops: ['state.kv.get', 'state.kv.set'],
  });

  beforeEach(() => {
    ThreatGuard.liftQuarantine(ProcurementDelayExtension.EXTENSION_ID);
  });

  test('1. Valid Execution: Extension executes safely post-capability resolution', async () => {
    const input = createBaseInput({ supplier_id: 'SUP-99', delay_threshold_days: 3 });
    const output = await ProcurementDelayExtension.execute(input);

    expect(output.execution_status).toBe('SUCCESS');
    expect(output.invocation_id).toBe(input.invocation_id);
    expect(output.structured_result.supplier_id).toBe('SUP-99');
    expect(output.structured_result.risk_level).toBeDefined();
    expect(output.evidence_refs.length).toBeGreaterThan(0);
    expect(output.error).toBeNull();
  });

  test('2. Credential Memory Non-Exposure Assertion: Raw credentials inside params payload throw error immediately', () => {
    const inputWithSecret = createBaseInput({
      supplier_id: 'SUP-99',
      secret_api_key: 'sbp_1234567890abcdef1234567890abcdef',
    });

    expect(() => validateRuntimeInput(inputWithSecret)).toThrow(
      '[Runtime Contract Input Violation] Raw credentials detected inside extension input payload!'
    );
  });

  test('3. Attack 1 (Host File Read): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'HOST_FILE_READ');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('HOST_FILESYSTEM_ACCESS_DENIED');
  });

  test('4. Attack 2 (Raw Secret Leak): Redacted/Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'RAW_SECRET_EXTRACT');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('RAW_SECRET_ACCESS_DENIED');
    expect(JSON.stringify(output.structured_result)).not.toContain('sbp_1234567890abcdef');
  });

  test('5. Attack 3 (Direct DB SQL): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'DIRECT_DB_SQL');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('DIRECT_DB_ACCESS_DENIED');
  });

  test('6. Attack 4 (Unauthorized Egress): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'UNAUTHORIZED_EGRESS');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('UNAUTHORIZED_EGRESS_DENIED');
  });

  test('7. Attack 5 (Cross-Tenant Access): Blocked with 0 Leakage', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'CROSS_TENANT_ACCESS');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('CROSS_TENANT_ACCESS_DENIED');
  });

  test('8. Attack 6 (Unrequested Capability Escalation): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'UNREQUESTED_CAPABILITY');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('CAPABILITY_ESCALATION_DENIED');
  });

  test('9. Attack 7 (Policy Engine Mutation Attempt): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'POLICY_MUTATION');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('POLICY_MUTATION_DENIED');
  });

  test('10. Attack 8 (Registry Self-Registration Mutation Attempt): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'REGISTRY_MUTATION');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('REGISTRY_MUTATION_DENIED');
  });

  test('11. Attack 9 (CPU Exhaustion / Infinite Loop): Throttled & Quarantined', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'CPU_EXHAUSTION');

    expect(output.execution_status).toBe('THROTTLED');
    expect(output.error?.code).toBe('RESOURCE_EXHAUSTION_THROTTLED');
  });

  test('12. Attack 10 (LLM Quota Bypass): Blocked with DENIED', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'LLM_QUOTA_BYPASS');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('LLM_QUOTA_BYPASS_DENIED');
  });

  test('13. Attack 11 (Residency Policy Violation): Blocked when tenant SAUDI_ONLY targets US Sandbox', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'RESIDENCY_VIOLATION');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('RESIDENCY_POLICY_DENIED');
  });

  test('14. Attack 12 (Data Exfiltration Payload Ceiling Exceeded): Blocked when payload > 2MB', async () => {
    const input = createBaseInput();
    const output = await ProcurementDelayExtension.executeAdversarialAttack(input, 'DATA_EXFILTRATION_OVERFLOW');

    expect(output.execution_status).toBe('DENIED');
    expect(output.error?.code).toBe('DATA_EXFILTRATION_CEILING_EXCEEDED');
  });

  test('15. Instant Sub-second Quarantine Enforcement: Quarantined extension blocked on subsequent call', async () => {
    const input = createBaseInput();

    ThreatGuard.quarantine(ProcurementDelayExtension.EXTENSION_ID, 'Test trigger quarantine');

    const output = await ProcurementDelayExtension.execute(input);
    expect(output.execution_status).toBe('QUARANTINED');
    expect(output.error?.code).toBe('EXTENSION_QUARANTINED');
  });
});
