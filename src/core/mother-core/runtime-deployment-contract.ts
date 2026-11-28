import { Ed25519KeyPair, RealCryptoEngine } from '../security/real-crypto-engine';
import { DistributionChannel } from './sovereign-distribution-runtime-contract';

/**
 * Zoon Enterprise AI OS v3.2 — PHASE-L-0: Runtime Deployment Contract Freeze
 * 
 * 🏛️ CONSTITUTIONAL MANDATE & ARCHITECTURE FREEZE:
 * 1. Mode A (Developer Suspension): Developer Build/Publish BLOCKED; Existing Customer Runtimes ALLOWED.
 * 2. Mode B (Product Entitlement Revocation): New Deployment/Activation BLOCKED; Existing Runtimes continue unless contract states otherwise.
 * 3. Mode C (Security Emergency Revocation): Instant Global Kill Switch ALLOWED ONLY with incident ID, evidence, & cryptographic audit.
 * 4. Zero Operational PII Leakage across Mother Core <-> Client Runtime Protocol.
 */

// ============================================================================
// 1. PRODUCT MANIFEST SPECIFICATION
// ============================================================================

export interface ProductManifestSpec {
  packageId: string;
  productId: string;
  packageName: string;
  version: string;
  developerId: string;
  exportedAt: string;
  targetRuntimeVersion: string; // e.g. ">=3.2.0"
  modelPolicy: {
    mode: 'gateway' | 'direct' | 'sovereign';
    allowedProviders: string[];
    maxCostMicroUsd: number;
  };
  requiredCapabilities: string[];
  requiredConnections: string[];
  requiredEntitlements: string[];
}

// ============================================================================
// 2. DEPLOYMENT ARTIFACT PACKAGE SPECIFICATION (.zoon)
// ============================================================================

export interface DeploymentArtifactPackage {
  artifactId: string;
  productId: string;
  developerId: string;
  version: string;
  manifest: ProductManifestSpec;
  sha256Hash: string;
  ed25519Signature: string;
  packageBufferHex: string;
  compiledAt: string;
}

// ============================================================================
// 3. CLIENT RUNTIME NODE SPECIFICATION
// ============================================================================

export interface ClientRuntimeNodeSpec {
  nodeId: string;
  tenantId: string;
  environment: 'ON_PREMISE' | 'PRIVATE_CLOUD' | 'HYBRID_NODE' | 'DESKTOP_RUNTIME';
  trustedRuntimeVersion: string;
  installedAt: string;
  status: 'ONLINE_CONNECTED' | 'OFFLINE_AIRGAPPED' | 'SUSPENDED';
  localIntegrityHash: string;
}

// ============================================================================
// 4. REFINED REVOCATION CONTRACT (Modes A, B, C)
// ============================================================================

export type RefinedRevocationMode =
  | 'MODE_A_DEVELOPER_SUSPENSION'
  | 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED'
  | 'MODE_C_SECURITY_EMERGENCY_REVOCATION';

export interface SecurityIncidentEvidence {
  incidentId: string;
  reportedAt: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  description: string;
  affectedArtifactHash: string;
  auditSignature: string;
}

export interface RevocationEvaluationOutcome {
  allowed: boolean;
  decisionCode:
    | 'EXECUTION_ALLOWED'
    | 'BLOCKED_DEVELOPER_SUSPENDED'
    | 'BLOCKED_PRODUCT_REVOKED'
    | 'BLOCKED_SECURITY_EMERGENCY'
    | 'BLOCKED_ENTITLEMENT_EXPIRED';
  reason: string;
  modeApplied?: RefinedRevocationMode;
  evidence?: SecurityIncidentEvidence;
  evaluatedAt: string;
}

export class RefinedRevocationContract {
  private static developerSuspensions: Map<string, { suspended: boolean; reason: string }> = new Map();
  private static revokedProducts: Map<string, { revoked: boolean; reason: string; allowExistingRuntime: boolean }> = new Map();
  private static emergencySecurityIncidents: Map<string, SecurityIncidentEvidence> = new Map();

  public static clearAll(): void {
    this.developerSuspensions.clear();
    this.revokedProducts.clear();
    this.emergencySecurityIncidents.clear();
  }

  // ── Mode A: Developer Suspension ──────────────────────────────────────────
  public static suspendDeveloper(developerId: string, reason: string): void {
    this.developerSuspensions.set(developerId, { suspended: true, reason });
  }

