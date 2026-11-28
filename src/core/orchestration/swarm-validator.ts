/**
 * Zoon OS — Swarm Graph Validator Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/swarm-validator.ts
 *
 * Standalone Core validator for Swarm Multi-Agent Collaboration graphs.
 * Validates Coordinator singleton limit, Result Node schema contracts,
 * NonConvergencePolicy, agent slot reference integrity, and resource ceilings.
 */

import { ORCHESTRATION_LIMITS } from './orchestration-limits';

export type NonConvergencePolicy = 'FAIL_SAFE' | 'RETURN_BEST_PARTIAL' | 'ESCALATE_HUMAN';

export interface ResultSchemaContract {
  result_schema_ref: string;
  result_schema_version: string;
  required_fields?: string[];
  max_payload_bytes?: number;
}

export interface SwarmRoleSlot {
  slot_id: string;
  role: string;
  agent_ref: string;
  agent_version: string;
  topology?: 'SEQUENTIAL' | 'PARALLEL' | 'FAN_OUT_FAN_IN' | 'CONDITIONAL';
  coordination?: 'SUPERVISOR' | 'CONSENSUS' | 'PEER_TO_PEER' | 'SWARM';
  transition?: 'HANDOFF';
}

export interface SwarmNode {
  id: string;
  type: 'coordinator' | 'agent' | 'agent_slot' | 'fan_out' | 'fan_in' | 'human_approval' | 'sub_swarm' | 'result' | string;
  label: string;
  config?: {
    agent_ref?: string;
    agent_version?: string;
    governance_ref?: string;
    result_schema_ref?: string;
    result_schema_version?: string;
    [key: string]: any;
  };
  [key: string]: any;
}

export interface SwarmEdge {
  id: string;
  from: string;
  to: string;
  pattern?: 'Sequential' | 'Conditional' | 'Handoff' | 'Parallel Branch' | 'Supervisor' | 'Consensus' | string;
  condition?: string;
  [key: string]: any;
}

export interface SwarmDefinition {
  id: string;
  name: string;
  version: string;
  description?: string;
  collaborationModel: 'SWARM' | 'SUPERVISOR_WORKER' | 'PEER_TO_PEER' | 'PIPELINE';
  nonConvergencePolicy: NonConvergencePolicy;
  graphNodes: SwarmNode[];
  graphEdges: SwarmEdge[];
  limits: {
    maxActiveAgents: number;
    maxFanOut: number;
    maxDelegations: number;
    maxIterations: number;
    subSwarmDepth: number;
    tokenBudget?: number;
    contextPayloadKb?: number;
  };
}

export interface SwarmValidationResult {
  valid: boolean;
  coordinatorCount: number;
  hasResultNode: boolean;
  resultSchemaValid: boolean;
  nonConvergencePolicyPass: boolean;
  errors: string[];
  warnings: string[];
}

