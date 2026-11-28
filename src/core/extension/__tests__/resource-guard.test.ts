import {
  ResourceGuard,
  DEFAULT_ZOON_CORE_RESOURCE_POLICY,
  ResourceCeiling,
} from '../resource-guard';
import { ThreatGuard } from '../threat-model';

describe('Phase C4.7 — Resource Guard, Data Minimization & Circuit Breaker State Machine Suite', () => {
  const extensionId = 'procurement.supplier_delay_analysis.extension';

  beforeEach(() => {
    ResourceGuard.resetForTesting();
    ThreatGuard.resetForTesting();
  });

  // ─────────────────────────────────────────────
  //  Section 1: Resource Ceiling Computation
  // ─────────────────────────────────────────────

  test('1. Manifest Requests Within Core Policy: Effective = Manifest', () => {
    const manifestRequested: Partial<ResourceCeiling> = {
      max_cpu_ms: 2000,
      max_memory_mb: 128,
      max_payload_bytes: 512 * 1024, // 512 KB
      max_network_requests: 20,
      max_llm_calls: 5,
    };

    const effective = ResourceGuard.computeEffectiveCeiling(manifestRequested);

    expect(effective.max_cpu_ms).toBe(2000);
    expect(effective.max_memory_mb).toBe(128);
    expect(effective.max_payload_bytes).toBe(512 * 1024);
    expect(effective.max_network_requests).toBe(20);
    expect(effective.max_llm_calls).toBe(5);
  });

  test('2. Manifest Requests EXCEED Core Policy: Effective = Core Policy Ceiling', () => {
    const manifestRequested: Partial<ResourceCeiling> = {
      max_cpu_ms: 99_999,        // Far exceeds 5000ms core ceiling
      max_memory_mb: 99_999,     // Far exceeds 256MB core ceiling
      max_payload_bytes: 99_999_999, // Far exceeds 2MB core ceiling
      max_network_requests: 9999,
      max_llm_calls: 9999,
    };

    const effective = ResourceGuard.computeEffectiveCeiling(manifestRequested);

    expect(effective.max_cpu_ms).toBe(DEFAULT_ZOON_CORE_RESOURCE_POLICY.max_cpu_ms);
    expect(effective.max_memory_mb).toBe(DEFAULT_ZOON_CORE_RESOURCE_POLICY.max_memory_mb);
    expect(effective.max_payload_bytes).toBe(DEFAULT_ZOON_CORE_RESOURCE_POLICY.max_payload_bytes);
    expect(effective.max_network_requests).toBe(DEFAULT_ZOON_CORE_RESOURCE_POLICY.max_network_requests);
    expect(effective.max_llm_calls).toBe(DEFAULT_ZOON_CORE_RESOURCE_POLICY.max_llm_calls);
  });

  // ─────────────────────────────────────────────
  //  Section 2: Data Minimization
  // ─────────────────────────────────────────────

  test('3. Data Minimization: Only Declared Fields Pass Through to Sandbox', () => {
    const fullPayload = {
      supplier_id: 'SUPP_99',
      supplier_name: 'Al-Rashid Supplies',
      delay_days: 7,
      internal_notes: 'CONFIDENTIAL: Pricing negotiations active',
      raw_db_id: 'uuid-secret-handle-12345',
    };

    const allowedFields = ['supplier_id', 'delay_days'];
    const minimized = ResourceGuard.applyDataMinimization(fullPayload, allowedFields);

    expect(minimized).toHaveProperty('supplier_id', 'SUPP_99');
    expect(minimized).toHaveProperty('delay_days', 7);
    expect(minimized).not.toHaveProperty('supplier_name');
    expect(minimized).not.toHaveProperty('internal_notes');
    expect(minimized).not.toHaveProperty('raw_db_id');
  });

  test('4. Data Minimization: Empty Allowed Fields Yields Empty Payload', () => {
    const fullPayload = {
      supplier_id: 'SUPP_99',
      delay_days: 7,
    };

    const minimized = ResourceGuard.applyDataMinimization(fullPayload, []);

    expect(Object.keys(minimized)).toHaveLength(0);
  });

  test('5. Data Minimization: Wildcard (*) WITHOUT Core Authorization → DENY (Empty Payload)', () => {
    const fullPayload = { supplier_id: 'SUPP_99', delay_days: 7 };

    // coreAuthorizedFullAccess NOT passed (defaults to false)
    const minimized = ResourceGuard.applyDataMinimization(fullPayload, ['*']);

    // C4.3 principle: wildcard alone is NOT sufficient
    expect(Object.keys(minimized)).toHaveLength(0);
  });

  test('5b. Data Minimization: Wildcard (*) WITH Explicit Core Authorization → Full Payload', () => {
    const fullPayload = { supplier_id: 'SUPP_99', delay_days: 7 };

    // coreAuthorizedFullAccess = true (resolved by Invocation Authorization BEFORE this call)
    const minimized = ResourceGuard.applyDataMinimization(fullPayload, ['*'], true);

    expect(minimized).toEqual(fullPayload);
  });

  // ─────────────────────────────────────────────
  //  Section 3: Circuit Breaker State Machine
  // ─────────────────────────────────────────────

  test('6. Healthy Extension: Initial Circuit Breaker State = HEALTHY', () => {
    const status = ResourceGuard.getCircuitBreakerStatus(extensionId);

    expect(status.state).toBe('HEALTHY');
    expect(status.consecutive_violations).toBe(0);
  });

  test('7. First Violation: HEALTHY → THROTTLED', () => {
    const status = ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded: 5050ms > 5000ms');

    expect(status.state).toBe('THROTTLED');
    expect(status.consecutive_violations).toBe(1);
  });

  test('8. Third Violation: THROTTLED → CIRCUIT_OPEN', () => {
    ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded: 5050ms > 5000ms');
    ResourceGuard.recordViolation(extensionId, 'Memory ceiling exceeded: 260MB > 256MB');
    const status = ResourceGuard.recordViolation(extensionId, 'Payload exfiltration ceiling breach: 3MB > 2MB');

    expect(status.state).toBe('CIRCUIT_OPEN');
    expect(status.consecutive_violations).toBe(3);
  });

  test('9. Fourth Violation: CIRCUIT_OPEN → QUARANTINED (ThreatGuard Activated)', () => {
    ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded #1');
    ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded #2');
    ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded #3');
    const status = ResourceGuard.recordViolation(extensionId, 'CPU budget exceeded #4 — Final violation');

    expect(status.state).toBe('QUARANTINED');
    expect(status.consecutive_violations).toBe(4);
    // Must also be registered in ThreatGuard
    expect(ThreatGuard.isQuarantined(extensionId)).toBe(true);
  });

  test('10. Successful Execution Resets Circuit Breaker to HEALTHY', () => {
    ResourceGuard.recordViolation(extensionId, 'Temporary CPU spike');
    const throttledStatus = ResourceGuard.getCircuitBreakerStatus(extensionId);
    expect(throttledStatus.state).toBe('THROTTLED');

    ResourceGuard.recordSuccess(extensionId);
    const recoveredStatus = ResourceGuard.getCircuitBreakerStatus(extensionId);

    expect(recoveredStatus.state).toBe('HEALTHY');
    expect(recoveredStatus.consecutive_violations).toBe(0);
  });
});
