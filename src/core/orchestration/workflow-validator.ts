/**
 * Zoon OS — Workflow Graph Validator Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/workflow-validator.ts
 *
 * Standalone Core validator for Workflow execution graphs.
 * Evaluates topology, DFS cycle detection, depth ceilings, fan-out limits,
 * runtime timeouts, and AGENTSEC06 handoff contracts.
 */

import { ORCHESTRATION_LIMITS } from './orchestration-limits';

export interface WorkflowNode {
  id: string;
  type: string;
  label: string;
  config?: Record<string, any>;
  [key: string]: any;
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  condition?: string;
  type?: string;
  [key: string]: any;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: string;
  description?: string;
  graphNodes: WorkflowNode[];
  graphEdges: WorkflowEdge[];
  constraints: {
    maxDepth: number;
    maxFanOut: number;
    maxDelegations?: number;
    maxRuntimeMs?: number;
  };
}

export interface WorkflowValidationResult {
  valid: boolean;
  cyclesFound: string[][];
  maxDepthReached: number;
  maxFanOutReached: number;
  errors: string[];
  warnings: string[];
  policyEquivalencePass: boolean;
}

export function validateWorkflowGraph(wf: WorkflowDefinition): WorkflowValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let maxDepthReached = 0;
  let maxFanOutReached = 0;

  // 1. Platform Ceilings Check against ORCHESTRATION_LIMITS
  if (wf.constraints.maxDepth > ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH) {
    errors.push(
      `[PLATFORM_CEILING_VIOLATION] Max Depth (${wf.constraints.maxDepth}) exceeds Platform Limit (${ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH}).`
    );
  }
  if (wf.constraints.maxFanOut > ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT) {
    errors.push(
      `[PLATFORM_CEILING_VIOLATION] Max Fan-Out (${wf.constraints.maxFanOut}) exceeds Platform Limit (${ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT}).`
    );
  }
  if (wf.constraints.maxRuntimeMs && wf.constraints.maxRuntimeMs > ORCHESTRATION_LIMITS.MAX_WORKFLOW_RUNTIME_MS) {
    errors.push(
      `[PLATFORM_CEILING_VIOLATION] Max Runtime (${wf.constraints.maxRuntimeMs}ms) exceeds Platform Ceiling (${ORCHESTRATION_LIMITS.MAX_WORKFLOW_RUNTIME_MS}ms).`
    );
  }

  // 2. Build Adjacency Map
  const adjMap = new Map<string, string[]>();
  wf.graphEdges.forEach((e) => {
    if (!adjMap.has(e.from)) adjMap.set(e.from, []);
    adjMap.get(e.from)!.push(e.to);
  });

  // Calculate Max Fan-Out
  adjMap.forEach((targets) => {
    if (targets.length > maxFanOutReached) {
      maxFanOutReached = targets.length;
    }
  });

  // 3. DFS Cycle Detection (Always Enabled)
  const cyclesFound: string[][] = [];
  const visited = new Set<string>();
  const recStack = new Set<string>();

  function dfsCycle(nodeId: string, path: string[]) {
    visited.add(nodeId);
    recStack.add(nodeId);
    path.push(nodeId);

    const neighbors = adjMap.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        dfsCycle(neighbor, [...path]);
      } else if (recStack.has(neighbor)) {
        const cycleStartIndex = path.indexOf(neighbor);
        const cyclePath = [...path.slice(cycleStartIndex), neighbor];
        cyclesFound.push(cyclePath);
      }
    }

    recStack.delete(nodeId);
  }

  wf.graphNodes.forEach((node) => {
    if (!visited.has(node.id)) {
      dfsCycle(node.id, []);
    }
  });

  if (cyclesFound.length > 0) {
    errors.push(
      `[CYCLE_DETECTED] Graph contains ${cyclesFound.length} illegal cycle(s): ${cyclesFound
        .map((c) => c.join(' -> '))
        .join(' | ')}`
    );
  }

  // 4. Calculate Max Graph Depth (BFS from Start nodes)
  const inDegree = new Map<string, number>();
  wf.graphNodes.forEach((n) => inDegree.set(n.id, 0));
  wf.graphEdges.forEach((e) => {
    inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
  });

  const rootNodes = wf.graphNodes.filter((n) => (inDegree.get(n.id) || 0) === 0).map((n) => n.id);

  function getDepth(nodeId: string, currentDepth: number, visitedSet: Set<string>): number {
    if (visitedSet.has(nodeId)) return currentDepth;
    visitedSet.add(nodeId);

    const neighbors = adjMap.get(nodeId) || [];
    if (neighbors.length === 0) return currentDepth;

    let maxChildDepth = currentDepth;
    for (const neighbor of neighbors) {
      const d = getDepth(neighbor, currentDepth + 1, new Set(visitedSet));
      if (d > maxChildDepth) maxChildDepth = d;
    }
    return maxChildDepth;
  }

  rootNodes.forEach((rootId) => {
    const d = getDepth(rootId, 1, new Set());
    if (d > maxDepthReached) maxDepthReached = d;
  });

  if (maxDepthReached > ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH) {
    errors.push(`[DEPTH_EXCEEDED] Topology depth (${maxDepthReached}) exceeds allowed ceiling (${ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH}).`);
  }

  // 5. AGENTSEC06 Handoff Contract Validation
  wf.graphEdges.forEach((edge) => {
    if (edge.type === 'Handoff' || edge.condition?.includes('handoff')) {
      const sourceNode = wf.graphNodes.find((n) => n.id === edge.from);
      const targetNode = wf.graphNodes.find((n) => n.id === edge.to);

      if (sourceNode && targetNode) {
        if (!sourceNode.config?.agent_ref && sourceNode.type === 'Agent') {
          warnings.push(`[HANDOFF_WARN] Edge ${edge.id}: Source Agent ${sourceNode.id} lacks pinned agent_ref.`);
        }
      }
    }
  });

  return {
    valid: errors.length === 0,
    cyclesFound,
    maxDepthReached,
    maxFanOutReached,
    errors,
    warnings,
    policyEquivalencePass: errors.length === 0,
  };
}
