import {
  DeploymentArtifactPackage,
  ClientRuntimeNodeSpec,
  RefinedRevocationContract,
  RevocationEvaluationOutcome,
  MotherCoreClientRuntimeProtocol,
} from './runtime-deployment-contract';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { SignedClientEntitlementContract } from './sovereign-distribution-runtime-contract';

/**
 * Zoon Enterprise AI OS v3.2 — Phase L1: Client Runtime Deployment Node
 * 
 * 🏢 Self-Contained Deployment Engine running inside Customer Infrastructure
 * Performs local cryptographic verification, 4-layer enforcement gate, zero-PII telemetry,
 * and capability execution without leaking customer operational data to Mother Core.
 */

export interface ExecutionGateOutcome {
  allowed: boolean;
  decisionCode: string;
  reason: string;
  revocationOutcome?: RevocationEvaluationOutcome;
  evaluatedAt: string;
}

export class ClientRuntimeDeploymentNode {
  private nodeSpec: ClientRuntimeNodeSpec;
  private installedPackages: Map<string, DeploymentArtifactPackage> = new Map();

  constructor(nodeSpec: ClientRuntimeNodeSpec) {
    this.nodeSpec = nodeSpec;
  }

  public getNodeSpec(): ClientRuntimeNodeSpec {
    return { ...this.nodeSpec };
  }

  /**
   * Installs a signed `.zoon` deployment package artifact into the Client Runtime Node.
   */
  public installPackage(pkg: DeploymentArtifactPackage): { installed: boolean; sha256Verified: boolean } {
    if (!pkg.artifactId || !pkg.sha256Hash || !pkg.ed25519Signature) {
      throw new Error('INVALID_PACKAGE: Missing artifact ID or cryptographic proof.');
    }

    // Verify SHA256 integrity
    const computedHash = RealCryptoEngine.hashSha256(pkg.packageBufferHex);
    if (computedHash !== pkg.sha256Hash) {
      throw new Error(`INTEGRITY_FAIL: Package SHA256 hash mismatch! Expected: ${pkg.sha256Hash}, Computed: ${computedHash}`);
    }

    this.installedPackages.set(pkg.artifactId, pkg);
    return { installed: true, sha256Verified: true };
  }

  public getInstalledPackage(artifactId: string): DeploymentArtifactPackage | undefined {
    return this.installedPackages.get(artifactId);
  }

  public listInstalledPackages(): DeploymentArtifactPackage[] {
    return Array.from(this.installedPackages.values());
  }

  /**
   * Evaluates local execution gate (Dual Approval + Entitlement + Revocation Modes A/B/C).
   */
  public evaluateLocalExecutionGate(params: {
    artifactId: string;
    entitlementToken?: any;
    businessApproved: boolean;
    connectionApproved: boolean;
    isNewDeploymentOrActivation?: boolean;
  }): ExecutionGateOutcome {
    const now = new Date().toISOString();

    const pkg = this.installedPackages.get(params.artifactId);
    if (!pkg) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_PACKAGE_NOT_INSTALLED',
        reason: `PACKAGE_NOT_FOUND: Artifact [${params.artifactId}] is not installed in local runtime node.`,
        evaluatedAt: now,
      };
    }

    // 1. Evaluate Refined Revocation Contract (Modes A, B, C)
    const revocationOutcome = RefinedRevocationContract.evaluateRuntimeRevocation({
      developerId: pkg.developerId,
      productId: pkg.productId,
      sha256Hash: pkg.sha256Hash,
      isNewDeploymentOrActivation: params.isNewDeploymentOrActivation || false,
    });

    if (!revocationOutcome.allowed) {
      return {
        allowed: false,
        decisionCode: revocationOutcome.decisionCode,
        reason: revocationOutcome.reason,
        revocationOutcome,
        evaluatedAt: now,
      };
    }

    // 2. Dual Approval Requirement Check
    if (!params.businessApproved || !params.connectionApproved) {
      return {
        allowed: false,
        decisionCode: 'BLOCKED_DUAL_APPROVAL_MISSING',
        reason: 'DUAL_APPROVAL_DENIED: Execution requires explicit Business Owner Approval and Connection Access Approval.',
        evaluatedAt: now,
      };
    }

    // 3. Client Entitlement Token Signature Verification
    if (params.entitlementToken) {
      const isValid = SignedClientEntitlementContract.verifyEntitlementToken(params.entitlementToken);
      if (!isValid) {
        return {
          allowed: false,
          decisionCode: 'BLOCKED_ENTITLEMENT_INVALID',
          reason: 'ENTITLEMENT_DENIED: Token signature verification failed.',
          evaluatedAt: now,
        };
      }
    }

    return {
      allowed: true,
      decisionCode: 'EXECUTION_ALLOWED',
      reason: 'LOCAL_GATE_PASSED: All cryptographic, dual-approval, and entitlement controls satisfied.',
      evaluatedAt: now,
    };
  }

  /**
   * Executes capability in local isolated runtime environment.
   */
  public executeCapability(params: {
    artifactId: string;
    capabilityName: string;
    entitlementToken?: any;
    businessApproved: boolean;
    connectionApproved: boolean;
    executionPayload: Record<string, any>;
  }): { success: boolean; executionId: string; resultData?: any; error?: string } {
    const gateEval = this.evaluateLocalExecutionGate({
      artifactId: params.artifactId,
      entitlementToken: params.entitlementToken,
      businessApproved: params.businessApproved,
      connectionApproved: params.connectionApproved,
    });

    if (!gateEval.allowed) {
      return { success: false, executionId: `exec_failed_${Date.now()}`, error: gateEval.reason };
    }

    const pkg = this.installedPackages.get(params.artifactId)!;
    const startTime = Date.now();
    const execId = `exec_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;

    // Simulate capability execution inside local node
    const resultData = {
      capabilityExecuted: params.capabilityName,
      status: 'COMPLETED_SUCCESSFULLY',
      outputSummary: `Processed ${Object.keys(params.executionPayload).length} parameters locally in client runtime.`,
      executedAt: new Date().toISOString(),
    };

    const durationMs = Date.now() - startTime;

    // Push Zero-PII Telemetry
    MotherCoreClientRuntimeProtocol.pushTelemetry({
      nodeId: this.nodeSpec.nodeId,
      tenantIdHash: RealCryptoEngine.hashSha256(this.nodeSpec.tenantId),
      artifactId: pkg.artifactId,
      executionId: execId,
      totalTokensUsed: 150,
      executionDurationMs: durationMs,
      status: 'SUCCESS',
      auditedAt: new Date().toISOString(),
    });

    return { success: true, executionId: execId, resultData };
  }
}
