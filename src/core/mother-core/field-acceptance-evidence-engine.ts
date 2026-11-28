/**
 * ZOON MOTHER CORE — FIELD ACCEPTANCE EVIDENCE ENGINE
 * 
 * Constitutional Specification: Field Acceptance Evidence Engine & Gate Sign-Off Harness
 * Status: ARCHITECTURE FROZEN / RELEASE CANDIDATE STAGE
 * 
 * Purpose: Provides immutable evidence recording for human acceptance gates (Gate A - Gate E)
 * to ensure decisions are backed by cryptographic evidence objects, not verbal claims.
 */

export type AcceptanceGateId = 'GATE_A' | 'GATE_B' | 'GATE_C' | 'GATE_D' | 'GATE_E';

export type GateParticipantRole = 
  | 'EXTERNAL_DEVELOPER'
  | 'BUSINESS_DOMAIN_OWNER'
  | 'CONNECTION_OWNER'
  | 'NODE_INSTALLER'
  | 'END_USER';

export type GateDecisionStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'CONDITIONAL_PASS';

export interface GateCriterionResult {
  criterionId: string;
  criterionName: string;
  targetValue: string;
  observedValue: string;
  passed: boolean;
}

export interface GateObservation {
  timestamp: string;
  observerId: string;
  category: 'UX_CONFUSION' | 'SOFTWARE_BUG' | 'PRODUCT_GAP' | 'BOUNDARY_VIOLATION' | 'REQUIREMENT_AMBIGUITY' | 'NOTE';
  description: string;
}

export interface AcceptanceGateEvidence {
  evidenceId: string;
  gateId: AcceptanceGateId;
  scenarioId: string; // e.g., 'CG-1042'
  releaseId: string; // e.g., 'RC-1.0.0-PROVEN-BASELINE'
  participantRole: GateParticipantRole;
  environmentId: string;
  nodeId: string;
  startedAt: string;
  completedAt: string;
  
  criteria: GateCriterionResult[];
  observations: GateObservation[];
  failures: string[];
  evidenceHashes: string[];

  decision: GateDecisionStatus;
  signedBy: string;
  signedAt: string;
  cryptographicSignature: string; // Ed25519 signature over JSON canonical payload
}

export interface FieldAcceptanceBundleSummary {
  releaseId: string;
  bundleCreatedAt: string;
  gates: Record<AcceptanceGateId, AcceptanceGateEvidence | null>;
  overallStatus: 'COMPLETE_PASS' | 'INCOMPLETE' | 'REJECTED';
  productionReadiness: 'GO' | 'NO_GO';
}

/**
 * Creates a canonical evidence payload for signing
 */
export function canonicalizeGateEvidence(evidence: Omit<AcceptanceGateEvidence, 'cryptographicSignature'>): string {
  return JSON.stringify({
    evidenceId: evidence.evidenceId,
    gateId: evidence.gateId,
    scenarioId: evidence.scenarioId,
    releaseId: evidence.releaseId,
    participantRole: evidence.participantRole,
    environmentId: evidence.environmentId,
    nodeId: evidence.nodeId,
    startedAt: evidence.startedAt,
    completedAt: evidence.completedAt,
    criteria: evidence.criteria,
    failures: evidence.failures,
    evidenceHashes: evidence.evidenceHashes,
    decision: evidence.decision,
    signedBy: evidence.signedBy,
    signedAt: evidence.signedAt
  });
}
