/**
 * Zoon Enterprise OS — Phase M3.2 Distribution & Customer Installation Admission Test Suite
 *
 * Tests:
 * 1. Distribution Packaging of Certified Manifests & Package Integrity Verification
 * 2. Mother Core Sovereign Artifact Registry Publishing & Lifecycle Management
 * 3. Dynamic Revocation Boundary Enforcement
 * 4. Customer Tenant Admission Gate & Installation Engine (ALLOW vs DENY Evidence & InstallationAdmissionDecision)
 *
 * File Path: src/tests/mother-core/m3-distribution-registry.test.ts
 */

import {
  ArtifactDistributionPackageEngine,
  MotherCoreArtifactRegistryService,
  CustomerArtifactInstallationEngine,
} from '@/core/mother-core/artifact-distribution-package';
import { ArtifactTrustEngine } from '@/core/mother-core/artifact-trust-engine';
import {
  ZoonArtifactManifest,
  ArtifactIdentity,
  ArtifactContent,
  ArtifactProvenance,
  ArtifactCompatibility,
  ArtifactDenyEvidence,
} from '@/core/mother-core/artifact-trust-contracts';
import { RealCryptoEngine } from '@/core/security/real-crypto-engine';
import { MotherCoreSovereignStore } from '@/core/mother-core/sovereign-repository-service';

