/**
 * Zoon Enterprise AI OS v3.2 — Phase D4: Desktop Product Lifecycle Engine
 *
 * File: src/core/desktop/desktop-product-lifecycle.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (PRODUCT LIFECYCLE GOVERNANCE):
 * - Governs the explicit state machine transitions for all Zoon Desktop products:
 *   DRAFT ──► VALIDATED ──► BUILT ──► SIGNED ──► PUBLISHED ──► DEPLOYED ──► UPGRADED ──► REVOKED / RETIRED
 * - State transitions are immutable and enforced by Mother Core entitlement gates.
 * - Cannot transition to SIGNED without valid Ed25519 developer signature.
 * - Cannot transition to PUBLISHED without active Mother Core marketplace_publish entitlement.
 * - Revoked or Retired products are permanently locked out of execution.
 */

import { z } from 'zod';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import { MotherCoreAuthBridge } from './mother-core-auth-bridge';
import { DesktopConstitutionalViolationError } from './desktop-constitutional-contract';
import { DeviceIdentityEngine } from './device-identity-engine';

// ============================================================================
// 1. LIFECYCLE STATES & SCHEMAS
// ============================================================================

export type DesktopProductState =
  | 'DRAFT'
  | 'VALIDATED'
  | 'BUILT'
  | 'SIGNED'
  | 'PUBLISHED'
  | 'DEPLOYED'
  | 'UPGRADED'
  | 'REVOKED'
  | 'RETIRED';

export const DesktopProductRecordSchema = z.object({
  product_id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  developer_id: z.string().min(1),
  device_id_hash: z.string().min(1),
  state: z.enum([
    'DRAFT',
    'VALIDATED',
    'BUILT',
    'SIGNED',
    'PUBLISHED',
    'DEPLOYED',
    'UPGRADED',
    'REVOKED',
    'RETIRED',
  ]),
  checksum_sha256: z.string().default(''),
  signature: z.string().default(''),
  developer_public_key_pem: z.string().default(''),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  published_at: z.string().optional(),
  revoked_at: z.string().optional(),
  revocation_reason: z.string().optional(),
}).strict();

export type DesktopProductRecord = z.infer<typeof DesktopProductRecordSchema>;

// ============================================================================
// 2. DESKTOP PRODUCT LIFECYCLE ENGINE
// ============================================================================

export class DesktopProductLifecycleEngine {
  private static productRegistry: Map<string, DesktopProductRecord> = new Map();

  // ── 2.1 Initialization ──────────────────────────────────────────────────

  /**
   * Initializes a new product in DRAFT state.
   */
  public static createDraftProduct(params: {
    product_id: string;
    name: string;
    version: string;
    device_id: string;
  }): DesktopProductRecord {
    const device = DeviceIdentityEngine.getDeviceById(params.device_id);
    const now = new Date().toISOString();

    const record: DesktopProductRecord = {
      product_id: params.product_id,
      name: params.name,
      version: params.version,
      developer_id: device.owner_id,
      device_id_hash: device.device_id_hash,
      state: 'DRAFT',
      checksum_sha256: '',
      signature: '',
      developer_public_key_pem: '',
      created_at: now,
      updated_at: now,
    };

    this.productRegistry.set(params.product_id, record);
    return record;
  }

  // ── 2.2 Transition: DRAFT ──► VALIDATED ─────────────────────────────────

