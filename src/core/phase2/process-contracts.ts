/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Business Process Contracts
 * 📁 src/core/phase2/process-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN CONTRACT — Business Process & Business Step
 *
 * CONCEPTUAL SEPARATION:
 *   Business Process = يصف "ماذا تريد المؤسسة أن يحدث"
 *   Execution IR     = يصف "كيف ينفذ Core الجزء المسموح به تقنياً"
 *
 * RULES:
 * 1. BusinessStep لا يحوي: agent_id, tool_id, sql — أبداً.
 * 2. ليس كل Business Step يتحول إلى IR Node.
 * 3. Business UI لا يرى كائنات Agent Graph.
 */

import { CapabilityId } from './capability-contracts';

export type ProcessStatus =
  | 'DRAFT'
  | 'VALIDATING'
  | 'APPROVAL_REQUIRED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'STALE'
  | 'SUPERSEDED'
  | 'REJECTED';

export type BusinessStepType =
  | 'DATA_OPERATION'
  | 'BUSINESS_RULE'
  | 'PRESENTATION'
  | 'EXTERNAL_ACTION'
  | 'CONTROL';

export interface ProcessTrigger {
  type: 'MANUAL' | 'SCHEDULED' | 'EVENT';
  cron_expression?: string;
  event_name?: string;
}

export interface ProcessOutcome {
  type: string;
  format?: 'TABLE' | 'SUMMARY' | 'NOTIFICATION';
}

export interface BusinessStep {
  id: string;
  type: BusinessStepType;
  description_ar: string;
  capability_requirement?: CapabilityId;
  business_rule?: string;
  // محظور صراحةً: agent_id, tool_id, sql
}

export interface BusinessProcess {
  id: string;
  tenant_id: string; // FK إلزامي
  company_id: string; // FK إلزامي
  domain_id: string;  // FK إلزامي

  version: number;
  status: ProcessStatus;

  owner_id: string;
  trigger: ProcessTrigger;
  steps: BusinessStep[];
  expected_outcome: ProcessOutcome;

  created_at: string;
  updated_at: string;
}
