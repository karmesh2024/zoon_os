/**
 * Zoon Enterprise AI OS v3.2 — Phase C4.7-I Artifact Lifecycle Governance Proof
 * Verification Test Suite for the 10-Stage Artifact State Machine & Cryptographic Provenance
 *
 * File Path: src/tests/security/c47i-artifact-lifecycle.test.ts
 */

import {
  ArtifactLifecycleGovernanceEngine,
  GovernedArtifactRecord,
} from '../../core/developer-platform/artifact-lifecycle-governance';
import { RealCryptoEngine } from '../../core/security/real-crypto-engine';

describe('Zoon OS Phase C4.7-I — Artifact Lifecycle Governance Proof', () => {
  beforeEach(() => {
    ArtifactLifecycleGovernanceEngine.resetStore();
  });

  test('FULL 10-STAGE LIFECYCLE: Happy path state transitions through all 10 stages', () => {
    // 1. DRAFT
    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: 'prod_financial_agent',
      developer_id: 'dev_acme_corp',
      developer_license_id: 'lic_dev_acme',
      version: '1.0.0',
      capabilities: ['workspace.use', 'agent.build'],
      content_data: 'console.log("Zoon Artifact Core V1");',
    });
    expect(draft.current_state).toBe('DRAFT');

    // 2. VALIDATED
    const valRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'VALIDATED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_acme_corp',
    });
    expect(valRes.success).toBe(true);
    expect(valRes.record?.current_state).toBe('VALIDATED');

    // 3. SIGNED (by Developer)
    const devKp = RealCryptoEngine.generateEd25519KeyPair('dev_acme_ed25519_key');
    const signRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'SIGNED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_acme_corp',
      developer_key_pair: devKp,
    });
    expect(signRes.success).toBe(true);
    expect(signRes.record?.current_state).toBe('SIGNED');
    expect(signRes.record?.developer_signature).toBeDefined();

    // 4. PUBLISHED (by Mother Core Certification)
    const pubRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'PUBLISHED',
      caller_type: 'MOTHER_CORE',
      caller_id: 'mother_core_sovereign',
    });
    expect(pubRes.success).toBe(true);
    expect(pubRes.record?.current_state).toBe('PUBLISHED');
    expect(pubRes.record?.mother_core_cert).toBeDefined();

    // 5. INSTALLED (by Customer)
    const instRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'INSTALLED',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_bank_corp',
    });
    expect(instRes.success).toBe(true);
    expect(instRes.record?.current_state).toBe('INSTALLED');

    // 6. ACTIVATED (by Customer)
    const actRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'ACTIVATED',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_bank_corp',
    });
    expect(actRes.success).toBe(true);
    expect(actRes.record?.current_state).toBe('ACTIVATED');

    // 7. RUNNING (Runtime Engine)
    const runRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'RUNNING',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_bank_corp',
    });
    expect(runRes.success).toBe(true);
    expect(runRes.record?.current_state).toBe('RUNNING');

    // 8. SUSPENDED (Paused by Customer Admin)
    const suspRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'SUSPENDED',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_bank_corp',
      reason: 'Scheduled Maintenance Window',
    });
    expect(suspRes.success).toBe(true);
    expect(suspRes.record?.current_state).toBe('SUSPENDED');

    // Resume back to RUNNING
    const resumeRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'RUNNING',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_bank_corp',
    });
    expect(resumeRes.success).toBe(true);
    expect(resumeRes.record?.current_state).toBe('RUNNING');

    // 9. REVOKED (Sovereign Revocation Order)
    const revRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'REVOKED',
      caller_type: 'MOTHER_CORE',
      caller_id: 'mother_core_sovereign',
      reason: 'CVE-2026-9910 Vulnerability Discovered',
    });
    expect(revRes.success).toBe(true);
    expect(revRes.record?.current_state).toBe('REVOKED');

    // 10. RETIRED (Archived Terminal State)
    const retRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'RETIRED',
      caller_type: 'MOTHER_CORE',
      caller_id: 'mother_core_sovereign',
    });
    expect(retRes.success).toBe(true);
    expect(retRes.record?.current_state).toBe('RETIRED');
  });

  test('DEVELOPER PUBLISH DENIAL: Developer plane cannot publish artifact without Mother Core certification', () => {
    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: 'prod_bypassing_agent',
      developer_id: 'dev_hacker',
      developer_license_id: 'lic_dev_hacker',
      version: '1.0.0',
      content_data: 'untrusted_code();',
    });

    // Move to VALIDATED then SIGNED
    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'VALIDATED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_hacker',
    });

    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'SIGNED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_hacker',
    });

    // Developer attempts to transition SIGNED -> PUBLISHED directly!
    const pubRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'PUBLISHED',
      caller_type: 'DEVELOPER', // DEVELOPER CALLER
      caller_id: 'dev_hacker',
    });

    expect(pubRes.success).toBe(false);
    expect(pubRes.error).toContain('UNAUTHORIZED_DEVELOPER_PUBLISH_ATTEMPT');
  });

  test('PROVENANCE VERIFICATION: Validates SHA-256 hashes, Developer Ed25519 signature, and Mother Core Cert', () => {
    const devKp = RealCryptoEngine.generateEd25519KeyPair('dev_provenance_key');

    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: 'prod_secured_workflow',
      developer_id: 'dev_trusted',
      developer_license_id: 'lic_trusted',
      version: '2.4.0',
      content_data: 'export const run = () => "SECURE";',
    });

    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'VALIDATED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_trusted',
    });

    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'SIGNED',
      caller_type: 'DEVELOPER',
      caller_id: 'dev_trusted',
      developer_key_pair: devKp,
    });

    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'PUBLISHED',
      caller_type: 'MOTHER_CORE',
      caller_id: 'mother_core_sovereign',
    });

    const publishedRecord = ArtifactLifecycleGovernanceEngine.getArtifact(draft.artifact_id)!;

    const provenance = ArtifactLifecycleGovernanceEngine.verifyArtifactProvenance(publishedRecord);

    expect(provenance.isValid).toBe(true);
    expect(provenance.developerSignatureVerified).toBe(true);
    expect(provenance.motherCoreCertVerified).toBe(true);
    expect(provenance.errors).toHaveLength(0);
  });

  test('TERMINAL STATE ENFORCEMENT: Cannot transition REVOKED artifact back into RUNNING state', () => {
    const draft = ArtifactLifecycleGovernanceEngine.createArtifactDraft({
      product_id: 'prod_malicious_agent',
      developer_id: 'dev_rogue',
      developer_license_id: 'lic_rogue',
      version: '1.0.0',
      content_data: 'bad_logic();',
    });

    // Revoke directly by Mother Core
    ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'REVOKED',
      caller_type: 'MOTHER_CORE',
      caller_id: 'mother_core_sovereign',
      reason: 'Malicious payload detected',
    });

    // Rogue user attempts to transition REVOKED -> RUNNING
    const runRes = ArtifactLifecycleGovernanceEngine.transitionState({
      artifact_id: draft.artifact_id,
      target_state: 'RUNNING',
      caller_type: 'CUSTOMER',
      caller_id: 'customer_victim',
    });

    expect(runRes.success).toBe(false);
    expect(runRes.error).toContain('INVALID_TRANSITION');
    expect(runRes.error).toContain('is REVOKED');
  });
});
