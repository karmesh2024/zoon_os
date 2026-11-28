/**
 * Zoon Enterprise AI OS v3.2 — Phase D0: Device Identity Engine
 *
 * File: src/core/desktop/device-identity-engine.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * - Device Identity is the foundational layer for Desktop trust.
 * - Mother Core NEVER receives the raw device_id — only device_id_hash (SHA-256).
 * - Device is always bound to owner_id (developer_id | org_id) — cannot be unbound.
 * - Revoked device → immediate TrustState change → no new operations permitted.
 * - Each Desktop type has its own Device Type classification.
 */

import crypto from 'node:crypto';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import {
  DesktopApplicationType,
  DesktopTrustState,
  DesktopConstitutionalViolationError,
} from './desktop-constitutional-contract';

// ============================================================================
// 1. DEVICE IDENTITY RECORD
// ============================================================================

export interface DeviceIdentityRecord {
  /** Stable unique identifier for this device — NEVER sent to Mother Core */
  device_id: string;

  /** SHA-256 hash of device_id — the only value shared with Mother Core */
  device_id_hash: string;

  /** Type of Desktop application installed on this device */
  device_type: DesktopApplicationType;

  /** ID of the owner (developer_id or org_id) — immutable after registration */
  owner_id: string;

  /** Ed25519 public key used for device-level message signing */
  device_public_key_pem: string;

  /** Semantic version of the Zoon Desktop runtime installed */
  runtime_version: string;

  /** OS platform identifier */
  os_platform: 'windows' | 'macos' | 'linux';

  /** Trust state of this device — controlled by Mother Core */
  trust_state: DesktopTrustState;

  registered_at: string;
  last_heartbeat_at: string;
  revoked_at?: string;
  revocation_reason?: string;
}

// ============================================================================
// 2. DEVICE REGISTRATION REQUEST
// ============================================================================

export interface DeviceRegistrationRequest {
  owner_id: string;
  device_type: DesktopApplicationType;
  os_platform: 'windows' | 'macos' | 'linux';
  runtime_version: string;
}

// ============================================================================
// 3. DEVICE HEARTBEAT PAYLOAD (Zero-PII — sent to Mother Core)
// ============================================================================

export interface DeviceHeartbeatPayload {
  /** device_id_hash only — raw device_id NEVER leaves the device */
  device_id_hash: string;

  owner_id_hash: string;        // SHA-256 of owner_id
  runtime_version: string;
  heartbeat_at: string;
  status: 'ACTIVE' | 'OFFLINE_GRACE' | 'OFFLINE_READ_ONLY';

  /** Ed25519 signature over the payload — proves device authenticity */
  signature: string;
  signature_key_id: string;
}

// ============================================================================
// 4. MOTHER CORE HEARTBEAT RESPONSE
// ============================================================================

export interface MotherCoreHeartbeatResponse {
  device_id_hash: string;
  new_trust_state: DesktopTrustState;
  entitlement_refresh_required: boolean;
  crl_version: string;
  server_timestamp: string;
  /** Ed25519 signature from Mother Core confirming response authenticity */
  signature: string;
}

// ============================================================================
// 5. DEVICE IDENTITY ENGINE
// ============================================================================

export class DeviceIdentityEngine {
  /** In-memory registry — in production this is persisted via local encrypted store */
  private static deviceRegistry: Map<string, DeviceIdentityRecord> = new Map();

  /** Cache: device_id_hash → device_id (local lookup only — never transmitted) */
  private static hashToIdMap: Map<string, string> = new Map();

  /** Per-device Ed25519 key pairs for signing */
  private static deviceKeyPairs: Map<string, Ed25519KeyPair> = new Map();

  // ── 5.1 Registration ────────────────────────────────────────────────────

