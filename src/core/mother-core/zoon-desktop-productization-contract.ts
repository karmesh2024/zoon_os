/**
 * Zoon Enterprise AI OS v3.2 — Phase I-B
 * Zoon Desktop Productization Contracts (The 10 Frozen Contracts)
 *
 * File Path: src/core/mother-core/zoon-desktop-productization-contract.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * "Desktop Application is NOT the Authority."
 * "تطبيقات الديسكتاوب (Developer / Business Desktop) لا تملك بالذات سلطة منح التراخيص أو الصلاحيات، بل هي بيئات إنفاذ محلية تنفذ التراخيص والاستحقاقات الموقعة من Mother Core."
 */

import crypto from 'crypto';
import { RealCryptoEngine, Ed25519KeyPair, EncryptedVaultPayload } from '../security/real-crypto-engine';
import {
  ArtifactRegistryContract,
  ArtifactRegistryRecord,
  ClientEntitlementToken,
  SignedEntitlementRevocationList,
  OperationalTelemetryRelayPayload,
  ZeroCustomerDataBoundaryContract,
} from './sovereign-distribution-runtime-contract';
import { ClientRuntimeHostEngine, HostExecutionOutcome } from './client-runtime-host-engine';

export const DESKTOP_NON_AUTHORITY_MANDATE =
  'Desktop Application is NOT the Authority. Desktop applications are local enforcement hosts executing entitlements signed by Mother Core.';

// ============================================================================
// 1. CONTRACT 1 — DEVELOPER DESKTOP CONTRACT
// ============================================================================

export interface DeveloperDesktopSession {
  sessionId: string;
  developerId: string;
  deviceIdHash: string;
  activeWorkspaceId: string;
  developerPublicKeyPem: string;
  authenticatedAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'TERMINATED';
}

export class DeveloperDesktopContract {
  private static sessions: Map<string, DeveloperDesktopSession> = new Map();

  public static createSession(
    developerId: string,
    deviceId: string,
    developerKeyPair: Ed25519KeyPair
  ): DeveloperDesktopSession {
    const deviceIdHash = RealCryptoEngine.hashSha256(deviceId);
    const sessionId = `dev_sess_${crypto.randomBytes(6).toString('hex')}`;
    const session: DeveloperDesktopSession = {
      sessionId,
      developerId,
      deviceIdHash,
      activeWorkspaceId: `ws_default_${developerId}`,
      developerPublicKeyPem: developerKeyPair.public_key_pem,
      authenticatedAt: new Date().toISOString(),
      status: 'ACTIVE',
    };
    this.sessions.set(sessionId, session);
    return session;
  }

  public static getSession(sessionId: string): DeveloperDesktopSession | undefined {
    return this.sessions.get(sessionId);
  }

  public static clearSessions(): void {
    this.sessions.clear();
  }
}

// ============================================================================
// 2. CONTRACT 2 — BUSINESS DESKTOP CONTRACT
// ============================================================================

export interface BusinessDesktopSession {
  sessionId: string;
  tenantId: string;
  userId: string;
  deviceIdHash: string;
  entitlementTokenId: string;
  activeProfile: 'BUSINESS_USER' | 'BUSINESS_OWNER' | 'CONNECTION_ADMIN';
  authenticatedAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'BLOCKED';
}

export class BusinessDesktopContract {
  private static sessions: Map<string, BusinessDesktopSession> = new Map();

  public static createSession(
    tenantId: string,
    userId: string,
    deviceId: string,
    entitlementTokenId: string,
    profile: 'BUSINESS_USER' | 'BUSINESS_OWNER' | 'CONNECTION_ADMIN' = 'BUSINESS_USER'
  ): BusinessDesktopSession {
    const deviceIdHash = RealCryptoEngine.hashSha256(deviceId);
    const sessionId = `biz_sess_${crypto.randomBytes(6).toString('hex')}`;
    const session: BusinessDesktopSession = {
      sessionId,
      tenantId,
      userId,
      deviceIdHash,
      entitlementTokenId,
      activeProfile: profile,
      authenticatedAt: new Date().toISOString(),
      status: 'ACTIVE',
    };
    this.sessions.set(sessionId, session);
    return session;
  }

