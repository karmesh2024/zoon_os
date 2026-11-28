/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS — Adaptive Routing Engine v2.0
 * Hybrid: State Machine → Fast Regex → LLM Router → Fallback
 * ═══════════════════════════════════════════════════════════════
 * 
 * Replaces: routing-config.ts + routing-patterns.ts
 * Integrates with: orchestrator.ts, unified-planner.ts, task-decomposer.ts
 */

import { routingDBLoader } from './db-loader';
import { supabase } from '@/lib/supabase';
import { generateSovereignText } from '../ai/model-provider';
import type {
  AgentKey,
  RoutingDecision,
  SessionState,
  SwarmComposition,
  LLMRouterOutput,
  CostTier,
} from './types';

// ── In-Memory Session Store ───────────────────────────────────
class SessionStore {
  private sessions = new Map<string, SessionState>();
  private ttlTimers = new Map<string, NodeJS.Timeout>();

  get(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  set(sessionId: string, state: SessionState, ttlMinutes = 30): void {
    const oldTimer = this.ttlTimers.get(sessionId);
    if (oldTimer) clearTimeout(oldTimer);

    this.sessions.set(sessionId, state);

    const timer = setTimeout(() => {
      this.sessions.delete(sessionId);
      this.ttlTimers.delete(sessionId);
    }, ttlMinutes * 60 * 1000);
    this.ttlTimers.set(sessionId, timer);
  }

  update(sessionId: string, patch: Partial<SessionState>): void {
    const existing = this.sessions.get(sessionId);
    if (!existing) return;
    this.sessions.set(sessionId, { ...existing, ...patch });
  }

  appendHistory(sessionId: string, decision: RoutingDecision): void {
    const state = this.sessions.get(sessionId);
    if (!state) return;
    state.routingHistory.push(decision);
    if (state.routingHistory.length > 50) {
      state.routingHistory.shift();
    }
  }
}

// ── Cost Optimizer ────────────────────────────────────────────
class CostOptimizer {
  selectModelTier(taskComplexity: 'simple' | 'medium' | 'complex', userTier: CostTier = 'balanced'): CostTier {
    if (taskComplexity === 'simple') return 'cheap';
    if (taskComplexity === 'complex') return 'premium';
    return userTier;
  }
}

// ── Adaptive Routing Engine ───────────────────────────────────
export class AdaptiveRoutingEngine {
  private sessions = new SessionStore();
  private costOptimizer = new CostOptimizer();
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;
    await Promise.all([
      routingDBLoader.getFastPathRules(),
      routingDBLoader.getKeywordRules(),
      routingDBLoader.getThresholds(),
      routingDBLoader.getSwarmLimits(),
      routingDBLoader.getSwarmTemplates(),
      routingDBLoader.getAgentConfigs(),
    ]);
    this.initialized = true;
    console.log('[RoutingEngine] Initialized successfully');
  }

  // ═══════════════════════════════════════════════════════════
  // PUBLIC API — النقطة الرئيسية للتوجيه
  // ═══════════════════════════════════════════════════════════

