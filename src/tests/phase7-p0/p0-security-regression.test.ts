/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.3-A Constitutional Negative Testing Suite
 * File Path: src/tests/phase7-p0/p0-security-regression.test.ts
 *
 * ARCHITECTURAL MANDATE:
 *   Constitutional Negative Tests (Runtime & Policy Boundaries)
 *   Rule: Everything not explicitly allowed -> DENY
 */

import { executeSovereignFunction } from '../../core/functions/orchestrator';
import { CapabilityResolver } from '../../core/capability/capability-resolver';
import { applyRoleGuardrails } from '../../core/ai-builder/schema-validator';
import { isToolAllowed } from '../../core/swarm/universal-agent-roles';

describe('PHASE P0.3-A CONSTITUTIONAL NEGATIVE TESTING SUITE', () => {

  // P0.3-01a: Forbidden Tool Gate DENY
  it('P0.3-01a: FORBIDDEN ROLE -> DENY — Invoking forbidden financial tool for general role is denied', async () => {
    const isAllowed = isToolAllowed('financial-fetcher', 'general', 'strict');
    expect(isAllowed).toBe(false);

    const result = await executeSovereignFunction('financial-fetcher', {
      action: 'summary',
      agentKey: 'general',
      securityLevel: 'strict',
    });

    expect(result.status).toBe('blocked');
    expect(result.error).toContain('PERMISSION_DENIED');
  });

  // P0.3-01b: Authorized Tool Gate ALLOW (Positive Pair to ensure Default Deny does NOT block authorized access)
  it('P0.3-01b: AUTHORIZED ROLE -> ALLOW — Tool policy allows financial-fetcher for data_fetcher role', () => {
    const isAllowed = isToolAllowed('financial-fetcher', 'data_fetcher', 'strict');
    expect(isAllowed).toBe(true);
  });

  // P0.3-02: Invalid Handler ID Rejection DENY
  it('P0.3-02: INVALID_HANDLER_ID — Executing tool with uncertified handler_id fails closed with explicit INVALID_HANDLER_ID', async () => {
    const result = await executeSovereignFunction('uncertified_tool_x9', {
      agentKey: 'analytical',
      securityLevel: 'standard',
    });

    expect(result.status).toBe('blocked');
    expect(result.code).toBe('INVALID_HANDLER_ID');
    expect(result.error).toContain('INVALID_HANDLER_ID');
  });

  // P0.3-03: Ambiguous Intent Gate DENY / Fail Closed
  it('P0.3-03: Ambiguous Intent Fail Closed — Vague prompt fails closed with NO_UNAMBIGUOUS_CAPABILITY', () => {
    const result = CapabilityResolver.resolveCapability('شوف موضوع المورد ده');
    expect(result.status).toBe('AMBIGUOUS');
    expect(result.code).toBe('NO_UNAMBIGUOUS_CAPABILITY');
    expect(result.clarificationRequired).toBe(true);
  });

  // P0.3-04: Unsupported Intent Gate DENY / Fail Closed
  it('P0.3-04: Unsupported Intent Fail Closed — Unregistered capability fails closed with NO_SUPPORTED_CAPABILITY', () => {
    const result = CapabilityResolver.resolveCapability('أرسل رسالة واتساب للعميل فجأة');
    expect(result.status).toBe('UNSUPPORTED');
    expect(result.code).toBe('NO_SUPPORTED_CAPABILITY');
  });

  // P0.3-05: Business UX Secrets Shielding
  it('P0.3-05: Secrets Boundary — getBusinessServicesView strictly shields handler_id and secret keys', () => {
    const services = CapabilityResolver.getBusinessServicesView();
    expect(services.length).toBeGreaterThan(0);
    for (const service of services) {
      expect((service as any).handler_id).toBeUndefined();
      expect((service as any).secret_key).toBeUndefined();
    }
  });

  // P0.3-06: Role Guardrails Stripping Gate
  it('P0.3-06: Role Guardrails Gate — Agent definition attempting to register forbidden tools has forbidden tools stripped', () => {
    const guardrailResult = applyRoleGuardrails('data_fetcher', ['web_search', 'get_real_data']);
    expect(guardrailResult.removedTools).toContain('web_search');
    expect(guardrailResult.sanitizedTools).not.toContain('web_search');
    expect(guardrailResult.sanitizedTools).toContain('get_real_data');
  });

});
