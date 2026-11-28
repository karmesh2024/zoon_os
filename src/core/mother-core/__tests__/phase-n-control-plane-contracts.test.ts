/**
 * Zoon Enterprise AI OS v3.3 — Control Plane Contracts Verification Suite
 * PHASE N: CONTROL PLANE PROTOCOL CONTRACTS
 *
 * يستهدف التحقق من جميع عقود البروتوكول السيادي للتفويض بين الطبقات:
 *   1. Developer Lifecycle Protocol Contracts
 *   2. Commercial & Entitlement Protocol Contracts
 *   3. Product & Artifact Protocol Contracts
 *   4. Customer & Deployment Protocol Contracts
 *   5. Governance & Integration Approval Contracts
 *   6. Sovereign Runtime Authorization Ticket Protocol
 *
 * File Path: src/core/mother-core/__tests__/phase-n-control-plane-contracts.test.ts
 */

import {
  validateDeveloperRegistration,
  validateDeveloperActivation,
  validateDeveloperLicenseIssuance,
  validateEntitlementGrant,
  validateProductRegistration,
  validateSignedArtifactPublishing,
  validateCustomerRegistration,
  validateDeploymentNodeRegistration,
  validateBusinessRequirementApproval,
  validateConnectionApproval,
  validateSovereignRuntimeAuthorizationTicket,
} from '../control-plane-contracts';

