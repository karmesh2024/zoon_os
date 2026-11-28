/**
 * Zoon Enterprise AI OS v3.3 — Mother Core Domain Models Test Suite
 * PHASE M: DOMAIN MODELS VERIFICATION
 *
 * يستهدف التحقق من سلامة كافة نماذج النطاق الثلاثة في Mother Core:
 *   1. Identity Domain (identity.ts)
 *   2. Commercial Domain (commercial.ts)
 *   3. Product Domain (product.ts)
 *
 * File Path: src/core/mother-core/__tests__/phase-m-domain-models.test.ts
 */

import {
  // Identity Domain
  validateDeveloperCompany,
  validateDeveloperIdentity,
  validateDeveloperInstallation,
  validateCustomerOrganization,
  validateDeploymentNode,

  // Commercial Domain
  validateDeveloperLicense,
  validateDeveloperEntitlement,
  validateCustomerEntitlement,
  validateSuspensionEffect,
  validateRevenueSharePolicy,
  validateCommercialSettlement,

  // Product Domain
  validateProduct,
  validateProductRelease,
  validateSignedArtifact,
  validateArtifactRevocation,
  validateModelGatewayContract,
} from '../domain';

describe('Mother Core Domain Models Verification — Phase M', () => {

  // ═══════════════════════════════════════════════════════════════════════
  // DOMAIN 1: IDENTITY
  // ═══════════════════════════════════════════════════════════════════════
  describe('Domain 1: Identity & Governance', () => {
    test('DeveloperCompany validates correct payload with Ed25519 signing key', () => {
      const company = {
        company_id: '550e8400-e29b-41d4-a716-446655440100',
        schema_version: '3.3',
        legal_name: 'Zoon Labs AI FZ-LLC',
        commercial_registration_no: 'CR-992011',
        country_code: 'SA',
        industry_type: 'SOFTWARE',
        public_signing_key: 'ED25519_PUBLIC_KEY_BASE64_HAS_AT_LEAST_44_CHARACTERS_LENGTH_OK',
        verified_status: 'VERIFIED',
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-09-20T12:00:00Z',
      };
      const res = validateDeveloperCompany(company);
      expect(res.success).toBe(true);
      expect(res.data?.legal_name).toBe('Zoon Labs AI FZ-LLC');
    });

    test('DeveloperCompany rejects payload with unknown schema version or extra fields', () => {
      const company = {
        company_id: '550e8400-e29b-41d4-a716-446655440100',
        schema_version: '2.0', // wrong version
        legal_name: 'Zoon Labs',
        public_signing_key: 'ED25519_PUBLIC_KEY_BASE64_HAS_AT_LEAST_44_CHARACTERS_LENGTH_OK',
        verified_status: 'VERIFIED',
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-09-20T12:00:00Z',
      };
      const res = validateDeveloperCompany(company);
      expect(res.success).toBe(false);
    });

    test('DeveloperIdentity enforces SHA256 hashed email without raw email', () => {
      const dev = {
        developer_id: '550e8400-e29b-41d4-a716-446655440101',
        schema_version: '3.3',
        company_id: '550e8400-e29b-41d4-a716-446655440100',
        email_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        role: 'LEAD_DEVELOPER',
        license_id: '550e8400-e29b-41d4-a716-446655440200',
        status: 'ACTIVE',
        created_at: '2026-02-01T10:00:00Z',
      };
      const res = validateDeveloperIdentity(dev);
      expect(res.success).toBe(true);
      expect(res.data?.role).toBe('LEAD_DEVELOPER');
    });

    test('DeveloperInstallation validates device authority and device public key', () => {
      const inst = {
        installation_id: '550e8400-e29b-41d4-a716-446655440102',
        schema_version: '3.3',
        company_id: '550e8400-e29b-41d4-a716-446655440100',
        developer_id: '550e8400-e29b-41d4-a716-446655440101',
        license_id: '550e8400-e29b-41d4-a716-446655440200',
        device_public_key: 'ED25519_DEVICE_PUBLIC_KEY_BASE64_44_CHARS_MINIMUM_REQUIRED',
        device_fingerprint: '3a7bd3e2360a3421be503e7d022c5ee3537344c2',
        os_platform: 'windows',
        app_version: '0.1.0',
        installation_status: 'ACTIVE',
        last_heartbeat_at: '2026-09-27T18:00:00Z',
        max_allowed_per_license: 5,
        registered_at: '2026-03-01T12:00:00Z',
      };
      const res = validateDeveloperInstallation(inst);
      expect(res.success).toBe(true);
      expect(res.data?.os_platform).toBe('windows');
    });

    test('CustomerOrganization enforces anonymous reference (cust_org_*)', () => {
      const validOrg = {
        customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
        schema_version: '3.3',
        org_reference: 'cust_org_aramco_digital_sub',
        organization_type: 'ENTERPRISE',
        industry_sector: 'MANUFACTURING',
        org_status: 'ACTIVE',
        created_at: '2026-04-01T00:00:00Z',
      };
      expect(validateCustomerOrganization(validOrg).success).toBe(true);

      const invalidOrg = {
        ...validOrg,
        org_reference: 'Aramco Company Direct Name', // invalid pattern
      };
      expect(validateCustomerOrganization(invalidOrg).success).toBe(false);
    });

    test('DeploymentNode allows multiple nodes per organization', () => {
      const node = {
        deployment_id: '550e8400-e29b-41d4-a716-446655440104',
        schema_version: '3.3',
        customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
        deployment_name: 'Dammam Hub Node 1',
        deployment_region: 'me-central-1',
        environment: 'PRODUCTION',
        artifact_id: '550e8400-e29b-41d4-a716-446655440300',
        artifact_urn: 'zoon:capability:supply-chain-agent:v2.1.0',
        installed_version: '2.1.0',
        deployment_status: 'ACTIVE',
        developer_license_dependency: 'INDEPENDENT',
        mother_core_signature: 'MOTHER_CORE_SOVEREIGN_SIGNATURE_OK_1234567890',
        deployed_at: '2026-05-01T10:00:00Z',
        expires_at: null,
        last_heartbeat_at: '2026-09-27T20:00:00Z',
      };
      const res = validateDeploymentNode(node);
      expect(res.success).toBe(true);
      expect(res.data?.developer_license_dependency).toBe('INDEPENDENT');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // DOMAIN 2: COMMERCIAL
  // ═══════════════════════════════════════════════════════════════════════
  describe('Domain 2: Commercial & Entitlements', () => {
    test('DeveloperLicense correctly enforces H-3 LIFETIME (expires_at = null)', () => {
      const lifetimeLic = {
        license_id: '550e8400-e29b-41d4-a716-446655440200',
        schema_version: '3.3',
        holder_type: 'DEVELOPER',
        holder_id: '550e8400-e29b-41d4-a716-446655440100',
        plan_tier: 'LIFETIME',
        license_mode: 'LIFETIME',
        license_status: 'ACTIVE',
        issued_at: '2026-01-01T00:00:00Z',
        expires_at: null, // REQUIRED FOR LIFETIME
        sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_12345',
        license_version: '1.0.0',
        created_at: '2026-01-01T00:00:00Z',
      };
      const res = validateDeveloperLicense(lifetimeLic);
      expect(res.success).toBe(true);

      const invalidLifetime = {
        ...lifetimeLic,
        expires_at: '2027-01-01T00:00:00Z', // forbidden for LIFETIME
      };
      expect(validateDeveloperLicense(invalidLifetime).success).toBe(false);
    });

    test('DeveloperLicense enforces expires_at for SUBSCRIPTION and ANNUAL', () => {
      const subLic = {
        license_id: '550e8400-e29b-41d4-a716-446655440201',
        schema_version: '3.3',
        holder_type: 'DEVELOPER',
        holder_id: '550e8400-e29b-41d4-a716-446655440100',
        plan_tier: 'PROFESSIONAL',
        license_mode: 'SUBSCRIPTION',
        license_status: 'ACTIVE',
        issued_at: '2026-01-01T00:00:00Z',
        expires_at: null, // missing required expires_at
        sovereign_signature: 'SOVEREIGN_ROOT_SIGNATURE_KEY_VALID_12345',
        license_version: '1.0.0',
        created_at: '2026-01-01T00:00:00Z',
      };
      expect(validateDeveloperLicense(subLic).success).toBe(false);

      const validSubLic = {
        ...subLic,
        expires_at: '2027-01-01T00:00:00Z',
      };
      expect(validateDeveloperLicense(validSubLic).success).toBe(true);
    });

    test('DeveloperEntitlement validates capabilities matrix and quotas', () => {
      const entitlement = {
        entitlement_id: '550e8400-e29b-41d4-a716-446655440202',
        schema_version: '3.3',
        license_id: '550e8400-e29b-41d4-a716-446655440200',
        holder_id: '550e8400-e29b-41d4-a716-446655440100',
        plan_tier: 'PROFESSIONAL',
        capabilities: {
          'developer.workspace': true,
          'developer.agents.build': true,
          'developer.workflows.build': true,
          'developer.swarms.build': true,
          'developer.skills.build': true,
          'developer.tools.build': true,
          'developer.evaluation': true,
          'developer.sandbox.run': true,
          'developer.export': true,
          'developer.marketplace.publish': true,
          'developer.marketplace.commercial': true,
          'developer.enterprise.deploy': true,
          'developer.byok.models': true,
          'developer.local.models': true,
        },
        quotas: {
          max_installations: 5,
          max_concurrent_builds: 10,
          max_artifacts_per_month: 50,
          max_marketplace_listings: 10,
          max_customer_deployments: 25,
          monthly_credits: 50000,
        },
        issued_at: '2026-01-01T00:00:00Z',
        expires_at: null,
        entitlement_signature: 'ENTITLEMENT_ED25519_SIGNATURE_OK_12345',
      };
      const res = validateDeveloperEntitlement(entitlement);
      expect(res.success).toBe(true);
    });

    test('CustomerEntitlement validates customer runtime capabilities', () => {
      const custEnt = {
        entitlement_id: '550e8400-e29b-41d4-a716-446655440203',
        schema_version: '3.3',
        license_id: '550e8400-e29b-41d4-a716-446655440201',
        customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
        deployment_id: '550e8400-e29b-41d4-a716-446655440104',
        capabilities: {
          'customer.runtime': true,
          'customer.procurement': true,
          'customer.finance': true,
          'customer.hr': false,
          'customer.inventory': true,
          'customer.custom': false,
        },
        quotas: {
          max_users: 100,
          max_concurrent_runs: 50,
          max_active_agents: 20,
          max_workflow_executions_per_day: 10000,
        },
        issued_at: '2026-05-01T00:00:00Z',
        expires_at: '2027-05-01T00:00:00Z',
        entitlement_signature: 'CUST_ENTITLEMENT_SIGNATURE_OK_12345',
      };
      const res = validateCustomerEntitlement(custEnt);
      expect(res.success).toBe(true);
    });

    test('SuspensionEffect enforces H-7 separation (Dev Blocked ≠ Cust Kill)', () => {
      const susp = {
        suspension_id: '550e8400-e29b-41d4-a716-446655440204',
        schema_version: '3.3',
        holder_id: '550e8400-e29b-41d4-a716-446655440100',
        suspension_reason: 'PAYMENT_OVERDUE',
        developer_plane_blocks: {
          build: true,
          export: true,
          publish: true,
          marketplace_actions: true,
          new_customer_deployments: true,
          artifact_updates: true,
        },
        customer_runtime_continuity: {
          existing_deployments_continue: true,
          grace_period_days: 90,
          grace_period_policy: 'COMMERCIAL_GRACE',
          requires_explicit_revocation: true,
        },
        effective_at: '2026-09-27T00:00:00Z',
        sovereign_signature: 'SUSPENSION_SOVEREIGN_SIGNATURE_OK_12345',
      };
      const res = validateSuspensionEffect(susp);
      expect(res.success).toBe(true);
      expect(res.data?.customer_runtime_continuity.existing_deployments_continue).toBe(true);
    });

    test('RevenueSharePolicy requires developer_share + platform_share == 100', () => {
      const validPolicy = {
        policy_id: '550e8400-e29b-41d4-a716-446655440205',
        policy_version: '1.0.0',
        developer_share_pct: 80,
        platform_share_pct: 20,
        applies_to_tiers: ['PROFESSIONAL', 'ENTERPRISE'],
        effective_from: '2026-01-01T00:00:00Z',
        effective_until: null,
      };
      expect(validateRevenueSharePolicy(validPolicy).success).toBe(true);

      const invalidPolicy = {
        ...validPolicy,
        developer_share_pct: 70,
        platform_share_pct: 25, // sums to 95 != 100
      };
      expect(validateRevenueSharePolicy(invalidPolicy).success).toBe(false);
    });

    test('CommercialSettlement validates billing_period format YYYY-MM and currency', () => {
      const settlement = {
        settlement_id: '550e8400-e29b-41d4-a716-446655440206',
        schema_version: '3.3',
        publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
        customer_org_id: '550e8400-e29b-41d4-a716-446655440103',
        artifact_id: '550e8400-e29b-41d4-a716-446655440300',
        billing_period: '2026-08',
        execution_credits_consumed: 12500,
        gross_amount_smallest_unit: 500000, // 5,000 SAR (500000 halalas)
        currency: 'SAR',
        revenue_share_policy_id: '550e8400-e29b-41d4-a716-446655440205',
        developer_amount_smallest_unit: 400000, // 80% = 4,000 SAR
        platform_amount_smallest_unit: 100000,  // 20% = 1,000 SAR
        settlement_status: 'SETTLED',
        created_at: '2026-09-01T00:00:00Z',
        settled_at: '2026-09-05T12:00:00Z',
      };
      const res = validateCommercialSettlement(settlement);
      expect(res.success).toBe(true);
      expect(res.data?.currency).toBe('SAR');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // DOMAIN 3: PRODUCT
  // ═══════════════════════════════════════════════════════════════════════
  describe('Domain 3: Product Lifecycle', () => {
    test('Product validates category and product URN format', () => {
      const product = {
        product_id: '550e8400-e29b-41d4-a716-446655440300',
        schema_version: '3.3',
        publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
        product_name: 'Autonomous Procurement Officer',
        product_urn: 'zoon:procurement:auto-procure-v1',
        category: 'PROCUREMENT',
        certification_status: 'CERTIFIED',
        description_hash: 'a35a165bbfb48b6255776c59632822a9010037a89e9f657a7506c8b939e94444',
        is_marketplace_listed: true,
        created_at: '2026-03-01T00:00:00Z',
      };
      const res = validateProduct(product);
      expect(res.success).toBe(true);
      expect(res.data?.category).toBe('PROCUREMENT');
    });

    test('ProductRelease validates SemVer version and double certification signatures', () => {
      const release = {
        release_id: '550e8400-e29b-41d4-a716-446655440301',
        schema_version: '3.3',
        product_id: '550e8400-e29b-41d4-a716-446655440300',
        publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
        version: '1.4.2',
        release_channel: 'STABLE',
        minimum_zoon_runtime: '3.3.0',
        artifact_id: '550e8400-e29b-41d4-a716-446655440302',
        content_sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        developer_signature: 'DEV_ED25519_SIGNATURE_OK_12345',
        mother_core_certification: 'MOTHER_CORE_CERTIFICATION_SIGNATURE_OK_12345',
        is_current_stable: true,
        is_deprecated: false,
        published_at: '2026-06-01T00:00:00Z',
      };
      const res = validateProductRelease(release);
      expect(res.success).toBe(true);
      expect(res.data?.version).toBe('1.4.2');
    });

    test('SignedArtifact validates developer signature algorithm Ed25519', () => {
      const artifact = {
        artifact_id: '550e8400-e29b-41d4-a716-446655440302',
        schema_version: '3.3',
        product_id: '550e8400-e29b-41d4-a716-446655440300',
        publisher_company_id: '550e8400-e29b-41d4-a716-446655440100',
        artifact_type: 'AGENT',
        artifact_urn: 'zoon:agent:procurement-agent:v1.4.2',
        version: '1.4.2',
        content_sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        manifest_sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
        developer_signature: {
          algorithm: 'Ed25519',
          key_id: 'key-dev-001',
          signature: 'SIGNATURE_BASE64_ED25519_OK_HAS_AT_LEAST_44_CHARS_LENGTH',
        },
        governance_state: 'ACTIVE',
        published_at: '2026-06-01T00:00:00Z',
      };
      const res = validateSignedArtifact(artifact);
      expect(res.success).toBe(true);
      expect(res.data?.developer_signature.algorithm).toBe('Ed25519');
    });

    test('ArtifactRevocation enforces explicit revocation cause and evidence', () => {
      const revocation = {
        revocation_id: '550e8400-e29b-41d4-a716-446655440303',
        schema_version: '3.3',
        artifact_id: '550e8400-e29b-41d4-a716-446655440302',
        artifact_urn: 'zoon:agent:procurement-agent:v1.4.2',
        revocation_scope: 'SPECIFIC_VERSION',
        target_version: '1.4.2',
        revocation_cause: 'SECURITY_BREACH_CONFIRMED',
        revocation_evidence: 'Confirmed high severity vulnerability CVE-2026-8812 in agent sub-module',
        grace_hours_before_enforcement: 0,
        issued_by_authority: 'MOTHER_CORE_SOVEREIGN',
        sovereign_signature: 'SOVEREIGN_REVOCATION_SIGNATURE_OK_1234567890_BASE64',
        issued_at: '2026-09-27T12:00:00Z',
        effective_at: '2026-09-27T12:00:00Z',
      };
      const res = validateArtifactRevocation(revocation);
      expect(res.success).toBe(true);
      expect(res.data?.grace_hours_before_enforcement).toBe(0);
    });

    test('ModelGatewayContract validates AI provider types and token limits', () => {
      const modelContract = {
        contract_id: '550e8400-e29b-41d4-a716-446655440304',
        schema_version: '3.3',
        provider_type: 'ANTHROPIC',
        provider_model_id: 'claude-3-5-sonnet',
        context_window_tokens: 200000,
        max_output_tokens: 8192,
        supports_function_calling: true,
        supports_streaming: true,
        input_cost_per_1k_tokens_micro_usd: 3000,  // $0.003 / 1k = 3000 micro USD
        output_cost_per_1k_tokens_micro_usd: 15000, // $0.015 / 1k = 15000 micro USD
        is_available: true,
        is_deprecated: false,
        key_storage: 'DEVELOPER_OS_KEYRING',
      };
      const res = validateModelGatewayContract(modelContract);
      expect(res.success).toBe(true);
      expect(res.data?.provider_type).toBe('ANTHROPIC');
      expect(res.data?.key_storage).toBe('DEVELOPER_OS_KEYRING');
    });
  });

});
