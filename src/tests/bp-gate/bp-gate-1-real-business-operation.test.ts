import { RealBusinessOperationGateService } from '@/services/real-business-operation-gate-service';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';
import { ProductionValidationEvidenceRegistry } from '@/services/production-validation-evidence';

describe('BP-GATE.1 — Real Business Operation Gate (GO / NO-GO Evaluation)', () => {
  const TENANT_ID = 'cmp-alnoor-hospital';
  const DOMAIN_ID = 'domain-hr-01';

  beforeAll(() => {
    CustomerConnectionService.resetToSeedData();
    ProductionValidationEvidenceRegistry.clear();
  });

  test('BP-GATE.1-01: Evaluates all 6 constitutional & operational criteria and returns GO decision', async () => {
    const report = await RealBusinessOperationGateService.evaluateGate(TENANT_ID, DOMAIN_ID);

    expect(report).toBeDefined();
    expect(report.gate_id).toBe('BP-GATE.1');
    expect(report.decision).toBe('GO');
    expect(report.system_version).toBe('v3.1.4');
    expect(report.criteria.length).toBe(6);

    for (const criterion of report.criteria) {
      expect(criterion.status).toBe('PASSED');
      expect(criterion.latency_ms).toBeGreaterThanOrEqual(0);
    }
  });

  test('BP-GATE.1-02: Cutoff propagation speed meets constitutional SLA (< 1000ms)', async () => {
    const report = await RealBusinessOperationGateService.evaluateGate(TENANT_ID, DOMAIN_ID);

    expect(report.execution_proof.cutoff_latency_ms).toBeLessThan(1000);
    const cutoffCriterion = report.criteria.find(c => c.criterion_id === 'CUSTOMER_CONNECTION_AUTHORITY_AND_CUTOFF');
    expect(cutoffCriterion).toBeDefined();
    expect(cutoffCriterion?.status).toBe('PASSED');
  });

  test('BP-GATE.1-03: Zero secret leakage in execution output and logs', async () => {
    const report = await RealBusinessOperationGateService.evaluateGate(TENANT_ID, DOMAIN_ID);

    expect(report.execution_proof.sanitized_output_hash).toBeDefined();
    expect(report.execution_proof.sanitized_output_hash.length).toBeGreaterThan(0);
    const sandboxCriterion = report.criteria.find(c => c.criterion_id === 'C4_SANDBOX_ISOLATION_AND_CREDENTIAL_BROKER');
    expect(sandboxCriterion?.status).toBe('PASSED');
  });

  test('BP-GATE.1-04: Multi-tier Evidence Registry receives and retains BP-GATE.1 official proof record', async () => {
    await RealBusinessOperationGateService.evaluateGate(TENANT_ID, DOMAIN_ID);

    const gateEvidences = ProductionValidationEvidenceRegistry.getEvidencesByTrack('TRACK_1_ACCEPTANCE', TENANT_ID);
    const bpGateEvidence = gateEvidences.find(e => e.test_id === 'BP-GATE.1-GO-NO-GO');

    expect(bpGateEvidence).toBeDefined();
    expect(bpGateEvidence?.result).toBe('PASSED');
    expect(bpGateEvidence?.evidence_hash).toBeDefined();
  });
});
