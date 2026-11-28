/**
 * Zoon OS — Single Source of Governance Constants (Constitutional Hardening)
 * 📁 src/core/orchestration/orchestration-limits.ts
 *
 * This file serves as the SINGLE SSOT for numeric ceilings, limits, and runtime timeouts.
 * Shared across:
 * - WorkflowGraphValidator
 * - SwarmGraphValidator
 * - Runtime Guards
 * - Simulation Engine
 * - Export Validation & Artifact Safety Scanner
 * - Test Suites & Evidence Generators
 *
 * Designed & verified against AWS Agentic AI Lens: AGENTPERF05, AGENTSEC04, AGENTSEC06.
 */

export const ORCHESTRATION_LIMITS = Object.freeze({
  // Graph Topology & Dynamic Ceilings (AGENTPERF05-BP01)
  MAX_WORKFLOW_DEPTH: 15,
  MAX_SWARM_FAN_OUT: 8,
  MAX_SWARM_ACTIVE_AGENTS: 8,
  MAX_DELEGATIONS: 25,
  MAX_ITERATIONS: 10,
  MAX_TOKEN_BUDGET: 100_000,
  MAX_CONTEXT_PAYLOAD_BYTES: 32 * 1024, // 32 KB
  MAX_SUB_SWARM_DEPTH: 1,

  // Runtime Timeouts & Fallback Ceilings (AGENTPERF05-BP02)
  MAX_WORKFLOW_RUNTIME_MS: 30 * 60 * 1000, // 30 minutes
  MAX_NODE_RUNTIME_MS: 5 * 60 * 1000,     // 5 minutes
  MAX_BRANCH_RUNTIME_MS: 10 * 60 * 1000,   // 10 minutes
  MAX_HANDOFF_RUNTIME_MS: 30 * 1000,       // 30 seconds
  MAX_SWARM_RUNTIME_MS: 15 * 60 * 1000,    // 15 minutes
  MAX_RETRY_ATTEMPTS: 3,
} as const);

export type OrchestrationLimits = typeof ORCHESTRATION_LIMITS;
