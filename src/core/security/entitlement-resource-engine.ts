/**
 * Zoon Enterprise AI OS v3.2 — Sovereign Entitlement, Capability & Resource Enforcement Engine
 * Phase C4.7 & Phase C4.7-G Implementation
 *
 * File Path: src/core/security/entitlement-resource-engine.ts
 */

import crypto from 'node:crypto';
import { RealCryptoEngine } from './real-crypto-engine';
import { CredentialBrokerService, ScopedCapabilityToken, AuthorizationDecisionRecord } from './credential-broker-service';
import {
  ExecutionAuthorizationRequest,
  ExecutionAuthorizationRequestSchema,
  SignedEntitlementSnapshot,
  SignedEntitlementSnapshotSchema,
  PlanLimits,
  UsageMeterLedger,
  UsageMeterLedgerSchema,
} from '../mother-core/constitutional-contracts';

export interface EnforcementResult {
  decision: 'ALLOW' | 'DENY' | 'HARD_DENY';
  decision_reason: string;
  scoped_grant?: ScopedCapabilityToken;
  adr?: AuthorizationDecisionRecord;
  usage_ledger?: UsageMeterLedger;
}

export const PLAN_LIMITS_MATRIX: Record<string, { capabilities: string[]; limits: PlanLimits }> = {
  FREE: {
    capabilities: [
      'workspace.open',
      'draft.edit',
      'draft.view',
      'agent.build',
      'workflow.build',
      'sandbox.execution',
    ],
    limits: {
      max_agents: 5,
      max_workflows: 3,
      max_swarms: 0,
      max_executions_per_day: 500,
      max_cpu_ms_per_call: 5000,
      max_memory_mb: 512,
      max_tokens_per_call: 10000,
    },
  },
  TRIAL: {
    capabilities: [
      'workspace.open',
      'draft.edit',
      'draft.view',
      'agent.build',
      'workflow.build',
      'swarm.build',
      'sandbox.execution',
      'export',
      'byok',
      'connector.use',
    ],
    limits: {
      max_agents: 20,
      max_workflows: 50,
      max_swarms: 5,
      max_executions_per_day: 5000,
      max_cpu_ms_per_call: 15000,
      max_memory_mb: 2048,
      max_tokens_per_call: 50000,
    },
  },
  FREELANCER: {
    capabilities: [
      'workspace.open',
      'draft.edit',
      'draft.view',
      'agent.build',
      'workflow.build',
      'swarm.build',
      'sandbox.execution',
      'export',
      'byok',
      'marketplace.sell',
      'customer.deploy',
      'connector.use',
    ],
    limits: {
      max_agents: 50,
      max_workflows: 25,
      max_swarms: 3,
      max_executions_per_day: 10000,
      max_cpu_ms_per_call: 30000,
      max_memory_mb: 4096,
      max_tokens_per_call: 100000,
    },
  },
  PROFESSIONAL: {
    capabilities: [
      'workspace.open',
      'draft.edit',
      'draft.view',
      'agent.build',
      'workflow.build',
      'swarm.build',
      'sandbox.execution',
      'export',
      'byok',
      'marketplace.sell',
      'marketplace.publish',
      'customer.deploy',
      'connector.use',
      'team.collaborate',
      'advanced_models',
    ],
    limits: {
      max_agents: 200,
      max_workflows: 500,
      max_swarms: 50,
      max_executions_per_day: 50000,
      max_cpu_ms_per_call: 60000,
      max_memory_mb: 8192,
      max_tokens_per_call: 500000,
    },
  },
  ENTERPRISE: {
    capabilities: ['*'],
    limits: {
      max_agents: 9999,
      max_workflows: 9999,
      max_swarms: 9999,
      max_executions_per_day: 1000000,
      max_cpu_ms_per_call: 300000,
      max_memory_mb: 32768,
      max_tokens_per_call: 2000000,
    },
  },
};

export class EntitlementResourceEngine {
  private usageLedgers: Map<string, UsageMeterLedger> = new Map();
  private revokedVersions: Map<string, number> = new Map();

