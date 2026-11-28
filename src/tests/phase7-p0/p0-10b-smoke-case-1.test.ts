/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-B Smoke Case 1 Execution Harness
 * File Path: src/tests/phase7-p0/p0-10b-smoke-case-1.test.ts
 */

import { FieldPilotRunner, FieldUserSession } from '../../core/governance/field-pilot-runner';
import { fieldAuditLedgerStore } from '../../core/governance/field-audit-ledger';

describe('PHASE P0.10-B SMOKE CASE 1 LIVE EXECUTION', () => {
  it('Executes Smoke Case 1 for Procurement Delay Analysis with Cryptographic HMAC JWT & Durable Audit Readback', async () => {
    const tenantId = 'tenant-customer-acme-prod-01';
    const userId = 'usr_real_procurement_mgr_88102';

    // Generate cryptographically signed HMAC-SHA256 JWT
    const cryptoJwtToken = FieldPilotRunner.createSignedJwtToken({
      sub: userId,
      tenant_id: tenantId,
      role: 'procurement_manager',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      iss: 'zoon-auth-server',
    });

    const authenticatedSession: FieldUserSession = {
      user_id: userId,
      tenant_id: tenantId,
      user_role: 'procurement_manager',
      org_id: 'org_acme_procurement',
      user_jwt: cryptoJwtToken,
    };

    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'اعرض الموردين المتأخرين هذا الشهر',
      session: authenticatedSession,
      request_id: 'req-smoke-case-001-jest',
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('RESOLVED');
    expect(result.resolved_capability).toBe('procurement.supplier_delay_analysis');
    expect(result.fast_path_used).toBe(true);
    expect(result.llm_calls_count).toBe(0);
    expect(result.evidence_valid).toBe(true);
    expect(result.local_resolution_latency_ms).toBeLessThan(100);
    expect(result.end_to_end_latency_ms).toBeLessThan(200);
    expect(result.field_audit_record.execution_result_status).toBe('SUCCESS_EVIDENCE_ATTACHED');
    expect(result.field_audit_record.jwt_claims_verified).toBe(true);

    // Independent Durable Read-back Verification
    const durableRecord = fieldAuditLedgerStore.verifyDurableReadback('req-smoke-case-001-jest');
    expect(durableRecord).not.toBeNull();
    expect(durableRecord?.resolved_capability).toBe('procurement.supplier_delay_analysis');
    expect(durableRecord?.jwt_claims_verified).toBe(true);
  });
});
