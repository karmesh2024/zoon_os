/**
 * Zoon Enterprise OS — Phase M3.3 Real Distribution, Admission & Installation Vertical Slice Test Suite
 *
 * Tests:
 * 1. Scenario 1: Golden Path End-to-End Vertical Slice (ALLOW -> INSTALLED)
 * 2. Scenario 2: Revoked Artifact Admission Gate Failure (DENY + Zero Execution)
 * 3. Scenario 3: Expired Customer License Admission Gate Failure (DENY + Zero Execution)
 * 4. Scenario 4: Missing Capability Entitlement Admission Gate Failure (DENY + Zero Execution)
 * 5. Scenario 5: Audit Evidence Correlation & Tamper-Proof InstallationAdmissionDecision
 *
 * File Path: src/tests/mother-core/m3-3-distribution-vertical-slice.test.ts
 */

import {
  SovereignDistributionVerticalSliceEngine,
  VerticalSliceExecutionParams,
} from '@/core/mother-core/sovereign-distribution-vertical-slice';
import {
  MotherCoreArtifactRegistryService,
  CustomerArtifactInstallationEngine,
} from '@/core/mother-core/artifact-distribution-package';
import { ArtifactContent } from '@/core/mother-core/artifact-trust-contracts';
import { RealCryptoEngine } from '@/core/security/real-crypto-engine';
import { MotherCoreSovereignStore } from '@/core/mother-core/sovereign-repository-service';

describe('Phase M3.3 — Sovereign Distribution & Customer Admission Vertical Slice Test Suite', () => {
  const TEST_PUBLISHER_ID = 'dev_company_alpha_101';
  const TEST_CUSTOMER_TENANT_ID = 'cust_tenant_sabic_enterprise';

  const validContent: ArtifactContent = {
    agents: [
      {
        agent_id: 'agent_procurement_01',
        agent_name: 'Procurement Auditor',
        agent_role: 'PO Auditor',
        system_prompt: 'Audit purchase orders against corporate policies.',
        version: '1.0.0',
        tools: ['tool_sap_po_read'],
      },
    ],
    workflows: [],
    swarms: [],
    skills: [],
    tools: [
      {
        tool_id: 'tool_sap_po_read',
        tool_name: 'SAP PO Reader',
        parameters_schema: { po_number: 'string' },
      },
    ],
    policies: [],
    data_requirements: [
      {
        capability_urn: 'procurement.po.read',
        required_permissions: ['read'],
        is_optional: false,
      },
    ],
    dependencies: [],
  };

  const defaultExecutionParams: VerticalSliceExecutionParams = {
    publisherId: TEST_PUBLISHER_ID,
    customerTenantId: TEST_CUSTOMER_TENANT_ID,
    artifactId: 'urn:zoon:artifact:agent:procurement-auditor',
    artifactVersion: '1.0.0',
    artifactTitle: 'Procurement PO Auditor Agent',
    artifactContent: validContent,
    customerLicense: {
      licenseId: 'lic-sabic-2026-001',
      status: 'ACTIVE',
      capabilityUrns: ['procurement.po.read'],
    },
  };

  beforeAll(() => {
    RealCryptoEngine.generateEd25519KeyPair('root_ed25519_trust_key');
  });

  beforeEach(() => {
    MotherCoreArtifactRegistryService.clear();
    CustomerArtifactInstallationEngine.clear();
    MotherCoreSovereignStore.clearAll();
  });

  it('Scenario 1: Golden Path End-to-End Vertical Slice (ALLOW -> INSTALLED)', async () => {
    const result = await SovereignDistributionVerticalSliceEngine.executeVerticalSlice(defaultExecutionParams);

    expect(result.success).toBe(true);
    expect(result.stepReached).toBe('INSTALLATION');
    expect(result.package).toBeDefined();
    expect(result.package?.package_sha256).toHaveLength(64);
    expect(result.package?.manifest.signature?.signer_authority).toBe('ZOON_CERTIFICATION_AUTHORITY');

    expect(result.installationRecord).toBeDefined();
    expect(result.installationRecord?.status).toBe('INSTALLED');

    expect(result.admissionDecision.decision).toBe('ALLOW');
    expect(result.admissionDecision.certification_status).toBe('CERTIFIED');
    expect(result.admissionDecision.trust_status).toBe('TRUSTED');
    expect(result.admissionDecision.authorization_status).toBe('AUTHORIZED');
    expect(result.admissionDecision.execution_started).toBe(false);
  });

  it('Scenario 2: Revoked Artifact Admission Gate Failure (DENY + Zero Execution)', async () => {
    const result = await SovereignDistributionVerticalSliceEngine.executeVerticalSlice({
      ...defaultExecutionParams,
      simulatedRevocation: true,
    });

    expect(result.success).toBe(false);
    expect(result.installationRecord).toBeUndefined();

    expect(result.admissionDecision.decision).toBe('DENY');
    expect(result.admissionDecision.certification_status).toBe('REVOKED');
    expect(result.admissionDecision.trust_status).toBe('UNTRUSTED');
    expect(result.admissionDecision.failed_check).toBe('ARTIFACT_REVOKED');
    expect(result.admissionDecision.execution_started).toBe(false);
    expect(result.admissionDecision.credential_issued).toBe(false);
  });

  it('Scenario 3: Expired Customer License Admission Gate Failure (DENY + Zero Execution)', async () => {
    const result = await SovereignDistributionVerticalSliceEngine.executeVerticalSlice({
      ...defaultExecutionParams,
      customerLicense: {
        licenseId: 'lic-sabic-expired-99',
        status: 'EXPIRED', // Expired license
        capabilityUrns: ['procurement.po.read'],
      },
    });

    expect(result.success).toBe(false);
    expect(result.installationRecord).toBeUndefined();

    expect(result.admissionDecision.decision).toBe('DENY');
    expect(result.admissionDecision.failed_check).toBe('CUSTOMER_ENTITLEMENT_INVALID');
    expect(result.admissionDecision.execution_started).toBe(false);
  });

  it('Scenario 4: Missing Capability Entitlement Admission Gate Failure (DENY + Zero Execution)', async () => {
    const result = await SovereignDistributionVerticalSliceEngine.executeVerticalSlice({
      ...defaultExecutionParams,
      simulatedEntitlementMissing: true,
    });

    expect(result.success).toBe(false);
    expect(result.installationRecord).toBeUndefined();

    expect(result.admissionDecision.decision).toBe('DENY');
    expect(result.admissionDecision.failed_check).toBe('CUSTOMER_ENTITLEMENT_INVALID');
    expect(result.admissionDecision.execution_started).toBe(false);
  });

  it('Scenario 5: Audit Evidence Correlation & Tamper-Proof InstallationAdmissionDecision', async () => {
    const result = await SovereignDistributionVerticalSliceEngine.executeVerticalSlice(defaultExecutionParams);

    expect(result.auditCorrelationId).toContain('corr_adm_');
    expect(result.admissionDecision.artifact_digest).toBe(result.package?.manifest.identity.content_digest);
    expect(result.admissionDecision.tenant_id).toBe(TEST_CUSTOMER_TENANT_ID);
    expect(result.admissionDecision.audit_evidence).toBe(true);
  });
});
