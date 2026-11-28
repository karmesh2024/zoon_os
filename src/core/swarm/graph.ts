// @ts-nocheck
/**
 * Zoon OS Dynamic Swarm Graph v3.0
 * ═══════════════════════════════════════════════════════════════
 * الجديد في v3.0:
 *   ✅ إضافة عقدة task_decomposer بين planner و dynamic_agent
 *   ✅ مسار __swarm_completed__ → reflection
 *   ✅ مسار __swarm_failed__ → END (مع رسالة خطأ)
 *   ✅ routeAfterDecomposition دالة توجيه مخصصة
 */

import { StateGraph, END, START } from "@langchain/langgraph";
import { ZoonState, AgentType } from "../types/state";
import { orchestratorNode } from "./nodes/orchestrator";
import { reflectionGateNode } from "./nodes/reflection-gate";
import { conflictResolverNode } from "./nodes/conflict-resolver";
import { notificationsAgentNode } from "./nodes/notifications-agent";
import { dynamicAgentNode } from "./nodes/dynamic_node";
import { taskDecomposerNode } from "./nodes/task-decomposer";
// ✅ [UnifiedPlanner] الملفات الجديدة
import { unifiedPlannerNode } from "./nodes/unified-planner";
import { directCalculatorNode } from "./nodes/direct-calculator";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1. تعريف القنوات
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const graphChannels = {
  userId: { value: (x: string, y: string) => y ?? x },
  sessionId: { value: (x: string, y: string) => y ?? x },
  teamId: { value: (x: string, y: string) => y ?? x },
  userInput: { value: (x: string, y: string) => y ?? x },
  intent: { value: (x: string, y: string) => y ?? x },
  intentConfidence: { value: (x: number, y: number) => y ?? x },
  routingLevel: { value: (x: number, y: number) => y ?? x },
  activeAgent: { value: (x: AgentType, y: AgentType) => y ?? x },
  agentOutputs: { value: (x: any, y: any) => ({ ...x, ...y }) },
  iterationCount: { value: (x: number, y: number) => y ?? x },
  maxIterations: { value: (x: number, y: number) => y ?? x },
  startedAt: { value: (x: string, y: string) => y ?? x },
  errorState: { value: (x: any, y: any) => y ?? x },
  pendingApproval: { value: (x: boolean, y: boolean) => y ?? x },
  pendingAction: { value: (x: any, y: any) => y ?? x },
  plan: { value: (x: any, y: any) => y ?? x },
  userJwt: { value: (x: string, y: string) => y ?? x },
  trace: {
    value: (x: any[], y: any[]) => [...(x ?? []), ...(y ?? [])],
  },
  images: { value: (x: string[], y: string[]) => y ?? x ?? [] },
  files: { value: (x: any[], y: any[]) => y ?? x ?? [] },
  smithResult: { value: (x: any, y: any) => y ?? x },
  routingSignal: { value: (x: any, y: any) => y ?? x },
  usage: { value: (x: any, y: any) => y ?? x },
  sandbox: { value: (x: any, y: any) => y ?? x },
  costBudget: { value: (x: any, y: any) => y ?? x },
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 2. تهيئة الـ Graph
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const workflow = new StateGraph<ZoonState>({
  channels: graphChannels as any,
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 3. إضافة العقد (Nodes)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// البنية التحتية (ثابتة)
workflow.addNode("orchestrator", orchestratorNode as any);
workflow.addNode("reflection", reflectionGateNode as any);
workflow.addNode("conflict_resolver", conflictResolverNode as any);
workflow.addNode("notifications", notificationsAgentNode as any);

// ★ العقدة الديناميكية الموحدة
workflow.addNode("dynamic_agent", dynamicAgentNode as any);

// ★★ عقدة Task Decomposer (v3.0)
workflow.addNode("task_decomposer", taskDecomposerNode as any);

// ✅ [UnifiedPlanner v1.0] عقد جديدة
workflow.addNode("unified_planner", unifiedPlannerNode as any); // يستبدل planner
workflow.addNode("direct_calculator", directCalculatorNode as any); // للحسابات البسيطة

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 4. دوال التوجيه
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * توجيه بعد Planner → task_decomposer دائماً
 */
function routeAfterPlanner(state: ZoonState): string {
  if (state.iterationCount >= state.maxIterations) return "end";
  return "task_decomposer";
}

/**
 * ✅ [UnifiedPlanner] توجيه بعد unified_planner
 */
function routeAfterUnifiedPlanner(state: ZoonState): string {
  if (state.iterationCount >= state.maxIterations) return "end";
  const plan = state.plan as any;

  if (plan?.canAnswerDirectly) {
    console.log('[Graph] ⚡ Routing to direct_calculator (canAnswerDirectly=true)');
    return 'direct_calculator';
  }
  if (plan?.isComplex) {
    console.log('[Graph] 🐝 Routing to task_decomposer (isComplex=true)');
    return 'task_decomposer';
  }
  console.log(`[Graph] 🎯 Routing to dynamic_agent (agents=[${plan?.agents?.join(',') || 'smith'}])`);
  return 'dynamic_agent';
}

/**
 * ★ توجيه بعد Task Decomposer (v3.0)
 */
function routeAfterDecomposition(state: ZoonState): string {
  if (state.iterationCount >= state.maxIterations) return "end";

  const intent = state.intent ?? "";

  if (intent === "__swarm_completed__") return "swarm_completed";
  if (intent === "__swarm_failed__") return "swarm_failed";

  return "dynamic_agent";
}

/**
 * توجيه بعد Reflection Gate
 */
function routeAfterReflection(state: ZoonState): string {
  const activeAgentOutput = state.agentOutputs[state.activeAgent]?.result as any;

  if (activeAgentOutput?.status === "delegating") return "delegate";

  if (state.pendingApproval) {
    if (state.pendingAction?.type === "conflict_detected") return "resolve_conflict";
    return "stop_for_approval";
  }

  return "approved";
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 5. بناء العلاقات (Edges)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

workflow.addEdge(START, "orchestrator" as any);
workflow.addEdge("orchestrator" as any, "unified_planner" as any);

workflow.addConditionalEdges(
  "unified_planner" as any,
  routeAfterUnifiedPlanner,
  {
    direct_calculator: "direct_calculator" as any,
    task_decomposer:   "task_decomposer"   as any,
    dynamic_agent:     "dynamic_agent"     as any,
    end:               END,
  }
);

workflow.addConditionalEdges(
  "task_decomposer" as any,
  routeAfterDecomposition,
  {
    dynamic_agent:    "dynamic_agent" as any,
    swarm_completed:  "reflection"   as any,
    swarm_failed:     END,
    end:              END,
  }
);

workflow.addEdge("dynamic_agent" as any, "reflection" as any);

workflow.addConditionalEdges(
  "reflection" as any,
  routeAfterReflection,
  {
    approved: "notifications" as any,
    stop_for_approval: END,
    resolve_conflict: "conflict_resolver" as any,
    delegate: "unified_planner" as any,
  }
);

workflow.addEdge("conflict_resolver" as any, "reflection" as any);
workflow.addEdge("notifications" as any, END);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 6. تصدير الـ Graph
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const swarmGraph = workflow.compile();
