/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-B Real Customer Runtime Field Test Suite
 * File Path: src/tests/phase7-p0/p0-10b-real-customer-field-runtime.test.ts
 *
 * DEFINITION OF DONE FOR P0.10-B AUDIT:
 *   1. Real Session / Identity Validation (Rejection of NIL UUID)
 *   2. Server-Derived Tenant Context & JWT Claims Verification
 *   3. RLS & Security Policy Checks (ALLOW / DENY)
 *   4. Procurement & Inventory Field Prompts Execution
 *   5. Deterministic Capability Resolution & Real Agent Binding Store Resolution
 *   6. Evidence Correlation Chain Validation
 *   7. Trace Privacy & Secrets Boundary Shielding
 *   8. Auditable Field Metric Logging & Persistent Audit Ledger Storage
 */

import { FieldPilotRunner, FieldUserSession } from '../../core/governance/field-pilot-runner';
import { fieldAuditLedgerStore } from '../../core/governance/field-audit-ledger';

describe('PHASE P0.10-B REAL CUSTOMER FIELD RUNTIME EXECUTION GATE', () => {
  const VALID_FIELD_SESSION: FieldUserSession = {
    user_id: 'usr_real_procurement_mgr_88102',
    tenant_id: 'tenant-customer-acme-prod-01',
    user_role: 'procurement_manager',
    org_id: 'org_acme_procurement',
    user_jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfcmVhbF9wcm9jdXJlbWVudF9tZ3JfODgxMDIiLCJ0ZW5hbnRfaWQiOiJ0ZW5hbnQtY3VzdG9tZXItYWNtZS1wcm9kLTAxIiwicm9sZSI6InByb2N1cmVtZW50X21hbmFnZXIiLCJpYXQiOjE3ODg1Njg2MDAsImV4cCI6MTc4ODU3MjIwMH0.mock_jwt_signature_verified'
  };

  it('P0.10-B-01: Rejects Unauthenticated or NIL UUID Requests (Security Gate)', async () => {
    const nilSession: FieldUserSession = {
      user_id: '00000000-0000-0000-0000-000000000000',
      tenant_id: 'tenant-customer-acme-prod-01',
      user_role: 'procurement_manager',
      org_id: 'org_acme_procurement',
    };

    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'أريد تحليل الموردين المتأخرين هذا الشهر',
      session: nilSession,
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe('DENIED');
    expect(result.llm_purpose).toBe('SECURITY_IDENTITY_VIOLATION');
    expect(result.business_result.error).toContain('NIL User Identity');
  });

  it('P0.10-B-02: Rejects Client Session Tenant when conflicting with JWT Claims (Security Gate)', async () => {
    const spoofedSession: FieldUserSession = {
      user_id: 'usr_real_procurement_mgr_88102',
      tenant_id: 'fake-tenant-spoofed-99',
      user_role: 'procurement_manager',
      org_id: 'org_acme_procurement',
      user_jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfcmVhbF9wcm9jdXJlbWVudF9tZ3JfODgxMDIiLCJ0ZW5hbnRfaWQiOiJ0ZW5hbnQtY3VzdG9tZXItYWNtZS1wcm9kLTAxIiwicm9sZSI6InByb2N1cmVtZW50X21hbmFnZXIiLCJpYXQiOjE3ODg1Njg2MDAsImV4cCI6MTc4ODU3MjIwMH0.mock_jwt_signature_verified'
    };

    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'أريد تحليل الموردين المتأخرين هذا الشهر',
      session: spoofedSession,
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe('DENIED');
    expect(result.business_result.error).toContain('SECURITY_TENANT_MISMATCH');
  });

  it('P0.10-B-03: Executes Real Clear Field Prompt through Fast Path with Evidence Artifact & Latency < 200ms', async () => {
    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
      session: VALID_FIELD_SESSION,
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('RESOLVED');
    expect(result.resolved_capability).toBe('procurement.supplier_delay_analysis');
    expect(result.fast_path_used).toBe(true);
    expect(result.llm_calls_count).toBe(0);
    expect(result.evidence_valid).toBe(true);
    expect(result.latency_ms).toBeLessThan(200);
    expect(result.field_audit_record.execution_result_status).toBe('SUCCESS_EVIDENCE_ATTACHED');
    expect(result.field_audit_record.jwt_claims_verified).toBe(true);

    // Verify Audit Persistence
    const savedRecord = await fieldAuditLedgerStore.getAuditRecordByCaseId(result.request_id);
    expect(savedRecord).toBeDefined();
    expect(savedRecord?.resolved_capability).toBe('procurement.supplier_delay_analysis');
  });

  it('P0.10-B-04: Handles Ambiguous Field Prompt with Advisory Trigger & Purpose Logging', async () => {
    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'شوف أمر الشراء والمورد والمخزن',
      session: VALID_FIELD_SESSION,
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe('AMBIGUOUS');
    expect(result.fast_path_used).toBe(false);
    expect(result.llm_calls_count).toBe(1);
    expect(result.llm_purpose).toBe('ADVISORY_CAPABILITY_MATCHING');
    expect(result.field_audit_record.resolution_status).toBe('AMBIGUOUS');
  });

  it('P0.10-B-05: Fail-Closed on Unsupported Field Actions (WhatsApp / Delete Request)', async () => {
    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'أرسل رسالة واتساب مباشرة للمورد',
      session: VALID_FIELD_SESSION,
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe('UNSUPPORTED');
    expect(result.fast_path_used).toBe(false);
    expect(result.llm_calls_count).toBe(0);
    expect(result.llm_purpose).toBe('FAIL_CLOSED_UNSUPPORTED');
  });

  it('P0.10-B-06: Verifies Trace Privacy Shield on Real Field Result (No Secrets / PII in Trace)', async () => {
    const result = await FieldPilotRunner.executeFieldRequest({
      prompt: 'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
      session: VALID_FIELD_SESSION,
    });

    const trace = result.view_role_trace;
    expect(trace.request_id).toBeDefined();
    expect(trace.secret_key).toBeUndefined();
    expect(trace.database_password).toBeUndefined();
    expect(trace.execution_outcome).toBe('RESOLVED');
  });
});
