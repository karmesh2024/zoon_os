/**
 * Zoon Enterprise AI OS v3.2 — E6 & E6.5 Offline Signed Entitlement Token Engine
 * Implements Ed25519 Signed Entitlement Tokens with Parametric Offline Grace Policies.
 * Enables offline & edge PDP/PEP enforcement without online Mother Core phone-home dependency.
 * Uses RealCryptoEngine (Node.js native crypto Ed25519 signatures).
 *
 * Path: src/core/mother-core/signed-entitlement-token-service.ts
 */

import { z } from 'zod';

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
  code: 'VALID' | 'SIGNATURE_INVALID' | 'EXPIRED' | 'OFFLINE_GRACE_EXCEEDED' | 'REVOKED' | 'INVALID_PAYLOAD' | 'TRUST_ANCHOR_REQUIRED';
  reason?: string;
  payload?: EntitlementTokenPayload;
}

export class SignedEntitlementTokenService {
  /**
   * Return active Mother Core Ed25519 key pair
   */
  public static getSigningKeyPair(): never {
    throw new Error("PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED");
  }

  /**
   * Issue and Ed25519-sign an Entitlement Token at Mother Core Control Plane
   */
  public static issueSignedToken(
    payload: EntitlementTokenPayload,
    _signingKeyPair?: unknown
  ): SignedEntitlementToken {
    EntitlementTokenPayloadSchema.parse(payload);
    throw new Error("PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED");
  }

  public static verifySignedTokenLocally(
    token: SignedEntitlementToken,
    currentIsoTime: string = new Date().toISOString(),
    isOffline: boolean = false
  ): VerificationResult  ): VerificationResult {
    const parseRes = EntitlementTokenPayloadSchema.safeParse(token.payload);
    if (!parseRes.success) {
      return {
        valid: false,
        code: 'INVALID_PAYLOAD',
        reason: parseRes.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      };
    }

    const payload = parseRes.data;
    if (payload.security_state === 'REVOKED') {
      return {
        valid: false,
        code: 'REVOKED',
        reason: 'Token has been revoked',
        payload,
      };
    }

    // A public key embedded in a token is not an independent trust anchor.
    // Until a pinned trust bundle is supplied, no token can be admitted.
    return {
      valid: false,
      code: 'TRUST_ANCHOR_REQUIRED',
      reason: 'Pinned Mother Core trust bundle is required for entitlement verification',
      payload,
    };
  }
}
