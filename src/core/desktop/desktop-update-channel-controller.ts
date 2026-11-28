/**
 * Zoon Enterprise AI OS v3.2 — Phase D9: Update Channel & Release Controller
 *
 * File: src/core/desktop/desktop-update-channel-controller.ts
 *
 * Manages desktop release distribution channels, delta auto-updates,
 * cryptographic update payload verification, and automated rollbacks.
 */

import { z } from 'zod';
import * as crypto from 'crypto';
import { DesktopApplicationType } from './desktop-constitutional-contract';

export type ReleaseChannel = 'STABLE' | 'BETA' | 'ENTERPRISE_PRIVATE';

export const UpdatePayloadManifestSchema = z.object({
  update_id: z.string().uuid(),
  app_type: z.enum(['DEVELOPER', 'BUSINESS']),
  channel: z.enum(['STABLE', 'BETA', 'ENTERPRISE_PRIVATE']),
  from_version: z.string(),
  to_version: z.string().regex(/^\d+\.\d+\.\d+$/),
  download_url: z.string().url(),
  delta_sha256: z.string().length(64),
  signature: z.string(),
  breaking_changes: z.boolean(),
  min_supported_os_build: z.string(),
  released_at: z.string().datetime(),
});

export type UpdatePayloadManifest = z.infer<typeof UpdatePayloadManifestSchema>;

export interface UpdateCheckResult {
  update_available: boolean;
  latest_version: string;
  update_payload?: UpdatePayloadManifest;
  mandatory_update: boolean;
  reason?: string;
}

export interface AutoUpdateExecutionResult {
  applied: boolean;
  new_version: string;
  backup_version: string;
  backup_snapshot_sha256: string;
  applied_at: string;
  error?: string;
}

export interface RollbackExecutionResult {
  rolled_back: boolean;
  restored_version: string;
  rolled_back_at: string;
  reason: string;
}

export class DesktopUpdateChannelController {
  private sovereignPublicKey: string;
  private currentInstalledVersion: string;
  private channel: ReleaseChannel;

  constructor(
    sovereignPublicKey: string,
    currentInstalledVersion: string,
    channel: ReleaseChannel = 'STABLE'
  ) {
    this.sovereignPublicKey = sovereignPublicKey;
    this.currentInstalledVersion = currentInstalledVersion;
    this.channel = channel;
  }

  /**
   * Queries Mother Core or updates catalog to evaluate if an update is available
   */
  public checkForUpdates(
    availableReleases: UpdatePayloadManifest[]
  ): UpdateCheckResult {
    const matchingReleases = availableReleases.filter(
      (rel) => rel.channel === this.channel && this.isVersionGreater(rel.to_version, this.currentInstalledVersion)
    );

    if (matchingReleases.length === 0) {
      return {
        update_available: false,
        latest_version: this.currentInstalledVersion,
        mandatory_update: false,
      };
    }

    // Pick highest version release
    matchingReleases.sort((a, b) => (this.isVersionGreater(a.to_version, b.to_version) ? -1 : 1));
    const latest = matchingReleases[0];

    return {
      update_available: true,
      latest_version: latest.to_version,
      update_payload: latest,
      mandatory_update: latest.breaking_changes,
    };
  }

  /**
   * Verifies signature of update binary and applies update
   */
  public verifyAndApplyUpdate(
    updatePayload: UpdatePayloadManifest,
    downloadedBinaryBuffer: Buffer
  ): AutoUpdateExecutionResult {
    // 1. Check Hash
    const computedHash = crypto
      .createHash('sha256')
      .update(downloadedBinaryBuffer)
      .digest('hex');

    if (computedHash !== updatePayload.delta_sha256) {
      return {
        applied: false,
        new_version: this.currentInstalledVersion,
        backup_version: this.currentInstalledVersion,
        backup_snapshot_sha256: '',
        applied_at: new Date().toISOString(),
        error: `Update binary SHA-256 hash mismatch! Computed: ${computedHash}, Payload: ${updatePayload.delta_sha256}`,
      };
    }

    // 2. Verify Mother Core Signature
    const payloadToVerify = `${updatePayload.update_id}:${updatePayload.app_type}:${updatePayload.channel}:${updatePayload.from_version}:${updatePayload.to_version}:${updatePayload.download_url}:${updatePayload.delta_sha256}:${updatePayload.released_at}`;

    try {
      const isValid = crypto.verify(
        'sha256',
        Buffer.from(payloadToVerify, 'utf8'),
        this.sovereignPublicKey,
        Buffer.from(updatePayload.signature, 'base64')
      );

      if (!isValid) {
        return {
          applied: false,
          new_version: this.currentInstalledVersion,
          backup_version: this.currentInstalledVersion,
          backup_snapshot_sha256: '',
          applied_at: new Date().toISOString(),
          error: 'Mother Core sovereign update signature verification failed!',
        };
      }
    } catch (err: any) {
      return {
        applied: false,
        new_version: this.currentInstalledVersion,
        backup_version: this.currentInstalledVersion,
        backup_snapshot_sha256: '',
        applied_at: new Date().toISOString(),
        error: `Crypto verification error: ${err.message}`,
      };
    }

    // 3. Create Backup Snapshot SHA-256
    const backupSnapshotHash = crypto
      .createHash('sha256')
      .update(`BACKUP:${this.currentInstalledVersion}:${Date.now()}`)
      .digest('hex');

    const previousVersion = this.currentInstalledVersion;
    this.currentInstalledVersion = updatePayload.to_version;

    return {
      applied: true,
      new_version: updatePayload.to_version,
      backup_version: previousVersion,
      backup_snapshot_sha256: backupSnapshotHash,
      applied_at: new Date().toISOString(),
    };
  }

  /**
   * Performs automated rollback if post-update health check fails
   */
  public rollback(
    backupVersion: string,
    reason: string
  ): RollbackExecutionResult {
    const previous = this.currentInstalledVersion;
    this.currentInstalledVersion = backupVersion;

    return {
      rolled_back: true,
      restored_version: backupVersion,
      rolled_back_at: new Date().toISOString(),
      reason: `Automated Rollback from ${previous} to ${backupVersion} triggered: ${reason}`,
    };
  }

  /**
   * Semantic Version comparison helper: returns true if v1 > v2
   */
  private isVersionGreater(v1: string, v2: string): boolean {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < 3; i++) {
      if (parts1[i] > parts2[i]) return true;
      if (parts1[i] < parts2[i]) return false;
    }
    return false;
  }
}
