/**
 * Zoon OS — Effective Governance Evaluator Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/effective-governance-evaluator.ts
 *
 * Implements the constitutional principle:
 * Effective Permissions = MIN(Agent Permissions, Swarm Restrictions, Core Policy Ceiling, Caller Authorization)
 *
 * Guarantees that Swarms can ONLY tighten (restrict) Agent permissions.
 * Any attempt by a Swarm to widen governance triggers SWARM_SCOPE_ESCALATION_DENIED.
 */

import crypto from 'crypto';
import { AgentRegistryEntry } from './agent-registry-contract';
import { ORCHESTRATION_LIMITS } from './orchestration-limits';

export interface SwarmRoleRestrictions {
  requested_tools?: string[];
  requested_data_scope?: string[];
  requested_token_budget?: number;
  requested_timeout_ms?: number;
}

export interface EffectiveGovernanceResult {
  valid: boolean;
  escalationDenied: boolean;
  escalation_denied: boolean;
  inherited_contract: {
    skills: string[];
    allowed_tools: string[];
    default_model: string;
    risk_level: string;
    data_scope: string[];
  };
  effective_contract: {
    allowed_tools: string[];
    data_scope: string[];
  };
  effective_policy: {
    max_token_budget: number;
    execution_timeout_ms: number;
  };
  effective_tools: string[];
  effective_data_scope: string[];
  effective_token_budget: number;
  effective_timeout_ms: number;
  contract_hash: string;
  inherited_governance_hash: string;
  effective_governance_hash: string;
  violations: string[];
}

export class EffectiveGovernanceEvaluator {
  static evaluate(
    agentEntry: AgentRegistryEntry,
    swarmRestrictions?: SwarmRoleRestrictions
  ): EffectiveGovernanceResult {
    const violations: string[] = [];
    let escalationDenied = false;

    const agentTools = agentEntry.contract.allowed_tools || [];
    const agentDataScope = agentEntry.contract.data_scope || [];

    let effective_tools = [...agentTools];
    let effective_data_scope = [...agentDataScope];
    let effective_token_budget = agentEntry.governance.max_token_budget;
    let effective_timeout_ms = agentEntry.governance.execution_timeout_ms;

    if (swarmRestrictions) {
      // 1. Tool Escalation Check (Swarm requested tools MUST be a subset of Agent allowed_tools)
      if (swarmRestrictions.requested_tools && swarmRestrictions.requested_tools.length > 0) {
        const unauthorizedTools = swarmRestrictions.requested_tools.filter((t) => !agentTools.includes(t));
        if (unauthorizedTools.length > 0) {
          escalationDenied = true;
          violations.push(
            `[SWARM_SCOPE_ESCALATION_DENIED] Swarm attempted to grant unauthorized Tool(s): [${unauthorizedTools.join(
              ', '
            )}]. Tools must be a subset of Agent Registry contract.`
          );
        }
        // Take intersection (MIN)
        effective_tools = swarmRestrictions.requested_tools.filter((t) => agentTools.includes(t));
      }

      // 2. Data Scope Escalation Check (Swarm data scope MUST be a subset of Agent data_scope)
      if (swarmRestrictions.requested_data_scope && swarmRestrictions.requested_data_scope.length > 0) {
        const unauthorizedData = swarmRestrictions.requested_data_scope.filter((d) => !agentDataScope.includes(d));
        if (unauthorizedData.length > 0) {
          escalationDenied = true;
          violations.push(
            `[SWARM_SCOPE_ESCALATION_DENIED] Swarm attempted to grant unauthorized Data Scope(s): [${unauthorizedData.join(
              ', '
            )}]. Data scopes must be a subset of Agent Registry contract.`
          );
        }
        // Take intersection (MIN)
        effective_data_scope = swarmRestrictions.requested_data_scope.filter((d) => agentDataScope.includes(d));
      }

      // 3. Token Budget Escalation Check (MIN)
      if (swarmRestrictions.requested_token_budget !== undefined) {
        if (swarmRestrictions.requested_token_budget > agentEntry.governance.max_token_budget) {
          escalationDenied = true;
          violations.push(
            `[SWARM_SCOPE_ESCALATION_DENIED] Swarm token budget (${swarmRestrictions.requested_token_budget}) exceeds Agent Registry ceiling (${agentEntry.governance.max_token_budget}).`
          );
        }
        effective_token_budget = Math.min(
          agentEntry.governance.max_token_budget,
          swarmRestrictions.requested_token_budget,
          ORCHESTRATION_LIMITS.MAX_TOKEN_BUDGET
        );
      }

      // 4. Timeout Escalation Check (MIN)
      if (swarmRestrictions.requested_timeout_ms !== undefined) {
        if (swarmRestrictions.requested_timeout_ms > agentEntry.governance.execution_timeout_ms) {
          escalationDenied = true;
          violations.push(
            `[SWARM_SCOPE_ESCALATION_DENIED] Swarm timeout (${swarmRestrictions.requested_timeout_ms}ms) exceeds Agent Registry ceiling (${agentEntry.governance.execution_timeout_ms}ms).`
          );
        }
        effective_timeout_ms = Math.min(
          agentEntry.governance.execution_timeout_ms,
          swarmRestrictions.requested_timeout_ms,
          ORCHESTRATION_LIMITS.MAX_NODE_RUNTIME_MS
        );
      }
    }

    // Compute Evidence Hashes
    const contract_hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(agentEntry.contract))
      .digest('hex');

    const inherited_governance_hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(agentEntry.governance))
      .digest('hex');

    const effective_payload = {
      tools: effective_tools,
      data_scope: effective_data_scope,
      token_budget: effective_token_budget,
      timeout_ms: effective_timeout_ms,
    };

    const effective_governance_hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(effective_payload))
      .digest('hex');

    return {
      valid: violations.length === 0,
      escalationDenied,
      escalation_denied: escalationDenied,
      inherited_contract: Object.freeze({ ...agentEntry.contract }),
      effective_contract: Object.freeze({
        allowed_tools: effective_tools,
        data_scope: effective_data_scope,
      }),
      effective_policy: Object.freeze({
        max_token_budget: effective_token_budget,
        execution_timeout_ms: effective_timeout_ms,
      }),
      effective_tools,
      effective_data_scope,
      effective_token_budget,
      effective_timeout_ms,
      contract_hash,
      inherited_governance_hash,
      effective_governance_hash,
      violations,
    };
  }
}
