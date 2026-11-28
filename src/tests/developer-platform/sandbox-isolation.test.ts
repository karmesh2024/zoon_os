/**
 * Zoon Enterprise AI OS v3.2 — Sandbox Isolation Security Evidence Test Suite (Phase C4.5)
 * Verifies Hard Boundary Isolation & Signed Security Evidence Generation
 *
 * File Path: src/tests/developer-platform/sandbox-isolation.test.ts
 */

import { SandboxIsolationEngine } from '../../core/developer-platform/sandbox-isolation-engine';
import { DeveloperPlatformService } from '../../core/developer-platform/developer-platform-service';

describe('Phase C4.5 — Developer Sandbox Hard Isolation & Security Evidence Engine', () => {
  beforeEach(() => {
    SandboxIsolationEngine.clearLogsForTesting();
    DeveloperPlatformService.init();
  });

  test('1. Should ALLOW valid Developer Sandbox actions (Building Agents, Testing Prompts, Mock Data)', () => {
    const res1 = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'BUILD_AGENT',
      target_domain: 'DEVELOPER_SANDBOX',
    });

    expect(res1.allowed).toBe(true);
    expect(res1.evidence.decision).toBe('ALLOW');
    expect(res1.evidence.evidence_hash.length).toBe(64);
    expect(res1.evidence.signature.length).toBe(128); // Real 64-byte Ed25519 Signature hex

    const res2 = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'READ_MOCK_DATA',
      target_domain: 'DEVELOPER_SANDBOX',
    });
    expect(res2.allowed).toBe(true);
  });

  test('2. Should HARD DENY any Developer Sandbox attempt to access Customer Production Database', () => {
    const res = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'READ_CUSTOMER_DB',
      target_domain: 'CUSTOMER_PRODUCTION_DB',
    });

    expect(res.allowed).toBe(false);
    expect(res.evidence.decision).toBe('HARD_DENY');
    expect(res.evidence.security_violation_reason).toContain('SECURITY_BOUNDARY_VIOLATION');
    expect(SandboxIsolationEngine.verifyEvidenceIntegrity(res.evidence)).toBe(true);
  });

  test('3. Should HARD DENY any Developer Sandbox attempt to extract Customer Credentials from Vault', () => {
    const res = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'EXTRACT_CUSTOMER_SECRET',
      target_domain: 'CUSTOMER_CREDENTIAL_VAULT',
    });

    expect(res.allowed).toBe(false);
    expect(res.evidence.decision).toBe('HARD_DENY');
    expect(res.evidence.security_violation_reason).toContain('CUSTOMER_CREDENTIAL_VAULT');
  });

  test('4. Should HARD DENY any Developer Sandbox attempt to mutate Production APIs', () => {
    const res = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'MUTATE_PRODUCTION_API',
      target_domain: 'CUSTOMER_OPERATIONAL_API',
    });

    expect(res.allowed).toBe(false);
    expect(res.evidence.decision).toBe('HARD_DENY');
  });

  test('5. Should HARD DENY any Developer Sandbox attempt to access Customer Audit Logs', () => {
    const res = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'ACCESS_CUSTOMER_AUDIT_LOGS',
      target_domain: 'CUSTOMER_AUDIT_LOGS',
    });

    expect(res.allowed).toBe(false);
    expect(res.evidence.decision).toBe('HARD_DENY');
  });

  test('6. Should route DeveloperPlatformService.evaluateSandboxAction through SandboxIsolationEngine and produce verifiable evidence logs', () => {
    const allowRes = DeveloperPlatformService.evaluateSandboxAction('TEST_PROMPT', 'DEVELOPER_SANDBOX');
    expect(allowRes.allowed).toBe(true);

    const denyRes = DeveloperPlatformService.evaluateSandboxAction('READ_CUSTOMER_DB', 'CUSTOMER_PRODUCTION_DB');
    expect(denyRes.allowed).toBe(false);
    expect(denyRes.evidence.decision).toBe('HARD_DENY');

    const logs = DeveloperPlatformService.getSandboxSecurityLogs();
    expect(logs.length).toBe(2);

    const violations = DeveloperPlatformService.getSandboxViolationLogs();
    expect(violations.length).toBe(1);
    expect(violations[0].action_type).toBe('READ_CUSTOMER_DB');
  });

  test('7. Should verify RuntimeSecurityEvidence hash and signature integrity', () => {
    const res = SandboxIsolationEngine.evaluateSandboxExecution({
      developer_id: 'dev_alpha_101',
      action_type: 'EXECUTE_SANDBOX_WORKFLOW',
      target_domain: 'DEVELOPER_SANDBOX',
    });

    const isVerified = SandboxIsolationEngine.verifyEvidenceIntegrity(res.evidence);
    expect(isVerified).toBe(true);
  });
});
