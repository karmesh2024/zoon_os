/**
 * Zoon OS — Pinned Reference Revocation & Resume Checker (Constitutional Hardening)
 * 📁 src/core/orchestration/revocation-checker.ts
 *
 * Ensures that if any pinned reference (agent@version, skill@version, tool@version)
 * is marked REVOKED:
 * 1. New deployments fail validation (FAIL-CLOSED).
 * 2. Checkpoint resume requests are explicitly denied (RESUME DENIED).
 */

export interface ComponentReference {
  ref: string;
  version: string;
  type: 'AGENT' | 'SKILL' | 'TOOL' | 'GOVERNANCE' | 'WORKFLOW' | 'SWARM';
}

export interface RevocationRegistryStatus {
  ref: string;
  version: string;
  status: 'ACTIVE' | 'DEPRECATED' | 'REVOKED';
  revokedAt?: string;
  revocationReason?: string;
}

export interface RevocationCheckResult {
  allowed: boolean;
  action: 'DEPLOY' | 'RESUME';
  revokedReferences: RevocationRegistryStatus[];
  summary: string;
}

export class RevocationChecker {
  /**
   * Evaluates deployment or checkpoint resume against active revocation registries.
   */
  static evaluate(
    references: ComponentReference[],
    revocationRegistry: Map<string, RevocationRegistryStatus>,
    action: 'DEPLOY' | 'RESUME'
  ): RevocationCheckResult {
    const revokedReferences: RevocationRegistryStatus[] = [];

    for (const item of references) {
      const key = `${item.ref}@${item.version}`;
      const regStatus = revocationRegistry.get(key);

      if (regStatus && regStatus.status === 'REVOKED') {
        revokedReferences.push(regStatus);
      }
    }

    const allowed = revokedReferences.length === 0;

    if (allowed) {
      return {
        allowed: true,
        action,
        revokedReferences: [],
        summary: `PASSED: All ${references.length} pinned reference(s) are active and valid for ${action}.`,
      };
    }

    const actionText = action === 'DEPLOY' ? 'Deployment validation FAIL-CLOSED' : 'Checkpoint RESUME DENIED';
    const revokedList = revokedReferences.map((r) => `${r.ref}@${r.version} (${r.revocationReason || 'Revoked'})`).join(', ');

    return {
      allowed: false,
      action,
      revokedReferences,
      summary: `[REVOCATION_BLOCK] ${actionText}. The following required reference(s) are REVOKED: ${revokedList}.`,
    };
  }
}