  async route(
    input: string,
    sessionId: string,
    userId?: string
  ): Promise<RoutingDecision> {
    const startTime = Date.now();

    // 1. STATE MACHINE CHECK
    const state = this.sessions.get(sessionId);
    if (state && state.mode !== 'orchestrator') {
      const decision = this.handleActiveTask(input, state, startTime);
      if (decision) return decision;
    }

    // 2. FAST PATH (0ms overhead for obvious cases)
    const fastPath = await this.checkFastPath(input);
    if (fastPath) {
      const decision: RoutingDecision = {
        strategy: 'fast_path',
        primaryAgent: fastPath.targetAgent,
        confidence: fastPath.confidence,
        reasoning: fastPath.reason,
        suggestedSwarm: null,
        fallbackAgent: 'general',
        latencyMs: Date.now() - startTime,
        source: 'fast_path',
        modelTier: 'cheap',
      };
      await this.logDecision(sessionId, input, decision);
      this.updateSession(sessionId, decision, input);
      return decision;
    }

    // 3. KEYWORD SCORING (fallback hint)
    const keywordWinner = await this.keywordScore(input);

    // 4. LLM ROUTER (Smart intent classification)
    const llmResult = await this.llmClassify(input, keywordWinner);
    const latencyMs = Date.now() - startTime;

    // 5. DECIDE STRATEGY
    let decision: RoutingDecision;
    const thresholds = await routingDBLoader.getThresholds();

    if (llmResult.confidence >= thresholds.llmRouterMinConfidence) {
      decision = await this.buildDecisionFromLLM(llmResult, latencyMs);
    } else if (keywordWinner.agent && keywordWinner.score >= thresholds.keywordMinScore) {
      decision = {
        strategy: 'single_agent',
        primaryAgent: keywordWinner.agent,
        confidence: Math.min(0.9, keywordWinner.score * 0.25),
        reasoning: `Keyword match: ${keywordWinner.matchedWords.join(', ')}`,
        suggestedSwarm: null,
        fallbackAgent: 'general',
        latencyMs,
        source: 'llm_router',
        modelTier: 'balanced',
      };
    } else {
      decision = {
        strategy: 'fallback',
        primaryAgent: 'general',
        confidence: 0.5,
        reasoning: 'No clear match — falling back to general agent',
        suggestedSwarm: null,
        fallbackAgent: 'general',
        latencyMs,
        source: 'fallback',
        modelTier: 'cheap',
      };
    }

    await this.logDecision(sessionId, input, decision);
    this.updateSession(sessionId, decision, input);
    return decision;
  }

  // ═══════════════════════════════════════════════════════════
  // LAYER 1: STATE MACHINE
  // ═══════════════════════════════════════════════════════════

  private handleActiveTask(
    input: string,
    state: SessionState,
    startTime: number
  ): RoutingDecision | null {
    const switchPatterns = /(?:غيّر|بدّل|انتقل|حوّل|switch|change|move to)\s+(?:وكيل|agent|لـ)/i;
    const analyticalShift = /(?:بناءً\s*على|هل\s*تنصح|توقعات|تحليل|أشتر[يى]|اشتري|أيهما\s*أفضل|شراء\s*أم|recommend|forecast|analyze|compare|مقارنة)/i;

    if (switchPatterns.test(input) || analyticalShift.test(input)) return null;

    if (state.mode === 'swarm_active' && state.activeSwarm) {
      return {
        strategy: 'swarm',
        primaryAgent: state.activeAgent || 'general',
        confidence: 0.95,
        reasoning: 'Continuing active swarm session',
        suggestedSwarm: state.activeSwarm,
        fallbackAgent: state.activeAgent || 'general',
        latencyMs: Date.now() - startTime,
        source: 'state_machine',
        modelTier: 'balanced',
      };
    }

    if (state.mode === 'task_active' && state.activeAgent) {
      return {
        strategy: 'single_agent',
        primaryAgent: state.activeAgent,
        confidence: 0.92,
        reasoning: `Continuing with active agent: ${state.activeAgent}`,
        suggestedSwarm: null,
        fallbackAgent: state.activeAgent,
        latencyMs: Date.now() - startTime,
        source: 'state_machine',
        modelTier: 'balanced',
      };
    }

    return null;
  }

  // ═══════════════════════════════════════════════════════════
  // LAYER 2: FAST PATH
  // ═══════════════════════════════════════════════════════════

