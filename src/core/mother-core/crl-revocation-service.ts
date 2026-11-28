/**
 * Zoon Enterprise AI OS v3.1 — CRL Infrastructure & Emergency Kill Switch Engine
 *
 * File Path: src/core/mother-core/crl-revocation-service.ts
 */

export type KillSwitchLevel =
  | 'GLOBAL_DISABLE'
  | 'TENANT_DISABLE'
  | 'DEVELOPER_DISABLE'
  | 'DEPLOYMENT_DISABLE';

export interface RevokedEntry {
  revocation_id: string;
  target_id: string; // License ID, Developer ID, Tenant ID, or Deployment ID
  level: KillSwitchLevel;
  reason: string;
  revoked_at: string;
  revoked_by: string; // Authority ID / Admin Identity
  is_active: boolean;
}

const STORAGE_KEY_CRL = 'zoon_crl_revocation_store_v1';

export class CrlRevocationService {
  private static revocationList: Map<string, RevokedEntry> = new Map();
  private static isInitialized = false;

  public static init() {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.seedDefaults();
    this.syncFromLocalStorage();
  }

  private static seedDefaults() {
    // Seed initial empty / default demo state
    if (this.revocationList.size === 0) {
      const demoRevocation: RevokedEntry = {
        revocation_id: 'crl-demo-rev-001',
        target_id: 'lic-compromised-demo-key',
        level: 'DEPLOYMENT_DISABLE',
        reason: 'تم إلغاء التوكن بسبب اشتباه أمني في المفتاح الخاص لبيئة الاختبار',
        revoked_at: '2026-09-01T12:00:00Z',
        revoked_by: 'Zoon Sovereign Control Engine',
        is_active: true,
      };
      this.revocationList.set(demoRevocation.revocation_id, demoRevocation);
    }
  }

  private static syncToLocalStorage() {
    if (typeof window === 'undefined') return;
    try {
      const entries = Array.from(this.revocationList.values());
      localStorage.setItem(STORAGE_KEY_CRL, JSON.stringify(entries));
    } catch {
      // ignore
    }
  }

  private static syncFromLocalStorage() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CRL);
      if (!saved) return;
      const parsed: RevokedEntry[] = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        this.revocationList.clear();
        parsed.forEach((entry) => this.revocationList.set(entry.revocation_id, entry));
      }
    } catch {
      // ignore
    }
  }

  /**
   * Registers a new emergency revocation (Kill Switch).
   */
  public static revokeTarget({
    targetId,
    level,
    reason,
    revokedBy = 'Zoon Mother Core Authority',
  }: {
    targetId: string;
    level: KillSwitchLevel;
    reason: string;
    revokedBy?: string;
  }): RevokedEntry {
    this.init();
    const revocationId = `crl-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`;
    const entry: RevokedEntry = {
      revocation_id: revocationId,
      target_id: targetId,
      level,
      reason,
      revoked_at: new Date().toISOString(),
      revoked_by: revokedBy,
      is_active: true,
    };
    this.revocationList.set(revocationId, entry);
    this.syncToLocalStorage();
    return entry;
  }

  /**
   * Unrevokes / cancels an active revocation entry.
   */
  public static unrevoke(revocationId: string): boolean {
    this.init();
    const entry = this.revocationList.get(revocationId);
    if (!entry) return false;
    entry.is_active = false;
    this.revocationList.set(revocationId, entry);
    this.syncToLocalStorage();
    return true;
  }

  /**
   * Checks if execution should be DENIED due to an active Kill Switch or Revocation entry.
   */
  public static checkRevocation({
    licenseId,
    developerId,
    tenantId,
    deploymentId,
  }: {
    licenseId?: string;
    developerId?: string;
    tenantId?: string;
    deploymentId?: string;
  }): { isRevoked: boolean; entry?: RevokedEntry } {
    this.init();
    const activeEntries = Array.from(this.revocationList.values()).filter((e) => e.is_active);

    for (const entry of activeEntries) {
      if (entry.level === 'GLOBAL_DISABLE') {
        return { isRevoked: true, entry };
      }
      if (entry.level === 'DEVELOPER_DISABLE' && developerId && entry.target_id === developerId) {
        return { isRevoked: true, entry };
      }
      if (entry.level === 'TENANT_DISABLE' && tenantId && entry.target_id === tenantId) {
        return { isRevoked: true, entry };
      }
      if (
        entry.level === 'DEPLOYMENT_DISABLE' &&
        ((deploymentId && entry.target_id === deploymentId) || (licenseId && entry.target_id === licenseId))
      ) {
        return { isRevoked: true, entry };
      }
    }

    return { isRevoked: false };
  }

  /**
   * Returns all CRL records.
   */
  public static listRevocations(): RevokedEntry[] {
    this.init();
    return Array.from(this.revocationList.values()).sort(
      (a, b) => new Date(b.revoked_at).getTime() - new Date(a.revoked_at).getTime()
    );
  }
}
