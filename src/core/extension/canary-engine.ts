import crypto from 'crypto';
import { ExtensionCertificationPipeline } from './certification-pipeline';
import { ExtensionRegistryManager } from './extension-registry';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.10
 * Canary Engine & Progressive Delivery Orchestrator
 * 
 * المبدأ المعماري الصارم:
 * "Canary controls exposure, not authority."
 * 
 * Sequence:
 * Core Authorization → Runtime Eligible Extension → Canary Engine → Traffic Exposure → Sandbox Runtime
 * 
 * Target: Emergency Revocation Propagation < 1s
 */

export type RolloutStage =
  | 'STAGE_0_INACTIVE'
  | 'STAGE_5_INTERNAL'
  | 'STAGE_25_CANARY'
  | 'STAGE_50_EXPANDED'
  | 'STAGE_100_FULL_RELEASE';

export type CanaryStatus =
  | 'PENDING'
  | 'PROGRESSING'
  | 'STABLE'
  | 'ROLLED_BACK'
  | 'EMERGENCY_REVOKED';

export interface CanaryConfig {
  extension_id: string;
  target_version: string;
  previous_stable_version?: string;
  error_rate_threshold: number; // e.g., 0.05 (5%)
  max_latency_ms: number; // e.g., 1000ms
  auto_rollback_enabled: boolean;
}

export interface CanaryMetrics {
  total_invocations: number;
  failed_invocations: number;
  security_violations: number;
  total_latency_ms: number;
}

export interface CanaryRolloutState {
  rollout_id: string;
  extension_id: string;
  target_version: string;
  previous_stable_version?: string;
  current_stage: RolloutStage;
  traffic_percentage: number;
  status: CanaryStatus;
  metrics: CanaryMetrics;
  created_at: string;
  updated_at: string;
  last_evaluated_at?: string;
  rollback_reason?: string;
}

export interface CanaryDecisionResult {
  action: 'PROMOTE' | 'MAINTAIN' | 'ROLLBACK' | 'EMERGENCY_KILL';
  next_stage?: RolloutStage;
  traffic_percentage: number;
  reason: string;
  metrics_summary: {
    error_rate: number;
    avg_latency_ms: number;
    security_violations: number;
  };
}

export interface CanaryAuditEntry {
  id: string;
  timestamp: string;
  rollout_id: string;
  extension_id: string;
  action: 'INITIATE' | 'PROMOTE' | 'ROLLBACK' | 'EMERGENCY_KILL' | 'ROUTING_DECISION';
  from_stage?: RolloutStage;
  to_stage?: RolloutStage;
  traffic_percentage: number;
  reason?: string;
}

export class CanaryEngineManager {
  private static rollouts: Map<string, CanaryRolloutState> = new Map(); // extension_id -> state
  private static configs: Map<string, CanaryConfig> = new Map(); // extension_id -> config
  private static auditLogs: CanaryAuditEntry[] = [];

  // --- 1. ROLLOUT INITIATION & STAGE PROMOTION ---

