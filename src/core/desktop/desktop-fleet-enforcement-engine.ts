/**
 * Zoon Enterprise AI OS v3.2 — Phase D7: Desktop Fleet Enforcement Engine
 *
 * File: src/core/desktop/desktop-fleet-enforcement-engine.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (FLEET VISIBILITY & REVOCATION AT SCALE):
 * - Manages active fleet deployment nodes across all distributed Zoon Desktop instances.
 * - Broadcasts immediate Revocation-at-Scale signals from Mother Core.
 * - Forces immediate trust state update (`REVOKED_LOCKDOWN`) across fleet nodes when triggered.
 * - Zero-PII: Fleet records track device_id_hash and owner_id_hash ONLY.
 */

import { RealCryptoEngine } from '../security/real-crypto-engine';
import { CommercialPlanTier } from './desktop-commercial-plan-controller';
import { DesktopTrustState } from './desktop-constitutional-contract';
import { DeviceIdentityEngine } from './device-identity-engine';
import { MotherCoreAuthBridge } from './mother-core-auth-bridge';

export interface FleetNodeRecord {
  fleet_node_id: string;
  device_id_hash: string;
  owner_id_hash: string;
  desktop_type: string;
  plan_tier: CommercialPlanTier;
  trust_state: DesktopTrustState;
  runtime_version: string;
  last_heartbeat_at: string;
}

export class DesktopFleetEnforcementEngine {
  private static fleetRegistry: Map<string, FleetNodeRecord> = new Map();

  /**
   * Registers or updates a fleet node record in Mother Core fleet visibility map.
   */
  public static registerFleetNode(params: {
    device_id: string;
    plan_tier: CommercialPlanTier;
    desktop_type: string;
    runtime_version: string;
  }): FleetNodeRecord {
    const device = DeviceIdentityEngine.getDeviceById(params.device_id);

    const owner_id_hash = RealCryptoEngine.hashSha256(device.owner_id);
    const fleet_node_id = `flt_${device.device_id_hash.substring(0, 16)}`;
    const last_heartbeat_at = new Date().toISOString();

    const record: FleetNodeRecord = {
      fleet_node_id,
      device_id_hash: device.device_id_hash,
      owner_id_hash,
      desktop_type: params.desktop_type,
      plan_tier: params.plan_tier,
      trust_state: device.trust_state,
      runtime_version: params.runtime_version,
      last_heartbeat_at,
    };

    this.fleetRegistry.set(device.device_id_hash, record);
    return record;
  }

  /**
   * Broadcasts Revocation-at-Scale for a given device_id_hash across the fleet.
   */
  public static broadcastRevocationAtScale(device_id_hash: string, reason: string): void {
    const fleetNode = this.fleetRegistry.get(device_id_hash);
    if (fleetNode) {
      fleetNode.trust_state = 'REVOKED';
      fleetNode.last_heartbeat_at = new Date().toISOString();
      this.fleetRegistry.set(device_id_hash, fleetNode);
    }

    // Trigger local revocation signal processing via MotherCoreAuthBridge
    MotherCoreAuthBridge.processRevocationSignal(device_id_hash, `Fleet Revocation at Scale: ${reason}`);
  }

  public static getFleetSummary(): {
    total_nodes: number;
    active_nodes: number;
    revoked_nodes: number;
  } {
    let active = 0;
    let revoked = 0;

    for (const node of this.fleetRegistry.values()) {
      if (node.trust_state === 'REVOKED') revoked++;
      else active++;
    }

    return {
      total_nodes: this.fleetRegistry.size,
      active_nodes: active,
      revoked_nodes: revoked,
    };
  }

  public static clearAll(): void {
    this.fleetRegistry.clear();
  }
}
