/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Hard Code Matrix Loader
 * 📁 src/core/knowledge/hard-code-loader.ts
 * ═══════════════════════════════════════════════════════════════
 */

import {
  ROLE_TOOL_MATRIX,
  getCanonicalToolsForRole,
  requiresApprovalForRole,
  getMinThreshold,
} from '../swarm/role-tool-matrix';
import type { AgentRole } from '../swarm/universal-agent-roles';

export interface HardCodeMatrixInfo {
  tools: string[];
  requiresApproval: boolean;
  minThreshold: number;
  maxRecords: number;
  isUnknownRole: boolean;
}

export function getHardCodeMatrix(agentKey: string): HardCodeMatrixInfo {
  const role = agentKey as AgentRole;
  const boundary = ROLE_TOOL_MATRIX[role];

  if (!boundary) {
    // Fail-closed: دور غير معروف في الكود الصلب
    return {
      tools: [],
      requiresApproval: true,
      minThreshold: 0.95,
      maxRecords: 0,
      isUnknownRole: true,
    };
  }

  return {
    tools: getCanonicalToolsForRole(role),
    requiresApproval: requiresApprovalForRole(role),
    minThreshold: getMinThreshold(role),
    maxRecords: 30, // حد الاستعلامات الموحد للوكلاء
    isUnknownRole: false,
  };
}