  /**
   * Registers a new device for the given owner.
   *
   * Constitutional rules enforced:
   * - Generates a stable device_id (local — never transmitted)
   * - Computes device_id_hash (transmitted to Mother Core)
   * - Generates a dedicated Ed25519 key pair for device signing
   * - Binds device to owner_id immutably
   */
  public static registerDevice(request: DeviceRegistrationRequest): DeviceIdentityRecord {
    // Generate stable device_id (local only)
    const device_id = `device_${crypto.randomUUID().replace(/-/g, '')}`;
    const device_id_hash = RealCryptoEngine.hashSha256(device_id);

    // Generate device-level Ed25519 key pair
    const keyPair = RealCryptoEngine.generateEd25519KeyPair(`device_key_${device_id_hash.substring(0, 16)}`);

    const record: DeviceIdentityRecord = {
      device_id,
      device_id_hash,
      device_type: request.device_type,
      owner_id: request.owner_id,
      device_public_key_pem: keyPair.public_key_pem,
      runtime_version: request.runtime_version,
      os_platform: request.os_platform,
      trust_state: 'PENDING_VERIFICATION',
      registered_at: new Date().toISOString(),
      last_heartbeat_at: new Date().toISOString(),
    };

    this.deviceRegistry.set(device_id, record);
    this.hashToIdMap.set(device_id_hash, device_id);
    this.deviceKeyPairs.set(device_id, keyPair);

    return record;
  }

  // ── 5.2 Trust State Management ──────────────────────────────────────────

