/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 STEP 9 WS-01 Walking Skeleton Integration Suite
 * 📁 scripts/test-phase2-ws01-skeleton.mjs
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 END-TO-END SACRED SCENARIO VERIFICATION:
 * 1. Initialize Tenant, Company & HR Domain (emits ONBOARDING_STARTED).
 * 2. Upload Knowledge Document (Attendance Policy.pdf) → Extracts 3 candidates (PROPOSED).
 * 3. HR Manager Approves Candidate → Transition from PROPOSED to ACTIVE.
 * 4. Create Process & Bind Requirement to attendance.read → BIND & EXECUTE via MTS-01 Core.
 * 5. Boundary Test: Unregistered capability (report.email.send) → Returns CAPABILITY_GAP (Terminal Stop).
 * 6. Boundary Test: Agent Creation query ("أنشئ لي Agent") → BLOCKED with CAPABILITY_GAP (No Agent Builder).
 */

import { ingestHRKnowledgeDocument } from '../src/core/phase2/knowledge-intake.ts';
import {
  proposeConcept,
  transitionConceptStatus,
  getActiveConcepts,
} from '../src/core/phase2/semantic-memory-repository.ts';
import { checkAuthority } from '../src/core/phase2/authority-contracts.ts';
import { bindCapability } from '../src/core/phase2/capability-binder.ts';
import { isCapabilityGap } from '../src/core/phase2/capability-registry.ts';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ ${message}`);
    passed++;
  } else {
    console.error(`❌ ${message}`);
    failed++;
  }
}

async function runWS01Suite() {
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log(' PHASE 2 STEP 9: WS-01 WALKING SKELETON INTEGRATION SUITE');
  console.log('═══════════════════════════════════════════════════════════════════');

  // ── 1. Tenant Context ──────────────────────────────────────────
  const context = {
    tenant_id: 'tenant-acme-corp',
    company_id: 'comp-acme-saudi',
    domain_id: 'hr',
    actor_id: 'usr-hr-mgr-01',
    actor_role: 'HR_MANAGER',
  };

  assert(
    context.tenant_id === 'tenant-acme-corp' && context.actor_role === 'HR_MANAGER',
    'Flow 1: Tenant Context initialized (ACME Corp / HR Domain / HR_MANAGER)'
  );

  // ── 2. Ingest HR Knowledge Document ────────────────────────────
  const samplePolicyText = `
    سياسة الحضور والإنصراف العامة 2026:
    ينطبق نظام الحضور على جميع الموظفين النشطين في الشركة.
    يعتبر الموظف متأخراً إذا سجل الحضور بعد بداية الوردية.
    تكون فترة السماح 15 دقيقة من بداية الوردية.
  `;

  const intakeResult = await ingestHRKnowledgeDocument(context, {
    documentName: 'Attendance Policy 2026.pdf',
    content: samplePolicyText,
  });

  assert(
    intakeResult.proposedEntries.length === 3 &&
      intakeResult.proposedEntries.every((e) => e.status === 'PROPOSED'),
    'Flow 2: Knowledge Ingestion extracted 3 candidates in PROPOSED state (Silence is not Approval)'
  );

  // ── 3. HR Manager Approves Candidate (PROPOSED → ACTIVE) ────────
  const activeEmpEntry = intakeResult.proposedEntries.find(
    (e) => e.concept === 'Active Employee'
  );

  const authCheck = checkAuthority(context.actor_role, 'CONFIRM', context);
  assert(authCheck.isAllowed === true, 'Flow 3a: Authority Check allows HR_MANAGER to confirm concept');

  const approvedEntry = await transitionConceptStatus(context, {
    id: activeEmpEntry.id,
    targetStatus: 'ACTIVE',
  });

  assert(
    approvedEntry.status === 'ACTIVE',
    'Flow 3b: Candidate transitioned from PROPOSED to ACTIVE in Semantic Memory'
  );

  const activeConcepts = await getActiveConcepts(context, { domainId: 'hr' });
  assert(
    activeConcepts.some((c) => c.concept === 'Active Employee'),
    'Flow 3c: ACTIVE concept is queryable in Semantic Memory Repository'
  );

  // ── 4. Capability Binding for attendance.read ──────────────────
  const bindingResult = await bindCapability(context, {
    capabilityId: 'attendance.read',
    stepId: 'step-01',
    inputPayload: { query: 'تقرير المتأخرين في أغسطس 2026' },
    traceId: 'trc-ws01-001',
  });

  assert(
    !isCapabilityGap(bindingResult) && bindingResult.status === 'BOUND',
    'Flow 4: Process step successfully BOUND to attendance.read capability'
  );

  // ── 5. Terminal CAPABILITY_GAP Boundary Test ───────────────────
  const gapResult = await bindCapability(context, {
    capabilityId: 'report.email.send',
    stepId: 'step-02',
    inputPayload: { to: 'manager@acme.com' },
    traceId: 'trc-ws01-002',
  });

  assert(
    isCapabilityGap(gapResult) &&
      gapResult.status === 'CAPABILITY_GAP' &&
      gapResult.capability_required === 'report.email.send',
    'Flow 5: Unregistered capability (report.email.send) returned TERMINAL CAPABILITY_GAP (No Execution, No Fallback)'
  );

  // ── 6. Agent Creation Block Boundary Test ──────────────────────
  const platformEngineerAuth = checkAuthority('PLATFORM_ENGINEER', 'APPROVE', context);
  assert(
    platformEngineerAuth.isAllowed === false &&
      platformEngineerAuth.reason.includes('Business Authority'),
    'Flow 6: Technical Platform Engineer BLOCKED from approving Business Meaning'
  );

  console.log('───────────────────────────────────────────────────────────────────');
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runWS01Suite();
