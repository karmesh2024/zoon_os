/**
 * Zoon Enterprise AI OS v3.2 — Phase D1: Mother Core Auth & Entitlement Bridge
 *
 * File: src/core/desktop/mother-core-auth-bridge.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * - Desktop is a Distribution Layer — Mother Core is the SINGLE Sovereign Authority.
 * - Device registration, trust establishment, license validation, and entitlement issuance
 *   are ALWAYS delegated to Mother Core.
 * - Local entitlement validation uses signed Ed25519 tokens cached securely.
 * - Offline operation is strictly governed by a Policy-Driven Grace Engine issued by Mother Core.
 * - Zero-PII invariant: ONLY device_id_hash, owner_id_hash, and capability telemetry are sent to Mother Core.
 */

import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import {
  DesktopApplicationType,
  DesktopTrustState,
  DesktopOfflineMode,
  DesktopLicense,
  DesktopEntitlementToken,
  OfflineEntitlementPolicy,
  DesktopConstitutionalContract,
  DesktopConstitutionalViolationError,
  DeveloperDesktopEntitlementMatrix,
  BusinessDesktopEntitlementMatrix,
} from './desktop-constitutional-contract';
import {
  DeviceIdentityEngine,
  DeviceIdentityRecord,
  DeviceRegistrationRequest,
  DeviceHeartbeatPayload,
  MotherCoreHeartbeatResponse,
} from './device-identity-engine';
import { DesktopEntitlementCacheEngine } from './desktop-entitlement-cache';

// ============================================================================
// 1. MOTHER CORE BRIDGE INTERFACES
// ============================================================================

export interface DeviceTrustEstablishmentResult {
  device_id: string;
  device_id_hash: string;
  trust_state: DesktopTrustState;
  mother_core_session_id: string;
  established_at: string;
}

export interface EntitlementSyncResult {
  sync_status: 'SUCCESS' | 'OFFLINE_CACHED' | 'REVOKED' | 'FAILED';
  token?: DesktopEntitlementToken;
  policy: OfflineEntitlementPolicy;
  offline_mode: DesktopOfflineMode;
  last_successful_sync_at: string;
  grace_time_remaining_seconds: number;
}

export interface CapabilityAccessDecision {
  allowed: boolean;
  reason: string;
  offline_mode: DesktopOfflineMode;
  capability: string;
  device_id_hash: string;
}

// Default fallback policy if none is provided by Mother Core
export const DEFAULT_OFFLINE_ENTITLEMENT_POLICY: OfflineEntitlementPolicy = Object.freeze({
  offline_grace_seconds: 7 * 24 * 60 * 60, // 7 days in seconds
  allow_write_during_grace: true,
  allow_sandbox_during_grace: true,
  allow_marketplace_during_grace: false,
  max_heartbeat_interval_seconds: 3600, // 1 hour
  policy_version: 'D1-POLICY-1.0.0',
  issued_by: 'ZOON_MOTHER_CORE',
  policy_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
});

// ============================================================================
// 2. MOTHER CORE MOCK ADAPTER (SIMULATOR FOR MOTHER CORE ENDPOINTS)
// ============================================================================

/**
 * Simulates Mother Core's Sovereign Auth & Entitlement Endpoints.
 * In a live deployment, this communicates via gRPC / TLS to Mother Core.
 */
export class MotherCoreSovereignServiceMock {
  private static motherCoreKeyPair: Ed25519KeyPair = RealCryptoEngine.generateEd25519KeyPair('mother_core_master_key_v1');
  private static mockLicenses: Map<string, DesktopLicense> = new Map();
  private static mockRevokedHashes: Set<string> = new Set();
  private static isNetworkAvailable: boolean = true;

  public static getMotherCorePublicKey(): string {
    return this.motherCoreKeyPair.public_key_pem;
  }

  public static setNetworkAvailability(available: boolean): void {
    this.isNetworkAvailable = available;
  }

  public static isOnline(): boolean {
    return this.isNetworkAvailable;
  }

  public static registerLicense(license: DesktopLicense): void {
    this.mockLicenses.set(license.license_id, license);
  }

  public static issueSignedLicense(params: {
    owner_id: string;
    license_type?: 'DEVELOPER' | 'ENTERPRISE_DEVELOPER' | 'BUSINESS_USER' | 'ENTERPRISE_BUSINESS';
    desktop_type?: DesktopApplicationType;
    plan?: 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
    valid_days?: number;
  }): DesktopLicense {
    const license_id = `lic_${crypto.randomUUID().replace(/-/g, '').substring(0, 16)}`;
    const valid_from = new Date().toISOString();
    const valid_until = new Date(Date.now() + (params.valid_days || 365) * 24 * 60 * 60 * 1000).toISOString();
    const plan = params.plan || 'PROFESSIONAL';

    const sigPayload = `${license_id}:${params.owner_id}:${plan}:${valid_until}`;
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      this.motherCoreKeyPair.private_key_pem
    );

