// @ts-nocheck
import { logger } from "../../utils/logger";
import { ZoonState } from "../../types/state";
import { PipelineLoader } from "../pipeline/pipeline-loader";
import { PipelineMatcher } from "../pipeline/pipeline-matcher";
import { PipelineEngine } from "../pipeline/pipeline-engine";
import { extractCleanUserMessage } from "../../config/routing-patterns";

/**
 * المنسق الديناميكي السيادي (Dynamic Sovereign Orchestrator) v5.1
 *
 * التحسينات v5.1:
 * - [P0] فحص واختبار المسارات المنشورة (Custom Pipelines) من DB أولاً قبل أي التلتفاف
 * - [P1] Dynamic Pipeline Execution via PipelineEngine
 * - [P2] Fallback إلى Autonomous Swarm في حال عدم وجود مسار مخصص مطابق
 */

export async function orchestratorNode(state: ZoonState): Promise<Partial<ZoonState>> {
  logger.info(`[Orchestrator v5.1] 🔍 Routing request — user: ${state.userId}`);
  const startTime = Date.now();
  const userMessage = state.userInput || "";
  const sessionId = state.sessionId || `session_${state.userId || "default"}`;

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🎯 مرحلة 1: فحص المسارات المخصصة المنشورة من DB (Workflow Builder)
  // نستخدم فقط الرسالة النظيفة (cleanMessage) لمنع المطابقة الخاطئة مع سياق الجلسة
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  try {
    const loader = PipelineLoader.getInstance();
    const matcher = new PipelineMatcher();

    const activePipelines = await loader.loadActivePipelines();
    logger.info(`[Orchestrator] 📦 ${activePipelines.length} active pipeline(s) loaded from DB`);

    if (activePipelines.length > 0) {
      // ★ نستخدم فقط الرسالة النظيفة لمنع التطابق الخاطئ مع سياق الجلسة المُضاف
      const cleanMessage = extractCleanUserMessage(userMessage);
      logger.info(`[Orchestrator] 🖊️ Clean message for pipeline matching: "${cleanMessage.slice(0, 80)}"`);

      const matchResult = matcher.match(cleanMessage, activePipelines);

      if (matchResult?.matched) {
        const pipeline = activePipelines.find(p => p.id === matchResult.pipelineId);
        if (pipeline) {
          logger.info(`[Orchestrator] 🎯 Pipeline matched: "${pipeline.name}" (priority: ${pipeline.priority || 1}) via "${matchResult.matchedKeyword}"`);

          const engine = new PipelineEngine();
          const pipelineResult = await engine.execute(pipeline, state);

          // إذا اكتمل تنفيذ المسار بنجاح، نرجع النتيجة مباشرة وتوجيهه لـ reflection
          if (pipelineResult.pipelineExecution?.status === 'success') {
            logger.info(`[Orchestrator] ✅ Pipeline "${pipeline.name}" executed successfully — routing to reflection`);
            return {
              ...pipelineResult,
              intent: '__swarm_completed__' as any,
              routingDecision: 'pipeline',
            };
          }
        }
      }
    }
  } catch (pipelineErr: any) {
    logger.warn('[Orchestrator] ⚠️ Custom pipeline check skipped due to error:', pipelineErr.message);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🎯 مرحلة 2: Fallback إلى السرب الذاتي التكيفي (Autonomous Swarm)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  try {
    // Dynamic import لتجنب circular dependencies
    const { getRoutingEngine } = await import("../../routing");
    const engine = getRoutingEngine();
    await engine.initialize();

    const decision = await engine.route(userMessage, sessionId, state.userId);
    const routingDuration = Date.now() - startTime;

    logger.info(
      `[Orchestrator v5.1] 🎯 → "${decision.primaryAgent}" ` +
      `(source: ${decision.source}, confidence: ${decision.confidence.toFixed(2)}, ${routingDuration}ms)`
    );

    // تحديد مستوى التوجيه للتوافق مع state الحالي
    const routingLevel: 1 | 2 | 3 =
      decision.source === "fast_path" ? 1 :
      decision.source === "llm_router" ? 2 : 3;

    return {
      intent: decision.primaryAgent as any,
      activeAgent: decision.primaryAgent as any,
      intentConfidence: decision.confidence,
      routingSignal: {
        suggestedAgent: decision.primaryAgent as any,
        confidence: decision.confidence,
        source: decision.source,
        semanticScore: decision.confidence,
        keywordHit: decision.source === "fast_path",
      },
      routingLevel,
      routingDecision: 'autonomous',
      trace: [
        {
          timestamp: new Date().toISOString(),
          agent: "orchestrator",
          action: "adaptive_routing_v2",
          routingLevel,
          similarityScore: decision.confidence,
          output: {
            target: decision.primaryAgent,
            strategy: decision.strategy,
            reasoning: decision.reasoning,
            source: decision.source,
            modelTier: decision.modelTier,
            confidence: decision.confidence,
            suggestedSwarm: decision.suggestedSwarm ?? null,
            duration_ms: routingDuration,
          },
        },
      ],
    };
  } catch (error: any) {
    logger.error("[Orchestrator v5.1 Error]", error?.message ?? error);
    return {
      intent: "general" as any,
      activeAgent: "general" as any,
      intentConfidence: 0.5,
      routingDecision: 'autonomous',
    };
  }
}
