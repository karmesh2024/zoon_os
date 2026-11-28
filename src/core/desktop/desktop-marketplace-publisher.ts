/**
 * Zoon Enterprise AI OS v3.2 — Phase D6: Desktop Marketplace Publisher Engine
 *
 * File: src/core/desktop/desktop-marketplace-publisher.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (MARKETPLACE PUBLISHING & DISTRIBUTION):
 * - Governs developer artifact publishing to Mother Core Marketplace Catalog.
 * - Requires explicit Mother Core `marketplace_publish` entitlement authorization.
 * - Validates Ed25519 signature and SHA-256 content checksum before catalog listing.
 * - Products MUST be in `SIGNED` state before transitioning to `PUBLISHED`.
 * - Revoked or retired artifacts are immediately removed/flagged in catalog listing.
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { MotherCoreAuthBridge } from './mother-core-auth-bridge';
import { DesktopConstitutionalViolationError } from './desktop-constitutional-contract';
import { CompiledZoonPackage, DesktopArtifactCompiler } from './desktop-artifact-compiler';
import { DesktopProductLifecycleEngine } from './desktop-product-lifecycle';
import { DesktopArtifactLifecycleController } from './desktop-artifact-lifecycle';

// ============================================================================
// 1. MARKETPLACE LISTING SCHEMAS & TYPES
// ============================================================================

export type MarketplaceCategory =
  | 'AGENTS'
  | 'WORKFLOWS'
  | 'SWARMS'
  | 'SKILLS'
  | 'CONNECTORS'
  | 'BUSINESS_SOLUTIONS';

export type CommercialPricingTier = 'FREE' | 'TIER_PRO' | 'TIER_ENTERPRISE' | 'USAGE_BASED';

export const MarketplaceCatalogItemSchema = z.object({
  catalog_id: z.string().min(1),
  artifact_id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  version: z.string().min(1),
  developer_id: z.string().min(1),
  category: z.enum(['AGENTS', 'WORKFLOWS', 'SWARMS', 'SKILLS', 'CONNECTORS', 'BUSINESS_SOLUTIONS']),
  pricing_tier: z.enum(['FREE', 'TIER_PRO', 'TIER_ENTERPRISE', 'USAGE_BASED']),
  price_usd: z.number().nonnegative().default(0),
  content_sha256: z.string().length(64),
  signature: z.string().min(1),
  developer_public_key_pem: z.string().min(1),
  manifest_capabilities: z.array(z.string()),
  published_at: z.string().datetime(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']),
  downloads_count: z.number().int().nonnegative().default(0),
}).strict();

export type MarketplaceCatalogItem = z.infer<typeof MarketplaceCatalogItemSchema>;

export interface PublishArtifactOptions {
  device_id: string;
  pkg: CompiledZoonPackage;
  product_id: string;
  category: MarketplaceCategory;
  description: string;
  pricing_tier: CommercialPricingTier;
  price_usd?: number;
}

// ============================================================================
// 2. DESKTOP MARKETPLACE PUBLISHER ENGINE
// ============================================================================

export class DesktopMarketplacePublisher {
  private static catalogStore: Map<string, MarketplaceCatalogItem> = new Map();

  /**
   * Publishes a signed Zoon Artifact Package to Mother Core Marketplace Catalog.
   */
  public static publishArtifactToMarketplace(options: PublishArtifactOptions): MarketplaceCatalogItem {
    // 1. Authorize capability via MotherCoreAuthBridge
    const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
      device_id: options.device_id,
      capability: 'marketplace_publish',
      isWriteOperation: true,
    });

    if (!decision.allowed) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        `Marketplace publishing denied: ${decision.reason}`
      );
    }

    // 2. Verify Ed25519 signature on package
    const isSigValid = DesktopArtifactCompiler.verifyPackageSignature(options.pkg);
    if (!isSigValid) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        `Cannot publish artifact [${options.pkg.package_id}]: Ed25519 signature is invalid.`
      );
    }

    // 3. Check local CRL
    if (DesktopArtifactLifecycleController.isContentRevoked(options.pkg.manifest.content_sha256)) {
      throw new DesktopConstitutionalViolationError(
        'REVOCATION_VIOLATION',
        `Cannot publish artifact: Content SHA-256 is REVOKED in CRL.`
      );
    }

    // 4. Update Product Lifecycle State in Engine
    DesktopProductLifecycleEngine.publishProduct(options.device_id, options.product_id);

    const catalog_id = `cat_${crypto.randomUUID().replace(/-/g, '')}`;
    const published_at = new Date().toISOString();

    const catalogItem: MarketplaceCatalogItem = {
      catalog_id,
      artifact_id: options.pkg.manifest.artifact_id,
      name: options.pkg.manifest.name,
      description: options.description,
      version: options.pkg.manifest.version,
      developer_id: options.pkg.manifest.developer_id,
      category: options.category,
      pricing_tier: options.pricing_tier,
      price_usd: options.price_usd || 0,
      content_sha256: options.pkg.manifest.content_sha256,
      signature: options.pkg.manifest.signature,
      developer_public_key_pem: options.pkg.manifest.developer_public_key_pem,
      manifest_capabilities: options.pkg.manifest.manifest_capabilities,
      published_at,
      status: 'ACTIVE',
      downloads_count: 0,
    };

    this.catalogStore.set(catalog_id, catalogItem);
    return catalogItem;
  }

  // ── 2.1 Catalog Inspection & Search ─────────────────────────────────────

  public static getCatalogItem(catalog_id: string): MarketplaceCatalogItem {
    const item = this.catalogStore.get(catalog_id);
    if (!item) {
      throw new Error(`CATALOG_ITEM_NOT_FOUND: Marketplace item [${catalog_id}] not found.`);
    }
    return item;
  }

  public static listCatalogItems(category?: MarketplaceCategory): MarketplaceCatalogItem[] {
    const items: MarketplaceCatalogItem[] = [];
    for (const item of this.catalogStore.values()) {
      if (item.status === 'ACTIVE' && (!category || item.category === category)) {
        items.push(item);
      }
    }
    return items;
  }

  // ── 2.2 Revocation & Suspension ──────────────────────────────────────────

  public static revokeCatalogItem(catalog_id: string, reason: string): MarketplaceCatalogItem {
    const item = this.getCatalogItem(catalog_id);
    item.status = 'REVOKED';
    DesktopArtifactLifecycleController.addContentToCrl(item.content_sha256);
    this.catalogStore.set(catalog_id, item);
    return item;
  }

  public static incrementDownloadCount(catalog_id: string): void {
    const item = this.getCatalogItem(catalog_id);
    item.downloads_count++;
    this.catalogStore.set(catalog_id, item);
  }

  public static clearAll(): void {
    this.catalogStore.clear();
  }
}