  /**
   * Updates trust state from a Mother Core Heartbeat Response.
   * Only Mother Core can change trust state — local code cannot self-elevate.
   */
  public static applyHeartbeatResponse(
    device_id: string,
    response: MotherCoreHeartbeatResponse,
    motherCorePublicKeyPem: string
  ): DeviceIdentityRecord {
    const record = this.getDeviceById(device_id);

    // Verify the response is genuinely from Mother Core
    const payload = `${response.device_id_hash}:${response.new_trust_state}:${response.server_timestamp}`;
    const isValid = RealCryptoEngine.verifyEd25519(payload, response.signature, motherCorePublicKeyPem);
    if (!isValid) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        'Mother Core Heartbeat Response signature is invalid. Possible MITM attack.'
      );
    }

    // Confirm hash matches
    if (record.device_id_hash !== response.device_id_hash) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        'Heartbeat response device_id_hash mismatch.'
      );
    }

    record.trust_state = response.new_trust_state;
    record.last_heartbeat_at = response.server_timestamp;

    if (response.new_trust_state === 'REVOKED' && !record.revoked_at) {
      record.revoked_at = response.server_timestamp;
      record.revocation_reason = 'Mother Core revocation via heartbeat response.';
    }

    this.deviceRegistry.set(device_id, record);
    return record;
  }

  /**
   * Local revocation — used during local shutdown or security incident.
   * Does NOT propagate to Mother Core automatically.
   */
  public static revokeDeviceLocally(device_id: string, reason: string): void {
    const record = this.getDeviceById(device_id);
    record.trust_state = 'REVOKED';
    record.revoked_at = new Date().toISOString();
    record.revocation_reason = reason;
    this.deviceRegistry.set(device_id, record);
  }

  // ── 5.3 Heartbeat Generation ─────────────────────────────────────────────

  /**
   * Generates a signed Zero-PII heartbeat payload to send to Mother Core.
   * Only device_id_hash is included — never the raw device_id.
   */
  public static generateHeartbeatPayload(
    device_id: string,
    currentStatus: DeviceHeartbeatPayload['status']
  ): DeviceHeartbeatPayload {
    const record = this.getDeviceById(device_id);
    const keyPair = this.deviceKeyPairs.get(device_id);
    if (!keyPair) {
      throw new Error(`DEVICE_KEY_NOT_FOUND: No signing key for device [${device_id}]`);
    }

    const heartbeat_at = new Date().toISOString();
    const owner_id_hash = RealCryptoEngine.hashSha256(record.owner_id);

    // Payload to sign — Zero-PII: no raw IDs
    const sigPayload = `${record.device_id_hash}:${owner_id_hash}:${heartbeat_at}`;
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(sigPayload, keyPair.private_key_pem);

    return {
      device_id_hash: record.device_id_hash,
      owner_id_hash,
      runtime_version: record.runtime_version,
      heartbeat_at,
      status: currentStatus,
      signature: signatureHex,
      signature_key_id: keyId,
    };
  }

  // ── 5.4 Trust Assertions ─────────────────────────────────────────────────

  /**
   * Asserts device is in TRUSTED state before allowing operation.
   * Called by capability gates before any privileged operation.
   */
  public static assertDeviceTrusted(device_id: string): void {
    const record = this.getDeviceById(device_id);
    if (record.trust_state === 'REVOKED') {
      throw new DesktopConstitutionalViolationError(
        'REVOCATION_VIOLATION',
        `Device [${record.device_id_hash}] is REVOKED. All operations are permanently blocked.`
      );
    }
    if (record.trust_state === 'SUSPENDED') {
      throw new DesktopConstitutionalViolationError(
        'REVOCATION_VIOLATION',
        `Device [${record.device_id_hash}] is SUSPENDED by Mother Core. Operations blocked pending resolution.`
      );
    }
    if (record.trust_state === 'PENDING_VERIFICATION') {
      throw new DesktopConstitutionalViolationError(
        'REVOCATION_VIOLATION',
        `Device [${record.device_id_hash}] is PENDING_VERIFICATION. Complete device registration with Mother Core first.`
      );
    }
  }

  /**
   * Asserts that the requesting device belongs to the claimed owner.
   * Prevents cross-tenant device impersonation.
   */
  public static assertDeviceOwnership(device_id: string, claimed_owner_id: string): void {
    const record = this.getDeviceById(device_id);
    if (record.owner_id !== claimed_owner_id) {
      throw new DesktopConstitutionalViolationError(
        'CROSS_TENANT_VIOLATION',
        `Device ownership mismatch. Claimed owner [${claimed_owner_id}] does not match registered owner.`
      );
    }
  }

  // ── 5.5 Retrieval ────────────────────────────────────────────────────────

  public static getDeviceById(device_id: string): DeviceIdentityRecord {
    const record = this.deviceRegistry.get(device_id);
    if (!record) {
      throw new Error(`DEVICE_NOT_FOUND: Device [${device_id}] is not registered.`);
    }
    return record;
  }

  public static getDeviceByHash(device_id_hash: string): DeviceIdentityRecord | undefined {
    const device_id = this.hashToIdMap.get(device_id_hash);
    if (!device_id) return undefined;
    return this.deviceRegistry.get(device_id);
  }

  public static getDevicePublicKey(device_id: string): string {
    const record = this.getDeviceById(device_id);
    return record.device_public_key_pem;
  }

  /**
   * Returns a safe summary for logging — no raw device_id exposed.
   */
  public static getSafeDeviceSummary(device_id: string): {
    device_id_hash: string;
    device_type: DesktopApplicationType;
    owner_id_hash: string;
    trust_state: DesktopTrustState;
    last_heartbeat_at: string;
  } {
    const record = this.getDeviceById(device_id);
    return {
      device_id_hash: record.device_id_hash,
      device_type: record.device_type,
      owner_id_hash: RealCryptoEngine.hashSha256(record.owner_id),
      trust_state: record.trust_state,
      last_heartbeat_at: record.last_heartbeat_at,
    };
  }

  // ── 5.6 Test Utilities ───────────────────────────────────────────────────

  public static clearAll(): void {
    this.deviceRegistry.clear();
    this.hashToIdMap.clear();
    this.deviceKeyPairs.clear();
  }

  /**
   * Test helper: directly set trust state without heartbeat (simulates Mother Core response).
   */
  public static _testSetTrustState(device_id: string, state: DesktopTrustState): void {
    const record = this.getDeviceById(device_id);
    record.trust_state = state;
    this.deviceRegistry.set(device_id, record);
  }
}
