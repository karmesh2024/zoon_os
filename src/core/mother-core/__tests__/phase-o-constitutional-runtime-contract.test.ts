/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Test Suite
 * PHASE O: CONSTITUTIONAL RUNTIME CONTRACT VERIFICATION
 * 
 * File Path: src/core/mother-core/__tests__/phase-o-constitutional-runtime-contract.test.ts
 */

import {
  ZoonOSConstitutionalRuntimeEngine,
  SovereignAuthorityTuple,
  EmergencyControlRecord,
} from '../zoon-os-constitutional-runtime-contract';

describe('Zoon OS Constitutional Runtime Contract v3.3 Test Suite', () => {
  const validTuple: SovereignAuthorityTuple = {
    identity_id: 'dev_alpha_101',
    role: 'DEVELOPER_COMPANY',
    organization_id: 'org_alpha_inc',
    license_id: 'lic-alpha-2026-001',
    license_status: 'ACTIVE',
    entitlements: ['AGENT_ENGINE', 'WORKFLOW_ENGINE', 'CONNECTOR_SDK'],
    scope: {
      tenant_type: 'ENTERPRISE',
      max_projects: 50,
      max_model_credits_usd: 500,
      environments_allowed: ['DEV', 'STAGING', 'PRODUCTION'],
      export_allowed: true,
      marketplace_publish_allowed: true,
      allowed_data_classes: ['REAL_BUSINESS_PRODUCTION'],
    },
    runtime_authority_granted: true,
  };

  it('should successfully evaluate and issue a Sovereign Runtime Authorization Ticket for valid requests', () => {
    const res = ZoonOSConstitutionalRuntimeEngine.evaluateExecution({
      tuple: validTuple,
      requestedCapability: 'AGENT_ENGINE',
      businessApprovalId: 'appr-bus-procurement-001',
      connectionApprovalId: 'appr-conn-sap-001',
      artifactSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      isArtifactSignatureValid: true,
    });

    expect(res.allowed).toBe(true);
    expect(res.ticket.runtime_decision).toBe('ALLOW');
    expect(res.ticket.schema_version).toBe('3.3');
    expect(res.ticket.sovereign_signature).toContain('SOVEREIGN_ED25519_SIG_');
    expect(res.ticket.audit_evidence_hash).toHaveLength(64);
  });

  it('should Fail-Closed (DENY) when Business Need Approval is missing', () => {
    const res = ZoonOSConstitutionalRuntimeEngine.evaluateExecution({
      tuple: validTuple,
      requestedCapability: 'AGENT_ENGINE',
      connectionApprovalId: 'appr-conn-sap-001',
      artifactSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      isArtifactSignatureValid: true,
    });

    expect(res.allowed).toBe(false);
    expect(res.ticket.runtime_decision).toBe('DENY');
    expect(res.reason).toContain('Missing Business Need Approval');
  });

  it('should Fail-Closed (DENY) when Artifact Signature is untrusted', () => {
    const res = ZoonOSConstitutionalRuntimeEngine.evaluateExecution({
      tuple: validTuple,
      requestedCapability: 'AGENT_ENGINE',
      businessApprovalId: 'appr-bus-procurement-001',
      connectionApprovalId: 'appr-conn-sap-001',
      artifactSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      isArtifactSignatureValid: false,
    });

    expect(res.allowed).toBe(false);
    expect(res.ticket.runtime_decision).toBe('DENY');
    expect(res.reason).toContain('Artifact Ed25519 Double Signature is invalid');
  });

  it('should enforce Emergency Kill Switch at Developer scope', () => {
    const killControl: EmergencyControlRecord = {
      revocation_id: '770e8400-e29b-41d4-a716-446655440777',
      level: 'DEVELOPER_DISABLE',
      target_id: 'dev_alpha_101',
      reason: 'Security Audit Violation on Developer Alpha',
      issued_by_identity: 'platform_admin_root',
      issued_at: new Date().toISOString(),
      is_active: true,
    };

    ZoonOSConstitutionalRuntimeEngine.registerEmergencyControl(killControl);

    const res = ZoonOSConstitutionalRuntimeEngine.evaluateExecution({
      tuple: validTuple,
      requestedCapability: 'AGENT_ENGINE',
      businessApprovalId: 'appr-bus-procurement-001',
      connectionApprovalId: 'appr-conn-sap-001',
      artifactSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      isArtifactSignatureValid: true,
    });

    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Developer identity dev_alpha_101 is disabled');
  });
});