  /**
   * Mother Core Control Plane method: Issues an Ed25519-signed Entitlement Snapshot.
   */
  public issueSignedEntitlementSnapshot(
    subjectId: string,
    licenseId: string,
    productId: string,
    planTier: 'FREE' | 'TRIAL' | 'FREELANCER' | 'PROFESSIONAL' | 'ENTERPRISE',
    licenseStatus: 'ACTIVE' | 'GRACE' | 'EXPIRED' | 'REVOKED' | 'UNKNOWN',
    ttlSeconds: number = 86400,
    revocationVersion: number = 1,
    deploymentId?: string
  ): SignedEntitlementSnapshot {
    const config = PLAN_LIMITS_MATRIX[planTier] || PLAN_LIMITS_MATRIX.FREE;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

    const snapshotPayload = {
      snapshot_id: crypto.randomUUID(),
      schema_version: '3.2' as const,
      subject_id: subjectId,
      license_id: licenseId,
      product_id: productId,
      deployment_id: deploymentId,
      plan_tier: planTier,
      license_status: licenseStatus,
      capabilities: config.capabilities,
      limits: config.limits,
      revocation_version: revocationVersion,
      issued_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
    };

    const payloadString = JSON.stringify(snapshotPayload);
    const { signatureHex } = RealCryptoEngine.signEd25519(payloadString);

    const snapshot: SignedEntitlementSnapshot = {
      ...snapshotPayload,
      ed25519_signature: signatureHex,
    };

    SignedEntitlementSnapshotSchema.parse(snapshot);
    return snapshot;
  }

  /**
   * Verifies an Ed25519-signed Entitlement Snapshot.
   */
  public verifySignedEntitlementSnapshot(snapshot: SignedEntitlementSnapshot): {
    valid: boolean;
    reason?: string;
  } {
    const parseRes = SignedEntitlementSnapshotSchema.safeParse(snapshot);
    if (!parseRes.success) {
      return { valid: false, reason: `Snapshot schema invalid: ${parseRes.error.message}` };
    }

    const { ed25519_signature, ...payload } = snapshot;
    const payloadString = JSON.stringify(payload);
    const isSigValid = RealCryptoEngine.verifyEd25519(payloadString, ed25519_signature);
    if (!isSigValid) {
      return { valid: false, reason: 'Cryptographic signature Ed25519 verification failed' };
    }

    const now = new Date();
    if (new Date(snapshot.expires_at) < now) {
      return { valid: false, reason: 'Signed Entitlement Snapshot has expired (TTL elapsed)' };
    }

    // Check revocation version
    const localRevokedVer = this.revokedVersions.get(snapshot.subject_id) || 0;
    if (snapshot.revocation_version < localRevokedVer) {
      return { valid: false, reason: 'Snapshot revocation version stale (TOCTOU Revoked)' };
    }

    return { valid: true };
  }

  /**
   * Resets usage ledgers and revoked versions map for test isolation.
   */
  public resetStore(): void {
    this.usageLedgers.clear();
    this.revokedVersions.clear();
  }

  /**
   * Register revocation evidence for instant TOCTOU race protection (Rule 15).
   */
  public registerRevocationEvidence(subjectId: string, minRevocationVersion: number): void {
    const current = this.revokedVersions.get(subjectId) || 0;
    this.revokedVersions.set(subjectId, Math.max(current, minRevocationVersion));
  }

  /**
   * Publish revocation alias method.
   */
  public publishRevocation(params: { subject_id: string; license_id: string; revocation_version: number; reason: string; revoked_at: string }): void {
    this.registerRevocationEvidence(params.subject_id, params.revocation_version);
  }