  public static getSession(sessionId: string): BusinessDesktopSession | undefined {
    return this.sessions.get(sessionId);
  }

  public static clearSessions(): void {
    this.sessions.clear();
  }
}

// ============================================================================
// 3. CONTRACT 3 — DESKTOP RUNTIME HOST CONTRACT
// ============================================================================

export interface DesktopRuntimePublicKeys {
  motherCorePublicKeyPem: string;
  developerPublicKeys: Record<string, string>;
}

export class DesktopRuntimeHostContract {
  private static publicKeys: DesktopRuntimePublicKeys | null = null;

  public static setPublicKeysOnly(keys: DesktopRuntimePublicKeys): void {
    // CONSTITUTIONAL MANDATE: Assert NO private key in desktop runtime keys!
    const jsonStr = JSON.stringify(keys);
    if (jsonStr.includes('PRIVATE KEY')) {
      throw new Error('CONSTITUTIONAL_VIOLATION: Desktop Runtime Host cannot hold Private Keys!');
    }
    this.publicKeys = keys;
  }

  public static getPublicKeys(): DesktopRuntimePublicKeys {
    if (!this.publicKeys) {
      throw new Error('DESKTOP_HOST_ERROR: Public keys not bootstrapped on Desktop Runtime Host.');
    }
    return this.publicKeys;
  }

  public static clearKeys(): void {
    this.publicKeys = null;
  }
}

// ============================================================================
// 4. CONTRACT 4 — MOTHER CORE DISTRIBUTION CONTRACT
// ============================================================================

export interface SyncDistributionPackage {
  packageId: string;
  tenantId: string;
  artifacts: ArtifactRegistryRecord[];
  entitlementToken: ClientEntitlementToken;
  signedCRL?: SignedEntitlementRevocationList;
  syncedAt: string;
}

export class MotherCoreDistributionContract {
  public static validateDistributionPackage(pkg: SyncDistributionPackage): boolean {
    if (!pkg.packageId || !pkg.tenantId || !pkg.entitlementToken) {
      return false;
    }
    return pkg.entitlementToken.tenantId === pkg.tenantId;
  }
}

// ============================================================================
// 5. CONTRACT 5 — UPDATE MANAGER CONTRACT
// ============================================================================

export interface DesktopUpdateRelease {
  version: string;
  sha256Checksum: string;
  ed25519Signature: string;
  downloadUrl: string;
  minSupportedOSVersion: string;
  releasedAt: string;
}

export class UpdateManagerContract {
  public static verifyUpdateRelease(release: DesktopUpdateRelease, motherCorePublicKeyPem: string): boolean {
    const payload = `${release.version}:${release.sha256Checksum}:${release.minSupportedOSVersion}`;
    return RealCryptoEngine.verifyEd25519(payload, release.ed25519Signature, motherCorePublicKeyPem);
  }
}

// ============================================================================
// 6. CONTRACT 6 — DEVICE REGISTRATION CONTRACT
// ============================================================================

export interface RegisteredDeviceRecord {
  deviceIdHash: string;
  tenantOrDeveloperId: string;
  deviceType: 'DEVELOPER_DESKTOP' | 'BUSINESS_DESKTOP' | 'CLIENT_NODE';
  osVersion: string;
  registeredAt: string;
  status: 'ACTIVE' | 'REVOKED';
}

export class DeviceRegistrationContract {
  private static devices: Map<string, RegisteredDeviceRecord> = new Map();

  public static registerDevice(
    deviceId: string,
    tenantOrDeveloperId: string,
    deviceType: 'DEVELOPER_DESKTOP' | 'BUSINESS_DESKTOP' | 'CLIENT_NODE',
    osVersion: string
  ): RegisteredDeviceRecord {
    const deviceIdHash = RealCryptoEngine.hashSha256(deviceId);
    const record: RegisteredDeviceRecord = {
      deviceIdHash,
      tenantOrDeveloperId,
      deviceType,
      osVersion,
      registeredAt: new Date().toISOString(),
      status: 'ACTIVE',
    };
    this.devices.set(deviceIdHash, record);
    return record;
  }

