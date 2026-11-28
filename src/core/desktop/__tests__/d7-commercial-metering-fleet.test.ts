/**
 * Zoon Enterprise AI OS v3.2 — Phase D7 Test Suite
 *
 * File: src/core/desktop/__tests__/d7-commercial-metering-fleet.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Commercial Plan Tier Assignment & Trial Expiration Enforcement (D7.1)
 * 2. Token & Invocation Metering & Monthly Quota Enforcement (D7.2)
 * 3. Zero-PII Metering Telemetry Generation (D7.2)
 * 4. Fleet Visibility Node Tracking (D7.3)
 * 5. Fleet Revocation-at-Scale & Immediate Lockout Enforcement (D7.3)
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import {
  DesktopLicense,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from '../desktop-constitutional-contract';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
} from '../mother-core-auth-bridge';
import {
  DesktopCommercialPlanController,
  COMMERCIAL_PLAN_REGISTRY,
} from '../desktop-commercial-plan-controller';
import { DesktopUsageMeteringEngine } from '../desktop-usage-metering-engine';
import { DesktopFleetEnforcementEngine } from '../desktop-fleet-enforcement-engine';

describe('🏛️ Phase D7 — Commercial Entitlements, Metering & Fleet Enforcement Test Suite', () => {
  const TEST_DEV_ID = 'dev_fleet_lead_7711';
  const TEST_LICENSE_ID = 'lic_zoon_pro_7711';

  let deviceId: string;
  let devLicense: DesktopLicense;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopCommercialPlanController.clearAll();
    DesktopUsageMeteringEngine.clearAll();
    DesktopFleetEnforcementEngine.clearAll();

    // 1. Setup Developer License & Trust
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const sigPayload = `${TEST_LICENSE_ID}:${TEST_DEV_ID}:PROFESSIONAL:${validUntil}`;
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    devLicense = {
      license_id: TEST_LICENSE_ID,
      owner_id: TEST_DEV_ID,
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

    MotherCoreSovereignServiceMock.registerLicense(devLicense);

    const devTrust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: TEST_DEV_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-d7',
    });
    deviceId = devTrust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: deviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });
  });

  // ==========================================================================
  // 1. COMMERCIAL PLAN TIER CONTROLLER & TRIAL EXPIRATION
  // ==========================================================================

  describe('1. Commercial Plan Tier Controller & Trial Expiration (D7.1)', () => {

    it('should assign DEVELOPER_PRO plan to device and return valid descriptor', () => {
      DesktopCommercialPlanController.assignPlan(deviceId, 'DEVELOPER_PRO');

      const { descriptor, is_trial_expired } = DesktopCommercialPlanController.getDevicePlan(deviceId);
      expect(descriptor.plan_tier).toBe('DEVELOPER_PRO');
      expect(descriptor.monthly_price_usd).toBe(49.00);
      expect(is_trial_expired).toBe(false);

      expect(() => {
        DesktopCommercialPlanController.assertPlanValid(deviceId);
      }).not.toThrow();
    });

    it('should assign FREE_TRIAL and detect trial expiration', () => {
      DesktopCommercialPlanController.assignPlan(deviceId, 'FREE_TRIAL');

      // Manipulate trial_expires_at to past date
      const activePlans = (DesktopCommercialPlanController as unknown as { activeDevicePlans: Map<string, { trial_expires_at?: string }> }).activeDevicePlans;
      const entry = activePlans.get(deviceId);
      if (entry) {
        entry.trial_expires_at = new Date(Date.now() - 1000).toISOString();
      }

      const { is_trial_expired } = DesktopCommercialPlanController.getDevicePlan(deviceId);
      expect(is_trial_expired).toBe(true);

      expect(() => {
        DesktopCommercialPlanController.assertPlanValid(deviceId);
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });

  // ==========================================================================
  // 2. USAGE METERING & QUOTA ENFORCEMENT
  // ==========================================================================

  describe('2. Usage Metering & Quota Enforcement (D7.2)', () => {

    it('should track token usage and enforce plan limits', () => {
      DesktopCommercialPlanController.assignPlan(deviceId, 'DEVELOPER_PRO');

      const usage = DesktopUsageMeteringEngine.recordTokenUsage(deviceId, 100_000);
      expect(usage.monthly_tokens_consumed).toBe(100_000);
      expect(usage.monthly_invocations_consumed).toBe(1);
    });

    it('should throw BOUNDARY_VIOLATION when token quota is exceeded', () => {
      DesktopCommercialPlanController.assignPlan(deviceId, 'FREE_TRIAL'); // Limit is 500k tokens

      DesktopUsageMeteringEngine.recordTokenUsage(deviceId, 400_000);

      expect(() => {
        DesktopUsageMeteringEngine.recordTokenUsage(deviceId, 200_000); // Total 600k > 500k limit
      }).toThrow(DesktopConstitutionalViolationError);
    });

    it('should generate Zero-PII metering telemetry for Mother Core settlement', () => {
      DesktopCommercialPlanController.assignPlan(deviceId, 'DEVELOPER_PRO');
      DesktopUsageMeteringEngine.recordTokenUsage(deviceId, 50_000);

      const telemetry = DesktopUsageMeteringEngine.generateMeteringTelemetry(deviceId);

      expect(telemetry.device_id_hash).toHaveLength(64);
      expect(telemetry.owner_id_hash).toHaveLength(64);
      expect(telemetry.monthly_tokens_consumed).toBe(50_000);
      expect(telemetry.telemetry_signature_hash).toHaveLength(64);
    });
  });

  // ==========================================================================
  // 3. FLEET VISIBILITY & REVOCATION AT SCALE
  // ==========================================================================

  describe('3. Fleet Visibility & Revocation at Scale (D7.3)', () => {

    it('should register fleet nodes and broadcast Revocation-at-Scale', () => {
      const fleetNode = DesktopFleetEnforcementEngine.registerFleetNode({
        device_id: deviceId,
        plan_tier: 'DEVELOPER_PRO',
        desktop_type: 'DEVELOPER_DESKTOP',
        runtime_version: '3.2.0-d7',
      });

      expect(fleetNode.fleet_node_id).toMatch(/^flt_/);
      expect(fleetNode.trust_state).toBe('TRUSTED');

      let summary = DesktopFleetEnforcementEngine.getFleetSummary();
      expect(summary.total_nodes).toBe(1);
      expect(summary.active_nodes).toBe(1);

      // Broadcast Revocation-at-Scale
      DesktopFleetEnforcementEngine.broadcastRevocationAtScale(
        fleetNode.device_id_hash,
        'Security breach detected on dev cluster'
      );

      summary = DesktopFleetEnforcementEngine.getFleetSummary();
      expect(summary.revoked_nodes).toBe(1);

      // Verify local capability access is locked out
      const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: deviceId,
        capability: 'agent_builder',
        isWriteOperation: false,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.offline_mode).toBe('REVOKED_LOCKDOWN');
    });
  });
});
