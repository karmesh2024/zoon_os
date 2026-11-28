/**
 * Zoon Enterprise OS — Phase M3.0 Trust Contract Freeze Test Suite
 *
 * Tests the 10 Constitutional Trust Contracts for Artifact Supply Chain:
 * 1. ArtifactIdentity
 * 2. ArtifactContent (Canonical definition)
 * 3. ArtifactProvenance
 * 4. ArtifactSignature (Authority = ZOON_CERTIFICATION_AUTHORITY)
 * 5. ArtifactCertification
 * 6. ArtifactRevocation
 * 7. ArtifactCompatibility
 * 8. ArtifactTrustDecision
 * 9. ArtifactDenyEvidence
 * 10. ZoonArtifactManifest
 * Plus: Strict rejection of prohibited customer credentials in artifacts.
 *
 * File Path: src/tests/mother-core/m3-trust-contracts.test.ts
 */

import {
  validateArtifactIdentity,
  validateArtifactContent,
  validateArtifactSignature,
  validateZoonArtifactManifest,
  detectProhibitedCustomerFields,
  ArtifactIdentitySchema,
  ArtifactProvenanceSchema,
  ArtifactCertificationSchema,
  ArtifactRevocationSchema,
  ArtifactCompatibilitySchema,
  ArtifactTrustDecisionSchema,
  ArtifactDenyEvidenceSchema,
  ArtifactIdentity,
  ArtifactContent,
  ArtifactProvenance,
  ArtifactCompatibility,
  ZoonArtifactManifest,
} from '@/core/mother-core/artifact-trust-contracts';

