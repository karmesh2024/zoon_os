/**
 * Zoon Enterprise AI OS v3.1 — Constitutional Contracts & Runtime Enforcement Test Suite
 *
 * File Path: src/tests/mother-core/v31-constitutional-contracts.test.ts
 */

import {
  validateEntitlementContract,
  validateDataContributionPolicy,
  validateCustomerDeploymentContract,
  MotherCoreEntitlementContract,
  DataContributionPolicyContract,
} from '../../core/mother-core/constitutional-contracts';
import { RuntimeEnforcementGate } from '../../core/mother-core/runtime-enforcement-gate';
import { CrlRevocationService } from '../../core/mother-core/crl-revocation-service';

describe('Zoon V3.1 Constitutional Contracts & 4-Layer Authorization Chain Suite', () => {

  const sampleLicense: MotherCoreEntitlementContract = {
    contract_id: 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d',
    schema_version: '3.1',
    developer_id: 'dev_test_999',
    company_name: 'Test Dev Enterprise Ltd',
    license_status: 'ACTIVE',
    plan_tier: 'ENTERPRISE',
    signed_offline_token: 'ed25519_jwt_test_token_valid',
    token_ttl_hours: 24,
    entitlements: [
      { feature_key: 'AGENT_ENGINE', is_enabled: true, quota_limit: 100, quota_used: 5 },
      { feature_key: 'SWARM_GOVERNANCE', is_enabled: true },
      { feature_key: 'WORKFLOW_ENGINE', is_enabled: false },
    ],
    issued_at: '2026-09-01T10:00:00Z',
    expires_at: '2027-09-01T10:00:00Z',
    grace_period_days: 30,
  };

  const sampleDataPolicy: DataContributionPolicyContract = {
    policy_id: 'f9e8d7c6-b5a4-4321-9876-5a4b3c2d1e0f',
    schema_version: '3.1',
    tenant_id: 'tenant_enterprise_xyz',
    developer_id: 'dev_test_999',
    trial_mode: 'REAL_BUSINESS_OPT_IN',
    allow_academy_evaluation_use: true,
    allow_model_fine_tuning: false,
    anonymization_level: 'FULL_ANONYMIZATION',
    data_retention_days: 60,
    opt_in_timestamp: '2026-09-02T12:00:00Z',
    opt_in_business_signer: 'Business Domain Owner',
    opt_in_connection_signer: 'Connection Owner IT',
  };

  test('1. Should validate MotherCoreEntitlementContract strictly using Zod', () => {
    const res = validateEntitlementContract(sampleLicense);
    if (!res.success) console.log('Entitlement validation error:', res.error);
    expect(res.success).toBe(true);
    expect(res.data?.contract_id).toBe(sampleLicense.contract_id);
  });

  test('2. Should reject invalid contract payloads with unexpected extra attributes or bad UUIDs', () => {
    const invalidLicense = { ...sampleLicense, contract_id: 'not-a-uuid' };
    const res = validateEntitlementContract(invalidLicense);
    expect(res.success).toBe(false);
    expect(res.error).toBeDefined();
  });

  test('3. Should validate DataContributionPolicyContract with opt-in signers', () => {
    const res = validateDataContributionPolicy(sampleDataPolicy);
    expect(res.success).toBe(true);
    expect(res.data?.trial_mode).toBe('REAL_BUSINESS_OPT_IN');
  });

  test('4. Should reject CustomerDeploymentTelemetry containing unexpected PII fields', () => {
    const invalidTelemetryDeployment = {
      deployment_id: 'b2c3d4e5-f6a7-4b2c-9d3e-4f5a6b7c8d9e',
      schema_version: '3.1',
      customer_id: 'cust_anon_101',
      product_id: 'prod_agent_os',
      environment: 'PRODUCTION',
      installed_zoon_version: 'v3.1.4',
      product_license_expires_at: '2027-09-01T10:00:00Z',
      grace_period_days: 30,
      telemetry: {
        heartbeat_status: 'ONLINE',
        telemetry_health_score: 99,
        active_agents_count: 5,
        active_workflows_count: 2,
        error_rate_pct: 0.1,
        // ⛔ PII Field — should be rejected strictly
        customer_email: 'user@company.com',
      },
    };

    const res = validateCustomerDeploymentContract(invalidTelemetryDeployment);
    expect(res.success).toBe(false);
  });

  test('5. Should pass 4-Layer Authorization Chain and ALLOW valid request', () => {
    const evaluation = RuntimeEnforcementGate.evaluateExecution({
      developer_id: 'dev_test_999',
      tenant_id: 'tenant_enterprise_xyz',
      feature_key: 'AGENT_ENGINE',
      data_class: 'SYNTHETIC_DEMO',
      license_contract: sampleLicense,
      data_policy_contract: sampleDataPolicy,
    });

    expect(evaluation.decision).toBe('ALLOW');
    expect(evaluation.execution_token).toBeDefined();
    expect(evaluation.layer_failures.length).toBe(0);
  });

  test('6. Should DENY request when feature key is disabled in entitlement (Fail-Closed)', () => {
    const evaluation = RuntimeEnforcementGate.evaluateExecution({
      developer_id: 'dev_test_999',
      tenant_id: 'tenant_enterprise_xyz',
      feature_key: 'WORKFLOW_ENGINE', // disabled in sampleLicense
      data_class: 'SYNTHETIC_DEMO',
      license_contract: sampleLicense,
      data_policy_contract: sampleDataPolicy,
    });

    expect(evaluation.decision).toBe('DENY');
    expect(evaluation.layer_failures.some((f) => f.layer === '2_ENTITLEMENT')).toBe(true);
  });

  test('7. Should DENY request when active Emergency Kill Switch is triggered on developer/license', () => {
    // Revoke license target
    CrlRevocationService.revokeTarget({
      targetId: sampleLicense.contract_id,
      level: 'DEPLOYMENT_DISABLE',
      reason: 'Compromised key test revocation',
    });

    const evaluation = RuntimeEnforcementGate.evaluateExecution({
      developer_id: 'dev_test_999',
      tenant_id: 'tenant_enterprise_xyz',
      feature_key: 'AGENT_ENGINE',
      data_class: 'SYNTHETIC_DEMO',
      license_contract: sampleLicense,
      data_policy_contract: sampleDataPolicy,
    });

    expect(evaluation.decision).toBe('DENY');
    expect(evaluation.layer_failures.some((f) => f.layer === '4_REVOCATION_CRL')).toBe(true);
  });
});
