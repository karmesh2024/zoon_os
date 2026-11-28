import { ThreatGuard } from './threat-model';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.7
 * Resource Guard, Data Minimization Ceiling & Circuit Breaker State Machine
 * 
 * المبادئ المعمارية الصارمة:
 * 1. Core Policy Ceiling Overrides Manifest: effective = min(manifest, core_policy).
 * 2. Data Minimization: Data payloads filtered strictly according to declared field_access.
 * 3. Circuit Breaker Authority is EXCLUSIVELY in Zoon Core (HEALTHY → THROTTLED → CIRCUIT_OPEN → QUARANTINE).
 */

export interface ResourceCeiling {
  max_cpu_ms: number;
  max_memory_mb: number;
  max_payload_bytes: number;
  max_network_requests: number;
  max_llm_calls: number;
}

export type CircuitBreakerState = 'HEALTHY' | 'THROTTLED' | 'CIRCUIT_OPEN' | 'QUARANTINED';

export interface CircuitBreakerStatus {
  extension_id: string;
  state: CircuitBreakerState;
  consecutive_violations: number;
  last_violation_reason?: string;
  last_updated: string;
}

export const DEFAULT_ZOON_CORE_RESOURCE_POLICY: ResourceCeiling = {
  max_cpu_ms: 5000, // 5 seconds ceiling
  max_memory_mb: 256, // 256MB ceiling
  max_payload_bytes: 2 * 1024 * 1024, // 2MB exfiltration ceiling
  max_network_requests: 50,
  max_llm_calls: 10,
};

export class ResourceGuard {
  private static circuitBreakers: Map<string, CircuitBreakerStatus> = new Map();

  /**
   * Computes Effective Resource Ceiling: min(Manifest Requested, Core Policy Ceiling).
   * Core Policy Ceiling ALWAYS overrides Manifest requested budget!
   */
  static computeEffectiveCeiling(
    manifestRequested: Partial<ResourceCeiling>,
    corePolicy: ResourceCeiling = DEFAULT_ZOON_CORE_RESOURCE_POLICY
  ): ResourceCeiling {
    return {
      max_cpu_ms: Math.min(manifestRequested.max_cpu_ms ?? corePolicy.max_cpu_ms, corePolicy.max_cpu_ms),
      max_memory_mb: Math.min(manifestRequested.max_memory_mb ?? corePolicy.max_memory_mb, corePolicy.max_memory_mb),
      max_payload_bytes: Math.min(manifestRequested.max_payload_bytes ?? corePolicy.max_payload_bytes, corePolicy.max_payload_bytes),
      max_network_requests: Math.min(manifestRequested.max_network_requests ?? corePolicy.max_network_requests, corePolicy.max_network_requests),
      max_llm_calls: Math.min(manifestRequested.max_llm_calls ?? corePolicy.max_llm_calls, corePolicy.max_llm_calls),
    };
  }

  /**
   * Data Minimization Ceiling: Strips undeclared fields from input payload before sandbox entry.
   *
   * CONSTITUTIONAL DISTINCTION (C4.3 vs C4.7):
   *   C4.3 Manifest — wildcard (*) implicit permission = DENY (enforced at admission)
   *   C4.7 Runtime  — wildcard (*) is ONLY allowed when Core explicitly authorizes
   *                   full-field access via `coreAuthorizedFullAccess = true`.
   *
   * `*` alone is NOT sufficient. It requires:
   *   Capability allows it + Tenant Policy allows it + Invocation Authorization allows it.
   * All of which must be resolved BEFORE this function is called with coreAuthorizedFullAccess=true.
   */
  static applyDataMinimization<T extends Record<string, unknown>>(
    payload: T,
    allowedFields: string[],
    coreAuthorizedFullAccess = false
  ): Partial<T> {
    if (!allowedFields || allowedFields.length === 0) return {};

    // Wildcard ONLY permitted if Core explicitly authorized full-field access
    if (allowedFields.includes('*')) {
      if (!coreAuthorizedFullAccess) {
        // C4.3 principle: wildcard without explicit Core authorization = DENY
        return {};
      }
      return { ...payload };
    }

    const minimized: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(payload, field)) {
        minimized[field] = payload[field];
      }
    }

    return minimized as Partial<T>;
  }

  /**
   * Get Current Circuit Breaker Status for an Extension.
   */
  static getCircuitBreakerStatus(extensionId: string): CircuitBreakerStatus {
    // Check if quarantined in ThreatGuard
    if (ThreatGuard.isQuarantined(extensionId)) {
      return {
        extension_id: extensionId,
        state: 'QUARANTINED',
        consecutive_violations: 99,
        last_violation_reason: 'Quarantined by ThreatGuard',
        last_updated: new Date().toISOString(),
      };
    }

    if (!this.circuitBreakers.has(extensionId)) {
      const initial: CircuitBreakerStatus = {
        extension_id: extensionId,
        state: 'HEALTHY',
        consecutive_violations: 0,
        last_updated: new Date().toISOString(),
      };
      this.circuitBreakers.set(extensionId, initial);
    }

    return this.circuitBreakers.get(extensionId)!;
  }

  /**
   * Record Violation and Transition Circuit Breaker State Machine.
   * State Flow: HEALTHY → THROTTLED (1-2) → CIRCUIT_OPEN (3) → QUARANTINED (4+)
   */
  static recordViolation(extensionId: string, reason: string): CircuitBreakerStatus {
    const status = this.getCircuitBreakerStatus(extensionId);
    status.consecutive_violations += 1;
    status.last_violation_reason = reason;
    status.last_updated = new Date().toISOString();

    if (status.consecutive_violations >= 4) {
      status.state = 'QUARANTINED';
      ThreatGuard.quarantine(extensionId, `Circuit Breaker Threshold Exceeded: ${reason}`);
    } else if (status.consecutive_violations === 3) {
      status.state = 'CIRCUIT_OPEN';
    } else if (status.consecutive_violations >= 1) {
      status.state = 'THROTTLED';
    }

    this.circuitBreakers.set(extensionId, status);
    return status;
  }

  /**
   * Record Successful Execution to reset consecutive violation counter.
   */
  static recordSuccess(extensionId: string): void {
    const status = this.getCircuitBreakerStatus(extensionId);
    if (status.state !== 'QUARANTINED') {
      status.consecutive_violations = 0;
      status.state = 'HEALTHY';
      status.last_updated = new Date().toISOString();
      this.circuitBreakers.set(extensionId, status);
    }
  }

  /**
   * Resets internal state (for testing).
   */
  static resetForTesting(): void {
    this.circuitBreakers.clear();
  }
}
