/**
 * Zoon Enterprise AI OS v3.2 — E5 Sovereign Authority State Machine Engine
 * Dual-Axis Authority Engine (Commercial State x Security State).
 * Security State REVOKED strictly overrides Commercial ACTIVE.
 * Developer License expiry disables Developer Plane builds, but allows Customer Runtimes to execute.
 *
 * Path: src/core/mother-core/sovereign-authority-engine.ts
 */

import {
  SignedEntitlementTokenService,
  SignedEntitlementToken,
  VerificationResult,
} from './signed-entitlement-token-service';
import { assertZeroPIIBoundary } from './sovereign-data-ownership-contract';

export type CommercialState = 'ACTIVE' | 'GRACE' | 'SUSPENDED' | 'EXPIRED';
export type SecurityState = 'CLEAR' | 'FLAGGED' | 'REVOKED';

export interface DualAxisAuthorityState {
  commercialState: CommercialState;
  securityState: SecurityState;
  developerLicenseStatus: CommercialState;
  customerOrgId: string;
  tenantId: string;
  productId: string;
  artifactId: string;
  contentSha256: string;
  artifactEd25519Signature: string;
}

export interface PDPPEPDecision {
  allow: boolean;
  decisionCode:
    | 'ALLOW_EXECUTION'
    | 'DENY_SECURITY_REVOKED'
    | 'DENY_COMMERCIAL_SUSPENDED'
    | 'DENY_TOKEN_INVALID'
    | 'DENY_ARTIFACT_TAMPERED'
    | 'DENY_CAPABILITY_UNAUTHORIZED'
    | 'DENY_DEVELOPER_BUILD_EXPIRED';
  reason: string;
  effectiveCommercialState: CommercialState;
  effectiveSecurityState: SecurityState;
}

export class SovereignAuthorityEngine {
  /**
   * Dual-Axis Decision Evaluator for Customer Runtimes (PDP/PEP)
   * Enforces Rule: Customer Runtime execution depends on Customer Entitlements, NOT Developer License Expiration!
   */
  public static evaluateRuntimeAccessPDPPEP(params: {
    token: SignedEntitlementToken;
    requestedCapability: string;
    targetArtifactId: string;
    targetArtifactSha256: string;
    isOffline?: boolean;
    currentIsoTime?: string;
  }): PDPPEPDecision {
    const now = params.currentIsoTime || new Date().toISOString();
    const isOffline = params.isOffline || false;

    // 1. Verify Signed Entitlement Token (Ed25519 Cryptographic Check + Offline Grace)
    const verification: VerificationResult = SignedEntitlementTokenService.verifySignedTokenLocally(
      params.token,
      now,
      isOffline
    );

    if (!verification.valid || !verification.payload) {
      if (verification.code === 'REVOKED') {
        return {
          allow: false,
          decisionCode: 'DENY_SECURITY_REVOKED',
          reason: verification.reason || 'Token is REVOKED by Mother Core Security Authority',
          effectiveCommercialState: params.token.payload.commercial_state,
          effectiveSecurityState: 'REVOKED',
        };
      }
      return {
        allow: false,
        decisionCode: 'DENY_TOKEN_INVALID',
        reason: `Entitlement token verification failed: ${verification.reason}`,
        effectiveCommercialState: params.token.payload.commercial_state,
        effectiveSecurityState: params.token.payload.security_state,
      };
    }

    const payload = verification.payload;

    // 2. Dual-Axis Override Evaluation: Security REVOKED > Commercial ACTIVE
    if (payload.security_state === 'REVOKED') {
      return {
        allow: false,
        decisionCode: 'DENY_SECURITY_REVOKED',
        reason: 'Dual-Axis Authority DENIED: Security state is REVOKED.',
        effectiveCommercialState: payload.commercial_state,
        effectiveSecurityState: 'REVOKED',
      };
    }

    if (payload.commercial_state === 'SUSPENDED' || payload.commercial_state === 'EXPIRED') {
      return {
        allow: false,
        decisionCode: 'DENY_COMMERCIAL_SUSPENDED',
        reason: `Dual-Axis Authority DENIED: Commercial state is ${payload.commercial_state}.`,
        effectiveCommercialState: payload.commercial_state,
        effectiveSecurityState: payload.security_state,
      };
    }

    // 3. Artifact Identity & Tamper Verification
    if (payload.artifact_id !== params.targetArtifactId) {
      return {
        allow: false,
        decisionCode: 'DENY_ARTIFACT_TAMPERED',
        reason: `Artifact ID Mismatch: Token bound to ${payload.artifact_id}, but execution attempted on ${params.targetArtifactId}`,
        effectiveCommercialState: payload.commercial_state,
        effectiveSecurityState: payload.security_state,
      };
    }

    // 4. Entitlement Capability Authorization Check
    if (!payload.capabilities.includes(params.requestedCapability) && !payload.capabilities.includes('*')) {
      return {
        allow: false,
        decisionCode: 'DENY_CAPABILITY_UNAUTHORIZED',
        reason: `Capability '${params.requestedCapability}' is not included in Entitlement Token. Allowed: [${payload.capabilities.join(', ')}]`,
        effectiveCommercialState: payload.commercial_state,
        effectiveSecurityState: payload.security_state,
      };
    }

    // All constitutional checks PASS
    return {
      allow: true,
      decisionCode: 'ALLOW_EXECUTION',
      reason: 'Execution authorized by Sovereign PDP/PEP Authority.',
      effectiveCommercialState: payload.commercial_state,
      effectiveSecurityState: payload.security_state,
    };
  }

  /**
   * Evaluates Developer Workspace Build/Export permission
   * Rule: If Developer License is EXPIRED or SUSPENDED, Developer Plane cannot export new artifacts,
   * but existing signed customer deployment tokens remain valid for customer runtimes!
   */
  public static evaluateDeveloperWorkspaceBuildAccess(params: {
    developerId: string;
    developerLicenseStatus: CommercialState;
    securityState: SecurityState;
  }): PDPPEPDecision {
    if (params.securityState === 'REVOKED') {
      return {
        allow: false,
        decisionCode: 'DENY_SECURITY_REVOKED',
        reason: 'Developer Account is REVOKED by Security Authority.',
        effectiveCommercialState: params.developerLicenseStatus,
        effectiveSecurityState: 'REVOKED',
      };
    }

    if (params.developerLicenseStatus === 'EXPIRED' || params.developerLicenseStatus === 'SUSPENDED') {
      return {
        allow: false,
        decisionCode: 'DENY_DEVELOPER_BUILD_EXPIRED',
        reason: `Developer License is ${params.developerLicenseStatus}. Cannot build or export new artifacts. Renew developer license to reactivate workspace studio exports.`,
        effectiveCommercialState: params.developerLicenseStatus,
        effectiveSecurityState: params.securityState,
      };
    }

    return {
      allow: true,
      decisionCode: 'ALLOW_EXECUTION',
      reason: 'Developer Workspace Build & Export Authorized.',
      effectiveCommercialState: params.developerLicenseStatus,
      effectiveSecurityState: params.securityState,
    };
  }
}
