/**
 * Zoon Enterprise AI OS v3.2 — Phase D4: Desktop Artifact Lifecycle & Upgrade Controller
 *
 * File: src/core/desktop/desktop-artifact-lifecycle.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (ARTIFACT LIFECYCLE & UPGRADE GOVERNANCE):
 * - Manages upgrade compatibility, versioning, and local CRL verification.
 * - Enforces semantic versioning rules on artifact upgrades (PATCH, MINOR, MAJOR).
 * - Verifies local Certificate Revocation List (CRL) before artifact deployment.
 */

import { RealCryptoEngine } from '../security/real-crypto-engine';
import { CompiledZoonPackage, DesktopArtifactCompiler } from './desktop-artifact-compiler';
import { DesktopProductLifecycleEngine, DesktopProductRecord } from './desktop-product-lifecycle';

export interface UpgradeCheckResult {
  compatible: boolean;
  upgrade_type: 'PATCH' | 'MINOR' | 'MAJOR' | 'INVALID';
  reason: string;
}

export class DesktopArtifactLifecycleController {
  private static localCrlRegistry: Set<string> = new Set(); // Revoked content SHA-256 hashes

  // ── 3.1 Upgrade Compatibility Verification ────────────────────────────────

  /**
   * Compares an existing package with an upgrade package to verify compatibility.
   */
  public static verifyUpgradeCompatibility(
    currentPkg: CompiledZoonPackage,
    upgradePkg: CompiledZoonPackage
  ): UpgradeCheckResult {
    // 1. Verify signatures on both packages
    if (!DesktopArtifactCompiler.verifyPackageSignature(currentPkg)) {
      return { compatible: false, upgrade_type: 'INVALID', reason: 'Current package Ed25519 signature is invalid.' };
    }
    if (!DesktopArtifactCompiler.verifyPackageSignature(upgradePkg)) {
      return { compatible: false, upgrade_type: 'INVALID', reason: 'Upgrade package Ed25519 signature is invalid.' };
    }

    // 2. Check if upgrade content is revoked in local CRL
    if (this.localCrlRegistry.has(upgradePkg.manifest.content_sha256)) {
      return { compatible: false, upgrade_type: 'INVALID', reason: 'Upgrade artifact content SHA-256 is REVOKED in CRL.' };
    }

    // 3. Compare semantic versions
    const currParts = currentPkg.manifest.version.split('.').map(Number);
    const upgParts = upgradePkg.manifest.version.split('.').map(Number);

    if (upgParts.length < 3 || currParts.length < 3) {
      return { compatible: false, upgrade_type: 'INVALID', reason: 'Invalid semantic version string format.' };
    }

    if (upgParts[0] > currParts[0]) {
      return { compatible: true, upgrade_type: 'MAJOR', reason: 'Major upgrade detected (potential breaking changes).' };
    }
    if (upgParts[1] > currParts[1]) {
      return { compatible: true, upgrade_type: 'MINOR', reason: 'Minor upgrade detected (backwards-compatible feature addition).' };
    }
    if (upgParts[2] > currParts[2]) {
      return { compatible: true, upgrade_type: 'PATCH', reason: 'Patch upgrade detected (backwards-compatible bug fix).' };
    }

    return { compatible: false, upgrade_type: 'INVALID', reason: 'Upgrade version must be strictly greater than current version.' };
  }

  // ── 3.2 Local CRL Management ─────────────────────────────────────────────

  public static addContentToCrl(content_sha256: string): void {
    this.localCrlRegistry.add(content_sha256);
  }

  public static isContentRevoked(content_sha256: string): boolean {
    return this.localCrlRegistry.has(content_sha256);
  }

  public static clearAll(): void {
    this.localCrlRegistry.clear();
  }
}
