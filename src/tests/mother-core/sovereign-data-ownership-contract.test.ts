/**
 * Unit Tests for Gate 1 (E0 Sovereign Data Constitution & Zero-PII Boundary Guard)
 * Path: src/tests/mother-core/sovereign-data-ownership-contract.test.ts
 */

import {
  assertZeroPIIBoundary,
  validateDomainOwnershipBoundary,
  SovereignDataConstitution,
} from '../../core/mother-core/sovereign-data-ownership-contract';

describe('Gate 1 — E0 Sovereign Data Constitution & Ownership Guard', () => {
  test('1. Canonical Rules matrix check', () => {
    expect(SovereignDataConstitution.CANONICAL_RULES.length).toBeGreaterThan(0);
    const mcRule = SovereignDataConstitution.CANONICAL_RULES.find(
      (r) => r.domain === 'MOTHER_CORE_SOVEREIGN'
    );
    expect(mcRule?.owner).toBe('ZOON_MOTHER_CORE');
  });

  test('2. assertZeroPIIBoundary accepts valid Mother Core sovereign records', () => {
    const validSovereignRecord = {
      license_id: '123e4567-e89b-12d3-a456-426614174000',
      developer_id: 'dev_alpha_101',
      plan_tier: 'PROFESSIONAL',
      license_status: 'ACTIVE',
      content_sha256: 'a'.repeat(64),
      ed25519_signature: 'ed25519_sig_valid_dev_license',
      issued_at: new Date().toISOString(),
    };

    const res = assertZeroPIIBoundary(validSovereignRecord);
    expect(res.allowed).toBe(true);
    expect(res.detectedForbiddenKeys).toBeUndefined();
  });

  test('3. assertZeroPIIBoundary rejects operational PII records (Purchase Orders, ERP Data)', () => {
    const forbiddenRecord = {
      license_id: '123e4567-e89b-12d3-a456-426614174000',
      developer_id: 'dev_alpha_101',
      purchase_orders: [
        { po_number: 'PO-2026-992', po_amount: 150000, vendor_name: 'Acme Corp' },
      ],
      customer_password: 'raw_secret_password',
    };

    const res = assertZeroPIIBoundary(forbiddenRecord);
    expect(res.allowed).toBe(false);
    expect(res.violationReason).toContain('CONSTITUTIONAL_VIOLATION [E0]');
    expect(res.detectedForbiddenKeys).toContain('purchase_orders');
    expect(res.detectedForbiddenKeys).toContain('customer_password');
  });

  test('4. assertZeroPIIBoundary detects nested forbidden operational keys', () => {
    const nestedForbiddenRecord = {
      artifact_id: 'pkg-101',
      metadata: {
        payload_preview: {
          employee_salary: 50000,
          chat_content: 'أمر شراء خاص بمورد الحواسيب',
        },
      },
    };

    const res = assertZeroPIIBoundary(nestedForbiddenRecord);
    expect(res.allowed).toBe(false);
    expect(res.detectedForbiddenKeys).toContain('metadata.payload_preview.employee_salary');
    expect(res.detectedForbiddenKeys).toContain('metadata.payload_preview.chat_content');
  });

  test('5. validateDomainOwnershipBoundary enforces store boundaries', () => {
    // Valid Mother Core Sovereign record in Mother Core store
    const res1 = validateDomainOwnershipBoundary('MOTHER_CORE_SOVEREIGN', 'mother_core_sovereign_store');
    expect(res1.allowed).toBe(true);

    // Rejected: Customer Operational domain in Mother Core store
    const res2 = validateDomainOwnershipBoundary('CUSTOMER_OPERATIONAL', 'mother_core_sovereign_store');
    expect(res2.allowed).toBe(false);
    expect(res2.reason).toContain('CONSTITUTIONAL_DENIED [E0]');

    // Rejected: Developer Workspace domain in Mother Core store
    const res3 = validateDomainOwnershipBoundary('DEVELOPER_WORKSPACE', 'mother_core_sovereign_store');
    expect(res3.allowed).toBe(false);
    expect(res3.reason).toContain('BOUNDARY_DENIED');
  });
});