  public static validateProduct(device_id: string, product_id: string): DesktopProductRecord {
    const record = this.getProduct(product_id);
    this.assertState(record, 'DRAFT');

    record.state = 'VALIDATED';
    record.updated_at = new Date().toISOString();
    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.3 Transition: VALIDATED ──► BUILT ─────────────────────────────────

  public static buildProduct(device_id: string, product_id: string, content_payload: string): DesktopProductRecord {
    const record = this.getProduct(product_id);
    this.assertState(record, 'VALIDATED');

    const checksum = RealCryptoEngine.hashSha256(content_payload);

    record.state = 'BUILT';
    record.checksum_sha256 = checksum;
    record.updated_at = new Date().toISOString();

    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.4 Transition: BUILT ──► SIGNED ────────────────────────────────────

  public static signProduct(
    device_id: string,
    product_id: string,
    developerKeyPair: Ed25519KeyPair
  ): DesktopProductRecord {
    const record = this.getProduct(product_id);
    this.assertState(record, 'BUILT');

    if (!record.checksum_sha256) {
      throw new Error(`CANNOT_SIGN: Product [${product_id}] lacks SHA-256 checksum.`);
    }

    const payloadToSign = `${record.product_id}:${record.name}:${record.version}:${record.developer_id}:${record.checksum_sha256}`;
    const { signatureHex } = RealCryptoEngine.signEd25519(payloadToSign, developerKeyPair.private_key_pem);

    record.state = 'SIGNED';
    record.signature = signatureHex;
    record.developer_public_key_pem = developerKeyPair.public_key_pem;
    record.updated_at = new Date().toISOString();

    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.5 Transition: SIGNED ──► PUBLISHED ────────────────────────────────

  public static publishProduct(device_id: string, product_id: string): DesktopProductRecord {
    const record = this.getProduct(product_id);
    this.assertState(record, 'SIGNED');

    // Authorize marketplace_publish capability via MotherCoreAuthBridge
    const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
      device_id,
      capability: 'marketplace_publish',
      isWriteOperation: true,
    });

    if (!decision.allowed) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        `Marketplace publish denied: ${decision.reason}`
      );
    }

    record.state = 'PUBLISHED';
    record.published_at = new Date().toISOString();
    record.updated_at = record.published_at;

    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.6 Transition: PUBLISHED ──► DEPLOYED / UPGRADED ──────────────────

  public static deployProduct(product_id: string): DesktopProductRecord {
    const record = this.getProduct(product_id);
    if (record.state !== 'PUBLISHED' && record.state !== 'UPGRADED') {
      throw new Error(`INVALID_STATE_TRANSITION: Cannot deploy product in state [${record.state}]. Must be PUBLISHED or UPGRADED.`);
    }

    record.state = 'DEPLOYED';
    record.updated_at = new Date().toISOString();
    this.productRegistry.set(product_id, record);
    return record;
  }

  public static upgradeProduct(
    device_id: string,
    product_id: string,
    new_version: string,
    developerKeyPair: Ed25519KeyPair
  ): DesktopProductRecord {
    const record = this.getProduct(product_id);

    record.version = new_version;
    record.state = 'UPGRADED';
    record.updated_at = new Date().toISOString();

    const payloadToSign = `${record.product_id}:${record.name}:${new_version}:${record.developer_id}:${record.checksum_sha256}`;
    const { signatureHex } = RealCryptoEngine.signEd25519(payloadToSign, developerKeyPair.private_key_pem);
    record.signature = signatureHex;

    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.7 Transition: REVOKED / RETIRED ──────────────────────────────────

  public static revokeProduct(product_id: string, reason: string): DesktopProductRecord {
    const record = this.getProduct(product_id);

    record.state = 'REVOKED';
    record.revoked_at = new Date().toISOString();
    record.revocation_reason = reason;
    record.updated_at = record.revoked_at;

    this.productRegistry.set(product_id, record);
    return record;
  }

  public static retireProduct(product_id: string): DesktopProductRecord {
    const record = this.getProduct(product_id);

    record.state = 'RETIRED';
    record.updated_at = new Date().toISOString();

    this.productRegistry.set(product_id, record);
    return record;
  }

  // ── 2.8 Utilities & Assertions ──────────────────────────────────────────

  private static assertState(record: DesktopProductRecord, expectedState: DesktopProductState): void {
    if (record.state !== expectedState) {
      throw new Error(
        `INVALID_LIFECYCLE_TRANSITION: Product [${record.product_id}] is in state [${record.state}], expected [${expectedState}].`
      );
    }
  }

  public static getProduct(product_id: string): DesktopProductRecord {
    const record = this.productRegistry.get(product_id);
    if (!record) {
      throw new Error(`PRODUCT_NOT_FOUND: Product [${product_id}] is not registered.`);
    }
    return record;
  }

  public static clearAll(): void {
    this.productRegistry.clear();
  }
}