describe('Mother Core Control Plane Contracts Verification — Phase N', () => {

  test('DeveloperRegistrationContract validates developer onboarding', () => {
    const reg = {
      contract_id: '550e8400-e29b-41d4-a716-446655440400',
      schema_version: '3.3',
      company_legal_name: 'Apex AI Systems SA',
      commercial_registration_no: 'CR-101088231',
      country_code: 'SA',
      public_signing_key_ed25519: 'ED25519_PUBLIC_KEY_BASE64_HAS_AT_LEAST_44_CHARACTERS_LENGTH_OK',
      initial_plan_tier: 'PROFESSIONAL',
      developer_email_hash: 'a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e',
      submitted_at: '2026-09-01T08:00:00Z',
    };
    const res = validateDeveloperRegistration(reg);
    expect(res.success).toBe(true);
    expect(res.data?.company_legal_name).toBe('Apex AI Systems SA');
  });

  test('DeveloperActivationContract validates device pairing and signature', () => {
    const act = {
      activation_id: '550e8400-e29b-41d4-a716-446655440401',
      schema_version: '3.3',
      company_id: '550e8400-e29b-41d4-a716-446655440100',
      license_id: '550e8400-e29b-41d4-a716-446655440200',
      device_public_key: 'ED25519_DEVICE_PUBLIC_KEY_BASE64_44_CHARS_MINIMUM_REQUIRED',
      device_fingerprint: 'SHA256_DEVICE_FINGERPRINT_32_CHARS_MIN_OK',
      activation_status: 'ACTIVATED',
      activated_at: '2026-09-01T08:30:00Z',
      sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_1234567890_BASE64',
    };
    const res = validateDeveloperActivation(act);
    expect(res.success).toBe(true);
    expect(res.data?.activation_status).toBe('ACTIVATED');
  });

  test('DeveloperLicenseIssuanceContract validates LIFETIME mode rules', () => {
    const lic = {
      issuance_id: '550e8400-e29b-41d4-a716-446655440402',
      schema_version: '3.3',
      license_id: '550e8400-e29b-41d4-a716-446655440200',
      company_id: '550e8400-e29b-41d4-a716-446655440100',
      plan_tier: 'LIFETIME',
      license_mode: 'LIFETIME',
      issued_at: '2026-09-01T00:00:00Z',
      expires_at: null,
      max_installations: 10,
      max_customer_deployments: 100,
      sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_1234567890_BASE64',
    };
    const res = validateDeveloperLicenseIssuance(lic);
    expect(res.success).toBe(true);
  });

  test('EntitlementGrantContract validates capability quotas', () => {
    const grant = {
      grant_id: '550e8400-e29b-41d4-a716-446655440403',
      schema_version: '3.3',
      license_id: '550e8400-e29b-41d4-a716-446655440200',
      target_type: 'DEVELOPER',
      target_id: '550e8400-e29b-41d4-a716-446655440100',
      granted_capabilities: ['developer.workspace', 'developer.agents.build', 'developer.export'],
      quota_limits: {
        max_installations: 5,
        max_concurrent_builds: 10,
      },
      granted_at: '2026-09-01T00:00:00Z',
      expires_at: null,
      sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_1234567890_BASE64',
    };
    const res = validateEntitlementGrant(grant);
    expect(res.success).toBe(true);
  });

  test('ProductRegistrationContract & SignedArtifactPublishingContract validate publishing flow', () => {
    const prodReg = {
      registration_id: '550e8400-e29b-41d4-a716-446655440404',
      schema_version: '3.3',
      product_id: '550e8400-e29b-41d4-a716-446655440300',
      publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
      product_name: 'Procurement AI Capability',
      product_urn: 'zoon:procurement:auto-procure-v1',
      category: 'PROCUREMENT',
      certification_level: 'CERTIFIED',
      registered_at: '2026-09-05T10:00:00Z',
      sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_1234567890_BASE64',
    };
    expect(validateProductRegistration(prodReg).success).toBe(true);

    const artifactPub = {
      publishing_id: '550e8400-e29b-41d4-a716-446655440405',
      schema_version: '3.3',
      artifact_id: '550e8400-e29b-41d4-a716-446655440302',
      product_id: '550e8400-e29b-41d4-a716-446655440300',
      publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
      artifact_type: 'AGENT',
      artifact_urn: 'zoon:agent:procurement-agent:v1.4.2',
      version: '1.4.2',
      content_sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      manifest_sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
      developer_signature: 'DEV_ED25519_SIGNATURE_OK_HAS_AT_LEAST_44_CHARACTERS_LONG',
      mother_core_certification: 'MOTHER_CORE_CERTIFICATION_SIGNATURE_OK_1234567890_BASE64',
      published_at: '2026-09-05T11:00:00Z',
    };
    expect(validateSignedArtifactPublishing(artifactPub).success).toBe(true);
  });

  test('CustomerRegistrationContract & DeploymentNodeRegistrationContract validate onboarding and binding', () => {
    const custReg = {
      registration_id: '550e8400-e29b-41d4-a716-446655440406',
      schema_version: '3.3',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
      org_reference: 'cust_org_sabic_global',
      organization_type: 'ENTERPRISE',
      status: 'ACTIVE',
      registered_at: '2026-09-10T00:00:00Z',
    };
    expect(validateCustomerRegistration(custReg).success).toBe(true);

    const nodeBinding = {
      binding_id: '550e8400-e29b-41d4-a716-446655440407',
      schema_version: '3.3',
      deployment_id: '550e8400-e29b-41d4-a716-446655440104',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
      deployment_name: 'Jubail Plant Node 1',
      environment: 'PRODUCTION',
      artifact_id: '550e8400-e29b-41d4-a716-446655440302',
      installed_version: '1.4.2',
      developer_license_dependency: 'INDEPENDENT',
      mother_core_signature: 'MOTHER_CORE_CERTIFICATION_SIGNATURE_OK_1234567890_BASE64',
      bound_at: '2026-09-10T12:00:00Z',
    };
    expect(validateDeploymentNodeRegistration(nodeBinding).success).toBe(true);
  });

  test('BusinessRequirementApprovalContract & ConnectionApprovalContract validate governance chain', () => {
    const busAppr = {
      approval_id: '550e8400-e29b-41d4-a716-446655440408',
      schema_version: '3.3',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
      business_domain: 'Procurement',
      business_need_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      approved_by_role: 'VP of Procurement',
      approved_at: '2026-09-11T09:00:00Z',
      status: 'APPROVED',
    };
    expect(validateBusinessRequirementApproval(busAppr).success).toBe(true);

    const connAppr = {
      approval_id: '550e8400-e29b-41d4-a716-446655440409',
      schema_version: '3.3',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
      connection_id: '550e8400-e29b-41d4-a716-446655440500',
      integration_type: 'ODATA',
      target_system: 'SAP S/4HANA',
      allowed_scopes: ['purchase_orders:read', 'goods_receipts:read'],
      connection_owner_approval_hash: '3a7bd3e2360a3421be503e7d022c5ee3537344c2',
      approved_at: '2026-09-11T10:00:00Z',
      status: 'ACTIVE',
    };
    expect(validateConnectionApproval(connAppr).success).toBe(true);
  });

  test('SovereignRuntimeAuthorizationTicket validates complete 4-axis runtime ticket', () => {
    const ticket = {
      ticket_id: '550e8400-e29b-41d4-a716-446655440410',
      schema_version: '3.3',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
      deployment_id: '550e8400-e29b-41d4-a716-446655440104',
      business_approval_id: '550e8400-e29b-41d4-a716-446655440408',
      connection_approval_id: '550e8400-e29b-41d4-a716-446655440409',
      artifact_id: '550e8400-e29b-41d4-a716-446655440302',
      requested_capability: 'procurement.purchase_orders.reconcile',
      entitlement_status: 'GRANTED',
      runtime_decision: 'AUTHORIZED',
      sovereign_ticket_signature: 'SOVEREIGN_TICKET_ED25519_SIGNATURE_OK_1234567890_BASE64',
      issued_at: '2026-09-27T22:00:00Z',
      expires_at: '2026-09-28T22:00:00Z',
    };
    const res = validateSovereignRuntimeAuthorizationTicket(ticket);
    expect(res.success).toBe(true);
    expect(res.data?.runtime_decision).toBe('AUTHORIZED');
  });

});
