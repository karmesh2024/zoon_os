/**
 * Zoon Enterprise AI OS v3.2 — Phase D10: Native Distribution Hardening & Governance Tests
 *
 * File: src/core/desktop/__tests__/d10-distribution-hardening.test.ts
 */

import {
  DESKTOP_CONSTITUTIONAL_MANDATE,
  DesktopConstitutionalContract,
  ArtifactRevocationNotice,
  ZoonProductIdentitySchema,
  ZoonProductChannelSchema,
  ZoonModelProviderContractSchema,
} from '../desktop-constitutional-contract';

describe('Phase D10 — Native Distribution Hardening & Sovereign Governance Tests', () => {

  describe('1. Constitutional Principle 7 Verification', () => {
    test('DESKTOP_CONSTITUTIONAL_MANDATE contains Principle 7', () => {
      const p7 = DESKTOP_CONSTITUTIONAL_MANDATE.principles.find((p) =>
        p.includes('Developer License ≠ Customer Deployment License')
      );
      expect(p7).toBeDefined();
    });

    test('Customer Deployment Runtime STAYS ALIVE when Developer License is revoked (Unrevoked Artifact)', () => {
      const decision = DesktopConstitutionalContract.authorizeCustomerRuntimeArtifact({
        artifactId: 'art_procurement_bot_101',
        artifactHash: 'hash_abc123456789',
        developerId: 'dev_acme_corp',
        isDeveloperLicenseRevoked: true, // Developer was suspended/revoked!
        activeArtifactRevocations: [],  // No explicit artifact revocation
        customerLicenseValid: true,     // Customer license is valid
      });

      expect(decision.allowed).toBe(true);
      expect(decision.reason).toContain('CUSTOMER_RUNTIME_ALLOWED_UNDER_PRINCIPLE_7');
    });

    test('Customer Deployment Runtime IS BLOCKED when an explicit Artifact Revocation Notice is issued', () => {
      const revocationNotice: ArtifactRevocationNotice = {
        revocation_id: '550e8400-e29b-41d4-a716-446655440000',
        artifact_id: 'art_malicious_bot_999',
        artifact_hash: 'hash_bad_payload_666',
        developer_id: 'dev_rogue_user',
        reason: 'MALICIOUS_ARTIFACT',
        description: 'Artifact contains unverified outbound telemetry network call.',
        revoked_at: new Date().toISOString(),
        issued_by: 'ZOON_MOTHER_CORE_SECURITY_SOVEREIGN',
        signature: 'sig_ed25519_sovereign_revocation_hash_bytes',
      };

      const decision = DesktopConstitutionalContract.authorizeCustomerRuntimeArtifact({
        artifactId: 'art_malicious_bot_999',
        artifactHash: 'hash_bad_payload_666',
        developerId: 'dev_rogue_user',
        isDeveloperLicenseRevoked: false,
        activeArtifactRevocations: [revocationNotice],
        customerLicenseValid: true,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toContain('ARTIFACT_REVOKED[MALICIOUS_ARTIFACT]');
    });

    test('Customer Deployment Runtime IS BLOCKED when Customer License itself is expired/invalid', () => {
      const decision = DesktopConstitutionalContract.authorizeCustomerRuntimeArtifact({
        artifactId: 'art_valid_bot_101',
        artifactHash: 'hash_good_123',
        developerId: 'dev_good_user',
        isDeveloperLicenseRevoked: false,
        activeArtifactRevocations: [],
        customerLicenseValid: false, // Expired customer deployment license
      });

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toContain('CUSTOMER_LICENSE_INVALID');
    });
  });

  describe('2. Zoon Product Identity & Channels Validation', () => {
    test('Validates complete ZoonProductIdentity schema', () => {
      const validIdentity = {
        product_type: 'DEVELOPER' as const,
        organization_id: 'org_acme_dev',
        tenant_id: 'tenant_dev_primary',
        device_id: 'device_win_pc_88',
        license_id: 'lic_dev_pro_99',
        entitlement_token_id: '550e8400-e29b-41d4-a716-446655440000',
        release_version: '1.0.0-beta.1',
        product_channel: 'STABLE' as const,
        capability_pack_ids: ['cap_agent_builder', 'cap_workflow_studio'],
        policy_version: 'D10-POLICY-2026.1',
      };

      const parseResult = ZoonProductIdentitySchema.safeParse(validIdentity);
      expect(parseResult.success).toBe(true);
    });

    test('Validates Product Channels enum (ALPHA, BETA, STABLE, CONTROLLED)', () => {
      const channels = ['ALPHA', 'BETA', 'STABLE', 'CONTROLLED'];
      channels.forEach((channel) => {
        expect(ZoonProductChannelSchema.safeParse(channel).success).toBe(true);
      });
      expect(ZoonProductChannelSchema.safeParse('NIGHTLY_UNTESTED').success).toBe(false);
    });
  });

  describe('3. Zoon Model Provider Contract Abstraction Interface', () => {
    test('Validates ZoonModelProviderContract schema for external, local, and hosted providers', () => {
      const openAiProvider = {
        id: 'prov_openai_v1',
        model_id: 'gpt-4o',
        capabilities: ['text_generation', 'function_calling', 'structured_outputs'],
        context_window: 128000,
        pricing: {
          input_cost_per_token: 0.0000025,
          output_cost_per_token: 0.00001,
          currency: 'USD',
        },
        latency_class: 'LOW' as const,
        privacy_class: 'ZERO_RETENTION' as const,
        endpoint: 'https://api.openai.com/v1',
        authentication_type: 'CUSTOMER_BYOK' as const,
      };

      const localOllamaProvider = {
        id: 'prov_ollama_local',
        model_id: 'llama3:8b',
        capabilities: ['text_generation', 'local_offline'],
        context_window: 8192,
        pricing: {
          input_cost_per_token: 0,
          output_cost_per_token: 0,
          currency: 'USD',
        },
        latency_class: 'ULTRA_LOW' as const,
        privacy_class: 'LOCAL_DESKTOP' as const,
        endpoint: 'local://embedded',
        authentication_type: 'LOCAL_EMBEDDED' as const,
      };

      expect(ZoonModelProviderContractSchema.safeParse(openAiProvider).success).toBe(true);
      expect(ZoonModelProviderContractSchema.safeParse(localOllamaProvider).success).toBe(true);
    });
  });
});
