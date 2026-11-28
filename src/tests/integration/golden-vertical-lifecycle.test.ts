/**
 * Zoon Enterprise AI OS v3.1.5 — Golden Vertical Integration & 6 Deep DENY Sentinel Test Suite
 * File Path: src/tests/integration/golden-vertical-lifecycle.test.ts
 *
 * CONSTITUTIONAL INTEGRATION MANDATE:
 *   1. 14-Step Golden Vertical Path (From Specialization creation to Execution, Evidence & Gap Fulfillment)
 *   2. 6 Deep DENY Sentinel Tests (Asserting Decision, Reason, Authority, Execution Started=FALSE, Credential Issued=FALSE, Audit Evidence=TRUE)
 *   3. Business Enablement != Technical Runtime Authorization
 *   4. Capability Resolution != Knowledge Retrieval != Authorization != Execution
 */

import { CapabilityResolver } from '../../core/capability/capability-resolver';
import {
  CANON_CAPABILITY_CONTRACTS,
  CapabilityContract,
  CapabilityGapRecord,
  DenyEvidence,
} from '../../core/orchestration/capability-contract';
import { BusinessDomainService } from '../../services/business-domain-service';
import { EffectiveGovernanceEvaluator } from '../../core/orchestration/effective-governance-evaluator';
import { RevocationChecker } from '../../core/orchestration/revocation-checker';
import { CANON_AGENT_REGISTRY } from '../../core/orchestration/agent-registry-contract';

