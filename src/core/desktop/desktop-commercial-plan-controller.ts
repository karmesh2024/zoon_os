/**
 * Zoon Enterprise AI OS v3.2 — Phase D7: Desktop Commercial Plan Controller
 *
 * File: src/core/desktop/desktop-commercial-plan-controller.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (COMMERCIAL PLAN & ENTITLEMENT MAPPING):
 * - Governs commercial plan tiers: FREE_TRIAL, DEVELOPER_PRO, ENTERPRISE_DEVELOPER, BUSINESS_ENTERPRISE.
 * - Maps commercial plans to strict DeveloperDesktopEntitlementMatrix and BusinessDesktopEntitlementMatrix limits.
 * - Manages Trial Period expiration countdown and automatic transition to TRIAL_EXPIRED state.
 * - Runtime Enforcement Gate checks plan validity before allowing privileged operations.
 */

import { z } from 'zod';
import {
  DeveloperDesktopEntitlementMatrix,
  BusinessDesktopEntitlementMatrix,
  DEVELOPER_STARTER_ENTITLEMENTS,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DEVELOPER_ENTERPRISE_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from './desktop-constitutional-contract';

// ============================================================================
// 1. COMMERCIAL PLAN TYPES & SCHEMAS
// ============================================================================

export type CommercialPlanTier =
  | 'FREE_TRIAL'
  | 'DEVELOPER_PRO'
  | 'ENTERPRISE_DEVELOPER'
  | 'BUSINESS_ENTERPRISE';

export interface CommercialPlanDescriptor {
  plan_tier: CommercialPlanTier;
  display_name: string;
  trial_duration_days?: number;
  monthly_price_usd: number;
  entitlements: DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix;
}

export const COMMERCIAL_PLAN_REGISTRY: Readonly<Record<CommercialPlanTier, CommercialPlanDescriptor>> = Object.freeze({
  FREE_TRIAL: {
    plan_tier: 'FREE_TRIAL',
    display_name: 'Zoon Free Trial (14 Days)',
    trial_duration_days: 14,
    monthly_price_usd: 0,
    entitlements: {
      ...DEVELOPER_STARTER_ENTITLEMENTS,
      max_monthly_tokens: 500_000,
    },
  },
  DEVELOPER_PRO: {
    plan_tier: 'DEVELOPER_PRO',
    display_name: 'Zoon Developer Professional',
    monthly_price_usd: 49.00,
    entitlements: {
      ...DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
    },
  },
  ENTERPRISE_DEVELOPER: {
    plan_tier: 'ENTERPRISE_DEVELOPER',
    display_name: 'Zoon Enterprise Developer',
    monthly_price_usd: 299.00,
    entitlements: {
      ...DEVELOPER_ENTERPRISE_ENTITLEMENTS,
    },
  },
  BUSINESS_ENTERPRISE: {
    plan_tier: 'BUSINESS_ENTERPRISE',
    display_name: 'Zoon Enterprise Business',
    monthly_price_usd: 999.00,
    entitlements: {
      business_chat: true,
      domain_interface: true,
      advanced_analytics_dashboard: true,
      max_concurrent_agents: 50,
      max_monthly_invocations: 1_000_000,
      data_export: true,
      audit_log_access: true,
      business_approval_authority: true,
      connection_admin_panel: true,
    } as BusinessDesktopEntitlementMatrix,
  },
});

// ============================================================================
// 2. DESKTOP COMMERCIAL PLAN CONTROLLER
// ============================================================================

export class DesktopCommercialPlanController {
  private static activeDevicePlans: Map<string, {
    plan_tier: CommercialPlanTier;
    subscribed_at: string;
    trial_expires_at?: string;
  }> = new Map();

  /**
   * Assigns a commercial plan to a device.
   */
  public static assignPlan(device_id: string, plan_tier: CommercialPlanTier): void {
    const descriptor = COMMERCIAL_PLAN_REGISTRY[plan_tier];
    const now = new Date();

    let trial_expires_at: string | undefined = undefined;
    if (descriptor.trial_duration_days) {
      const expDate = new Date(now.getTime() + descriptor.trial_duration_days * 24 * 3600 * 1000);
      trial_expires_at = expDate.toISOString();
    }

    this.activeDevicePlans.set(device_id, {
      plan_tier,
      subscribed_at: now.toISOString(),
      trial_expires_at,
    });
  }

  /**
   * Retrieves active plan descriptor and verifies trial period expiration.
   */
  public static getDevicePlan(device_id: string): {
    descriptor: CommercialPlanDescriptor;
    is_trial_expired: boolean;
  } {
    const entry = this.activeDevicePlans.get(device_id);
    if (!entry) {
      // Default to FREE_TRIAL
      return {
        descriptor: COMMERCIAL_PLAN_REGISTRY.FREE_TRIAL,
        is_trial_expired: false,
      };
    }

    let is_trial_expired = false;
    if (entry.trial_expires_at) {
      if (Date.now() > new Date(entry.trial_expires_at).getTime()) {
        is_trial_expired = true;
      }
    }

    return {
      descriptor: COMMERCIAL_PLAN_REGISTRY[entry.plan_tier],
      is_trial_expired,
    };
  }

  /**
   * Asserts plan validity before allowing execution.
   */
  public static assertPlanValid(device_id: string): void {
    const { descriptor, is_trial_expired } = this.getDevicePlan(device_id);
    if (descriptor.plan_tier === 'FREE_TRIAL' && is_trial_expired) {
      throw new DesktopConstitutionalViolationError(
        'OFFLINE_OPERATION_BLOCKED',
        'Zoon Free Trial has expired. Please upgrade to a Pro or Enterprise plan to continue operations.'
      );
    }
  }

  public static clearAll(): void {
    this.activeDevicePlans.clear();
  }
}
