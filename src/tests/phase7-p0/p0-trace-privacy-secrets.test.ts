/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.6 Trace Privacy & Phase P0.7 Secrets Boundary Suite
 * File Path: src/tests/phase7-p0/p0-trace-privacy-secrets.test.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.6: Trace Privacy — Shield Customer Raw Data & PII from Developer Diagnostics
 *   P0.7: Secrets Boundary — Zero Secrets in UI, Logs, Trace, or Client Code
 */

import {
  filterTraceByViewRole,
  redactSensitiveText,
  redactSensitiveObject,
  CredentialBroker,
  DecisionTracePayload
} from '../../core/governance/trace-privacy-engine';
import { CapabilityResolver } from '../../core/capability/capability-resolver';
import { auditLogger } from '../../lib/auditLogger';

describe('PHASE P0.6 TRACE PRIVACY & PHASE P0.7 SECRETS BOUNDARY TEST SUITE', () => {

  const sampleTrace: DecisionTracePayload = {
    request_id: 'req-9001',
    trace_id: 'tr-8002',
    tenant_id: 'tenant-alpha',
    user_prompt: 'أريد تحليل مبيعات المورد john.doe@example.com وهاتفه +966500000000',
    capability_id: 'procurement.supplier_delay_analysis',
    agent_id: 'agent-procure-1',
    binding_id: 'binding-101',
    policy_outcome: 'ALLOW',
    execution_outcome: 'SUCCESS',
    customer_raw_payload: { supplier_id: 'SUP-99', total_amount: 50000, secret_token: 'tok_live_secret_123' },
    customer_pii: { email: 'john.doe@example.com', phone: '+966500000000' },
    extension_diagnostics: {
      latency_ms: 120,
      status_code: 200,
      handler_version: '1.2.0',
    },
    secret_credentials_used: ['sec_live_sap_88391049281'],
  };

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.6: TRACE PRIVACY GOVERNANCE TESTS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.6-01: Business User View — Receives business summary & evidence, zero technical secrets or raw diagnostics', () => {
    const view = filterTraceByViewRole(sampleTrace, 'business_user');
    expect(view.request_id).toBe('req-9001');
    expect(view.execution_outcome).toBe('SUCCESS');
    expect(view.customer_raw_payload).toBeUndefined();
    expect(view.secret_credentials_used).toBeUndefined();
  });

  it('P0.6-02: Business Admin View — Receives execution & policy outcomes, zero connection secrets', () => {
    const view = filterTraceByViewRole(sampleTrace, 'business_admin');
    expect(view.request_id).toBe('req-9001');
    expect(view.policy_outcome).toBe('ALLOW');
    expect(view.binding_id).toBe('binding-101');
    expect(view.secret_credentials_used).toBeUndefined();
  });

  it('P0.6-03: Developer Privacy Shield — Developer View receives extension diagnostics ONLY; customer prompts & raw payload are redacted', () => {
    const view = filterTraceByViewRole(sampleTrace, 'developer');
    expect(view.extension_diagnostics).toBeDefined();
    expect(view.extension_diagnostics?.latency_ms).toBe(120);

    // Customer prompt and raw payload MUST be redacted for developer
    expect(view.user_prompt).toContain('[REDACTED_CUSTOMER_PROMPT]');
    expect(view.customer_raw_payload?.status).toContain('[REDACTED_CUSTOMER_DATA]');
    expect(view.customer_pii?.status).toContain('[REDACTED_PII]');
    expect(view.secret_credentials_used).toBeUndefined();
  });

  it('P0.6-04: Auto-Redaction Engine — Text and object sanitizers automatically redact Emails, Passwords & Tokens', () => {
    const textWithPii = 'Contact admin@client.com or call password=mySecretPassword123';
    const redactedText = redactSensitiveText(textWithPii);

    expect(redactedText).not.toContain('admin@client.com');
    expect(redactedText).not.toContain('mySecretPassword123');
    expect(redactedText).toContain('[REDACTED]');

    const objWithSecret = redactSensitiveObject({
      normalKey: 'public_value',
      user_password: 'secretPassword',
      api_token: 'bearer tok_123',
    });

    expect(objWithSecret.user_password).toBe('[REDACTED_SECRET]');
    expect(objWithSecret.api_token).toBe('[REDACTED_SECRET]');
    expect(objWithSecret.normalKey).toBe('public_value');
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.7: SECRETS BOUNDARY GATE TESTS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.7-01: Credential Broker — Server runtime can resolve credentials, client roles are DENIED with SECRETS_BOUNDARY_VIOLATION', () => {
    // 1. Client attempt -> DENIED
    const clientAttempt = CredentialBroker.getCredentialForConnector('connector:sap_erp', 'client_user');
    expect(clientAttempt.success).toBe(false);
    expect(clientAttempt.error).toContain('SECRETS_BOUNDARY_VIOLATION');

    // 2. Server runtime attempt -> ALLOWED
    const serverAttempt = CredentialBroker.getCredentialForConnector('connector:sap_erp', 'server_runtime');
    expect(serverAttempt.success).toBe(true);
    expect(serverAttempt.secretKey).toBeDefined();
  });

  it('P0.7-02: Public Business Services Shielding — Business Services catalog payload strictly shields handler_id and secret keys', () => {
    const publicServices = CapabilityResolver.getBusinessServicesView();
    expect(publicServices.length).toBeGreaterThan(0);
    for (const service of publicServices) {
      expect((service as any).handler_id).toBeUndefined();
      expect((service as any).secret_key).toBeUndefined();
      expect((service as any).api_token).toBeUndefined();
    }
  });

  it('P0.7-03: Log Sanitization Guard — Audit logger automatically redacts sensitive metadata and messages before logging', () => {
    const sensitiveLogMessage = 'Attempted login with password=SecretPassword99';
    const sensitiveMetadata = { user_email: 'user@test.com', secret_key: 'sk_live_99' };

    // Test Audit Logger internal message & data sanitization
    const sanitizedMsg = (auditLogger as any).sanitizeMessage(sensitiveLogMessage);
    const sanitizedMeta = (auditLogger as any).sanitizeData(sensitiveMetadata);

    expect(sanitizedMsg).not.toContain('SecretPassword99');
    expect(sanitizedMsg).toContain('[REDACTED]');
    expect(sanitizedMeta.secret_key).toBe('[REDACTED]');
  });

});