    const license: DesktopLicense = {
      license_id,
      owner_id: params.owner_id,
      license_type: params.license_type || 'DEVELOPER',
      desktop_type: params.desktop_type || 'DEVELOPER_DESKTOP',
      plan,
      valid_from,
      valid_until,
      grace_period_days: 7,
      max_devices: 3,
      issued_at: valid_from,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: signatureHex,
      signature_key_id: keyId,
    };

    this.registerLicense(license);
    return license;
  }

  public static revokeDeviceHash(device_id_hash: string): void {
    this.mockRevokedHashes.add(device_id_hash);
  }

  /**
   * Handle device registration handshake from Desktop
   */
  public static handleDeviceRegistration(params: {
    device_id_hash: string;
    owner_id_hash: string;
    device_public_key_pem: string;
    device_type: DesktopApplicationType;
    os_platform: string;
    runtime_version: string;
  }): { success: boolean; session_id: string; trust_state: DesktopTrustState } {
    if (!this.isNetworkAvailable) {
      throw new Error('MOTHER_CORE_UNREACHABLE: Network connection to Mother Core offline.');
    }

    if (this.mockRevokedHashes.has(params.device_id_hash)) {
      return {
        success: false,
        session_id: '',
        trust_state: 'REVOKED',
      };
    }

    const session_id = `mcsess_${RealCryptoEngine.hashSha256(params.device_id_hash + Date.now()).substring(0, 24)}`;
    return {
      success: true,
      session_id,
      trust_state: 'TRUSTED',
    };
  }

  /**
   * Issue signed entitlement token for a validated device
   */
  public static issueEntitlementToken(params: {
    license_id: string;
    device_id_hash: string;
    owner_id: string;
    desktop_type: DesktopApplicationType;
    entitlements: Record<string, unknown>;
  }): { token: DesktopEntitlementToken; policy: OfflineEntitlementPolicy } {
    if (!this.isNetworkAvailable) {
      throw new Error('MOTHER_CORE_UNREACHABLE: Cannot issue token while offline.');
    }

    if (this.mockRevokedHashes.has(params.device_id_hash)) {
      throw new Error('DEVICE_REVOKED: Mother Core refuses token issuance for revoked device.');
    }

    const token_id = crypto.randomUUID();
    const issued_at = new Date().toISOString();
    const expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours TTL

    const sigPayload = `${token_id}:${params.owner_id}:${expires_at}`;
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      this.motherCoreKeyPair.private_key_pem
    );

    const token: DesktopEntitlementToken = {
      token_id,
      license_id: params.license_id,
      owner_id: params.owner_id,
      desktop_type: params.desktop_type,
      entitlements: params.entitlements,
      issued_at,
      expires_at,
      issuer: 'ZOON_MOTHER_CORE_ENTITLEMENT_ENGINE',
      signature: signatureHex,
      signature_key_id: keyId,
    };

    return {
      token,
      policy: { ...DEFAULT_OFFLINE_ENTITLEMENT_POLICY },
    };
  }

  /**
   * Process heartbeat payload and return signed Mother Core response
   */
  public static handleHeartbeat(payload: DeviceHeartbeatPayload): MotherCoreHeartbeatResponse {
    if (!this.isNetworkAvailable) {
      throw new Error('MOTHER_CORE_UNREACHABLE: Heartbeat transport failed.');
    }

    const isRevoked = this.mockRevokedHashes.has(payload.device_id_hash);
    const new_trust_state: DesktopTrustState = isRevoked ? 'REVOKED' : 'TRUSTED';
    const server_timestamp = new Date().toISOString();

    const sigPayload = `${payload.device_id_hash}:${new_trust_state}:${server_timestamp}`;
    const { signatureHex } = RealCryptoEngine.signEd25519(
      sigPayload,
      this.motherCoreKeyPair.private_key_pem
    );

    return {
      device_id_hash: payload.device_id_hash,
      new_trust_state,
      entitlement_refresh_required: false,
      crl_version: 'CRL-2026-09-25.01',
      server_timestamp,
      signature: signatureHex,
    };
  }

  public static clearMockState(): void {
    this.mockLicenses.clear();
    this.mockRevokedHashes.clear();
    this.isNetworkAvailable = true;
  }
}