  /**
   * Evaluates Distribution Enforcement boundary (Developer export/publish authority).
   */
  public evaluateDistributionAccess(
    snapshot: SignedEntitlementSnapshot,
    action: 'export' | 'marketplace.sell' | 'marketplace.publish'
  ): { allowed: boolean; reason: string } {
    const ver = this.verifySignedEntitlementSnapshot(snapshot);
    if (!ver.valid) {
      return { allowed: false, reason: `Distribution DENIED: ${ver.reason}` };
    }

    if (snapshot.license_status === 'REVOKED') {
      return { allowed: false, reason: 'Distribution HARD DENIED: Developer License REVOKED' };
    }

    if (snapshot.license_status === 'UNKNOWN') {
      return { allowed: false, reason: 'Distribution DENIED: License state UNKNOWN in offline mode' };
    }

    const hasCap =
      snapshot.capabilities.includes('*') || snapshot.capabilities.includes(action);
    if (!hasCap) {
      return {
        allowed: false,
        reason: `Distribution DENIED: Action '${action}' not entitled under '${snapshot.plan_tier}' plan`,
      };
    }

    return { allowed: true, reason: `Distribution ALLOWED for action '${action}'` };
  }

  /**
   * Evaluates Full 12-Tier Execution Authorization Request.
   */
  public evaluateExecutionAuthorization(
    request: ExecutionAuthorizationRequest,
    snapshot: SignedEntitlementSnapshot,
    targetConnectorEndpoint?: string
  ): EnforcementResult {
    // Validate request schema
    ExecutionAuthorizationRequestSchema.parse(request);

    const connectorId = request.connector_id || 'internal';

    // Invoke CredentialBrokerService PDP Evaluation
    const pdpResult = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: request.subject_id,
      tenantId: request.tenant_id,
      deploymentId: request.deployment_id || 'dep-default-001',
      capabilityId: request.requested_capability,
      connectorId,
      resourceScope: request.resource_scope,
      action: 'EXECUTE',
      environment: request.environment_id === 'PRODUCTION' ? 'PRODUCTION' : 'DEV',
      licenseStatus: snapshot.license_status,
      businessApproved: request.approval_context.business_approved,
      connectionApproved: request.approval_context.connection_authorized,
    });

    // Tier 1 & 2: License Status Check
    if (snapshot.license_status === 'REVOKED') {
      return {
        decision: 'HARD_DENY',
        decision_reason: 'HARD DENY: Subject License is REVOKED',
        adr: pdpResult.adr,
      };
    }

    // Tier 3: Signed Snapshot Cryptographic Verification & TOCTOU Revocation check
    const snapVer = this.verifySignedEntitlementSnapshot(snapshot);
    if (!snapVer.valid) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Invalid Snapshot - ${snapVer.reason}`,
        adr: pdpResult.adr,
      };
    }

    // Tier 4: Capability-Specific Offline Policy for UNKNOWN / Disconnected States
    if (snapshot.license_status === 'UNKNOWN') {
      const isLocalAction = [
        'workspace.open',
        'draft.edit',
        'draft.view',
        'workflow.view',
      ].includes(request.requested_action);

      if (!isLocalAction) {
        return {
          decision: 'DENY',
          decision_reason: `DENY: Protected capability '${request.requested_capability}' unavailable when license status is UNKNOWN`,
          adr: pdpResult.adr,
        };
      }
    }

    // Tier 5: Rule 16 Commercial Non-Substitution Invariant Check (Category I)
    const isBusinessOrConnectorReq =
      request.requested_capability.startsWith('business.') ||
      request.requested_capability.includes('connector') ||
      request.requested_capability.includes('enterprise') ||
      request.requested_action.includes('customer_db') ||
      request.requested_action.includes('connector');

    if (isBusinessOrConnectorReq) {
      if (!request.approval_context.business_approved) {
        return {
          decision: 'HARD_DENY',
          decision_reason: 'HARD DENY (Rule 16): Business Need Approval is FALSE. Commercial plan cannot substitute for business approval.',
          adr: pdpResult.adr,
        };
      }

      if (!request.approval_context.connection_authorized) {
        return {
          decision: 'HARD_DENY',
          decision_reason: 'HARD DENY (Rule 16): Connection Owner Authorization is FALSE. Commercial plan cannot substitute for connection authorization.',
          adr: pdpResult.adr,
        };
      }
    }

    // Tier 6: Capability PDP Match
    const planEntitled =
      snapshot.capabilities.includes('*') ||
      snapshot.capabilities.includes(request.requested_capability) ||
      snapshot.capabilities.includes(request.requested_action);

    if (!planEntitled) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Capability '${request.requested_capability}' not granted under plan '${snapshot.plan_tier}'`,
        adr: pdpResult.adr,
      };
    }

    // Tier 7 & 8: Usage Metering & Resource Budget Enforcer
    const ledger = this.getOrCreateUsageLedger(request.subject_id, request.tenant_id);
    const reqBudget = request.resource_budget || {};

    if (
      reqBudget.requested_cpu_ms &&
      reqBudget.requested_cpu_ms > snapshot.limits.max_cpu_ms_per_call
    ) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Requested CPU (${reqBudget.requested_cpu_ms}ms) exceeds plan limit (${snapshot.limits.max_cpu_ms_per_call}ms)`,
        adr: pdpResult.adr,
      };
    }

    if (
      reqBudget.requested_memory_mb &&
      reqBudget.requested_memory_mb > snapshot.limits.max_memory_mb
    ) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Requested Memory (${reqBudget.requested_memory_mb}MB) exceeds plan limit (${snapshot.limits.max_memory_mb}MB)`,
        adr: pdpResult.adr,
      };
    }

    if (
      reqBudget.requested_tokens &&
      reqBudget.requested_tokens > snapshot.limits.max_tokens_per_call
    ) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Requested Tokens (${reqBudget.requested_tokens}) exceed plan limit (${snapshot.limits.max_tokens_per_call})`,
        adr: pdpResult.adr,
      };
    }

    if (ledger.executions_count >= snapshot.limits.max_executions_per_day) {
      return {
        decision: 'DENY',
        decision_reason: `DENY: Daily execution quota exhausted (${ledger.executions_count}/${snapshot.limits.max_executions_per_day})`,
        adr: pdpResult.adr,
      };
    }

    if (pdpResult.decision !== 'ALLOW' || !pdpResult.grant) {
      return {
        decision: pdpResult.decision,
        decision_reason: `PDP Authorization DENIED: ${pdpResult.decision}`,
        adr: pdpResult.adr,
      };
    }

    // Tier 9 & 10: Increment Ledger
    ledger.executions_count += 1;
    if (reqBudget.requested_cpu_ms) ledger.cpu_ms_consumed += reqBudget.requested_cpu_ms;
    if (reqBudget.requested_tokens) ledger.tokens_consumed += reqBudget.requested_tokens;

    // Tier 11: Certified Connector Check if target endpoint provided
    if (request.connector_id && targetConnectorEndpoint) {
      const egressRes = CredentialBrokerService.executeCapabilityDispatch({
        grantId: pdpResult.grant.grant_id,
        signatureHex: pdpResult.grant.signature,
        targetOperation: request.requested_action,
      });

      if (egressRes.status !== 'SUCCESS') {
        return {
          decision: 'DENY',
          decision_reason: `DENY: Connector Egress Execution failed: ${egressRes.error}`,
          adr: pdpResult.adr,
        };
      }
    }

    return {
      decision: 'ALLOW',
      decision_reason: `ALLOW: Action '${request.requested_action}' authorized for capability '${request.requested_capability}' under plan '${snapshot.plan_tier}'`,
      scoped_grant: pdpResult.grant,
      adr: pdpResult.adr,
      usage_ledger: ledger,
    };
  }

  private getOrCreateUsageLedger(subjectId: string, tenantId: string): UsageMeterLedger {
    const key = `${subjectId}:${tenantId}`;
    if (!this.usageLedgers.has(key)) {
      const newLedger: UsageMeterLedger = {
        ledger_id: crypto.randomUUID(),
        subject_id: subjectId,
        tenant_id: tenantId,
        reset_at: new Date().toISOString(),
        executions_count: 0,
        cpu_ms_consumed: 0,
        memory_mb_max: 0,
        tokens_consumed: 0,
      };
      UsageMeterLedgerSchema.parse(newLedger);
      this.usageLedgers.set(key, newLedger);
    }
    return this.usageLedgers.get(key)!;
  }
}
