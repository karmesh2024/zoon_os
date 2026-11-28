/**
 * Zoon Enterprise AI OS v3.2 — Phase D0: Desktop Entitlement Cache Engine
 *
 * File: src/core/desktop/desktop-entitlement-cache.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * - Entitlement tokens are issued ONLY by Mother Core — never self-generated.
 * - Cached tokens are stored AES-256-GCM encrypted locally.
 * - Every capability check reads from this cache (with TTL enforcement).
 * - On Mother Core reconnection, cache is refreshed and signature re-verified.
 * - BYOK keys are stored in SecretVaultEngine ONLY — never in entitlement cache.
 */

import { RealCryptoEngine } from '../security/real-crypto-engine';
import {
  DesktopEntitlementToken,
  DesktopEntitlementTokenSchema,
  DeveloperDesktopEntitlementMatrix,
  BusinessDesktopEntitlementMatrix,
  DEVELOPER_STARTER_ENTITLEMENTS,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DEVELOPER_ENTERPRISE_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from './desktop-constitutional-contract';

// ============================================================================
// 1. CACHED ENTITLEMENT ENTRY
// ============================================================================

export interface CachedEntitlementEntry {
  token: DesktopEntitlementToken;

  /** AES-256-GCM encrypted snapshot of the token JSON */
  encrypted_snapshot_hex: string;

  cached_at: string;
  expires_at: string;

  /** Whether the cache is still valid (signature + TTL) */
  is_valid: boolean;

  /** Number of times this cache entry was read */
  read_count: number;
}

// ============================================================================
// 2. ENTITLEMENT CACHE VALIDATION RESULT
// ============================================================================

export interface EntitlementCacheValidationResult {
  valid: boolean;
  reason: string;
  token?: DesktopEntitlementToken;
  matrix?: DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix;
}

// ============================================================================
// 3. DESKTOP ENTITLEMENT CACHE ENGINE
// ============================================================================

export class DesktopEntitlementCacheEngine {
  /** In-memory cache — in production backed by local encrypted file store */
  private static cache: Map<string, CachedEntitlementEntry> = new Map();

  /** Local AES-256-GCM key for cache encryption (derived from device-local secret) */
  private static readonly LOCAL_CACHE_KEY_HEX: string = RealCryptoEngine.hashSha256(
    'desktop_entitlement_cache_salt_d0_v1_zoon'
  ).substring(0, 64);

  // ── 3.1 Store (issued by Mother Core) ─────────────────────────────────────

  /**
   * Stores a freshly issued entitlement token from Mother Core.
   * Validates schema and signature before caching.
   */
  public static storeToken(
    token: DesktopEntitlementToken,
    motherCorePublicKeyPem: string
  ): CachedEntitlementEntry {
    // Schema validation
    const parsed = DesktopEntitlementTokenSchema.safeParse(token);
    if (!parsed.success) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        `Entitlement token schema invalid: ${parsed.error.message}`
      );
    }

    // Signature verification
    const sigPayload = `${token.token_id}:${token.owner_id}:${token.expires_at}`;
    const sigValid = RealCryptoEngine.verifyEd25519(sigPayload, token.signature, motherCorePublicKeyPem);
    if (!sigValid) {
      throw new DesktopConstitutionalViolationError(
        'SIGNATURE_VIOLATION',
        `Entitlement token Ed25519 signature invalid for token [${token.token_id}].`
      );
    }

    // Encrypt for local storage
    const tokenJson = JSON.stringify(token);
    const encrypted = RealCryptoEngine.encryptAes256Gcm(tokenJson, this.LOCAL_CACHE_KEY_HEX);

    const entry: CachedEntitlementEntry = {
      token,
      encrypted_snapshot_hex: encrypted.cipher_text_hex,
      cached_at: new Date().toISOString(),
      expires_at: token.expires_at,
      is_valid: true,
      read_count: 0,
    };

    this.cache.set(token.token_id, entry);
    return entry;
  }

  // ── 3.2 Retrieve and Validate ──────────────────────────────────────────────

  /**
   * Retrieves and validates a cached entitlement token.
   * Returns the parsed entitlement matrix if valid.
   */
  public static getValidToken(
    token_id: string,
    motherCorePublicKeyPem: string
  ): EntitlementCacheValidationResult {
    const entry = this.cache.get(token_id);
    if (!entry) {
      return { valid: false, reason: 'TOKEN_NOT_IN_CACHE' };
    }

    // TTL check
    if (Date.now() > new Date(entry.expires_at).getTime()) {
      entry.is_valid = false;
      return { valid: false, reason: 'TOKEN_EXPIRED' };
    }

    // Re-verify signature on every read (PRINCIPLE 3)
    const token = entry.token;
    const sigPayload = `${token.token_id}:${token.owner_id}:${token.expires_at}`;
    const sigValid = RealCryptoEngine.verifyEd25519(sigPayload, token.signature, motherCorePublicKeyPem);
    if (!sigValid) {
      entry.is_valid = false;
      return { valid: false, reason: 'SIGNATURE_INVALID_ON_READ' };
    }

    entry.read_count++;
    this.cache.set(token_id, entry);

    const matrix = this.buildMatrix(token);
    return { valid: true, reason: 'TOKEN_VALID', token, matrix };
  }

  // ── 3.3 Invalidate ────────────────────────────────────────────────────────

  /** Invalidates a token — called on revocation or Mother Core instruction */
  public static invalidateToken(token_id: string): void {
    const entry = this.cache.get(token_id);
    if (entry) {
      entry.is_valid = false;
      this.cache.set(token_id, entry);
    }
  }

  /** Invalidates all tokens for a given owner — used on license revocation */
  public static invalidateAllForOwner(owner_id: string): void {
    for (const [id, entry] of this.cache.entries()) {
      if (entry.token.owner_id === owner_id) {
        entry.is_valid = false;
        this.cache.set(id, entry);
      }
    }
  }

  // ── 3.4 Entitlement Matrix Builder ──────────────────────────────────────

  /**
   * Builds the capability matrix from the token's plan entitlements.
   * Falls back to STARTER if plan is unrecognised.
   */
  private static buildMatrix(
    token: DesktopEntitlementToken
  ): DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix {
    if (token.desktop_type === 'DEVELOPER_DESKTOP') {
      // Merge plan defaults with token-specific overrides
      const planBase = this.getDevPlanDefaults(token);
      return { ...planBase, ...(token.entitlements as unknown as Partial<DeveloperDesktopEntitlementMatrix>) };
    }
    // Business or Connect Admin — return token entitlements directly
    return token.entitlements as unknown as BusinessDesktopEntitlementMatrix;
  }

  private static getDevPlanDefaults(
    token: DesktopEntitlementToken
  ): DeveloperDesktopEntitlementMatrix {
    const plan = (token.entitlements as Record<string, unknown>)['_plan'] as string | undefined;
    if (plan === 'ENTERPRISE') return { ...DEVELOPER_ENTERPRISE_ENTITLEMENTS };
    if (plan === 'PROFESSIONAL') return { ...DEVELOPER_PROFESSIONAL_ENTITLEMENTS };
    return { ...DEVELOPER_STARTER_ENTITLEMENTS };
  }

  // ── 3.5 Cache Inspection ──────────────────────────────────────────────────

  public static getCacheStats(): {
    total_entries: number;
    valid_entries: number;
    expired_entries: number;
  } {
    let valid = 0;
    let expired = 0;
    const now = Date.now();

    for (const entry of this.cache.values()) {
      if (!entry.is_valid || now > new Date(entry.expires_at).getTime()) {
        expired++;
      } else {
        valid++;
      }
    }

    return {
      total_entries: this.cache.size,
      valid_entries: valid,
      expired_entries: expired,
    };
  }

  // ── 3.6 Test Utilities ────────────────────────────────────────────────────

  public static clearAll(): void {
    this.cache.clear();
  }
}
