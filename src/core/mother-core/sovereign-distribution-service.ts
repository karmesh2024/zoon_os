/**
 * Zoon Enterprise AI OS v3.2 — E7 & E7.5 Scoped Revocation & Sovereign Distribution Authority
 * Implements 9 fine-grained Revocation Scopes and Sovereign Release Distribution Channels.
 *
 * Path: src/core/mother-core/sovereign-distribution-service.ts
 */

import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { ProductReleaseRecord } from './sovereign-store-schema';

export type RevocationScope =
  | 'DEVELOPER'
  | 'PRODUCT'
  | 'ARTIFACT'
  | 'VERSION'
  | 'CAPABILITY'
  | 'DEPLOYMENT'
  | 'TENANT'
  | 'CREDENTIAL'
  | 'RUNTIME';

export interface RevocationNotice {
  revocation_id: string;
  scope: RevocationScope;
  target_identifier: string; // ID of developer, product, artifact, version, etc.
  reason: string;
  revoked_by: string; // Identity of auditor or security admin
  revoked_at: string; // ISO datetime
  ed25519_signature: string; // Cryptographically signed notice by Mother Core
}

export class ScopedRevocationService {
  private static revocationLedger: Map<string, RevocationNotice> = new Map();

  /**
   * Issue a fine-grained signed revocation notice
   */
  public static issueRevocationNotice(params: {
    scope: RevocationScope;
    targetIdentifier: string;
    reason: string;
    revokedBy: string;
  }): RevocationNotice {
    const revocationId = `rev_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const revokedAt = new Date().toISOString();

    const noticeData = `${revocationId}:${params.scope}:${params.targetIdentifier}:${params.reason}:${params.revokedBy}:${revokedAt}`;
    const signRes = RealCryptoEngine.signEd25519(noticeData);

    const notice: RevocationNotice = {
      revocation_id: revocationId,
      scope: params.scope,
      target_identifier: params.targetIdentifier,
      reason: params.reason,
      revoked_by: params.revokedBy,
      revoked_at: revokedAt,
      ed25519_signature: signRes.signatureHex,
    };

    this.revocationLedger.set(revocationId, notice);
    return notice;
  }

  /**
   * Check if a specific target identifier or capability is revoked
   */
  public static isRevoked(scope: RevocationScope, targetIdentifier: string): { revoked: boolean; notice?: RevocationNotice } {
    for (const notice of this.revocationLedger.values()) {
      if (notice.scope === scope && notice.target_identifier === targetIdentifier) {
        return { revoked: true, notice };
      }
    }
    return { revoked: false };
  }

  /**
   * Get all active revocation notices
   */
  public static getAllRevocationNotices(): RevocationNotice[] {
    return Array.from(this.revocationLedger.values());
  }

  /**
   * Clear revocation ledger (for unit testing)
   */
  public static clearRevocationLedger(): void {
    this.revocationLedger.clear();
  }
}

export class SovereignDistributionService {
  private static releasesRegistry: Map<string, ProductReleaseRecord> = new Map();

  /**
   * Publish a signed release package to a Sovereign Distribution Channel
   */
  public static publishRelease(release: ProductReleaseRecord): { success: boolean; releaseId: string; error?: string } {
    // 1. Check if product or developer is revoked
    const devRev = ScopedRevocationService.isRevoked('DEVELOPER', release.developer_id || '');
    if (devRev.revoked) {
      return { success: false, releaseId: release.release_id, error: `Developer is REVOKED: ${devRev.notice?.reason}` };
    }

    const prodRev = ScopedRevocationService.isRevoked('PRODUCT', release.product_id);
    if (prodRev.revoked) {
      return { success: false, releaseId: release.release_id, error: `Product line is REVOKED: ${prodRev.notice?.reason}` };
    }

    // Legacy release records carry a digest-only signature and do not contain
    // a V1 Mother Core certification envelope. Never publish them based on the
    // legacy RealCryptoEngine verifier or caller-provided signature string.
    return {
      success: false,
      releaseId: release.release_id,
      error: "ARTIFACT_CERTIFICATION_V1_REQUIRED",
    };
  }

  /**
   * Retrieve published releases by channel
   */
  public static getReleasesByChannel(channel: 'STABLE' | 'BETA' | 'DEV_PREVIEW' | 'ENTERPRISE_PRIVATE'): ProductReleaseRecord[] {
    return Array.from(this.releasesRegistry.values()).filter((r) => r.release_channel === channel);
  }
}
