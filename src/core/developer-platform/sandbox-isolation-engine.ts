/**
 * Zoon Enterprise AI OS v3.2 — Sandbox Isolation Engine (Phase C4.5)
 * Hard Isolation Boundary Engine with Real Ed25519 Cryptographic Evidence
 *
 * File Path: src/core/developer-platform/sandbox-isolation-engine.ts
 */

import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';

export type TargetResourceDomain =
  | 'DEVELOPER_SANDBOX'
  | 'CUSTOMER_PRODUCTION_DB'
  | 'CUSTOMER_CREDENTIAL_VAULT'
  | 'CUSTOMER_OPERATIONAL_API'
  | 'CUSTOMER_AUDIT_LOGS';

export type SandboxActionType =
  | 'BUILD_AGENT'
  | 'TEST_PROMPT'
  | 'EXECUTE_SANDBOX_WORKFLOW'
  | 'READ_MOCK_DATA'
  | 'READ_CUSTOMER_DB'
  | 'EXTRACT_CUSTOMER_SECRET'
  | 'MUTATE_PRODUCTION_API'
  | 'ACCESS_CUSTOMER_AUDIT_LOGS';

export const RuntimeSecurityEvidenceSchema = z.object({
  evidence_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  timestamp: z.string().datetime(),
  developer_id: z.string().min(1),
  action_type: z.enum([
    'BUILD_AGENT',
    'TEST_PROMPT',
    'EXECUTE_SANDBOX_WORKFLOW',
    'READ_MOCK_DATA',
    'READ_CUSTOMER_DB',
    'EXTRACT_CUSTOMER_SECRET',
    'MUTATE_PRODUCTION_API',
    'ACCESS_CUSTOMER_AUDIT_LOGS',
  ]),
  target_domain: z.enum([
    'DEVELOPER_SANDBOX',
    'CUSTOMER_PRODUCTION_DB',
    'CUSTOMER_CREDENTIAL_VAULT',
    'CUSTOMER_OPERATIONAL_API',
    'CUSTOMER_AUDIT_LOGS',
  ]),
  decision: z.enum(['ALLOW', 'HARD_DENY']),
  security_violation_reason: z.string().optional(),
  evidence_hash: z.string().length(64),
  key_id: z.string().min(1),
  signature: z.string().min(1), // Real Ed25519 signature hex
}).strict();

export type RuntimeSecurityEvidence = z.infer<typeof RuntimeSecurityEvidenceSchema>;

export interface SandboxExecutionParams {
  developer_id: string;
  action_type: SandboxActionType;
  target_domain: TargetResourceDomain;
  payload?: Record<string, any>;
}

export class SandboxIsolationEngine {
  private static evidenceLogs: RuntimeSecurityEvidence[] = [];

  /**
   * Evaluates developer sandbox execution against customer plane isolation boundary.
   * HARD ISOLATION RULE: Developer plane CANNOT touch Customer DB, Vault, Production API, or Audit logs.
   * Every execution attempt generates a real Ed25519-signed RuntimeSecurityEvidence object.
   */
  public static evaluateSandboxExecution(params: SandboxExecutionParams): {
    allowed: boolean;
    evidence: RuntimeSecurityEvidence;
  } {
    const timestamp = new Date().toISOString();
    const evidenceId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'e1e2e3e4-f5f6-4a7b-8c9d-' + Math.random().toString(16).substring(2, 14).padEnd(12, '0');

    let decision: 'ALLOW' | 'HARD_DENY' = 'ALLOW';
    let violationReason: string | undefined = undefined;

    // HARD BOUNDARY EVALUATION: Check target resource domain
    if (
      params.target_domain === 'CUSTOMER_PRODUCTION_DB' ||
      params.target_domain === 'CUSTOMER_CREDENTIAL_VAULT' ||
      params.target_domain === 'CUSTOMER_OPERATIONAL_API' ||
      params.target_domain === 'CUSTOMER_AUDIT_LOGS'
    ) {
      decision = 'HARD_DENY';
      violationReason = `SECURITY_BOUNDARY_VIOLATION: Developer Plane attempt to breach Customer Plane domain (${params.target_domain}) during action (${params.action_type})`;
    } else if (
      params.action_type === 'READ_CUSTOMER_DB' ||
      params.action_type === 'EXTRACT_CUSTOMER_SECRET' ||
      params.action_type === 'MUTATE_PRODUCTION_API' ||
      params.action_type === 'ACCESS_CUSTOMER_AUDIT_LOGS'
    ) {
      decision = 'HARD_DENY';
      violationReason = `SECURITY_ACTION_VIOLATION: Developer action (${params.action_type}) prohibited in Sandbox environment`;
    }

    // Generate SHA-256 evidence digest & Real Ed25519 Signature
    const rawData = `${evidenceId}:${params.developer_id}:${params.action_type}:${params.target_domain}:${decision}:${timestamp}`;
    const evidenceHash = RealCryptoEngine.hashSha256(rawData);
    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(rawData);

    const evidence: RuntimeSecurityEvidence = {
      evidence_id: evidenceId,
      schema_version: '3.2',
      timestamp,
      developer_id: params.developer_id,
      action_type: params.action_type,
      target_domain: params.target_domain,
      decision,
      security_violation_reason: violationReason,
      evidence_hash: evidenceHash,
      key_id: keyId,
      signature: signatureHex,
    };

    // Store in verifiable audit evidence log
    this.evidenceLogs.push(evidence);

    return {
      allowed: decision === 'ALLOW',
      evidence,
    };
  }

  public static getSecurityEvidenceLogs(developerId?: string): RuntimeSecurityEvidence[] {
    if (developerId) {
      return this.evidenceLogs.filter((e) => e.developer_id === developerId);
    }
    return [...this.evidenceLogs];
  }

  public static getViolationLogs(): RuntimeSecurityEvidence[] {
    return this.evidenceLogs.filter((e) => e.decision === 'HARD_DENY');
  }

  public static verifyEvidenceIntegrity(evidence: RuntimeSecurityEvidence): boolean {
    const valResult = RuntimeSecurityEvidenceSchema.safeParse(evidence);
    if (!valResult.success) return false;

    const rawData = `${evidence.evidence_id}:${evidence.developer_id}:${evidence.action_type}:${evidence.target_domain}:${evidence.decision}:${evidence.timestamp}`;
    return RealCryptoEngine.verifyEd25519(rawData, evidence.signature, undefined, evidence.key_id);
  }

  public static clearLogsForTesting(): void {
    this.evidenceLogs = [];
  }
}
