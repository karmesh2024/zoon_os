import { RealCryptoEngine } from '../security/real-crypto-engine';
import { SignedClientEntitlementContract } from './sovereign-distribution-runtime-contract';

/**
 * Zoon OS v3.1.4 — Phase K: Sovereign Product Lifecycle Contract
 * 
 * المبادئ الدستورية الصارمة:
 * 1. LICENSE != ENTITLEMENT != RUNTIME AUTHORIZATION != CAPABILITY EXECUTION
 * 2. 3 Revocation Policy Modes:
 *    - Mode A (MODE_A_DEVELOPER_SUSPENSION): Developer Build/Export/Publish BLOCKED. Existing Customer Runtime ALLOWED.
 *    - Mode B (MODE_B_PRODUCT_ENTITLEMENT_REVOKED): Developer BLOCKED, New Deployments BLOCKED, Existing Runtimes BLOCKED for product.
 *    - Mode C (MODE_C_SECURITY_EMERGENCY_REVOCATION): Immediate global CRL block across all runtimes for compromised artifact hash.
 * 3. Zero Operational PII Storage in Mother Core.
 */

export type RevocationMode =
  | 'MODE_A_DEVELOPER_SUSPENSION'
  | 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED'
  | 'MODE_C_SECURITY_EMERGENCY_REVOCATION';

export interface SovereignProductRecord {
  productId: string;
  artifactId: string;
  developerId: string;
  name: string;
  version: string;
  sha256Hash: string;
  ed25519Signature: string;
  registeredAt: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  revocationMode?: RevocationMode;
  revocationReason?: string;
  capabilities: string[];
  requiredConnections: string[];
}

export interface RuntimeDecisionEvaluation {
  allowed: boolean;
  decisionCode:
    | 'ALLOWED'
    | 'BLOCKED_DEVELOPER_SUSPENDED'
    | 'BLOCKED_PRODUCT_REVOKED'
    | 'BLOCKED_SECURITY_EMERGENCY'
    | 'BLOCKED_ENTITLEMENT_INVALID'
    | 'BLOCKED_NO_DUAL_APPROVAL';
  reason: string;
  evaluatedAt: string;
  revocationModeApplied?: RevocationMode;
}

export class SovereignProductLifecycleContract {
  private static products: Map<string, SovereignProductRecord> = new Map();
  private static developerSuspensions: Map<string, { suspended: boolean; reason?: string }> = new Map();
  private static globalCompromisedHashes: Set<string> = new Set();

  static clearAll(): void {
    this.products.clear();
    this.developerSuspensions.clear();
    this.globalCompromisedHashes.clear();
  }

  /**
   * Registers a new verified product in the Mother Core Sovereign Registry.
   */
  static registerProduct(product: SovereignProductRecord): SovereignProductRecord {
    if (!product.productId || !product.artifactId || !product.sha256Hash || !product.ed25519Signature) {
      throw new Error('INVALID_PRODUCT_PAYLOAD: Missing essential identity or cryptographic parameters.');
    }
    const record: SovereignProductRecord = {
      ...product,
      registeredAt: product.registeredAt || new Date().toISOString(),
      status: product.status || 'ACTIVE',
    };
    this.products.set(product.productId, record);
    return record;
  }

  static getProduct(productId: string): SovereignProductRecord | null {
    return this.products.get(productId) || null;
  }

  static listProducts(developerId?: string): SovereignProductRecord[] {
    const list = Array.from(this.products.values());
    if (developerId) {
      return list.filter(p => p.developerId === developerId);
    }
    return list;
  }

