/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-C LLM Provider Telemetry & Cost Audit Engine
 * File Path: src/core/governance/llm-telemetry-adapter.ts
 *
 * ARCHITECTURAL MANDATE:
 *   1. Extract ACTUAL usage metadata from real LLM provider API responses (No simulated tokens).
 *   2. Compute official provider cost based on input, cached input, output, and reasoning tokens.
 *   3. Enforce $0.0000 cost & 0 tokens for Zoon Deterministic Fast-Path requests.
 *   4. Track 3 distinct latency tiers:
 *      - Capability Resolution Latency (Zoon engine)
 *      - LLM Provider Latency (Network HTTP call to LLM)
 *      - End-to-End Latency (Total execution pipeline)
 */

export interface ProviderPricing {
  model: string;
  provider: string;
  inputPerMillionUSD: number;
  cachedInputPerMillionUSD: number;
  outputPerMillionUSD: number;
}

export const PROVIDER_PRICING_TABLE: Record<string, ProviderPricing> = {
  'gpt-4o-mini': {
    model: 'gpt-4o-mini',
    provider: 'OpenAI',
    inputPerMillionUSD: 0.15,
    cachedInputPerMillionUSD: 0.075,
    outputPerMillionUSD: 0.60,
  },
  'gpt-4o': {
    model: 'gpt-4o',
    provider: 'OpenAI',
    inputPerMillionUSD: 2.50,
    cachedInputPerMillionUSD: 1.25,
    outputPerMillionUSD: 10.00,
  },
  'claude-3-5-sonnet': {
    model: 'claude-3-5-sonnet',
    provider: 'Anthropic',
    inputPerMillionUSD: 3.00,
    cachedInputPerMillionUSD: 0.30,
    outputPerMillionUSD: 15.00,
  },
  'gemini-1.5-flash': {
    model: 'gemini-1.5-flash',
    provider: 'Google',
    inputPerMillionUSD: 0.075,
    cachedInputPerMillionUSD: 0.01875,
    outputPerMillionUSD: 0.30,
  },
};

export interface RawProviderUsageResponse {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_tokens_details?: {
    cached_tokens?: number;
    audio_tokens?: number;
  };
  completion_tokens_details?: {
    reasoning_tokens?: number;
  };
  // Anthropic format
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
}

export interface LLMTelemetryRecord {
  llm_call_id: string;
  model: string;
  provider: string;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
  llm_provider_latency_ms: number;
  estimated_cost_usd: number;
  pricing_model: {
    input_per_million_usd: number;
    cached_per_million_usd: number;
    output_per_million_usd: number;
  };
}

export class LLMTelemetryAdapter {
  /**
   * Computes exact cost from token counts and pricing rules
   */
  public static calculateCostUSD({
    model,
    inputTokens,
    cachedInputTokens,
    outputTokens,
  }: {
    model: string;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
  }): { costUSD: number; pricing: ProviderPricing } {
    const pricing = PROVIDER_PRICING_TABLE[model] || PROVIDER_PRICING_TABLE['gpt-4o-mini'];

    const uncachedInput = Math.max(0, inputTokens - cachedInputTokens);
    const uncachedCost = (uncachedInput / 1_000_000) * pricing.inputPerMillionUSD;
    const cachedCost = (cachedInputTokens / 1_000_000) * pricing.cachedInputPerMillionUSD;
    const outputCost = (outputTokens / 1_000_000) * pricing.outputPerMillionUSD;

    const totalCost = Math.round((uncachedCost + cachedCost + outputCost) * 1_000_000) / 1_000_000;
    return { costUSD: totalCost, pricing };
  }

  /**
   * Adapts raw provider usage metadata from HTTP response to Zoon Telemetry Record
   */
  public static parseProviderResponse({
    rawResponseUsage,
    model = 'gpt-4o-mini',
    providerLatencyMs,
    llmCallId,
  }: {
    rawResponseUsage: RawProviderUsageResponse;
    model?: string;
    providerLatencyMs: number;
    llmCallId?: string;
  }): LLMTelemetryRecord {
    const inputTokens = rawResponseUsage.prompt_tokens ?? rawResponseUsage.input_tokens ?? 0;
    const outputTokens = rawResponseUsage.completion_tokens ?? rawResponseUsage.output_tokens ?? 0;
    const cachedInputTokens =
      rawResponseUsage.prompt_tokens_details?.cached_tokens ??
      rawResponseUsage.cache_read_input_tokens ?? 0;
    const reasoningTokens =
      rawResponseUsage.completion_tokens_details?.reasoning_tokens ?? 0;
    const totalTokens = rawResponseUsage.total_tokens ?? (inputTokens + outputTokens);

    const { costUSD, pricing } = this.calculateCostUSD({
      model,
      inputTokens,
      cachedInputTokens,
      outputTokens,
    });

    return {
      llm_call_id: llmCallId || `llm-call-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      model,
      provider: pricing.provider,
      input_tokens: inputTokens,
      cached_input_tokens: cachedInputTokens,
      output_tokens: outputTokens,
      reasoning_tokens: reasoningTokens,
      total_tokens: totalTokens,
      llm_provider_latency_ms: Math.round(providerLatencyMs * 100) / 100,
      estimated_cost_usd: costUSD,
      pricing_model: {
        input_per_million_usd: pricing.inputPerMillionUSD,
        cached_per_million_usd: pricing.cachedInputPerMillionUSD,
        output_per_million_usd: pricing.outputPerMillionUSD,
      },
    };
  }

  /**
   * Generates Zero-Token Telemetry Record for Deterministic Fast-Path Requests
   */
  public static createFastPathZeroTelemetry(): LLMTelemetryRecord {
    return {
      llm_call_id: 'NONE_FAST_PATH_RESOLVED',
      model: 'none_fast_path',
      provider: 'ZOON_DETERMINISTIC_ENGINE',
      input_tokens: 0,
      cached_input_tokens: 0,
      output_tokens: 0,
      reasoning_tokens: 0,
      total_tokens: 0,
      llm_provider_latency_ms: 0,
      estimated_cost_usd: 0,
      pricing_model: {
        input_per_million_usd: 0,
        cached_per_million_usd: 0,
        output_per_million_usd: 0,
      },
    };
  }
}