// ============================================================================
// 3. MOTHER CORE AUTH & ENTITLEMENT BRIDGE
// ============================================================================

export class MotherCoreAuthBridge {
  private static lastSuccessfulSyncAt: Map<string, number> = new Map();
  private static activePolicies: Map<string, OfflineEntitlementPolicy> = new Map();
  private static activeTokens: Map<string, DesktopEntitlementToken> = new Map();
  private static forcedOfflineModes: Map<string, DesktopOfflineMode> = new Map();

  // ── 3.1 Device Registration & Handshake ──────────────────────────────────

  /**
   * Registers a Desktop device locally and establishes trust handshake with Mother Core.
   */
  public static establishDeviceTrust(request: DeviceRegistrationRequest): DeviceTrustEstablishmentResult {
    // 1. Register device locally (generates local device_id and device_id_hash)
    const deviceRecord = DeviceIdentityEngine.registerDevice(request);

    const owner_id_hash = RealCryptoEngine.hashSha256(request.owner_id);

    // 2. Perform zero-PII handshake with Mother Core
    try {
      const handshakeResult = MotherCoreSovereignServiceMock.handleDeviceRegistration({
        device_id_hash: deviceRecord.device_id_hash,
        owner_id_hash,
        device_public_key_pem: deviceRecord.device_public_key_pem,
        device_type: request.device_type,
        os_platform: request.os_platform,
        runtime_version: request.runtime_version,
      });

      // 3. If Mother Core approves trust, update trust state to TRUSTED
      if (handshakeResult.success) {
        DeviceIdentityEngine._testSetTrustState(deviceRecord.device_id, handshakeResult.trust_state);
      } else {
        DeviceIdentityEngine._testSetTrustState(deviceRecord.device_id, 'REVOKED');
      }

      const established_at = new Date().toISOString();
      this.lastSuccessfulSyncAt.set(deviceRecord.device_id, Date.now());
      this.activePolicies.set(deviceRecord.device_id, { ...DEFAULT_OFFLINE_ENTITLEMENT_POLICY });

      return {
        device_id: deviceRecord.device_id,
        device_id_hash: deviceRecord.device_id_hash,
        trust_state: DeviceIdentityEngine.getDeviceById(deviceRecord.device_id).trust_state,
        mother_core_session_id: handshakeResult.session_id,
        established_at,
      };
    } catch (error) {
      // If Mother Core is unreachable during initial registration, keep PENDING_VERIFICATION
      return {
        device_id: deviceRecord.device_id,
        device_id_hash: deviceRecord.device_id_hash,
        trust_state: 'PENDING_VERIFICATION',
        mother_core_session_id: '',
        established_at: new Date().toISOString(),
      };
    }
  }

  // ── 3.2 License Validation & Entitlement Sync ───────────────────────────