  private async checkFastPath(input: string) {
    const rules = await routingDBLoader.getFastPathRules();
    for (const rule of rules.sort((a, b) => b.priority - a.priority)) {
      if (rule.isActive && rule.pattern.test(input)) {
        return rule;
      }
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════
  // LAYER 3: KEYWORD SCORING
  // ═══════════════════════════════════════════════════════════

  private async keywordScore(input: string): Promise<{
    agent: AgentKey | null;
    score: number;
    matchedWords: string[];
  }> {
    const keywordMap = await routingDBLoader.getKeywordRules();
    const words = input.toLowerCase().split(/\s+/);
    let bestAgent: AgentKey | null = null;
    let bestScore = 0;
    let bestMatches: string[] = [];

    for (const [agent, keywords] of keywordMap) {
      const matches = keywords.filter((kw) =>
        words.some((w) => w.includes(kw.toLowerCase()) || kw.toLowerCase().includes(w))
      );
      const score = matches.length;
      if (score > bestScore) {
        bestScore = score;
        bestAgent = agent;
        bestMatches = matches;
      }
    }

    return { agent: bestAgent, score: bestScore, matchedWords: bestMatches };
  }

  // ═══════════════════════════════════════════════════════════
  // LAYER 4: LLM ROUTER
  // ═══════════════════════════════════════════════════════════

  private async llmClassify(
    input: string,
    keywordHint: { agent: AgentKey | null; score: number }
  ): Promise<LLMRouterOutput> {
    const agents = await routingDBLoader.getAgentConfigs();
    const agentList = Array.from(agents.values())
      .filter((a) => a.isActive)
      .map((a) => ({
        key: a.agentKey,
        name: a.name,
        description: a.description,
        skills: a.skills,
      }));

    const prompt = `أنت محرك توجيه ذكي في Zoon OS. حلل طلب المستخدم واختر الوكيل/الوكلاء الأنسب.

الوكلاء المتاحون:
${agentList.map((a) => `- ${a.key}: ${a.name} — ${a.description} (مهارات: ${a.skills.join(', ')})`).join('\n')}

طلب المستخدم: "${input}"
تلميح الكلمات المفتاحية: ${keywordHint.agent ? `وكيل ${keywordHint.agent} (${keywordHint.score} تطابق)` : 'لا يوجد تطابق واضح'}

قواعد:
1. اختار وكيلاً واحداً إذا كانت المهمة في مجال واحد.
2. اكتب "swarm" مع قائمة الوكلاء إذا كانت المهمة مركبة (تحتاج أكثر من مجال).
3. حدد إذا كانت المهمة تحتاج بيانات خارجية (researcher) + داخلية (accounting/inventory).
4. أعطِ confidence score (0.0-1.0) وشرحاً قصيراً.

الرد يجب أن يكون JSON صالح فقط:
{
  "agent": "accounting",
  "confidence": 0.92,
  "reasoning": "الطلب يتعلق بمبيعات وتقارير مالية",
  "isCompound": false,
  "suggestedAgents": ["accounting"],
  "executionOrder": "sequential",
  "requiresExternalData": false,
  "requiresInternalData": true
}`;

    try {
      const { text: raw } = await generateSovereignText({
        tier: 'cheap',  // ← Groq بدلاً من Gemini لتوفير الـ quota
        system: 'أنت محرك توجيه داخلي. رد فقط بـ JSON صالح بدون أي نص إضافي.',
        prompt,
        tools: {},
        maxSteps: 1,
      });

      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found in LLM response');

      const parsed = JSON.parse(jsonMatch[0]) as LLMRouterOutput;
      const validAgents = agentList.map((a) => a.key);
      if (!validAgents.includes(parsed.agent)) {
        parsed.agent = 'general';
        parsed.confidence *= 0.8;
      }

      return parsed;
    } catch (err) {
      console.warn('[RoutingEngine] LLM Router fallback used:', err);
      return {
        agent: keywordHint.agent || 'general',
        confidence: 0.6,
        reasoning: 'LLM Router failed — using keyword fallback',
        isCompound: false,
        suggestedAgents: keywordHint.agent ? [keywordHint.agent] : ['general'],
        executionOrder: 'sequential',
        requiresExternalData: false,
        requiresInternalData: false,
      };
    }
  }

  // ═══════════════════════════════════════════════════════════
  // DECISION BUILDER
  // ═══════════════════════════════════════════════════════════

  private async buildDecisionFromLLM(
    llmResult: LLMRouterOutput,
    latencyMs: number
  ): Promise<RoutingDecision> {
    const limits = await routingDBLoader.getSwarmLimits();
    const wordCount = llmResult.reasoning.split(/\s+/).length;
    const isComplex = llmResult.isCompound || wordCount > limits.wordThreshold;

    if (isComplex && llmResult.suggestedAgents.length > 1) {
      const swarm: SwarmComposition = {
        agents: llmResult.suggestedAgents.map((key, idx) => ({
          agentKey: key,
          level: idx === llmResult.suggestedAgents.length - 1 ? 1 : 0,
          role: idx === llmResult.suggestedAgents.length - 1 ? 'synthesizer' : 'worker',
        })),
        executionOrder: llmResult.executionOrder,
        estimatedCost: 'balanced',
      };

      return {
        strategy: 'swarm',
        primaryAgent: llmResult.agent,
        confidence: llmResult.confidence,
        reasoning: `Swarm: ${llmResult.reasoning}`,
        suggestedSwarm: swarm,
        fallbackAgent: llmResult.agent,
        latencyMs,
        source: 'llm_router',
        modelTier: this.costOptimizer.selectModelTier('complex'),
      };
    }

    return {
      strategy: 'single_agent',
      primaryAgent: llmResult.agent,
      confidence: llmResult.confidence,
      reasoning: llmResult.reasoning,
      suggestedSwarm: null,
      fallbackAgent: llmResult.agent,
      latencyMs,
      source: 'llm_router',
      modelTier: this.costOptimizer.selectModelTier('medium'),
    };
  }

  // ═══════════════════════════════════════════════════════════
  // SESSION MANAGEMENT
  // ═══════════════════════════════════════════════════════════

  private updateSession(
    sessionId: string,
    decision: RoutingDecision,
    input: string
  ): void {
    let state = this.sessions.get(sessionId);
    if (!state) {
      state = {
        mode: 'orchestrator',
        activeAgent: null,
        activeSwarm: null,
        conversationHistory: [],
        taskStartedAt: null,
        routingHistory: [],
        metadata: {},
      };
    }

    if (decision.strategy === 'swarm') {
      state.mode = 'swarm_active';
      state.activeSwarm = decision.suggestedSwarm;
      state.activeAgent = decision.primaryAgent;
      state.taskStartedAt = new Date();
    } else if (decision.strategy === 'single_agent' || decision.strategy === 'fast_path') {
      state.mode = 'task_active';
      state.activeAgent = decision.primaryAgent;
      state.taskStartedAt = new Date();
    }

    state.conversationHistory.push({ role: 'user', content: input });
    state.routingHistory.push(decision);

    this.sessions.set(sessionId, state);
  }

  getSession(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  resetSession(sessionId: string): void {
    this.sessions.set(sessionId, {
      mode: 'orchestrator',
      activeAgent: null,
      activeSwarm: null,
      conversationHistory: [],
      taskStartedAt: null,
      routingHistory: [],
      metadata: {},
    });
  }

  // ═══════════════════════════════════════════════════════════
  // FEEDBACK LOOP & LOGGING
  // ═══════════════════════════════════════════════════════════

  private async logDecision(
    sessionId: string,
    input: string,
    decision: RoutingDecision
  ): Promise<void> {
    try {
      if (!supabase) return;
      await (supabase as any)!
        .from('routing_decisions')
        .insert({
          session_id: sessionId,
          user_input: input,
          selected_strategy: decision.strategy,
          primary_agent: decision.primaryAgent,
          confidence: decision.confidence,
          reasoning: decision.reasoning,
          source: decision.source,
          latency_ms: decision.latencyMs,
        });
    } catch (err) {
      console.warn('[RoutingEngine] Failed to log decision to DB:', err);
    }
  }

  async recordFeedback(
    sessionId: string,
    wasSuccessful: boolean,
    feedback?: string
  ): Promise<void> {
    try {
      if (!supabase) return;
      await (supabase as any)!
        .from('routing_decisions')
        .update({ was_successful: wasSuccessful, user_feedback: feedback })
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(1);
    } catch (err) {
      console.warn('[RoutingEngine] Failed to record feedback:', err);
    }
  }
}

// ── Singleton Export ──────────────────────────────────────────
let engineInstance: AdaptiveRoutingEngine | null = null;

export function getRoutingEngine(): AdaptiveRoutingEngine {
  if (!engineInstance) {
    engineInstance = new AdaptiveRoutingEngine();
  }
  return engineInstance;
}

export function resetRoutingEngine(): void {
  engineInstance = null;
}
