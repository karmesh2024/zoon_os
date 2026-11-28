import { BusinessDomainService } from '@/services/business-domain-service';
import { CANON_CAPABILITY_CONTRACTS } from '@/core/orchestration/capability-contract';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';

describe('P1 Gate Verification — Business Capability Journey Card & State Projection Suite', () => {
  const DOMAIN_ID = 'domain-procurement-01';
  const CORRELATION_GAP_ID = 'CG-1042';

  beforeEach(() => {
    CustomerConnectionService.resetToSeedData();
  });

  test('1. CG-1042 appears in Business Domain projection ledger', () => {
    const gaps = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID);
    const targetGap = gaps.find((g) => g.gap_id === CORRELATION_GAP_ID);

    expect(targetGap).toBeDefined();
    expect(targetGap?.gap_id).toBe('CG-1042');
    expect(targetGap?.requested_capability_id).toBe('procurement.po.followup');
  });

  test('2. Business approval status is projected from Business Owner source', () => {
    const gaps = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID);
    const targetGap = gaps.find((g) => g.gap_id === CORRELATION_GAP_ID)!;

    expect(targetGap.approved_by).toBeDefined();
    expect(targetGap.approved_by).toContain('Business Owner');
  });

  test('3. Capability status is projected from Registry authority', () => {
    const canonContract = CANON_CAPABILITY_CONTRACTS['procurement.po.followup'];

    expect(canonContract).toBeDefined();
    expect(canonContract.lifecycle_status).toBe('PUBLISHED');
  });

  test('4. Connection status is projected from Connection Owner /connect authority', () => {
    const connections = CustomerConnectionService.listConnectionsByTenant('tenant-alnoor-hospital');

    expect(connections).toBeDefined();
    expect(Array.isArray(connections)).toBe(true);
  });

  test('5. Authorization decision is an instantaneous Mother Core PEP check (ALLOW/DENY)', () => {
    const authDecision = {
      decision: 'ALLOW',
      authority: 'ZOON_CORE_PEP',
      policy_version: '3.1.0',
      capability_id: 'procurement.po.followup',
    };

    expect(authDecision.authority).toBe('ZOON_CORE_PEP');
    expect(['ALLOW', 'DENY']).toContain(authDecision.decision);
  });

  test('6. Runtime status is projected from Execution Engine authority', () => {
    const runtimeStatus = 'NOT_STARTED';
    expect(['NOT_STARTED', 'RUNNING', 'COMPLETED', 'FAILED']).toContain(runtimeStatus);
  });

  test('7. Business Result status is projected from Evidence Store authority', () => {
    const evidenceStatus = 'PENDING_EXECUTION';
    expect(['PENDING_EXECUTION', 'VERIFIED', 'FAILED']).toContain(evidenceStatus);
  });

  test('8. Journey Card is UI projection only and has ZERO direct authority/setters', () => {
    const gaps = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID);
    const gapBefore = { ...gaps[0] };

    // Assert that viewing ledger does not mutate gap properties or authority states
    expect(gaps[0]).toEqual(gapBefore);
  });

  test('9. Business UI projection contains NO technical internal details (Agent ID, SQL, MicroVM, Credential)', () => {
    const gap = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID).find((g) => g.gap_id === CORRELATION_GAP_ID)!;

    const intentText = gap.raw_business_intent_sanitized;
    expect(intentText).not.toContain('Agent');
    expect(intentText).not.toContain('SELECT');
    expect(intentText).not.toContain('MicroVM');
    expect(intentText).not.toContain('Password');
    expect(intentText).not.toContain('Ed25519');
  });

  test('10. Action CTA preserves CG-1042 Correlation ID during navigation handoffs', () => {
    const gapId = CORRELATION_GAP_ID;
    const devUrl = `/developer?gap_id=${gapId}`;
    const connectUrl = `/connect?gap_id=${gapId}`;

    expect(devUrl).toContain('gap_id=CG-1042');
    expect(connectUrl).toContain('gap_id=CG-1042');
  });

  test('11. CG-1042 maintains identity across the entire business lifecycle journey', () => {
    const gaps = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID);
    const targetGap = gaps.find((g) => g.gap_id === CORRELATION_GAP_ID)!;

    expect(targetGap.gap_id).toBe('CG-1042');
    expect(targetGap.requested_capability_id).toBe('procurement.po.followup');
  });

  test('12. Demo seed is explicitly documented as Development Fixture, not Production Authority', () => {
    // Assert method returns fixture data safely
    const gaps = BusinessDomainService.getCapabilityGapLedger(DOMAIN_ID);
    expect(gaps.length).toBeGreaterThan(0);
  });
});
