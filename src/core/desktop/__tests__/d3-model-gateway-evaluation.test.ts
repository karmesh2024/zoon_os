/**
 * Zoon Enterprise AI OS v3.2 — Phase D3 Test Suite
 *
 * File: src/core/desktop/__tests__/d3-model-gateway-evaluation.test.ts
 *
 * 🧪 TEST SUITE COVERAGE:
 * 1. Model Provider Registry & Descriptors (D3.1, D3.2)
 * 2. Entitlement-Guarded Model Gateway Dispatch (D3.2, D3.4)
 * 3. BYOK Route Controller & Local Secret Vault Link (D3.3)
 * 4. Fallback Provider Execution Chain (D3.6)
 * 5. Local Evaluation Engine & Performance Benchmarks (D3.5)
 * 6. Revocation Lockout Enforcement on Model Calls (D3.7)
 */

import { RealCryptoEngine } from '../../security/real-crypto-engine';
import {
  DesktopLicense,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DesktopConstitutionalViolationError,
} from '../desktop-constitutional-contract';
import {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
} from '../mother-core-auth-bridge';
import { DesktopWorkspaceStorageEngine } from '../desktop-workspace-storage';
import {
  DesktopModelGateway,
  DesktopLocalEvaluationEngine,
  SUPPORTED_MODEL_REGISTRY,
} from '../desktop-model-gateway';