export function validateSwarmGraph(swarm: SwarmDefinition): SwarmValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Validate Numeric Ceilings against ORCHESTRATION_LIMITS
  if (swarm.limits.maxActiveAgents > ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS) {
    errors.push(
      `[SWARM_CEILING_VIOLATION] maxActiveAgents (${swarm.limits.maxActiveAgents}) exceeds platform limit (${ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS}).`
    );
  }
  if (swarm.limits.maxFanOut > ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT) {
    errors.push(
      `[SWARM_CEILING_VIOLATION] maxFanOut (${swarm.limits.maxFanOut}) exceeds platform limit (${ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT}).`
    );
  }
  if (swarm.limits.maxDelegations > ORCHESTRATION_LIMITS.MAX_DELEGATIONS) {
    errors.push(
      `[SWARM_CEILING_VIOLATION] maxDelegations (${swarm.limits.maxDelegations}) exceeds platform limit (${ORCHESTRATION_LIMITS.MAX_DELEGATIONS}).`
    );
  }
  if (swarm.limits.maxIterations > ORCHESTRATION_LIMITS.MAX_ITERATIONS) {
    errors.push(
      `[SWARM_CEILING_VIOLATION] maxIterations (${swarm.limits.maxIterations}) exceeds platform limit (${ORCHESTRATION_LIMITS.MAX_ITERATIONS}).`
    );
  }
  if (swarm.limits.subSwarmDepth > ORCHESTRATION_LIMITS.MAX_SUB_SWARM_DEPTH) {
    errors.push(
      `[SWARM_CEILING_VIOLATION] subSwarmDepth (${swarm.limits.subSwarmDepth}) exceeds platform limit (${ORCHESTRATION_LIMITS.MAX_SUB_SWARM_DEPTH}).`
    );
  }

  // 2. Singleton Coordinator Constraint (Max = 1)
  const coordinatorNodes = swarm.graphNodes.filter((n) => n.type === 'coordinator');
  const coordinatorCount = coordinatorNodes.length;
  if (coordinatorCount > 1) {
    errors.push(`[SINGLETON_VIOLATION] Swarm contains ${coordinatorCount} Coordinator nodes. Maximum allowed is 1.`);
  }

  // 3. Result Node & Schema Contract Check
  const resultNodes = swarm.graphNodes.filter((n) => n.type === 'result');
  const hasResultNode = resultNodes.length > 0;
  let resultSchemaValid = false;

  if (!hasResultNode) {
    errors.push(`[RESULT_CONTRACT_VIOLATION] Swarm lacks a terminal Result node.`);
  } else {
    // Check output schema contract on result node
    const resNode = resultNodes[0];
    const schemaRef = resNode.config?.result_schema_ref;
    const schemaVer = resNode.config?.result_schema_version;

    if (!schemaRef || !schemaVer) {
      errors.push(`[RESULT_SCHEMA_UNRESOLVED] Result node ${resNode.id} lacks required result_schema_ref or result_schema_version.`);
    } else {
      resultSchemaValid = true;
    }
  }

  // 4. NonConvergencePolicy Validation
  const validPolicies: NonConvergencePolicy[] = ['FAIL_SAFE', 'RETURN_BEST_PARTIAL', 'ESCALATE_HUMAN'];
  const nonConvergencePolicyPass = validPolicies.includes(swarm.nonConvergencePolicy);

  if (!nonConvergencePolicyPass) {
    errors.push(`[NON_CONVERGENCE_UNRESOLVED] Swarm lacks a valid NonConvergencePolicy. Allowed values: ${validPolicies.join(', ')}`);
  }

  // 5. Version Pinning & Agent Reference Check (No customer bindings allowed in design time)
  swarm.graphNodes.forEach((node) => {
    if (node.type === 'agent' || node.type === 'agent_slot') {
      if (!node.config?.agent_ref || !node.config?.agent_version) {
        warnings.push(
          `[VERSION_PINNING_NOTICE] Node ${node.id} should specify explicit version-pinned references ('agent_ref' and 'agent_version').`
        );
      }
      if (node.config?.bound_agent_key || node.config?.customer_binding) {
        errors.push(
          `[DESIGN_TIME_BINDING_FORBIDDEN] Node ${node.id} contains runtime binding ('bound_agent_key' or 'customer_binding'). Templates must use agent_ref + agent_version.`
        );
      }
    }
  });

  return {
    valid: errors.length === 0,
    coordinatorCount,
    hasResultNode,
    resultSchemaValid,
    nonConvergencePolicyPass,
    errors,
    warnings,
  };
}

export { validateSwarmGraph as SwarmGraphValidator };

/**
 * Utility function to evaluate non-convergence execution output.
 * Ensures RETURN_BEST_PARTIAL yields execution_status = 'PARTIAL' and convergence = false.
 */
export function evaluateNonConvergenceResult(policy: NonConvergencePolicy, partialOutput?: any) {
  switch (policy) {
    case 'FAIL_SAFE':
      return {
        execution_status: 'FAILED_SAFE' as const,
        convergence: false,
        result: null,
        error: 'Swarm reached max iterations without convergence. Fail-safe triggered.',
      };
    case 'RETURN_BEST_PARTIAL':
      return {
        execution_status: 'PARTIAL' as const,
        convergence: false,
        result: partialOutput || null,
        warning: 'Swarm reached max iterations without convergence. Returning best partial result.',
      };
    case 'ESCALATE_HUMAN':
      return {
        execution_status: 'ESCALATED' as const,
        convergence: false,
        result: partialOutput || null,
        requiresHumanReview: true,
        notice: 'Swarm reached max iterations without convergence. Escalate to human operator.',
      };
  }
}
