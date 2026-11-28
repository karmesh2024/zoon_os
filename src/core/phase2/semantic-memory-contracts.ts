/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Semantic Memory Contracts & State Machine
 * 📁 src/core/phase2/semantic-memory-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN CONTRACT — 8 Semantic Memory States
 *
 * STATE TRANSITION TABLE:
 * ┌──────────────┬──────────────────────────────┬────────────────────────────────┬───────┐
 * │ الحالة       │ يدخل منها                    │ يخرج إلى                       │ WS-01 │
 * ├──────────────┼──────────────────────────────┼────────────────────────────────┼───────┤
 * │ PROPOSED     │ ingestion / user input       │ ACTIVE / REJECTED              │ نعم   │
 * │ ACTIVE       │ approved evidence            │ STALE / SUPERSEDED             │ نعم   │
 * │ REJECTED     │ review / authority           │ — (نهائية)                     │ نعم   │
 * │ STALE        │ schema drift / policy change │ PROPOSED / ACTIVE              │ نعم   │
 * │ UNDER_REVIEW │ PROPOSED (High Impact)       │ APPROVED / REJECTED / CONFLICTED│ لاحقاً│
 * │ APPROVED     │ authority review             │ ACTIVE                         │ لاحقاً│
 * │ SUPERSEDED   │ version change / new def     │ — (نهائية)                     │ لاحقاً│
 * │ CONFLICTED   │ contradiction detection      │ UNDER_REVIEW / REJECTED        │ لاحقاً│
 * └──────────────┴──────────────────────────────┴────────────────────────────────┴───────┘
 *
 * TERMINAL STATES: REJECTED, SUPERSEDED
 */

import { BusinessRole, TenantContext } from './tenant-contracts';

/** الحالات الثماني المعتمدة صراحةً في العقد المجمد */
export type SemanticMemoryStatus =
  | 'PROPOSED'     // ← WS-01
  | 'ACTIVE'       // ← WS-01
  | 'REJECTED'     // ← WS-01 (Terminal)
  | 'STALE'        // ← WS-01
  | 'UNDER_REVIEW' // ← Post-WS-01
  | 'APPROVED'     // ← Post-WS-01
  | 'SUPERSEDED'   // ← Post-WS-01 (Terminal)
  | 'CONFLICTED';  // ← Post-WS-01

export interface SemanticMemoryEntry {
  id: string;
  tenant_id: string; // FK إلزامي
  company_id: string; // FK إلزامي
  domain_id: string;  // FK إلزامي

  concept: string;
  definition: string;
  source: string;
  authority: BusinessRole;
  evidence: string[]; // MinimalEvidence IDs

  version: number;
  status: SemanticMemoryStatus;

  effective_date: string;
  superseded_by?: string;

  owner_id: string;
  created_at: string;
  updated_at: string;
}

/** سجل التعارض (Conflict Record) — مجمد في العقد */
export interface SemanticConflict {
  id: string;
  tenant_id: string;
  concept: string;
  source_a_id: string;
  source_b_id: string;
  detected_at: string;
  resolution_status: 'PENDING' | 'RESOLVED' | 'ESCALATED';
  resolved_by?: string;
  resolution_note?: string;
}

/** مصفوفة الانتقالات المسموحة لكل حالة */
export const SEMANTIC_STATE_TRANSITIONS: Record<
  SemanticMemoryStatus,
  SemanticMemoryStatus[]
> = {
  PROPOSED: ['ACTIVE', 'REJECTED', 'UNDER_REVIEW'],
  ACTIVE: ['STALE', 'SUPERSEDED'],
  REJECTED: [], // حالة نهائية — لا خروج
  STALE: ['PROPOSED', 'ACTIVE'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CONFLICTED'],
  APPROVED: ['ACTIVE'],
  SUPERSEDED: [], // حالة نهائية — لا خروج
  CONFLICTED: ['UNDER_REVIEW', 'REJECTED'],
};

/** التحقق من إمكانية الانتقال من حالة إلى حالة بناءً على الجدول المعتمد */
export function isValidSemanticTransition(
  from: SemanticMemoryStatus,
  to: SemanticMemoryStatus
): boolean {
  return SEMANTIC_STATE_TRANSITIONS[from].includes(to);
}
