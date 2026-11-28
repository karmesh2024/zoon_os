/**
 * Zoon Enterprise OS — Phase M3.1 Artifact Trust Engine Test Suite
 *
 * Tests:
 * 1. Deterministic Canonical Serialization & Digest Computation
 * 2. Certification Pipeline & Ed25519 Signing by ZOON_CERTIFICATION_AUTHORITY
 * 3. Zero Customer Credential Enforcement during Certification
 * 4. Runtime Trust Evaluation Engine (ALLOW & DENY Evidence with Zero Execution Guarantees)
 * 5. Security & Tamper Rejection (Tampered Digest, Revoked Artifact, License Failure)
 *
 * File Path: src/tests/mother-core/m3-trust-engine.test.ts
 */

import {
  ArtifactTrustEngine,
  serializeCanonicalJson,
} from '@/core/mother-core/artifact-trust-engine';
import {
  ZoonArtifactManifest,
  ArtifactIdentity,
  ArtifactContent,
  ArtifactProvenance,
  ArtifactCompatibility,
  ArtifactDenyEvidence,
} from '@/core/mother-core/artifact-trust-contracts';
import { RealCryptoEngine } from '@/core/security/real-crypto-engine';

describe('Phase M3.1 — Artifact Trust Engine & Policy Test Suite', () => {
  const validIdentity: ArtifactIdentity = {
    artifact_id: 'urn:zoon:artifact:agent:support-bot',
    version: '1.2.0',
    content_digest: '', // Will compute dynamically
    artifact_type: 'AGENT',
    title: 'Customer Support Bot',
    description: 'Enterprise L1/L2 Support Automation Agent',
  };

  const validContent: ArtifactContent = {
    agents: [
      {
        agent_id: 'agent_sup_01',
        agent_name: 'Support Resolver',
        agent_role: 'L1 Support Agent',
        system_prompt: 'Assist customer with order tracking.',
        version: '1.2.0',
        tools: ['tool_order_lookup'],
      },
    ],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [
      {
        tool_id: 'tool_order_lookup',
        tool_name: 'Order Lookup',
        parameters_schema: { order_id: 'string' },
      },
    ],
    policies: [],
    data_requirements: [
      {
        capability_urn: 'orders.read',
        required_permissions: ['read'],
        is_optional: false,
      },
    ],
    dependencies: [],
  };

  const validProvenance: ArtifactProvenance = {
    builder_id: 'dev_beta_202',
    project_id: 'proj_support_02',
    build_id: '550e8400-e29b-41d4-a716-446655440000',
    built_at: new Date().toISOString(),
    builder_environment: 'ZOON_DEVELOPER_PLATFORM',
  };

  const validCompatibility: ArtifactCompatibility = {
    zoon_core_min_version: '3.0.0',
    supported_runtimes: ['NODE_V20', 'ZOON_DESKTOP_V1'],
  };

  beforeAll(() => {
    RealCryptoEngine.generateEd25519KeyPair('root_ed25519_trust_key');
  });

  describe('1. Canonical JSON & Digest Engine', () => {
    it('should produce identical Canonical JSON regardless of property key insertion order', () => {
      const objA = { z: 1, a: 2, m: { b: 3, a: 4 } };
      const objB = { a: 2, m: { a: 4, b: 3 }, z: 1 };

      const jsonA = serializeCanonicalJson(objA);
      const jsonB = serializeCanonicalJson(objB);

      expect(jsonA).toBe(jsonB);
      expect(jsonA).toBe('{"a":2,"m":{"a":4,"b":3},"z":1}');
    });

    it('should compute identical SHA-256 canonical digest for identical content structures', () => {
      const digestA = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const digestB = ArtifactTrustEngine.computeCanonicalDigest({ ...validContent });

      expect(digestA).toHaveLength(64);
      expect(digestA).toBe(digestB);
      expect(ArtifactTrustEngine.verifyCanonicalDigest(validContent, digestA)).toBe(true);
    });
  });

  describe('2. Certification & Signing Pipeline', () => {
    it('should successfully certify a valid artifact manifest and attach Ed25519 signature under ZOON_CERTIFICATION_AUTHORITY', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(manifest);

      expect(certifiedManifest.certification).toBeDefined();
      expect(certifiedManifest.certification?.status).toBe('CERTIFIED');
      expect(certifiedManifest.certification?.content_digest).toBe(digest);
      expect(certifiedManifest.certification?.checks_passed).toContain('DIGEST_VERIFIED');
      expect(certifiedManifest.certification?.checks_passed).toContain('PROHIBITED_FIELDS_CHECK');

      expect(certifiedManifest.signature).toBeDefined();
      expect(certifiedManifest.signature?.algorithm).toBe('Ed25519');
      expect(certifiedManifest.signature?.signer_authority).toBe('ZOON_CERTIFICATION_AUTHORITY');
      expect(certifiedManifest.signature?.signed_digest).toBe(digest);
    });

    it('should REJECT certification if identity content_digest does not match computed content digest', async () => {
      const wrongDigest = 'f'.repeat(64);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: wrongDigest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      await expect(ArtifactTrustEngine.certifyArtifact(manifest)).rejects.toThrow(
        /ARTIFACT_CERTIFICATION_DIGEST_MISMATCH/
      );
    });

    it('should REJECT certification if prohibited customer credentials exist in payload', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const dirtyManifest: any = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: {
          ...validContent,
          db_password: 'super_secret_db_pass_123', // Violation
        },
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      await expect(ArtifactTrustEngine.certifyArtifact(dirtyManifest)).rejects.toThrow(
        /ARTIFACT_CERTIFICATION_SECURITY_VIOLATION/
      );
    });
  });

  describe('3. Runtime Trust Evaluation Engine (ALLOW & DENY Evidence)', () => {
    it('should return ALLOW decision when manifest is fully certified, verified, and entitlement is valid', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(manifest);

      const decision = ArtifactTrustEngine.evaluateArtifactTrust({
        manifest: certifiedManifest,
        customerEntitlement: {
          isValid: true,
          capabilityUrns: ['orders.read'],
        },
      });

      expect(decision.decision).toBe('ALLOW');
      expect(decision.authority).toBe('ZOON_MOTHER_CORE');
      if (decision.decision === 'ALLOW') {
        expect(decision.checks.signature_valid).toBe(true);
        expect(decision.checks.digest_matches).toBe(true);
        expect(decision.checks.certification_valid).toBe(true);
        expect(decision.checks.not_revoked).toBe(true);
        expect(decision.checks.no_customer_credentials_leaked).toBe(true);
        expect(decision.checks.customer_entitlement_valid).toBe(true);
      }
    });

    it('should return DENY evidence with ZERO EXECUTION guarantees if artifact payload is tampered after certification', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(manifest);

      // Tamper content post-certification
      const tamperedManifest: ZoonArtifactManifest = {
        ...certifiedManifest,
        content: {
          ...certifiedManifest.content,
          agents: [
            {
              ...certifiedManifest.content.agents[0],
              system_prompt: 'MALICIOUS_PROMPT_INJECTION',
            },
          ],
        },
      };

      const decision = ArtifactTrustEngine.evaluateArtifactTrust({
        manifest: tamperedManifest,
        customerEntitlement: { isValid: true },
      });

      expect(decision.decision).toBe('DENY');
      const deny = decision as ArtifactDenyEvidence;
      expect(deny.execution_started).toBe(false);
      expect(deny.credential_issued).toBe(false);
      expect(deny.audit_evidence).toBe(true);
      expect(deny.failed_check).toBe('DIGEST_MISMATCH');
      expect(deny.reason).toContain('INTEGRITY_FAILURE');
    });

    it('should return DENY evidence if artifact is REVOKED by Zoon Mother Core', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(manifest);

      const decision = ArtifactTrustEngine.evaluateArtifactTrust({
        manifest: certifiedManifest,
        isRevoked: true,
      });

      expect(decision.decision).toBe('DENY');
      const deny = decision as ArtifactDenyEvidence;
      expect(deny.execution_started).toBe(false);
      expect(deny.failed_check).toBe('ARTIFACT_REVOKED');
    });

    it('should return DENY evidence if customer license is missing required capability URNs', async () => {
      const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
      const manifest: ZoonArtifactManifest = {
        manifest_version: '3.0',
        identity: { ...validIdentity, content_digest: digest },
        content: validContent,
        provenance: validProvenance,
        compatibility: validCompatibility,
      };

      const certifiedManifest = await ArtifactTrustEngine.certifyArtifact(manifest);

      const decision = ArtifactTrustEngine.evaluateArtifactTrust({
        manifest: certifiedManifest,
        customerEntitlement: {
          isValid: true,
          capabilityUrns: ['unrelated.capability.read'], // Missing 'orders.read'
        },
      });

      expect(decision.decision).toBe('DENY');
      const deny = decision as ArtifactDenyEvidence;
      expect(deny.execution_started).toBe(false);
      expect(deny.failed_check).toBe('CUSTOMER_ENTITLEMENT_INVALID');
    });
  });
});