  /**
   * Synchronizes entitlements with Mother Core or uses local cached signed token.
   */
  public static syncEntitlements(params: {
    device_id: string;
    license: DesktopLicense;
    entitlementMatrix: Record<string, unknown>;
  }): EntitlementSyncResult {
    const device = DeviceIdentityEngine.getDeviceById(params.device_id);

    // Assert device is trusted
    DeviceIdentityEngine.assertDeviceTrusted(params.device_id);

    const motherCorePubKey = MotherCoreSovereignServiceMock.getMotherCorePublicKey();

    // Validate license signature & timestamps
    const licenseValidation = DesktopConstitutionalContract.validateLicense(params.license, motherCorePubKey);
    if (!licenseValidation.valid) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        `License validation failed: ${licenseValidation.reason}`
      );
    }

    let activePolicy = this.activePolicies.get(params.device_id) || { ...DEFAULT_OFFLINE_ENTITLEMENT_POLICY };

    // Try online sync with Mother Core
    if (MotherCoreSovereignServiceMock.isOnline()) {
      try {
        const { token, policy } = MotherCoreSovereignServiceMock.issueEntitlementToken({
          license_id: params.license.license_id,
          device_id_hash: device.device_id_hash,
          owner_id: params.license.owner_id,
          desktop_type: params.license.desktop_type,
          entitlements: params.entitlementMatrix,
        });

        // Store signed token in encrypted local cache
        DesktopEntitlementCacheEngine.storeToken(token, motherCorePubKey);

        this.activeTokens.set(params.device_id, token);
        this.activePolicies.set(params.device_id, policy);
        this.lastSuccessfulSyncAt.set(params.device_id, Date.now());

        return {
          sync_status: 'SUCCESS',
          token,
          policy,
          offline_mode: 'ONLINE',
          last_successful_sync_at: new Date().toISOString(),
          grace_time_remaining_seconds: policy.offline_grace_seconds,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('DEVICE_REVOKED')) {
          DeviceIdentityEngine.revokeDeviceLocally(params.device_id, 'Mother Core revoked device during token issuance.');
          return {
            sync_status: 'REVOKED',
            policy: activePolicy,
            offline_mode: 'REVOKED_LOCKDOWN',
            last_successful_sync_at: new Date(this.lastSuccessfulSyncAt.get(params.device_id) || 0).toISOString(),
            grace_time_remaining_seconds: 0,
          };
        }
      }
    }

    // Offline fallback path — use cached signed token & evaluate offline grace engine
    const cachedToken = this.activeTokens.get(params.device_id);
    const offlineMode = this.computeOfflineMode(params.device_id, params.license);

    const lastSyncTime = this.lastSuccessfulSyncAt.get(params.device_id) || 0;
    const elapsedSeconds = Math.floor((Date.now() - lastSyncTime) / 1000);
    const graceRemaining = Math.max(0, activePolicy.offline_grace_seconds - elapsedSeconds);

    return {
      sync_status: 'OFFLINE_CACHED',
      token: cachedToken,
      policy: activePolicy,
      offline_mode: offlineMode,
      last_successful_sync_at: new Date(lastSyncTime).toISOString(),
      grace_time_remaining_seconds: graceRemaining,
    };
  }

  // ── 3.3 Heartbeat Loop Execution ──────────────────────────────────────────

  /**
   * Executes periodic heartbeat check with Mother Core.
   * Updates trust state and resets/evaluates offline grace period.
   */
  public static executeHeartbeat(device_id: string): {
    online: boolean;
    trust_state: DesktopTrustState;
    offline_mode: DesktopOfflineMode;
    response?: MotherCoreHeartbeatResponse;
  } {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    const motherCorePubKey = MotherCoreSovereignServiceMock.getMotherCorePublicKey();

    // Check if network available
    if (!MotherCoreSovereignServiceMock.isOnline()) {
      const offline_mode = this.computeOfflineMode(device_id);
      return {
        online: false,
        trust_state: device.trust_state,
        offline_mode,
      };
    }

    try {
      // Generate Zero-PII heartbeat payload
      const currentMode = this.computeOfflineMode(device_id);
      const status: DeviceHeartbeatPayload['status'] =
        currentMode === 'ONLINE'
          ? 'ACTIVE'
          : currentMode === 'OFFLINE_GRACE'
          ? 'OFFLINE_GRACE'
          : 'OFFLINE_READ_ONLY';

      const payload = DeviceIdentityEngine.generateHeartbeatPayload(device_id, status);

      // Send to Mother Core
      const response = MotherCoreSovereignServiceMock.handleHeartbeat(payload);

      // Apply signed response
      DeviceIdentityEngine.applyHeartbeatResponse(device_id, response, motherCorePubKey);

      // Reset sync timestamp on successful heartbeat
      this.lastSuccessfulSyncAt.set(device_id, Date.now());

      const updatedDevice = DeviceIdentityEngine.getDeviceById(device_id);
      const offline_mode = this.computeOfflineMode(device_id);

      return {
        online: true,
        trust_state: updatedDevice.trust_state,
        offline_mode,
        response,
      };
    } catch (error) {
      const offline_mode = this.computeOfflineMode(device_id);
      return {
        online: false,
        trust_state: device.trust_state,
        offline_mode,
      };
    }
  }

  // ── 3.4 Capability Access Gate ───────────────────────────────────────────

  /**
   * Evaluates capability execution request through Constitutional Gate & Policy Engine.
   */
  public static evaluateCapabilityAccess(params: {
    device_id: string;
    capability: keyof DeveloperDesktopEntitlementMatrix | keyof BusinessDesktopEntitlementMatrix;
    isWriteOperation: boolean;
  }): CapabilityAccessDecision {
    const device = DeviceIdentityEngine.getDeviceById(params.device_id);
    const offlineMode = this.computeOfflineMode(params.device_id);

    // Assert device is trusted (throws if REVOKED or SUSPENDED)
    try {
      DeviceIdentityEngine.assertDeviceTrusted(params.device_id);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        allowed: false,
        reason: message,
        offline_mode: 'REVOKED_LOCKDOWN',
        capability: String(params.capability),
        device_id_hash: device.device_id_hash,
      };
    }

    const policy = this.activePolicies.get(params.device_id) || DEFAULT_OFFLINE_ENTITLEMENT_POLICY;
    const activeToken = this.activeTokens.get(params.device_id);

    // If write operation during grace period and policy forbids write during grace
    if (
      offlineMode === 'OFFLINE_GRACE' &&
      params.isWriteOperation &&
      !policy.allow_write_during_grace
    ) {
      return {
        allowed: false,
        reason: 'OFFLINE_GRACE_POLICY_DENIAL: Write operations are disabled during offline grace period by Mother Core policy.',
        offline_mode: offlineMode,
        capability: String(params.capability),
        device_id_hash: device.device_id_hash,
      };
    }

    // Check base token entitlements if available
    let matrix: DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix;
    if (activeToken) {
      const cacheResult = DesktopEntitlementCacheEngine.getValidToken(
        activeToken.token_id,
        MotherCoreSovereignServiceMock.getMotherCorePublicKey()
      );
      if (cacheResult.valid && cacheResult.matrix) {
        matrix = cacheResult.matrix;
      } else {
        // Fallback to active token entitlements
        matrix = activeToken.entitlements as unknown as DeveloperDesktopEntitlementMatrix;
      }
    } else {
      return {
        allowed: false,
        reason: 'ENTITLEMENT_TOKEN_MISSING: No valid entitlement token found for device.',
        offline_mode: offlineMode,
        capability: String(params.capability),
        device_id_hash: device.device_id_hash,
      };
    }

    // Authorize capability via constitutional gate
    const gateDecision = DesktopConstitutionalContract.authorizeCapability({
      capability: params.capability,
      entitlements: matrix,
      offlineMode: offlineMode,
      isWriteOperation: params.isWriteOperation,
    });

    return {
      allowed: gateDecision.allowed,
      reason: gateDecision.reason,
      offline_mode: offlineMode,
      capability: String(params.capability),
      device_id_hash: device.device_id_hash,
    };
  }

  // ── 3.5 Instant Revocation Signal Handling ───────────────────────────────

  /**
   * Processes immediate revocation signal from Mother Core.
   */
  public static processRevocationSignal(device_id_hash: string, reason: string): void {
    const device = DeviceIdentityEngine.getDeviceByHash(device_id_hash);
    if (!device) return;

    DeviceIdentityEngine.revokeDeviceLocally(device.device_id, reason);

    const token = this.activeTokens.get(device.device_id);
    if (token) {
      DesktopEntitlementCacheEngine.invalidateToken(token.token_id);
      this.activeTokens.delete(device.device_id);
    }

    this.forcedOfflineModes.set(device.device_id, 'REVOKED_LOCKDOWN');
  }

  // ── 3.6 Offline Grace Engine ─────────────────────────────────────────────

  /**
   * Computes the current offline mode for a given device based on policy and last sync timestamp.
   */
  public static computeOfflineMode(device_id: string, license?: DesktopLicense): DesktopOfflineMode {
    const device = DeviceIdentityEngine.getDeviceById(device_id);

    if (device.trust_state === 'REVOKED') {
      return 'REVOKED_LOCKDOWN';
    }

    const forced = this.forcedOfflineModes.get(device_id);
    if (forced) return forced;

    if (MotherCoreSovereignServiceMock.isOnline()) {
      return 'ONLINE';
    }

    const policy = this.activePolicies.get(device_id) || DEFAULT_OFFLINE_ENTITLEMENT_POLICY;
    const lastSync = this.lastSuccessfulSyncAt.get(device_id) || 0;
    const elapsedSeconds = (Date.now() - lastSync) / 1000;

    if (elapsedSeconds <= policy.offline_grace_seconds) {
      return 'OFFLINE_GRACE';
    }

    return 'OFFLINE_READ_ONLY';
  }

  // ── 3.7 Simulation & Test Helpers ────────────────────────────────────────

  public static _testSetLastSyncTimestamp(device_id: string, timestampMs: number): void {
    this.lastSuccessfulSyncAt.set(device_id, timestampMs);
  }

  public static _testSetPolicy(device_id: string, policy: OfflineEntitlementPolicy): void {
    this.activePolicies.set(device_id, policy);
  }

  public static clearAll(): void {
    this.lastSuccessfulSyncAt.clear();
    this.activePolicies.clear();
    this.activeTokens.clear();
    this.forcedOfflineModes.clear();
    MotherCoreSovereignServiceMock.clearMockState();
    DeviceIdentityEngine.clearAll();
    DesktopEntitlementCacheEngine.clearAll();
  }
}
