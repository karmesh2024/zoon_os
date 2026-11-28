/**
 * Zoon Enterprise AI OS v3.2 — E6 & E6.5 Offline Signed Entitlement Token Engine
 * Implements Ed25519 Signed Entitlement Tokens with Parametric Offline Grace Policies.
 * Enables offline & edge PDP/PEP enforcement without online Mother Core phone-home dependency.
 * Uses RealCryptoEngine (Node.js native crypto Ed25519 signatures).
 *
 * Path: src/core/mother-core/signed-entitlement-token-service.ts
 */

import { z } from 'zod';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';

export interface ParametricOfflinePolicy {
  tier: 'COMMUNITY' | 'PROFESSIONAL' | 'ENTERPRISE';
  offline_grace_hours: number; // Community: 0h, Pro: 72h, Enterprise: 168h (7 days)
  allow_offline_execution: boolean;
}

export const EntitlementTokenPayloadSchema = z.object({
  token_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  developer_id: z.string().min(1),
  company_id: z.string().uuid(),
  tenant_id: z.string().min(1),
  product_id: z.string().min(1),
  artifact_id: z.string().uuid(),
  capabilities: z.array(z.string()),
  commercial_state: z.enum(['ACTIVE', 'GRACE', 'SUSPENDED', 'EXPIRED']),
  security_state: z.enum(['CLEAR', 'FLAGGED', 'REVOKED']),
  offline_policy: z.object({
    tier: z.enum(['COMMUNITY', 'PROFESSIONAL', 'ENTERPRISE']),
    offline_grace_hours: z.number().nonnegative(),
    allow_offline_execution: z.boolean(),
  }),
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  last_online_sync: z.string().datetime(),
}).strict();

export type EntitlementTokenPayload = z.infer<typeof EntitlementTokenPayloadSchema>;

export interface SignedEntitlementToken {
  payload: EntitlementTokenPayload;
  ed25519_signature: string; // Signature hex string
  mother_core_public_key_pem: string; // Public Key PEM string
  key_id: string;
}

export interface VerificationResult {
  valid: boolean;
  code: 'VALID' | 'SIGNATURE_INVALID' | 'EXPIRED' | 'OFFLINE_GRACE_EXCEEDED' | 'REVOKED' | 'INVALID_PAYLOAD';
  reason?: string;
  payload?: EntitlementTokenPayload;
}

export class SignedEntitlementTokenService {
  /**
   * Return active Mother Core Ed25519 key pair
   */
  public static getSigningKeyPair(): Ed25519KeyPair {
    return RealCryptoEngine.getActiveKeyPair();
  }

  /**
   * Issue and Ed25519-sign an Entitlement Token at Mother Core Control Plane
   */
  public static issueSignedToken(
    payload: EntitlementTokenPayload,
    signingKeyPair?: Ed25519KeyPair
  ): SignedEntitlementToken {
    // Validate schema
    EntitlementTokenPayloadSchema.parse(payload);

    const payloadString = JSON.stringify(payload);
    const kp = signingKeyPair || this.getSigningKeyPair();
    const signRes = RealCryptoEngine.signEd25519(payloadString, kp.private_key_pem);

    return {
      payload,
      ed25519_signature: signRes.signatureHex,
      mother_core_public_key_pem: kp.public_key_pem,
      key_id: kp.key_id,
    };
  }

  /**
   * Verify a Signed Entitlement Token locally at Customer Runtime / PDP PEP
   * Evaluates offline grace period, signature authenticity, and security state without online phone-home.
   */
  public static verifySignedTokenLocally(
    token: SignedEntitlementToken,
    currentIsoTime: string = new Date().toISOString(),
    isOffline: boolean = false
  ): VerificationResult {
    // 1. Schema check
    const parseRes = EntitlementTokenPayloadSchema.safeParse(token.payload);
    if (!parseRes.success) {
      return {
        valid: false,
        code: 'INVALID_PAYLOAD',
        reason: parseRes.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      };
    }
    const payload = parseRes.data;

    // 2. Security revocation check (Security state REVOKED overrides everything)
    if (payload.security_state === 'REVOKED') {
      return {
        valid: false,
        code: 'REVOKED',
        reason: 'Token has been REVOKED by Mother Core Security Authority',
        payload,
      };
    }

    // 3. Ed25519 Signature Verification
    try {
      const payloadString = JSON.stringify(payload);
      const isSignatureValid = RealCryptoEngine.verifyEd25519(
        payloadString,
        token.ed25519_signature,
        token.mother_core_public_key_pem,
        token.key_id
      );

      if (!isSignatureValid) {
        return {
          valid: false,
          code: 'SIGNATURE_INVALID',
          reason: 'Ed25519 signature verification failed. Token payload may be tampered with.',
          payload,
        };
      }
    } catch (err: any) {
      return {
        valid: false,
        code: 'SIGNATURE_INVALID',
        reason: `Cryptographic verification error: ${err.message}`,
        payload,
      };
    }

    const now = new Date(currentIsoTime).getTime();
    const expiresAt = new Date(payload.expires_at).getTime();

    // 4. Commercial expiration & Offline Grace Evaluation
    if (now > expiresAt) {
      if (!isOffline) {
        return {
          valid: false,
          code: 'EXPIRED',
          reason: `Token expired at ${payload.expires_at}`,
          payload,
        };
      }

      // Offline evaluation: check if within offline grace period
      if (!payload.offline_policy.allow_offline_execution) {
        return {
          valid: false,
          code: 'OFFLINE_GRACE_EXCEEDED',
          reason: 'Offline execution is not allowed for this tier.',
          payload,
        };
      }

      const lastSync = new Date(payload.last_online_sync).getTime();
      const offlineDurationHours = (now - lastSync) / (1000 * 60 * 60);

      if (offlineDurationHours > payload.offline_policy.offline_grace_hours) {
        return {
          valid: false,
          code: 'OFFLINE_GRACE_EXCEEDED',
          reason: `Offline grace period of ${payload.offline_policy.offline_grace_hours}h exceeded (offline for ${offlineDurationHours.toFixed(1)}h). Re-authentication with Mother Core required.`,
          payload,
        };
      }
    }

    // Passed all constitutional checks
    return {
      valid: true,
      code: 'VALID',
      payload,
    };
  }
}