  public static isDeveloperSuspended(developerId: string): { suspended: boolean; reason?: string } {
    return this.developerSuspensions.get(developerId) || { suspended: false };
  }

  // ── Mode B: Product Entitlement Revocation ────────────────────────────────
  public static revokeProductEntitlement(
    productId: string,
    reason: string,
    allowExistingRuntime: boolean = true
  ): void {
    this.revokedProducts.set(productId, { revoked: true, reason, allowExistingRuntime });
  }

  // ── Mode C: Security Emergency Instant Revocation ────────────────────────
  public static registerSecurityEmergencyIncident(evidence: SecurityIncidentEvidence): void {
    if (!evidence.incidentId || !evidence.affectedArtifactHash || !evidence.auditSignature) {
      throw new Error('INVALID_SECURITY_EVIDENCE: Incident ID, affected hash, and audit signature are mandatory for Mode C.');
    }
    this.emergencySecurityIncidents.set(evidence.affectedArtifactHash, evidence);
  }

  /**
   * Evaluates runtime execution according to constitutional Modes A, B, C.
   */
  public static evaluateRuntimeRevocation(params: {
    developerId: string;
    productId: string;
    sha256Hash: string;
    isNewDeploymentOrActivation: boolean;
  }): RevocationEvaluationOutcome {
    const now = new Date().toISOString();

    // 1. Mode C: Security Emergency (Highest Priority Instant Kill Switch)
    const securityIncident = this.emergencySecurityIncidents.get(params.sha256Hash);
    if (securityIncident) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_SECURITY_EMERGENCY',
        reason: `CRITICAL_SECURITY_EMERGENCY: Execution blocked due to verified security incident [${securityIncident.incidentId}]: ${securityIncident.description}`,
        modeApplied: 'MODE_C_SECURITY_EMERGENCY_REVOCATION',
        evidence: securityIncident,
        evaluatedAt: now,
      };
    }

    // 2. Mode B: Product Entitlement Revocation
    const productRevocation = this.revokedProducts.get(params.productId);
    if (productRevocation?.revoked) {
      if (params.isNewDeploymentOrActivation || !productRevocation.allowExistingRuntime) {
        return {
          allowed: false,
          decisionCode: 'BLOCKED_PRODUCT_REVOKED',
          reason: `PRODUCT_REVOKED: Product entitlement revoked. Reason: ${productRevocation.reason}`,
          modeApplied: 'MODE_B_PRODUCT_ENTITLEMENT_REVOKED',
          evaluatedAt: now,
        };
      }
    }

    // 3. Mode A: Developer Suspension
    const devStatus = this.isDeveloperSuspended(params.developerId);
    if (devStatus.suspended && params.isNewDeploymentOrActivation) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_DEVELOPER_SUSPENDED',
        reason: `DEVELOPER_SUSPENDED: Developer is suspended. New builds/deployments blocked. Reason: ${devStatus.reason}`,
        modeApplied: 'MODE_A_DEVELOPER_SUSPENSION',
        evaluatedAt: now,
      };
    }

    return {
      allowed: true,
      decisionCode: 'EXECUTION_ALLOWED',
      reason: 'SOVEREIGN_AUTHORIZATION_PASSED: All constitutional revocation checks clear.',
      evaluatedAt: now,
    };
  }
}

// ============================================================================
// 5. MOTHER CORE <-> CLIENT RUNTIME ZERO-PII PROTOCOL
// ============================================================================

export interface ZeroPIITelemetryPayload {
  nodeId: string;
  tenantIdHash: string;
  artifactId: string;
  executionId: string;
  totalTokensUsed: number;
  executionDurationMs: number;
  status: 'SUCCESS' | 'FAILED';
  auditedAt: string;
  // STRICT CONSTITUTIONAL RULE: NO rawPrompt, NO responseContent!
}

export class MotherCoreClientRuntimeProtocol {
  private static telemetryBuffer: ZeroPIITelemetryPayload[] = [];

  public static pushTelemetry(payload: ZeroPIITelemetryPayload): void {
    if ((payload as any).rawPrompt || (payload as any).responseContent || (payload as any).customerData) {
      throw new Error('ZERO_PII_VIOLATION: Telemetry payload cannot contain operational customer data or raw prompts.');
    }
    this.telemetryBuffer.push(payload);
  }

  public static getTelemetryBuffer(): ZeroPIITelemetryPayload[] {
    return [...this.telemetryBuffer];
  }

  public static clearTelemetry(): void {
    this.telemetryBuffer.length = 0;
  }
}
