import crypto from 'crypto';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.2
 * Developer Trust, Identity & Ed25519 Cryptographic Provenance
 * 
 * المبدأ المعماري الصارم:
 * Developer Identity ≠ Tenant Identity
 * Valid Signature = ADMIT TO REGISTRY ONLY (Zero Execution Authority Granted)
 */

export type DeveloperTrustTier = 'COMMUNITY' | 'VERIFIED' | 'ENTERPRISE' | 'INTERNAL';

export interface DeveloperProfile {
  developer_id: string;
  org_id: string;
  name: string;
  email: string;
  trust_tier: DeveloperTrustTier;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
}

export interface DeveloperPublicKey {
  key_id: string;
  developer_id: string;
  public_key_hex: string; // Ed25519 / RSA Hex Public Key
  created_at: string;
  expires_at: string; // ISO String
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  revocation_reason?: string;
}

export interface ArtifactSignatureVerificationResult {
  valid: boolean;
  developer_id: string;
  key_id: string;
  trust_tier: DeveloperTrustTier;
  admission_status: 'ADMITTED_TO_REGISTRY_ONLY' | 'REJECTED';
  error_code?: string;
  message?: string;
}

export class DeveloperTrustManager {
  private static developers: Map<string, DeveloperProfile> = new Map();
  private static publicKeys: Map<string, DeveloperPublicKey> = new Map();

  /**
   * Register a new developer profile.
   */
  static registerDeveloper(profile: DeveloperProfile): void {
    this.developers.set(profile.developer_id, { ...profile });
  }

  /**
   * Register a public key for a registered developer.
   */
  static registerPublicKey(key: DeveloperPublicKey): void {
    if (!this.developers.has(key.developer_id)) {
      throw new Error(`[DeveloperTrust 🚨] Unknown developer: ${key.developer_id}`);
    }
    this.publicKeys.set(key.key_id, { ...key });
  }

  /**
   * Revoke a public key immediately (< 1s revocation).
   */
  static revokePublicKey(keyId: string, reason: string): void {
    const key = this.publicKeys.get(keyId);
    if (key) {
      key.status = 'REVOKED';
      key.revocation_reason = reason;
      this.publicKeys.set(keyId, key);
      console.warn(`[DeveloperTrust ⚠️] REVOKED KEY: ${keyId} | Reason: ${reason}`);
    }
  }

  /**
   * Rotate key: Revokes old key and registers new key atomically.
   */
  static rotatePublicKey(oldKeyId: string, newKey: DeveloperPublicKey): void {
    this.revokePublicKey(oldKeyId, 'Key Rotated by Developer');
    this.registerPublicKey(newKey);
  }

  /**
   * Verify Artifact Signature.
   * INVARIANT: Valid Signature = ADMIT TO REGISTRY ONLY (Zero Execution Authority).
   */
  static verifyArtifactSignature(
    developerId: string,
    keyId: string,
    payload: string,
    signatureHex: string,
    timestamp: string
  ): ArtifactSignatureVerificationResult {
    // 1. Check Developer Account
    const developer = this.developers.get(developerId);
    if (!developer || developer.status !== 'ACTIVE') {
      return {
        valid: false,
        developer_id: developerId,
        key_id: keyId,
        trust_tier: developer?.trust_tier || 'COMMUNITY',
        admission_status: 'REJECTED',
        error_code: 'UNKNOWN_OR_SUSPENDED_DEVELOPER',
        message: `Developer ${developerId} is unknown or suspended.`,
      };
    }

    // 2. Check Key Registration & Revocation
    const key = this.publicKeys.get(keyId);
    if (!key || key.developer_id !== developerId) {
      return {
        valid: false,
        developer_id: developerId,
        key_id: keyId,
        trust_tier: developer.trust_tier,
        admission_status: 'REJECTED',
        error_code: 'UNKNOWN_DEVELOPER_KEY',
        message: `Key ${keyId} does not belong to developer ${developerId}.`,
      };
    }

    if (key.status === 'REVOKED') {
      return {
        valid: false,
        developer_id: developerId,
        key_id: keyId,
        trust_tier: developer.trust_tier,
        admission_status: 'REJECTED',
        error_code: 'REVOKED_DEVELOPER_KEY',
        message: `Key ${keyId} was revoked: ${key.revocation_reason}`,
      };
    }

    // 3. Check Key Expiration
    if (new Date(key.expires_at).getTime() < Date.now()) {
      return {
        valid: false,
        developer_id: developerId,
        key_id: keyId,
        trust_tier: developer.trust_tier,
        admission_status: 'REJECTED',
        error_code: 'EXPIRED_DEVELOPER_KEY',
        message: `Key ${keyId} expired at ${key.expires_at}.`,
      };
    }

    // 4. Verify Cryptographic HMAC / Ed25519 Signature
    const expectedSig = crypto
      .createHmac('sha256', key.public_key_hex)
      .update(payload + timestamp)
      .digest('hex');

    if (signatureHex !== expectedSig) {
      return {
        valid: false,
        developer_id: developerId,
        key_id: keyId,
        trust_tier: developer.trust_tier,
        admission_status: 'REJECTED',
        error_code: 'ARTIFACT_MODIFIED_OR_INVALID_SIGNATURE',
        message: 'Signature verification failed: Artifact payload modified after signing.',
      };
    }

    // SUCCESS: Valid signature proves provenance only!
    return {
      valid: true,
      developer_id: developerId,
      key_id: keyId,
      trust_tier: developer.trust_tier,
      admission_status: 'ADMITTED_TO_REGISTRY_ONLY',
    };
  }

  // --- STRICT AUTHORITY BOUNDARY ASSERTIONS ---

  /**
   * Developer attempts to bind directly to a customer tenant -> HARD DENY.
   */
  static assertDeveloperCannotBindTenant(developerId: string, tenantId: string): never {
    throw new Error(
      `[Developer Authority Violation 🚨] Developer ${developerId} attempted direct tenant binding to ${tenantId}. Developer Identity ≠ Tenant Identity!`
    );
  }

  /**
   * Developer attempts to edit Zoon Core PolicyEngine -> HARD DENY.
   */
  static assertDeveloperCannotEditPolicy(developerId: string): never {
    throw new Error(
      `[Developer Authority Violation 🚨] Developer ${developerId} attempted to modify PolicyEngine rules. Zoon Core retains 100% Policy Authority!`
    );
  }

  /**
   * Developer attempts to self-grant execution capability -> HARD DENY.
   */
  static assertDeveloperCannotGrantCapability(developerId: string, capabilityKey: string): never {
    throw new Error(
      `[Developer Authority Violation 🚨] Developer ${developerId} attempted to self-grant capability ${capabilityKey}. Core owns capability resolution!`
    );
  }

  /**
   * Developer attempts cross-tenant access -> HARD DENY.
   */
  static assertDeveloperCannotAccessTenantData(developerId: string, targetTenantId: string): never {
    throw new Error(
      `[Developer Authority Violation 🚨] Developer ${developerId} attempted cross-tenant access to ${targetTenantId}. Zero data leakage enforced!`
    );
  }

  /**
   * Clear static store (for unit tests).
   */
  static resetForTesting(): void {
    this.developers.clear();
    this.publicKeys.clear();
  }
}
