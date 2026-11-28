/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Patch / Diff Contracts
 * 📁 src/core/phase2/patch-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN CONTRACT — Patch & Diff Governance
 *
 * INVARIANT:
 * طلب التعديل بالنص الطبيعي لا يعدل Production مباشرة.
 * المسار:
 *   Natural Language Change → Proposed Patch → Diff → Impact → Validation → Approval → New Version
 */

export interface ProcessDiff {
  field_path: string;
  old_value: unknown;
  new_value: unknown;
  change_type: 'ADD' | 'MODIFY' | 'REMOVE';
}

export interface PatchImpact {
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  affected_steps: string[];
  revalidation_required: boolean;
  approval_required: boolean;
}

export interface ProcessPatch {
  patch_id: string;
  process_id: string;
  tenant_id: string;

  proposed_by: string;
  natural_language_change: string;

  diff: ProcessDiff[];
  impact_analysis: PatchImpact;

  validation_status: 'PENDING' | 'PASS' | 'FAIL';
  governance_status: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';

  new_version?: number;
  created_at: string;
}
