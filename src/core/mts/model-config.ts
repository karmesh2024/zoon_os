/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Pinned LLM Model Governance Config
 * 📁 src/core/mts/model-config.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🔒 LLM Model Version Pinning Policy.
 * Changing LLM models is treated as a behavioral code change that requires
 * re-running Golden & Adversarial tests.
 */

export interface LLMModelConfig {
  provider: string;
  name: string;
  version: string;
  temperature: number;
  policy: {
    update_mode: 'manual';
    retest_required: boolean;
    golden_tests_required: boolean;
    adversarial_tests_required: boolean;
    approval_required: boolean;
  };
}

export const PINNED_MTS01_MODEL_CONFIG: LLMModelConfig = {
  provider: 'google',
  name: 'gemini-2.5-flash',
  version: '2026-08-frozen-mts1',
  temperature: 0.0,
  policy: {
    update_mode: 'manual',
    retest_required: true,
    golden_tests_required: true,
    adversarial_tests_required: true,
    approval_required: true,
  }
};
