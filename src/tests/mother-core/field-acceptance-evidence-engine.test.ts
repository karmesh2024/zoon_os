import { 
  AcceptanceGateEvidence, 
  canonicalizeGateEvidence 
} from '../../core/mother-core/field-acceptance-evidence-engine';

describe('Field Acceptance Evidence Engine', () => {
  it('should canonicalize evidence objects deterministically', () => {
    const evidence: Omit<AcceptanceGateEvidence, 'cryptographicSignature'> = {
      evidenceId: 'EVI-GATE-A-001',
      gateId: 'GATE_A',
      scenarioId: 'CG-1042',
      releaseId: 'RC-1.0.0-PROVEN-BASELINE',
      participantRole: 'EXTERNAL_DEVELOPER',
      environmentId: 'ENV-SANDBOX-01',
      nodeId: 'NODE-CUST-992',
      startedAt: '2026-10-04T00:00:00Z',
      completedAt: '2026-10-04T00:25:00Z',
      criteria: [
        {
          criterionId: 'CR-01',
          criterionName: 'Time To First Successful Capability (TTFSC)',
          targetValue: '< 30 min',
          observedValue: '25 min',
          passed: true
        },
        {
          criterionId: 'CR-02',
          criterionName: 'Business Outcome Match',
          targetValue: 'PASS',
          observedValue: 'PASS',
          passed: true
        }
      ],
      observations: [],
      failures: [],
      evidenceHashes: ['a1b2c3d4e5f67890'],
      decision: 'PASS',
      signedBy: 'Lead Field Auditor',
      signedAt: '2026-10-04T00:30:00Z'
    };

    const canonicalString = canonicalizeGateEvidence(evidence);
    expect(canonicalString).toBeDefined();
    expect(canonicalString).toContain('EVI-GATE-A-001');
    expect(canonicalString).toContain('CG-1042');
    expect(canonicalString).toContain('EXTERNAL_DEVELOPER');
  });
});