  public static getDevice(deviceId: string): RegisteredDeviceRecord | undefined {
    const deviceIdHash = RealCryptoEngine.hashSha256(deviceId);
    return this.devices.get(deviceIdHash);
  }

  public static clearDevices(): void {
    this.devices.clear();
  }
}

// ============================================================================
// 7. CONTRACT 7 — DESKTOP ENTITLEMENT CONTRACT (ENCRYPTED LOCAL STORAGE)
// ============================================================================

export class DesktopEntitlementContract {
  private static encryptedTokens: Map<string, EncryptedVaultPayload> = new Map();
  private static localStorageKeyHex: string = RealCryptoEngine.hashSha256('local_desktop_key_salt_32bytes_v1').substring(0, 64);

  public static saveEncryptedToken(token: ClientEntitlementToken): void {
    const jsonStr = JSON.stringify(token);
    const encryptedPayload = RealCryptoEngine.encryptAes256Gcm(jsonStr, this.localStorageKeyHex);
    this.encryptedTokens.set(token.entitlementTokenId, encryptedPayload);
  }

  public static loadDecryptedToken(tokenId: string): ClientEntitlementToken | undefined {
    const encryptedPayload = this.encryptedTokens.get(tokenId);
    if (!encryptedPayload) return undefined;
    const jsonStr = RealCryptoEngine.decryptAes256Gcm(encryptedPayload, this.localStorageKeyHex);
    return JSON.parse(jsonStr) as ClientEntitlementToken;
  }

  public static clearTokens(): void {
    this.encryptedTokens.clear();
  }
}

// ============================================================================
// 8. CONTRACT 8 — DESKTOP REVOCATION CONTRACT
// ============================================================================

export class DesktopRevocationContract {
  public static evaluateLocalRevocation(tokenId: string, activeCRL?: SignedEntitlementRevocationList): boolean {
    if (!activeCRL) return false;
    return activeCRL.revokedTokenIds.includes(tokenId);
  }
}

// ============================================================================
// 9. CONTRACT 9 — DESKTOP TELEMETRY CONTRACT
// ============================================================================

export class DesktopTelemetryContract {
  public static relayTelemetry(payload: OperationalTelemetryRelayPayload): boolean {
    // Assert Zero Customer Operational Data
    ZeroCustomerDataBoundaryContract.assertZeroCustomerOperationalData(payload as any);
    return true;
  }
}

// ============================================================================
// 10. CONTRACT 10 — ARTIFACT INSTALLATION CONTRACT
// ============================================================================

export interface InstalledArtifactPackage {
  installationId: string;
  artifactId: string;
  version: string;
  installedPath: string;
  packageBuffer: Buffer;
  installedAt: string;
  status: 'INSTALLED' | 'CORRUPTED' | 'UNINSTALLED';
}

export class ArtifactInstallationContract {
  private static installedPackages: Map<string, InstalledArtifactPackage> = new Map();

  public static installArtifact(record: ArtifactRegistryRecord, packageBuffer: Buffer): InstalledArtifactPackage {
    const isValid = ArtifactRegistryContract.verifyArtifactIntegrity(record, packageBuffer);
    if (!isValid) {
      throw new Error(`ARTIFACT_INSTALLATION_DENIED: Artifact [${record.artifactId}@${record.version}] integrity check failed.`);
    }

    const installationId = `inst_${crypto.randomBytes(6).toString('hex')}`;
    const installedPkg: InstalledArtifactPackage = {
      installationId,
      artifactId: record.artifactId,
      version: record.version,
      installedPath: `/zoon/runtime/artifacts/${record.artifactId}/${record.version}`,
      packageBuffer,
      installedAt: new Date().toISOString(),
      status: 'INSTALLED',
    };

    this.installedPackages.set(`${record.artifactId}@${record.version}`, installedPkg);
    return installedPkg;
  }

  public static getInstalledArtifact(artifactId: string, version: string): InstalledArtifactPackage | undefined {
    return this.installedPackages.get(`${artifactId}@${version}`);
  }

  public static clearInstallations(): void {
    this.installedPackages.clear();
  }
}
