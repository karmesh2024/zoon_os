/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C3.5-PRE Capability Resolution Gate Acceptance Suite
 * File Path: src/tests/phase6-c3/c35-pre-capability-resolution.test.ts
 *
 * FULL ACCEPTANCE TESTS FOR C3.5-PRE:
 *   C3.5-PRE-01: LLM Advisory candidate generation.
 *   C3.5-PRE-02: Pure ResolvedCapability Contract generation (Zero AgentRuntimeBinding creation).
 *   C3.5-PRE-03: Deterministic RESOLVED outcome with resolutionReason & confidence.
 *   C3.5-PRE-04: UNSUPPORTED outcome (NO_SUPPORTED_CAPABILITY) for unsupported prompts.
 *   C3.5-PRE-05: Business Admin View shields handler_id & runtime internals.
 *   C3.5-PRE-06: Mandatory Ambiguous Intent Gate (NO_UNAMBIGUOUS_CAPABILITY / Fail Closed).
 */

import { CapabilityResolver } from '../../core/capability/capability-resolver';

describe('C3.5-PRE CAPABILITY RESOLUTION GATE ACCEPTANCE SUITE', () => {

  // C3.5-PRE-01: Candidate Generation (LLM Advisory Only)
  it('C3.5-PRE-01: LLM Advisory — Prompt generates candidate capability set without authority to execute', () => {
    const candidates = CapabilityResolver.generateCandidates('أريد تحليل تأخر الموردين');
    expect(candidates).toHaveLength(1);
    expect(candidates[0].capabilityKey).toBe('procurement.supplier_delay_analysis');
    expect(candidates[0].confidence).toBeGreaterThanOrEqual(0.90);
  });

  // C3.5-PRE-02: Pure ResolvedCapability Contract (No Binding Creation)
  it('C3.5-PRE-02: No Binding Overlap — Resolution produces ResolvedCapabilityContract only (does NOT create AgentRuntimeBinding)', () => {
    const result = CapabilityResolver.resolveCapability('متابعة حالة أوامر الشراء المفتوحة');
    expect(result.status).toBe('RESOLVED');
    expect(result.capabilityKey).toBe('procurement.purchase_order_status');

    // Verify it is a pure contract object and does NOT contain binding_id or execution status
    expect((result as any).binding_id).toBeUndefined();
    expect((result as any).execution_status).toBeUndefined();
  });

  // C3.5-PRE-03: Deterministic RESOLVED Outcome with Traceability & Reason
  it('C3.5-PRE-03: Deterministic RESOLVED — High confidence unambiguous request resolves to single capability with trace reason', () => {
    const result = CapabilityResolver.resolveCapability('فحص تجاوزات حدود الصلاحية المالية');

    expect(result.status).toBe('RESOLVED');
    expect(result.capabilityKey).toBe('procurement.approval_escalation_check');
    expect(result.businessServiceName).toBe('فحص تجاوزات حدود الصلاحية المالية');
    expect(result.resolutionReason).toContain('Domain=Procurement');
    expect(result.resolutionTrace.userPrompt).toBe('فحص تجاوزات حدود الصلاحية المالية');
    expect(result.resolutionTrace.selectedCapability).toBe('procurement.approval_escalation_check');
  });

  // C3.5-PRE-04: UNSUPPORTED Outcome (NO_SUPPORTED_CAPABILITY)
  it('C3.5-PRE-04: UNSUPPORTED Intent — Prompt for non-existent capability fails closed with NO_SUPPORTED_CAPABILITY', () => {
    const result = CapabilityResolver.resolveCapability('أرسل رسالة واتساب للعميل فجأة');

    expect(result.status).toBe('UNSUPPORTED');
    expect(result.code).toBe('NO_SUPPORTED_CAPABILITY');
    expect(result.resolutionTrace.selectedCapability).toBeNull();
  });

  // C3.5-PRE-05: Business Admin View Shields handler_id
  it('C3.5-PRE-05: Business Admin UX Boundary — getBusinessServicesView returns Arabic labels and strictly shields handler_id', () => {
    const services = CapabilityResolver.getBusinessServicesView();

    expect(services.length).toBeGreaterThan(0);
    for (const service of services) {
      expect(service.serviceName).toBeDefined();
      expect(typeof service.serviceName).toBe('string');

      // MUST NOT expose handler_id or runtime credentials
      expect((service as any).handler_id).toBeUndefined();
      expect((service as any).secret_key).toBeUndefined();
    }
  });

  // C3.5-PRE-06: Mandatory Ambiguous Intent Gate (NO_UNAMBIGUOUS_CAPABILITY)
  it('C3.5-PRE-06: Ambiguous Intent Gate — Vague prompts with multiple low-confidence candidates fail closed with NO_UNAMBIGUOUS_CAPABILITY', () => {
    const result = CapabilityResolver.resolveCapability('تابع الموضوع مع المورد بسرعة');

    expect(result.status).toBe('AMBIGUOUS');
    expect(result.code).toBe('NO_UNAMBIGUOUS_CAPABILITY');
    expect(result.clarificationRequired).toBe(true);
    expect(result.error).toContain('الطلب غير محدد بدقة كافية');
    expect(result.resolutionTrace.selectedCapability).toBeNull();
  });

});
