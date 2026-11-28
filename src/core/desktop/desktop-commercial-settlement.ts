/**
 * Zoon Enterprise AI OS v3.2 — Phase D6: Commercial Settlement Engine
 *
 * File: src/core/desktop/desktop-commercial-settlement.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (COMMERCIAL SETTLEMENT):
 * - Generates commercial settlement metadata for paid Marketplace artifacts.
 * - Computes developer revenue split (e.g. 80% developer / 20% platform).
 * - Zero-PII Invariant: Settlement records contain no raw customer PII or payment details.
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { MarketplaceCatalogItem } from './desktop-marketplace-publisher';

export const CommercialSettlementRecordSchema = z.object({
  settlement_id: z.string().min(1),
  catalog_id: z.string().min(1),
  developer_id: z.string().min(1),
  customer_tenant_hash: z.string().min(1),
  gross_amount_usd: z.number().nonnegative(),
  developer_share_usd: z.number().nonnegative(),
  platform_fee_usd: z.number().nonnegative(),
  settlement_status: z.enum(['PENDING', 'SETTLED', 'DISPUTED']),
  created_at: z.string().datetime(),
  settlement_hash: z.string().length(64),
}).strict();

export type CommercialSettlementRecord = z.infer<typeof CommercialSettlementRecordSchema>;

export class DesktopCommercialSettlementEngine {
  private static settlementStore: Map<string, CommercialSettlementRecord> = new Map();

  /**
   * Generates a commercial settlement record for a paid artifact download/license.
   * Standard split: 80% Developer / 20% Platform.
   */
  public static createSettlement(params: {
    catalogItem: MarketplaceCatalogItem;
    customer_tenant_id: string;
    override_developer_split_ratio?: number;
  }): CommercialSettlementRecord {
    const settlement_id = `stl_${crypto.randomUUID().replace(/-/g, '')}`;
    const created_at = new Date().toISOString();

    const gross = params.catalogItem.price_usd;
    const splitRatio = params.override_developer_split_ratio || 0.80; // 80% default
    const devShare = Number((gross * splitRatio).toFixed(2));
    const platformFee = Number((gross - devShare).toFixed(2));

    const customer_tenant_hash = RealCryptoEngine.hashSha256(params.customer_tenant_id);

    const sigPayload = `${settlement_id}:${params.catalogItem.catalog_id}:${params.catalogItem.developer_id}:${gross}:${devShare}`;
    const settlement_hash = RealCryptoEngine.hashSha256(sigPayload);

    const record: CommercialSettlementRecord = {
      settlement_id,
      catalog_id: params.catalogItem.catalog_id,
      developer_id: params.catalogItem.developer_id,
      customer_tenant_hash,
      gross_amount_usd: gross,
      developer_share_usd: devShare,
      platform_fee_usd: platformFee,
      settlement_status: 'PENDING',
      created_at,
      settlement_hash,
    };

    this.settlementStore.set(settlement_id, record);
    return record;
  }

  public static getSettlement(settlement_id: string): CommercialSettlementRecord | undefined {
    return this.settlementStore.get(settlement_id);
  }

  public static clearAll(): void {
    this.settlementStore.clear();
  }
}