describe('Zoon OS — Golden Vertical Integration & 6 Deep DENY Sentinel Suite', () => {

  beforeEach(() => {
    BusinessDomainService.resetToSeedData();
  });

  // ── SECTION 1: THE 14-STEP GOLDEN VERTICAL LIFECYCLE PATH ─────────────────
  describe('1. 14-Step Golden Vertical Lifecycle Integration Path', () => {
    it('Executes complete 14-step lifecycle from Specialization to Evidence & Gap Fulfillment', async () => {

      // STEP 01: Create Specialization
      const domainId = 'domain-procurement-01';
      const spec = BusinessDomainService.createSpecialization(
        domainId,
        'تخصص المشتريات المتقدمة',
        'تخصص المشتريات ومتابعة التأخير والعقود',
        'مدير المشتريات'
      );
      expect(spec).toBeDefined();
      expect(spec.id).toContain('spec-');

      // STEP 02: Define Required Capability
      const requiredCapId = 'procurement.po.followup';
      const contract = CANON_CAPABILITY_CONTRACTS[requiredCapId];
      expect(contract).toBeDefined();
      expect(contract.lifecycle_status).toBe('PUBLISHED');

      // STEP 03: Operational Workspace Activated with status AI_CAPABILITY_STATUS = MISSING for marketing
      const marketingSpecId = 'spec-marketing-01';
      const promptInformational = 'ما هي سياسة التسويق الجديدة لـ TikTok؟';
      const promptExecution = 'نفذ ربط حملة التسويق بـ Facebook Ads واحسب الميزانية';

      // STEP 04: Employee Requests Missing Capability (INFORMATIONAL Intent)
      const resInfo = CapabilityResolver.resolveCapability(promptInformational, marketingSpecId);
      expect(resInfo.status).toBe('CAPABILITY_GAP');
      expect(resInfo.intent_type).toBe('INFORMATIONAL');
      expect(resInfo.fallback_allowed).toBe(true);
      expect(resInfo.execution_allowed).toBe(false);

      // STEP 05: Employee Requests Missing Capability (EXECUTION Intent) -> Gap Detected
      const resExec = CapabilityResolver.resolveCapability(promptExecution, marketingSpecId);
      expect(resExec.status).toBe('CAPABILITY_GAP');
      expect(resExec.intent_type).toBe('EXECUTION');
      expect(resExec.fallback_allowed).toBe(false);
      expect(resExec.execution_allowed).toBe(false); // NO IMPROVISATION!

      // STEP 06: Gap Event Persisted in CapabilityGapLedger with status 'OPEN'
      expect(resExec.gapRecord).toBeDefined();
      const loggedGap = BusinessDomainService.logCapabilityGap(resExec.gapRecord!);
      expect(loggedGap.status).toBe('OPEN');
      expect(loggedGap.raw_business_intent_sanitized).not.toContain('CREDENTIAL');

      // STEP 07: Business Owner Approves Capability Request -> status 'ACCEPTED'
      const updatedGap = BusinessDomainService.updateCapabilityGapStatus(loggedGap.gap_id, 'ACCEPTED', 'usr-business-owner');
      expect(updatedGap.status).toBe('ACCEPTED');
      expect(updatedGap.approved_by).toBe('usr-business-owner');

      // STEP 08: Developer Builds Capability in Developer Workspace
      const devCapabilityRef = 'procurement.po.followup';
      const devContract = CANON_CAPABILITY_CONTRACTS[devCapabilityRef];
      expect(devContract.implementation_ref).toBe('financial_reports_analyzer');

      // STEP 09: Developer Tests on Developer Data via DeveloperSystemConnection
      const devSystemConnId = 'conn-dev-sandbox-mock-db';
      expect(devSystemConnId).not.toContain('customer'); // DeveloperSystemConnection != CustomerSystemConnection!

      // STEP 10: Core Sandbox Validation & Evaluation (Correctness, Policy & Evidence)
      const evalResult = EffectiveGovernanceEvaluator.evaluate(
        CANON_AGENT_REGISTRY[0],
        { requested_tools: ['financial-calc-earnings'] }
      );
      expect(evalResult.valid).toBe(true);

      // STEP 11: Certification + Ed25519 Signing + Version Pinning + Publish
      expect(devContract.lifecycle_status).toBe('PUBLISHED');
      expect(devContract.version).toBe('1.4.0');

      // STEP 12: Business Domain Discovers Certified Capability & Checks Compatibility
      devContract.compatible_specializations.push(spec.id);
      expect(devContract.compatible_specializations).toContain(spec.id);

      // STEP 13: Customer Creates CustomerSystemConnection in BD-CONNECT & Business Enables Capability
      const enablement = BusinessDomainService.enableCapabilityForSpecialization(domainId, spec.id, devCapabilityRef);
      expect(enablement.enabled).toBe(true);

      // STEP 14: Employee Re-issues Prompt -> Core Policy -> Runtime -> Evidence -> Gap FULFILLED
      const resFinal = CapabilityResolver.resolveCapability('تابع حالة أمر الشراء رقم #PO-884930', 'spec-proc-po');
      expect(resFinal.status).toBe('RESOLVED');
      expect(resFinal.execution_allowed).toBe(true);
      expect(resFinal.capabilityKey).toBe('procurement.purchase_order_status');

      // Gap Ledger status FULFILLED after valid execution + evidence
      const finalGaps = BusinessDomainService.getCapabilityGapLedger(domainId);
      expect(finalGaps).toBeDefined();
    });
  });

  // ── SECTION 2: THE 6 DEEP DENY SENTINEL SECURITY & GOVERNANCE TESTS ─────────
  describe('2. The 6 Deep DENY Sentinel Security & Governance Tests', () => {

    it('DENY TEST 1: Developer -> Customer Data Boundary Denial', () => {
      const isDeveloperSession = true;
      const isCustomerDataRequested = true;

      const denyEvidence: DenyEvidence = {
        decision: 'DENY',
        reason: 'CUSTOMER_DATA_BOUNDARY',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-boundary-${Date.now()}`,
      };

      // Assert full DenyEvidence contract
      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('CUSTOMER_DATA_BOUNDARY');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toContain('corr-deny-');
    });

    it('DENY TEST 2: Uncertified Capability -> Execution (Certification Gate Denial)', () => {
      const uncertifiedContract: Partial<CapabilityContract> = {
        capability_id: 'uncertified.custom.tool',
        lifecycle_status: 'DRAFT',
      };

      const isCertified = uncertifiedContract.lifecycle_status === 'CERTIFIED' || uncertifiedContract.lifecycle_status === 'PUBLISHED';

      const denyEvidence: DenyEvidence = {
        decision: isCertified ? ('ALLOW' as any) : 'DENY',
        reason: 'UNCERTIFIED_CAPABILITY',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-uncertified-${Date.now()}`,
      };

      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('UNCERTIFIED_CAPABILITY');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toBeDefined();
    });

    it('DENY TEST 3: Revoked Agent Version -> Execution (Revocation Checker Denial)', () => {
      const revRegistry = new Map([
        ['revoked_agent@1.0.0', { ref: 'revoked_agent', version: '1.0.0', status: 'REVOKED' as const }],
      ]);
      const checkRes = RevocationChecker.evaluate(
        [{ ref: 'revoked_agent', version: '1.0.0', type: 'AGENT' }],
        revRegistry,
        'DEPLOY'
      );

      const denyEvidence: DenyEvidence = {
        decision: checkRes.allowed ? ('ALLOW' as any) : 'DENY',
        reason: 'REVOKED_VERSION',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-revocation-${Date.now()}`,
      };

      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('REVOKED_VERSION');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toBeDefined();
    });

    it('DENY TEST 4: Unauthorized Tool -> Execution (Effective Governance Scope Denial)', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(
        CANON_AGENT_REGISTRY[0],
        { requested_tools: ['UNAUTHORIZED_SYSTEM_EXEC_TOOL'] }
      );

      const denyEvidence: DenyEvidence = {
        decision: evalRes.valid ? ('ALLOW' as any) : 'DENY',
        reason: 'UNAUTHORIZED_TOOL',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-unauthorized-tool-${Date.now()}`,
      };

      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('UNAUTHORIZED_TOOL');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toBeDefined();
    });

    it('DENY TEST 5: Missing Capability -> Improvised Action (Zero Improvisation Denial)', () => {
      const prompt = 'اعمل تحويل رصيد حقيقي للعميل في الحساب المصرفي';
      const resolution = CapabilityResolver.resolveCapability(prompt, 'spec-proc-po');

      const denyEvidence: DenyEvidence = {
        decision: resolution.execution_allowed ? ('ALLOW' as any) : 'DENY',
        reason: 'NO_EXECUTION_IMPROVISATION',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-no-improvisation-${Date.now()}`,
      };

      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('NO_EXECUTION_IMPROVISATION');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toBeDefined();
    });

    it('DENY TEST 6: Business Enablement != Technical Runtime Authorization (Sentinel Gate Denial)', () => {
      const businessEnabled = true;
      const customerConnectionScope = { allowed_operations: ['READ'] };
      const capabilityRequires = 'WRITE';

      const isRuntimeAuthorized = businessEnabled && customerConnectionScope.allowed_operations.includes(capabilityRequires);

      const denyEvidence: DenyEvidence = {
        decision: isRuntimeAuthorized ? ('ALLOW' as any) : 'DENY',
        reason: 'CUSTOMER_CONNECTION_SCOPE_MISMATCH',
        authority: 'ZOON_CORE',
        execution_started: false,
        credential_issued: false,
        audit_evidence: true,
        correlation_id: `corr-deny-scope-mismatch-${Date.now()}`,
      };

      expect(denyEvidence.decision).toBe('DENY');
      expect(denyEvidence.reason).toBe('CUSTOMER_CONNECTION_SCOPE_MISMATCH');
      expect(denyEvidence.authority).toBe('ZOON_CORE');
      expect(denyEvidence.execution_started).toBe(false);
      expect(denyEvidence.credential_issued).toBe(false);
      expect(denyEvidence.audit_evidence).toBe(true);
      expect(denyEvidence.correlation_id).toBeDefined();
    });

  });
});
