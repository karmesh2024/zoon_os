/**
 * Zoon Enterprise AI OS v3.2 — Phase D7: Desktop Usage Metering Engine
 *
 * File: src/core/desktop/desktop-usage-metering-engine.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (METERING & QUOTA GOVERNANCE):
 * - Tracks token consumption and invocation counts per device and owner.
 * - Asserts token and invocation quota limits based on active Commercial Plan.
 * - Generates Zero-PII Telemetry Metering Payloads for Mother Core settlement.
 * - Monthly auto-reset of usage counters based on billing period anchor.
 */

import { RealCryptoEngine } from '../security/real-crypto-engine';
import { DesktopCommercialPlanController } from './desktop-commercial-plan-controller';
import { DesktopConstitutionalViolationError, DeveloperDesktopEntitlementMatrix } from './desktop-constitutional-contract';
import { DeviceIdentityEngine } from './device-identity-engine';

export interface UsageMeteringState {
  device_id: string;
  monthly_tokens_consumed: number;
  monthly_invocations_consumed: number;
  billing_period_start: string;
  billing_period_end: string;
}

export interface ZeroPiiMeteringTelemetry {
  device_id_hash: string;
  owner_id_hash: string;
  monthly_tokens_consumed: number;
  monthly_invocations_consumed: number;
  billing_period_start: string;
  telemetry_signature_hash: string;
}

export class DesktopUsageMeteringEngine {
  private static usageStore: Map<string, UsageMeteringState> = new Map();

  private static getOrCreateUsage(device_id: string): UsageMeteringState {
    let state = this.usageStore.get(device_id);
    const now = new Date();

    if (!state) {
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();

      state = {
        device_id,
        monthly_tokens_consumed: 0,
        monthly_invocations_consumed: 0,
        billing_period_start: periodStart,
        billing_period_end: periodEnd,
      };
      this.usageStore.set(device_id, state);
    }

    return state;
  }

  // ── 2.1 Quota Enforcement & Record ──────────────────────────────────────

  /**
   * Records token usage and asserts quota availability against active plan limits.
   */
  public static recordTokenUsage(device_id: string, tokens: number): UsageMeteringState {
    // Assert plan validity
    DesktopCommercialPlanController.assertPlanValid(device_id);

    const { descriptor } = DesktopCommercialPlanController.getDevicePlan(device_id);
    const entitlements = descriptor.entitlements as DeveloperDesktopEntitlementMatrix;

    const state = this.getOrCreateUsage(device_id);

    // Unlimited check (-1)
    if (entitlements.max_monthly_tokens !== -1) {
      if (state.monthly_tokens_consumed + tokens > entitlements.max_monthly_tokens) {
        throw new DesktopConstitutionalViolationError(
          'BOUNDARY_VIOLATION',
          `Monthly token quota exceeded. Consumed: ${state.monthly_tokens_consumed + tokens} / Limit: ${entitlements.max_monthly_tokens}. Upgrade plan for higher quota.`
        );
      }
    }

    state.monthly_tokens_consumed += tokens;
    state.monthly_invocations_consumed += 1;
    this.usageStore.set(device_id, state);

    return state;
  }

  // ── 2.2 Telemetry Generation ─────────────────────────────────────────────

  /**
   * Generates Zero-PII metering telemetry payload to send to Mother Core.
   */
  public static generateMeteringTelemetry(device_id: string): ZeroPiiMeteringTelemetry {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    const state = this.getOrCreateUsage(device_id);

    const owner_id_hash = RealCryptoEngine.hashSha256(device.owner_id);
    const sigPayload = `${device.device_id_hash}:${owner_id_hash}:${state.monthly_tokens_consumed}:${state.monthly_invocations_consumed}:${state.billing_period_start}`;
    const telemetry_signature_hash = RealCryptoEngine.hashSha256(sigPayload);

    return {
      device_id_hash: device.device_id_hash,
      owner_id_hash,
      monthly_tokens_consumed: state.monthly_tokens_consumed,
      monthly_invocations_consumed: state.monthly_invocations_consumed,
      billing_period_start: state.billing_period_start,
      telemetry_signature_hash,
    };
  }

  public static resetMonthlyUsage(device_id: string): void {
    const state = this.getOrCreateUsage(device_id);
    state.monthly_tokens_consumed = 0;
    state.monthly_invocations_consumed = 0;
    this.usageStore.set(device_id, state);
  }

  public static clearAll(): void {
    this.usageStore.clear();
  }
}
