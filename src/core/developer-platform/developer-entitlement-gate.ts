/**
 * Zoon Enterprise AI OS v3.2 — Developer Entitlement Gate (Phase C4.7-H)
 * Constitutional Rule: License ≠ Entitlement ≠ Runtime Enforcement
 *
 * This gate sits between License Check and PDP Authorization.
 * No Developer Plane operation (BUILD/EXPORT/PUBLISH/TEST_SANDBOX) executes
 * without passing through this gate first.
 *
 * File Path: src/core/developer-platform/developer-entitlement-gate.ts
 */

import {
  DeveloperLicenseContext,
  DeveloperLicenseContextSchema,
  validateDeveloperLicenseContext,
} from '../mother-core/constitutional-contracts';

export type DeveloperOperation = 'BUILD' | 'EXPORT' | 'PUBLISH' | 'TEST_SANDBOX';

export interface EntitlementCheckResult {
  allowed: boolean;
  reason: string;
  operation: DeveloperOperation;
  developer_id: string;
  license_status: string;
  checked_at: string;
}

/**
 * DEV_MODE_LICENSE — используется как fallback for local development only.
 * Constitutional Note: This is NOT a real Mother Core license.
 * Must be replaced by real Mother Core API token in production.
 */
const DEV_MODE_LICENSE_TEMPLATE = {
  plan_tier: 'PROFESSIONAL' as const,
  license_status: 'ACTIVE' as const,
  distribution_rights: {
    can_build: true,
    can_export: true,
    can_publish: false, // Requires Mother Core approval in production
    can_test_sandbox: true,
  },
  // Ed25519 placeholder for DEV_MODE — unsigned in dev, must be signed in production
  ed25519_signature: 'DEV_MODE_UNSIGNED_LOCAL_PLACEHOLDER',
};

export class DeveloperEntitlementGate {
  private static auditLog: EntitlementCheckResult[] = [];

  /**
   * Checks whether the given license permits the requested distribution operation.
   * This is the PRIMARY gate before any Export/Publish action in Developer Plane.
   *
   * Constitutional enforcement order:
   *   1. License expiry check (time-based)
   *   2. License status check (SUSPENDED / REVOKED / EXPIRED → DENY)
   *   3. Distribution right check (operation-specific flag)
   */
  public static checkDistributionRight(
    license: DeveloperLicenseContext,
    operation: DeveloperOperation
  ): EntitlementCheckResult {
    const now = new Date().toISOString();
    const baseResult = {
      operation,
      developer_id: license.developer_id,
      license_status: license.license_status,
      checked_at: now,
    };

    // 1. Validate schema integrity
    const validation = validateDeveloperLicenseContext(license);
    if (!validation.success) {
      const result: EntitlementCheckResult = {
        ...baseResult,
        allowed: false,
        reason: `LICENSE_SCHEMA_INVALID: ${validation.error}`,
      };
      this.auditLog.push(result);
      return result;
    }

    // 2. Check expiry
    const expiresAt = new Date(license.expires_at).getTime();
    const nowMs = Date.now();
    if (nowMs > expiresAt) {
      const result: EntitlementCheckResult = {
        ...baseResult,
        allowed: false,
        reason: `LICENSE_EXPIRED: License expired at ${license.expires_at}`,
      };
      this.auditLog.push(result);
      return result;
    }

    // 3. Check license status — Fail Closed on SUSPENDED/REVOKED/EXPIRED
    if (
      license.license_status === 'SUSPENDED' ||
      license.license_status === 'REVOKED' ||
      license.license_status === 'EXPIRED'
    ) {
      const result: EntitlementCheckResult = {
        ...baseResult,
        allowed: false,
        reason: `LICENSE_STATUS_DENIED: Operation '${operation}' rejected because license status is '${license.license_status}'. Fail-closed enforced.`,
      };
      this.auditLog.push(result);
      return result;
    }

    // 4. Check specific distribution right for operation
    const rightMap: Record<DeveloperOperation, keyof typeof license.distribution_rights> = {
      BUILD: 'can_build',
      EXPORT: 'can_export',
      PUBLISH: 'can_publish',
      TEST_SANDBOX: 'can_test_sandbox',
    };

    const rightKey = rightMap[operation];
    const isGranted = license.distribution_rights[rightKey];

    if (!isGranted) {
      const result: EntitlementCheckResult = {
        ...baseResult,
        allowed: false,
        reason: `DISTRIBUTION_RIGHT_DENIED: '${operation}' is not granted for plan tier '${license.plan_tier}'. Upgrade required or Mother Core approval needed.`,
      };
      this.auditLog.push(result);
      return result;
    }

    // 5. GRACE state — allowed but warn
    const isGrace = license.license_status === 'GRACE';
    const result: EntitlementCheckResult = {
      ...baseResult,
      allowed: true,
      reason: isGrace
        ? `GRACE_PERIOD_ALLOWED: Operation '${operation}' permitted in GRACE period. Renewal required soon.`
        : `GRANTED: Developer '${license.developer_id}' authorized to perform '${operation}' on plan '${license.plan_tier}'.`,
    };
    this.auditLog.push(result);
    return result;
  }

  /**
   * Validates the structural integrity of a DeveloperLicenseContext.
   * Does NOT check expiry or status — use checkDistributionRight for full enforcement.
   */
  public static verifyLicenseContext(license: DeveloperLicenseContext): boolean {
    return DeveloperLicenseContextSchema.safeParse(license).success;
  }

  /**
   * Returns a valid DEV_MODE DeveloperLicenseContext for local development.
   * Constitutional Warning: This must NEVER be used in production builds.
   * In production, the Mother Core issues a real signed license token.
   */
  public static getDefaultDevLicense(developerId: string): DeveloperLicenseContext {
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

    // Generate a deterministic but UUID-valid license_id for DEV_MODE
    // UUID format: 8-4-4-4-12 hex chars, all must be [0-9a-f]
    const devHash = developerId
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 12)
      .toLowerCase()
      .padEnd(12, '0');
    // Ensure only hex chars — replace non-hex with '0'
    const safeHash = devHash.replace(/[^0-9a-f]/g, '0');
    const licenseId = `00000000-de00-4000-8000-${safeHash}`;

    return {
      developer_id: developerId,
      license_id: licenseId,
      ...DEV_MODE_LICENSE_TEMPLATE,
      expires_at: expiresAt.toISOString(),
    };
  }

  /**
   * Returns all audit entries for the given developer.
   * Used for Security Logging and developer-side transparency.
   */
  public static getAuditLog(developerId?: string): EntitlementCheckResult[] {
    if (!developerId) return [...this.auditLog];
    return this.auditLog.filter((e) => e.developer_id === developerId);
  }

  /**
   * Clears the audit log. For test isolation only.
   * @internal
   */
  public static _clearAuditLogForTests(): void {
    this.auditLog = [];
  }
}
