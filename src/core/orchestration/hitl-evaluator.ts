/**
 * Zoon OS — HITL Requirement Evaluator Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/hitl-evaluator.ts
 *
 * Evaluates Human-In-The-Loop requirements by composing Graph Approval Nodes
 * with Zoon Core Security Policies.
 *
 * Immutable Constitutional Principle:
 * Core Policy is the minimum safety floor.
 * Graph-level HITL may only make execution stricter; it can NEVER weaken or bypass Core Policy.
 */

export interface CoreRiskPolicyRules {
  actionType: string;
  riskTier: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  coreRequiresApproval: boolean;
  minApproverRole?: string;
}

export interface HITLEvaluationInput {
  actionType: string;
  hasGraphApprovalNode: boolean;
  corePolicy: CoreRiskPolicyRules;
}

export interface HITLEvaluationResult {
  executionAllowed: boolean;
  approvalRequired: boolean;
  source: 'CORE_POLICY_ONLY' | 'GRAPH_GATE_ONLY' | 'BOTH_CORE_AND_GRAPH' | 'NONE';
  decision: 'PROCEED_DIRECT' | 'BLOCK_WAIT_FOR_APPROVAL';
  reason: string;
}

export class HITLEvaluator {
  static evaluate(input: HITLEvaluationInput): HITLEvaluationResult {
    const { corePolicy, hasGraphApprovalNode } = input;

    // Case 1: Core Policy requires approval, Graph does NOT have approval node
    if (corePolicy.coreRequiresApproval && !hasGraphApprovalNode) {
      return {
        executionAllowed: false,
        approvalRequired: true,
        source: 'CORE_POLICY_ONLY',
        decision: 'BLOCK_WAIT_FOR_APPROVAL',
        reason: '[CORE_POLICY_SAFETY_FLOOR] Action requires Human Approval per Zoon Core Policy, even though Graph lacks an explicit Approval Node. Execution BLOCKED (Fail-Closed).',
      };
    }

    // Case 2: Core Policy does NOT require approval, Graph HAS approval node
    if (!corePolicy.coreRequiresApproval && hasGraphApprovalNode) {
      return {
        executionAllowed: false,
        approvalRequired: true,
        source: 'GRAPH_GATE_ONLY',
        decision: 'BLOCK_WAIT_FOR_APPROVAL',
        reason: '[GRAPH_APPROVAL_GATE] Action requires Human Approval as configured in the Workflow/Swarm graph.',
      };
    }

    // Case 3: Both Core Policy and Graph require approval
    if (corePolicy.coreRequiresApproval && hasGraphApprovalNode) {
      return {
        executionAllowed: false,
        approvalRequired: true,
        source: 'BOTH_CORE_AND_GRAPH',
        decision: 'BLOCK_WAIT_FOR_APPROVAL',
        reason: '[DUAL_APPROVAL_REQUIREMENT] Human Approval required by both Zoon Core Policy and Graph Gate.',
      };
    }

    // Case 4: Neither requires approval
    return {
      executionAllowed: true,
      approvalRequired: false,
      source: 'NONE',
      decision: 'PROCEED_DIRECT',
      reason: 'No HITL approval required by Core Policy or Graph topology.',
    };
  }
}