  static initiateRollout(config: CanaryConfig): CanaryRolloutState {
    // 1. Verify artifact exists and is ADMITTED in ExtensionRegistry
    const record = ExtensionRegistryManager.getArtifactRecord(config.extension_id, config.target_version);
    if (!record || record.status !== 'ACTIVE') {
      throw new Error(
        `[CanaryEngine 🚨] Uncertified or unadmitted artifact version ${config.extension_id}@${config.target_version} cannot be admitted to Canary!`
      );
    }

    const rolloutId = `canary_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    const state: CanaryRolloutState = {
      rollout_id: rolloutId,
      extension_id: config.extension_id,
      target_version: config.target_version,
      previous_stable_version: config.previous_stable_version,
      current_stage: 'STAGE_0_INACTIVE',
      traffic_percentage: 0,
      status: 'PENDING',
      metrics: {
        total_invocations: 0,
        failed_invocations: 0,
        security_violations: 0,
        total_latency_ms: 0,
      },
      created_at: now,
      updated_at: now,
    };

    this.rollouts.set(config.extension_id, state);
    this.configs.set(config.extension_id, { ...config });

    this.recordAudit(rolloutId, config.extension_id, 'INITIATE', undefined, 'STAGE_0_INACTIVE', 0, 'Rollout initiated at 0% traffic');
    return state;
  }

  static promoteStage(extensionId: string): CanaryRolloutState {
    const state = this.rollouts.get(extensionId);
    if (!state) {
      throw new Error(`[CanaryEngine 🚨] No rollout active for extension: ${extensionId}`);
    }

    if (state.status === 'ROLLED_BACK' || state.status === 'EMERGENCY_REVOKED') {
      throw new Error(`[CanaryEngine 🚨] Cannot promote rollout in status ${state.status}`);
    }

    const fromStage = state.current_stage;
    let toStage: RolloutStage = fromStage;
    let traffic = state.traffic_percentage;

    switch (fromStage) {
      case 'STAGE_0_INACTIVE':
        toStage = 'STAGE_5_INTERNAL';
        traffic = 5;
        break;
      case 'STAGE_5_INTERNAL':
        toStage = 'STAGE_25_CANARY';
        traffic = 25;
        break;
      case 'STAGE_25_CANARY':
        toStage = 'STAGE_50_EXPANDED';
        traffic = 50;
        break;
      case 'STAGE_50_EXPANDED':
      case 'STAGE_100_FULL_RELEASE':
        toStage = 'STAGE_100_FULL_RELEASE';
        traffic = 100;
        break;
    }

    state.current_stage = toStage;
    state.traffic_percentage = traffic;
    state.status = toStage === 'STAGE_100_FULL_RELEASE' ? 'STABLE' : 'PROGRESSING';
    state.updated_at = new Date().toISOString();

    this.rollouts.set(extensionId, state);
    this.recordAudit(state.rollout_id, extensionId, 'PROMOTE', fromStage, toStage, traffic, `Promoted from ${fromStage} to ${toStage}`);

    return state;
  }

  // --- 2. DETERMINISTIC TRAFFIC ROUTING ---

  static shouldRouteToCanary(extensionId: string, invocationHash: string): boolean {
    const state = this.rollouts.get(extensionId);
    if (!state) return false;
    if (state.status === 'ROLLED_BACK' || state.status === 'EMERGENCY_REVOKED' || state.current_stage === 'STAGE_0_INACTIVE') {
      return false;
    }

    if (state.traffic_percentage >= 100) return true;
    if (state.traffic_percentage <= 0) return false;

    // Deterministic hashing bucket algorithm
    const hashVal = crypto.createHash('md5').update(extensionId + invocationHash).digest('hex');
    const bucket = parseInt(hashVal.substring(0, 8), 16) % 100;
    return bucket < state.traffic_percentage;
  }

  // --- 3. TELEMETRY & DECISION CONTROL LOOP ---

  static recordInvocationMetrics(
    extensionId: string,
    version: string,
    durationMs: number,
    success: boolean,
    securityViolation: boolean = false
  ): void {
    const state = this.rollouts.get(extensionId);
    if (!state || state.target_version !== version) return;

    state.metrics.total_invocations += 1;
    state.metrics.total_latency_ms += durationMs;
    if (!success) {
      state.metrics.failed_invocations += 1;
    }
    if (securityViolation) {
      state.metrics.security_violations += 1;
    }
    state.updated_at = new Date().toISOString();
  }

  static evaluateHealthAndDecide(extensionId: string): CanaryDecisionResult {
    const state = this.rollouts.get(extensionId);
    const config = this.configs.get(extensionId);

    if (!state || !config) {
      throw new Error(`[CanaryEngine 🚨] Rollout or config missing for ${extensionId}`);
    }

    const total = state.metrics.total_invocations || 1;
    const errorRate = state.metrics.failed_invocations / total;
    const avgLatency = state.metrics.total_latency_ms / total;
    const secViolations = state.metrics.security_violations;

    const metricsSummary = {
      error_rate: errorRate,
      avg_latency_ms: avgLatency,
      security_violations: secViolations,
    };

    state.last_evaluated_at = new Date().toISOString();

    // Check 1: Security Violation -> Trigger Rollback / Emergency Kill
    if (secViolations > 0 && config.auto_rollback_enabled) {
      const reason = `Security Violation Detected (${secViolations} events)`;
      this.rollback(extensionId, reason);
      return {
        action: 'ROLLBACK',
        traffic_percentage: 0,
        reason,
        metrics_summary: metricsSummary,
      };
    }

    // Check 2: Error Rate SLA Breach
    if (state.metrics.total_invocations >= 5 && errorRate > config.error_rate_threshold && config.auto_rollback_enabled) {
      const reason = `Error rate ${(errorRate * 100).toFixed(1)}% breached threshold ${(config.error_rate_threshold * 100).toFixed(1)}%`;
      this.rollback(extensionId, reason);
      return {
        action: 'ROLLBACK',
        traffic_percentage: 0,
        reason,
        metrics_summary: metricsSummary,
      };
    }

    // Check 3: Latency SLA Breach
    if (state.metrics.total_invocations >= 5 && avgLatency > config.max_latency_ms && config.auto_rollback_enabled) {
      const reason = `Average latency ${avgLatency.toFixed(0)}ms breached SLA limit ${config.max_latency_ms}ms`;
      this.rollback(extensionId, reason);
      return {
        action: 'ROLLBACK',
        traffic_percentage: 0,
        reason,
        metrics_summary: metricsSummary,
      };
    }

    // Otherwise: Healthy -> Recommend Promotion
    return {
      action: 'PROMOTE',
      next_stage: state.current_stage,
      traffic_percentage: state.traffic_percentage,
      reason: 'Metrics healthy and within SLA thresholds',
      metrics_summary: metricsSummary,
    };
  }

  // --- 4. AUTOMATIC ROLLBACK & EMERGENCY KILL-SWITCH ---

  static rollback(extensionId: string, reason: string): CanaryRolloutState {
    const state = this.rollouts.get(extensionId);
    if (!state) {
      throw new Error(`[CanaryEngine 🚨] Cannot rollback missing rollout: ${extensionId}`);
    }

    const fromStage = state.current_stage;
    state.current_stage = 'STAGE_0_INACTIVE';
    state.traffic_percentage = 0;
    state.status = 'ROLLED_BACK';
    state.rollback_reason = reason;
    state.updated_at = new Date().toISOString();

    this.rollouts.set(extensionId, state);
    this.recordAudit(state.rollout_id, extensionId, 'ROLLBACK', fromStage, 'STAGE_0_INACTIVE', 0, `Rollback executed: ${reason}`);

    return state;
  }

  /**
   * Emergency Revocation (Instant Kill-Switch).
   * Wall-clock propagation target: < 1000ms.
   */
  static emergencyRevoke(
    extensionId: string,
    version: string,
    reason: string
  ): { revocation_time_ms: number; state: CanaryRolloutState } {
    const startTime = Date.now();

    const state = this.rollouts.get(extensionId) || {
      rollout_id: `canary_${crypto.randomBytes(6).toString('hex')}`,
      extension_id: extensionId,
      target_version: version,
      current_stage: 'STAGE_0_INACTIVE',
      traffic_percentage: 0,
      status: 'EMERGENCY_REVOKED' as CanaryStatus,
      metrics: { total_invocations: 0, failed_invocations: 0, security_violations: 0, total_latency_ms: 0 },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 1. Instantly zero traffic and update Canary status
    const fromStage = state.current_stage;
    state.current_stage = 'STAGE_0_INACTIVE';
    state.traffic_percentage = 0;
    state.status = 'EMERGENCY_REVOKED';
    state.rollback_reason = `EMERGENCY REVOCATION: ${reason}`;
    state.updated_at = new Date().toISOString();
    this.rollouts.set(extensionId, state);

    // 2. Cascade revocation into Certification Pipeline (C4.5)
    ExtensionCertificationPipeline.revokeCertification(extensionId, version, reason);

    // 3. Cascade revocation into Extension Registry (C4.4)
    ExtensionRegistryManager.revokeArtifactVersion(extensionId, version, reason);

    const elapsedTimeMs = Date.now() - startTime;

    this.recordAudit(
      state.rollout_id,
      extensionId,
      'EMERGENCY_KILL',
      fromStage,
      'STAGE_0_INACTIVE',
      0,
      `Emergency kill-switch executed in ${elapsedTimeMs}ms: ${reason}`
    );

    return {
      revocation_time_ms: elapsedTimeMs,
      state,
    };
  }

  // --- 5. HARD DENY AUTHORITY BOUNDARY ASSERTION ---

  static assertCanaryDoesNotGrantAuthority(extensionId: string): never {
    throw new Error(
      `[Canary Authority Violation 🚨 403 HARD DENY] Canary Engine for extension ${extensionId} controls traffic exposure only, never capability authorization!`
    );
  }

  // --- 6. AUDIT TRAIL & CLEANUP ---

  static getAuditLogs(extensionId?: string): CanaryAuditEntry[] {
    if (extensionId) {
      return this.auditLogs.filter((l) => l.extension_id === extensionId);
    }
    return this.auditLogs;
  }

  private static recordAudit(
    rolloutId: string,
    extensionId: string,
    action: CanaryAuditEntry['action'],
    fromStage: RolloutStage | undefined,
    toStage: RolloutStage | undefined,
    trafficPercentage: number,
    reason?: string
  ): void {
    const entry: CanaryAuditEntry = {
      id: `canary_audit_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
      rollout_id: rolloutId,
      extension_id: extensionId,
      action,
      from_stage: fromStage,
      to_stage: toStage,
      traffic_percentage: trafficPercentage,
      reason,
    };
    this.auditLogs.push(entry);
  }

  static getRolloutState(extensionId: string): CanaryRolloutState | undefined {
    return this.rollouts.get(extensionId);
  }

  static resetForTesting(): void {
    this.rollouts.clear();
    this.configs.clear();
    this.auditLogs = [];
    ExtensionCertificationPipeline.resetForTesting();
    ExtensionRegistryManager.resetForTesting();
  }
}
