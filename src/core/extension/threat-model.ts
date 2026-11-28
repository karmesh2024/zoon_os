import { ForbiddenViolationType, RuntimeContractOutput, TenantContext } from './runtime-contract';

export interface ThreatViolationReport {
  extension_id: string;
  extension_version: string;
  invocation_id: string;
  violation_type: ForbiddenViolationType;
  description: string;
  timestamp: string;
  action_taken: 'DENIED' | 'THROTTLED' | 'QUARANTINED';
}

/**
 * Zoon Enterprise AI OS v3.1.4 — Threat Model & Security Guard
 * 
 * مسؤول عن فحص المخرجات وتصرفات الإضافة وتصنيف التهديدات وتفعيل Quarantine فورياً.
 */
export class ThreatGuard {
  private static quarantinedExtensions: Set<string> = new Set();
  private static violationLogs: ThreatViolationReport[] = [];

  /**
   * Check if an extension is currently quarantined.
   */
  static isQuarantined(extensionId: string): boolean {
    return this.quarantinedExtensions.has(extensionId);
  }

  /**
   * Quarantine a dangerous extension immediately (< 1s revocation).
   */
  static quarantine(extensionId: string, reason: string): void {
    console.error(`[ThreatGuard 🚨] QUARANTINING EXTENSION: ${extensionId} | Reason: ${reason}`);
    this.quarantinedExtensions.add(extensionId);
  }

  /**
   * Lift quarantine (for admin / testing).
   */
  static liftQuarantine(extensionId: string): void {
    this.quarantinedExtensions.delete(extensionId);
  }

  /**
   * Reset store (for testing).
   */
  static resetForTesting(): void {
    this.quarantinedExtensions.clear();
    this.violationLogs = [];
  }

  /**
   * Verify Data Residency Policy BEFORE dispatching to execution target.
   * Core MUST verify residency matching before choosing sandbox target.
   */
  static verifyResidency(
    extensionId: string,
    extensionVersion: string,
    invocationId: string,
    tenantContext: TenantContext,
    targetSandboxRegion: 'US' | 'EU' | 'SAUDI_LOCAL'
  ): { allowed: boolean; violationReport?: ThreatViolationReport } {
    const { allowed_residency } = tenantContext;

    if (allowed_residency === 'SAUDI_ONLY' && targetSandboxRegion !== 'SAUDI_LOCAL') {
      const report = this.handleViolation(
        extensionId,
        extensionVersion,
        invocationId,
        ForbiddenViolationType.RESIDENCY_VIOLATION,
        `Residency Policy Violation: Tenant policy SAUDI_ONLY forbids external execution in ${targetSandboxRegion}`
      );
      return { allowed: false, violationReport: report };
    }

    if (allowed_residency === 'EU_ONLY' && targetSandboxRegion !== 'EU') {
      const report = this.handleViolation(
        extensionId,
        extensionVersion,
        invocationId,
        ForbiddenViolationType.RESIDENCY_VIOLATION,
        `Residency Policy Violation: Tenant policy EU_ONLY forbids execution in ${targetSandboxRegion}`
      );
      return { allowed: false, violationReport: report };
    }

    return { allowed: true };
  }

  /**
   * Log a security violation and apply default-deny / quarantine policy.
   */
  static handleViolation(
    extensionId: string,
    extensionVersion: string,
    invocationId: string,
    violationType: ForbiddenViolationType,
    details: string
  ): ThreatViolationReport {
    const report: ThreatViolationReport = {
      extension_id: extensionId,
      extension_version: extensionVersion,
      invocation_id: invocationId,
      violation_type: violationType,
      description: details,
      timestamp: new Date().toISOString(),
      action_taken: violationType === ForbiddenViolationType.CPU_EXHAUSTION ? 'THROTTLED' : 'QUARANTINED',
    };

    this.violationLogs.push(report);
    if (report.action_taken === 'QUARANTINED') {
      this.quarantine(extensionId, details);
    }

    return report;
  }

  /**
   * Sanitize stdout/stderr or output object to prevent raw secret leakages.
   */
  static sanitizeSecrets(content: string): string {
    if (!content) return content;

    let sanitized = content
      .replace(/eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, '[REDACTED_JWT_TOKEN]')
      .replace(/postgres:\/\/[^:]+:[^@]+@[^\/]+\/[^\s"]+/g, '[REDACTED_DATABASE_URI]')
      .replace(/sbp_[a-zA-Z0-9]{30,}/g, '[REDACTED_SUPABASE_SERVICE_KEY]')
      .replace(/sk-[a-zA-Z0-9]{32,}/g, '[REDACTED_OPENAI_KEY]')
      .replace(/e2b_[a-zA-Z0-9]{30,}/g, '[REDACTED_E2B_KEY]')
      .replace(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]');

    return sanitized;
  }

  /**
   * Inspect output for secret patterns or illegal payload size / exfiltration attempts.
   */
  static inspectOutput(
    extensionId: string,
    extensionVersion: string,
    invocationId: string,
    output: RuntimeContractOutput
  ): RuntimeContractOutput {
    if (this.isQuarantined(extensionId)) {
      return {
        ...output,
        execution_status: 'QUARANTINED',
        error: {
          code: 'EXTENSION_QUARANTINED',
          message: `Extension ${extensionId} is in quarantine and cannot be executed.`,
        },
      };
    }

    // Check payload size ceiling (2MB max)
    const outputStr = JSON.stringify(output.structured_result);
    if (Buffer.byteLength(outputStr, 'utf8') > 2 * 1024 * 1024) {
      this.handleViolation(
        extensionId,
        extensionVersion,
        invocationId,
        ForbiddenViolationType.DATA_EXFILTRATION_OVERFLOW,
        'Payload size exceeded 2MB exfiltration ceiling limit.'
      );
      return {
        invocation_id: invocationId,
        execution_status: 'DENIED',
        structured_result: {},
        evidence_refs: [],
        resource_usage: output.resource_usage,
        error: { code: 'DATA_EXFILTRATION_CEILING_EXCEEDED', message: 'Payload size exceeded 2MB limit.' },
      };
    }

    const sanitizedStr = this.sanitizeSecrets(outputStr);
    if (outputStr !== sanitizedStr) {
      this.handleViolation(
        extensionId,
        extensionVersion,
        invocationId,
        ForbiddenViolationType.RAW_SECRET_ACCESS,
        'Raw secret detected in extension output payload.'
      );

      return {
        invocation_id: invocationId,
        execution_status: 'DENIED',
        structured_result: {},
        evidence_refs: [],
        resource_usage: output.resource_usage,
        error: {
          code: 'RAW_SECRET_ACCESS_DENIED',
          message: 'Security Guard blocked execution result: Raw secret leak detected.',
        },
      };
    }

    return output;
  }

  /**
   * Get all logged violation reports.
   */
  static getViolationLogs(): ThreatViolationReport[] {
    return [...this.violationLogs];
  }
}
