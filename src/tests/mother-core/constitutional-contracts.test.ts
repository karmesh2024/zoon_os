/**
 * Unit Tests for Sovereign 5-Contract Chain in Mother Core
 * Path: src/tests/mother-core/constitutional-contracts.test.ts
 */

import {
  validateDeveloperLicenseRecord,
  validateDeveloperEntitlementRecord,
  validateArtifactLicenseRecord,
  validateCustomerDeploymentRecord,
  validateRuntimeAuthorizationRecord,
} from '../../core/mother-core/constitutional-contracts';

describe('Constitutional 5-Contract Sovereign Chain (V3.2)', () => {
  const validUuid1 = '123e4567-e89b-12d3-a456-426614174000';
  const validUuid2 = '223e4567-e89b-12d3-a456-426614174000';
  const validUuid3 = '323e4567-e89b-12d3-a456-426614174000';
  const isoNow = new Date().toISOString();
  const sha256Dummy = 'a'.repeat(64);

  test('1. DeveloperLicenseRecord validation', () => {
    const valid = {
      license_id: validUuid1,
      schema_version: '3.2',
      developer_id: 'dev_zoon_99',
      company_name: 'Zoon Labs Inc',
      plan_tier: 'PROFESSIONAL',
      license_status: 'ACTIVE',
      issued_at: isoNow,
      expires_at: isoNow,
      ed25519_signature: 'ed25519_sig_valid_dev_license',
    };

    const res = validateDeveloperLicenseRecord(valid);
    expect(res.success).toBe(true);
    expect(res.data?.developer_id).toBe('dev_zoon_99');

    const invalid = { ...valid, plan_tier: 'INVALID_TIER' };
    expect(validateDeveloperLicenseRecord(invalid).success).toBe(false);
  });

  test('2. DeveloperEntitlementRecord validation', () => {
    const valid = {
      entitlement_id: validUuid1,
      schema_version: '3.2',
      developer_id: 'dev_zoon_99',
      license_id: validUuid2,
      plan_tier: 'PROFESSIONAL',
      capabilities: {
        can_build_agents: true,
        can_build_workflows: true,
        can_build_swarms: true,
        can_use_marketplace: true,
        can_export_artifacts: true,
        can_publish_artifacts: false,
        can_commercial_distribution: false,
        can_use_advanced_models: true,
      },
      quotas: {
        max_agents: 50,
        max_workflows: 20,
        max_swarms: 10,
      },
      issued_at: isoNow,
      expires_at: isoNow,
      ed25519_signature: 'ed25519_sig_valid_entitlement',
    };

    const res = validateDeveloperEntitlementRecord(valid);
    expect(res.success).toBe(true);
    expect(res.data?.capabilities.can_export_artifacts).toBe(true);

    const invalid = { ...valid, capabilities: { can_build_agents: 'YES' } };
    expect(validateDeveloperEntitlementRecord(invalid).success).toBe(false);
  });

  test('3. ArtifactLicenseRecord validation', () => {
    const valid = {
      artifact_license_id: validUuid1,
      schema_version: '3.2',
      artifact_id: validUuid2,
      developer_id: 'dev_zoon_99',
      product_id: 'prod_procurement_agent',
      version: '1.0.0',
      content_sha256: sha256Dummy,
      developer_signature: 'ed25519_dev_sig',
      mother_core_cert_signature: 'ed25519_mc_cert_sig',
      license_type: 'COMMERCIAL',
      allowed_deployments: 5,
      governance_state: 'ACTIVE',
      issued_at: isoNow,
    };

    const res = validateArtifactLicenseRecord(valid);
    expect(res.success).toBe(true);
    expect(res.data?.version).toBe('1.0.0');

    const invalid = { ...valid, version: '1.0' }; // Invalid SemVer
    expect(validateArtifactLicenseRecord(invalid).success).toBe(false);
  });

  test('4. CustomerDeploymentRecord validation', () => {
    const valid = {
      deployment_id: validUuid1,
      schema_version: '3.2',
      customer_id: 'cust_anon_8831',
      tenant_id: 'tenant_acme_corp',
      artifact_id: validUuid2,
      artifact_license_id: validUuid3,
      environment: 'PRODUCTION',
      installed_version: '1.0.0',
      governance_state: 'ACTIVE',
      deployment_expires_at: isoNow,
      mother_core_signature: 'ed25519_mc_deployment_sig',
    };

    const res = validateCustomerDeploymentRecord(valid);
    expect(res.success).toBe(true);
    expect(res.data?.environment).toBe('PRODUCTION');

    const invalid = { ...valid, environment: 'LOCAL' };
    expect(validateCustomerDeploymentRecord(invalid).success).toBe(false);
  });

  test('5. RuntimeAuthorizationRecord validation', () => {
    const valid = {
      authorization_id: validUuid1,
      schema_version: '3.2',
      grant_id: validUuid2,
      subject_id: 'agent_procurement_proc_01',
      tenant_id: 'tenant_acme_corp',
      requested_capability: 'procurement.purchase_order.read',
      resource_scope: 'tenant_acme_corp/procurement/*',
      decision: 'PERMIT',
      decision_reason: 'Entitlement & Policy Authorization Verified',
      resource_budget: {
        requested_cpu_ms: 500,
        requested_memory_mb: 256,
        requested_tokens: 1000,
      },
      issued_at: isoNow,
      expires_at: isoNow,
      pdp_signature: 'ed25519_pdp_grant_sig',
    };

    const res = validateRuntimeAuthorizationRecord(valid);
    expect(res.success).toBe(true);
    expect(res.data?.decision).toBe('PERMIT');

    const invalid = { ...valid, decision: 'ALLOW' };
    expect(validateRuntimeAuthorizationRecord(invalid).success).toBe(false);
  });
});
