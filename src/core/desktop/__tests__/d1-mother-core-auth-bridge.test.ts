/**
 * Zoon Enterprise AI OS v3.2 — Phase D1 Test Suite
 *
 * File: src/core/desktop/__tests__/d1-mother-core-auth-bridge.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Device Registration & Zero-PII Trust Handshake
 * 2. License Validation & Signed Entitlement Token Synchronization
 * 3. Heartbeat Loop Execution & Status Synchronization
 * 4. Policy-Driven Offline Grace Engine Transitions (ONLINE -> GRACE -> READ_ONLY -> REVOKED)
 * 5. Capability Access Authorization under Policy & Offline Modes
 * 6. Instant Revocation Propagation & Lockout Enforcement
 * 7. Zero-PII Invariant & Tenant Isolation Assertions
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import {
  DesktopLicense,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
  OFFLINE_FIRST_CONSTITUTION,
} from '../desktop-constitutional-contract';
import { DeviceIdentityEngine } from '../device-identity-engine';
import { DesktopEntitlementCacheEngine } from '../desktop-entitlement-cache';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
  DEFAULT_OFFLINE_ENTITLEMENT_POLICY,
} from '../mother-core-auth-bridge';

describe('🏛️ Phase D1 — Mother Core Auth & Entitlement Bridge Test Suite', () => {
  const TEST_OWNER_ID = 'dev_user_778899';
  const TEST_LICENSE_ID = 'lic_zoon_pro_9900';

  let testLicense: DesktopLicense;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();

    // Helper: Create valid signed test license
    const motherCorePubKey = MotherCoreSovereignServiceMock.getMotherCorePublicKey();
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

    const sigPayload = `${TEST_LICENSE_ID}:${TEST_OWNER_ID}:PROFESSIONAL:${validUntil}`;
    // Sign with Mother Core key
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    // Use signEd25519 via mock service key
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    testLicense = {
      license_id: TEST_LICENSE_ID,
      owner_id: TEST_OWNER_ID,
      license_type: 'DEVELOPER',
      desktop_type: 'DEVELOPER_DESKTOP',
      plan: 'PROFESSIONAL',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 3,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: signatureHex,
      signature_key_id: keyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(testLicense);
  });

  // ==========================================================================
  // 1. DEVICE REGISTRATION & TRUST HANDSHAKE
  // ==========================================================================

  describe('1. Device Registration & Zero-PII Trust Handshake', () => {

    it('should register device locally and establish TRUSTED session with Mother Core', () => {
      const trustResult = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      expect(trustResult.device_id).toBeDefined();
      expect(trustResult.device_id_hash).toHaveLength(64);
      expect(trustResult.trust_state).toBe('TRUSTED');
      expect(trustResult.mother_core_session_id).toMatch(/^mcsess_/);

      // Verify device record in engine
      const record = DeviceIdentityEngine.getDeviceById(trustResult.device_id);
      expect(record.owner_id).toBe(TEST_OWNER_ID);
      expect(record.device_type).toBe('DEVELOPER_DESKTOP');
    });

    it('should maintain device identity zero-PII invariant (raw device_id never in payload)', () => {
      const trustResult = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'linux',
        runtime_version: '3.2.0-d1',
      });

      const safeSummary = DeviceIdentityEngine.getSafeDeviceSummary(trustResult.device_id);

      expect(safeSummary).not.toHaveProperty('device_id');
      expect(safeSummary.device_id_hash).toBe(trustResult.device_id_hash);
      expect(safeSummary.owner_id_hash).toBe(RealCryptoEngine.hashSha256(TEST_OWNER_ID));
    });
  });

  // ==========================================================================
  // 2. LICENSE VALIDATION & ENTITLEMENT SYNC
  // ==========================================================================

  describe('2. License Validation & Signed Entitlement Sync', () => {

    it('should sync entitlements online, store signed token in cache, and receive policy', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'macos',
        runtime_version: '3.2.0-d1',
      });

      const syncResult = MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      expect(syncResult.sync_status).toBe('SUCCESS');
      expect(syncResult.offline_mode).toBe('ONLINE');
      expect(syncResult.token).toBeDefined();
      expect(syncResult.token?.issuer).toBe('ZOON_MOTHER_CORE_ENTITLEMENT_ENGINE');
      expect(syncResult.policy.policy_version).toBe('D1-POLICY-1.0.0');

      // Check cache stats
      const cacheStats = DesktopEntitlementCacheEngine.getCacheStats();
      expect(cacheStats.valid_entries).toBe(1);
    });

    it('should fallback to cached token when Mother Core is offline', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      // First online sync
      MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      // Simulate network loss
      MotherCoreSovereignServiceMock.setNetworkAvailability(false);

      // Second sync (offline)
      const offlineSync = MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      expect(offlineSync.sync_status).toBe('OFFLINE_CACHED');
      expect(offlineSync.offline_mode).toBe('OFFLINE_GRACE');
      expect(offlineSync.token).toBeDefined();
    });
  });

  // ==========================================================================
  // 3. HEARTBEAT LOOP & STATUS SYNCHRONIZATION
  // ==========================================================================

  describe('3. Heartbeat Loop Execution', () => {

    it('should execute online heartbeat and reset offline grace timer', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      const hbResult = MotherCoreAuthBridge.executeHeartbeat(trust.device_id);

      expect(hbResult.online).toBe(true);
      expect(hbResult.trust_state).toBe('TRUSTED');
      expect(hbResult.offline_mode).toBe('ONLINE');
      expect(hbResult.response?.crl_version).toBeDefined();
    });

    it('should handle offline heartbeat gracefully without crashing', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      MotherCoreSovereignServiceMock.setNetworkAvailability(false);

      const hbResult = MotherCoreAuthBridge.executeHeartbeat(trust.device_id);

      expect(hbResult.online).toBe(false);
      expect(hbResult.offline_mode).toBe('OFFLINE_GRACE');
    });
  });

  // ==========================================================================
  // 4. POLICY-DRIVEN OFFLINE GRACE ENGINE
  // ==========================================================================

  describe('4. Policy-Driven Offline Grace Engine Transitions', () => {

    it('should transition ONLINE -> OFFLINE_GRACE -> OFFLINE_READ_ONLY based on policy elapsed time', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      // 1. Online state
      expect(MotherCoreAuthBridge.computeOfflineMode(trust.device_id)).toBe('ONLINE');

      // Go offline
      MotherCoreSovereignServiceMock.setNetworkAvailability(false);

      // Set sync time 2 days ago (policy grace is 7 days)
      const twoDaysAgo = Date.now() - 2 * 24 * 3600 * 1000;
      MotherCoreAuthBridge._testSetLastSyncTimestamp(trust.device_id, twoDaysAgo);

      // 2. Offline grace mode
      expect(MotherCoreAuthBridge.computeOfflineMode(trust.device_id)).toBe('OFFLINE_GRACE');

      // Set sync time 8 days ago (exceeds 7-day grace)
      const eightDaysAgo = Date.now() - 8 * 24 * 3600 * 1000;
      MotherCoreAuthBridge._testSetLastSyncTimestamp(trust.device_id, eightDaysAgo);

      // 3. Offline read-only mode
      expect(MotherCoreAuthBridge.computeOfflineMode(trust.device_id)).toBe('OFFLINE_READ_ONLY');
    });

    it('should respect custom Mother Core policy grace period (e.g. 24 hours)', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      // Set custom policy with 24h grace
      MotherCoreAuthBridge._testSetPolicy(trust.device_id, {
        ...DEFAULT_OFFLINE_ENTITLEMENT_POLICY,
        offline_grace_seconds: 24 * 3600, // 24 hours
      });

      MotherCoreSovereignServiceMock.setNetworkAvailability(false);

      // 25 hours elapsed -> should be READ_ONLY
      const twentyFiveHoursAgo = Date.now() - 25 * 3600 * 1000;
      MotherCoreAuthBridge._testSetLastSyncTimestamp(trust.device_id, twentyFiveHoursAgo);

      expect(MotherCoreAuthBridge.computeOfflineMode(trust.device_id)).toBe('OFFLINE_READ_ONLY');
    });
  });

  // ==========================================================================
  // 5. CAPABILITY ACCESS AUTHORIZATION GATE
  // ==========================================================================

  describe('5. Capability Access Authorization Gate', () => {

    it('should allow allowed capabilities when online or within grace period', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: trust.device_id,
        capability: 'agent_builder',
        isWriteOperation: true,
      });

      expect(decision.allowed).toBe(true);
      expect(decision.reason).toBe('CAPABILITY_AUTHORIZED');
    });

    it('should deny write operations during OFFLINE_READ_ONLY mode', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      // Force READ_ONLY mode
      MotherCoreSovereignServiceMock.setNetworkAvailability(false);
      MotherCoreAuthBridge._testSetLastSyncTimestamp(trust.device_id, Date.now() - 10 * 24 * 3600 * 1000);

      const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: trust.device_id,
        capability: 'agent_builder',
        isWriteOperation: true,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toContain('OFFLINE_READ_ONLY');
    });

    it('should enforce policy setting allow_write_during_grace = false', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      MotherCoreSovereignServiceMock.setNetworkAvailability(false);
      MotherCoreAuthBridge._testSetLastSyncTimestamp(trust.device_id, Date.now() - 2 * 24 * 3600 * 1000); // In grace

      // Policy disallows write during grace
      MotherCoreAuthBridge._testSetPolicy(trust.device_id, {
        ...DEFAULT_OFFLINE_ENTITLEMENT_POLICY,
        allow_write_during_grace: false,
      });

      const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: trust.device_id,
        capability: 'agent_builder',
        isWriteOperation: true,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toContain('OFFLINE_GRACE_POLICY_DENIAL');
    });
  });

  // ==========================================================================
  // 6. INSTANT REVOCATION PROPAGATION
  // ==========================================================================

  describe('6. Instant Revocation Propagation & Lockout Enforcement', () => {

    it('should immediately halt all capabilities when device is revoked', () => {
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d1',
      });

      MotherCoreAuthBridge.syncEntitlements({
        device_id: trust.device_id,
        license: testLicense,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      // Signal revocation
      MotherCoreAuthBridge.processRevocationSignal(
        trust.device_id_hash,
        'Security Incident: License revoked by admin'
      );

      const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: trust.device_id,
        capability: 'agent_builder',
        isWriteOperation: false,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.offline_mode).toBe('REVOKED_LOCKDOWN');
      expect(decision.reason).toContain('REVOKED');
    });
  });

  // ==========================================================================
  // 7. OFFLINE-FIRST CONSTITUTIONAL MANDATE ASSERTIONS
  // ==========================================================================

  describe('7. Offline-First Constitutional Mandate Assertions', () => {

    it('should confirm OFFLINE_FIRST_CONSTITUTION principles are frozen and immutable', () => {
      expect(OFFLINE_FIRST_CONSTITUTION.version).toBe('D1-1.0.0');
      expect(OFFLINE_FIRST_CONSTITUTION.principles).toBeDefined();
      expect(OFFLINE_FIRST_CONSTITUTION.principles.length).toBeGreaterThanOrEqual(8);

      expect(() => {
        (OFFLINE_FIRST_CONSTITUTION.principles as unknown as string[]).push('Illegal addition');
      }).toThrow();
    });

    it('should define offline capabilities per plane correctly', () => {
      const caps = OFFLINE_FIRST_CONSTITUTION.planeOfflineCapabilities;
      expect(caps.DEVELOPER_DESKTOP).toContain('Open existing projects');
      expect(caps.BUSINESS_DESKTOP).toContain('Read local business workspace configuration');
      expect(caps.CONNECT_ADMIN).toContain('View registered connections and their status');
    });
  });
});
