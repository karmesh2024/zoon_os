/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS — Adaptive Routing Engine v2.0
 * Type Definitions
 * ═══════════════════════════════════════════════════════════════
 */

export type AgentKey =
  | 'smith'
  | 'reports'
  | 'accounting'
  | 'inventory'
  | 'purchasing'
  | 'task_decomposer'
  | 'notifications'
  | 'researcher'
  | 'general';


export type SessionMode = 'orchestrator' | 'task_active' | 'swarm_active';
export type RoutingStrategy = 'fast_path' | 'single_agent' | 'swarm' | 'fallback';
export type ExecutionStrategy = 'parallel' | 'sequential' | 'auto';
export type CostTier = 'cheap' | 'balanced' | 'premium';

export interface RoutingDecision {
  strategy: RoutingStrategy;
  primaryAgent: AgentKey;
  confidence: number;
  reasoning: string;
  suggestedSwarm: SwarmComposition | null;
  fallbackAgent: AgentKey;
  latencyMs: number;
  source: 'fast_path' | 'llm_router' | 'state_machine' | 'fallback';
  modelTier: CostTier;
}

export interface SwarmComposition {
  agents: Array<{
    agentKey: AgentKey;
    level: number;
    role: string;
    dependsOn?: AgentKey[];
  }>;
  executionOrder: ExecutionStrategy;
  estimatedCost: CostTier;
  templateId?: string;
}

export interface SessionState {
  mode: SessionMode;
  activeAgent: AgentKey | null;
  activeSwarm: SwarmComposition | null;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  taskStartedAt: Date | null;
  routingHistory: RoutingDecision[];
  metadata: Record<string, unknown>;
}

export interface FastPathRule {
  id: string;
  pattern: RegExp;
  targetAgent: AgentKey;
  confidence: number;
  reason: string;
  priority: number;
  isActive: boolean;
}

export interface AgentConfig {
  agentKey: AgentKey;
  name: string;
  description: string;
  skills: string[];
  examples: string[];
  keywords: string[];
  modelTier: CostTier;
  isActive: boolean;
  sop?: string;
}

export interface RoutingThresholds {
  semanticSmallLib: number;
  semanticMidLib: number;
  semanticLargeLib: number;
  semanticStrong: number;
  keywordMinScore: number;
  decomposerSecondAgent: number;
  decomposerMatchFloor: number;
  experienceBoost: number;
  experienceSuccessRate: number;
  overwriteTrustConf: number;
  llmRouterMinConfidence: number;
  fastPathMinConfidence: number;
}

export interface SwarmLimits {
  maxSubagents: number;
  subagentTimeoutMs: number;
  smithTimeoutMs: number;
  wordThreshold: number;
  successCompletenessThreshold: number;
}

export interface LLMRouterOutput {
  agent: AgentKey;
  confidence: number;
  reasoning: string;
  isCompound: boolean;
  suggestedAgents: AgentKey[];
  executionOrder: ExecutionStrategy;
  requiresExternalData: boolean;
  requiresInternalData: boolean;
}

export interface RoutingEngineConfig {
  cacheTtlMs: number;
  enableFeedbackLoop: boolean;
  enableAutoTune: boolean;
  defaultFallbackAgent: AgentKey;
  llmRouterModel: string;
  llmRouterTemperature: number;
  llmRouterMaxTokens: number;
}