  /**
   * Applies one of the 3 Revocation Policy Modes.
   */
  static applyRevocationMode(
    productId: string,
    mode: RevocationMode,
    reason: string
  ): { product: SovereignProductRecord; mode: RevocationMode } {
    const product = this.products.get(productId);
    if (!product && mode !== 'MODE_A_DEVELOPER_SUSPENSION') {
      throw new Error(`PRODUCT_NOT_FOUND: Cannot revoke non-existent product [${productId}].`);
    }

    if (mode === 'MODE_A_DEVELOPER_SUSPENSION') {
      const devId = product ? product.developerId : productId;
      this.developerSuspensions.set(devId, { suspended: true, reason });
      if (product) {
        product.status = 'SUSPENDED';
        product.revocationMode = mode;
        product.revocationReason = reason;
      }
      return { product: product!, mode };
    }

    if (!product) throw new Error(`PRODUCT_NOT_FOUND: [${productId}]`);

    if (mode === 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED') {
      product.status = 'REVOKED';
      product.revocationMode = mode;
      product.revocationReason = reason;
    } else if (mode === 'MODE_C_SECURITY_EMERGENCY_REVOCATION') {
      product.status = 'REVOKED';
      product.revocationMode = mode;
      product.revocationReason = reason;
      this.globalCompromisedHashes.add(product.sha256Hash);
    }

    return { product, mode };
  }

  static isDeveloperSuspended(developerId: string): { suspended: boolean; reason?: string } {
    return this.developerSuspensions.get(developerId) || { suspended: false };
  }

  static isHashCompromised(sha256Hash: string): boolean {
    return this.globalCompromisedHashes.has(sha256Hash);
  }

  /**
   * Evaluates runtime execution permission based on the 3 revocation modes & entitlement validity.
   */
  static evaluateRuntimePermission(params: {
    productId: string;
    developerId: string;
    sha256Hash: string;
    entitlementToken?: any;
    businessApproved: boolean;
    connectionApproved: boolean;
  }): RuntimeDecisionEvaluation {
    const now = new Date().toISOString();

    // Mode C Check: Security Emergency (Immediate Global Revocation)
    if (this.isHashCompromised(params.sha256Hash)) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_SECURITY_EMERGENCY',
        reason: 'CRITICAL_SECURITY_ALERT: Artifact SHA256 checksum is listed in global CRL emergency revocation.',
        evaluatedAt: now,
        revocationModeApplied: 'MODE_C_SECURITY_EMERGENCY_REVOCATION',
      };
    }

    const product = this.getProduct(params.productId);
    if (product && product.status === 'REVOKED' && product.revocationMode === 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED') {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_PRODUCT_REVOKED',
        reason: `PRODUCT_REVOKED: Entitlement for product [${params.productId}] has been revoked. Reason: ${product.revocationReason}`,
        evaluatedAt: now,
        revocationModeApplied: 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED',
      };
    }

    // Mode A Check: Developer Suspension allows existing customer runtimes if product itself is active
    const devStatus = this.isDeveloperSuspended(params.developerId);
    if (devStatus.suspended && (!product || product.status === 'REVOKED')) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_DEVELOPER_SUSPENDED',
        reason: `DEVELOPER_SUSPENDED: Developer build/export is suspended. Reason: ${devStatus.reason}`,
        evaluatedAt: now,
        revocationModeApplied: 'MODE_A_DEVELOPER_SUSPENSION',
      };
    }

    // Dual Approval Check
    if (!params.businessApproved || !params.connectionApproved) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_NO_DUAL_APPROVAL',
        reason: 'DUAL_APPROVAL_REQUIRED: Both Business Owner Approval and Connection Access Approval are mandatory.',
        evaluatedAt: now,
      };
    }

    // Entitlement Token Verification
    if (params.entitlementToken) {
      const isValid = SignedClientEntitlementContract.verifyEntitlementToken(params.entitlementToken);
      if (!isValid) {
        return {
          allowed: false,
          decisionCode: 'BLOCKED_ENTITLEMENT_INVALID',
          reason: 'ENTITLEMENT_INVALID: Client Entitlement Token signature verification failed.',
          evaluatedAt: now,
        };
      }
    }

    return {
      allowed: true,
      decisionCode: 'ALLOWED',
      reason: 'SOVEREIGN_AUTHORIZATION_GRANTED: All constitutional controls & dual approvals satisfied.',
      evaluatedAt: now,
    };
  }
}