describe('🏛️ Phase D3 — Model Gateway & Local Evaluation Engine Test Suite', () => {
  const TEST_OWNER_ID = 'dev_ai_architect_9900';
  const TEST_LICENSE_ID = 'lic_zoon_pro_9900';

  let deviceId: string;
  let devLicense: DesktopLicense;

  beforeEach(() => {
    MotherCoreAuthBridge.clearAll();
    DesktopWorkspaceStorageEngine.clearAll();
    DesktopModelGateway.clearAll();
    DesktopLocalEvaluationEngine.clearAll();

    // 1. Create valid signed license
    const validFrom = new Date(Date.now() - 3600 * 1000).toISOString();
    const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

    const sigPayload = `${TEST_LICENSE_ID}:${TEST_OWNER_ID}:PROFESSIONAL:${validUntil}`;
    const privateKey = (MotherCoreSovereignServiceMock as unknown as { motherCoreKeyPair: { private_key_pem: string } })
      .motherCoreKeyPair?.private_key_pem;

    const { signatureHex, keyId } = RealCryptoEngine.signEd25519(
      sigPayload,
      privateKey || RealCryptoEngine.generateEd25519KeyPair('temp').private_key_pem
    );

    devLicense = {
      license_id: TEST_LICENSE_ID,
      owner_id: TEST_OWNER_ID,
      license_type: 'DEVELOPER',
      desktop_type: 'DEVELOPER_DESKTOP',
      plan: 'PROFESSIONAL',
      valid_from: validFrom,
      valid_until: validUntil,
      grace_period_days: 7,
      max_devices: 3,
      issued_at: validFrom,
      issued_by: 'ZOON_MOTHER_CORE',
      signature: signatureHex,
      signature_key_id: keyId,
    };

    MotherCoreSovereignServiceMock.registerLicense(devLicense);

    // 2. Establish trust & sync entitlements
    const trust = MotherCoreAuthBridge.establishDeviceTrust({
      owner_id: TEST_OWNER_ID,
      device_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
      runtime_version: '3.2.0-d3',
    });

    deviceId = trust.device_id;

    MotherCoreAuthBridge.syncEntitlements({
      device_id: deviceId,
      license: devLicense,
      entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
    });
  });

  // ==========================================================================
  // 1. MODEL PROVIDER REGISTRY & DESCRIPTORS
  // ==========================================================================

  describe('1. Model Provider Registry & Descriptors (D3.1)', () => {

    it('should register supported models with accurate context windows and capability descriptors', () => {
      expect(SUPPORTED_MODEL_REGISTRY['gpt-4o']).toBeDefined();
      expect(SUPPORTED_MODEL_REGISTRY['gpt-4o'].context_window_tokens).toBe(128_000);
      expect(SUPPORTED_MODEL_REGISTRY['gpt-4o'].supports_vision).toBe(true);

      expect(SUPPORTED_MODEL_REGISTRY['claude-3-5-sonnet']).toBeDefined();
      expect(SUPPORTED_MODEL_REGISTRY['claude-3-5-sonnet'].provider).toBe('anthropic');

      expect(SUPPORTED_MODEL_REGISTRY['local-llama-3'].provider).toBe('local_ollama');
      expect(SUPPORTED_MODEL_REGISTRY['local-llama-3'].cost_tier).toBe('FREE');
    });
  });

  // ==========================================================================
  // 2. ENTITLEMENT-GUARDED MODEL DISPATCH
  // ==========================================================================

  describe('2. Entitlement-Guarded Model Gateway Dispatch (D3.2)', () => {

    it('should dispatch prompt via Model Gateway when device is entitled and return Zero-PII telemetry', () => {
      // Store local BYOK secret
      DesktopWorkspaceStorageEngine.storeBYOKSecret(deviceId, 'openai', 'sk-test-openai-key-999');

      const dispatchResult = DesktopModelGateway.dispatch({
        device_id: deviceId,
        model_id: 'gpt-4o',
        prompt: 'Analyze enterprise ERP ledger for anomalies',
        system_prompt: 'You are a financial AI agent.',
        temperature: 0.2,
      });

      expect(dispatchResult.dispatch_id).toMatch(/^gw_disp_/);
      expect(dispatchResult.model_id).toBe('gpt-4o');
      expect(dispatchResult.provider).toBe('openai');
      expect(dispatchResult.completion_text).toContain('ZOON_MODEL_GATEWAY_COMPLETION');
      expect(dispatchResult.total_tokens).toBeGreaterThan(0);
      expect(dispatchResult.telemetry_hash).toHaveLength(64);
    });

    it('should route local model calls (Ollama) without requiring external BYOK key', () => {
      const dispatchResult = DesktopModelGateway.dispatch({
        device_id: deviceId,
        model_id: 'local-llama-3',
        prompt: 'Offline prompt for local llama model',
      });

      expect(dispatchResult.model_id).toBe('local-llama-3');
      expect(dispatchResult.provider).toBe('local_ollama');
      expect(dispatchResult.used_fallback).toBe(false);
    });
  });

  // ==========================================================================
  // 3. BYOK ROUTE CONTROLLER & LOCAL VAULT LINK
  // ==========================================================================

  describe('3. BYOK Route Controller & Local Vault Link (D3.3)', () => {

    it('should retrieve provider API key from local vault transiently', () => {
      DesktopWorkspaceStorageEngine.storeBYOKSecret(deviceId, 'anthropic', 'sk-ant-prod-key-888');

      const dispatchResult = DesktopModelGateway.dispatch({
        device_id: deviceId,
        model_id: 'claude-3-5-sonnet',
        prompt: 'Summarize architectural specifications',
      });

      expect(dispatchResult.provider).toBe('anthropic');
      expect(dispatchResult.model_id).toBe('claude-3-5-sonnet');
    });
  });

  // ==========================================================================
  // 4. FALLBACK PROVIDER EXECUTION CHAIN
  // ==========================================================================

  describe('4. Fallback Provider Execution Chain (D3.4)', () => {

    it('should automatically trigger fallback model if primary BYOK key is missing', () => {
      // Do NOT store Anthropic key -> request claude-3-5-sonnet with fallback to local-llama-3
      const dispatchResult = DesktopModelGateway.dispatch({
        device_id: deviceId,
        model_id: 'claude-3-5-sonnet',
        prompt: 'Complex reasoning prompt requiring fallback',
        fallback_model_id: 'local-llama-3',
      });

      expect(dispatchResult.used_fallback).toBe(true);
      expect(dispatchResult.model_id).toBe('local-llama-3');
      expect(dispatchResult.provider).toBe('local_ollama');
    });
  });

  // ==========================================================================
  // 5. LOCAL EVALUATION ENGINE & BENCHMARKS
  // ==========================================================================

  describe('5. Local Evaluation Engine & Performance Benchmarks (D3.5)', () => {

    it('should generate local evaluation report with latency, tokens per second, and quality score', () => {
      const dispatchResult = DesktopModelGateway.dispatch({
        device_id: deviceId,
        model_id: 'gpt-4o-mini',
        prompt: 'Evaluate code performance',
      });

      const report = DesktopLocalEvaluationEngine.evaluateDispatch(dispatchResult);

      expect(report.evaluation_id).toMatch(/^eval_/);
      expect(report.model_id).toBe('gpt-4o-mini');
      expect(report.tokens_per_second).toBeGreaterThan(0);
      expect(report.quality_score).toBeGreaterThan(0.5);
      expect(report.compliance_passed).toBe(true);
    });
  });

  // ==========================================================================
  // 6. REVOCATION LOCKOUT ENFORCEMENT
  // ==========================================================================

  describe('6. Revocation Lockout Enforcement on Model Calls (D3.6)', () => {

    it('should block model dispatch if device is REVOKED by Mother Core', () => {
      // Revoke device
      const trust = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: TEST_OWNER_ID,
        device_type: 'DEVELOPER_DESKTOP',
        os_platform: 'windows',
        runtime_version: '3.2.0-d3',
      });

      MotherCoreAuthBridge.processRevocationSignal(trust.device_id_hash, 'Revoked by Mother Core');

      expect(() => {
        DesktopModelGateway.dispatch({
          device_id: trust.device_id,
          model_id: 'gpt-4o',
          prompt: 'Attempt call on revoked device',
        });
      }).toThrow(DesktopConstitutionalViolationError);
    });
  });
});