describe('Phase M3.2 — Distribution Package, Registry & Customer Admission Test Suite', () => {
  const TEST_PUBLISHER_ID = 'dev_company_alpha_01';
  const TEST_CUSTOMER_TENANT_ID = 'cust_tenant_enterprise_99';

  const validIdentity: ArtifactIdentity = {
    artifact_id: 'urn:zoon:artifact:agent:sales-qualifier',
    version: '2.0.0',
    content_digest: '',
    artifact_type: 'AGENT',
    title: 'Enterprise Sales Qualifier',
    description: 'Autonomous Lead Classification & CRM Integration Agent',
  };

  const validContent: ArtifactContent = {
    agents: [
      {
        agent_id: 'agent_sales_01',
        agent_name: 'Lead Classifier',
        agent_role: 'Sales Qualifier',
        system_prompt: 'Qualify enterprise B2B prospects.',
        version: '2.0.0',
        tools: ['tool_crm_search'],
      },
    ],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [
      {
        tool_id: 'tool_crm_search',
        tool_name: 'CRM Search',
        parameters_schema: { email: 'string' },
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
    builder_id: 'dev_engineer_77',
    project_id: 'proj_sales_automation',
    build_id: '880e8400-e29b-41d4-a716-446655440000',
    built_at: new Date().toISOString(),
    builder_environment: 'ZOON_DEVELOPER_PLATFORM',
  };

  const validCompatibility: ArtifactCompatibility = {
    zoon_core_min_version: '3.0.0',
    supported_runtimes: ['NODE_V20', 'ZOON_DESKTOP_V1'],
  };

  const createFreshCertifiedManifest = async (): Promise<ZoonArtifactManifest> => {
    const digest = ArtifactTrustEngine.computeCanonicalDigest(validContent);
    const rawManifest: ZoonArtifactManifest = {
      manifest_version: '3.0',
      identity: { ...validIdentity, content_digest: digest },
      content: JSON.parse(JSON.stringify(validContent)),
      provenance: { ...validProvenance },
      compatibility: { ...validCompatibility },
    };

    return await ArtifactTrustEngine.certifyArtifact(rawManifest);
  };

  beforeAll(() => {
    RealCryptoEngine.generateEd25519KeyPair('root_ed25519_trust_key');
  });

  beforeEach(() => {
    MotherCoreArtifactRegistryService.clear();
    CustomerArtifactInstallationEngine.clear();
    MotherCoreSovereignStore.clearAll();
  });

  describe('1. Distribution Package Engine', () => {
    it('should successfully create a valid ZoonDistributionPackage from a certified manifest', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      expect(pkg.package_id).toBeDefined();
      expect(pkg.package_version).toBe('3.0');
      expect(pkg.artifact_urn).toBe(certifiedManifest.identity.artifact_id);
      expect(pkg.artifact_version).toBe(certifiedManifest.identity.version);
      expect(pkg.publisher_id).toBe(TEST_PUBLISHER_ID);
      expect(pkg.package_sha256).toHaveLength(64);
      expect(ArtifactDistributionPackageEngine.verifyDistributionPackage(pkg)).toBe(true);
    });

    it('should REJECT packaging if manifest is uncertified', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const uncertifiedManifest: ZoonArtifactManifest = {
        ...certifiedManifest,
        certification: {
          ...certifiedManifest.certification!,
          status: 'DRAFT', // Not CERTIFIED
        },
      };

      expect(() =>
        ArtifactDistributionPackageEngine.createDistributionPackage(uncertifiedManifest, TEST_PUBLISHER_ID)
      ).toThrow(/DISTRIBUTION_PACKAGING_FAILED/);
    });
  });

  describe('2. Mother Core Sovereign Artifact Registry', () => {
    it('should publish a valid distribution package into Mother Core Registry', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      MotherCoreArtifactRegistryService.publishPackage(pkg);

      const retrieved = MotherCoreArtifactRegistryService.getPackage(
        pkg.artifact_urn,
        pkg.artifact_version
      );

      expect(retrieved).toBeDefined();
      expect(retrieved?.package_id).toBe(pkg.package_id);
    });

    it('should support dynamic artifact revocation in registry and mark manifest as REVOKED', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      MotherCoreArtifactRegistryService.publishPackage(pkg);

      MotherCoreArtifactRegistryService.revokeArtifact(
        pkg.artifact_urn,
        pkg.artifact_version,
        'Security vulnerability discovered in version 2.0.0',
        'ZOON_SECURITY_GOVERNANCE'
      );

      expect(
        MotherCoreArtifactRegistryService.isArtifactRevoked(pkg.artifact_urn, pkg.artifact_version)
      ).toBe(true);

      const revokedPkg = MotherCoreArtifactRegistryService.getPackage(
        pkg.artifact_urn,
        pkg.artifact_version
      );
      expect(revokedPkg?.manifest.revocation?.status).toBe('REVOKED');
      expect(revokedPkg?.manifest.revocation?.revocation_reason).toContain('Security vulnerability');
    });
  });

  describe('3. Customer Tenant Admission Gate & Installation Engine', () => {
    it('should ALLOW installation when artifact is certified, published, unrevoked, and customer entitlement is valid', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      MotherCoreArtifactRegistryService.publishPackage(pkg);

      const result = CustomerArtifactInstallationEngine.installArtifact({
        package: pkg,
        customerTenantId: TEST_CUSTOMER_TENANT_ID,
        customerEntitlement: {
          isValid: true,
          capabilityUrns: ['crm.leads.read'],
        },
        installedBy: 'customer_admin_user_01',
      });

      expect(result.success).toBe(true);
      expect(result.decision.decision).toBe('ALLOW');
      expect(result.installationRecord).toBeDefined();
      expect(result.installationRecord?.status).toBe('INSTALLED');
      expect(result.installationRecord?.customer_tenant_id).toBe(TEST_CUSTOMER_TENANT_ID);

      // Verify explicit InstallationAdmissionDecision record
      expect(result.admissionDecision.decision).toBe('ALLOW');
      expect(result.admissionDecision.certification_status).toBe('CERTIFIED');
      expect(result.admissionDecision.trust_status).toBe('TRUSTED');
      expect(result.admissionDecision.authorization_status).toBe('AUTHORIZED');
      expect(result.admissionDecision.execution_started).toBe(false);
      expect(result.admissionDecision.correlation_id).toContain('corr_adm_');
    });

    it('should DENY installation with ArtifactDenyEvidence & InstallationAdmissionDecision when artifact has been REVOKED in Registry', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      MotherCoreArtifactRegistryService.publishPackage(pkg);

      // Revoke in Registry
      MotherCoreArtifactRegistryService.revokeArtifact(
        pkg.artifact_urn,
        pkg.artifact_version,
        'Critical zero-day patch required',
        'ZOON_MOTHER_CORE'
      );

      const result = CustomerArtifactInstallationEngine.installArtifact({
        package: pkg,
        customerTenantId: TEST_CUSTOMER_TENANT_ID,
        customerEntitlement: { isValid: true, capabilityUrns: ['crm.leads.read'] },
        installedBy: 'customer_admin_user_01',
      });

      expect(result.success).toBe(false);
      expect(result.decision.decision).toBe('DENY');
      const deny = result.decision as ArtifactDenyEvidence;
      expect(deny.execution_started).toBe(false);
      expect(deny.credential_issued).toBe(false);
      expect(deny.failed_check).toBe('ARTIFACT_REVOKED');

      // Verify explicit InstallationAdmissionDecision record for DENY
      expect(result.admissionDecision.decision).toBe('DENY');
      expect(result.admissionDecision.certification_status).toBe('REVOKED');
      expect(result.admissionDecision.trust_status).toBe('UNTRUSTED');
      expect(result.admissionDecision.failed_check).toBe('ARTIFACT_REVOKED');
    });

    it('should DENY installation when customer license entitlement is invalid or missing required capability URNs', async () => {
      const certifiedManifest = await createFreshCertifiedManifest();
      const pkg = ArtifactDistributionPackageEngine.createDistributionPackage(
        certifiedManifest,
        TEST_PUBLISHER_ID
      );

      MotherCoreArtifactRegistryService.publishPackage(pkg);

      const result = CustomerArtifactInstallationEngine.installArtifact({
        package: pkg,
        customerTenantId: TEST_CUSTOMER_TENANT_ID,
        customerEntitlement: {
          isValid: true,
          capabilityUrns: ['unrelated.capability'], // Missing 'crm.leads.read'
        },
        installedBy: 'customer_admin_user_01',
      });

      expect(result.success).toBe(false);
      expect(result.decision.decision).toBe('DENY');
      const deny = result.decision as ArtifactDenyEvidence;
      expect(deny.execution_started).toBe(false);
      expect(deny.failed_check).toBe('CUSTOMER_ENTITLEMENT_INVALID');

      expect(result.admissionDecision.decision).toBe('DENY');
      expect(result.admissionDecision.failed_check).toBe('CUSTOMER_ENTITLEMENT_INVALID');
    });
  });
});
