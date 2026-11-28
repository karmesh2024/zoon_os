import { CanaryEngineManager, CanaryConfig } from '../canary-engine';
import { ExtensionRegistryManager, RegistryRecordInput } from '../extension-registry';
import { ExtensionCertificationPipeline, ExtensionSubmissionRequest } from '../certification-pipeline';

describe('Zoon Enterprise AI OS v3.1.4 — Phase C4.10 Canary Engine & Progressive Delivery', () => {
  const EXT_ID = 'ext.procurement.delay_analyzer';
  const TARGET_VER = '1.2.0';
  const STABLE_VER = '1.1.0';
  const DEV_ID = 'dev_alpha_101';
  const KEY_ID = 'key_alpha_101';

  const validManifest = {
    contract_version: '1.0',
    extension_id: EXT_ID,
    version: TARGET_VER,
    developer_id: DEV_ID,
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

  const artifactPayload = `console.log('v1.2.0 canary payload');`;

  const setupAdmittedArtifact = (extId: string = EXT_ID, version: string = TARGET_VER) => {
    const input: RegistryRecordInput = {
      extension_id: extId,
      version,
      developer_id: DEV_ID,
      developer_key_id: KEY_ID,
      artifact_payload: artifactPayload,
      manifest_json: validManifest,
      signature_hex: 'valid_signature_hash_123',
    };
    ExtensionRegistryManager.registerArtifact(input);
  };

  beforeEach(() => {
    CanaryEngineManager.resetForTesting();
  });

  // TEST 01
  test('01: Progressive rollout initiation (PASS)', () => {
    setupAdmittedArtifact();

    const config: CanaryConfig = {
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      previous_stable_version: STABLE_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    };

    const state = CanaryEngineManager.initiateRollout(config);

    expect(state.rollout_id).toBeDefined();
    expect(state.current_stage).toBe('STAGE_0_INACTIVE');
    expect(state.traffic_percentage).toBe(0);
    expect(state.status).toBe('PENDING');
  });

  // TEST 02
  test('02: Uncertified artifact rollout rejection (DENY)', () => {
    const config: CanaryConfig = {
      extension_id: 'ext.unadmitted.fake',
      target_version: '9.9.9',
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    };

    expect(() => {
      CanaryEngineManager.initiateRollout(config);
    }).toThrow(/Uncertified or unadmitted artifact version/);
  });

  // TEST 03
  test('03: Sequential stage promotion (PASS)', () => {
    setupAdmittedArtifact();
    const config: CanaryConfig = {
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    };

    CanaryEngineManager.initiateRollout(config);

    // 0% -> 5%
    let s = CanaryEngineManager.promoteStage(EXT_ID);
    expect(s.current_stage).toBe('STAGE_5_INTERNAL');
    expect(s.traffic_percentage).toBe(5);

    // 5% -> 25%
    s = CanaryEngineManager.promoteStage(EXT_ID);
    expect(s.current_stage).toBe('STAGE_25_CANARY');
    expect(s.traffic_percentage).toBe(25);

    // 25% -> 50%
    s = CanaryEngineManager.promoteStage(EXT_ID);
    expect(s.current_stage).toBe('STAGE_50_EXPANDED');
    expect(s.traffic_percentage).toBe(50);

    // 50% -> 100% (STABLE)
    s = CanaryEngineManager.promoteStage(EXT_ID);
    expect(s.current_stage).toBe('STAGE_100_FULL_RELEASE');
    expect(s.traffic_percentage).toBe(100);
    expect(s.status).toBe('STABLE');
  });

  // TEST 04
  test('04: Deterministic traffic routing sampling (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });

    // 0% stage -> should return false for all hashes
    expect(CanaryEngineManager.shouldRouteToCanary(EXT_ID, 'request_001')).toBe(false);

    // Promote to 50%
    CanaryEngineManager.promoteStage(EXT_ID); // 5%
    CanaryEngineManager.promoteStage(EXT_ID); // 25%
    CanaryEngineManager.promoteStage(EXT_ID); // 50%

    // Sample 100 requests and measure routing distribution
    let canaryCount = 0;
    for (let i = 0; i < 100; i++) {
      if (CanaryEngineManager.shouldRouteToCanary(EXT_ID, `request_hash_${i}`)) {
        canaryCount++;
      }
    }

    // Expect roughly 40-60 out of 100 sampled to route to canary
    expect(canaryCount).toBeGreaterThan(30);
    expect(canaryCount).toBeLessThan(70);
  });

  // TEST 05
  test('05: Metric aggregation telemetry (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });

    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 120, true);
    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 150, true);
    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 500, false); // Failed invocation

    const state = CanaryEngineManager.getRolloutState(EXT_ID)!;
    expect(state.metrics.total_invocations).toBe(3);
    expect(state.metrics.failed_invocations).toBe(1);
    expect(state.metrics.total_latency_ms).toBe(770);
  });

  // TEST 06
  test('06: Automatic rollback on error rate breach (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.10, // 10% max allowed
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID); // 5%

    // Record 10 invocations with 3 failures (30% error rate)
    for (let i = 0; i < 7; i++) CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 50, true);
    for (let i = 0; i < 3; i++) CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 50, false);

    const decision = CanaryEngineManager.evaluateHealthAndDecide(EXT_ID);

    expect(decision.action).toBe('ROLLBACK');
    expect(decision.traffic_percentage).toBe(0);

    const state = CanaryEngineManager.getRolloutState(EXT_ID)!;
    expect(state.status).toBe('ROLLED_BACK');
    expect(state.rollback_reason).toContain('Error rate');
  });

  // TEST 07
  test('07: Automatic rollback on SLA latency breach (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.10,
      max_latency_ms: 200, // 200ms max allowed SLA
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID);

    // Record 6 invocations with average latency 400ms
    for (let i = 0; i < 6; i++) {
      CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 400, true);
    }

    const decision = CanaryEngineManager.evaluateHealthAndDecide(EXT_ID);

    expect(decision.action).toBe('ROLLBACK');
    const state = CanaryEngineManager.getRolloutState(EXT_ID)!;
    expect(state.status).toBe('ROLLED_BACK');
    expect(state.rollback_reason).toContain('Average latency');
  });

  // TEST 08
  test('08: Automatic rollback on security violation (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.10,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID);

    // Record invocation with security violation (e.g. ThreatGuard / ResourceGuard trigger)
    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 50, false, true);

    const decision = CanaryEngineManager.evaluateHealthAndDecide(EXT_ID);

    expect(decision.action).toBe('ROLLBACK');
    const state = CanaryEngineManager.getRolloutState(EXT_ID)!;
    expect(state.status).toBe('ROLLED_BACK');
    expect(state.rollback_reason).toContain('Security Violation Detected');
  });

  // TEST 09
  test('09: Emergency Kill-Switch execution (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID); // 5%

    const result = CanaryEngineManager.emergencyRevoke(EXT_ID, TARGET_VER, 'Critical zero-day vulnerability detected');

    expect(result.state.status).toBe('EMERGENCY_REVOKED');
    expect(result.state.traffic_percentage).toBe(0);

    // Verify cascaded revocation in ExtensionRegistry
    const regRecord = ExtensionRegistryManager.getArtifactRecord(EXT_ID, TARGET_VER);
    expect(regRecord?.status).toBe('REVOKED');
  });

  // TEST 10
  test('10: Emergency revocation propagation timing target (PASS - Target < 1s)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });

    const result = CanaryEngineManager.emergencyRevoke(EXT_ID, TARGET_VER, 'Performance regression test');

    // Wall-clock propagation measurement target < 1000ms
    expect(result.revocation_time_ms).toBeLessThan(1000);
  });

  // TEST 11
  test('11: Post-rollback traffic isolation (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID); // 5%

    CanaryEngineManager.rollback(EXT_ID, 'Manual operator rollback');

    // Assert zero traffic to canary post rollback
    for (let i = 0; i < 50; i++) {
      expect(CanaryEngineManager.shouldRouteToCanary(EXT_ID, `req_${i}`)).toBe(false);
    }
  });

  // TEST 12
  test('12: Canary does not grant execution authority (HARD DENY)', () => {
    expect(() => {
      CanaryEngineManager.assertCanaryDoesNotGrantAuthority(EXT_ID);
    }).toThrow(/403 HARD DENY/);
  });

  // TEST 13
  test('13: Concurrency safety during promotion & kill-switch (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });

    // Simulate concurrent requests & promotion
    CanaryEngineManager.promoteStage(EXT_ID);
    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 40, true);
    CanaryEngineManager.emergencyRevoke(EXT_ID, TARGET_VER, 'Concurrent kill');

    const state = CanaryEngineManager.getRolloutState(EXT_ID)!;
    expect(state.status).toBe('EMERGENCY_REVOKED');
    expect(state.traffic_percentage).toBe(0);

    // Promotion after kill-switch should fail
    expect(() => {
      CanaryEngineManager.promoteStage(EXT_ID);
    }).toThrow(/Cannot promote rollout in status EMERGENCY_REVOKED/);
  });

  // TEST 14
  test('14: Audit trail integrity (PASS)', () => {
    setupAdmittedArtifact();
    CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 1000,
      auto_rollback_enabled: true,
    });
    CanaryEngineManager.promoteStage(EXT_ID);
    CanaryEngineManager.emergencyRevoke(EXT_ID, TARGET_VER, 'Audit test');

    const logs = CanaryEngineManager.getAuditLogs(EXT_ID);
    expect(logs.length).toBe(3);
    expect(logs[0].action).toBe('INITIATE');
    expect(logs[1].action).toBe('PROMOTE');
    expect(logs[2].action).toBe('EMERGENCY_KILL');
  });

  // TEST 15
  test('15: Full E2E Progressive Delivery & Emergency Revocation Flow (PASS)', () => {
    // 1. Admitted Artifact setup
    setupAdmittedArtifact();

    // 2. Initiate Progressive Rollout (0%)
    const state = CanaryEngineManager.initiateRollout({
      extension_id: EXT_ID,
      target_version: TARGET_VER,
      previous_stable_version: STABLE_VER,
      error_rate_threshold: 0.05,
      max_latency_ms: 500,
      auto_rollback_enabled: true,
    });
    expect(state.status).toBe('PENDING');

    // 3. Promote to 5% internal stage
    CanaryEngineManager.promoteStage(EXT_ID);

    // 4. Record normal metrics
    for (let i = 0; i < 10; i++) {
      CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 80, true);
    }

    // 5. Evaluate Health -> Healthy -> Recommend Promote
    let decision = CanaryEngineManager.evaluateHealthAndDecide(EXT_ID);
    expect(decision.action).toBe('PROMOTE');

    // 6. Promote to 25% Canary stage
    CanaryEngineManager.promoteStage(EXT_ID);

    // 7. Inject Security Violation Anomaly
    CanaryEngineManager.recordInvocationMetrics(EXT_ID, TARGET_VER, 100, false, true);

    // 8. Decision Engine evaluates -> Automatically triggers Rollback
    decision = CanaryEngineManager.evaluateHealthAndDecide(EXT_ID);
    expect(decision.action).toBe('ROLLBACK');

    // 9. Operator triggers Emergency Revocation (Kill-Switch)
    const killResult = CanaryEngineManager.emergencyRevoke(EXT_ID, TARGET_VER, 'E2E Emergency Kill');

    expect(killResult.revocation_time_ms).toBeLessThan(1000);
    expect(killResult.state.status).toBe('EMERGENCY_REVOKED');
    expect(ExtensionRegistryManager.getArtifactRecord(EXT_ID, TARGET_VER)?.status).toBe('REVOKED');
  });
});
