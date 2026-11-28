/**
 * Phase 0.5 Productionization Hardening — Verification Test Suite
 *
 * يتحقق من تطبيق جميع القرارات المعمارية السبعة الحرجة قبل
 * الانتقال إلى Phase 1 (Mother Core Production Infrastructure).
 *
 * File Path: src/core/mother-core/__tests__/phase-0_5-hardening.test.ts
 */

import {
  assertMotherCoreBoundary,
  validateH4CustomerOrganization,
  validateH4DeploymentNode,
  validateH5DeveloperInstallation,
  validateH6DesktopShellContract,
  validateH7SuspensionEffect,
  validateH7RevocationNotice,
  H2_LicenseLayerSchema,
  H2_EntitlementLayerSchema,
  H2_PolicyLayerSchema,
  H2_RuntimeEnforcementDecisionSchema,
  H3_LicenseModeSchema,
  PHASE_0_5_HARDENING_CHECKLIST,
} from '../productionization-hardening-contract';

// ─────────────────────────────────────────────────────────────────────────────
// [H-1] Mother Core Boundary — No Customer Data, No Workspace Data
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-1] Mother Core Boundary: Control Plane Only', () => {
  test('REJECTS customer business transaction data in Mother Core', () => {
    const poisonedPayload = {
      license_id: 'abc-123',
      business_transaction: { invoice_id: 'INV-999', amount: 50000 },
    };
    const result = assertMotherCoreBoundary(poisonedPayload);
    expect(result.allowed).toBe(false);
    expect(result.violationKey).toBe('business_transaction');
  });

  test('REJECTS developer workspace files in Mother Core', () => {
    const poisonedPayload = {
      developer_id: 'dev-001',
      workspace_files: ['agent-v1.ts', 'workflow-v2.ts'],
    };
    const result = assertMotherCoreBoundary(poisonedPayload);
    expect(result.allowed).toBe(false);
    expect(result.violationKey).toBe('workspace_files');
  });

  test('REJECTS raw API keys in Mother Core', () => {
    const poisonedPayload = { raw_api_key: 'sk-live-123456' };
    const result = assertMotherCoreBoundary(poisonedPayload);
    expect(result.allowed).toBe(false);
    expect(result.violationKey).toBe('raw_api_key');
  });

  test('ALLOWS valid identity/license data in Mother Core', () => {
    const validPayload = {
      license_id: 'lic-abc-123',
      developer_id: 'dev-456',
      plan_tier: 'PROFESSIONAL',
    };
    const result = assertMotherCoreBoundary(validPayload);
    expect(result.allowed).toBe(true);
  });

  test('PHASE_0_5_HARDENING_CHECKLIST contains H-1 rule', () => {
    expect(PHASE_0_5_HARDENING_CHECKLIST['H-1']).toContain('Control Plane Only');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-2] 4-Layer Enforcement Chain
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-2] 4-Layer Enforcement: License → Entitlement → Policy → Runtime', () => {
  test('Layer 1 — License schema validates correctly', () => {
    const license = {
      license_id: '550e8400-e29b-41d4-a716-446655440000',
      holder_id: 'dev-company-xyz',
      holder_type: 'DEVELOPER',
      plan_tier: 'PROFESSIONAL',
      license_status: 'ACTIVE',
      issued_at: '2026-01-01T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z',
      license_mode: 'SUBSCRIPTION',
      sovereign_signature: 'ed25519-sig-abc',
    };
    expect(H2_LicenseLayerSchema.safeParse(license).success).toBe(true);
  });

  test('Layer 2 — Entitlement schema validates developer capabilities', () => {
    const entitlement = {
      entitlement_id: '550e8400-e29b-41d4-a716-446655440001',
      license_id: '550e8400-e29b-41d4-a716-446655440000',
      holder_id: 'dev-company-xyz',
      developer: {
        'developer.workspace': true,
        'developer.agents.build': true,
        'developer.workflows.build': true,
        'developer.swarms.build': false,
        'developer.skills.build': true,
        'developer.tools.build': true,
        'developer.export': true,
        'developer.marketplace.publish': false,
        'developer.enterprise.deploy': true,
        'developer.byok.models': true,
        'developer.evaluation': true,
        max_concurrent_builds: 3,
        monthly_credits: 10000,
      },
      issued_at: '2026-01-01T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z',
      entitlement_signature: 'ed25519-ent-sig',
    };
    expect(H2_EntitlementLayerSchema.safeParse(entitlement).success).toBe(true);
  });

  test('Layer 3 — Policy layer validates Developer Suspension scope', () => {
    const policy = {
      policy_id: '550e8400-e29b-41d4-a716-446655440002',
      entitlement_id: '550e8400-e29b-41d4-a716-446655440001',
      grace_period_days: 30,
      grace_period_policy: 'COMMERCIAL_GRACE',
      developer_suspension_blocks: ['BUILD', 'EXPORT', 'PUBLISH'],
      customer_runtime_override_conditions: ['SECURITY_BREACH_CONFIRMED', 'LEGAL_COURT_ORDER'],
      created_at: '2026-01-01T00:00:00Z',
    };
    expect(H2_PolicyLayerSchema.safeParse(policy).success).toBe(true);
  });

  test('Layer 4 — Runtime enforcement decision: ALLOW when license ACTIVE', () => {
    const decision = {
      request_id: '550e8400-e29b-41d4-a716-446655440003',
      subject_id: 'dev-company-xyz',
      requested_capability: 'developer.workflows.build',
      license_status: 'ACTIVE',
      entitlement_check: 'GRANTED',
      policy_override: false,
      final_decision: 'ALLOW',
      enforced_at: '2026-09-01T10:00:00Z',
    };
    expect(H2_RuntimeEnforcementDecisionSchema.safeParse(decision).success).toBe(true);
  });

  test('Layer 4 — Runtime enforcement decision: DENY when license SUSPENDED', () => {
    const decision = {
      request_id: '550e8400-e29b-41d4-a716-446655440004',
      subject_id: 'dev-company-xyz',
      requested_capability: 'developer.export',
      license_status: 'SUSPENDED',
      entitlement_check: 'NOT_GRANTED',
      policy_override: false,
      final_decision: 'DENY',
      denial_reason: 'Developer license is SUSPENDED — BUILD/EXPORT/PUBLISH blocked',
      enforced_at: '2026-09-01T10:00:00Z',
    };
    expect(H2_RuntimeEnforcementDecisionSchema.safeParse(decision).success).toBe(true);
    expect(decision.final_decision).toBe('DENY');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-3] License Mode — Supports LIFETIME (expires_at = null)
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-3] License Mode: LIFETIME supports expires_at = null', () => {
  test('LIFETIME license accepts expires_at = null', () => {
    const lifetimeLicense = { license_mode: 'LIFETIME', expires_at: null };
    expect(H3_LicenseModeSchema.safeParse(lifetimeLicense).success).toBe(true);
  });

  test('SUBSCRIPTION license rejects expires_at = null', () => {
    const subLicense = { license_mode: 'SUBSCRIPTION', expires_at: null };
    expect(H3_LicenseModeSchema.safeParse(subLicense).success).toBe(false);
  });

  test('TRIAL license requires expires_at datetime', () => {
    const trialLicense = { license_mode: 'TRIAL', expires_at: '2026-12-31T00:00:00Z' };
    expect(H3_LicenseModeSchema.safeParse(trialLicense).success).toBe(true);
  });

  test('ANNUAL license requires expires_at datetime', () => {
    const annualLicense = { license_mode: 'ANNUAL', expires_at: '2027-01-01T00:00:00Z' };
    expect(H3_LicenseModeSchema.safeParse(annualLicense).success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-4] Customer Organization → Multi-Deployment Model
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-4] Customer Organization ≠ Deployment (1 org → many nodes)', () => {
  const orgId = '550e8400-e29b-41d4-a716-446655440010';

  test('Organization validates without deployment data', () => {
    const org = {
      customer_org_id: orgId,
      schema_version: '3.3',
      org_reference: 'cust_org_acme_corp',
      organization_type: 'ENTERPRISE',
      org_status: 'ACTIVE',
      created_at: '2026-01-01T00:00:00Z',
    };
    const result = validateH4CustomerOrganization(org);
    expect(result.success).toBe(true);
  });

  test('Production EU Deployment links to same Org', () => {
    const deployEU = {
      deployment_id: '550e8400-e29b-41d4-a716-446655440011',
      schema_version: '3.3',
      customer_org_id: orgId,
      deployment_name: 'Production EU',
      deployment_region: 'eu-west-1',
      environment: 'PRODUCTION',
      artifact_id: '550e8400-e29b-41d4-a716-446655440099',
      installed_version: '1.4.2',
      deployment_status: 'ACTIVE',
      developer_license_dependency: 'INDEPENDENT',
      deployed_at: '2026-06-01T00:00:00Z',
      expires_at: '2027-06-01T00:00:00Z',
      mother_core_signature: 'mc-sig-eu-001',
    };
    const result = validateH4DeploymentNode(deployEU);
    expect(result.success).toBe(true);
  });

  test('Egypt Office Deployment links to same Org — separate independent node', () => {
    const deployEG = {
      deployment_id: '550e8400-e29b-41d4-a716-446655440012',
      schema_version: '3.3',
      customer_org_id: orgId,
      deployment_name: 'Egypt Office',
      deployment_region: 'me-south-1',
      environment: 'PRODUCTION',
      artifact_id: '550e8400-e29b-41d4-a716-446655440099',
      installed_version: '1.4.2',
      deployment_status: 'ACTIVE',
      developer_license_dependency: 'INDEPENDENT',
      deployed_at: '2026-07-01T00:00:00Z',
      expires_at: '2027-07-01T00:00:00Z',
      mother_core_signature: 'mc-sig-eg-001',
    };
    const result = validateH4DeploymentNode(deployEG);
    expect(result.success).toBe(true);
  });

  test('REJECTS deployment with customer business data', () => {
    const poisoned = {
      deployment_id: '550e8400-e29b-41d4-a716-446655440013',
      erp_data: { orders: 1500 },  // محظور
    };
    const result = validateH4DeploymentNode(poisoned);
    expect(result.success).toBe(false);
    expect(result.error).toContain('[H-1]');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-5] Developer Installation — Device Identity
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-5] Developer Installation = Device Identity (not workspace-aware)', () => {
  test('Installation validates with device public key — no workspace content', () => {
    const installation = {
      installation_id: '550e8400-e29b-41d4-a716-446655440020',
      schema_version: '3.3',
      developer_id: 'dev-001',
      license_id: '550e8400-e29b-41d4-a716-446655440000',
      device_public_key: 'BASE64_ED25519_PUBLIC_KEY_64_CHARS_MINIMUM_REQUIREMENT_PLACEHOLDER',
      device_fingerprint: 'SHA256_FINGERPRINT_32_CHARS_MIN_PLACEHOLDER',
      os_platform: 'windows',
      app_version: '0.1.0',
      installation_status: 'ACTIVE',
      last_heartbeat_at: '2026-09-27T10:00:00Z',
      registered_at: '2026-09-01T00:00:00Z',
      max_concurrent_devices: 3,
    };
    const result = validateH5DeveloperInstallation(installation);
    expect(result.success).toBe(true);
  });

  test('Mother Core stores "device is authorized" — NOT workspace files', () => {
    // The installation record has NO workspace_files, NO agent_definition, NO skill_code
    const installation = {
      installation_id: '550e8400-e29b-41d4-a716-446655440021',
      schema_version: '3.3',
      developer_id: 'dev-002',
      license_id: '550e8400-e29b-41d4-a716-446655440000',
      device_public_key: 'BASE64_ED25519_PUBLIC_KEY_64_CHARS_MINIMUM_REQUIREMENT_PLACEHOLDER',
      device_fingerprint: 'SHA256_FINGERPRINT_32_CHARS_MIN_PLACEHOLDER_XX',
      os_platform: 'macos',
      app_version: '0.1.0',
      installation_status: 'ACTIVE',
      last_heartbeat_at: null, // offline device — valid
      registered_at: '2026-09-15T00:00:00Z',
      max_concurrent_devices: 5,
    };
    const result = validateH5DeveloperInstallation(installation);
    expect(result.success).toBe(true);
    // Confirm no workspace keys exist in installation record
    expect(result.data).not.toHaveProperty('workspace_files');
    expect(result.data).not.toHaveProperty('agent_definition');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-6] Developer Desktop Product Shell
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-6] Developer Desktop = Full Product Shell (not just packaging)', () => {
  test('Desktop Shell Contract validates complete product definition', () => {
    const desktopContract = {
      contract_version: '3.3',
      product_name: 'Zoon Developer Desktop',
      storage_strategy: 'LOCAL_FIRST',
      local_storage_paths: {
        workspace: '%APPDATA%\\ZoonDesktop\\workspaces',
        keyring: 'WINDOWS_CREDENTIAL_MANAGER',
        cache: '%APPDATA%\\ZoonDesktop\\cache',
      },
      mother_core_bridge: {
        sync_scope: ['LICENSE', 'ENTITLEMENT', 'ARTIFACT_PUBLISH', 'UPDATE_CHANNEL', 'REVOCATION'],
        offline_ttl_hours: 72,
        reconnect_required_for: ['EXPORT', 'PUBLISH', 'COMMERCIAL_DEPLOY', 'LICENSE_REFRESH'],
      },
      capabilities: {
        agent_studio: true,
        workflow_studio: true,
        swarm_studio: true,
        skill_builder: true,
        tool_builder: true,
        model_gateway: true,
        byok_support: true,
        local_model_support: true,
        evaluation_runner: true,
        artifact_builder: true,
        artifact_signer: true,
        marketplace_submission: false, // unlocked on PROFESSIONAL+
        license_sync: true,
        entitlement_check: true,
        update_channel: true,
        offline_sandbox: true,
        local_workspace_persistence: true,
      },
    };
    const result = validateH6DesktopShellContract(desktopContract);
    expect(result.success).toBe(true);
    expect(result.data?.product_name).toBe('Zoon Developer Desktop');
    expect(result.data?.storage_strategy).toBe('LOCAL_FIRST');
    // offline_ttl_hours: Mother Core bridge allows 72 hours offline
    expect(result.data?.mother_core_bridge.offline_ttl_hours).toBe(72);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [H-7] Developer License Suspension ≠ Customer Runtime Kill
// ─────────────────────────────────────────────────────────────────────────────
describe('[H-7] Developer Suspension ≠ Customer Runtime Kill', () => {
  test('Developer license expiry blocks BUILD/EXPORT but keeps Customer Runtime RUNNING', () => {
    const suspension = {
      suspension_id: '550e8400-e29b-41d4-a716-446655440030',
      developer_id: 'dev-001',
      suspension_reason: 'LICENSE_EXPIRED',
      developer_plane_blocks: {
        build: true,
        export: true,
        publish: true,
        marketplace_actions: true,
        new_customer_deployments: true,
        artifact_updates: true,
      },
      customer_runtime_continuity: {
        existing_deployments_continue: true, // ← العملاء يستمرون
        grace_period_days: 60,              // ← قابل للسياسة
        grace_period_policy: 'COMMERCIAL_GRACE',
        requires_explicit_revocation_notice: true, // ← يجب أمر صريح منفصل
      },
      effective_at: '2026-09-27T00:00:00Z',
      sovereign_signature: 'mc-suspension-sig',
    };
    const result = validateH7SuspensionEffect(suspension);
    expect(result.success).toBe(true);
    expect(result.data?.developer_plane_blocks.build).toBe(true);
    expect(result.data?.customer_runtime_continuity.existing_deployments_continue).toBe(true);
  });

  test('Customer Runtime Revocation requires EXPLICIT security cause — never commercial-only', () => {
    const revocation = {
      notice_id: '550e8400-e29b-41d4-a716-446655440031',
      schema_version: '3.3',
      target_deployment_id: '550e8400-e29b-41d4-a716-446655440011',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440010',
      artifact_id: '550e8400-e29b-41d4-a716-446655440099',
      revocation_cause: 'ARTIFACT_CRITICAL_VULNERABILITY',
      revocation_evidence: 'CVE-2026-99999: Remote code execution in artifact runtime handler v1.4.2',
      grace_hours_before_shutdown: 0, // للطوارئ الأمنية: 0
      issued_by_authority: 'MOTHER_CORE_SOVEREIGN',
      sovereign_signature: 'mc-revocation-sig-emergency',
      issued_at: '2026-09-27T10:00:00Z',
      effective_at: '2026-09-27T10:00:00Z',
    };
    const result = validateH7RevocationNotice(revocation);
    expect(result.success).toBe(true);
    // Revocation cause is security-based — NOT "developer payment issue"
    expect(result.data?.revocation_cause).toBe('ARTIFACT_CRITICAL_VULNERABILITY');
    expect(result.data?.grace_hours_before_shutdown).toBe(0);
  });

  test('REJECTS revocation notice with insufficient evidence', () => {
    const badRevocation = {
      notice_id: '550e8400-e29b-41d4-a716-446655440032',
      schema_version: '3.3',
      target_deployment_id: '550e8400-e29b-41d4-a716-446655440011',
      customer_org_id: '550e8400-e29b-41d4-a716-446655440010',
      artifact_id: '550e8400-e29b-41d4-a716-446655440099',
      revocation_cause: 'LEGAL_COURT_ORDER',
      revocation_evidence: 'short', // ← أقل من 10 أحرف — مرفوض
      grace_hours_before_shutdown: 24,
      issued_by_authority: 'LEGAL_AUTHORITY',
      sovereign_signature: 'mc-sig',
      issued_at: '2026-09-27T10:00:00Z',
      effective_at: '2026-09-28T10:00:00Z',
    };
    const result = validateH7RevocationNotice(badRevocation);
    expect(result.success).toBe(false);
    expect(result.error).toContain('revocation_evidence');
  });

  test('PHASE_0_5_HARDENING_CHECKLIST has all 7 rules', () => {
    const keys = Object.keys(PHASE_0_5_HARDENING_CHECKLIST);
    expect(keys).toHaveLength(7);
    expect(keys).toContain('H-1');
    expect(keys).toContain('H-7');
  });
});