describe('Phase M3.0 — Trust Contract Freeze Test Suite', () => {
  const validIdentity: ArtifactIdentity = {
    artifact_id: 'urn:zoon:artifact:agent:lead-qualification-agent',
    version: '1.0.0',
    content_digest: 'a'.repeat(64), // Valid 64-char hex sha256
    artifact_type: 'AGENT',
    title: 'Lead Qualification Agent',
    description: 'Enterprise AI Agent for inbound B2B lead qualification',
  };

  const validContent: ArtifactContent = {
    agents: [
      {
        agent_id: 'agent_101',
        agent_name: 'Lead Classifier',
        agent_role: 'Classifier',
        system_prompt: 'You qualify leads based on BANT framework.',
        version: '1.0.0',
        tools: ['tool_crm_lookup'],
      },
    ],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [
      {
        tool_id: 'tool_crm_lookup',
        tool_name: 'CRM Search',
        parameters_schema: { query: 'string' },
      },
    ],
    policies: [],
    data_requirements: [
      {
        capability_urn: 'crm.leads.read',
        required_permissions: ['read'],
        is_optional: false,
      },
    ],
    dependencies: [],
  };

  const validProvenance: ArtifactProvenance = {
    builder_id: 'dev_alpha_101',
    project_id: 'proj_enterprise_01',
    build_id: '123e4567-e89b-12d3-a456-426614174000',
    built_at: new Date().toISOString(),
    builder_environment: 'ZOON_DEVELOPER_PLATFORM',
  };

  const validCompatibility: ArtifactCompatibility = {
    zoon_core_min_version: '3.0.0',
    supported_runtimes: ['NODE_V20', 'ZOON_DESKTOP_V1'],
  };

  it('Contract 1: should validate a valid ArtifactIdentity contract', () => {
    const res = validateArtifactIdentity(validIdentity);
    expect(res.success).toBe(true);
    expect(res.data?.artifact_id).toBe(validIdentity.artifact_id);
  });

  it('Contract 2: should validate valid ArtifactContent without customer bindings', () => {
    const res = validateArtifactContent(validContent);
    expect(res.success).toBe(true);
    expect(res.data?.agents.length).toBe(1);
    expect(res.data?.data_requirements[0].capability_urn).toBe('crm.leads.read');
  });

  it('Contract 2 (Security): should STRICTLY REJECT customer credentials embedded inside ArtifactContent', () => {
    const taintedContent = {
      ...validContent,
      agents: [
        {
          ...validContent.agents[0],
          // @ts-expecting runtime violation test
          customer_id: 'cust_secret_tenant_99',
          credential_ref: 'conn_ref_prod_aws',
        },
      ],
    };

    const violations = detectProhibitedCustomerFields(taintedContent);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations).toContain('agents[0].customer_id');
    expect(violations).toContain('agents[0].credential_ref');

    const res = validateArtifactContent(taintedContent);
    expect(res.success).toBe(false);
    expect(res.error).toContain('Prohibited customer credentials detected');
  });

  it('Contract 3: should validate ArtifactProvenance schema', () => {
    const res = ArtifactProvenanceSchema.safeParse(validProvenance);
    expect(res.success).toBe(true);
  });

  it('Contract 4: should validate ArtifactSignature with ZOON_CERTIFICATION_AUTHORITY', () => {
    const validSignature = {
      algorithm: 'Ed25519' as const,
      key_id: 'key_zoon_root_2026',
      signature: 'b'.repeat(128),
      signed_digest: 'a'.repeat(64),
      signed_at: new Date().toISOString(),
      signer_authority: 'ZOON_CERTIFICATION_AUTHORITY' as const,
    };

    const res = validateArtifactSignature(validSignature);
    expect(res.success).toBe(true);
  });

  it('Contract 4 (Authority Rule): should REJECT Developer identity as signer authority for Zoon Certification', () => {
    const invalidSignature = {
      algorithm: 'Ed25519',
      key_id: 'key_dev_101',
      signature: 'b'.repeat(128),
      signed_digest: 'a'.repeat(64),
      signed_at: new Date().toISOString(),
      signer_authority: 'DEVELOPER_SELF_SIGNED', // Invalid
    };

    const res = validateArtifactSignature(invalidSignature);
    expect(res.success).toBe(false);
  });

  it('Contract 5 & 6: should validate ArtifactCertification and ArtifactRevocation schemas', () => {
    const certRes = ArtifactCertificationSchema.safeParse({
      certification_id: '223e4567-e89b-12d3-a456-426614174000',
      artifact_id: validIdentity.artifact_id,
      version: '1.0.0',
      content_digest: 'a'.repeat(64),
      status: 'CERTIFIED',
      issued_at: new Date().toISOString(),
      checks_passed: ['DIGEST_VERIFIED', 'PROHIBITED_FIELDS_CHECK', 'NO_PII_LEAK'],
    });
    expect(certRes.success).toBe(true);

    const revRes = ArtifactRevocationSchema.safeParse({
      revocation_id: '323e4567-e89b-12d3-a456-426614174000',
      artifact_id: validIdentity.artifact_id,
      content_digest: 'a'.repeat(64),
      status: 'ACTIVE',
    });
    expect(revRes.success).toBe(true);
  });

  it('Contract 7: should validate ArtifactCompatibility schema', () => {
    const res = ArtifactCompatibilitySchema.safeParse(validCompatibility);
    expect(res.success).toBe(true);
  });

  it('Contract 8: should validate ArtifactTrustDecision schema', () => {
    const trustDecision = {
      decision: 'ALLOW' as const,
      authority: 'ZOON_MOTHER_CORE' as const,
      reason: 'Artifact signature verified, certified by Mother Core, and entitlement valid.',
      evaluated_at: new Date().toISOString(),
      checks: {
        signature_valid: true,
        digest_matches: true,
        certification_valid: true,
        not_revoked: true,
        customer_entitlement_valid: true,
        no_customer_credentials_leaked: true,
      },
    };

    const res = ArtifactTrustDecisionSchema.safeParse(trustDecision);
    expect(res.success).toBe(true);
  });

  it('Contract 9: should validate ArtifactDenyEvidence schema with strict zero-execution guarantees', () => {
    const denyEvidence = {
      decision: 'DENY' as const,
      reason: 'Signature verification failed or artifact digest tampered.',
      authority: 'ZOON_MOTHER_CORE' as const,
      execution_started: false as const,
      credential_issued: false as const,
      audit_evidence: true as const,
      evaluated_at: new Date().toISOString(),
      failed_check: 'DIGEST_MISMATCH',
    };

    const res = ArtifactDenyEvidenceSchema.safeParse(denyEvidence);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.execution_started).toBe(false);
      expect(res.data.credential_issued).toBe(false);
    }
  });

  it('Contract 10: should validate a complete ZoonArtifactManifest', () => {
    const manifest: ZoonArtifactManifest = {
      manifest_version: '3.0',
      identity: validIdentity,
      content: validContent,
      provenance: validProvenance,
      compatibility: validCompatibility,
    };

    const res = validateZoonArtifactManifest(manifest);
    expect(res.success).toBe(true);
  });

  it('Contract 10 (Security): should REJECT ZoonArtifactManifest if customer API keys or credentials exist', () => {
    const dirtyManifest = {
      manifest_version: '3.0',
      identity: validIdentity,
      content: {
        ...validContent,
        api_key: 'sk_live_1234567890', // Prohibited key
      },
      provenance: validProvenance,
      compatibility: validCompatibility,
    };

    const res = validateZoonArtifactManifest(dirtyManifest);
    expect(res.success).toBe(false);
    expect(res.error).toContain('Prohibited customer credentials detected');
  });
});
